import { createContext, useContext } from 'react';

/** What a `FormField` tells the control inside it. */
export interface FieldContextValue {
  readonly id: string;
  readonly describedBy: string | undefined;
  readonly invalid: boolean;
  readonly required: boolean;
}

/** Set by `FormField`. `null` outside a field. */
export const FieldContext = createContext<FieldContextValue | null>(null);

/** Returns the field the control is in, or `null`. */
export function useField(): FieldContextValue | null {
  return useContext(FieldContext);
}
