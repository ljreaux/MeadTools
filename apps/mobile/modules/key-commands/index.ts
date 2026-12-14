import { NativeModule, requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

export type KeyCommand = {
  /** Sent back when the command is used. */
  id: string;
  /** Shown in the iPadOS menu bar. */
  title: string;
  /** The key pressed with Command on iPad, or Ctrl on Android. */
  input: string;
};

type KeyCommandsEvents = {
  onKeyCommand: (event: { id: string }) => void;
  /** Android only: Escape pressed and not used by a view. */
  onEscape: () => void;
};

declare class KeyCommandsModule extends NativeModule<KeyCommandsEvents> {
  setCommands(commands: KeyCommand[]): Promise<void>;
}

// The module is missing from dev clients built before it was added.
const native =
  Platform.OS === "ios" || Platform.OS === "android"
    ? requireOptionalNativeModule<KeyCommandsModule>("KeyCommands")
    : null;

/**
 * Replaces the app's keyboard shortcuts. On iPadOS 26 and later they appear in
 * the View menu of the menu bar, and earlier versions get none. On Android
 * they work with Ctrl and appear nowhere.
 */
export function setKeyCommands(commands: KeyCommand[]) {
  void native?.setCommands(commands);
}

export function addKeyCommandListener(listener: (id: string) => void) {
  const subscription = native?.addListener("onKeyCommand", (event) => listener(event.id));
  return () => subscription?.remove();
}

/** Android only: Escape pressed with a hardware keyboard. */
export function addEscapeListener(listener: () => void) {
  const subscription =
    Platform.OS === "android" ? native?.addListener("onEscape", listener) : undefined;
  return () => subscription?.remove();
}
