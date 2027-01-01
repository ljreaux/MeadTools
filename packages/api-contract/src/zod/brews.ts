import { z } from "zod";
import { bottlingSelectionSchema, quantitySchema, quantityUnitSchema } from "@meadtools/inventory-domain";

export const brewStageResponseSchema = z.enum([
  "PLANNED",
  "PRIMARY",
  "SECONDARY",
  "BULK_AGE",
  "STABILIZED",
  "BACKSWEETENED",
  "PACKAGED",
  "COMPLETE",
]);
export const brewEntryTypeResponseSchema = z.enum([
  "NOTE",
  "GRAVITY",
  "VOLUME",
  "TEMPERATURE",
  "PH",
  "ADDITION",
  "NUTRIENT",
  "RACKING",
  "STABILIZATION",
  "BACKSWEETENING",
  "PACKAGING",
  "TASTING",
  "STAGE_CHANGE",
  "ISSUE",
]);
export const temperatureUnitResponseSchema = z.enum(["F", "C", "K"]);
export const gravityUnitResponseSchema = z.enum(["SG", "BRIX"]);
const jsonObjectSchema = z.record(z.string(), z.unknown());

export const brewPathParamsSchema = z.object({ brew_id: z.string() });
export const brewEntryPathParamsSchema = z.object({
  brew_id: z.string(),
  entry_id: z.string(),
});

const brewListItemObjectSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  start_date: z.string(),
  end_date: z.string().nullable(),
  stage: brewStageResponseSchema,
  batch_number: z.number().nullable(),
  current_volume_liters: z.number().nullable(),
  requested_email_alerts: z.boolean(),
  gravity_unit_preference: gravityUnitResponseSchema,
  public: z.boolean(),
  recipe_id: z.number().nullable(),
  recipe_name: z.string().nullable(),
  recipe_private: z.boolean().nullable(),
  entry_count: z.number(),
  latest_gravity: z.number().nullable(),
  /** Selected cover; read it through the cover endpoint. Null skips that request. */
  cover_image_id: z.string().uuid().nullable(),
});
export const brewListItemResponseSchema = brewListItemObjectSchema;
export const brewsResponseSchema = z.object({
  brews: z.array(brewListItemResponseSchema),
});
const brewRecipeSnapshotBaseResponseSchema = z.object({
  // Existing brews can contain snapshots created before these fields existed.
  // Consumers validate dataV2 before deriving recipe targets.
  id: z.number().optional(),
  name: z.string().optional(),
  version: z.number().optional(),
  dataV2: z.unknown().optional(),
  snapshottedAt: z.string().optional(),
  sourceUserId: z.number().nullable().optional(),
  sourceUsername: z.string().nullable().optional(),
});
export const brewRecipeSnapshotResponseSchema = brewRecipeSnapshotBaseResponseSchema.extend({
  previousSnapshots: z.array(brewRecipeSnapshotBaseResponseSchema).optional(),
});
const brewEntryObjectSchema = z.object({
  id: z.string(),
  datetime: z.string(),
  type: brewEntryTypeResponseSchema,
  title: z.string().nullable(),
  note: z.string().nullable(),
  gravity: z.number().nullable(),
  temperature: z.number().nullable(),
  temp_units: temperatureUnitResponseSchema.nullable(),
  data: jsonObjectSchema.nullable(),
  user_id: z.number().nullable(),
});
export const brewEntryResponseSchema = brewEntryObjectSchema;
export const brewEntryWithBrewIdResponseSchema = brewEntryObjectSchema.extend({
  brew_id: z.string(),
});
export const brewEntriesByStageResponseSchema = z.object({
  stage: brewStageResponseSchema,
  entries: z.array(brewEntryResponseSchema),
});
export const brewLinkedDeviceResponseSchema = z.object({
  id: z.string(),
  device_name: z.string().nullable(),
});
export const brewResponseSchema = brewListItemObjectSchema
  .omit({ requested_email_alerts: true })
  .extend({
    requested_email_alerts: z.boolean(),
    recipe_snapshot: brewRecipeSnapshotResponseSchema.nullable(),
    /** Hydrometers attached to this brew. Older servers leave this out. */
    linked_devices: z.array(brewLinkedDeviceResponseSchema).optional(),
    entries: z.array(brewEntryResponseSchema),
    entries_by_stage: z.array(brewEntriesByStageResponseSchema),
  });

