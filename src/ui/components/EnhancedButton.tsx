import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/utils';

const buttonVariants = cva(
  "inline-flex items-center justify-center rounded-md text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/20 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-transparent relative overflow-hidden",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "border border-input hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "underline-offset-4 hover:underline text-primary",
        // Enhanced glass variants
        glass: "glass-button-enhanced",
        'glass-primary': "glass-bg-strong glass-border-strong glass-text-primary hover:scale-105 active:scale-95",
        'glass-secondary': "glass-bg-subtle glass-border glass-text hover:glass-bg-strong",
        'glass-outline': "border border-white/30 text-white hover:bg-white/10 backdrop-blur-sm",
        'glass-ghost': "text-white hover:bg-white/10 backdrop-blur-sm hover:scale-105",
        'glass-danger': "glass-bg border border-red-400/30 text-red-300 hover:border-red-400/50 hover:bg-red-500/10",
        'glass-success': "glass-bg border border-green-400/30 text-green-300 hover:border-green-400/50 hover:bg-green-500/10",
      },
      size: {
        default: "h-10 py-2 px-4",
        sm: "h-9 px-3 rounded-md text-sm",
        lg: "h-12 px-6 rounded-md text-base",
        icon: "h-10 w-10",
        xs: "h-8 px-2 rounded text-xs",
        xl: "h-14 px-8 rounded-lg text-lg",
      },
      animation: {
        none: "",
        shimmer: "animate-glass-shimmer",
        pulse: "animate-pulse-soft",
        float: "animate-float",
        bounce: "hover:animate-bounce-in",
      },
    },
    defaultVariants: {
      variant: "glass",
      size: "default",
      animation: "none",
    },
  }
);

export interface EnhancedButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  loadingText?: string;
  success?: boolean;
  error?: boolean;
}

const EnhancedButton = React.forwardRef<HTMLButtonElement, EnhancedButtonProps>(
  ({ 
    className, 
    variant, 
    size, 
    animation,
    asChild = false, 
    loading = false, 
    success = false,
    error = false,
    leftIcon, 
    rightIcon, 
    children, 
    disabled, 
    loadingText,
    ...props 
  }, ref) => {
    const Comp = asChild ? Slot : "button";
    const [isClicked, setIsClicked] = React.useState(false);

    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (loading || disabled) return;
      
      setIsClicked(true);
      setTimeout(() => setIsClicked(false), 200);
      
      if (props.onClick) {
        props.onClick(e);
      }
    };

    const buttonClasses = cn(
      buttonVariants({ variant, size, animation, className }),
      {
        'success-pulse': success,
        'error-shake': error,
        'animate-scale-in': isClicked,
      }
    );
    
    return (
      <Comp
        className={buttonClasses}
        ref={ref}
        disabled={disabled || loading}
        onClick={handleClick}
        aria-busy={loading}
        aria-label={loading ? (loadingText || 'Loading...') : undefined}
        {...props}
      >
        {/* Shimmer effect overlay */}
        {animation === 'shimmer' && (
          <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/10 to-transparent" />
        )}

        {/* Content */}
        <span className="relative flex items-center justify-center">
          {loading && (
            <svg
              className="animate-spin -ml-1 mr-2 h-4 w-4 text-current"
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
          )}

          {leftIcon && !loading && (
            <span className="mr-2 h-4 w-4 flex items-center" aria-hidden="true">
              {leftIcon}
            </span>
          )}

          <span className={cn(loading && "opacity-80")}>
            {loading && loadingText ? loadingText : children}
          </span>

          {rightIcon && !loading && (
            <span className="ml-2 h-4 w-4 flex items-center" aria-hidden="true">
              {rightIcon}
            </span>
          )}
        </span>

        {/* Success indicator */}
        {success && (
          <div className="absolute inset-0 flex items-center justify-center">
            <svg className="h-4 w-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
        )}

        {/* Error indicator */}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center">
            <svg className="h-4 w-4 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
        )}
      </Comp>
    );
  }
);

EnhancedButton.displayName = "EnhancedButton";

export { EnhancedButton, buttonVariants };