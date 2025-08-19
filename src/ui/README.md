# Enhanced Glass UI Library for MindStream Glass

A comprehensive, modern UI component library built with advanced glassmorphism effects, smooth animations, and exceptional accessibility for the MindStream Glass application.

## 🌟 Key Features

- **Advanced Glassmorphism**: Enhanced blur effects, transparency gradients, and realistic glass textures
- **Smooth Micro-interactions**: Spring-based animations with natural easing curves
- **Full Accessibility**: WCAG 2.1 AA compliant with comprehensive ARIA support
- **Responsive Design**: Mobile-first approach with adaptive layouts
- **TypeScript Support**: Complete type safety with detailed interfaces
- **Performance Optimized**: Efficient animations and minimal re-renders

## 🎨 Design Philosophy

### Glassmorphism Excellence
- Subtle transparency layers (5-15% white opacity)
- Advanced backdrop-blur effects (16px-24px)
- Multi-layered shadows with inner highlights
- Gradient borders for depth and dimension

### Animation Principles
- **Natural Motion**: Spring-based easing `cubic-bezier(0.16, 1, 0.3, 1)`
- **Meaningful Feedback**: Every interaction provides visual confirmation
- **Performance First**: GPU-accelerated transforms and optimized animations
- **Accessibility Aware**: Respects `prefers-reduced-motion` settings

### Accessibility Standards
- **Keyboard Navigation**: Full tab order and focus management
- **Screen Reader Support**: Comprehensive ARIA labels and live regions
- **Color Contrast**: Meets WCAG AA standards with 4.5:1 ratio minimum
- **Focus Management**: Visible focus indicators and logical tab flow

## 📦 Components

### Core Components

#### EnhancedButton
Advanced button component with loading states, icons, and animations.

```tsx
import { EnhancedButton } from './components';

<EnhancedButton
  variant="glass-primary"
  size="lg"
  loading={isLoading}
  animation="shimmer"
  leftIcon={<Icon />}
  onClick={handleClick}
>
  Click Me
</EnhancedButton>
```

**Variants:**
- `glass` - Standard glass effect
- `glass-primary` - Primary action with stronger glass
- `glass-secondary` - Secondary action with subtle glass
- `glass-outline` - Outline style with hover effects
- `glass-ghost` - Minimal style with hover feedback
- `glass-danger` - Error/destructive actions
- `glass-success` - Success/confirmation actions

**Animations:**
- `shimmer` - Sliding highlight effect
- `pulse` - Gentle pulsing
- `float` - Subtle floating motion
- `bounce` - Bounce on hover

#### EnhancedCard
Flexible card component with interactive states and animations.

```tsx
import { EnhancedCard, CardHeader, CardContent } from './components';

<EnhancedCard
  variant="strong"
  interactive="hover"
  animation="slide-in"
  loading={isLoading}
  header={<CardHeader>Title</CardHeader>}
>
  <CardContent>
    Your content here
  </CardContent>
</EnhancedCard>
```

**Variants:**
- `default` - Standard glass card
- `subtle` - Light glass effect
- `strong` - Enhanced glass with stronger blur
- `floating` - Card with floating animation
- `minimal` - Minimal styling
- `gradient` - Gradient background

#### EnhancedInput
Advanced input component with validation states and accessibility.

```tsx
import { EnhancedInput } from './components';

<EnhancedInput
  label="Email Address"
  error={errors.email}
  success="Email is valid"
  leftIcon={<EmailIcon />}
  loading={isValidating}
  placeholder="Enter your email"
  helperText="We'll never share your email"
/>
```

**States:**
- `default` - Normal state
- `success` - Valid input with success styling
- `error` - Invalid input with error styling
- `warning` - Warning state

#### EnhancedModal
Accessible modal with focus trapping and animations.

```tsx
import { EnhancedModal, ModalHeader, ModalBody, ModalFooter } from './components';

<EnhancedModal
  isOpen={isOpen}
  onClose={handleClose}
  variant="strong"
  size="lg"
  title="Modal Title"
  animation="scale"
  closeOnBackdropClick={true}
  trapFocus={true}
>
  Modal content
</EnhancedModal>
```