export const createBrewRequestBodySchema = z.object({
  recipe_id: z.number(),
  name: z.string().nullable().optional(),
  current_volume_liters: z.number().nullable().optional(),
  /** The new brew's ID. Sending it again returns the same brew. */
  client_brew_id: z.string().uuid().optional(),
});
export const brewIdConflictErrorResponseSchema = z.object({
  error: z.literal("Brew ID is already in use"),
});
const brewMutationResponseObjectSchema = brewListItemObjectSchema
  .omit({ requested_email_alerts: true, entry_count: true })
  .extend({
    requested_email_alerts: z.boolean().nullable(),
    entry_count: z.number(),
  });
export const createBrewResponseSchema = z.object({
  brew: brewMutationResponseObjectSchema,
});
export const brewContainerChangeSchema = z.object({ operation_id: z.string().uuid(), expected_ids: z.array(z.string().uuid()).max(100), equipment_ids: z.array(z.string().uuid()).max(100) }).strict();
export const updateBrewRequestBodySchema = z.object({
  containers: brewContainerChangeSchema.optional(),
  stage_change_datetime: z.string().datetime().optional(),
  name: z.string().nullable().optional(),
  batch_number: z.number().int().positive().nullable().optional(),
  start_date: z.string().datetime().optional(),
  stage: brewStageResponseSchema.optional(),
  current_volume_liters: z.number().nullable().optional(),
  requested_email_alerts: z.boolean().optional(),
  gravity_unit_preference: gravityUnitResponseSchema.optional(),
  public: z.boolean().optional(),
  end_date: z.string().nullable().optional(),
  update_recipe_snapshot: z.boolean().optional(),
  expected_snapshotted_at: z.string().nullable().optional(),
  expected_recipe_content_key: z.string().optional(),
});
export const updateBrewResponseSchema = brewMutationResponseObjectSchema
  .omit({ entry_count: true })
  .nullable();

export const publicRecipeBrewsPathParamsSchema = z.object({ id: z.string() });
export const publicRecipeBrewPathParamsSchema = z.object({
  id: z.string(),
  brew_id: z.string(),
});
export const publicBrewOwnerResponseSchema = z.object({
  displayName: z.string(),
});
const publicBrewListItemObjectSchema = brewListItemObjectSchema
  .omit({ requested_email_alerts: true, recipe_private: true })
  .extend({ owner: publicBrewOwnerResponseSchema.nullable() });
export const publicBrewListItemResponseSchema = publicBrewListItemObjectSchema;
const publicBrewEntryObjectSchema = brewEntryObjectSchema.omit({
  user_id: true,
});
export const publicBrewEntryResponseSchema = publicBrewEntryObjectSchema;
export const publicBrewEntriesByStageResponseSchema = z.object({
  stage: brewStageResponseSchema,
  entries: z.array(publicBrewEntryResponseSchema),
});
export const publicBrewLogResponseSchema = z.object({
  datetime: z.string(),
  temperature: z.number(),
  temp_units: temperatureUnitResponseSchema,
  battery: z.number().nullable(),
  gravity: z.number(),
  calculated_gravity: z.number().nullable(),
});
export const publicBrewDetailResponseSchema =
  publicBrewListItemObjectSchema.extend({
    recipe_snapshot: brewRecipeSnapshotResponseSchema.nullable(),
    entries: z.array(publicBrewEntryResponseSchema),
    entries_by_stage: z.array(publicBrewEntriesByStageResponseSchema),
    logs: z.array(publicBrewLogResponseSchema),
  });
export const publicRecipeBrewsResponseSchema = z.object({
  brews: z.array(publicBrewListItemResponseSchema),
});
export const publicRecipeBrewResponseSchema = z.object({
  brew: publicBrewDetailResponseSchema,
});
export const publicBrewValidationErrorResponseSchema = z.object({
  error: z.enum(["Invalid recipe ID", "Missing brew_id"]),
});
export const publicBrewNotFoundErrorResponseSchema = z.object({
  error: z.literal("Brew not found"),
});
export const publicBrewFetchErrorResponseSchema = z.object({
  error: z.enum([
    "Failed to fetch public brews",
    "Failed to fetch public brew",
  ]),
});

