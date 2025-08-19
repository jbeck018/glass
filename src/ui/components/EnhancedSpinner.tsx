import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/utils';

const spinnerVariants = cva(
  "animate-spin",
  {
    variants: {
      variant: {
        default: "border-white/20 border-t-white/60",
        primary: "border-blue-400/20 border-t-blue-400",
        success: "border-green-400/20 border-t-green-400",
        warning: "border-yellow-400/20 border-t-yellow-400",
        error: "border-red-400/20 border-t-red-400",
        glass: "border-white/10 border-t-white/40",
        dots: "",
        pulse: "",
        bars: "",
        orbit: "",
      },
      size: {
        xs: "h-3 w-3 border-2",
        sm: "h-4 w-4 border-2",
        default: "h-6 w-6 border-2",
        lg: "h-8 w-8 border-2",
        xl: "h-12 w-12 border-3",
        "2xl": "h-16 w-16 border-4",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface EnhancedSpinnerProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof spinnerVariants> {
  text?: string;
  overlay?: boolean;
  center?: boolean;
}

const EnhancedSpinner = React.forwardRef<HTMLDivElement, EnhancedSpinnerProps>(
  ({ 
    className, 
    variant, 
    size, 
    text, 
    overlay = false,
    center = false,
    ...props 
  }, ref) => {
    const renderSpinner = () => {
      switch (variant) {
        case 'dots':
          return (
            <div className="flex items-center space-x-1">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className={cn(
                    "rounded-full bg-white/60 animate-pulse",
                    {
                      'h-1 w-1': size === 'xs',
                      'h-1.5 w-1.5': size === 'sm',
                      'h-2 w-2': size === 'default',
                      'h-2.5 w-2.5': size === 'lg',
                      'h-3 w-3': size === 'xl',
                      'h-4 w-4': size === '2xl',
                    }
                  )}
                  style={{
                    animationDelay: `${i * 0.2}s`,
                    animationDuration: '1s',
                  }}
                />
              ))}
            </div>
          );

        case 'pulse':
          return (
            <div className={cn("relative", {
              'h-6 w-6': size === 'xs',
              'h-8 w-8': size === 'sm',
              'h-12 w-12': size === 'default',
              'h-16 w-16': size === 'lg',
              'h-20 w-20': size === 'xl',
              'h-24 w-24': size === '2xl',
            })}>
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="absolute inset-0 rounded-full border border-white/30 animate-ping"
                  style={{
                    animationDelay: `${i * 0.4}s`,
                    animationDuration: '1.2s',
                  }}
                />
              ))}
            </div>
          );

        case 'bars':
          return (
            <div className="flex items-center space-x-1">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={cn(
                    "bg-white/60 animate-pulse",
                    {
                      'h-3 w-0.5': size === 'xs',
                      'h-4 w-1': size === 'sm',
                      'h-6 w-1': size === 'default',
                      'h-8 w-1.5': size === 'lg',
                      'h-10 w-2': size === 'xl',
                      'h-12 w-2.5': size === '2xl',
                    }
                  )}
                  style={{
                    animationDelay: `${i * 0.1}s`,
                    animationDuration: '0.8s',
                  }}
                />
              ))}
            </div>
          );

        case 'orbit':
          return (
            <div className={cn("relative", {
              'h-6 w-6': size === 'xs',
              'h-8 w-8': size === 'sm',
              'h-12 w-12': size === 'default',
              'h-16 w-16': size === 'lg',
              'h-20 w-20': size === 'xl',
              'h-24 w-24': size === '2xl',
            })}>
              <div className="absolute inset-0 animate-spin">
                <div className="absolute top-0 left-1/2 transform -translate-x-1/2 h-1.5 w-1.5 bg-white/80 rounded-full" />
                <div className="absolute bottom-0 left-1/2 transform -translate-x-1/2 h-1 w-1 bg-white/40 rounded-full" />
              </div>
              <div className="absolute inset-1 animate-spin" style={{ animationDirection: 'reverse', animationDuration: '1.5s' }}>
                <div className="absolute right-0 top-1/2 transform -translate-y-1/2 h-1 w-1 bg-white/60 rounded-full" />
              </div>
            </div>
          );

        default:
          return (
            <div
              className={cn(
                "rounded-full border-solid",
                spinnerVariants({ variant, size, className })
              )}
            />
          );
      }
    };

    const content = (
      <div
        ref={ref}
        className={cn(
          "flex items-center justify-center",
          {
            "flex-col gap-3": text,
            "fixed inset-0 z-50": overlay,
            "glass-bg backdrop-blur-sm": overlay,
          },
          center && "min-h-[200px]",
          className
        )}
        role="status"
        aria-label={text || "Loading"}
        {...props}
      >
        {renderSpinner()}
        
        {text && (
          <div className="text-sm glass-text-muted animate-pulse">
            {text}
          </div>
        )}
      </div>
    );

    if (overlay) {
      return (
        <div className="fixed inset-0 z-50 glass-bg backdrop-blur-sm flex items-center justify-center">
          {content}
        </div>
      );
    }

    return content;
  }
);