**Animations:**
- `fade` - Simple fade in/out
- `slide` - Slide from top
- `scale` - Scale from center
- `bounce` - Bounce entrance

### Layout Components

#### EnhancedLayout
Responsive layout system with sidebar and header management.

```tsx
import { 
  EnhancedLayout, 
  LayoutHeader, 
  LayoutSidebar, 
  LayoutContent 
} from './components';

<EnhancedLayout
  responsive={true}
  header={<LayoutHeader>Header content</LayoutHeader>}
  sidebar={<LayoutSidebar>Sidebar content</LayoutSidebar>}
  background="glass-subtle"
  maxWidth="2xl"
>
  Main content
</EnhancedLayout>
```

### Loading Components

#### EnhancedSpinner
Variety of loading spinners with glass theming.

```tsx
import { 
  EnhancedSpinner, 
  LoadingSkeleton, 
  FullPageLoading,
  LoadingButton 
} from './components';

// Spinner variants
<EnhancedSpinner variant="glass" size="lg" text="Loading..." />
<EnhancedSpinner variant="dots" size="default" />
<EnhancedSpinner variant="pulse" size="xl" />
<EnhancedSpinner variant="bars" size="sm" />
<EnhancedSpinner variant="orbit" size="lg" />

// Skeleton loading
<LoadingSkeleton lines={3} width="100%" height="1rem" />

// Full page loading
<FullPageLoading text="Initializing..." variant="glass" />
```

### Notification System

#### Enhanced Notifications
Toast notification system with animations and positioning.

```tsx
import { 
  NotificationProvider, 
  useNotifications, 
  useToast 
} from './components';

// Wrap your app
<NotificationProvider>
  <App />
</NotificationProvider>

// Use in components
const toast = useToast();

toast.success('Success!', 'Operation completed successfully');
toast.error('Error!', 'Something went wrong');
toast.warning('Warning!', 'Please check your input');
toast.info('Info', 'New update available');
```

## 🎯 Usage Examples

### Basic Implementation

```tsx
import React, { useState } from 'react';
import {
  EnhancedButton,
  EnhancedCard,
  EnhancedInput,
  EnhancedLayout,
  NotificationProvider,
  useToast,
} from './ui/components';

export const MyApp: React.FC = () => {
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  const handleSubmit = async () => {
    setLoading(true);
    try {
      await submitForm(inputValue);
      toast.success('Success!', 'Form submitted successfully');
    } catch (error) {
      toast.error('Error', 'Failed to submit form');
    } finally {
      setLoading(false);
    }
  };

  return (
    <NotificationProvider>
      <EnhancedLayout background="glass-subtle">
        <EnhancedCard variant="strong" className="max-w-md mx-auto mt-8">
          <div className="space-y-6">
            <h1 className="glass-text-primary text-2xl font-bold text-center">
              Enhanced Form
            </h1>
            
            <EnhancedInput
              label="Your Input"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Enter some text"
              helperText="This field is required"
            />
            
            <EnhancedButton
              variant="glass-primary"
              loading={loading}
              onClick={handleSubmit}
              className="w-full"
              animation="shimmer"
            >
              Submit
            </EnhancedButton>
          </div>
        </EnhancedCard>
      </EnhancedLayout>
    </NotificationProvider>
  );
};
```

### Advanced Usage with Header

```tsx
import React from 'react';
import {
  EnhancedLayout,
  EnhancedMainHeader,
  LayoutHeader,
  LayoutSidebar,
  LayoutContent,
} from './ui/components';

export const Dashboard: React.FC = () => {
  return (
    <EnhancedLayout
      responsive={true}
      background="glass-subtle"
      header={
        <LayoutHeader>
          <EnhancedMainHeader
            onListenClick={() => console.log('Listen clicked')}
            onAskClick={() => console.log('Ask clicked')}
            onSettingsClick={() => console.log('Settings clicked')}
            isListening={false}
            isProcessing={false}
          />
        </LayoutHeader>
      }
      sidebar={
        <LayoutSidebar>
          {/* Sidebar content */}
        </LayoutSidebar>
      }
    >
      <LayoutContent>
        {/* Main content */}
      </LayoutContent>
    </EnhancedLayout>
  );
};
```

