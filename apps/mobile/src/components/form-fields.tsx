import {
  createContext,
  use,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type RefObject
} from "react";
import type { TextInput } from "react-native";

type FormField = { invalid: boolean; input: RefObject<TextInput | null> };
const FormFieldsContext = createContext<Set<RefObject<FormField>> | null>(null);

/**
 * Wraps a form's fields. Each new `attempt` (a save that stopped) moves to the
 * first field marked invalid, which can be off screen.
 */
export function FormFields({
  children,
  attempt = 0
}: {
  children: ReactNode;
  attempt?: number;
}) {
  const [fields] = useState(() => new Set<RefObject<FormField>>());
  // Fields report before this runs: a child's effects run before its parent's.
  useEffect(() => {
    if (attempt)
      [...fields]
        .find((field) => field.current.invalid)
        ?.current.input.current?.focus();
  }, [attempt, fields]);
  return <FormFieldsContext value={fields}>{children}</FormFieldsContext>;
}

/** Makes a text field one its form can move to; pass the result as the input's `ref`. */
export function useFormField(invalid: boolean, ref?: Ref<TextInput>) {
  const fields = use(FormFieldsContext);
  const input = useRef<TextInput>(null);
  useImperativeHandle(ref, () => input.current!);
  const field = useRef<FormField>({ invalid, input });
  useEffect(() => {
    field.current.invalid = invalid;
  }, [invalid]);
  useEffect(() => {
    fields?.add(field);
    return () => {
      fields?.delete(field);
    };
  }, [fields]);
  return input;
}