export const brewInventoryUseSchema=z.object({line_key:z.string().min(1).max(200),stock_id:z.string().uuid(),deducted:quantitySchema}).strict();
export const brewInventoryItemsSchema=z.object({mode:z.literal("items"),operation_id:z.string().uuid(),items:z.array(z.object({line_key:z.string().min(1).max(200),stock_id:z.string().uuid().nullable()}).strict()).max(100),expected:z.array(brewInventoryUseSchema).max(100)}).strict();
export const brewInventorySelectionSchema = z.discriminatedUnion("mode", [
  brewInventoryItemsSchema,
  z.object({
    mode: z.literal("deduct"),
    operation_id: z.string().uuid(),
    stock_id: z.string().uuid(),
    expected: z.object({ stock_id: z.string().uuid(), deducted: quantitySchema }).strict().nullable().default(null),
  }).strict(),
  z.object({ mode: z.literal("untracked") }).strict(),
]);
export const brewInventoryOutcomeSchema = z.object({
  status: z.enum(["untracked", "deducted", "premium_unavailable", "reconciliation_required"]),
  balances: z.array(z.object({ stock_id: z.string().uuid(), quantity: quantitySchema })).optional(),
});
export const brewInventoryErrorResponseSchema = z.object({
  error: z.string(),
  code: z.enum([
    "INCOMPATIBLE_UNITS", "QUANTITY_PRECISION", "INVALID_QUANTITY", "INSUFFICIENT_STOCK",
    "NOT_FOUND", "LINK_MISMATCH", "PREMIUM_REQUIRED", "OPERATION_CONFLICT", "STALE_USAGE",
    "USAGE_REMOVED", "ENTRY_MISMATCH", "STOCK_ARCHIVED", "STALE_STOCK", "SELECTION_REQUIRED",
    "INVALID_INVENTORY_REQUEST", "RECONCILIATION_REQUIRED", "STORAGE_IN_USE", "ORGANIZATION_CHANGED",
    "CURRENCY_REQUIRED", "CURRENCY_MISMATCH",
  ]),
  shortage: z.number().nonnegative().optional(),
  unit: quantityUnitSchema.optional(),
});

export const brewBottlingSelectionSchema = bottlingSelectionSchema;

const brewEntryMutationObjectSchema = z.object({
  bottling: brewBottlingSelectionSchema.optional(),
  datetime: z.string().optional(),
  title: z.string().nullable().optional(),
  note: z.string().nullable().optional(),
  gravity: z.number().nullable().optional(),
  temperature: z.number().nullable().optional(),
  temp_units: temperatureUnitResponseSchema.nullable().optional(),
  data: jsonObjectSchema.nullable().optional(),
  inventory: brewInventorySelectionSchema.optional(),
});
export const createBrewEntryRequestBodySchema =
  brewEntryMutationObjectSchema.extend({
    type: brewEntryTypeResponseSchema,
    stage_to: brewStageResponseSchema.optional(),
    client_entry_id: z.string().uuid().optional(),
    /** STAGE_CHANGE only: refuse with 409 unless the brew is in this stage. */
    expected_stage: brewStageResponseSchema.optional(),
  });
export const createBrewEntryBatchRequestBodySchema=z.object({
 operation_id:z.string().uuid(),
 entries:z.array(createBrewEntryRequestBodySchema.omit({bottling:true,expected_stage:true}).extend({type:z.literal('ADDITION'),client_entry_id:z.string().uuid(),inventory:brewInventoryItemsSchema})).min(1).max(50),
}).strict().refine(value=>new Set(value.entries.map(entry=>entry.client_entry_id)).size===value.entries.length,{message:'Entry IDs must be unique'});
export const createBrewEntryResponseSchema = z.object({
  brew: brewResponseSchema,
  inventory: brewInventoryOutcomeSchema.optional(),
});
export const brewEntryIdConflictErrorResponseSchema = z.object({
  error: z.literal("Entry ID is already in use"),
});
export const updateBrewEntryRequestBodySchema = brewEntryMutationObjectSchema;
export const updateBrewEntryResponseSchema = z.object({
  entry: brewEntryWithBrewIdResponseSchema.nullable(),
  inventory: brewInventoryOutcomeSchema.optional(),
});
export const deleteBrewEntryRequestBodySchema = z.object({ inventory: brewInventorySelectionSchema.optional(), bottling: brewBottlingSelectionSchema.optional() }).strict();
export const deleteBrewSuccessResponseSchema = z.object({
  message: z.literal("Brew deleted successfully."),
});
export const deleteBrewEntrySuccessResponseSchema = z.object({
  message: z.literal("Entry deleted successfully."),
  inventory: brewInventoryOutcomeSchema.optional(),
});
export const attachDeviceToBrewRequestBodySchema = z.object({
  device_id: z.string(),
  force: z.boolean().optional(),
});
export const attachDeviceToBrewResponseSchema = z.object({
  message: z.enum(["Device already attached", "Device attached"]),
  device_id: z.string(),
  brew_id: z.string(),
});
export const adoptLogsForBrewRequestBodySchema = z.object({
  device_id: z.string(),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  from_brew_id: z.string().nullable().optional(),
});
export const adoptLogsForBrewResponseSchema = z.object({
  message: z.literal("Logs adopted"),
  adopted_count: z.number(),
  brew_id: z.string(),
  device_id: z.string(),
});

