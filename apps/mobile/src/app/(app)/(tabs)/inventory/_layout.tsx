import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { AccountButton } from "@/account/account-button";
import { AccountRequired } from "@/account/account-required";
import { SplitLayout } from "@/layout/split-layout";
import { useSplitLayoutMode } from "@/layout/use-window-class";
import { useSession } from "@/providers/app-providers";

import { EquipmentList } from "./equipment";
import { StockList } from "./index";
import { MeadList } from "./meads";

// Organization and costs are single screens with no item to open beside a
// list, so they use the whole window.
const FULL_WIDTH_PATHS = ["/inventory/organization", "/inventory/costs"];

export default function InventoryLayout() {
  const { t } = useTranslation();
  const signedIn = useSession().session !== null;
  const split = useSplitLayoutMode() === "split" && signedIn;
  // The list beside an item is the way back, and switching items swaps the
  // pane in place.
  const detailOptions = {
    animation: split ? "none" : "default",
    headerBackVisible: !split
  } as const;

  return (
    <SplitLayout
      stacked={!signedIn}
      titleAccessory={<AccountButton />}
      fullWidthPaths={FULL_WIDTH_PATHS}
      sections={[
        {
          rootPath: "/inventory",
          detailPath:
            /^\/inventory\/(?!(?:meads|equipment|organization|costs)$)([^/]+)$/,
          list: <StockList />,
          title: t("mobileNav.inventory")
        },
        {
          rootPath: "/inventory/meads",
          detailPath: /^\/inventory\/mead\/([^/]+)$/,
          list: <MeadList />,
          title: t("inventory.meads.title")
        },
        {
          rootPath: "/inventory/equipment",
          detailPath: /^\/inventory\/equipment\/([^/]+)$/,
          list: <EquipmentList />,
          title: t("equipment.title")
        }
      ]}
    >
      <Stack
        screenLayout={({ children }) => (
          <AccountRequired area="inventory">{children}</AccountRequired>
        )}
      >
        {/* Beside the list the first screen is an empty pane; its header stays,
            untitled, so the list pane keeps the same top inset either way. */}
        <Stack.Screen
          name="index"
          options={{
            title: split ? "" : t("mobileNav.inventory"),
            headerLeft: split ? undefined : () => <AccountButton />
          }}
        />
        {/* Each item is its own screen. Without this, a link to another item
            reuses the open one, and Expo Router then restores the first item. */}
        <Stack.Screen
          name="[stockId]"
          getId={({ params }) => params?.stockId}
          options={detailOptions}
        />
        <Stack.Screen
          name="mead/[meadId]"
          getId={({ params }) => params?.meadId}
          options={detailOptions}
        />
        <Stack.Screen
          name="equipment/[groupId]"
          getId={({ params }) => params?.groupId}
          options={detailOptions}
        />
      </Stack>
    </SplitLayout>
  );
}
