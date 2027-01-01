import { queueBrewImageRemoval } from "./brew-images";
type RecipeData = {
  userId: number;
  name: string;

  // legacy
  recipeData: string;
  yanFromSource?: string | null;
  yanContribution: string;
  nutrientData: string;
  advanced?: boolean;
  nuteInfo?: string | null;
  primaryNotes?: string[];
  secondaryNotes?: string[];
  private?: boolean;
  activityEmailsEnabled?: boolean;
  lastActivityEmailAt?: Date | null;

  // new
  dataV2?: RecipeDataV2;
};
import prisma from "@/lib/prisma";
import { RecipeData as RecipeDataV2 } from "@/types/recipeData";
import { Prisma } from "@prisma/client";
import { findRepeatedRecipe } from "@/lib/utils/repeatedRecipe";

export function concatNotes(notes: string[]): string[][] {
  const newNotes = [];
  while (notes.length) newNotes.push(notes.splice(0, 2));

  return newNotes;
}

export async function getAllRecipesForUser(userId: number) {
  try {
    const recipes = await prisma.recipes.findMany({
      where: { user_id: userId },
      include: { users: { select: { public_username: true } } }
    });

    const parsedRecipes = recipes.map((rec) => {
      const primaryNotes = concatNotes(rec.primaryNotes);
      const secondaryNotes = concatNotes(rec.secondaryNotes);
      return {
        ...rec,
        primaryNotes,
        secondaryNotes,
        public_username: rec.users?.public_username || null
      };
    });

    return parsedRecipes;
  } catch (error) {
    console.error("Error fetching recipes for user:", error);
    throw new Error("Failed to fetch recipes.");
  }
}

type RecipesPageOpts = {
  page?: number;
  limit?: number;
  query?: string;
  onlyPublic?: boolean; // if true => private: false, otherwise all recipes
};

async function getRecipesPageBase(opts: RecipesPageOpts) {
  const page = Math.max(1, Number(opts.page) || 1);
  const take = Math.min(Math.max(Number(opts.limit) || 10, 1), 50); // 1–50
  const skip = (page - 1) * take;
  const query = (opts.query ?? "").trim();

  const where: Prisma.recipesWhereInput = {};

  if (opts.onlyPublic) {
    where.private = false;
  }

  if (query) {
    where.AND = [
      {
        OR: [
          { name: { contains: query, mode: "insensitive" } },
          {
            users: {
              public_username: { contains: query, mode: "insensitive" }
            }
          }
        ]
      }
    ];
  }

  const [recipes, totalCount] = await prisma.$transaction([
    prisma.recipes.findMany({
      where,
      skip,
      take,
      include: {
        users: { select: { public_username: true, active: true } }
      },
      orderBy: {
        id: "desc" // or created_at: "desc" if you have it
      }
    }),
    prisma.recipes.count({ where })
  ]);

  if (totalCount === 0) {
    return {
      recipes: [],
      totalCount: 0,
      totalPages: 0,
      page,
      limit: take
    };
  }

  const recipeIds = recipes.map((r) => r.id);

  const ratingRows = await prisma.recipe_ratings.groupBy({
    by: ["recipe_id"],
    where: { recipe_id: { in: recipeIds } },
    _avg: { rating: true },
    _count: { rating: true }
  });

  const ratingMap = new Map<number, { avg: number | null; count: number }>(
    ratingRows.map((r) => [
      r.recipe_id,
      { avg: r._avg.rating, count: r._count.rating }
    ])
  );

  const parsedRecipes = recipes.map((rec) => {
    const primaryNotes = concatNotes(rec.primaryNotes || []);
    const secondaryNotes = concatNotes(rec.secondaryNotes || []);
    const r = ratingMap.get(rec.id);
    const averageRating = r?.avg ?? 0;
    const numberOfRatings = r?.count ?? 0;

    return {
      ...rec,
      // Stored as JSON, so the database can't tell us its type
      dataV2: rec.dataV2 as RecipeDataV2 | null,
      primaryNotes,
      secondaryNotes,
      public_username: rec.users?.active
        ? (rec.users?.public_username ?? "")
        : "",
      averageRating,
      numberOfRatings
    };
  });

  const totalPages = Math.ceil(totalCount / take);

  return {
    recipes: parsedRecipes,
    totalCount,
    totalPages,
    page,
    limit: take
  };
}

// PUBLIC: just a thin wrapper that forces onlyPublic = true
export async function getPublicRecipesPage(opts: {
  page?: number;
  limit?: number;
  query?: string;
}) {
  return getRecipesPageBase({ ...opts, onlyPublic: true });
}

