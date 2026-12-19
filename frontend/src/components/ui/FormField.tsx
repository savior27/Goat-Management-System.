import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

interface BaseFieldProps {
  label: string;
  id: string;
  error?: string;
  hint?: string;
  required?: boolean;
}

export const FormInput = forwardRef<
  HTMLInputElement,
  BaseFieldProps & InputHTMLAttributes<HTMLInputElement>
>(function FormInput({ label, id, error, hint, required, className = '', ...rest }, ref) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-sm font-medium text-[#17211B]"
      >
        {label}
        {required && <span className="ml-1 text-[#DC2626]" aria-hidden="true">*</span>}
      </label>
      <input
        ref={ref}
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={`block w-full min-h-[42px] rounded-xl border bg-white px-3.5 py-2 text-sm text-[#17211B] placeholder:text-[#7D8C83] transition-colors focus:outline-none focus:ring-2 ${
          error
            ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#FEE2E2]'
            : 'border-[#CFD7CA] focus:border-[#2D6A4F] focus:ring-[#D8F3DC]'
        } ${className}`}
        {...rest}
      />
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-[#B91C1C]">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-[#64746A]">
          {hint}
        </p>
      ) : null}
    </div>
  );
});

export const FormSelect = forwardRef<
  HTMLSelectElement,
  BaseFieldProps & SelectHTMLAttributes<HTMLSelectElement>
>(function FormSelect({ label, id, error, hint, required, children, className = '', ...rest }, ref) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-sm font-medium text-[#17211B]"
      >
        {label}
        {required && <span className="ml-1 text-[#DC2626]" aria-hidden="true">*</span>}
      </label>
      <select
        ref={ref}
        id={id}
        aria-invalid={Boolean(error)}
        className={`block w-full min-h-[42px] rounded-xl border bg-white px-3.5 py-2 text-sm text-[#17211B] transition-colors focus:outline-none focus:ring-2 ${
          error
            ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#FEE2E2]'
            : 'border-[#CFD7CA] focus:border-[#2D6A4F] focus:ring-[#D8F3DC]'
        } ${className}`}
        {...rest}
      >
        {children}
      </select>
      {error ? (
        <p className="text-xs font-medium text-[#B91C1C]">{error}</p>
      ) : hint ? (
        <p className="text-xs text-[#64746A]">{hint}</p>
      ) : null}
    </div>
  );
});

export const FormTextarea = forwardRef<
  HTMLTextAreaElement,
  BaseFieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>
>(function FormTextarea({ label, id, error, hint, required, className = '', ...rest }, ref) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-sm font-medium text-[#17211B]"
      >
        {label}
        {required && <span className="ml-1 text-[#DC2626]" aria-hidden="true">*</span>}
      </label>
      <textarea
        ref={ref}
        id={id}
        aria-invalid={Boolean(error)}
        className={`block w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-[#17211B] placeholder:text-[#7D8C83] transition-colors focus:outline-none focus:ring-2 ${
          error
            ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#FEE2E2]'
            : 'border-[#CFD7CA] focus:border-[#2D6A4F] focus:ring-[#D8F3DC]'
        } ${className}`}
        {...rest}
      />
      {error ? (
        <p className="text-xs font-medium text-[#B91C1C]">{error}</p>
      ) : hint ? (
        <p className="text-xs text-[#64746A]">{hint}</p>
      ) : null}
    </div>
  );
});
