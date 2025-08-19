// Enhanced UI Component Library for MindStream Glass
// Modern glassmorphism design with advanced animations and accessibility

// Core Components
export * from './EnhancedButton';
export * from './EnhancedCard';
export * from './EnhancedInput';
export * from './EnhancedModal';
export * from './EnhancedSpinner';

// Layout Components
export * from './EnhancedLayout';

// Application-specific Components
export * from './EnhancedMainHeader';

// Notification System
export * from './EnhancedNotification';

// Update System Components
export * from './UpdateNotification';
export * from './UpdateSettings';
export * from './RollbackManager';

// Utilities
export * from '../lib/utils';

// Re-export existing components for compatibility
export { ErrorBoundary } from './ErrorBoundary';

// Component Groups for easier importing
export const GlassComponents = {
  Button: require('./EnhancedButton').EnhancedButton,
  Card: require('./EnhancedCard').EnhancedCard,
  Input: require('./EnhancedInput').EnhancedInput,
  Modal: require('./EnhancedModal').EnhancedModal,
  Spinner: require('./EnhancedSpinner').EnhancedSpinner,
  Layout: require('./EnhancedLayout').EnhancedLayout,
  MainHeader: require('./EnhancedMainHeader').EnhancedMainHeader,
};

export const LoadingComponents = {
  Spinner: require('./EnhancedSpinner').EnhancedSpinner,
  Skeleton: require('./EnhancedSpinner').LoadingSkeleton,
  FullPage: require('./EnhancedSpinner').FullPageLoading,
  Button: require('./EnhancedSpinner').LoadingButton,
};

export const LayoutComponents = {
  Layout: require('./EnhancedLayout').EnhancedLayout,
  Header: require('./EnhancedLayout').LayoutHeader,
  Sidebar: require('./EnhancedLayout').LayoutSidebar,
  Content: require('./EnhancedLayout').LayoutContent,
  Footer: require('./EnhancedLayout').LayoutFooter,
};

export const ModalComponents = {
  Modal: require('./EnhancedModal').EnhancedModal,
  Header: require('./EnhancedModal').ModalHeader,
  Body: require('./EnhancedModal').ModalBody,
  Footer: require('./EnhancedModal').ModalFooter,
};

export const NotificationComponents = {
  Provider: require('./EnhancedNotification').NotificationProvider,
  useNotifications: require('./EnhancedNotification').useNotifications,
  useToast: require('./EnhancedNotification').useToast,
};

// Type exports
export type { EnhancedButtonProps } from './EnhancedButton';
export type { EnhancedCardProps } from './EnhancedCard';
export type { EnhancedInputProps } from './EnhancedInput';
export type { EnhancedModalProps } from './EnhancedModal';
export type { EnhancedSpinnerProps } from './EnhancedSpinner';
export type { Notification } from './EnhancedNotification';