## 🎨 Theming and Customization

### CSS Custom Properties

The library uses CSS custom properties for consistent theming:

```css
:root {
  /* Glass Background Variations */
  --glass-bg-subtle: rgba(255, 255, 255, 0.08);
  --glass-bg-default: rgba(255, 255, 255, 0.12);
  --glass-bg-strong: rgba(255, 255, 255, 0.16);
  
  /* Glass Border Variations */
  --glass-border-subtle: rgba(255, 255, 255, 0.1);
  --glass-border-default: rgba(255, 255, 255, 0.15);
  --glass-border-strong: rgba(255, 255, 255, 0.2);
  
  /* Glass Text Colors */
  --glass-text-muted: rgba(255, 255, 255, 0.6);
  --glass-text-default: rgba(255, 255, 255, 0.85);
  --glass-text-primary: rgba(255, 255, 255, 1);
  
  /* Animation Timing */
  --glass-duration-fast: 150ms;
  --glass-duration-normal: 300ms;
  --glass-duration-slow: 500ms;
  
  /* Glass Easing */
  --glass-easing: cubic-bezier(0.16, 1, 0.3, 1);
}
```

### Utility Classes

```css
/* Glass Effects */
.glass-bg { /* Standard glass background */ }
.glass-bg-strong { /* Enhanced glass background */ }
.glass-bg-subtle { /* Subtle glass background */ }

.glass-border { /* Standard glass border */ }
.glass-border-strong { /* Enhanced glass border */ }

.glass-text { /* Standard glass text */ }
.glass-text-primary { /* Primary glass text */ }
.glass-text-muted { /* Muted glass text */ }

/* Interactive States */
.glass-hover { /* Hover effects */ }
.glass-active { /* Active/pressed state */ }
.glass-focus { /* Focus indicators */ }
.glass-disabled { /* Disabled state */ }

/* Animations */
.animate-slide-in { /* Slide in animation */ }
.animate-fade-in { /* Fade in animation */ }
.animate-scale-in { /* Scale in animation */ }
.animate-bounce-in { /* Bounce in animation */ }
.animate-glass-shimmer { /* Shimmer effect */ }
.animate-pulse-soft { /* Soft pulse */ }
.animate-float { /* Floating motion */ }

/* Loading States */
.loading-shimmer { /* Loading shimmer effect */ }
.success-pulse { /* Success pulse animation */ }
.error-shake { /* Error shake animation */ }
```

## ♿ Accessibility Features

### Keyboard Navigation
- **Tab Order**: Logical tab sequence throughout all components
- **Focus Management**: Visible focus indicators with proper contrast
- **Focus Trapping**: Modal and dropdown components trap focus appropriately
- **Escape Handling**: ESC key closes modals and dropdowns

### Screen Reader Support
- **ARIA Labels**: Comprehensive labeling for all interactive elements
- **Live Regions**: Dynamic content changes announced to screen readers
- **Role Definitions**: Proper ARIA roles for custom components
- **State Communication**: Loading, error, and success states communicated

### Visual Accessibility
- **Color Contrast**: Minimum 4.5:1 ratio for normal text, 3:1 for large text
- **Focus Indicators**: High-contrast focus rings visible on all focusable elements
- **Reduced Motion**: Respects `prefers-reduced-motion` user preference
- **Text Sizing**: Supports browser zoom up to 200% without loss of functionality

## 📱 Responsive Design

### Breakpoint System
```typescript
const breakpoints = {
  xs: '480px',    // Mobile portrait
  sm: '640px',    // Mobile landscape
  md: '768px',    // Tablet portrait
  lg: '1024px',   // Tablet landscape / Small desktop
  xl: '1280px',   // Desktop
  '2xl': '1536px' // Large desktop
};
```

### Mobile-First Approach
- Components are designed for mobile first
- Progressive enhancement for larger screens
- Touch-friendly target sizes (minimum 44px)
- Optimized for both touch and mouse interaction