// ADMIN: all recipes (public + private)
export async function getAdminRecipesPage(opts: {
  page?: number;
  limit?: number;
  query?: string;
}) {
  return getRecipesPageBase({ ...opts, onlyPublic: false });
}

/** How many of the account's newest recipes a repeated save is compared with. */
const REPEATED_SAVE_LOOKBACK = 10;

/**
 * The recipe an earlier try of this save already created, when its reply never
 * reached the client; null when the recipe differs or was not created.
 */
export async function findRecipeFromEarlierSave(data: RecipeData) {
  const newest = await prisma.recipes.findMany({
    where: { user_id: data.userId },
    orderBy: { id: "desc" },
    take: REPEATED_SAVE_LOOKBACK
  });
  return findRepeatedRecipe(
    data.dataV2,
    newest.filter(
      (recipe) =>
        recipe.name === data.name &&
        recipe.private === (data.private ?? false) &&
        recipe.activityEmailsEnabled === (data.activityEmailsEnabled ?? false)
    )
  );
}

export async function createRecipe(data: RecipeData) {
  const isV2 = data.dataV2 != null;

  return prisma.recipes.create({
    data: {
      user_id: data.userId,
      name: data.name,

      // ✅ NEW (write when available)
      dataV2: isV2 ? data.dataV2 : undefined,
      version: isV2 ? 2 : 1,

      // ✅ LEGACY (keep during migration; only write if provided)
      recipeData: data.recipeData,
      yanFromSource: data.yanFromSource ?? null,
      yanContribution: data.yanContribution,
      nutrientData: data.nutrientData,
      advanced: data.advanced ?? false,
      nuteInfo: data.nuteInfo ?? null,
      primaryNotes: data.primaryNotes ?? [],
      secondaryNotes: data.secondaryNotes ?? [],

      private: data.private ?? false,
      activityEmailsEnabled: data.activityEmailsEnabled ?? false,
      lastActivityEmailAt: data.lastActivityEmailAt ?? null
    }
  });
}

export async function getRecipeInfo(recipeId: number) {
  try {
    const recipe = await prisma.recipes.findUnique({
      where: { id: recipeId },
      include: {
        users: {
          select: {
            public_username: true,
            active: true
          }
        },

        ratings: {
          select: { rating: true, user_id: true }
        }
      }
    });

    if (!recipe) return null;

    const avgRating =
      recipe.ratings.length > 0
        ? recipe.ratings.reduce((a, r) => a + r.rating, 0) /
          recipe.ratings.length
        : null;

    // Mask the recipe owner’s username if the user is inactive
    const ownerUsername =
      recipe.users && recipe.users.active ? recipe.users.public_username : null;

    return {
      ...recipe,
      users: recipe.users
        ? {
            ...recipe.users,
            public_username: ownerUsername
          }
        : null,
      primaryNotes: concatNotes(recipe.primaryNotes),
      secondaryNotes: concatNotes(recipe.secondaryNotes),
      public_username: ownerUsername,
      averageRating: avgRating
    };
  } catch (error) {
    console.error("Error fetching recipe info:", error);
    throw new Error("Database error");
  }
}
export async function updateRecipe(id: string, rawFields: Partial<RecipeData>) {
  const recipeId = parseInt(id, 10);
  // Covers change only through the cover endpoints, which enforce premium and
  // same-recipe ownership; never accept them from a generic recipe update.
  const fields: Partial<RecipeData> = { ...rawFields };
  delete (fields as { cover_image_id?: unknown }).cover_image_id;

  if (fields.private !== true) {
    return prisma.recipes.update({
      where: { id: recipeId },
      data: fields
    });
  }

  return prisma.$transaction(async (tx) => {
    const recipe = await tx.recipes.update({
      where: { id: recipeId },
      data: fields
    });

    await tx.brews.updateMany({
      where: { recipe_id: recipeId },
      data: { public: false }
    });

    return recipe;
  });
}

export async function deleteRecipe(id: string) {
  return prisma.$transaction(async tx => {
    // Same parent-first lock as brew deletion, so in-flight uploads see a consistent parent.
    await tx.$queryRaw`SELECT id FROM recipes WHERE id = ${Number(id)} FOR UPDATE`;
    await queueBrewImageRemoval(tx, { recipe_id: Number(id) });
    return tx.recipes.delete({ where: { id: Number(id) } });
  });
}
