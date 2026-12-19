import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: ReactNode;
  loading?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#1B4332] text-white hover:bg-[#132A1F] active:bg-[#0D1F17] shadow-xs border border-transparent',
  secondary:
    'bg-[#D97706] text-white hover:bg-[#B45309] active:bg-[#92400E] shadow-xs border border-transparent',
  outline:
    'bg-white text-[#17211B] border border-[#D4DBD0] hover:bg-[#F6F7F4] active:bg-[#ECEFE8]',
  ghost:
    'bg-transparent text-[#2D6A4F] border border-transparent hover:bg-[#EEF7F0]',
  danger:
    'bg-[#DC2626] text-white hover:bg-[#B91C1C] border border-transparent',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[36px] px-3 text-xs rounded-lg gap-1.5',
  md: 'min-h-[42px] px-4 text-sm rounded-xl gap-2',
  lg: 'min-h-[46px] px-5 text-sm rounded-xl gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  leftIcon,
  loading = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D6A4F] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {leftIcon && <span className="shrink-0" aria-hidden="true">{leftIcon}</span>}
      <span>{children}</span>
    </button>
  );
}
