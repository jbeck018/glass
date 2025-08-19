import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/utils';

const cardVariants = cva(
  "relative rounded-lg transition-all duration-300 ease-out",
  {
    variants: {
      variant: {
        default: "glass-card-enhanced",
        subtle: "glass-bg-subtle glass-border p-4",
        strong: "glass-bg-strong glass-border-strong p-6 shadow-xl",
        floating: "glass-card-enhanced shadow-2xl hover:shadow-3xl animate-float",
        minimal: "bg-white/5 border border-white/10 backdrop-blur-sm p-4",
        gradient: "bg-gradient-to-br from-white/15 to-white/5 border border-white/20 backdrop-blur-lg p-6",
      },
      size: {
        sm: "p-4",
        default: "p-6",
        lg: "p-8",
        xl: "p-10",
      },
      interactive: {
        none: "",
        hover: "hover:scale-[1.02] hover:-translate-y-1 cursor-pointer",
        press: "hover:scale-[1.02] active:scale-[0.98] cursor-pointer",
        glow: "hover:shadow-[0_0_30px_rgba(255,255,255,0.1)] hover:border-white/30",
      },
      animation: {
        none: "",
        shimmer: "animate-glass-shimmer",
        pulse: "animate-pulse-soft",
        float: "animate-float",
        'slide-in': "animate-slide-in",
        'fade-in': "animate-fade-in",
        'scale-in': "animate-scale-in",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
      interactive: "none",
      animation: "none",
    },
  }
);

export interface EnhancedCardProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {
  loading?: boolean;
  error?: boolean;
  success?: boolean;
  header?: React.ReactNode;
  footer?: React.ReactNode;
}

const EnhancedCard = React.forwardRef<HTMLDivElement, EnhancedCardProps>(
  ({ 
    className, 
    variant, 
    size, 
    interactive,
    animation,
    loading = false,
    error = false,
    success = false,
    header,
    footer,
    children, 
    ...props 
  }, ref) => {
    const cardClasses = cn(
      cardVariants({ variant, size, interactive, animation, className }),
      {
        'loading-shimmer': loading,
        'border-red-400/30 bg-red-500/5': error,
        'border-green-400/30 bg-green-500/5': success,
      }
    );

    return (
      <div
        className={cardClasses}
        ref={ref}
        role={interactive !== 'none' ? 'button' : undefined}
        tabIndex={interactive !== 'none' ? 0 : undefined}
        {...props}
      >
        {/* Shimmer overlay for loading */}
        {loading && (
          <div className="absolute inset-0 rounded-lg overflow-hidden">
            <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-white/20 to-transparent" />
          </div>
        )}

        {/* Header */}
        {header && (
          <div className="mb-4 pb-4 border-b border-white/10">
            {header}
          </div>
        )}

        {/* Content */}
        <div className="relative z-10">
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div className="mt-4 pt-4 border-t border-white/10">
            {footer}
          </div>
        )}

        {/* Status indicators */}
        {error && (
          <div className="absolute top-2 right-2 w-2 h-2 bg-red-400 rounded-full animate-pulse" />
        )}
        
        {success && (
          <div className="absolute top-2 right-2 w-2 h-2 bg-green-400 rounded-full animate-pulse" />
        )}
      </div>
    );
  }
);

EnhancedCard.displayName = "EnhancedCard";

// Card sub-components
const CardHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex flex-col space-y-1.5 mb-4", className)}
    {...props}
  />
));
CardHeader.displayName = "CardHeader";

const CardTitle = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h3
    ref={ref}
    className={cn("text-lg font-semibold leading-none tracking-tight glass-text-primary", className)}
    {...props}
  />
));
CardTitle.displayName = "CardTitle";

const CardDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn("text-sm glass-text-muted leading-relaxed", className)}
    {...props}
  />
));
CardDescription.displayName = "CardDescription";

const CardContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("", className)} {...props} />
));
CardContent.displayName = "CardContent";

const CardFooter = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex items-center pt-4 mt-4 border-t border-white/10", className)}
    {...props}
  />
));
CardFooter.displayName = "CardFooter";

export {
  EnhancedCard,
  CardHeader,
  CardFooter,
  CardTitle,
  CardDescription,
  CardContent,
  cardVariants,
};