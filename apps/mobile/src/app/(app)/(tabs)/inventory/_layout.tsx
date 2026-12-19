import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { AccountButton } from "@/account/account-button";
import { SplitLayout } from "@/layout/split-layout";
import { useSplitLayoutMode } from "@/layout/use-window-class";

import { StockList } from "./index";
import { MeadList } from "./meads";

// Equipment, organization and costs are single screens with no item to open
// beside a list, so they use the whole window.
const FULL_WIDTH_PATHS = ["/inventory/equipment", "/inventory/organization", "/inventory/costs"];

export default function InventoryLayout() {
  const { t } = useTranslation();
  const split = useSplitLayoutMode() === "split";
  // The list beside an item is the way back, and switching items swaps the
  // pane in place.
  const detailOptions = { animation: split ? "none" : "default", headerBackVisible: !split } as const;

  return (
    <SplitLayout
      titleAccessory={<AccountButton />}
      fullWidthPaths={FULL_WIDTH_PATHS}
      sections={[
        {
          rootPath: "/inventory",
          detailPath: /^\/inventory\/(?!(?:meads|equipment|organization|costs)$)([^/]+)$/,
          list: <StockList />,
          title: t("mobileNav.inventory")
        },
        {
          rootPath: "/inventory/meads",
          detailPath: /^\/inventory\/mead\/([^/]+)$/,
          list: <MeadList />,
          title: t("inventory.meads.title")
        }
      ]}
    >
      <Stack>
        {/* Beside the list the first screen is an empty pane; its header stays,
            untitled, so the list pane keeps the same top inset either way. */}
        <Stack.Screen name="index" options={{ title: split ? "" : t("mobileNav.inventory"), headerLeft: split ? undefined : () => <AccountButton /> }} />
        <Stack.Screen name="[stockId]" options={detailOptions} />
        <Stack.Screen name="mead/[meadId]" options={detailOptions} />
      </Stack>
    </SplitLayout>
  );
}
