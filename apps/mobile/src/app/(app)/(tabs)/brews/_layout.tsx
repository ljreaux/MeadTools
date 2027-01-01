import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { AccountButton } from "@/account/account-button";
import { AccountRequired } from "@/account/account-required";
import { SplitLayout } from "@/layout/split-layout";
import { useSplitLayoutMode } from "@/layout/use-window-class";
import { useSession } from "@/providers/app-providers";

import { BrewList } from "./index";

// A deep link to a brew keeps the brew list behind it.
export const unstable_settings = { anchor: "index" };

export default function BrewsLayout() {
  const { t } = useTranslation();
  const signedIn = useSession().session !== null;
  const split = useSplitLayoutMode() === "split" && signedIn;

  return (
    <SplitLayout
      stacked={!signedIn}
      titleAccessory={<AccountButton />}
      sections={[
        {
          rootPath: "/brews",
          detailPath: /^\/brews\/([^/]+)$/,
          list: <BrewList />,
          title: t("brews.label")
        }
      ]}
    >
      <Stack
        screenLayout={({ children }) => (
          <AccountRequired area="brews">{children}</AccountRequired>
        )}
      >
        {/* Beside the list the first screen is an empty pane; its header stays,
            untitled, so the list pane keeps the same top inset either way. */}
        <Stack.Screen
          name="index"
          options={{
            title: split ? "" : t("brews.label"),
            headerLeft: split ? undefined : () => <AccountButton />
          }}
        />
        <Stack.Screen
          name="[id]"
          // A link to another brew opens that brew, not the one already open.
          getId={({ params }) => params?.id}
          options={{
            // The list beside a brew is the way back, and switching brews swaps
            // the pane in place.
            animation: split ? "none" : "default",
            headerBackVisible: !split,
            title: t("mobileBrews.detailTitle")
          }}
        />
      </Stack>
    </SplitLayout>
  );
}
