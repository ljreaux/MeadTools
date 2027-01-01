import { useState } from "react";
import { Alert, Modal, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import type { HydrometerDeviceResponse } from "@meadtools/api-contract";
import { parseHydrometerCoefficients } from "@meadtools/brew-domain/hydrometer-setup";
import { typography } from "@meadtools/design-tokens";
import { Button } from "@/components/button";
import { FormActions } from "@/components/form";
import { TextField } from "@/components/text-field";
import { CalculatorScreen, CalculatorField } from "@/components/calculator-ui";
import { useApiClient } from "@/providers/app-providers";
import { useThemeColors } from "@/hooks/useThemeColors";
import {
  StockCard,
  StockLinkGroup,
  StockLinkRow,
  StockText
} from "@/inventory/stock-ui";
import { numberFormat } from "@/number-format";
import { HydrometerNotice } from "./lifecycle-ui";
import { useHydrometerAction } from "./use-lifecycle";

export function HydrometerDeviceManagement({
  device
}: {
  device: HydrometerDeviceResponse;
}) {
  const { t, i18n } = useTranslation();
  const { colors } = useThemeColors();
  const api = useApiClient();
  const router = useRouter();
  const action = useHydrometerAction();
  const [draft, setDraft] = useState<string[] | null>(null);
  const [saved, setSaved] = useState(false);
  const parsed = draft ? parseHydrometerCoefficients(draft) : null;
  const disabled = action.busy || !action.online;
  const number = numberFormat(i18n.language, { maximumSignificantDigits: 12 });
  const deleteDevice = () =>
    Alert.alert(
      t("iSpindelDashboard.confirm"),
      t("mobileHydrometers.setup.removeConfirm", {
        device:
          device.device_name?.trim() || t("mobileHydrometers.unnamedDevice")
      }),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("iSpindelDashboard.deleteDevice"),
          style: "destructive",
          onPress: () => {
            void (async () => {
              const result = await action.run(() =>
                api.deleteHydrometerDevice(device.id)
              );
              if (result) router.replace("/tools/hydrometers");
            })();
          }
        }
      ]
    );
  return (
    <>
      <StockCard>
        <StockText kind="heading">
          {t("mobileHydrometers.coefficients")}
        </StockText>
        <Text
          selectable
          style={{ color: colors.textMuted, fontSize: typography.size.body }}
        >
          {device.coefficients.length
            ? device.coefficients
                .map((value) => number.format(value))
                .join("; ")
            : t("mobileHydrometers.noCoefficients")}
        </Text>
        {saved ? (
          <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>
            {t("mobileHydrometers.setup.calibrationSaved")}
          </Text>
        ) : null}
        <Button
          label={t("iSpindelDashboard.updateCoefficients")}
          disabled={disabled}
          onPress={() => {
            action.clearFailure();
            setSaved(false);
            setDraft(
              Array.from(
                { length: 4 },
                (_, index) => device.coefficients[index]?.toString() ?? ""
              )
            );
          }}
        />
      </StockCard>
      {draft ? null : <HydrometerNotice failure={action.failure} />}
      <StockLinkGroup>
        <StockLinkRow
          destructive
          first
          label={t("iSpindelDashboard.deleteDevice")}
          disabled={disabled}
          onPress={deleteDevice}
        />
      </StockLinkGroup>
      {draft ? (
        <Modal
          visible
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => {
            if (!action.busy) setDraft(null);
          }}
        >
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
            <CalculatorScreen>
              <Text
                accessibilityRole="header"
                style={[styles.title, { color: colors.text }]}
              >
                {t("mobileHydrometers.coefficients")}
              </Text>
              <Text style={{ color: colors.text }}>
                {t("mobileHydrometers.setup.calibrationHint")}
              </Text>
              <Text style={{ color: colors.text }}>
                {t("mobileHydrometers.setup.formula")}
              </Text>
              {draft.map((value, index) => (
                <CalculatorField
                  key={index}
                  label={t(`mobileHydrometers.setup.coefficient${index}`)}
                >
                  <TextField
                    accessibilityLabel={t(
                      `mobileHydrometers.setup.coefficient${index}`
                    )}
                    value={value}
                    editable={!action.busy}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="numbers-and-punctuation"
                    onChangeText={(next) =>
                      setDraft(
                        (prior) =>
                          prior?.map((item, position) =>
                            position === index ? next : item
                          ) ?? null
                      )
                    }
                  />
                </CalculatorField>
              ))}
              {!parsed ? (
                <Text style={{ color: colors.textMuted }}>
                  {t("mobileHydrometers.setup.invalidCoefficients")}
                </Text>
              ) : null}
              <HydrometerNotice
                failure={action.failure}
                offline={!action.online}
              />
              <FormActions
                label={t(action.busy ? "saving" : "save")}
                busy={action.busy}
                disabled={!action.online || !parsed}
                onCancel={() => setDraft(null)}
                onSave={() => {
                  if (!parsed) return;
                  void (async () => {
                    const result = await action.run(() =>
                      api.updateHydrometerCoefficients(device.id, parsed)
                    );
                    if (result) {
                      setDraft(null);
                      setSaved(true);
                    }
                  })();
                }}
              />
            </CalculatorScreen>
          </SafeAreaView>
        </Modal>
      ) : null}
    </>
  );
}
const styles = StyleSheet.create({
  title: { fontSize: typography.size.title, fontWeight: typography.weight.bold }
});
