import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'brand' | 'mist' | 'outline' | 'danger';
export type ButtonSize = 'student' | 'admin' | 'sm';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-[#17181a] text-white border-[1.5px] border-[#17181a] hover:bg-[#2a2c30]',
  brand: 'bg-[#0b3fd9] text-white border-[1.5px] border-[#17181a] hover:bg-[#0934b5]',
  mist: 'bg-[#e0e9ff] text-[#0b3fd9] border-[1.5px] border-[#17181a] hover:bg-[#d1dfff]',
  outline: 'bg-white text-[#17181a] border-[1.5px] border-[#17181a] hover:bg-[#fffde8]',
  danger: 'bg-rose-600 text-white border-[1.5px] border-[#17181a] hover:bg-rose-700',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  student: 'min-h-[56px] px-7 py-3.5 text-base font-bold',
  admin: 'min-h-[44px] px-5 py-2.5 text-sm font-semibold',
  sm: 'min-h-[38px] px-4 py-1.5 text-xs font-semibold',
};

export function Button({
  variant = 'primary',
  size = 'student',
  loading = false,
  fullWidth = false,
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
      className={`inline-flex items-center justify-center gap-2 rounded-full whitespace-nowrap shrink-0 transition-transform duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3fd9] focus-visible:ring-offset-2 focus-visible:ring-offset-[#fbf8ef] disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
      {children}
    </button>
  );
}
