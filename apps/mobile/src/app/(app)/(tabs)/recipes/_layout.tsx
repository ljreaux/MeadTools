import { router, Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { AccountButton } from "@/account/account-button";
import { HeaderButton } from "@/components/header-button";
import { AccountRequired } from "@/account/account-required";
import { SplitLayout } from "@/layout/split-layout";
import { useSplitLayoutMode } from "@/layout/use-window-class";
import { RecipeBuilderProvider } from "@/recipes/recipe-builder-provider";

import { RecipeList } from "./index";

export const unstable_settings = { anchor: "index" };

// The builder and imported drafts use the whole window, even beside the list.
const FULL_WIDTH_PATHS = [
  "/recipes/builder",
  "/recipes/draft",
  "/recipes/chat-draft"
];

export default function RecipesLayout() {
  const { t } = useTranslation();
  const split = useSplitLayoutMode() === "split";
  const builderButton = (
    <HeaderButton
      label={t("recipeBuilder.homeHeading")}
      onPress={() => router.push("/recipes/builder")}
    />
  );

  return (
    // The builder draft is shared by the builder screens and kept while the tab is open.
    <RecipeBuilderProvider>
      <SplitLayout
        titleAccessory={<AccountButton />}
        fullWidthPaths={FULL_WIDTH_PATHS}
        sections={[
          {
            rootPath: "/recipes",
            detailPath: /^\/recipes\/(\d+)$/,
            list: <RecipeList />,
            title: t("mobileNav.recipes")
          }
        ]}
      >
        <Stack
          // Building and browsing work without an account; saving needs one.
          screenLayout={({ route, children }) =>
            route.name === "save" ? (
              <AccountRequired area="saveRecipe">{children}</AccountRequired>
            ) : route.name === "chat-draft" ? (
              <AccountRequired area="recipeDraft">{children}</AccountRequired>
            ) : (
              <>{children}</>
            )
          }
        >
          {/* Beside the list the first screen is an empty pane, and the builder
              button moves into the list. */}
          <Stack.Screen
            name="index"
            options={{
              title: split ? "" : t("mobileNav.recipes"),
              headerLeft: split ? undefined : () => <AccountButton />,
              headerRight: split ? undefined : () => builderButton
            }}
          />
          <Stack.Screen
            name="[id]"
            // A link to another recipe opens that recipe, not the one already open.
            getId={({ params }) => params?.id}
            options={{
              // The list beside a recipe is the way back, and switching recipes
              // swaps the pane in place.
              animation: split ? "none" : "default",
              headerBackVisible: !split,
              title: t("mobileRecipes.detailTitle")
            }}
          />
          <Stack.Screen
            name="[id]/brews/[brewId]"
            getId={({ params }) => params?.brewId}
            options={{ title: t("mobileCommunity.brewTitle") }}
          />
          <Stack.Screen
            name="builder"
            options={{ title: t("recipeBuilder.homeHeading") }}
          />
          <Stack.Screen
            name="draft"
            options={{ title: t("draftHandoff.title") }}
          />
          <Stack.Screen
            name="chat-draft"
            options={{ title: t("draftHandoff.title") }}
          />
          <Stack.Screen
            name="save"
            options={({ route }) => ({
              presentation: "modal",
              title: t(
                (route.params as { copy?: string } | undefined)?.copy === "1"
                  ? "changesForm.saveAs"
                  : "recipeForm.title"
              ),
              headerLeft: () => (
                <HeaderButton
                  label={t("cancel")}
                  onPress={() => router.back()}
                />
              )
            })}
          />
          <Stack.Screen
            name="builder-settings"
            options={{
              presentation: "modal",
              title: t("mobileRecipes.builder.settings"),
              headerRight: () => (
                <HeaderButton
                  label={t("mobileRecipes.builder.done")}
                  onPress={() => router.back()}
                />
              )
            }}
          />
          <Stack.Screen
            name="primary-targets"
            options={{
              presentation: "modal",
              title: t("primaryTargets.dialogTitle"),
              headerLeft: () => (
                <HeaderButton
                  label={t("cancel")}
                  onPress={() => router.back()}
                />
              )
            }}
          />
        </Stack>
      </SplitLayout>
    </RecipeBuilderProvider>
  );
}