const errorEnum = <T extends string>(values: [T, ...T[]]) =>
  z.object({ error: z.enum(values) });
export const authenticatedRouteErrorResponseSchema = errorEnum([
  "Authorization header missing",
  "Token missing",
  "Invalid token or unauthorized access",
  "Invalid or expired token",
  "User not found",
  "Server misconfiguration",
]);
export const brewValidationErrorResponseSchema = errorEnum([
  "Invalid JSON body",
  "Missing recipe_id",
  "Missing brew_id",
  "Missing entry_id",
  "Invalid client_entry_id",
  "Invalid client_brew_id",
  "Invalid entry request",
  "Invalid recipe_id",
  "Only ongoing brews can update their recipe snapshot",
  "Recipe snapshot not found",
]);
export const brewEntryBadRequestErrorResponseSchema = z.union([
  brewValidationErrorResponseSchema, brewInventoryErrorResponseSchema,
]);
/** A queued stage change found the brew in a different stage; nothing changed. */
export const brewStageConflictErrorResponseSchema = z.object({
  error: z.literal("Brew stage changed"),
  code: z.literal("STAGE_CONFLICT"),
  current_stage: brewStageResponseSchema,
});
export const brewEntryConflictErrorResponseSchema = z.union([
  brewEntryIdConflictErrorResponseSchema, brewInventoryErrorResponseSchema,
  brewStageConflictErrorResponseSchema,
]);
export const brewEntryNotFoundErrorResponseSchema = z.union([
  authenticatedRouteErrorResponseSchema, brewInventoryErrorResponseSchema,
  z.object({ error: z.enum(["Brew not found", "Entry not found"]) }),
]);
export const brewFetchErrorResponseSchema = errorEnum([
  "Failed to fetch brews.",
  "Failed to fetch brew.",
  "Server misconfiguration",
]);
export const brewDetailNotFoundErrorResponseSchema = errorEnum([
  "Brew not found",
  "User not found",
]);
export const brewCreateErrorResponseSchema = errorEnum([
  "Failed to create brew.",
  "Server misconfiguration",
]);
export const brewRecipeNotFoundErrorResponseSchema = errorEnum(["Recipe not found"]);
export const brewSnapshotUpdateErrorResponseSchema = errorEnum([
  "Only ongoing brews can update their recipe snapshot",
  "Recipe snapshot not found",
  "Recipe not available",
  "Brew snapshot changed; review it again",
  "Recipe changed; review it again",
]);
export const brewUpdateErrorResponseSchema = errorEnum([
  "Failed to update brew.",
  "Server misconfiguration",
]);
export const brewDeleteErrorResponseSchema = errorEnum([
  "Failed to delete brew.",
  "Server misconfiguration",
]);
export const brewEntryCreateErrorResponseSchema = errorEnum([
  "Failed to create entry.",
  "Server misconfiguration",
]);
export const brewEntryUpdateErrorResponseSchema = errorEnum([
  "Failed to update entry.",
  "Server misconfiguration",
]);
export const brewEntryDeleteErrorResponseSchema = errorEnum([
  "Failed to delete entry.",
  "Server misconfiguration",
]);
export const brewDeviceActionErrorResponseSchema = errorEnum([
  "Missing device_id",
  "Brew not found",
  "Device not found",
  "Device already attached to another brew",
  "Invalid start_date",
  "Invalid end_date",
  "Failed",
  "Server misconfiguration",
]);
