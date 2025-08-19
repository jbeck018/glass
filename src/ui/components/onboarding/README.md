# MindStream Glass Onboarding System

A comprehensive, delightful onboarding flow for new MindStream Glass users, built with React, TypeScript, and the app's signature glassmorphism design system.

## Features

### 🎨 **Beautiful Design**
- Glassmorphism design language with translucent elements
- Smooth animations and micro-interactions
- Responsive layout for all screen sizes
- Dark theme with glass effects and gradients

### ♿ **Accessibility First**
- Full keyboard navigation support
- Screen reader compatibility with ARIA labels
- Focus management and trap
- High contrast mode support
- Reduced motion respect

### 🎯 **Progressive User Experience**
- Guided step-by-step flow
- Interactive feature demonstrations
- Smart progress tracking
- Contextual help and tooltips
- Skip options for non-essential steps

### 🔧 **Flexible & Extensible**
- Modular step components
- TypeScript support with full type safety
- Customizable flow configuration
- Plugin-style architecture for custom steps

## Onboarding Steps

1. **Welcome Screen** - Product overview and user type selection
2. **Permissions Setup** - System access permissions (microphone, screen recording, etc.)
3. **API Configuration** - AI provider setup and key validation
4. **Feature Tour** - Interactive demonstration of core features
5. **Preferences** - Theme, shortcuts, and personal settings
6. **Team Invitation** - Join existing team or create new workspace
7. **Sample Session** - Hands-on demo of the recording workflow

## Quick Start

```tsx
import { OnboardingFlow } from '@/ui/components/onboarding';

function App() {
  const handleOnboardingComplete = (data: OnboardingData) => {
    // Process the collected onboarding data
    console.log('User preferences:', data.preferences);
    console.log('Selected theme:', data.preferences?.theme);
    console.log('API provider:', data.apiKeys?.provider);
    
    // Apply settings to your app
    applyUserPreferences(data);
    configureAPIKeys(data.apiKeys);
    setupTeamCollaboration(data.team);
  };

  return (
    <OnboardingFlow
      onComplete={handleOnboardingComplete}
      showProgress={true}
      allowKeyboardNavigation={true}
    />
  );
}
```

## Component Architecture

### Core Components

- **OnboardingFlow** - Main orchestrator component
- **OnboardingProvider** - Context provider for state management
- **OnboardingLayout** - Layout wrapper with progress and navigation
- **Step Components** - Individual onboarding steps

### Step Components

Each step is a self-contained component that follows the `OnboardingStepProps` interface:

```tsx
interface OnboardingStepProps {
  onNext: (data?: any) => void;
  onBack: () => void;
  onSkip?: () => void;
  stepData?: any;
  isFirstStep: boolean;
  isLastStep: boolean;
  currentStep: number;
  totalSteps: number;
}
```

## Customization

### Custom Step Configuration

```tsx
import { OnboardingStep } from '@/ui/components/onboarding';

const customSteps: OnboardingStep[] = [
  {
    id: 'welcome',
    title: 'Welcome',
    description: 'Get started with MindStream',
    component: WelcomeStep,
    canSkip: false,
    isRequired: true,
    estimatedTime: '2 min',
    icon: <WelcomeIcon />,
  },
  // ... more steps
];

<OnboardingProvider steps={customSteps} onComplete={handleComplete}>
  <OnboardingLayout steps={customSteps} />
</OnboardingProvider>
```

### Theme Customization

The onboarding system uses the app's glass theme system. Customize by modifying theme presets:

```tsx
// The system automatically adapts to the selected theme
// Supports: light-glass, dark-glass, midnight-blue, forest-green, high-contrast
```

### Custom Step Components

Create custom steps by implementing the `OnboardingStepProps` interface:

```tsx
import { OnboardingStepProps } from '@/ui/components/onboarding';

export const CustomStep: React.FC<OnboardingStepProps> = ({
  onNext,
  onBack,
  stepData,
  currentStep,
}) => {
  const handleContinue = () => {
    const data = { customField: 'value' };
    onNext(data);
  };

  return (
    <div>
      <h2>Custom Step Content</h2>
      {/* Your custom UI */}
      <button onClick={handleContinue}>Continue</button>
    </div>
  );
};
```

## Data Flow

The onboarding system collects user data through each step and provides it as a typed object:

```tsx
interface OnboardingData {
  welcome?: WelcomeData;
  permissions?: PermissionData;
  apiKeys?: APIKeyData;
  preferences?: PreferencesData;
  team?: TeamData;
  sampleSession?: SampleSessionData;
}
```

### Example Data Processing

```tsx
const handleOnboardingComplete = (data: OnboardingData) => {
  // Apply theme preferences
  if (data.preferences?.theme) {
    themeService.setTheme(data.preferences.theme);
  }

  // Configure shortcuts
  if (data.preferences?.shortcuts) {
    shortcutService.updateShortcuts(data.preferences.shortcuts);
  }

  // Set up API keys
  if (data.apiKeys?.apiKey) {
    aiService.configureProvider(data.apiKeys.provider, data.apiKeys.apiKey);
  }

  // Handle team setup
  if (data.team?.joinTeam) {
    teamService.joinTeam(data.team.inviteCode);
  } else if (data.team?.createTeam) {
    teamService.createTeam(data.team.createTeam);
  }

  // Save user preferences
  userService.saveOnboardingData(data);
};
```

## Accessibility Features

### Keyboard Navigation
- **Tab/Shift+Tab** - Navigate between focusable elements
- **Arrow Keys** - Navigate between steps (when enabled)
- **Enter/Space** - Activate buttons and controls
- **Escape** - Skip current step (when allowed)

### Screen Reader Support
- Semantic HTML structure
- ARIA labels and descriptions
- Live region announcements for step changes
- Progress information

### Focus Management
- Automatic focus on step entry
- Focus trap within modal content
- Visible focus indicators
- Logical tab order

## Performance Considerations

- **Lazy Loading** - Step components are loaded on demand
- **Optimized Animations** - Respects `prefers-reduced-motion`
- **Efficient Rendering** - Minimal re-renders with proper memoization
- **Small Bundle** - Tree-shakeable imports

## Browser Support

- **Modern Browsers** - Chrome 90+, Firefox 88+, Safari 14+, Edge 90+
- **Responsive Design** - Works on desktop, tablet, and mobile
- **Touch Support** - Optimized for touch interactions

## Development

### Running the Example

```bash
# Start the development server
npm run dev

# Navigate to the onboarding example
# The OnboardingExample component demonstrates all features
```

### Testing

```bash
# Run component tests
npm test onboarding

# Run accessibility tests
npm run test:a11y
```

### Building

```bash
# Build the components
npm run build:components

# Type checking
npm run type-check
```

## Contributing

When adding new onboarding steps:

1. Create the step component in `steps/`
2. Implement the `OnboardingStepProps` interface
3. Add proper TypeScript types for step data
4. Include accessibility features (ARIA labels, keyboard navigation)
5. Follow the glassmorphism design patterns
6. Add comprehensive tests

## Design System Integration

The onboarding system is fully integrated with MindStream's design system:

- **Glass Components** - Uses EnhancedButton, EnhancedCard, EnhancedInput
- **Theme System** - Adapts to all available themes
- **Animations** - Consistent with app-wide animation patterns
- **Typography** - Uses established text styles and hierarchy
- **Spacing** - Follows design system spacing tokens

## Best Practices

1. **Keep Steps Focused** - Each step should have a single, clear purpose
2. **Provide Context** - Explain why information is needed
3. **Show Progress** - Users should understand their position in the flow
4. **Enable Skipping** - Allow users to skip non-essential steps
5. **Validate Early** - Provide immediate feedback on user input
6. **Test Thoroughly** - Ensure accessibility and usability across devices

---

Built with ❤️ for the MindStream Glass user experience.