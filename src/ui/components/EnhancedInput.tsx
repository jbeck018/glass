import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/utils';

const inputVariants = cva(
  "flex w-full rounded-md text-sm transition-all focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "glass-input-enhanced",
        outline: "border border-white/20 bg-transparent backdrop-blur-sm hover:border-white/30 focus:border-white/40",
        filled: "glass-bg-strong border border-white/10 focus:border-white/20",
        minimal: "bg-transparent border-b border-white/20 rounded-none hover:border-white/30 focus:border-white/40",
        search: "glass-bg pl-10 pr-4 py-2 border border-white/20 rounded-full focus:border-white/30",
      },
      size: {
        sm: "h-8 px-3 py-1 text-xs",
        default: "h-10 px-3 py-2",
        lg: "h-12 px-4 py-3 text-base",
        xl: "h-14 px-6 py-4 text-lg",
      },
      state: {
        default: "",
        success: "border-green-400/50 focus:border-green-400/70 focus:ring-green-400/20",
        error: "border-red-400/50 focus:border-red-400/70 focus:ring-red-400/20 animate-shake",
        warning: "border-yellow-400/50 focus:border-yellow-400/70 focus:ring-yellow-400/20",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
      state: "default",
    },
  }
);

export interface EnhancedInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'>,
    VariantProps<typeof inputVariants> {
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  loading?: boolean;
  error?: string;
  success?: string;
  helperText?: string;
  label?: string;
  containerClassName?: string;
}

const EnhancedInput = React.forwardRef<HTMLInputElement, EnhancedInputProps>(
  ({
    className,
    variant,
    size,
    state,
    type = "text",
    leftIcon,
    rightIcon,
    loading = false,
    error,
    success,
    helperText,
    label,
    containerClassName,
    id,
    ...props
  }, ref) => {
    const [focused, setFocused] = React.useState(false);
    const [hasValue, setHasValue] = React.useState(false);
    const inputId = id || React.useId();

    // Determine current state based on props
    const currentState = error ? 'error' : success ? 'success' : state;

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      setFocused(true);
      props.onFocus?.(e);
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      setFocused(false);
      props.onBlur?.(e);
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      setHasValue(e.target.value.length > 0);
      props.onChange?.(e);
    };

    React.useEffect(() => {
      setHasValue(Boolean(props.value || props.defaultValue));
    }, [props.value, props.defaultValue]);

    return (
      <div className={cn("flex flex-col space-y-2", containerClassName)}>
        {/* Label */}
        {label && (
          <label
            htmlFor={inputId}
            className={cn(
              "text-sm font-medium glass-text transition-colors",
              focused && "glass-text-primary",
              error && "text-red-400",
              success && "text-green-400"
            )}
          >
            {label}
            {props.required && <span className="text-red-400 ml-1">*</span>}
          </label>
        )}

        {/* Input Container */}
        <div className="relative">
          {/* Left Icon */}
          {leftIcon && (
            <div className="absolute left-3 top-1/2 transform -translate-y-1/2 text-white/60 pointer-events-none">
              <div className="h-4 w-4 flex items-center justify-center">
                {leftIcon}
              </div>
            </div>
          )}

          {/* Input */}
          <input
            type={type}
            id={inputId}
            className={cn(
              inputVariants({ variant, size, state: currentState, className }),
              leftIcon && "pl-10",
              (rightIcon || loading) && "pr-10",
              focused && "ring-2 ring-white/20 ring-offset-2 ring-offset-transparent",
              "placeholder:glass-text-muted"
            )}
            ref={ref}
            onFocus={handleFocus}
            onBlur={handleBlur}
            onChange={handleChange}
            aria-invalid={error ? "true" : "false"}
            aria-describedby={
              error ? `${inputId}-error` : 
              success ? `${inputId}-success` : 
              helperText ? `${inputId}-helper` : undefined
            }
            {...props}
          />

          {/* Right Icon / Loading */}
          {(rightIcon || loading) && (
            <div className="absolute right-3 top-1/2 transform -translate-y-1/2 text-white/60">
              <div className="h-4 w-4 flex items-center justify-center">
                {loading ? (
                  <svg
                    className="animate-spin h-4 w-4"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                ) : (
                  rightIcon
                )}
              </div>
            </div>
          )}

          {/* Animated border effect */}
          {focused && (
            <div className="absolute inset-0 rounded-md pointer-events-none">
              <div className="absolute inset-0 rounded-md bg-gradient-to-r from-transparent via-white/20 to-transparent animate-[shimmer_2s_infinite]" />
            </div>
          )}
        </div>

        {/* Helper Text / Error / Success Messages */}
        <div className="min-h-[1.25rem]">
          {error && (
            <p
              id={`${inputId}-error`}
              className="text-sm text-red-400 flex items-center gap-1 animate-slide-in"
              role="alert"
            >
              <svg className="h-3 w-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {error}
            </p>
          )}
          
          {success && !error && (
            <p
              id={`${inputId}-success`}
              className="text-sm text-green-400 flex items-center gap-1 animate-slide-in"
            >
              <svg className="h-3 w-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              {success}
            </p>
          )}
          
          {helperText && !error && !success && (
            <p
              id={`${inputId}-helper`}
              className="text-sm glass-text-muted"
            >
              {helperText}
            </p>
          )}
        </div>
      </div>
    );
  }
);

EnhancedInput.displayName = "EnhancedInput";

export { EnhancedInput, inputVariants };