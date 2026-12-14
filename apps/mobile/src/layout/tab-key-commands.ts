import { useNavigationContainerRef } from "expo-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import {
  addEscapeListener,
  addKeyCommandListener,
  setKeyCommands
} from "../../modules/key-commands";

/** The tabs in the order they appear, which gives the keys 1 to 5. */
export const TAB_KEY_COMMAND_TABS = ["brews", "recipes", "tools", "inventory", "account"] as const;

/**
 * With a hardware keyboard, Command-1 to Command-5 on iPad and Ctrl-1 to
 * Ctrl-5 on Android switch tabs; on iPad they also appear in the View menu of
 * the menu bar under the tab names. Each tab keeps its place, as when its tab
 * is tapped. On Android, Escape also goes back like the Back button, closing a
 * sheet or the screen on top, but never leaves the app.
 */
export function useTabKeyCommands() {
  const { t } = useTranslation();
  const navigation = useNavigationContainerRef();

  // One string, so the menu is rebuilt only when a title changes, for example
  // after a language change.
  const titleList = TAB_KEY_COMMAND_TABS.map((tab) => t(`mobileNav.${tab}`)).join("\n");

  useEffect(() => {
    const titles = titleList.split("\n");
    setKeyCommands(
      TAB_KEY_COMMAND_TABS.map((tab, index) => ({
        id: tab,
        title: titles[index],
        input: String(index + 1)
      }))
    );
  }, [titleList]);

  useEffect(
    () =>
      addKeyCommandListener((id) => {
        // The container hands the action to the focused navigator, and it
        // bubbles up to the tabs. With a modal open nothing handles it, so the
        // shortcut does nothing until the modal closes.
        navigation.dispatch({ type: "JUMP_TO", payload: { name: id } });
      }),
    [navigation]
  );

  useEffect(
    () =>
      addEscapeListener(() => {
        // Goes back the way Back does, so unsaved-change prompts still ask.
        if (navigation.canGoBack()) navigation.goBack();
      }),
    [navigation]
  );
}
