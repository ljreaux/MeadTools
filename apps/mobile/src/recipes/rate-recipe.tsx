import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import type { RecipeSource } from "@meadtools/api-client";
import { spacing } from "@meadtools/design-tokens";

import { Button } from "@/components/button";
import { openSignIn } from "@/account/account-required";
import { isConnectionError } from "@/api/errors";
import { Pressable } from "@/components/pressable";
import { Mug } from "@/components/rating-mugs";
import { useRecipeStyles } from "@/components/recipe-view";
import { useApiClient, useSession } from "@/providers/app-providers";

import { userRecipeRating, withRecipeRating } from "./recipe-ratings";

const MUGS = [1, 2, 3, 4, 5] as const;

/**
 * The web's Leave a rating control for another brewer's public recipe: pick
 * 1 to 5 mugs, then save. The account's current rating is selected, and
 * saving again changes it. Each mug is a labelled choice for screen readers.
 */
export function RateRecipe({ recipe }: { recipe: RecipeSource }) {
  const { t } = useTranslation();
  const { colors, styles } = useRecipeStyles();
  const api = useApiClient();
  const { session } = useSession();
  const queryClient = useQueryClient();
  const current = userRecipeRating(recipe.ratings, session?.id);
  const [draft, setDraft] = useState<number | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  const selected = draft ?? current ?? 0;
  const rate = useMutation({
    mutationFn: (rating: number) => api.rateRecipe(recipe.id, rating),
    onSuccess: (result) => {
      const key = ["recipe", session?.id, recipe.id];
      queryClient.setQueryData<RecipeSource>(key, (old) =>
        old && session ? withRecipeRating(old, session.id, result) : old
      );
      // Others may have rated meanwhile; read the recipe and the Public list again.
      void queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({ queryKey: ["public-recipes"] });
      setDraft(null);
      setSaved(result.userRating);
      AccessibilityInfo.announceForAccessibility(
        t("rating.success", { draftRating: result.userRating })
      );
    }
  });
  const changed = draft !== null && draft !== current;

  const choose = (rating: number) => {
    setDraft(rating);
    setSaved(null);
    rate.reset();
  };

  if (!session) {
    return (
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>
          {t("ratings.leave")}
        </Text>
        <Button label={t("mobileGuest.signInToRate")} onPress={openSignIn} />
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>
        {t(current === null ? "ratings.leave" : "mobileCommunity.rateTitle")}
      </Text>
      <Text style={styles.muted}>
        {current === null
          ? t("mobileCommunity.rateHint")
          : t("mobileCommunity.yourRating", { count: current })}
      </Text>
      {/* The heading and hint above give the mugs their context; each mug is a radio button. */}
      <View style={rateStyles.mugs}>
        {MUGS.map((rating) => (
          <Pressable
            accessibilityLabel={t("mobileCommunity.mugs", { count: rating })}
            accessibilityRole="radio"
            accessibilityState={{
              checked: selected === rating,
              disabled: rate.isPending
            }}
            disabled={rate.isPending}
            hitSlop={4}
            key={rating}
            onPress={() => choose(rating)}
            style={({ pressed }) => [rateStyles.mug, pressed && styles.pressed]}
          >
            <Mug
              color={rating <= selected ? colors.accent : colors.border}
              filled={rating <= selected}
              size={32}
            />
          </Pressable>
        ))}
      </View>
      <Button
        disabled={!changed || rate.isPending}
        label={t(
          rate.isPending
            ? "mobileCommunity.savingRating"
            : "mobileCommunity.saveRating"
        )}
        onPress={() => draft !== null && rate.mutate(draft)}
        primary
      />
      {rate.isError ? (
        <Text
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          style={[styles.body, { color: colors.error }]}
        >
          {t(
            isConnectionError(rate.error)
              ? "mobileCommunity.rateOffline"
              : "mobileCommunity.rateError"
          )}
        </Text>
      ) : saved !== null ? (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {t("rating.success", { draftRating: saved })}
        </Text>
      ) : null}
    </View>
  );
}

const rateStyles = StyleSheet.create({
  mugs: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  mug: { alignItems: "center", height: 48, justifyContent: "center", width: 48 }
});
