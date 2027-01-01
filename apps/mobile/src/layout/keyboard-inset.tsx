import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  type StyleProp,
  View,
  type ViewStyle
} from "react-native";

/**
 * Room for the Android keyboard. Android draws edge to edge, so the window no
 * longer shrinks when the keyboard opens. This measures where the screen really
 * sits in the window (below the header, above the tabs) and returns how much of
 * it the keyboard covers. KeyboardAvoidingView measures from its parent instead
 * and leaves fields near the bottom hidden.
 */
export function useAndroidKeyboardInset() {
  const containerRef = useRef<View>(null);
  const [inset, setInset] = useState(0);

  useEffect(() => {
    if (process.env.EXPO_OS !== "android") return;
    const show = Keyboard.addListener("keyboardDidShow", (event) => {
      // The container keeps its height while padded, so this stays correct
      // when the keyboard changes size while open.
      containerRef.current?.measureInWindow((_x, y, _width, height) => {
        setInset(Math.max(0, y + height - event.endCoordinates.screenY));
      });
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => setInset(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return { containerRef, inset };
}

/**
 * Screen container that keeps the Android keyboard off the fields and buttons
 * of the scroll view inside it, on phones and tablets.
 */
export function KeyboardInsetView({
  children,
  style
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { containerRef, inset } = useAndroidKeyboardInset();
  return (
    <View
      ref={containerRef}
      style={[style, inset > 0 ? { paddingBottom: inset } : null]}
    >
      {children}
    </View>
  );
}

/**
 * Form screen that keeps the keyboard off its fields: KeyboardAvoidingView on
 * iOS, KeyboardInsetView on Android.
 */
export function KeyboardAwareScreen({
  children,
  style
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  if (process.env.EXPO_OS === "ios") {
    return (
      <KeyboardAvoidingView behavior="padding" style={style}>
        {children}
      </KeyboardAvoidingView>
    );
  }
  return <KeyboardInsetView style={style}>{children}</KeyboardInsetView>;
}