// Design system constants
export const GlassDesignSystem = {
  // Spacing scale
  spacing: {
    xs: '0.25rem',   // 4px
    sm: '0.5rem',    // 8px
    md: '1rem',      // 16px
    lg: '1.5rem',    // 24px
    xl: '2rem',      // 32px
    '2xl': '3rem',   // 48px
    '3xl': '4rem',   // 64px
  },
  
  // Radius scale
  radius: {
    none: '0',
    sm: '0.25rem',   // 4px
    md: '0.375rem',  // 6px
    lg: '0.5rem',    // 8px
    xl: '0.75rem',   // 12px
    '2xl': '1rem',   // 16px
    full: '9999px',
  },
  
  // Shadow scale
  shadows: {
    sm: '0 1px 2px rgba(0, 0, 0, 0.05)',
    md: '0 4px 6px rgba(0, 0, 0, 0.1)',
    lg: '0 10px 15px rgba(0, 0, 0, 0.1)',
    xl: '0 20px 25px rgba(0, 0, 0, 0.1)',
    '2xl': '0 25px 50px rgba(0, 0, 0, 0.25)',
    inner: 'inset 0 2px 4px rgba(0, 0, 0, 0.06)',
    glass: '0 8px 32px rgba(0, 0, 0, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.2)',
  },
  
  // Blur scale
  blur: {
    none: '0',
    sm: '4px',
    md: '12px',
    lg: '16px',
    xl: '24px',
    '2xl': '40px',
    '3xl': '64px',
  },
  
  // Animation durations
  durations: {
    fast: '150ms',
    normal: '300ms',
    slow: '500ms',
    slower: '700ms',
    slowest: '1000ms',
  },
  
  // Animation easings
  easings: {
    linear: 'linear',
    ease: 'ease',
    easeIn: 'ease-in',
    easeOut: 'ease-out',
    easeInOut: 'ease-in-out',
    spring: 'cubic-bezier(0.16, 1, 0.3, 1)',
    bounce: 'cubic-bezier(0.68, -0.55, 0.265, 1.55)',
    glass: 'cubic-bezier(0.16, 1, 0.3, 1)', // Signature glass easing
  },
  
  // Breakpoints
  breakpoints: {
    xs: '480px',
    sm: '640px',
    md: '768px',
    lg: '1024px',
    xl: '1280px',
    '2xl': '1536px',
  },
  
  // Glass color palette
  colors: {
    glass: {
      bg: {
        subtle: 'rgba(255, 255, 255, 0.08)',
        default: 'rgba(255, 255, 255, 0.12)',
        strong: 'rgba(255, 255, 255, 0.16)',
      },
      border: {
        subtle: 'rgba(255, 255, 255, 0.1)',
        default: 'rgba(255, 255, 255, 0.15)',
        strong: 'rgba(255, 255, 255, 0.2)',
      },
      text: {
        muted: 'rgba(255, 255, 255, 0.6)',
        default: 'rgba(255, 255, 255, 0.85)',
        primary: 'rgba(255, 255, 255, 1)',
      },
    },
  },
};

// Usage examples and documentation
export const ComponentExamples = {
  Button: `
    // Basic glass button
    <EnhancedButton variant="glass">Click me</EnhancedButton>
    
    // Loading button with animation
    <EnhancedButton 
      variant="glass-primary" 
      loading={true}
      animation="shimmer"
      leftIcon={<Icon />}
    >
      Loading...
    </EnhancedButton>
  `,
  
  Card: `
    // Interactive card with hover effects
    <EnhancedCard 
      variant="strong"
      interactive="hover"
      animation="slide-in"
      header={<CardHeader>Title</CardHeader>}
    >
      Content goes here
    </EnhancedCard>
  `,
  
  Input: `
    // Enhanced input with validation states
    <EnhancedInput
      variant="default"
      label="Email"
      error={errors.email}
      success="Email is valid"
      leftIcon={<EmailIcon />}
      placeholder="Enter your email"
    />
  `,
  
  Modal: `
    // Glass modal with custom positioning
    <EnhancedModal
      isOpen={isOpen}
      onClose={onClose}
      variant="strong"
      size="lg"
      position="center"
      animation="scale"
      title="Modal Title"
    >
      Modal content
    </EnhancedModal>
  `,
  
  Layout: `
    // Responsive layout with sidebar
    <EnhancedLayout
      responsive={true}
      header={<Header />}
      sidebar={<Sidebar />}
      background="glass-subtle"
      maxWidth="2xl"
    >
      Main content
    </EnhancedLayout>
  `,
};

// Best practices and guidelines
export const DesignGuidelines = {
  glassmorphism: [
    'Use subtle transparency (5-15% white) for backgrounds',
    'Apply backdrop-blur for the glass effect',
    'Add subtle borders with low opacity',
    'Layer elements with appropriate z-index',
    'Ensure sufficient contrast for accessibility',
  ],
  
  animations: [
    'Use spring easing (cubic-bezier(0.16, 1, 0.3, 1)) for natural motion',
    'Keep durations between 150ms-500ms for UI interactions',
    'Respect user preferences for reduced motion',
    'Use appropriate animation delays for sequential elements',
    'Provide meaningful feedback through micro-interactions',
  ],
  
  accessibility: [
    'Always provide proper ARIA labels and roles',
    'Ensure keyboard navigation works throughout',
    'Maintain sufficient color contrast ratios',
    'Provide alternative text for icons and images',
    'Test with screen readers and keyboard-only navigation',
  ],
  
  responsive: [
    'Design mobile-first, then enhance for larger screens',
    'Use flexible grid systems and relative units',
    'Optimize touch targets for mobile (44px minimum)',
    'Consider different input methods (touch, mouse, keyboard)',
    'Test across different screen sizes and orientations',
  ],
};

export default GlassComponents;