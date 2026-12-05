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
  type RecipeBuilderDeps,
  type RecipeBuilderState,
  type RecipeBuilderView
} from "@meadtools/recipe-builder";

import { apiBaseUrl } from "@/config/api";
import { normalizeApiOrigin, type OutboxAccount } from "@/outbox/entry-outbox-record";
import { createExpoDocumentFileSystem } from "@/outbox/expo-outbox-file-system";
import { useSession } from "@/providers/app-providers";

import { builderUnitDefaults } from "./recipe-builder-units";
import { createRecipeDraftStore, type RecipeDraftStore } from "./recipe-draft-store";

const deps: RecipeBuilderDeps = { createLineId: () => Crypto.randomUUID() };
const reducer = (state: RecipeBuilderState, action: RecipeBuilderAction) =>
  applyRecipeBuilderAction(state, action, deps);

let sharedStore: RecipeDraftStore | null = null;
const draftStore = () =>
  (sharedStore ??= createRecipeDraftStore(createExpoDocumentFileSystem("meadtools-recipe-drafts")));

/** Waits this long after the last edit before writing the draft. */
const SAVE_DELAY_MS = 400;

type RecipeBuilderContextValue = {
  state: RecipeBuilderState;
  view: RecipeBuilderView;
  dispatch: (action: RecipeBuilderAction) => void;
  /** False until the saved draft has been read (inputs stay disabled). */
  ready: boolean;
  /** Starts a new recipe in the device's preferred units. */
  reset: () => void;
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

  const view = selectRecipeBuilderView(state);
  const draft = view.data;
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; save: () => void } | null>(null);
  const flush = useCallback(() => {
    const current = pending.current;
    if (!current) return;
    clearTimeout(current.timer);
    pending.current = null;
    current.save();
  }, []);

  // Save after edits settle; an edit before the draft loads would overwrite it.
  useEffect(() => {
    if (!persist || !ready || !account) return;
    const save = () => void draftStore().write(account, draft).catch(() => {});
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = { save, timer: setTimeout(() => {
      pending.current = null;
      save();
    }, SAVE_DELAY_MS) };
  }, [account, draft, persist, ready]);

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

  const value = useMemo(
    () => ({ state, view, dispatch, ready, reset }),
    [state, view, ready, reset]
  );
  return <RecipeBuilderContext value={value}>{children}</RecipeBuilderContext>;
}

export function useRecipeBuilder() {
  const value = use(RecipeBuilderContext);
  if (!value) throw new Error("useRecipeBuilder must be used inside RecipeBuilderProvider");
  return value;
}
