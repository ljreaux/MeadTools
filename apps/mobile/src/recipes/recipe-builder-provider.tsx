import * as Crypto from "expo-crypto";
import * as Localization from "expo-localization";
import {
  createContext,
  type PropsWithChildren,
  use,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState
} from "react";
import { AppState, Platform } from "react-native";

import {
  applyRecipeBuilderAction,
  createRecipeBuilderState,
  selectRecipeBuilderView,
  type RecipeBuilderAction,
  type RecipeBuilderData,
  type RecipeBuilderDeps,
  type RecipeBuilderState,
  type RecipeBuilderView
} from "@meadtools/recipe-builder";

import { apiBaseUrl } from "@/config/api";
import { normalizeApiOrigin, type OutboxAccount } from "@/outbox/entry-outbox-record";
import { createExpoDocumentFileSystem } from "@/outbox/expo-outbox-file-system";
import { useSession } from "@/providers/app-providers";

import { builderUnitDefaults } from "./recipe-builder-units";
import {
  createRecipeDraftStore,
  type OpenedRecipeDraft,
  type RecipeDraftDetails,
  type RecipeDraftStore,
  type RecipeEditDraft
} from "./recipe-draft-store";

const deps: RecipeBuilderDeps = { createLineId: () => Crypto.randomUUID() };
const reducer = (state: RecipeBuilderState, action: RecipeBuilderAction) =>
  applyRecipeBuilderAction(state, action, deps);

let sharedStore: RecipeDraftStore | null = null;
const draftStore = () =>
  (sharedStore ??= createRecipeDraftStore(createExpoDocumentFileSystem("meadtools-recipe-drafts")));

/** Waits this long after the last edit before writing the draft. */
const SAVE_DELAY_MS = 400;

/** A saved recipe's details as the builder edits them. */
export type RecipeDetails = Omit<RecipeEditDraft, "data">;

/**
 * What the builder is working on: a new recipe, one of the account's saved
 * recipes, or a draft opened from MeadTools chat or MCP.
 */
export type RecipeBuilderTarget =
  | { kind: "new" }
  | {
      kind: "edit";
      recipeId: number;
      /** The details being edited; changing them marks the recipe changed. */
      details: RecipeDetails;
      /** The recipe as last saved, for discarding changes. */
      saved: RecipeEditDraft;
      /** True when unsaved changes from an earlier visit were restored. */
      restored: boolean;
    }
  | {
      kind: "draft";
      /** Where the draft's edits are kept on the device (`recipeDraftKey`). */
      key: string;
      details: RecipeDraftDetails;
    };

/** A saved recipe to open in the builder. */
export type EditableRecipe = { id: number } & RecipeEditDraft;

type RecipeBuilderContextValue = {
  state: RecipeBuilderState;
  view: RecipeBuilderView;
  dispatch: (action: RecipeBuilderAction) => void;
  /** False until the saved draft has been read (inputs stay disabled). */
  ready: boolean;
  /** Starts a new recipe in the device's preferred units. */
  reset: () => void;
  target: RecipeBuilderTarget;
  /** Opens a saved recipe, with any unsaved changes this device kept for it. */
  startEditing: (recipe: EditableRecipe) => Promise<void>;
  /** Changes the edited recipe's name, privacy or activity emails. */
  setDetails: (patch: Partial<RecipeDetails>) => void;
  /**
   * Records a save of the edited recipe. Unless it was changed while the save
   * was sent, it is no longer marked changed and its kept changes are removed.
   */
  markSaved: (saved: RecipeEditDraft) => void;
  /** Puts the edited recipe back as last saved. */
  discardChanges: () => void;
  /**
   * Opens a chat or MCP draft. Edits kept on the device for `key` open
   * instead of the draft, so opening the same link again picks up where the
   * brewer left off; otherwise `resolve` fetches or reads the draft. A failed
   * `resolve` leaves the builder as it was and rejects.
   */
  openDraft: (key: string, resolve: () => Promise<OpenedRecipeDraft>) => Promise<void>;
  /**
   * Leaves the saved recipe or opened draft for the new-recipe draft.
   * Unsaved changes, or the draft's kept copy, are dropped unless
   * `keepChanges`, which leaves them on the device for the next visit. Does
   * nothing for a new recipe. With `session`, it does nothing unless that
   * is still the open session, so a builder screen closing late cannot close
   * a recipe or draft opened after it.
   */
  stopEditing: (options?: { keepChanges?: boolean; session?: number }) => void;
  /** Whether a saved recipe is open right now, even before the next render. */
  isEditingNow: () => boolean;
  /**
   * Identifies the recipe, draft or new recipe open right now, even before
   * the next render. Each open starts a new session.
   */
  currentSession: () => number;
};

