// Main onboarding flow
export { OnboardingFlow, OnboardingProvider, OnboardingLayout, useOnboarding, ONBOARDING_STEPS } from './OnboardingFlow';

// Individual step components (for custom flows)
export { WelcomeStep } from './steps/WelcomeStep';
export { PermissionsStep } from './steps/PermissionsStep';
export { APIKeysStep } from './steps/APIKeysStep';
export { FeatureTourStep } from './steps/FeatureTourStep';
export { PreferencesStep } from './steps/PreferencesStep';
export { TeamInviteStep } from './steps/TeamInviteStep';
export { SampleSessionStep } from './steps/SampleSessionStep';

// Types
export type {
  OnboardingStep,
  OnboardingStepProps,
  OnboardingContextType,
  OnboardingData,
  WelcomeData,
  PermissionData,
  APIKeyData,
  PreferencesData,
  TeamData,
  SampleSessionData,
} from './types';