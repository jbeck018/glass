import React from 'react';
import { OnboardingProvider } from './OnboardingProvider';
import { OnboardingLayout } from './OnboardingLayout';
import { OnboardingStep, OnboardingData } from './types';

// Import all step components
import { WelcomeStep } from './steps/WelcomeStep';
import { PermissionsStep } from './steps/PermissionsStep';
import { APIKeysStep } from './steps/APIKeysStep';
import { FeatureTourStep } from './steps/FeatureTourStep';
import { PreferencesStep } from './steps/PreferencesStep';
import { TeamInviteStep } from './steps/TeamInviteStep';
import { SampleSessionStep } from './steps/SampleSessionStep';

// Define the onboarding flow steps
const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to MindStream Glass',
    description: 'Let\'s get to know you and set up your perfect AI workspace',
    component: WelcomeStep,
    canSkip: false,
    isRequired: true,
    estimatedTime: '2 min',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 4V2a1 1 0 011-1h8a1 1 0 011 1v2m-9 0h10a2 2 0 012 2v2.586a1 1 0 01-.293.707L18 9v10a2 2 0 01-2 2H8a2 2 0 01-2-2V9l-1.707-2.707A1 1 0 014 5.586V3a2 2 0 012-2z" />
      </svg>
    ),
  },
  {
    id: 'permissions',
    title: 'System Permissions',
    description: 'Grant necessary permissions for the best MindStream experience',
    component: PermissionsStep,
    canSkip: true,
    isRequired: false,
    estimatedTime: '3 min',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
      </svg>
    ),
  },
  {
    id: 'apiKeys',
    title: 'AI Provider Setup',
    description: 'Connect your preferred AI services for intelligent features',
    component: APIKeysStep,
    canSkip: true,
    isRequired: false,
    estimatedTime: '4 min',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
      </svg>
    ),
  },
  {
    id: 'featureTour',
    title: 'Feature Showcase',
    description: 'Discover the powerful capabilities of MindStream Glass',
    component: FeatureTourStep,
    canSkip: true,
    isRequired: false,
    estimatedTime: '5 min',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
      </svg>
    ),
  },
  {
    id: 'preferences',
    title: 'Customize Experience',
    description: 'Set up themes, shortcuts, and personal preferences',
    component: PreferencesStep,
    canSkip: true,
    isRequired: false,
    estimatedTime: '3 min',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
  {
    id: 'team',
    title: 'Team Collaboration',
    description: 'Join a team or set up collaboration workspace',
    component: TeamInviteStep,
    canSkip: true,
    isRequired: false,
    estimatedTime: '4 min',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
      </svg>
    ),
  },
  {
    id: 'sampleSession',
    title: 'Try MindStream',
    description: 'Experience the power of AI-driven recording and analysis',
    component: SampleSessionStep,
    canSkip: true,
    isRequired: false,
    estimatedTime: '5 min',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h1m4 0h1m-6 4h8m-9 4h10a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    ),
  },
];

interface OnboardingFlowProps {
  onComplete: (data: OnboardingData) => void;
  initialStep?: number;
  className?: string;
  showProgress?: boolean;
  allowKeyboardNavigation?: boolean;
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  onComplete,
  initialStep = 0,
  className,
  showProgress = true,
  allowKeyboardNavigation = true,
}) => {
  return (
    <OnboardingProvider
      steps={ONBOARDING_STEPS}
      onComplete={onComplete}
      initialStep={initialStep}
    >
      <OnboardingLayout
        steps={ONBOARDING_STEPS}
        className={className}
        showProgress={showProgress}
        allowKeyboardNavigation={allowKeyboardNavigation}
      />
    </OnboardingProvider>
  );
};

// Export individual components for custom implementations
export { OnboardingProvider, OnboardingLayout, useOnboarding } from './OnboardingProvider';
export { ONBOARDING_STEPS };
export type { OnboardingStep, OnboardingData } from './types';