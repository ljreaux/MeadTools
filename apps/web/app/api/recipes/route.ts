import { NextRequest, NextResponse } from "next/server";
import {
  createRecipe,
  findRecipeFromEarlierSave,
  getAdminRecipesPage
} from "@/lib/db/recipes";
import { requireAdmin, verifyUser } from "@/lib/userAccessFunctions";
import { isRecipeData, RecipeData } from "@/types/recipeData";
/**
 * List recipes as admin
 * @description Admin-only. Returns a paginated list of all recipes, including private recipes.
 * @params AdminRecipesQueryParams
 * @response 200:AdminRecipesPageResponse
 * @responseSet none
 * @add 401:AdminAuthErrorResponse
 * @add 403:AdminAuthErrorResponse
 * @add 404:AdminAuthErrorResponse
 * @add 500:AdminRecipesFetchErrorResponse
 * @auth BearerAuth
 * @tag Admin
 * @ignore
 */
export async function GET(req: NextRequest) {
  try {
    const userOrResponse = await verifyUser(req);
    if (userOrResponse instanceof NextResponse) {
      // Not logged in / invalid token, etc.
      return userOrResponse;
    }

    const isAdmin = await requireAdmin(userOrResponse);
    if (!isAdmin) {
      return NextResponse.json(
        { error: "Forbidden – admin access required." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const page = Number(searchParams.get("page") ?? "1");
    const limit = Number(searchParams.get("limit") ?? "20");
    const query = searchParams.get("query") ?? "";

    const result = await getAdminRecipesPage({ page, limit, query });

    return NextResponse.json(result, { status: 200 });
  } catch (error: any) {
    console.error("Error fetching recipes (admin):", error);
    return NextResponse.json(
      { error: "Failed to fetch recipes" },
      { status: 500 }
    );
  }
}

/**
 * Create recipe
 * @description Creates a recipe for the authenticated user. New clients should send dataV2. With retry, an identical recipe among the newest ones is returned instead of a second copy.
 * @body CreateRecipeRequestBody
 * @response 201:CreateRecipeResponse
 * @responseSet none
 * @add 400:CreateRecipeValidationErrorResponse
 * @add 401:AuthenticatedRouteErrorResponse
 * @add 404:AuthenticatedRouteErrorResponse
 * @add 500:CreateRecipeFailureErrorResponse
 * @auth BearerAuth
 * @tag Recipes
 * @openapi
 */
export async function POST(req: NextRequest) {
  try {
    const userOrResponse = await verifyUser(req);
    if (userOrResponse instanceof NextResponse) return userOrResponse;

    const body = await req.json();

    const {
      name,

      // legacy
      recipeData,
      yanFromSource,
      yanContribution,
      nutrientData,
      advanced,
      nuteInfo,
      primaryNotes,
      secondaryNotes,

      // ✅ new
      dataV2,
      retry,

      private: privateRecipe,
      lastActivityEmailAt,
      activityEmailsEnabled
    }: {
      name?: string;

      recipeData?: string;
      yanFromSource?: string | null;
      yanContribution?: string;
      nutrientData?: string;
      advanced?: boolean;
      nuteInfo?: string | null;
      primaryNotes?: string[];
      secondaryNotes?: string[];

      dataV2?: RecipeData;
      retry?: boolean;

      private?: boolean;
      lastActivityEmailAt?: string | null;
      activityEmailsEnabled?: boolean;
    } = body;

    console.group("[api/recipes POST] incoming body");
    console.log("name", name);
    console.log("has legacy recipeData", Boolean(recipeData));
    console.log("has dataV2", Boolean(dataV2));
    console.log("privateRecipe", privateRecipe);
    console.log("activityEmailsEnabled", activityEmailsEnabled);
    console.groupEnd();

    // ✅ during migration: allow either old or new payload
    if (!name || (!recipeData && !dataV2)) {
      console.error("[api/recipes POST] Missing required recipe payload", {
        name,
        hasRecipeData: Boolean(recipeData),
        hasDataV2: Boolean(dataV2)
      });

      return NextResponse.json(
        { error: "Name and recipe data are required." },
        { status: 400 }
      );
    }

    // Optional: enforce valid v2 shape if present
    if (dataV2 && !isRecipeData(dataV2)) {
      return NextResponse.json(
        { error: "Invalid dataV2 payload." },
        { status: 400 }
      );
    }

    const input = {
      userId: userOrResponse,
      name,

      // legacy (still required if your DB columns are non-nullable)
      recipeData: recipeData ?? "",
      yanFromSource: yanFromSource ?? null,
      yanContribution: yanContribution ?? "",
      nutrientData: nutrientData ?? "",
      advanced: advanced ?? false,
      nuteInfo: nuteInfo ?? null,
      primaryNotes: primaryNotes ?? [],
      secondaryNotes: secondaryNotes ?? [],

      // ✅ new
      dataV2: dataV2,

      private: privateRecipe ?? false,
      activityEmailsEnabled: activityEmailsEnabled ?? false,
      lastActivityEmailAt: lastActivityEmailAt
        ? new Date(lastActivityEmailAt)
        : null
    };
    const recipe =
      (retry === true ? await findRecipeFromEarlierSave(input) : null) ??
      (await createRecipe(input));

    return NextResponse.json({ recipe }, { status: 201 });
  } catch (error: any) {
    console.error("Error creating recipe:", error?.message ?? error);
    return NextResponse.json(
      { error: "Failed to create recipe" },
      { status: 500 }
    );
  }
}
