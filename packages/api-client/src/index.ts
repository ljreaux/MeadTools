import {
  chatTurnSubmissionSchema,
  readChatEventStream,
  type ChatTurnSubmission,
  type NativeChatStreamEvent
} from "@meadtools/chat-domain/stream";
import {
  chatConversationIdPathParamsSchema,
  chatConversationListQuerySchema,
  chatPhotoAccessResponseSchema,
  chatPhotoPathParamsSchema,
  chatThreadQuerySchema,
  chatConversationsResponseSchema,
  chatConversationThreadResponseSchema,
  createChatConversationRequestBodySchema,
  createChatConversationResponseSchema,
  updateChatConversationRequestBodySchema,
  updateChatConversationResponseSchema,
  deleteChatConversationResponseSchema
} from "@meadtools/api-contract/chat";
import type {
  ChatConversationListQuery,
  ChatThreadQuery,
  ChatConversationsResponse,
  ChatConversationThreadResponse,
  CreateChatConversationRequestBody,
  CreateChatConversationResponse,
  UpdateChatConversationRequestBody,
  UpdateChatConversationResponse,
  DeleteChatConversationResponse
} from "@meadtools/api-contract/contracts";
import { chatAccessStatusResponseSchema } from "@meadtools/api-contract/admin";
import {
  creditActivityQuerySchema,
  creditActivityResponseSchema
} from "@meadtools/api-contract/credits";
import type {
  ChatAccessStatusResponse,
  CreditActivityQuery,
  CreditActivityResponse
} from "@meadtools/api-contract/contracts";
import type { CreateBrewImageRequestBody } from "@meadtools/api-contract/contracts";
import {
  draftHandoffSchema,
  type DraftHandoff
} from "@meadtools/recipe-workflows/draft-handoff";
import {
  brewImageAccessResponseSchema,
  brewImageMutationResponseSchema,
  brewImageRemovedResponseSchema,
  brewImagesResponseSchema,
  coverImageResponseSchema,
  createBrewImageRequestBodySchema
} from "@meadtools/api-contract/brew-images";
import {
  accountInfoResponseSchema,
  hydrometerAccountResponseSchema,
  hydrometerTokenResponseSchema,
  hydrometerDeviceResponseSchema,
  deleteHydrometerDeviceResponseSchema,
  hydrometerBrewsResponseSchema,
  hydrometerBrewResponseSchema,
  startHydrometerBrewRequestBodySchema,
  startHydrometerBrewResponseSchema,
  endHydrometerBrewResponseSchema,
  hydrometerBrewAlertResponseSchema,
  attachDeviceToBrewResponseSchema,
  adoptLogsForBrewResponseSchema,
  type HydrometerBrewResponse,
  hydrometerLogsResponseSchema,
  hydrometerLogResponseSchema,
  updateHydrometerLogRequestBodySchema,
  deleteHydrometerLogsInRangeResponseSchema,
  type HydrometerLogResponse,
  type UpdateHydrometerLogRequestBody,
  type HydrometerDeviceResponse,
  brewCostResponseSchema,
  inventoryCostExclusionsResponseSchema,
  inventoryCurrencyResponseSchema,
  recipeCostResponseSchema,
  publicCostSummaryResponseSchema,
  updateBrewCostRequestBodySchema,
  updateInventoryCostExclusionsRequestBodySchema,
  updateInventoryCurrencyRequestBodySchema,
  createEquipmentRequestBodySchema,
  equipmentMutationResponseSchema,
  equipmentOverviewResponseSchema,
  updateEquipmentRequestBodySchema,
  createFinishedMeadRequestBodySchema,
  finishedMeadHistoryResponseSchema,
  finishedMeadMutationResponseSchema,
  inventoryOrganizationMutationResponseSchema,
  inventoryStorageHistoryResponseSchema,
  updateFinishedMeadRequestBodySchema,
  updateInventoryOrganizationRequestBodySchema,
  updateInventoryStorageRequestBodySchema,
  additivesResponseSchema,
  accountProfileResponseSchema,
  brewResponseSchema,
  brewInventoryContextResponseSchema,
  finishedMeadOverviewResponseSchema,
  inventoryOrganizationResponseSchema,
  brewsResponseSchema,
  createBrewEntryRequestBodySchema,
  createBrewRequestBodySchema,
  createBrewResponseSchema,
  createRecipeRequestBodySchema,
  createRecipeResponseSchema,
  updateRecipeRequestBodySchema,
  updateRecipeResponseSchema,
  createBrewEntryResponseSchema,
  createInventoryStockRequestBodySchema,
  creditBalanceResponseSchema,
  deleteBrewEntryRequestBodySchema,
  deleteBrewEntrySuccessResponseSchema,
  deleteBrewSuccessResponseSchema,
  getRecipeResponseSchema,
  publicRecipeBrewResponseSchema,
  publicRecipeBrewsResponseSchema,
  rateRecipeResponseSchema,
  createRecipeCommentResponseSchema,
  deleteRecipeCommentResponseSchema,
  recipeCommentsPageResponseSchema,
  updateRecipeCommentResponseSchema,
  publicRecipesPageResponseSchema,
  recipePdfResponseSchema,
  type RecipePdfQueryParams,
  inventoryOverviewResponseSchema,
  inventoryStockHistoryResponseSchema,
  inventoryStockMutationResponseSchema,
  ingredientsResponseSchema,
  nutrientPresetListResponseSchema,
  premiumAccessResponseSchema,
  yeastsResponseSchema,
  updateBrewEntryRequestBodySchema,
  updateAccountProfileInputSchema,
  updateAccountProfileResultSchema,
  updateBrewRequestBodySchema,
  updateBrewResponseSchema,
  updateBrewEntryResponseSchema,
  updateInventoryStockRequestBodySchema,
  loginRequestBodySchema,
  loginSuccessResponseSchema,
  registerRequestBodySchema,
  registerSuccessResponseSchema,
  accountDeletionRequestBodySchema,
  accountDeletionRequestResponseSchema,
  accountDeletionSummaryResponseSchema,
  appleSignInRequestBodySchema,
  appleSignInSuccessResponseSchema,
  recipeDataV2Schema,
  recipeDerivedStateResponseBodySchema,
  refreshTokenRequestBodySchema,
  refreshTokenSuccessResponseSchema,
  releaseEmailPreferencesResponseSchema,
  releaseEmailPreferencesUpdateBodySchema,
  verifyTokenRequestBodySchema,
  verifyTokenSuccessResponseSchema,
  type AccountRecipeResponse,
  type BrewCostResponse,
  type InventoryCostExclusionsResponse,
  type InventoryCurrencyResponse,
  type RecipeCostResponse,
  type PublicBrewDetailResponse,
  type PublicBrewListItemResponse,
  type RateRecipeResponse,
  type DeleteRecipeCommentResponse,
  type RecipeCommentResponse,
  type RecipeCommentsPageResponse,
  type PublicCostSummary,
  type UpdateBrewCostRequestBody,
  type UpdateInventoryCostExclusionsRequestBody,
  type UpdateInventoryCurrencyRequestBody,
  type CreateEquipmentRequestBody,
  type EquipmentMutationResponse,
  type EquipmentOverviewResponse,
  type UpdateEquipmentRequestBody,
  type CreateFinishedMeadRequestBody,
  type FinishedMeadHistoryResponse,
  type FinishedMeadMutationResponse,
  type InventoryOrganizationMutationResponse,
  type InventoryStorageHistoryResponse,
  type UpdateFinishedMeadRequestBody,
  type UpdateInventoryOrganizationRequestBody,
  type UpdateInventoryStorageRequestBody,
  type AdditivesResponse,
  type AccountProfile,
  type UpdateAccountProfileInput,
  type UpdateAccountProfileResult,
  type BrewListItemResponse,
  type BrewResponse,
  type BrewInventoryContextResponse,
  type FinishedMeadOverviewResponse,
  type InventoryOrganizationResponse,
  type CreateBrewEntryRequestBody,
  type CreateBrewRequestBody,
  type CreateBrewResponse,
  type CreateRecipeRequestBody,
  type CreateRecipeResponse,
  type UpdateRecipeRequestBody,
  type CreateInventoryStockRequestBody,
  type CreditBalanceResponse,
  type UpdateBrewRequestBody,
  type UpdateBrewResponse,
  type DeleteBrewEntryRequestBody,
  type DeleteBrewEntrySuccessResponse,
  type DeleteBrewSuccessResponse,
  type GetRecipeResponse,
  type InventoryOverviewResponse,
  type InventoryStockHistoryResponse,
  type InventoryStockMutationResponse,
  type IngredientsResponse,
  type NutrientPresetListResponse,
  type PremiumAccessResponse,
  type YeastsResponse,
  type UpdateBrewEntryRequestBody,
  type UpdateBrewEntryResponse,
  type UpdateInventoryStockRequestBody,
  type LoginRequestBody,
  type LoginSuccessResponse,
  type RegisterRequestBody,
  type AccountDeletionRequestBody,
  type AccountDeletionRequestResponse,
  type AccountDeletionSummaryResponse,
  type AppleSignInRequestBody,
  type AppleSignInSuccessResponse,
  type RegisterSuccessResponse,
  type PublicRecipesPageResponse,
  type RecipeDataV2Input,
  type RecipeDerivedStateResponseBody,
  type RefreshTokenRequestBody,
  type RefreshTokenSuccessResponse,
  type ReleaseEmailPreferencesResponse,
  type ReleaseEmailPreferencesUpdateBody,
  type VerifyTokenSuccessResponse
} from "@meadtools/api-contract";

