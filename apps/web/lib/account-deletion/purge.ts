import type { Prisma } from "@prisma/client";

import { queueBrewImageRemoval } from "@/lib/db/brew-images";

import { deletedAccountEmail } from "./tokens";

type Tx = Prisma.TransactionClient;


/**
 * Removes an account's personal data inside one transaction and leaves the
 * `users` row as an anonymized stub (#669). The stub keeps billing records
 * (Stripe invoices and payments, credit ledger, Ko-fi payments, chat usage
 * metering, manual Premium decisions) and, when chosen, the account's public
 * recipes, which then show without a username.
 *
 * Tables are cleared children first: most user foreign keys are RESTRICT.
 */
export async function purgeAccountData(
  tx: Tx,
  options: { userId: number; email: string; keepPublicRecipes: boolean; now?: Date }
) {
  const { userId: user_id, keepPublicRecipes } = options;
  const now = options.now ?? new Date();

  await tx.$queryRaw`SELECT id FROM users WHERE id = ${user_id} FOR UPDATE`;

  const recipes = await tx.recipes.findMany({ where: { user_id }, select: { id: true, private: true } });
  const keptRecipeIds = keepPublicRecipes ? recipes.filter((recipe) => !recipe.private).map((recipe) => recipe.id) : [];
  const deletedRecipeIds = recipes.map((recipe) => recipe.id).filter((id) => !keptRecipeIds.includes(id));
  const brewIds = (await tx.brews.findMany({ where: { user_id }, select: { id: true } })).map((brew) => brew.id);
  const deviceIds = (await tx.devices.findMany({ where: { user_id }, select: { id: true } })).map((device) => device.id);

  // Photos leave storage through the existing removal queue; kept recipes keep theirs.
  await queueBrewImageRemoval(tx, {
    user_id,
    ...(keptRecipeIds.length ? { OR: [{ recipe_id: null }, { recipe_id: { notIn: keptRecipeIds } }] } : {})
  });

  // Inventory: ledgers and links first, then the records they point at.
  await tx.inventory_adjustments.deleteMany({ where: { user_id } });
  await tx.inventory_allocations.deleteMany({ where: { user_id } });
  await tx.inventory_consumptions.deleteMany({ where: { user_id } });
  await tx.inventory_cost_events.deleteMany({ where: { user_id } });
  await tx.inventory_label_links.deleteMany({ where: { user_id } });
  await tx.inventory_productions.deleteMany({ where: { user_id } });
  await tx.inventory_storage_events.deleteMany({ where: { user_id } });
  await tx.inventory_stock.deleteMany({ where: { user_id } });
  await tx.inventory_bottlings.deleteMany({ where: { user_id } });
  await tx.inventory_meads.deleteMany({ where: { user_id } });
  await tx.inventory_labels.deleteMany({ where: { user_id } });
  await tx.inventory_operations.deleteMany({ where: { user_id } });
  await tx.inventory_cost_exclusions.deleteMany({ where: { user_id } });
  // Locations nest (RESTRICT on parent_id), so remove leaves until none remain.
  for (;;) {
    const { count } = await tx.inventory_locations.deleteMany({ where: { user_id, children: { none: {} } } });
    if (count === 0) break;
  }

  await tx.equipment_assignment_events.deleteMany({ where: { user_id } });
  await tx.equipment.deleteMany({ where: { user_id } });

  // Hydrometer readings, devices, then brews (entries cascade).
  await tx.logs.deleteMany({
    where: { OR: [{ device_id: { in: deviceIds } }, { brew_id: { in: brewIds } }] }
  });
  await tx.devices.deleteMany({ where: { user_id } });
  // Other people's devices and brews may point at this account's brews or
  // deleted recipes; their own copies of the data stay, the links are cleared.
  await tx.devices.updateMany({ where: { brew_id: { in: brewIds } }, data: { brew_id: null } });
  await tx.devices.updateMany({ where: { recipe_id: { in: deletedRecipeIds } }, data: { recipe_id: null } });
  await tx.brews.updateMany({
    where: { recipe_id: { in: deletedRecipeIds }, user_id: { not: user_id } },
    data: { recipe_id: null }
  });
  await tx.brews.deleteMany({ where: { user_id } });

  // Comments: remove those without replies (repeating as threads empty);
  // one that still has replies stays as a "deleted" placeholder.
  for (;;) {
    const { count } = await tx.comments.deleteMany({ where: { user_id, replies: { none: {} } } });
    if (count === 0) break;
  }
  await tx.comments.updateMany({ where: { user_id }, data: { comment: "", deleted_at: now } });
  await tx.recipe_ratings.deleteMany({ where: { user_id } });

  // Recipes (their comments, ratings and activity cascade).
  await tx.recipes.deleteMany({ where: { id: { in: deletedRecipeIds } } });
  if (keptRecipeIds.length) {
    await tx.recipes.updateMany({ where: { id: { in: keptRecipeIds } }, data: { activityEmailsEnabled: false } });
  }

  await tx.chat_conversations.deleteMany({ where: { user_id } });
  await tx.chat_access_grants.deleteMany({ where: { user_id } });

  await tx.mcp_draft_handoffs.deleteMany({ where: { user_id } });
  await tx.mcp_tool_leases.deleteMany({ where: { user_id } });
  await tx.mcp_tool_usage.deleteMany({ where: { user_id } });
  await tx.mcp_rate_buckets.deleteMany({ where: { user_id } });
  await tx.mcp_oauth_sessions.deleteMany({ where: { user_id } });
  await tx.mcp_oauth_codes.deleteMany({ where: { user_id } });
  await tx.mcp_access_tokens.deleteMany({ where: { user_id } });

  await tx.premium_kofi_link_challenges.deleteMany({ where: { user_id } });
  await tx.premium_kofi_links.deleteMany({ where: { user_id } });
  await tx.premium_stripe_checkouts.deleteMany({ where: { user_id } });
  await tx.premium_memberships.updateMany({ where: { user_id, revoked_at: null }, data: { revoked_at: now } });

  await tx.apple_accounts.deleteMany({ where: { user_id } });
  await tx.account_deletion_requests.updateMany({ where: { user_id, used_at: null }, data: { used_at: now } });
  // The web's NextAuth tables are keyed by email (Account and Session cascade).
  await tx.user.deleteMany({ where: { email: options.email } });

  await tx.users.update({
    where: { id: user_id },
    data: {
      email: deletedAccountEmail(user_id),
      password: null,
      google_id: null,
      hydro_token: null,
      public_username: null,
      google_avatar_url: null,
      show_google_avatar: false,
      product_updates_opt_in: null,
      product_updates_last_emailed_date: null,
      inventory_currency: null,
      active: false,
      deleted_at: now
    }
  });

  return { keptRecipeCount: keptRecipeIds.length, deletedRecipeCount: deletedRecipeIds.length };
}
