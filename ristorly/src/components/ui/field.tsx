import { forwardRef, useId, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface FieldProps {
  label: string;
  error?: string;
  hint?: string;
}

const control =
  'block w-full rounded border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70 transition-colors duration-150 focus:border-gold disabled:bg-canvas disabled:text-muted';

export const Input = forwardRef<HTMLInputElement, FieldProps & InputHTMLAttributes<HTMLInputElement>>(
  function Input({ label, error, hint, className, ...rest }, ref) {
    const id = useId();
    return (
      <div>
        <label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
        <input
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
          className={cn(control, error ? 'border-danger' : 'border-line', className)}
          {...rest}
        />
        {hint && !error && <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
        {error && <p id={`${id}-err`} role="alert" className="mt-1 text-xs text-danger">{error}</p>}
      </div>
    );
  },
);

export const Textarea = forwardRef<HTMLTextAreaElement, FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ label, error, hint, className, ...rest }, ref) {
    const id = useId();
    return (
      <div>
        <label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
        <textarea
          ref={ref}
          id={id}
          rows={3}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          className={cn(control, error ? 'border-danger' : 'border-line', className)}
          {...rest}
        />
        {hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}
        {error && <p id={`${id}-err`} role="alert" className="mt-1 text-xs text-danger">{error}</p>}
      </div>
    );
  },
);
