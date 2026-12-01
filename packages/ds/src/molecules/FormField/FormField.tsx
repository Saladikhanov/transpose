import { useId, type ReactNode } from 'react';
import { FieldContext } from '../../shared/field-context.ts';

/** Props of {@link FormField}. `children` is one control, for example `Input`. */
export interface FormFieldProps {
  readonly label: string;
  readonly hint?: string;
  readonly error?: string;
  readonly required?: boolean;
  readonly children: ReactNode;
}

/**
 * Connects a label, a hint and an error to one control.
 * The control gets its id, `aria-describedby`, `aria-invalid` and `required` from the field.
 */
export function FormField({ label, hint, error, required = false, children }: FormFieldProps) {
  const id = useId();
  const hintId = hint === undefined ? undefined : `${id}-hint`;
  const errorId = error === undefined ? undefined : `${id}-error`;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="font-body text-body font-medium text-text-primary">
        {label}
        {required && ' '}
        {required && <span className="text-text-muted">(required)</span>}
      </label>
      {hint !== undefined && (
        <p id={hintId} className="font-body text-caption text-text-muted">
          {hint}
        </p>
      )}
      <FieldContext.Provider value={{ id, describedBy, invalid: error !== undefined, required }}>
        {children}
      </FieldContext.Provider>
      {error !== undefined && (
        <p id={errorId} className="font-body text-caption text-feedback-danger">
          {error}
        </p>
      )}
    </div>
  );
}