const RecipeBuilderContext = createContext<RecipeBuilderContextValue | null>(null);

const deviceUnitDefaults = () => builderUnitDefaults(Localization.getLocales()[0]?.measurementSystem);

/**
 * Holds the signed-in account's recipe builder, shared by every builder
 * screen in the Recipes tab. The unsaved draft is kept on the device per
 * account, like the web builder's local draft, so it survives restarts and is
 * never shown to another account.
 */
export function RecipeBuilderProvider({ children }: PropsWithChildren) {
  const { session } = useSession();
  const userId = session?.id ?? null;
  // A new account gets a new builder, so one account's draft never shows for another.
  return (
    <AccountRecipeBuilder key={userId ?? "signed-out"} userId={userId}>
      {children}
    </AccountRecipeBuilder>
  );
}

function AccountRecipeBuilder({ userId, children }: PropsWithChildren<{ userId: number | null }>) {
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    createRecipeBuilderState(deps, deviceUnitDefaults())
  );
  const persist = userId !== null && Platform.OS !== "web";
  const [ready, setReady] = useState(!persist);
  const account = useMemo<OutboxAccount | null>(
    () => (userId === null ? null : { userId, apiOrigin: normalizeApiOrigin(apiBaseUrl) }),
    [userId]
  );

  useEffect(() => {
    if (!persist || !account) return;
    let cancelled = false;
    draftStore()
      .read(account)
      .catch(() => null)
      .then((draft) => {
        if (cancelled) return;
        if (draft) dispatch({ type: "hydrate", data: draft });
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [account, persist]);

  const [target, setTarget] = useState<RecipeBuilderTarget>({ kind: "new" });
  const view = selectRecipeBuilderView(state);
  const draft = view.data;
  const { isDirty } = state;
  // The latest target for callbacks that must stay the same, such as one
  // run when the builder screen closes.
  const targetRef = useRef(target);
  useEffect(() => {
    targetRef.current = target;
  }, [target]);
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; save: () => void } | null>(null);
  const flush = useCallback(() => {
    const current = pending.current;
    if (!current) return;
    clearTimeout(current.timer);
    pending.current = null;
    current.save();
  }, []);

  // Save after edits settle; an edit before the draft loads would overwrite it.
  // A saved recipe keeps its changes in a file of its own while they are unsaved.
  useEffect(() => {
    if (!persist || !ready || !account) return;
    const store = draftStore();
    const save = target.kind === "new"
      ? () => void store.write(account, draft).catch(() => {})
      : target.kind === "draft"
        ? () => void store.writeDraft(account, target.key, { details: target.details, data: draft }).catch(() => {})
        : isDirty
        ? () => void store.writeEdit(account, target.recipeId, { data: draft, ...target.details }).catch(() => {})
        : () => void store.clearEdit(account, target.recipeId).catch(() => {});
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = { save, timer: setTimeout(() => {
      pending.current = null;
      save();
    }, SAVE_DELAY_MS) };
  }, [account, draft, isDirty, persist, ready, target]);

  // Leaving the app or the account saves at once.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      if (next !== "active") flush();
    });
    return () => {
      subscription.remove();
      flush();
    };
  }, [flush]);

  const reset = useCallback(() => dispatch({ type: "reset", unitDefaults: deviceUnitDefaults() }), []);

  // Opening another recipe while one is loading keeps only the latest.
  const loadId = useRef(0);
  // The load that opened the current target; see `currentSession`.
  const session = useRef(0);

  const startEditing = useCallback(async (recipe: EditableRecipe) => {
    flush();
    const id = ++loadId.current;
    const { id: recipeId, ...saved } = recipe;
    setReady(false);
    const kept = persist && account
      ? await draftStore().readEdit(account, recipeId).catch(() => null)
      : null;
    if (id !== loadId.current) return;
    const current = kept ?? saved;
    dispatch({ type: "hydrate", data: current.data });
    if (kept) dispatch({ type: "markDirty" });
    setTarget({
      kind: "edit",
      recipeId,
      details: { name: current.name, private: current.private, notify: current.notify },
      saved,
      restored: kept !== null
    });
    session.current = id;
    setReady(true);
  }, [account, flush, persist]);

  const setDetails = useCallback((patch: Partial<RecipeDetails>) => {
    setTarget((current) =>
      current.kind === "edit" ? { ...current, details: { ...current.details, ...patch } } : current
    );
    dispatch({ type: "markDirty" });
  }, []);

  // The latest draft, to tell whether anything changed while a save was sent.
  const latestDraft = useRef(draft);
  useEffect(() => {
    latestDraft.current = draft;
  }, [draft]);

  const markSaved = useCallback((saved: RecipeEditDraft) => {
    const current = targetRef.current;
    if (current.kind !== "edit") return;
    const { details } = current;
    // Edits made while the save was on its way stay unsaved.
    const unchanged =
      latestDraft.current === saved.data &&
      details.name.trim() === saved.name &&
      details.private === saved.private &&
      details.notify === saved.notify;
    if (unchanged) dispatch({ type: "markSaved" });
    setTarget((target) =>
      target.kind === "edit"
        ? { ...target, details: unchanged ? { ...target.details, name: saved.name } : target.details, saved, restored: false }
        : target
    );
  }, []);

  const discardChanges = useCallback(() => {
    if (target.kind !== "edit") return;
    const { saved } = target;
    dispatch({ type: "hydrate", data: saved.data });
    setTarget({
      ...target,
      details: { name: saved.name, private: saved.private, notify: saved.notify },
      restored: false
    });
  }, [target]);

  const openDraft = useCallback(async (key: string, resolve: () => Promise<OpenedRecipeDraft>) => {
    flush();
    const id = ++loadId.current;
    setReady(false);
    try {
      const kept = persist && account ? await draftStore().readDraft(account, key).catch(() => null) : null;
      const opened = kept ?? (await resolve());
      if (id !== loadId.current) return;
      dispatch({ type: "hydrate", data: opened.data });
      setTarget({ kind: "draft", key, details: opened.details });
      session.current = id;
    } finally {
      if (id === loadId.current) setReady(true);
    }
  }, [account, flush, persist]);

  const stopEditing = useCallback((options?: { keepChanges?: boolean; session?: number }) => {
    const target = targetRef.current;
    if (target.kind === "new") return;
    if (options?.session !== undefined && options.session !== session.current) return;
    targetRef.current = { kind: "new" };
    session.current = ++loadId.current;
    if (options?.keepChanges) {
      flush();
    } else {
      if (pending.current) clearTimeout(pending.current.timer);
      pending.current = null;
      if (persist && account) {
        const store = draftStore();
        void (target.kind === "edit" ? store.clearEdit(account, target.recipeId) : store.clearDraft(account, target.key))
          .catch(() => {});
      }
    }
    setTarget({ kind: "new" });
    if (!persist || !account) {
      reset();
      return;
    }
    // Back to the new-recipe draft, as it was left.
    setReady(false);
    const id = loadId.current;
    void draftStore()
      .read(account)
      .catch(() => null)
      .then((saved: RecipeBuilderData | null) => {
        if (id !== loadId.current) return;
        if (saved) dispatch({ type: "hydrate", data: saved });
        else reset();
        setReady(true);
      });
  }, [account, flush, persist, reset]);

  const isEditingNow = useCallback(() => targetRef.current.kind === "edit", []);
  const currentSession = useCallback(() => session.current, []);

  const value = useMemo(
    () => ({
      state, view, dispatch, ready, reset, target, startEditing, setDetails, markSaved, discardChanges, openDraft, stopEditing, isEditingNow,
      currentSession
    }),
    [state, view, ready, reset, target, startEditing, setDetails, markSaved, discardChanges, openDraft, stopEditing, isEditingNow, currentSession]
  );
  return <RecipeBuilderContext value={value}>{children}</RecipeBuilderContext>;
}

export function useRecipeBuilder() {
  const value = use(RecipeBuilderContext);
  if (!value) throw new Error("useRecipeBuilder must be used inside RecipeBuilderProvider");
  return value;
}