### Adaptive Layouts
- Sidebar automatically collapses on mobile
- Component sizing adjusts based on screen size
- Typography scales appropriately
- Spacing adapts to screen real estate

## ⚡ Performance Optimizations

### Animation Performance
- GPU-accelerated transforms (`transform`, `opacity`)
- Avoid layout-triggering properties (`width`, `height`, `padding`)
- Use `will-change` property sparingly and remove after animation
- RequestAnimationFrame for smooth custom animations

### Bundle Optimization
- Tree-shakeable components
- Minimal dependencies
- Code splitting support
- Efficient CSS-in-JS with minimal runtime overhead

### Memory Management
- Proper cleanup of event listeners
- Animation frame cancellation
- ResizeObserver cleanup
- Modal focus restoration

## 🔧 Development Tools

### TypeScript Support
```typescript
import type { 
  EnhancedButtonProps,
  EnhancedCardProps,
  EnhancedInputProps,
  EnhancedModalProps 
} from './ui/components';
```

### Development Mode Features
- Breakpoint indicator in development
- Console warnings for accessibility issues
- Component prop validation
- Performance monitoring hooks

## 📚 Best Practices

### Component Composition
```tsx
// ✅ Good: Compose components for flexibility
<EnhancedCard variant="strong">
  <CardHeader>
    <CardTitle>Title</CardTitle>
    <CardDescription>Description</CardDescription>
  </CardHeader>
  <CardContent>
    Content here
  </CardContent>
  <CardFooter>
    Footer actions
  </CardFooter>
</EnhancedCard>

// ❌ Avoid: Monolithic components
<MonolithicCard 
  title="Title"
  description="Description" 
  content="Content"
  footerActions={[...]}
/>
```

### Animation Guidelines
```tsx
// ✅ Good: Meaningful animations
<EnhancedButton animation="shimmer" loading={isLoading}>
  Submit
</EnhancedButton>

// ❌ Avoid: Gratuitous animations
<EnhancedButton animation="bounce" className="animate-spin">
  Static Button
</EnhancedButton>
```

### Accessibility Patterns
```tsx
// ✅ Good: Proper labeling and state
<EnhancedInput
  label="Email Address"
  error={errors.email}
  aria-describedby="email-error"
  required
/>

// ❌ Avoid: Missing accessibility attributes
<input placeholder="Email" />
```

## 🤝 Contributing

### Development Setup
1. Clone the repository
2. Install dependencies: `npm install`
3. Start development server: `npm run dev`
4. Run tests: `npm test`
5. Build components: `npm run build`

### Component Development Guidelines
1. **TypeScript First**: All components must have proper TypeScript definitions
2. **Accessibility**: Ensure WCAG 2.1 AA compliance
3. **Testing**: Include unit tests and accessibility tests
4. **Documentation**: Update README and add examples
5. **Performance**: Profile animations and optimize for 60fps

### Testing Requirements
- Unit tests with Jest and React Testing Library
- Accessibility tests with @testing-library/jest-dom
- Visual regression tests for key components
- Performance tests for animations

## 🐛 Troubleshooting

### Common Issues

#### Animations not working
```tsx
// Ensure CSS is loaded and backdrop-filter is supported
if (CSS.supports('backdrop-filter', 'blur(10px)')) {
  // Use glass effects
} else {
  // Fallback styles
}
```

#### Focus issues in modals
```tsx
// Ensure proper focus management
<EnhancedModal
  trapFocus={true}
  restoreFocus={true}
  initialFocus={buttonRef}
>
```

#### Performance issues
```tsx
// Use memo for expensive components
const MemoizedCard = React.memo(EnhancedCard);

// Debounce expensive operations
const debouncedSearch = useDebounce(searchTerm, 300);
```

## 📄 License

This UI library is part of the MindStream Glass project and follows the same licensing terms.

## 🔄 Changelog

### v1.0.0 (Current)
- Initial release with complete component library
- Advanced glassmorphism effects
- Comprehensive accessibility support
- Responsive design system
- Animation framework
- Notification system
- Layout components

---

For more information and examples, see the `/examples` directory or run the interactive showcase component.