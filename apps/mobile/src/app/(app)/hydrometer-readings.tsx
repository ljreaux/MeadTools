import { Stack, router, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";

import { HeaderButton } from "@/components/header-button";
import { HydrometerReadingsScreen } from "@/hydrometers/readings-screen";

export default function BrewReadings() {
  const { brewId } = useLocalSearchParams<{ brewId: string }>();
  const { t } = useTranslation();
  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <HeaderButton
              label={t("mobileHydrometers.done")}
              onPress={() => router.back()}
            />
          )
        }}
      />
      <HydrometerReadingsScreen brewId={brewId} />
    </>
  );
}
