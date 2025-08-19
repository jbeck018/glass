import React, { useEffect, useRef } from 'react';
import { useOnboarding } from './OnboardingProvider';
import { OnboardingStep } from './types';
import { EnhancedButton } from '../EnhancedButton';
import { cn, focusUtils, animations } from '../../lib/utils';

interface OnboardingLayoutProps {
  steps: OnboardingStep[];
  className?: string;
  showProgress?: boolean;
  allowKeyboardNavigation?: boolean;
}

export const OnboardingLayout: React.FC<OnboardingLayoutProps> = ({
  steps,
  className,
  showProgress = true,
  allowKeyboardNavigation = true,
}) => {
  const {
    currentStep,
    totalSteps,
    nextStep,
    previousStep,
    skipStep,
    getStepData,
  } = useOnboarding();

  const containerRef = useRef<HTMLDivElement>(null);
  const currentStepInfo = steps[currentStep];
  const CurrentStepComponent = currentStepInfo?.component;

  // Handle keyboard navigation
  useEffect(() => {
    if (!allowKeyboardNavigation) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle if focus is within onboarding container
      if (containerRef.current && !containerRef.current.contains(document.activeElement)) {
        return;
      }

      switch (e.key) {
        case 'ArrowLeft':
          if (currentStep > 0) {
            e.preventDefault();
            previousStep();
          }
          break;
        case 'ArrowRight':
          if (currentStep < totalSteps - 1) {
            e.preventDefault();
            nextStep();
          }
          break;
        case 'Escape':
          if (currentStepInfo?.canSkip) {
            e.preventDefault();
            skipStep();
          }
          break;
      }
    };

    const handleKeyPress = (e: KeyboardEvent) => {
      if (containerRef.current) {
        focusUtils.trapFocus(containerRef.current, e);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('keydown', handleKeyPress);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('keydown', handleKeyPress);
    };
  }, [currentStep, totalSteps, allowKeyboardNavigation, currentStepInfo?.canSkip, nextStep, previousStep, skipStep]);

  // Focus management
  useEffect(() => {
    if (containerRef.current) {
      focusUtils.focusFirst(containerRef.current);
    }
  }, [currentStep]);

  if (!CurrentStepComponent) {
    return null;
  }

  const progressPercentage = ((currentStep + 1) / totalSteps) * 100;

  return (
    <div
      ref={containerRef}
      className={cn(
        'min-h-screen w-full relative overflow-hidden',
        'bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900',
        className
      )}
      role="main"
      aria-label="MindStream Glass Onboarding"
    >
      {/* Animated background elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl animate-pulse-soft" />
        <div className="absolute top-3/4 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl animate-pulse-soft" style={{ animationDelay: '1s' }} />
        <div className="absolute bottom-1/4 left-1/3 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl animate-pulse-soft" style={{ animationDelay: '2s' }} />
      </div>

      {/* Main content container */}
      <div className="relative z-10 flex flex-col min-h-screen">
        {/* Header with progress */}
        {showProgress && (
          <header className="p-6 glass-bg border-b glass-border">
            <div className="max-w-4xl mx-auto">
              {/* Progress bar */}
              <div className="mb-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-white/70">
                    Step {currentStep + 1} of {totalSteps}
                  </span>
                  <span className="text-sm text-white/70">
                    {currentStepInfo?.estimatedTime && `~${currentStepInfo.estimatedTime}`}
                  </span>
                </div>
                <div 
                  className="w-full h-2 glass-bg-subtle rounded-full overflow-hidden"
                  role="progressbar"
                  aria-valuenow={currentStep + 1}
                  aria-valuemin={1}
                  aria-valuemax={totalSteps}
                  aria-label={`Onboarding progress: ${currentStep + 1} of ${totalSteps} steps completed`}
                >
                  <div 
                    className="h-full bg-gradient-to-r from-blue-400 to-purple-400 transition-all duration-500 ease-out"
                    style={{ width: `${progressPercentage}%` }}
                  />
                </div>
              </div>

              {/* Step indicators */}
              <div className="flex items-center justify-center space-x-2">
                {steps.map((step, index) => (
                  <div
                    key={step.id}
                    className={cn(
                      'flex items-center',
                      index < steps.length - 1 && 'mr-4'
                    )}
                  >
                    <div
                      className={cn(
                        'w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium transition-all duration-300',
                        index <= currentStep
                          ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/25'
                          : 'glass-bg-subtle text-white/50 border glass-border',
                        index === currentStep && 'ring-2 ring-blue-400/50 scale-110'
                      )}
                    >
                      {index < currentStep ? (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                      ) : (
                        index + 1
                      )}
                    </div>
                    {index < steps.length - 1 && (
                      <div
                        className={cn(
                          'w-8 h-0.5 mx-2 transition-all duration-300',
                          index < currentStep ? 'bg-blue-500' : 'bg-white/20'
                        )}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </header>
        )}

        {/* Main content area */}
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-4xl">
            {/* Step header */}
            <div className="text-center mb-8">
              {currentStepInfo?.icon && (
                <div className="w-16 h-16 mx-auto mb-4 glass-bg-strong rounded-2xl flex items-center justify-center">
                  <div className="text-blue-400 w-8 h-8">
                    {currentStepInfo.icon}
                  </div>
                </div>
              )}
              <h1 className="text-3xl font-bold text-white mb-2">
                {currentStepInfo?.title}
              </h1>
              <p className="text-lg text-white/70 max-w-2xl mx-auto">
                {currentStepInfo?.description}
              </p>
            </div>

            {/* Step content */}
            <div className="glass-bg glass-border rounded-2xl p-8">
              <CurrentStepComponent
                onNext={nextStep}
                onBack={previousStep}
                onSkip={currentStepInfo?.canSkip ? skipStep : undefined}
                stepData={getStepData(currentStepInfo.id)}
                isFirstStep={currentStep === 0}
                isLastStep={currentStep === totalSteps - 1}
                currentStep={currentStep}
                totalSteps={totalSteps}
              />
            </div>
          </div>
        </main>

        {/* Footer with navigation */}
        <footer className="p-6 glass-bg border-t glass-border">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <div>
              {currentStep > 0 && (
                <EnhancedButton
                  variant="glass-outline"
                  size="lg"
                  onClick={previousStep}
                  leftIcon={
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                  }
                >
                  Back
                </EnhancedButton>
              )}
            </div>

            <div className="flex items-center space-x-4">
              {currentStepInfo?.canSkip && (
                <EnhancedButton
                  variant="glass-ghost"
                  size="lg"
                  onClick={skipStep}
                >
                  Skip for now
                </EnhancedButton>
              )}
              
              <EnhancedButton
                variant="glass-primary"
                size="lg"
                animation="shimmer"
                rightIcon={
                  currentStep === totalSteps - 1 ? (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  )
                }
                onClick={() => nextStep()}
              >
                {currentStep === totalSteps - 1 ? 'Complete Setup' : 'Continue'}
              </EnhancedButton>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};