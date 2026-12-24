import { useNavigation } from "expo-router";
import { usePreventRemove } from "expo-router/react-navigation";
import { useRef, useState } from "react";
import { Alert } from "react-native";
import { useTranslation } from "react-i18next";

/**
 * Keeps Back from throwing away a form. Back closes a form opened on an item's
 * page and stays on the page; leaving with unsaved input asks first.
 *
 * `values` is everything the brewer can change; it must be plain data. Returns
 * the form's Cancel, which closes it without asking.
 */
export function useFormGuard({
  values,
  ownScreen = false,
  asks = true,
  busy,
  onClose
}: {
  values: unknown;
  /** The form is the whole screen, such as Add stock, so Back leaves the screen. */
  ownScreen?: boolean;
  /** Off for a step that keeps the input when it closes, such as a review. */
  asks?: boolean;
  busy: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const current = JSON.stringify(values);
  const [initial] = useState(current);
  const changed = current !== initial;
  const closing = useRef(false);

  usePreventRemove(!ownScreen || changed, ({ data }) => {
    const leave = () => navigation.dispatch(data.action);
    // Canceled, or saved and leaving: nothing is lost.
    if (closing.current || busy) {
      leave();
      return;
    }
    // Anything but Back, such as picking another item in the list, goes there.
    const back = data.action.type === "GO_BACK" || data.action.type === "POP";
    const proceed = back && !ownScreen ? onClose : leave;
    if (!changed || (!asks && proceed === onClose)) {
      proceed();
      return;
    }
    Alert.alert(
      t("mobileInventory.leaveTitle"),
      t("mobileInventory.leaveBody"),
      [
        { text: t("mobileRecipes.save.keepEditing"), style: "cancel" },
        {
          text: t("mobileRecipes.save.discard"),
          style: "destructive",
          onPress: proceed
        }
      ]
    );
  });

  return () => {
    closing.current = true;
    onClose();
  };
}
