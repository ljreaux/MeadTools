import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { AccountButton } from "@/account/account-button";
import { AccountRequired } from "@/account/account-required";
import { SplitLayout } from "@/layout/split-layout";
import { useSplitLayoutMode } from "@/layout/use-window-class";

import { ToolList } from "./index";

/**
 * A tool's route, such as /tools/abv or /tools/hydrometers. Screens under
 * Hydrometers (a device, its readings, setup) open below it in the same pane.
 */
const TOOL_DETAIL_PATH = /^\/tools\/([^/]+)$/;

// A deep link to a calculator keeps the Tools list behind it.
export const unstable_settings = { anchor: "index" };

export default function ToolsLayout() {
  const { t } = useTranslation();
  const split = useSplitLayoutMode() === "split";
  // The list beside a tool is the way back, and switching tools swaps the
  // pane in place.
  const toolOptions = (title: string) =>
    ({
      title,
      animation: split ? "none" : "default",
      headerBackVisible: !split
    }) as const;

  return (
    <SplitLayout
      titleAccessory={<AccountButton />}
      sections={[
        {
          rootPath: "/tools",
          detailPath: TOOL_DETAIL_PATH,
          list: <ToolList />,
          title: t("mobileNav.tools")
        }
      ]}
    >
      <Stack
        screenOptions={{ headerBackButtonDisplayMode: "minimal" }}
        // Every calculator works without an account; linked devices need one.
        screenLayout={({ route, children }) =>
          route.name.startsWith("hydrometers/") ? (
            <AccountRequired area="hydrometers">{children}</AccountRequired>
          ) : (
            <>{children}</>
          )
        }
      >
        {/* Beside the list the first screen is an empty pane; its header stays,
            untitled, so the list pane keeps the same top inset either way. */}
        <Stack.Screen
          name="index"
          options={{
            title: split ? "" : t("mobileNav.tools"),
            headerLeft: split ? undefined : () => <AccountButton />
          }}
        />
        <Stack.Screen
          name="hydrometers/setup"
          options={{ title: t("mobileHydrometers.setup.title") }}
        />
        <Stack.Screen
          name="hydrometers/index"
          options={toolOptions(t("mobileHydrometers.title"))}
        />
        <Stack.Screen
          name="hydrometers/brews/index"
          options={{ title: t("mobileHydrometers.lifecycle.brews") }}
        />
        <Stack.Screen
          name="hydrometers/brews/[brewId]"
          options={{ title: t("mobileHydrometers.lifecycle.manageBrew") }}
        />
        <Stack.Screen
          name="hydrometers/readings"
          options={{ title: t("mobileHydrometers.readings") }}
        />
        <Stack.Screen
          name="hydrometers/[deviceId]"
          options={{ title: t("mobileHydrometers.deviceTitle") }}
        />
        <Stack.Screen
          name="nutrients"
          options={toolOptions(t("calculators.nutes"))}
        />
        <Stack.Screen
          name="abv"
          options={toolOptions(t("calculators.extraCalcs.abv"))}
        />
        <Stack.Screen
          name="brix"
          options={toolOptions(t("calculators.extraCalcs.brix"))}
        />
        <Stack.Screen
          name="refractometer"
          options={toolOptions(t("calculators.extraCalcs.refractometer"))}
        />
        <Stack.Screen
          name="temperature"
          options={toolOptions(t("calculators.extraCalcs.tempCorrection"))}
        />
        <Stack.Screen
          name="estimated-og"
          options={toolOptions(t("calculators.extraCalcs.estOG"))}
        />
        <Stack.Screen
          name="stabilizers"
          options={toolOptions(t("mobileTools.tools.stabilizers"))}
        />
        <Stack.Screen
          name="sulfite"
          options={toolOptions(t("mobileTools.tools.sulfite"))}
        />
        <Stack.Screen
          name="sorbate"
          options={toolOptions(t("mobileTools.tools.sorbate"))}
        />
        <Stack.Screen
          name="blending"
          options={toolOptions(t("calculators.extraCalcs.blending"))}
        />
        <Stack.Screen
          name="bench-trials"
          options={toolOptions(t("calculators.extraCalcs.benchTrials"))}
        />
        <Stack.Screen
          name="priming-sugar"
          options={toolOptions(t("primingSugarHeading"))}
        />
        <Stack.Screen
          name="bottling"
          options={toolOptions(t("calculators.extraCalcs.bottling"))}
        />
        <Stack.Screen name="juice" options={toolOptions(t("juiceHeading"))} />
        <Stack.Screen
          name="yeasts"
          options={toolOptions(t("YeastTable:title"))}
        />
      </Stack>
    </SplitLayout>
  );
}
