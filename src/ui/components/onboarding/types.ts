export interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  component: React.ComponentType<OnboardingStepProps>;
  canSkip?: boolean;
  isRequired?: boolean;
  validation?: () => Promise<boolean> | boolean;
  estimatedTime?: string;
  icon?: React.ReactNode;
}

export interface OnboardingStepProps {
  onNext: (data?: any) => void;
  onBack: () => void;
  onSkip?: () => void;
  stepData?: any;
  isFirstStep: boolean;
  isLastStep: boolean;
  currentStep: number;
  totalSteps: number;
}

export interface OnboardingContextType {
  currentStep: number;
  totalSteps: number;
  isComplete: boolean;
  stepData: Record<string, any>;
  goToStep: (step: number) => void;
  nextStep: (data?: any) => void;
  previousStep: () => void;
  skipStep: () => void;
  completeOnboarding: () => void;
  updateStepData: (stepId: string, data: any) => void;
  getStepData: (stepId: string) => any;
}

export interface WelcomeData {
  userType: 'individual' | 'team' | 'enterprise';
  primaryUseCase: 'productivity' | 'research' | 'meetings' | 'content-creation' | 'other';
  goals: string[];
}

export interface PermissionData {
  microphone: boolean;
  screenRecording: boolean;
  notifications: boolean;
  accessibility: boolean;
  fileSystem: boolean;
}

export interface APIKeyData {
  provider: 'openai' | 'anthropic' | 'google' | 'custom';
  apiKey: string;
  testConnection: boolean;
  modelPreferences?: {
    chat: string;
    transcription: string;
    summary: string;
  };
}

export interface PreferencesData {
  theme: string;
  shortcuts: Record<string, string>;
  language: string;
  autoStart: boolean;
  minimizeToTray: boolean;
  showNotifications: boolean;
}

export interface TeamData {
  joinTeam: boolean;
  inviteCode?: string;
  createTeam?: {
    name: string;
    description: string;
    inviteMembers: string[];
  };
}

export interface SampleSessionData {
  completedDemo: boolean;
  recordedSample: boolean;
  exploredFeatures: string[];
}

export interface OnboardingData {
  welcome?: WelcomeData;
  permissions?: PermissionData;
  apiKeys?: APIKeyData;
  preferences?: PreferencesData;
  team?: TeamData;
  sampleSession?: SampleSessionData;
}