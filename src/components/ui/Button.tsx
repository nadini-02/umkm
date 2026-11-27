import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'outline' | 'success' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  /** Teks selama loading, mis. "Menyimpan…". */
  loadingText?: string;
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2.5 text-sm',
  lg: 'px-5 py-3.5 text-base font-semibold', // Mobile friendly touch size
};

// Setiap varian bertepi 1px (transparan bila tidak terlihat) agar tombol outline dan tombol penuh sama tinggi.
const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'border-transparent bg-emerald-600 hover:bg-emerald-700 text-white focus-visible:ring-emerald-500 shadow-sm shadow-emerald-600/20',
  secondary: 'border-transparent bg-gray-100 hover:bg-gray-200 text-gray-800 focus-visible:ring-gray-400',
  danger:
    'border-transparent bg-red-600 hover:bg-red-700 text-white focus-visible:ring-red-500 shadow-sm shadow-red-600/20',
  outline: 'border-gray-300 hover:bg-gray-50 text-gray-700 focus-visible:ring-emerald-500',
  success: 'border-transparent bg-teal-600 hover:bg-teal-700 text-white focus-visible:ring-teal-500',
  ghost: 'border-transparent text-gray-700 hover:bg-gray-100 focus-visible:ring-gray-400',
};

/**
 * Kelas tombol untuk elemen lain yang harus tampil sebagai tombol, mis. <Link> ke halaman lain,
 * agar tinggi, huruf, dan cincin fokusnya sama persis dengan <Button>.
 */
export function buttonClass({
  variant = 'primary',
  size = 'md',
  className = '',
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}) {
  return `inline-flex items-center justify-center border font-medium rounded-xl transition-all duration-150 select-none active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${sizeClasses[size]} ${variantClasses[variant]} ${className}`;
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  loadingText = 'Memproses…',
  disabled,
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${buttonClass({ variant, size, className })} ${
        // Saat menyimpan tombol tetap terbaca jelas; hanya tombol yang benar-benar nonaktif dibuat pudar.
        loading ? 'cursor-wait' : 'disabled:opacity-50 disabled:cursor-not-allowed'
      }`}
      {...props}
    >
      {loading ? (
        <span className="flex items-center gap-2">
          <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
              fill="none"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
            />
          </svg>
          <span>{loadingText}</span>
        </span>
      ) : (
        children
      )}
    </button>
  );
}
