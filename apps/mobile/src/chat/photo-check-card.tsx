import { useState } from "react";
import { Keyboard, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import {
  chatPhotoValueText,
  parseChatPhotoValue,
  type ChatPhotoCheck
} from "@meadtools/chat-domain";
import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { useChatStyles } from "./chat-ui";

/**
 * Lets the brewer confirm or correct numbers read from their photo. It sends
 * them as an ordinary message, so the values used are always ones they sent.
 */
export function ChatPhotoCheckCard({
  checks,
  disabled,
  onSend
}: {
  checks: readonly ChatPhotoCheck[];
  disabled: boolean;
  onSend: (message: string) => void;
}) {
  const styles = useChatStyles();
  const { t } = useTranslation();
  const [values, setValues] = useState(() =>
    checks.map((check) =>
      check.action === "confirm"
        ? chatPhotoValueText(check.name, check.value)
        : ""
    )
  );
  const reading = (name: ChatPhotoCheck["name"]) =>
    t(`chatbotTest.photo.reading.${name}`);

  if (checks.some((check) => check.action === "ask_scale")) {
    return (
      <View style={styles.offerCard}>
        <Text accessibilityRole="header" style={styles.offerTitle}>
          {t("chatbotTest.photo.whichScale")}
        </Text>
        {(["specific_gravity", "brix"] as const).map((scale) => (
          <Button
            key={scale}
            label={reading(scale)}
            disabled={disabled}
            onPress={() =>
              onSend(
                t("chatbotTest.photo.scaleMessage", { scale: reading(scale) })
              )
            }
          />
        ))}
      </View>
    );
  }
  const parsed = values.map(parseChatPhotoValue);
  const valid = parsed.every(Boolean);
  return (
    <View style={styles.offerCard}>
      <Text accessibilityRole="header" style={styles.offerTitle}>
        {t("chatbotTest.photo.checkTitle")}
      </Text>
      <Text style={styles.caption}>
        {t("chatbotTest.photo.checkDescription")}
      </Text>
      {checks.map((check, index) => {
        const label = `${reading(check.name)}${check.unit ? ` (${check.unit})` : ""}`;
        return (
          <View key={index} style={styles.offerField}>
            <Text style={styles.offerLabel}>{label}</Text>
            <TextField
              accessibilityLabel={label}
              keyboardType="decimal-pad"
              editable={!disabled}
              value={values[index]}
              invalid={!parsed[index]}
              onChangeText={(next) =>
                setValues((current) =>
                  current.map((value, i) => (i === index ? next : value))
                )
              }
            />
            {check.action === "confirm" && check.low < check.high ? (
              <Text style={styles.caption}>
                {t("chatbotTest.photo.range", {
                  low: chatPhotoValueText(check.name, check.low),
                  high: chatPhotoValueText(check.name, check.high)
                })}
              </Text>
            ) : null}
          </View>
        );
      })}
      <Button
        primary
        label={t("chatbotTest.photo.confirm")}
        disabled={disabled || !valid}
        onPress={() => {
          Keyboard.dismiss();
          onSend(
            t("chatbotTest.photo.confirmMessage", {
              values: checks
                .map((check, index) =>
                  [reading(check.name), parsed[index], check.unit]
                    .filter(Boolean)
                    .join(" ")
                )
                .join("; ")
            })
          );
        }}
      />
    </View>
  );
}
