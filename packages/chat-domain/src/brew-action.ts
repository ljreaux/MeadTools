import { z } from "zod";
import {
  brewActionStages,
  type BrewActionProposal,
} from "@meadtools/brew-domain/action-proposal";

const actionEntryBaseSchema = z.object({
  datetime: z.string().datetime().optional(),
  title: z.string().trim().min(1).max(160).optional(),
  note: z.string().trim().min(1).max(2_000).optional()
});

/** The entries an assistant may propose. Validated when proposed and again by each client. */
export const brewActionEntrySchema = z.discriminatedUnion("type", [
  actionEntryBaseSchema.extend({
    type: z.enum(["NOTE", "TASTING", "ISSUE"]),
    note: z.string().trim().min(1).max(2_000)
  }),
  actionEntryBaseSchema.extend({
    type: z.literal("ADDITION"),
    data: z.object({
      kind: z.enum(["INGREDIENT", "NUTRIENT", "YEAST", "OTHER"]),
      name: z.string().trim().min(1).max(160),
      amount: z.number().positive().optional(),
      unit: z.string().trim().min(1).max(30).optional()
    })
  }),
  actionEntryBaseSchema.extend({
    type: z.literal("GRAVITY"),
    gravity: z.number().min(0.9).max(1.3),
    data: z
      .object({
        readingRole: z.enum(["OG", "FG", "GENERAL"]).optional(),
        source: z.literal("measured").optional()
      })
      .optional()
  }),
  actionEntryBaseSchema.extend({
    type: z.literal("TEMPERATURE"),
    temperature: z.number().min(-50).max(150),
    temp_units: z.enum(["C", "F"])
  }),
  actionEntryBaseSchema.extend({
    type: z.literal("PH"),
    data: z.object({ ph: z.number().min(0).max(14) })
  }),
  actionEntryBaseSchema.extend({
    type: z.literal("VOLUME"),
    data: z.object({
      liters: z.number().positive(),
      displayValue: z.number().positive().optional(),
      displayUnit: z.string().trim().min(1).max(30).optional(),
      startingLiters: z.number().positive().optional()
    })
  }),
  actionEntryBaseSchema.extend({
    type: z.literal("STAGE_CHANGE"),
    stage_to: z.enum(brewActionStages)
  })
]);

export const brewActionProposalSchema = z.object({
  version: z.literal(1),
  kind: z.literal("create_brew_entry"),
  target: z.object({
    brewId: z.string().min(1),
    brewLabel: z.string(),
  }),
  summary: z.string(),
  entry: brewActionEntrySchema,
});

/**
 * The entry to save once the brewer confirms a proposal. Keep one
 * `clientEntryId` per proposal, so a retry after a lost reply can't add the
 * entry twice.
 */
export function brewActionEntryInput(
  proposal: BrewActionProposal,
  clientEntryId: string,
) {
  return { ...proposal.entry, client_entry_id: clientEntryId };
}
