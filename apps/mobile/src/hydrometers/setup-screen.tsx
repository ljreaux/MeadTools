import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Linking,
  Platform,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useFocusEffect } from "expo-router";
import { useTranslation } from "react-i18next";
import { hydrometerSetupAddresses } from "@meadtools/brew-domain/hydrometer-setup";
import { radii, spacing, typography } from "@meadtools/design-tokens";
import { Button } from "@/components/button";
import {
  CalculatorNote,
  CalculatorScreen,
  Segmented
} from "@/components/calculator-ui";
import { apiBaseUrl, webPageUrl } from "@/config/api";
import { useApiClient } from "@/providers/app-providers";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useIsOnline } from "@/hooks/useIsOnline";
import {
  StockCard,
  StockLinkGroup,
  StockLinkRow,
  StockText
} from "@/inventory/stock-ui";
import {
  createHydrometerTokenSession,
  type HydrometerTokenState
} from "./token-session";

export function HydrometerSetupScreen() {
  const { t } = useTranslation();
  const api = useApiClient();
  const online = useIsOnline();
  const [device, setDevice] = useState<"iSpindel" | "tilt" | "pill">(
    "iSpindel"
  );
  const [state, setState] = useState<HydrometerTokenState>({
    token: undefined,
    busy: false,
    failed: false
  });
  const [secret] = useState(() => createHydrometerTokenSession(setState));
  const focused = useRef(false);
  const [handoffFailed, setHandoffFailed] = useState(false);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      secret.activate();
      return () => {
        focused.current = false;
        secret.hide();
      };
    }, [secret])
  );
  useEffect(() => {
    const listener = AppState.addEventListener("change", (next) => {
      if (next !== "active") secret.hide();
      else if (focused.current) secret.activate();
    });
    return () => listener.remove();
  }, [secret]);
  const addresses = hydrometerSetupAddresses(apiBaseUrl, state.token);
  function load(generate: boolean) {
    if (!focused.current || AppState.currentState !== "active" || !online)
      return;
    secret.activate();
    void secret.load(() =>
      generate
        ? api.generateHydrometerSetupToken()
        : api.getHydrometerSetupToken()
    );
  }
  const openWeb = () => {
    secret.hide();
    setHandoffFailed(false);
    void Linking.openURL(webPageUrl("/account/hydrometer/setup")).catch(() =>
      setHandoffFailed(true)
    );
  };
  const cloudUrl = (url: string | null | undefined) =>
    url ? (
      <SetupValue value={url} />
    ) : (
      <StockText kind="muted">
        {t("mobileHydrometers.setup.revealUrl")}
      </StockText>
    );

  return (
    <CalculatorScreen>
      <Segmented
        label={t("mobileHydrometers.setup.deviceType")}
        options={["iSpindel", "tilt", "pill"]}
        value={device}
        onChange={setDevice}
        optionLabel={(value) => t(`iSpindelDashboard.tabs.${value}`)}
      />
      <StockCard>
        <StockText kind="heading">
          {t("mobileHydrometers.setup.token")}
        </StockText>
        {state.token ? (
          <SetupValue value={state.token} />
        ) : (
          <StockText>
            {t(
              state.token === null
                ? "mobileHydrometers.setup.noToken"
                : "mobileHydrometers.setup.hidden"
            )}
          </StockText>
        )}
        {state.failed ? (
          <StockText kind="error">
            {t("mobileHydrometers.setup.failed")}
          </StockText>
        ) : null}
        {!online ? (
          <StockText kind="muted">
            {t("mobileHydrometers.lifecycle.errors.offline")}
          </StockText>
        ) : null}
        {state.token === undefined ? (
          <Button
            primary
            label={t(state.busy ? "loading" : "mobileHydrometers.setup.reveal")}
            disabled={state.busy || !online}
            onPress={() => load(false)}
          />
        ) : (
          <View style={styles.actions}>
            <Button
              grow
              label={t("mobileHydrometers.setup.hide")}
              onPress={() => secret.hide()}
            />
            <Button
              grow
              label={t("iSpindelDashboard.genToken")}
              disabled={state.busy || !online}
              onPress={() =>
                Alert.alert(
                  t("iSpindelDashboard.genToken"),
                  t("mobileHydrometers.setup.generateConfirm"),
                  [
                    { text: t("cancel"), style: "cancel" },
                    {
                      text: t("iSpindelDashboard.genToken"),
                      onPress: () => load(true)
                    }
                  ]
                )
              }
            />
          </View>
        )}
        <CalculatorNote>
          {t("mobileHydrometers.setup.tokenHint")}
        </CalculatorNote>
      </StockCard>
      <StockCard>
        <StockText kind="heading">
          {t(`iSpindelDashboard.tabs.${device}`)}
        </StockText>
        {device === "iSpindel" ? (
          <>
            <StockText>{t("mobileHydrometers.setup.iSpindel")}</StockText>
            <SetupValue
              label={t("iSpindelDashboard.buttonText.server")}
              value={addresses.server}
            />
            <SetupValue
              label={t("iSpindelDashboard.buttonText.path")}
              value={addresses.iSpindelPath}
            />
            <CalculatorNote>
              {t("iSpindelDashboard.setup.serviceType")}
            </CalculatorNote>
          </>
        ) : device === "tilt" ? (
          <>
            <StockText>{t("tilt.instructions.text")}</StockText>
            {cloudUrl(addresses.tilt)}
            <CalculatorNote>{t("tilt.instructions.note")}</CalculatorNote>
          </>
        ) : (
          <>
            <StockText>{t("rapt.cloud.description")}</StockText>
            <StockText>{t("mobileHydrometers.setup.raptCloud")}</StockText>
            {cloudUrl(addresses.raptCloud)}
            <CalculatorNote>{t("rapt.cloud.importantNote")}</CalculatorNote>
            <CalculatorNote>
              {t("mobileHydrometers.setup.raptBluetooth")}
            </CalculatorNote>
          </>
        )}
      </StockCard>
      <StockLinkGroup>
        <StockLinkRow
          first
          label={t("mobileHydrometers.setup.openWeb")}
          onPress={openWeb}
        />
      </StockLinkGroup>
      {handoffFailed ? (
        <StockText kind="error">
          {t("mobileHydrometers.setup.handoffFailed")}
        </StockText>
      ) : null}
    </CalculatorScreen>
  );
}

/** A value to copy into the hydrometer's own settings, boxed so it stands apart from the instructions. */
function SetupValue({ label, value }: { label?: string; value: string }) {
  const { colors } = useThemeColors();
  return (
    <View style={styles.value}>
      {label ? <StockText kind="muted">{label}</StockText> : null}
      <Text
        selectable
        style={[
          styles.valueText,
          {
            backgroundColor: colors.background,
            borderColor: colors.border,
            color: colors.text
          }
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  value: { gap: spacing.xs },
  valueText: {
    borderRadius: radii.md,
    borderWidth: 1,
    fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }),
    fontSize: typography.size.caption,
    padding: spacing.md
  }
});
