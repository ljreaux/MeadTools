import { router, Stack } from "expo-router";
import { Pressable, Text } from "react-native";
import { useTranslation } from "react-i18next";

import { useThemeColors } from "@/hooks/useThemeColors";
import { PINNED_TEXT_MAX_SCALE } from "@/recipes/builder-ui";
import { RecipeBuilderProvider } from "@/recipes/recipe-builder-provider";

export const unstable_settings = { anchor: "index" };

function HeaderButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useThemeColors();
  return (
    <Pressable accessibilityRole="button" hitSlop={8} onPress={onPress} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}>
      <Text maxFontSizeMultiplier={PINNED_TEXT_MAX_SCALE} style={{ color: colors.text, fontSize: 17 }}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function RecipesLayout() {
  const { t } = useTranslation();

  return (
    // The builder draft is shared by the builder screens and kept while the tab is open.
    <RecipeBuilderProvider>
      <Stack>
        <Stack.Screen
          name="index"
          options={{
            title: t("mobileNav.recipes"),
            headerRight: () => (
              <HeaderButton label={t("recipeBuilder.homeHeading")} onPress={() => router.push("/recipes/builder")} />
            )
          }}
        />
        <Stack.Screen name="[id]" options={{ title: t("mobileRecipes.detailTitle") }} />
        <Stack.Screen name="[id]/brews/[brewId]" options={{ title: t("mobileCommunity.brewTitle") }} />
        <Stack.Screen name="builder" options={{ title: t("recipeBuilder.homeHeading") }} />
        <Stack.Screen name="draft" options={{ title: t("draftHandoff.title") }} />
        <Stack.Screen name="chat-draft" options={{ title: t("draftHandoff.title") }} />
        <Stack.Screen
          name="save"
          options={({ route }) => ({
            presentation: "modal",
            title: t((route.params as { copy?: string } | undefined)?.copy === "1" ? "changesForm.saveAs" : "recipeForm.title"),
            headerLeft: () => <HeaderButton label={t("cancel")} onPress={() => router.back()} />
          })}
        />
        <Stack.Screen
          name="builder-settings"
          options={{
            presentation: "modal",
            title: t("mobileRecipes.builder.settings"),
            headerRight: () => <HeaderButton label={t("mobileRecipes.builder.done")} onPress={() => router.back()} />
          }}
        />
        <Stack.Screen
          name="primary-targets"
          options={{
            presentation: "modal",
            title: t("primaryTargets.dialogTitle"),
            headerLeft: () => <HeaderButton label={t("cancel")} onPress={() => router.back()} />
          }}
        />
      </Stack>
    </RecipeBuilderProvider>
  );
}