const premiumStatusFields = {
  entitled: true,
  membershipExpired: true,
  premiumEnabled: true,
  paidThrough: true,
  paymentRestricted: true
} as const;

const premiumStatusSchema =
  premiumAccessResponseSchema.pick(premiumStatusFields);
type PremiumStatus = Pick<
  PremiumAccessResponse,
  keyof typeof premiumStatusFields
>;

export type ApiRequestInit = {
  method: string;
  headers: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
};

export type ApiResponse = {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  /** Optional so existing JSON-only transports remain compatible. */
  body?: {
    getReader(): {
      read(): Promise<{ done: boolean; value?: Uint8Array }>;
      cancel(): Promise<unknown>;
      releaseLock(): void;
    };
  } | null;
};

export type FetchTransport = (
  url: string,
  init: ApiRequestInit
) => Promise<ApiResponse>;

export type MeadToolsApiClientOptions = {
  baseUrl: string;
  fetch: FetchTransport;
  getAccessToken?: () =>
    string | null | undefined | Promise<string | null | undefined>;
};

export class MeadToolsApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown) {
    super(errorMessage(status, body));
    this.name = "MeadToolsApiError";
    this.status = status;
    this.body = body;
  }
}

export class MeadToolsContractError extends Error {
  readonly value: unknown;

  constructor(message: string, value: unknown) {
    super(message);
    this.name = "MeadToolsContractError";
    this.value = value;
  }
}

function errorMessage(status: number, body: unknown) {
  if (
    body &&
    typeof body === "object" &&
    "error" in body &&
    typeof body.error === "string"
  ) {
    return body.error;
  }

  return `MeadTools API request failed with status ${status}`;
}

function normalizeBaseUrl(baseUrl: string) {
  return baseUrl.replace(/\/+$/, "");
}

async function readJson(response: ApiResponse) {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

async function requestHeaders(options: MeadToolsApiClientOptions) {
  const headers: Record<string, string> = {
    accept: "application/json",
    "content-type": "application/json"
  };
  const accessToken = await options.getAccessToken?.();

  if (accessToken) {
    headers.authorization = `Bearer ${accessToken}`;
  }

  return headers;
}

/** Page options for a recipe's comments or replies; the server allows 1 to 100 per page. */
export type RecipeCommentPageInput = {
  limit?: number;
  cursor?: string | null;
  order?: "asc" | "desc";
};

function commentPageQuery(input: RecipeCommentPageInput) {
  const params = new URLSearchParams();
  if (input.limit !== undefined) params.set("limit", String(input.limit));
  if (input.cursor) params.set("cursor", input.cursor);
  if (input.order) params.set("order", input.order);
  const query = params.toString();
  return query ? `?${query}` : "";
}

function parseCommentsPage(body: unknown): RecipeCommentsPageResponse {
  const parsed = recipeCommentsPageResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new MeadToolsContractError(
      "Recipe comments response does not match the MeadTools API contract",
      body
    );
  }
  return parsed.data;
}

function parseHydrometerResponse<T>(
  schema: {
    safeParse(value: unknown): { success: true; data: T } | { success: false };
  },
  value: unknown
): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success)
    throw new MeadToolsContractError(
      "Hydrometer response does not match the MeadTools API contract",
      value
    );
  return parsed.data;
}

