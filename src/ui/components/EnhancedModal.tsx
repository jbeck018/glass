import * as React from 'react';
import { createPortal } from 'react-dom';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/utils';

const modalVariants = cva(
  "fixed z-50 rounded-lg shadow-2xl",
  {
    variants: {
      variant: {
        default: "glass-bg-strong glass-border-strong",
        subtle: "glass-bg-subtle glass-border",
        strong: "glass-bg backdrop-blur-3xl border border-white/20",
        minimal: "bg-white/10 border border-white/20 backdrop-blur-lg",
        gradient: "bg-gradient-to-br from-white/20 to-white/5 border border-white/30 backdrop-blur-2xl",
      },
      size: {
        xs: "max-w-xs w-full mx-4",
        sm: "max-w-sm w-full mx-4",
        default: "max-w-md w-full mx-4",
        lg: "max-w-lg w-full mx-4",
        xl: "max-w-xl w-full mx-4",
        "2xl": "max-w-2xl w-full mx-4",
        "3xl": "max-w-3xl w-full mx-4",
        "4xl": "max-w-4xl w-full mx-4",
        "5xl": "max-w-5xl w-full mx-4",
        "6xl": "max-w-6xl w-full mx-4",
        full: "w-full h-full max-w-none mx-0 rounded-none",
      },
      position: {
        center: "top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2",
        top: "top-20 left-1/2 transform -translate-x-1/2",
        bottom: "bottom-20 left-1/2 transform -translate-x-1/2",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
      position: "center",
    },
  }
);

export interface EnhancedModalProps
  extends VariantProps<typeof modalVariants> {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  title?: string;
  description?: string;
  closeOnBackdropClick?: boolean;
  closeOnEscape?: boolean;
  showCloseButton?: boolean;
  className?: string;
  overlayClassName?: string;
  contentClassName?: string;
  preventScroll?: boolean;
  trapFocus?: boolean;
  initialFocus?: React.RefObject<HTMLElement>;
  restoreFocus?: boolean;
  animation?: 'fade' | 'slide' | 'scale' | 'bounce';
}

const EnhancedModal: React.FC<EnhancedModalProps> = ({
  isOpen,
  onClose,
  children,
  variant,
  size,
  position,
  title,
  description,
  closeOnBackdropClick = true,
  closeOnEscape = true,
  showCloseButton = true,
  className,
  overlayClassName,
  contentClassName,
  preventScroll = true,
  trapFocus = true,
  animation = 'scale',
  initialFocus,
  restoreFocus = true,
}) => {
  const [mounted, setMounted] = React.useState(false);
  const [isVisible, setIsVisible] = React.useState(false);
  const modalRef = React.useRef<HTMLDivElement>(null);
  const previousActiveElement = React.useRef<HTMLElement | null>(null);

  // Handle mount/unmount
  React.useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  // Handle open/close animations
  React.useEffect(() => {
    if (isOpen) {
      setIsVisible(true);
      if (restoreFocus) {
        previousActiveElement.current = document.activeElement as HTMLElement;
      }
    } else {
      const timer = setTimeout(() => setIsVisible(false), 150);
      return () => clearTimeout(timer);
    }
  }, [isOpen, restoreFocus]);

  // Handle body scroll lock
  React.useEffect(() => {
    if (isOpen && preventScroll) {
      const originalStyle = window.getComputedStyle(document.body).overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalStyle;
      };
    }
  }, [isOpen, preventScroll]);

  // Handle escape key
  React.useEffect(() => {
    if (!closeOnEscape) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose, closeOnEscape]);

  // Handle focus trap
  React.useEffect(() => {
    if (!isOpen || !trapFocus || !modalRef.current) return;

    const modal = modalRef.current;
    const focusableElements = modal.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    ) as NodeListOf<HTMLElement>;

    if (focusableElements.length === 0) return;

    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];

    // Focus initial element
    if (initialFocus?.current) {
      initialFocus.current.focus();
    } else {
      firstElement.focus();
    }

    const handleTabKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;

      if (event.shiftKey) {
        if (document.activeElement === firstElement) {
          event.preventDefault();
          lastElement.focus();
        }
      } else {
        if (document.activeElement === lastElement) {
          event.preventDefault();
          firstElement.focus();
        }
      }
    };

    modal.addEventListener('keydown', handleTabKey);
    return () => modal.removeEventListener('keydown', handleTabKey);
  }, [isOpen, trapFocus, initialFocus]);

  // Restore focus on close
  React.useEffect(() => {
    return () => {
      if (restoreFocus && previousActiveElement.current) {
        previousActiveElement.current.focus();
      }
    };
  }, [restoreFocus]);

  const handleBackdropClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (closeOnBackdropClick && event.target === event.currentTarget) {
      onClose();
    }
  };

  const getAnimationClasses = () => {
    const base = 'transition-all duration-300 ease-out';
    if (!isOpen) {
      switch (animation) {
        case 'fade':
          return `${base} opacity-0`;
        case 'slide':
          return `${base} opacity-0 translate-y-8`;
        case 'scale':
          return `${base} opacity-0 scale-95`;
        case 'bounce':
          return `${base} opacity-0 scale-50`;
        default:
          return `${base} opacity-0 scale-95`;
      }
    }
    return `${base} opacity-100 translate-y-0 scale-100`;
  };

  if (!mounted || !isVisible) return null;

  const modalContent = (
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center",
        overlayClassName
      )}
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? "modal-title" : undefined}
      aria-describedby={description ? "modal-description" : undefined}
    >
      {/* Backdrop */}
      <div
        className={cn(
          "fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-300",
          isOpen ? "opacity-100" : "opacity-0"
        )}
        aria-hidden="true"
      />

      {/* Modal */}
      <div
        ref={modalRef}
        className={cn(
          modalVariants({ variant, size, position }),
          getAnimationClasses(),
          className
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        {showCloseButton && (
          <button
            onClick={onClose}
            className="absolute top-4 right-4 z-10 p-1 rounded-full glass-hover glass-text-muted hover:glass-text-primary transition-colors"
            aria-label="Close modal"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}

        {/* Content */}
        <div className={cn("p-6", contentClassName)}>
          {/* Header */}
          {(title || description) && (
            <div className="mb-6">
              {title && (
                <h2 id="modal-title" className="text-xl font-semibold glass-text-primary mb-2">
                  {title}
                </h2>
              )}
              {description && (
                <p id="modal-description" className="glass-text-muted leading-relaxed">
                  {description}
                </p>
              )}
            </div>
          )}

          {/* Body */}
          <div className="glass-text">
            {children}
          </div>
        </div>

        {/* Decorative elements */}
        <div className="absolute inset-0 rounded-lg pointer-events-none overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

// Modal sub-components for better composition
const ModalHeader: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className }) => (
  <div className={cn("mb-6 pb-4 border-b border-white/10", className)}>
    {children}
  </div>
);

const ModalBody: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className }) => (
  <div className={cn("glass-text", className)}>
    {children}
  </div>
);

const ModalFooter: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className }) => (
  <div className={cn("mt-6 pt-4 border-t border-white/10 flex items-center justify-end gap-3", className)}>
    {children}
  </div>
);

export { 
  EnhancedModal, 
  ModalHeader, 
  ModalBody, 
  ModalFooter,
  modalVariants 
};