EnhancedSpinner.displayName = "EnhancedSpinner";

// Loading Skeleton Component
interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  width?: string | number;
  height?: string | number;
  rounded?: boolean;
  lines?: number;
}

const LoadingSkeleton: React.FC<SkeletonProps> = ({
  className,
  width,
  height,
  rounded = false,
  lines = 1,
  style,
  ...props
}) => {
  if (lines > 1) {
    return (
      <div className={cn("space-y-2", className)} {...props}>
        {Array.from({ length: lines }, (_, i) => (
          <div
            key={i}
            className={cn(
              "loading-shimmer animate-pulse",
              rounded ? "rounded-full" : "rounded",
              i === lines - 1 && "w-3/4" // Last line is shorter
            )}
            style={{
              width: i === lines - 1 ? '75%' : width,
              height: height || '1rem',
              ...style,
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "loading-shimmer animate-pulse",
        rounded ? "rounded-full" : "rounded",
        className
      )}
      style={{
        width,
        height: height || '1rem',
        ...style,
      }}
      {...props}
    />
  );
};

// Full Page Loading Component
interface FullPageLoadingProps {
  text?: string;
  variant?: EnhancedSpinnerProps['variant'];
  size?: EnhancedSpinnerProps['size'];
}

const FullPageLoading: React.FC<FullPageLoadingProps> = ({
  text = "Loading...",
  variant = "glass",
  size = "xl",
}) => {
  React.useEffect(() => {
    // Prevent body scroll when full page loading is active
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 glass-bg backdrop-blur-lg flex items-center justify-center">
      <div className="text-center space-y-6">
        <EnhancedSpinner variant={variant} size={size} />
        <div className="space-y-2">
          <div className="text-lg font-medium glass-text-primary">
            {text}
          </div>
          <div className="text-sm glass-text-muted">
            Please wait while we prepare your experience
          </div>
        </div>
      </div>
    </div>
  );
};

// Loading Button State
interface LoadingButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingText?: string;
  variant?: 'glass' | 'primary' | 'secondary';
  size?: 'sm' | 'default' | 'lg';
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const LoadingButton: React.FC<LoadingButtonProps> = ({
  loading = false,
  loadingText,
  children,
  disabled,
  className,
  variant = 'glass',
  size = 'default',
  leftIcon,
  rightIcon,
  ...props
}) => {
  return (
    <button
      className={cn(
        "glass-button-enhanced inline-flex items-center justify-center gap-2 font-medium transition-all focus:outline-none focus:ring-2 focus:ring-white/20",
        {
          'px-3 py-1.5 text-sm rounded-md': size === 'sm',
          'px-4 py-2 text-sm rounded-md': size === 'default',
          'px-6 py-3 text-base rounded-lg': size === 'lg',
        },
        className
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <>
          <EnhancedSpinner size="xs" variant="glass" />
          {loadingText || children}
        </>
      ) : (
        <>
          {leftIcon && <span className="w-4 h-4">{leftIcon}</span>}
          {children}
          {rightIcon && <span className="w-4 h-4">{rightIcon}</span>}
        </>
      )}
    </button>
  );
};

export { 
  EnhancedSpinner, 
  LoadingSkeleton, 
  FullPageLoading, 
  LoadingButton,
  spinnerVariants 
};