export function createMeadToolsApiClient(options: MeadToolsApiClientOptions) {
  const baseUrl = normalizeBaseUrl(options.baseUrl);

  async function request(path: string, init: Omit<ApiRequestInit, "headers">) {
    const response = await options.fetch(`${baseUrl}${path}`, {
      ...init,
      headers: await requestHeaders(options)
    });
    const body = await readJson(response);

    if (!response.ok) {
      throw new MeadToolsApiError(response.status, body);
    }

    return body;
  }

  // Setup responses may contain a private device token. Keep response bodies out of errors.
  async function secretRequest(path: string, method: string) {
    try {
      return await request(path, { method });
    } catch (error) {
      if (error instanceof MeadToolsApiError)
        throw new MeadToolsApiError(error.status, undefined);
      throw new Error("Hydrometer setup request failed");
    }
  }

  function parseInventoryPayload<T>(
    schema: {
      safeParse(
        value: unknown
      ): { success: true; data: T } | { success: false };
    },
    value: unknown,
    label: string
  ): T {
    const parsed = schema.safeParse(value);
    if (!parsed.success)
      throw new MeadToolsContractError(
        `${label} does not match the MeadTools API contract`,
        value
      );
    return parsed.data;
  }

  return {
    /** Lists owned devices without retaining the account's setup token in caches. */
    async listHydrometerDevices(): Promise<HydrometerDeviceResponse[]> {
      const body = await request("/api/hydrometer", { method: "GET" });
      const parsed = hydrometerAccountResponseSchema.safeParse(body);
      if (!parsed.success) {
        // The response contains a setup token. Do not attach it to an error.
        throw new MeadToolsContractError(
          "Hydrometer response does not match the MeadTools API contract",
          undefined
        );
      }
      return parsed.data.devices;
    },

    /** Deliberate, uncached setup read. Call only after the user requests the token. */
    async getHydrometerSetupToken(): Promise<string | null> {
      const result = hydrometerAccountResponseSchema.safeParse(
        await secretRequest("/api/hydrometer", "GET")
      );
      if (!result.success)
        throw new MeadToolsContractError(
          "Invalid hydrometer setup response",
          undefined
        );
      return result.data.hydro_token;
    },

    /** Replaces the existing token; callers must explain that devices need updating. */
    async generateHydrometerSetupToken(): Promise<string> {
      const result = hydrometerTokenResponseSchema.safeParse(
        await secretRequest("/api/hydrometer/token", "POST")
      );
      if (!result.success || !result.data.token)
        throw new MeadToolsContractError(
          "Invalid hydrometer token response",
          undefined
        );
      return result.data.token;
    },

    async updateHydrometerCoefficients(
      deviceId: string,
      coefficients: readonly number[]
    ) {
      if (
        !deviceId ||
        coefficients.length !== 4 ||
        !coefficients.every(Number.isFinite)
      )
        throw new MeadToolsContractError(
          "Four finite calibration coefficients are required",
          undefined
        );
      return parseHydrometerResponse(
        hydrometerDeviceResponseSchema,
        await request(
          `/api/hydrometer/device/${encodeURIComponent(deviceId)}`,
          { method: "PATCH", body: JSON.stringify({ coefficients }) }
        )
      );
    },

    async deleteHydrometerDevice(deviceId: string) {
      if (!deviceId)
        throw new MeadToolsContractError("A device is required", undefined);
      return parseHydrometerResponse(
        deleteHydrometerDeviceResponseSchema,
        await request(
          `/api/hydrometer/device/${encodeURIComponent(deviceId)}`,
          { method: "DELETE" }
        )
      );
    },

    async listHydrometerBrews(): Promise<HydrometerBrewResponse[]> {
      return parseHydrometerResponse(
        hydrometerBrewsResponseSchema,
        await request("/api/hydrometer/brew", { method: "GET" })
      );
    },

    async startHydrometerBrew(
      deviceId: string,
      name: string
    ): Promise<HydrometerBrewResponse> {
      const input = { device_id: deviceId, brew_name: name.trim() };
      if (
        !input.device_id ||
        !input.brew_name ||
        !startHydrometerBrewRequestBodySchema.safeParse(input).success
      )
        throw new MeadToolsContractError(
          "A device and brew name are required",
          undefined
        );
      const pair = parseHydrometerResponse(
        startHydrometerBrewResponseSchema,
        await request("/api/hydrometer/brew", {
          method: "POST",
          body: JSON.stringify(input)
        })
      );
      const brew = pair.find(
        (item): item is HydrometerBrewResponse => "start_date" in item
      );
      if (!brew)
        throw new MeadToolsContractError(
          "Started brew missing from response",
          undefined
        );
      return brew;
    },

    async renameHydrometerBrew(
      brewId: string,
      name: string
    ): Promise<HydrometerBrewResponse> {
      if (!brewId || !name.trim())
        throw new MeadToolsContractError(
          "A brew and non-empty name are required",
          undefined
        );
      return parseHydrometerResponse(
        hydrometerBrewResponseSchema,
        await request("/api/hydrometer/brew", {
          method: "PATCH",
          body: JSON.stringify({ brew_id: brewId, brew_name: name.trim() })
        })
      );
    },

    async endHydrometerBrew(
      brewId: string,
      deviceId: string
    ): Promise<HydrometerBrewResponse> {
      if (!brewId || !deviceId)
        throw new MeadToolsContractError(
          "A brew and device are required",
          undefined
        );
      const pair = parseHydrometerResponse(
        endHydrometerBrewResponseSchema,
        await request("/api/hydrometer/brew", {
          method: "PATCH",
          body: JSON.stringify({ brew_id: brewId, device_id: deviceId })
        })
      );
      const brew = pair.find(
        (item): item is HydrometerBrewResponse => "start_date" in item
      );
      if (!brew)
        throw new MeadToolsContractError(
          "Ended brew missing from response",
          undefined
        );
      return brew;
    },

    async unlinkHydrometerDevice(brewId: string, deviceId: string) {
      if (!brewId || !deviceId)
        throw new MeadToolsContractError(
          "A brew and device are required",
          undefined
        );
      return parseHydrometerResponse(
        endHydrometerBrewResponseSchema,
        await request("/api/brews", {
          method: "PATCH",
          body: JSON.stringify({ brew_id: brewId, device_id: deviceId })
        })
      );
    },

    async attachHydrometerDevice(brewId: string, deviceId: string) {
      if (!brewId || !deviceId)
        throw new MeadToolsContractError(
          "A brew and device are required",
          undefined
        );
      return parseHydrometerResponse(
        attachDeviceToBrewResponseSchema,
        await request(
          `/api/brews/${encodeURIComponent(brewId)}/attach-device`,
          { method: "POST", body: JSON.stringify({ device_id: deviceId }) }
        )
      );
    },

    async importUnassignedHydrometerLogs(brewId: string, deviceId: string) {
      if (!brewId || !deviceId)
        throw new MeadToolsContractError(
          "A brew and device are required",
          undefined
        );
      return parseHydrometerResponse(
        adoptLogsForBrewResponseSchema,
        await request(`/api/brews/${encodeURIComponent(brewId)}/adopt-logs`, {
          method: "POST",
          body: JSON.stringify({ device_id: deviceId })
        })
      );
    },

    async linkHydrometerBrewRecipe(
      brewId: string,
      recipeId: number
    ): Promise<HydrometerBrewResponse> {
      if (!brewId || !Number.isSafeInteger(recipeId) || recipeId <= 0)
        throw new MeadToolsContractError(
          "A brew and recipe are required",
          undefined
        );
      return parseHydrometerResponse(
        hydrometerBrewResponseSchema,
        await request(`/api/hydrometer/brew/${encodeURIComponent(brewId)}`, {
          method: "PATCH",
          body: JSON.stringify({ recipe_id: recipeId })
        })
      );
    },

    async setHydrometerBrewAlerts(brewId: string, enabled: boolean) {
      if (!brewId)
        throw new MeadToolsContractError("A brew is required", undefined);
      return parseHydrometerResponse(
        hydrometerBrewAlertResponseSchema,
        await request(`/api/hydrometer/brew/${encodeURIComponent(brewId)}`, {
          method: "PATCH",
          body: JSON.stringify({ requested_email_alerts: enabled })
        })
      );
    },

    async listHydrometerLogs(input: {
      deviceId: string;
      startDate: string;
      endDate: string;
    }): Promise<HydrometerLogResponse[]> {
      const start = Date.parse(input.startDate);
      const end = Date.parse(input.endDate);
      if (
        !input.deviceId ||
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start > end
      ) {
        throw new MeadToolsContractError(
          "Invalid hydrometer log range",
          undefined
        );
      }
      const query = new URLSearchParams({
        device_id: input.deviceId,
        start_date: input.startDate,
        end_date: input.endDate
      });
      return parseHydrometerResponse(
        hydrometerLogsResponseSchema,
        await request(`/api/hydrometer/logs?${query}`, { method: "GET" })
      );
    },

    async listBrewHydrometerLogs(
      brewId: string
    ): Promise<HydrometerLogResponse[]> {
      return parseHydrometerResponse(
        hydrometerLogsResponseSchema,
        await request(`/api/hydrometer/logs/${encodeURIComponent(brewId)}`, {
          method: "GET"
        })
      );
    },

    async updateHydrometerLog(
      logId: string,
      deviceId: string,
      input: UpdateHydrometerLogRequestBody
    ): Promise<HydrometerLogResponse> {
      const parsed = updateHydrometerLogRequestBodySchema.safeParse(input);
      if (!parsed.success)
        throw new MeadToolsContractError(
          "Invalid hydrometer log update",
          input
        );
      return parseHydrometerResponse(
        hydrometerLogResponseSchema,
        await request(
          `/api/hydrometer/logs/${encodeURIComponent(logId)}?device_id=${encodeURIComponent(deviceId)}`,
          { method: "PATCH", body: JSON.stringify(parsed.data) }
        )
      );
    },

    async deleteHydrometerLog(
      logId: string,
      deviceId: string
    ): Promise<HydrometerLogResponse> {
      return parseHydrometerResponse(
        hydrometerLogResponseSchema,
        await request(
          `/api/hydrometer/logs/${encodeURIComponent(logId)}?device_id=${encodeURIComponent(deviceId)}`,
          { method: "DELETE" }
        )
      );
    },

    async deleteHydrometerLogsInRange(input: {
      deviceId: string;
      startDate: string;
      endDate: string;
    }) {
      const start = Date.parse(input.startDate);
      const end = Date.parse(input.endDate);
      if (
        !input.deviceId ||
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start > end
      )
        throw new MeadToolsContractError(
          "Invalid hydrometer log range",
          undefined
        );
      const query = new URLSearchParams({
        device_id: input.deviceId,
        start_date: input.startDate,
        end_date: input.endDate
      });
      return parseHydrometerResponse(
        deleteHydrometerLogsInRangeResponseSchema,
        await request(`/api/hydrometer/logs/range?${query}`, {
          method: "DELETE"
        })
      );
    },

    async login(input: LoginRequestBody): Promise<LoginSuccessResponse> {
      if (!loginRequestBodySchema.safeParse(input).success) {
        throw new MeadToolsContractError(
          "Login request does not match the MeadTools API contract",
          input
        );
      }

      const body = await request("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(input)
      });
      const parsed = loginSuccessResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Login response does not match the MeadTools API contract",
          body
        );
      }

      return parsed.data;
    },

    /**
     * Signs in with Apple's identity token (iOS). The server answers 404,
     * with the address, when no account matches; retry with `createAccount`
     * only after the person agreed.
     */
    async signInWithApple(
      input: AppleSignInRequestBody
    ): Promise<AppleSignInSuccessResponse> {
      if (!appleSignInRequestBodySchema.safeParse(input).success) {
        throw new MeadToolsContractError(
          "Apple sign-in request does not match the MeadTools API contract",
          input
        );
      }

      const body = await request("/api/auth/apple", {
        method: "POST",
        body: JSON.stringify(input)
      });
      const parsed = appleSignInSuccessResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Apple sign-in response does not match the MeadTools API contract",
          body
        );
      }

      return parsed.data;
    },

    /** Creates a password account and returns its session. */
    async register(
      input: RegisterRequestBody
    ): Promise<RegisterSuccessResponse> {
      if (!registerRequestBodySchema.safeParse(input).success) {
        throw new MeadToolsContractError(
          "Registration request does not match the MeadTools API contract",
          input
        );
      }

      const body = await request("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(input)
      });
      const parsed = registerSuccessResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Registration response does not match the MeadTools API contract",
          body
        );
      }

      return parsed.data;
    },

    /**
     * Signs in with a Google ID token. With `createAccount`, a missing
     * account is created for the Google address; without it the server
     * answers 404. Send it only after the person agreed.
     */
    async signInWithGoogle(
      idToken: string,
      options: { createAccount?: boolean } = {}
    ): Promise<VerifyTokenSuccessResponse> {
      const input = {
        token: idToken,
        provider: "google" as const,
        ...(options.createAccount ? { createAccount: true } : {})
      };

      if (!verifyTokenRequestBodySchema.safeParse(input).success) {
        throw new MeadToolsContractError(
          "Google sign-in request does not match the MeadTools API contract",
          input
        );
      }

      const body = await request("/api/auth/verify-token", {
        method: "POST",
        body: JSON.stringify(input)
      });
      const parsed = verifyTokenSuccessResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Google sign-in response does not match the MeadTools API contract",
          body
        );
      }

      return parsed.data;
    },

    async refreshAccessToken(
      input: RefreshTokenRequestBody
    ): Promise<RefreshTokenSuccessResponse> {
      if (!refreshTokenRequestBodySchema.safeParse(input).success) {
        throw new MeadToolsContractError(
          "Refresh request does not match the MeadTools API contract",
          input
        );
      }

      const body = await request("/api/auth/refresh", {
        method: "POST",
        body: JSON.stringify(input)
      });
      const parsed = refreshTokenSuccessResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Refresh response does not match the MeadTools API contract",
          body
        );
      }

      return parsed.data;
    },

    async calculateRecipeDerived(
      recipeData: RecipeDataV2Input
    ): Promise<RecipeDerivedStateResponseBody> {
      if (!recipeDataV2Schema.safeParse(recipeData).success) {
        throw new MeadToolsContractError(
          "Recipe data does not match the MeadTools API contract",
          recipeData
        );
      }

      const body = await request("/api/recipes/derived", {
        method: "POST",
        body: JSON.stringify(recipeData)
      });
      const parsed = recipeDerivedStateResponseBodySchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Response does not match the MeadTools API contract",
          body
        );
      }

      return parsed.data;
    },

    async getAccountProfile(): Promise<AccountProfile> {
      const body = await request("/api/auth/account-info", { method: "GET" });
      const parsed = accountProfileResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Invalid account profile response",
          parsed.error.issues
        );
      }

      return parsed.data.user;
    },

    async updateAccountProfile(
      input: UpdateAccountProfileInput
    ): Promise<UpdateAccountProfileResult> {
      const update = updateAccountProfileInputSchema.safeParse(input);
      if (!update.success) {
        throw new MeadToolsContractError(
          "Invalid account profile update",
          update.error.issues
        );
      }

      const body = await request("/api/auth/account-info", {
        method: "PATCH",
        body: JSON.stringify(update.data)
      });
      const parsed = updateAccountProfileResultSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Invalid account profile update response",
          parsed.error.issues
        );
      }

      return parsed.data;
    },

    async getPremiumStatus(): Promise<PremiumStatus> {
      const body = await request("/api/account/premium", { method: "GET" });
      const parsed = premiumStatusSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Invalid Premium status response",
          parsed.error.issues
        );
      }

      return parsed.data;
    },

    async *streamChatMessage(
      input: ChatTurnSubmission,
      config: { signal?: AbortSignal } = {}
    ): AsyncGenerator<NativeChatStreamEvent> {
      const parsed = chatTurnSubmissionSchema.safeParse(input);
      if (!parsed.success)
        throw new MeadToolsContractError(
          "Invalid chat message",
          parsed.error.issues
        );
      const { conversationId, clientMessageId, message, photo } = parsed.data;
      const response = await options.fetch(`${baseUrl}/api/chat/recipe`, {
        method: "POST",
        headers: {
          ...(await requestHeaders(options)),
          accept: "text/event-stream"
        },
        signal: config.signal,
        body: JSON.stringify({
          threadId: conversationId,
          runId: clientMessageId,
          state: {},
          tools: [],
          context: [],
          messages: [{ id: clientMessageId, role: "user", content: message }],
          forwardedProps: {
            conversationId,
            clientMessageId,
            ...(photo ? { photo } : {})
          }
        })
      });
      if (!response.ok)
        throw new MeadToolsApiError(response.status, await readJson(response));
      const reader = response.body?.getReader();
      if (!reader)
        throw new MeadToolsContractError(
          "Chat transport does not support streaming",
          null
        );
      async function* chunks() {
        try {
          while (true) {
            if (config.signal?.aborted) throw new Error("Chat stream aborted");
            const next = await reader!.read();
            if (config.signal?.aborted) throw new Error("Chat stream aborted");
            if (next.done) return;
            if (next.value) yield next.value;
          }
        } finally {
          await reader!.cancel().catch(() => undefined);
          reader!.releaseLock();
        }
      }
      yield* readChatEventStream(chunks(), {
        threadId: conversationId,
        runId: clientMessageId
      });
    },

    async listChatConversations(
      input: ChatConversationListQuery = {}
    ): Promise<ChatConversationsResponse> {
      const query = chatConversationListQuerySchema.safeParse(input);
      if (!query.success)
        throw new MeadToolsContractError(
          "Invalid conversation query",
          query.error.issues
        );
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(query.data)) {
        if (value !== undefined) params.set(key, String(value));
      }
      const body = await request(
        `/api/chat/conversations${params.size ? `?${params}` : ""}`,
        { method: "GET" }
      );
      const parsed = chatConversationsResponseSchema.safeParse(body);
      if (!parsed.success)
        throw new MeadToolsContractError(
          "Invalid conversation list",
          parsed.error.issues
        );
      return parsed.data;
    },

    async createChatConversation(
      input: CreateChatConversationRequestBody = {}
    ): Promise<CreateChatConversationResponse> {
      const draft = createChatConversationRequestBodySchema.safeParse(input);
      if (!draft.success)
        throw new MeadToolsContractError(
          "Invalid conversation",
          draft.error.issues
        );
      const body = await request("/api/chat/conversations", {
        method: "POST",
        body: JSON.stringify(draft.data)
      });
      const parsed = createChatConversationResponseSchema.safeParse(body);
      if (!parsed.success)
        throw new MeadToolsContractError(
          "Invalid created conversation",
          parsed.error.issues
        );
      return parsed.data;
    },

    async getChatThread(
      conversationId: string,
      input: ChatThreadQuery = {}
    ): Promise<ChatConversationThreadResponse> {
      const path = chatConversationIdPathParamsSchema.safeParse({
        conversationId
      });
      const query = chatThreadQuerySchema.safeParse(input);
      if (!path.success || !query.success)
        throw new MeadToolsContractError("Invalid conversation request", {
          conversationId,
          input
        });
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(query.data)) {
        if (value !== undefined) params.set(key, String(value));
      }
      const body = await request(
        `/api/chat/conversations/${path.data.conversationId}${params.size ? `?${params}` : ""}`,
        { method: "GET" }
      );
      const parsed = chatConversationThreadResponseSchema.safeParse(body);
      if (!parsed.success)
        throw new MeadToolsContractError(
          "Invalid conversation thread",
          parsed.error.issues
        );
      return parsed.data;
    },

    /** A 60-second link to a photo saved in the account's own chat. Never store it. */
    async getChatPhotoAccess(
      photoId: string,
      variant: "image" | "thumbnail" = "image"
    ) {
      const path = chatPhotoPathParamsSchema.safeParse({ photoId });
      if (!path.success)
        throw new MeadToolsContractError(
          "Invalid chat photo",
          path.error.issues
        );
      const body = await request(
        `/api/chat/photos/${path.data.photoId}?variant=${variant}`,
        { method: "GET" }
      );
      const parsed = chatPhotoAccessResponseSchema.safeParse(body);
      if (!parsed.success)
        throw new MeadToolsContractError(
          "Invalid chat photo link",
          parsed.error.issues
        );
      return parsed.data;
    },

    async updateChatConversation(
      conversationId: string,
      input: UpdateChatConversationRequestBody
    ): Promise<UpdateChatConversationResponse> {
      const path = chatConversationIdPathParamsSchema.safeParse({
        conversationId
      });
      const update = updateChatConversationRequestBodySchema.safeParse(input);
      if (!path.success || !update.success)
        throw new MeadToolsContractError("Invalid conversation update", {
          conversationId,
          input
        });
      const body = await request(
        `/api/chat/conversations/${path.data.conversationId}`,
        { method: "PATCH", body: JSON.stringify(update.data) }
      );
      const parsed = updateChatConversationResponseSchema.safeParse(body);
      if (!parsed.success)
        throw new MeadToolsContractError(
          "Invalid updated conversation",
          parsed.error.issues
        );
      return parsed.data;
    },

    async deleteChatConversation(
      conversationId: string
    ): Promise<DeleteChatConversationResponse> {
      const path = chatConversationIdPathParamsSchema.safeParse({
        conversationId
      });
      if (!path.success)
        throw new MeadToolsContractError(
          "Invalid conversation ID",
          path.error.issues
        );
      const body = await request(
        `/api/chat/conversations/${path.data.conversationId}`,
        { method: "DELETE" }
      );
      const parsed = deleteChatConversationResponseSchema.safeParse(body);
      if (!parsed.success)
        throw new MeadToolsContractError(
          "Invalid deleted conversation",
          parsed.error.issues
        );
      return parsed.data;
    },

    async getChatAccess(): Promise<ChatAccessStatusResponse> {
      const body = await request("/api/chat/access", { method: "GET" });
      const parsed = chatAccessStatusResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Invalid chat access response",
          parsed.error.issues
        );
      }
      return parsed.data;
    },

    async getCreditActivity(
      input: CreditActivityQuery = {}
    ): Promise<CreditActivityResponse> {
      const query = creditActivityQuerySchema.safeParse(input);
      if (!query.success) {
        throw new MeadToolsContractError(
          "Invalid credit activity query",
          query.error.issues
        );
      }
      const params = new URLSearchParams();
      if (query.data.cursor !== undefined)
        params.set("cursor", query.data.cursor);
      if (query.data.limit !== undefined)
        params.set("limit", String(query.data.limit));
      const suffix = params.size ? `?${params}` : "";
      const body = await request(`/api/account/credits/history${suffix}`, {
        method: "GET"
      });
      const parsed = creditActivityResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Invalid credit activity response",
          parsed.error.issues
        );
      }
      return parsed.data;
    },

    /** What deleting the signed-in account would remove or end. */
    async getAccountDeletionSummary(): Promise<AccountDeletionSummaryResponse> {
      const body = await request("/api/account/deletion", { method: "GET" });
      const parsed = accountDeletionSummaryResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Invalid account deletion summary",
          parsed.error.issues
        );
      }
      return parsed.data;
    },

    /**
     * Emails the account a one-time link that confirms deletion on the web.
     * Nothing is deleted until that page is confirmed.
     */
    async requestAccountDeletion(
      input: AccountDeletionRequestBody
    ): Promise<AccountDeletionRequestResponse> {
      const valid = accountDeletionRequestBodySchema.safeParse(input);
      if (!valid.success) {
        throw new MeadToolsContractError(
          "Invalid account deletion request",
          valid.error.issues
        );
      }
      const body = await request("/api/account/deletion", {
        method: "POST",
        body: JSON.stringify(valid.data)
      });
      const parsed = accountDeletionRequestResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Invalid account deletion response",
          parsed.error.issues
        );
      }
      return parsed.data;
    },

    async getCreditBalance(): Promise<CreditBalanceResponse> {
      const body = await request("/api/account/credits", { method: "GET" });
      const parsed = creditBalanceResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Invalid credit balance response",
          parsed.error.issues
        );
      }

      return parsed.data;
    },

    async getReleaseEmailPreferences(): Promise<ReleaseEmailPreferencesResponse> {
      const body = await request("/api/account/release-emails", {
        method: "GET"
      });
      const parsed = releaseEmailPreferencesResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Invalid release email preferences",
          parsed.error.issues
        );
      }
      return parsed.data;
    },

    async updateReleaseEmailPreferences(
      input: ReleaseEmailPreferencesUpdateBody
    ): Promise<ReleaseEmailPreferencesResponse> {
      const update = releaseEmailPreferencesUpdateBodySchema.safeParse(input);
      if (!update.success) {
        throw new MeadToolsContractError(
          "Invalid release email preference update",
          update.error.issues
        );
      }
      const body = await request("/api/account/release-emails", {
        method: "PATCH",
        body: JSON.stringify(update.data)
      });
      const parsed = releaseEmailPreferencesResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Invalid release email preferences",
          parsed.error.issues
        );
      }
      return parsed.data;
    },

    async listRecipes(): Promise<AccountRecipeResponse[]> {
      const body = await request("/api/auth/account-info", {
        method: "GET"
      });
      const parsed = accountInfoResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Recipe list response does not match the MeadTools API contract",
          body
        );
      }

      return parsed.data.recipes;
    },

    async getRecipePdf(
      recipeId: number,
      locale: RecipePdfQueryParams["locale"]
    ) {
      const id = encodeURIComponent(String(recipeId));
      const body = await request(
        `/api/recipes/${id}/pdf?locale=${encodeURIComponent(locale)}`,
        {
          method: "GET"
        }
      );
      const parsed = recipePdfResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Recipe PDF response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data;
    },

    /**
     * One page of public recipes, newest first, optionally narrowed by recipe
     * name or owner username. Pages start at 1; the server allows 1 to 50
     * recipes per page and returns an empty page past the end.
     */
    async listPublicRecipes(
      input: { page?: number; limit?: number; query?: string } = {}
    ): Promise<PublicRecipesPageResponse> {
      const params = new URLSearchParams();
      if (input.page !== undefined) params.set("page", String(input.page));
      if (input.limit !== undefined) params.set("limit", String(input.limit));
      const search = input.query?.trim();
      if (search) params.set("query", search);
      const query = params.toString();
      const body = await request(
        `/api/recipes/public${query ? `?${query}` : ""}`,
        { method: "GET" }
      );
      const parsed = publicRecipesPageResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Public recipes response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data;
    },

    /** Brews their owners made public on a public recipe; empty for a private recipe. */
    async listPublicRecipeBrews(
      recipeId: number
    ): Promise<PublicBrewListItemResponse[]> {
      const body = await request(
        `/api/recipes/${encodeURIComponent(String(recipeId))}/brews`,
        { method: "GET" }
      );
      const parsed = publicRecipeBrewsResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Public recipe brews response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data.brews;
    },

    /**
     * Rates another brewer's recipe 1 to 5 mugs, or changes the account's
     * rating. Returns the recipe's new average, count and this rating.
     */
    async rateRecipe(
      recipeId: number,
      rating: number
    ): Promise<RateRecipeResponse["rating"]> {
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        throw new RangeError(
          "A recipe rating is a whole number of mugs from 1 to 5"
        );
      }
      const body = await request(
        `/api/recipes/${encodeURIComponent(String(recipeId))}/ratings`,
        {
          method: "POST",
          body: JSON.stringify({ rating })
        }
      );
      const parsed = rateRecipeResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Recipe rating response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data.rating;
    },

    /**
     * One page of a recipe's top-level comments, oldest first unless
     * `order` is "desc". Deleted comments stay in the list with empty text.
     * `totalCount` counts the top-level comments; pass `nextCursor` back as
     * `cursor` for the next page.
     */
    async listRecipeComments(
      recipeId: number,
      input: RecipeCommentPageInput = {}
    ): Promise<RecipeCommentsPageResponse> {
      const body = await request(
        `/api/recipes/${encodeURIComponent(String(recipeId))}/comments/roots${commentPageQuery(input)}`,
        { method: "GET" }
      );
      return parseCommentsPage(body);
    },

    /** One page of the replies to a recipe comment, in the same shape and order options. */
    async listRecipeCommentReplies(
      recipeId: number,
      commentId: string,
      input: RecipeCommentPageInput = {}
    ): Promise<RecipeCommentsPageResponse> {
      const body = await request(
        `/api/recipes/${encodeURIComponent(String(recipeId))}/comments/${encodeURIComponent(commentId)}/replies${commentPageQuery(input)}`,
        { method: "GET" }
      );
      return parseCommentsPage(body);
    },

    /** Posts a comment on a recipe as the account, or a reply when `parentId` is given. */
    async createRecipeComment(
      recipeId: number,
      input: {
        comment: string;
        parentId?: string | null;
        /** A UUID kept across retries, so a lost reply never posts twice. */
        id?: string;
      }
    ): Promise<RecipeCommentResponse> {
      const body = await request(
        `/api/recipes/${encodeURIComponent(String(recipeId))}/comments`,
        {
          method: "POST",
          body: JSON.stringify({
            comment: input.comment,
            parent_id: input.parentId ?? null,
            ...(input.id ? { client_comment_id: input.id } : {})
          })
        }
      );
      const parsed = createRecipeCommentResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Recipe comment response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data.comment;
    },

    /** Changes the text of one of the account's own comments. */
    async updateRecipeComment(
      commentId: string,
      comment: string
    ): Promise<RecipeCommentResponse> {
      const body = await request(
        `/api/comments/${encodeURIComponent(commentId)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ comment })
        }
      );
      const parsed = updateRecipeCommentResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Recipe comment response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data.comment;
    },

    /** Deletes one of the account's own comments; its replies stay, under a placeholder. */
    async deleteRecipeComment(
      commentId: string
    ): Promise<DeleteRecipeCommentResponse["deleted"]> {
      const body = await request(
        `/api/comments/${encodeURIComponent(commentId)}`,
        { method: "DELETE" }
      );
      const parsed = deleteRecipeCommentResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Recipe comment delete response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data.deleted;
    },

    /** One public brew's read-only tracker data; 404 once it is private or removed. */
    async getPublicRecipeBrew(
      recipeId: number,
      brewId: string
    ): Promise<PublicBrewDetailResponse> {
      const body = await request(
        `/api/recipes/${encodeURIComponent(String(recipeId))}/brews/${encodeURIComponent(brewId)}`,
        { method: "GET" }
      );
      const parsed = publicRecipeBrewResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Public recipe brew response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data.brew;
    },

    /**
     * The recipe's cover, or null. Pass `{ public: true }` for a recipe the
     * account does not own; the server then checks current public visibility.
     */
    async getRecipeCover(recipeId: number, options: { public?: boolean } = {}) {
      const query = options.public ? "?public=true" : "";
      const body = await request(
        `/api/recipes/${encodeURIComponent(String(recipeId))}/cover${query}`,
        {
          method: "GET"
        }
      );
      const parsed = coverImageResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Recipe cover response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data.image;
    },

    /** A short-lived URL for a recipe photo; `public` as for `getRecipeCover`. */
    async getRecipeImageAccess(
      recipeId: number,
      imageId: string,
      options: { public?: boolean; variant?: "image" | "thumbnail" } = {}
    ) {
      const id = encodeURIComponent(String(recipeId));
      const image = encodeURIComponent(imageId);
      const params = new URLSearchParams();
      if (options.public) params.set("public", "true");
      if (options.variant === "thumbnail") params.set("variant", "thumbnail");
      const query = params.toString();
      const body = await request(
        `/api/recipes/${id}/images/${image}${query ? `?${query}` : ""}`,
        { method: "GET" }
      );
      const parsed = brewImageAccessResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Recipe image access response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data;
    },

    /** The brew's photos, whether new uploads are allowed, and the account's storage use. */
    async listBrewImages(brewId: string, options: { public?: boolean } = {}) {
      const query = options.public ? "?public=true" : "";
      const body = await request(
        `/api/brews/${encodeURIComponent(brewId)}/images${query}`,
        { method: "GET" }
      );
      const parsed = brewImagesResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Brew images response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data;
    },

    /**
     * Uploads a prepared photo. Reusing the same `operation_id` makes a retry
     * after a lost response safe: the server returns the original upload.
     */
    async uploadBrewImage(brewId: string, input: CreateBrewImageRequestBody) {
      const payload = createBrewImageRequestBodySchema.parse(input);
      const body = await request(
        `/api/brews/${encodeURIComponent(brewId)}/images`,
        {
          method: "POST",
          body: JSON.stringify(payload)
        }
      );
      const parsed = brewImageMutationResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Brew image upload response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data.image;
    },

    /** Removes a photo; removing it again is safe. */
    async deleteBrewImage(brewId: string, imageId: string) {
      const body = await request(
        `/api/brews/${encodeURIComponent(brewId)}/images/${encodeURIComponent(imageId)}`,
        { method: "DELETE" }
      );
      const parsed = brewImageRemovedResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Brew image removal response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data;
    },

    /** A short-lived URL for one photo, as the full image or the gallery thumbnail. Never store it. */
    async getBrewImageAccess(
      brewId: string,
      imageId: string,
      variant: "image" | "thumbnail" = "image",
      options: { public?: boolean } = {}
    ) {
      const params = new URLSearchParams();
      if (options.public) params.set("public", "true");
      params.set("variant", variant);
      const body = await request(
        `/api/brews/${encodeURIComponent(brewId)}/images/${encodeURIComponent(imageId)}?${params}`,
        { method: "GET" }
      );
      const parsed = brewImageAccessResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Brew image access response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data;
    },

    /** The brew's cover photo (or null) and whether the account may choose one. */
    async getBrewCover(brewId: string, options: { public?: boolean } = {}) {
      const query = options.public ? "?public=true" : "";
      const body = await request(
        `/api/brews/${encodeURIComponent(brewId)}/cover${query}`,
        { method: "GET" }
      );
      const parsed = coverImageResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Brew cover response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data;
    },

    /** Chooses a photo as the cover, or clears the cover with null. */
    async setBrewCover(brewId: string, imageId: string | null) {
      const body = await request(
        `/api/brews/${encodeURIComponent(brewId)}/cover`,
        {
          method: "PATCH",
          body: JSON.stringify({ image_id: imageId })
        }
      );
      const parsed = coverImageResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Brew cover response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data;
    },

    async listBrews(): Promise<BrewListItemResponse[]> {
      const body = await request("/api/brews", { method: "GET" });
      const parsed = brewsResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Brew list response does not match the MeadTools API contract",
          body
        );
      }

      return parsed.data.brews;
    },

    /**
     * A recipe the account owns, or any public recipe, exactly as stored.
     * The response is validated against the contract, but its `dataV2` is
     * returned unparsed: the contract normalizes nutrient settings (numbers to
     * strings, defaults), and brew snapshots are compared against the stored
     * plan, so a normalized copy would always look changed.
     */
    async getRecipe(recipeId: number): Promise<RecipeSource> {
      const body = await request(
        `/api/recipes/${encodeURIComponent(String(recipeId))}`,
        {
          method: "GET"
        }
      );
      const parsed = getRecipeResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Recipe response does not match the MeadTools API contract",
          body
        );
      }

      const stored = (body as { recipe: { dataV2: unknown } }).recipe.dataV2;
      return { ...parsed.data.recipe, dataV2: stored };
    },

    /**
     * Saves a new recipe for the signed-in account. The request is checked
     * against the contract but sent as given, and the saved `dataV2` comes
     * back as stored, like `getRecipe`: the contract would normalize it.
     */
    async createRecipe(input: CreateRecipeRequestBody): Promise<SavedRecipe> {
      if (!createRecipeRequestBodySchema.safeParse(input).success) {
        throw new MeadToolsContractError(
          "Recipe does not match the MeadTools API contract",
          input
        );
      }
      const body = await request("/api/recipes", {
        method: "POST",
        body: JSON.stringify(input)
      });
      const parsed = createRecipeResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Created recipe does not match the MeadTools API contract",
          body
        );
      }
      const stored = (body as { recipe: { dataV2: unknown } }).recipe.dataV2;
      return { ...parsed.data.recipe, dataV2: stored };
    },

    /** Saves changes to an owned recipe; only the fields given change. Sent as given, like `createRecipe`. */
    async updateRecipe(
      recipeId: number,
      input: UpdateRecipeRequestBody
    ): Promise<SavedRecipe> {
      if (!updateRecipeRequestBodySchema.safeParse(input).success) {
        throw new MeadToolsContractError(
          "Recipe changes do not match the MeadTools API contract",
          input
        );
      }
      const body = await request(
        `/api/recipes/${encodeURIComponent(String(recipeId))}`,
        {
          method: "PATCH",
          body: JSON.stringify(input)
        }
      );
      const parsed = updateRecipeResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Updated recipe does not match the MeadTools API contract",
          body
        );
      }
      const stored = (body as { dataV2: unknown }).dataV2;
      return { ...parsed.data, dataV2: stored };
    },

    /**
     * An unsaved recipe draft made for the signed-in account through MCP, by
     * the ID in its builder link. The website resolves the same link at
     * `POST /mcp/draft`, outside the `/api` contract. Missing, expired and
     * other accounts' drafts answer 404. The draft is checked against the
     * shared handoff format and returned as the server sent it.
     */
    async openRecipeDraft(draftId: string): Promise<DraftHandoff> {
      const body = await request("/mcp/draft", {
        method: "POST",
        body: JSON.stringify(draftId)
      });
      if (!draftHandoffSchema.safeParse(body).success) {
        throw new MeadToolsContractError(
          "Recipe draft does not match the MeadTools draft format",
          body
        );
      }
      return body as DraftHandoff;
    },

    /** Permanently deletes an owned brew, its entries and its hydrometer logs. */
    async deleteBrew(brewId: string): Promise<DeleteBrewSuccessResponse> {
      const body = await request(`/api/brews/${encodeURIComponent(brewId)}`, {
        method: "DELETE"
      });
      const parsed = deleteBrewSuccessResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Brew delete response does not match the MeadTools API contract",
          body
        );
      }

      return parsed.data;
    },

    async getBrew(brewId: string): Promise<BrewResponse> {
      const body = await request(`/api/brews/${encodeURIComponent(brewId)}`, {
        method: "GET"
      });
      const parsed = brewResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Brew response does not match the MeadTools API contract",
          body
        );
      }

      return parsed.data;
    },

    /** Starts a private brew from an owned or public recipe and snapshots it. */
    async createBrew(
      input: CreateBrewRequestBody
    ): Promise<CreateBrewResponse["brew"]> {
      if (!createBrewRequestBodySchema.safeParse(input).success) {
        throw new MeadToolsContractError(
          "Brew does not match the MeadTools API contract",
          input
        );
      }

      const body = await request("/api/brews", {
        method: "POST",
        body: JSON.stringify(input)
      });
      const parsed = createBrewResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Created brew response does not match the MeadTools API contract",
          body
        );
      }

      return parsed.data.brew;
    },

    /** Updates brew metadata such as the name, batch, start date, alerts or visibility. */
    async updateBrew(
      brewId: string,
      input: UpdateBrewRequestBody
    ): Promise<UpdateBrewResponse> {
      if (!updateBrewRequestBodySchema.safeParse(input).success) {
        throw new MeadToolsContractError(
          "Brew update does not match the MeadTools API contract",
          input
        );
      }

      const body = await request(`/api/brews/${encodeURIComponent(brewId)}`, {
        method: "PATCH",
        body: JSON.stringify(input)
      });
      const parsed = updateBrewResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Brew update response does not match the MeadTools API contract",
          body
        );
      }

      return parsed.data;
    },

    async createBrewEntry(
      brewId: string,
      input: CreateBrewEntryRequestBody
    ): Promise<BrewResponse> {
      if (!createBrewEntryRequestBodySchema.safeParse(input).success) {
        throw new MeadToolsContractError(
          "Brew entry does not match the MeadTools API contract",
          input
        );
      }

      const body = await request(
        `/api/brews/${encodeURIComponent(brewId)}/entries`,
        {
          method: "POST",
          body: JSON.stringify(input)
        }
      );
      const parsed = createBrewEntryResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Brew entry response does not match the MeadTools API contract",
          body
        );
      }

      return parsed.data.brew;
    },

    /** Owned, non-archived stock and whether the account can deduct from it. */
    async getInventoryOverview(): Promise<InventoryOverviewResponse> {
      const body = await request("/api/account/inventory", { method: "GET" });
      const parsed = inventoryOverviewResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Inventory response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data;
    },

    async getInventoryStock(
      stockId: string
    ): Promise<InventoryStockHistoryResponse> {
      const body = await request(
        `/api/account/inventory/${encodeURIComponent(stockId)}`,
        { method: "GET" }
      );
      const parsed = inventoryStockHistoryResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Stock history does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data;
    },

    async createInventoryStock(
      input: CreateInventoryStockRequestBody
    ): Promise<InventoryStockMutationResponse> {
      const payload = createInventoryStockRequestBodySchema.safeParse(input);
      if (!payload.success) {
        throw new MeadToolsContractError(
          "New stock does not match the MeadTools API contract",
          input
        );
      }
      const body = await request("/api/account/inventory", {
        method: "POST",
        body: JSON.stringify(payload.data)
      });
      const parsed = inventoryStockMutationResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Stock creation response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data;
    },

    async updateInventoryStock(
      stockId: string,
      input: UpdateInventoryStockRequestBody
    ): Promise<InventoryStockMutationResponse> {
      const payload = updateInventoryStockRequestBodySchema.safeParse(input);
      if (!payload.success) {
        throw new MeadToolsContractError(
          "Stock update does not match the MeadTools API contract",
          input
        );
      }
      const body = await request(
        `/api/account/inventory/${encodeURIComponent(stockId)}`,
        { method: "PATCH", body: JSON.stringify(payload.data) }
      );
      const parsed = inventoryStockMutationResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Stock update response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data;
    },

    async getBrewInventory(
      brewId: string
    ): Promise<BrewInventoryContextResponse> {
      const body = await request(
        `/api/brews/${encodeURIComponent(brewId)}/inventory`,
        { method: "GET" }
      );
      const parsed = brewInventoryContextResponseSchema.safeParse(body);
      if (!parsed.success)
        throw new MeadToolsContractError(
          "Brew inventory does not match the MeadTools API contract",
          body
        );
      return parsed.data;
    },

    async getFinishedMeads(): Promise<FinishedMeadOverviewResponse> {
      const body = await request("/api/account/inventory/meads", {
        method: "GET"
      });
      const parsed = finishedMeadOverviewResponseSchema.safeParse(body);
      if (!parsed.success)
        throw new MeadToolsContractError(
          "Finished meads do not match the MeadTools API contract",
          body
        );
      return parsed.data;
    },

    async getInventoryOrganization(): Promise<InventoryOrganizationResponse> {
      const body = await request("/api/account/inventory/organization", {
        method: "GET"
      });
      const parsed = inventoryOrganizationResponseSchema.safeParse(body);
      if (!parsed.success)
        throw new MeadToolsContractError(
          "Inventory organization does not match the MeadTools API contract",
          body
        );
      return parsed.data;
    },

    async getFinishedMead(
      meadId: string
    ): Promise<FinishedMeadHistoryResponse> {
      const body = await request(
        `/api/account/inventory/meads/${encodeURIComponent(meadId)}`,
        { method: "GET" }
      );
      return parseInventoryPayload(
        finishedMeadHistoryResponseSchema,
        body,
        "Finished mead history"
      );
    },

    async createFinishedMead(
      input: CreateFinishedMeadRequestBody
    ): Promise<FinishedMeadMutationResponse> {
      const payload = parseInventoryPayload(
        createFinishedMeadRequestBodySchema,
        input,
        "New finished mead"
      );
      const body = await request("/api/account/inventory/meads", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      return parseInventoryPayload(
        finishedMeadMutationResponseSchema,
        body,
        "Finished mead creation response"
      );
    },

    async updateFinishedMead(
      meadId: string,
      input: UpdateFinishedMeadRequestBody
    ): Promise<FinishedMeadMutationResponse> {
      const payload = parseInventoryPayload(
        updateFinishedMeadRequestBodySchema,
        input,
        "Finished mead update"
      );
      const body = await request(
        `/api/account/inventory/meads/${encodeURIComponent(meadId)}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload)
        }
      );
      return parseInventoryPayload(
        finishedMeadMutationResponseSchema,
        body,
        "Finished mead update response"
      );
    },

    async updateInventoryOrganization(
      input: UpdateInventoryOrganizationRequestBody
    ): Promise<InventoryOrganizationMutationResponse> {
      const payload = parseInventoryPayload(
        updateInventoryOrganizationRequestBodySchema,
        input,
        "Inventory organization update"
      );
      const body = await request("/api/account/inventory/organization", {
        method: "PATCH",
        body: JSON.stringify(payload)
      });
      return parseInventoryPayload(
        inventoryOrganizationMutationResponseSchema,
        body,
        "Inventory organization update response"
      );
    },

    async getInventoryStorageHistory(
      stockId: string
    ): Promise<InventoryStorageHistoryResponse> {
      const body = await request(
        `/api/account/inventory/storage/${encodeURIComponent(stockId)}`,
        { method: "GET" }
      );
      return parseInventoryPayload(
        inventoryStorageHistoryResponseSchema,
        body,
        "Storage history"
      );
    },

    async updateInventoryStorage(
      stockId: string,
      input: UpdateInventoryStorageRequestBody
    ): Promise<InventoryOrganizationMutationResponse> {
      const payload = parseInventoryPayload(
        updateInventoryStorageRequestBodySchema,
        input,
        "Inventory storage update"
      );
      const body = await request(
        `/api/account/inventory/storage/${encodeURIComponent(stockId)}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload)
        }
      );
      return parseInventoryPayload(
        inventoryOrganizationMutationResponseSchema,
        body,
        "Inventory storage update response"
      );
    },

    async updateInventoryCurrency(
      input: UpdateInventoryCurrencyRequestBody
    ): Promise<InventoryCurrencyResponse> {
      const payload = parseInventoryPayload(
        updateInventoryCurrencyRequestBodySchema,
        input,
        "Inventory currency"
      );
      const body = await request("/api/account/inventory/currency", {
        method: "PUT",
        body: JSON.stringify(payload)
      });
      return parseInventoryPayload(
        inventoryCurrencyResponseSchema,
        body,
        "Inventory currency response"
      );
    },

    async getInventoryCostExclusions(): Promise<InventoryCostExclusionsResponse> {
      const body = await request("/api/account/inventory/cost-exclusions", {
        method: "GET"
      });
      return parseInventoryPayload(
        inventoryCostExclusionsResponseSchema,
        body,
        "Cost exclusions"
      );
    },

    async updateInventoryCostExclusions(
      input: UpdateInventoryCostExclusionsRequestBody
    ): Promise<InventoryCostExclusionsResponse> {
      const payload = parseInventoryPayload(
        updateInventoryCostExclusionsRequestBodySchema,
        input,
        "Cost exclusions update"
      );
      const body = await request("/api/account/inventory/cost-exclusions", {
        method: "PATCH",
        body: JSON.stringify(payload)
      });
      return parseInventoryPayload(
        inventoryCostExclusionsResponseSchema,
        body,
        "Cost exclusions response"
      );
    },

    async getBrewCosts(brewId: string): Promise<BrewCostResponse> {
      const body = await request(
        `/api/brews/${encodeURIComponent(brewId)}/costs`,
        { method: "GET" }
      );
      return parseInventoryPayload(brewCostResponseSchema, body, "Brew costs");
    },

    async updateBrewCosts(
      brewId: string,
      input: UpdateBrewCostRequestBody
    ): Promise<BrewCostResponse> {
      const payload = parseInventoryPayload(
        updateBrewCostRequestBodySchema,
        input,
        "Brew costs update"
      );
      const body = await request(
        `/api/brews/${encodeURIComponent(brewId)}/costs`,
        { method: "POST", body: JSON.stringify(payload) }
      );
      return parseInventoryPayload(
        brewCostResponseSchema,
        body,
        "Brew costs response"
      );
    },

    async getRecipeCosts(recipeId: number): Promise<RecipeCostResponse> {
      const body = await request(
        `/api/recipes/${encodeURIComponent(recipeId)}/costs`,
        { method: "GET" }
      );
      return parseInventoryPayload(
        recipeCostResponseSchema,
        body,
        "Recipe cost estimate"
      );
    },

    /**
     * The cost totals the owner of a public recipe chose to share, or null
     * when they share none or the recipe is private. Never lines or prices.
     */
    async getPublicRecipeCostSummary(
      recipeId: number
    ): Promise<PublicCostSummary | null> {
      const body = await request(
        `/api/recipes/${encodeURIComponent(recipeId)}/costs?public=true`,
        { method: "GET" }
      );
      return parseInventoryPayload(
        publicCostSummaryResponseSchema,
        body,
        "Public recipe cost summary"
      ).summary;
    },

    async getPublicBrewCostSummary(
      brewId: string
    ): Promise<PublicCostSummary | null> {
      const body = await request(
        `/api/brews/${encodeURIComponent(brewId)}/costs?public=true`,
        { method: "GET" }
      );
      return parseInventoryPayload(
        publicCostSummaryResponseSchema,
        body,
        "Public brew cost summary"
      ).summary;
    },

    async getEquipment(): Promise<EquipmentOverviewResponse> {
      const body = await request("/api/account/equipment", { method: "GET" });
      return parseInventoryPayload(
        equipmentOverviewResponseSchema,
        body,
        "Equipment overview"
      );
    },

    async createEquipment(
      input: CreateEquipmentRequestBody
    ): Promise<EquipmentMutationResponse> {
      const payload = parseInventoryPayload(
        createEquipmentRequestBodySchema,
        input,
        "New equipment"
      );
      const body = await request("/api/account/equipment", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      return parseInventoryPayload(
        equipmentMutationResponseSchema,
        body,
        "Equipment creation response"
      );
    },

    async updateEquipment(
      id: string,
      input: UpdateEquipmentRequestBody
    ): Promise<EquipmentMutationResponse> {
      const payload = parseInventoryPayload(
        updateEquipmentRequestBodySchema,
        input,
        "Equipment update"
      );
      const body = await request(
        `/api/account/equipment/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload)
        }
      );
      return parseInventoryPayload(
        equipmentMutationResponseSchema,
        body,
        "Equipment update response"
      );
    },

    /** The public yeast catalog (no sign-in needed). */
    async listYeasts(): Promise<YeastsResponse> {
      const body = await request("/api/yeasts", { method: "GET" });
      const parsed = yeastsResponseSchema.safeParse(body);
      if (!parsed.success)
        throw new MeadToolsContractError(
          "Yeast list does not match the MeadTools API contract",
          body
        );
      return parsed.data;
    },

    /** The public ingredient catalog (no sign-in needed). */
    async listIngredients(): Promise<IngredientsResponse> {
      const body = await request("/api/ingredients", { method: "GET" });
      const parsed = ingredientsResponseSchema.safeParse(body);
      if (!parsed.success)
        throw new MeadToolsContractError(
          "Ingredient list does not match the MeadTools API contract",
          body
        );
      return parsed.data;
    },

    /** The public additive catalog (no sign-in needed). */
    async listAdditives(): Promise<AdditivesResponse> {
      const body = await request("/api/additives", { method: "GET" });
      const parsed = additivesResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Additive list does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data;
    },

    /** Curated presets for the nutrient calculator's Other nutrient (no sign-in needed). */
    async listNutrientPresets(): Promise<NutrientPresetListResponse> {
      const body = await request("/api/nutrient-presets", { method: "GET" });
      const parsed = nutrientPresetListResponseSchema.safeParse(body);
      if (!parsed.success)
        throw new MeadToolsContractError(
          "Nutrient preset list does not match the MeadTools API contract",
          body
        );
      return parsed.data;
    },

    async updateBrewEntry(
      brewId: string,
      entryId: string,
      input: UpdateBrewEntryRequestBody
    ): Promise<UpdateBrewEntryResponse> {
      if (!updateBrewEntryRequestBodySchema.safeParse(input).success) {
        throw new MeadToolsContractError(
          "Brew entry update does not match the MeadTools API contract",
          input
        );
      }
      const body = await request(
        `/api/brews/${encodeURIComponent(brewId)}/entries/${encodeURIComponent(entryId)}`,
        { method: "PATCH", body: JSON.stringify(input) }
      );
      const parsed = updateBrewEntryResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Brew entry update response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data;
    },

    async deleteBrewEntry(
      brewId: string,
      entryId: string,
      input: DeleteBrewEntryRequestBody = {}
    ): Promise<DeleteBrewEntrySuccessResponse> {
      if (!deleteBrewEntryRequestBodySchema.safeParse(input).success) {
        throw new MeadToolsContractError(
          "Brew entry delete does not match the MeadTools API contract",
          input
        );
      }
      const body = await request(
        `/api/brews/${encodeURIComponent(brewId)}/entries/${encodeURIComponent(entryId)}`,
        { method: "DELETE", body: JSON.stringify(input) }
      );
      const parsed = deleteBrewEntrySuccessResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new MeadToolsContractError(
          "Brew entry delete response does not match the MeadTools API contract",
          body
        );
      }
      return parsed.data;
    }
  };
}

/** A recipe with its plan (`dataV2`) exactly as stored on the server. */
export type RecipeSource = Omit<GetRecipeResponse["recipe"], "dataV2"> & {
  dataV2: unknown;
};

/** A recipe just saved, with its plan (`dataV2`) exactly as stored. */
export type SavedRecipe = Omit<CreateRecipeResponse["recipe"], "dataV2"> & {
  dataV2: unknown;
};

export type MeadToolsApiClient = ReturnType<typeof createMeadToolsApiClient>;
