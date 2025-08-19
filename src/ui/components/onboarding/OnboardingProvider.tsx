import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { OnboardingContextType, OnboardingData, OnboardingStep } from './types';
import { a11yUtils } from '../../lib/utils';

const OnboardingContext = createContext<OnboardingContextType | undefined>(undefined);

interface OnboardingProviderProps {
  children: ReactNode;
  steps: OnboardingStep[];
  onComplete: (data: OnboardingData) => void;
  initialStep?: number;
}

export const OnboardingProvider: React.FC<OnboardingProviderProps> = ({
  children,
  steps,
  onComplete,
  initialStep = 0,
}) => {
  const [currentStep, setCurrentStep] = useState(initialStep);
  const [stepData, setStepData] = useState<Record<string, any>>({});
  const [isComplete, setIsComplete] = useState(false);

  const goToStep = useCallback((step: number) => {
    if (step >= 0 && step < steps.length) {
      setCurrentStep(step);
      
      // Announce step change to screen readers
      const stepInfo = steps[step];
      a11yUtils.announce(
        `Step ${step + 1} of ${steps.length}: ${stepInfo.title}`,
        'polite'
      );
    }
  }, [steps]);

  const nextStep = useCallback(async (data?: any) => {
    const currentStepInfo = steps[currentStep];
    
    // Save data for current step
    if (data && currentStepInfo) {
      setStepData(prev => ({
        ...prev,
        [currentStepInfo.id]: data,
      }));
    }

    // Validate step if validation function provided
    if (currentStepInfo?.validation) {
      const isValid = await currentStepInfo.validation();
      if (!isValid) {
        a11yUtils.announce('Please complete all required fields before continuing', 'assertive');
        return;
      }
    }

    // Move to next step or complete
    if (currentStep < steps.length - 1) {
      setCurrentStep(prev => prev + 1);
      
      const nextStepInfo = steps[currentStep + 1];
      a11yUtils.announce(
        `Moving to step ${currentStep + 2}: ${nextStepInfo.title}`,
        'polite'
      );
    } else {
      completeOnboarding();
    }
  }, [currentStep, steps]);

  const previousStep = useCallback(() => {
    if (currentStep > 0) {
      setCurrentStep(prev => prev - 1);
      
      const prevStepInfo = steps[currentStep - 1];
      a11yUtils.announce(
        `Returning to step ${currentStep}: ${prevStepInfo.title}`,
        'polite'
      );
    }
  }, [currentStep, steps]);

  const skipStep = useCallback(() => {
    const currentStepInfo = steps[currentStep];
    
    if (!currentStepInfo?.canSkip) {
      a11yUtils.announce('This step cannot be skipped', 'assertive');
      return;
    }

    if (currentStep < steps.length - 1) {
      setCurrentStep(prev => prev + 1);
      
      const nextStepInfo = steps[currentStep + 1];
      a11yUtils.announce(
        `Skipped to step ${currentStep + 2}: ${nextStepInfo.title}`,
        'polite'
      );
    } else {
      completeOnboarding();
    }
  }, [currentStep, steps]);

  const completeOnboarding = useCallback(() => {
    setIsComplete(true);
    
    // Compile all step data
    const compiledData: OnboardingData = {};
    steps.forEach(step => {
      if (stepData[step.id]) {
        compiledData[step.id as keyof OnboardingData] = stepData[step.id];
      }
    });

    a11yUtils.announce('Onboarding completed successfully!', 'polite');
    onComplete(compiledData);
  }, [stepData, steps, onComplete]);

  const updateStepData = useCallback((stepId: string, data: any) => {
    setStepData(prev => ({
      ...prev,
      [stepId]: { ...prev[stepId], ...data },
    }));
  }, []);

  const getStepData = useCallback((stepId: string) => {
    return stepData[stepId] || {};
  }, [stepData]);

  const contextValue: OnboardingContextType = {
    currentStep,
    totalSteps: steps.length,
    isComplete,
    stepData,
    goToStep,
    nextStep,
    previousStep,
    skipStep,
    completeOnboarding,
    updateStepData,
    getStepData,
  };

  return (
    <OnboardingContext.Provider value={contextValue}>
      {children}
    </OnboardingContext.Provider>
  );
};

export const useOnboarding = (): OnboardingContextType => {
  const context = useContext(OnboardingContext);
  if (!context) {
    throw new Error('useOnboarding must be used within an OnboardingProvider');
  }
  return context;
};