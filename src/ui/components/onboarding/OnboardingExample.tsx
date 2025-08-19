import React, { useState } from 'react';
import { OnboardingFlow } from './OnboardingFlow';
import { OnboardingData } from './types';
import { EnhancedButton } from '../EnhancedButton';
import { EnhancedCard } from '../EnhancedCard';

/**
 * Example implementation of the MindStream Glass onboarding flow
 * This component demonstrates how to integrate the onboarding system
 * into your application.
 */
export const OnboardingExample: React.FC = () => {
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboardingData, setOnboardingData] = useState<OnboardingData | null>(null);
  const [isComplete, setIsComplete] = useState(false);

  const handleOnboardingComplete = (data: OnboardingData) => {
    setOnboardingData(data);
    setIsComplete(true);
    setShowOnboarding(false);

    // Here you would typically:
    // 1. Save the onboarding data to your database
    // 2. Apply user preferences (theme, shortcuts, etc.)
    // 3. Set up API keys and permissions
    // 4. Configure team settings
    // 5. Mark user as onboarded
    
    console.log('Onboarding completed with data:', data);
  };

  const restartOnboarding = () => {
    setOnboardingData(null);
    setIsComplete(false);
    setShowOnboarding(true);
  };

  if (showOnboarding) {
    return (
      <OnboardingFlow
        onComplete={handleOnboardingComplete}
        showProgress={true}
        allowKeyboardNavigation={true}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center space-y-4">
          <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
            MindStream Glass Onboarding
          </h1>
          <p className="text-xl text-white/80">
            Experience the comprehensive onboarding flow designed for delightful user experience
          </p>
        </div>

        {/* Onboarding Status */}
        <EnhancedCard variant="glass-subtle" className="text-center">
          {isComplete ? (
            <div className="space-y-4">
              <div className="w-16 h-16 mx-auto bg-green-500/20 rounded-full flex items-center justify-center">
                <svg className="w-8 h-8 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-white">Onboarding Complete!</h2>
              <p className="text-white/70">
                Welcome to MindStream Glass. You're all set up and ready to go.
              </p>
              <EnhancedButton
                variant="glass-primary"
                onClick={restartOnboarding}
              >
                Try Onboarding Again
              </EnhancedButton>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="w-16 h-16 mx-auto glass-bg-strong rounded-full flex items-center justify-center">
                <svg className="w-8 h-8 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-white">Ready to Get Started?</h2>
              <p className="text-white/70">
                Let's set up your MindStream Glass experience with a guided onboarding flow
              </p>
              <EnhancedButton
                variant="glass-primary"
                size="lg"
                onClick={() => setShowOnboarding(true)}
                animation="shimmer"
              >
                Start Onboarding
              </EnhancedButton>
            </div>
          )}
        </EnhancedCard>

        {/* Onboarding Data Preview */}
        {isComplete && onboardingData && (
          <EnhancedCard variant="glass-subtle">
            <h3 className="text-xl font-bold text-white mb-4">Onboarding Results</h3>
            <div className="space-y-4 text-sm">
              {onboardingData.welcome && (
                <div className="glass-bg-subtle p-3 rounded-lg">
                  <h4 className="font-semibold text-white mb-2">Welcome Preferences</h4>
                  <ul className="text-white/70 space-y-1">
                    <li>User Type: {onboardingData.welcome.userType}</li>
                    <li>Primary Use Case: {onboardingData.welcome.primaryUseCase}</li>
                    <li>Goals: {onboardingData.welcome.goals?.join(', ') || 'None selected'}</li>
                  </ul>
                </div>
              )}

              {onboardingData.permissions && (
                <div className="glass-bg-subtle p-3 rounded-lg">
                  <h4 className="font-semibold text-white mb-2">Permissions</h4>
                  <ul className="text-white/70 space-y-1">
                    {Object.entries(onboardingData.permissions).map(([key, value]) => (
                      <li key={key}>
                        {key}: {value ? '✅ Granted' : '❌ Denied'}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {onboardingData.apiKeys && (
                <div className="glass-bg-subtle p-3 rounded-lg">
                  <h4 className="font-semibold text-white mb-2">AI Provider</h4>
                  <ul className="text-white/70 space-y-1">
                    <li>Provider: {onboardingData.apiKeys.provider}</li>
                    <li>API Key: {onboardingData.apiKeys.apiKey ? '✅ Configured' : '❌ Not set'}</li>
                    <li>Test Connection: {onboardingData.apiKeys.testConnection ? '✅ Successful' : '❌ Failed'}</li>
                  </ul>
                </div>
              )}

              {onboardingData.preferences && (
                <div className="glass-bg-subtle p-3 rounded-lg">
                  <h4 className="font-semibold text-white mb-2">Preferences</h4>
                  <ul className="text-white/70 space-y-1">
                    <li>Theme: {onboardingData.preferences.theme}</li>
                    <li>Language: {onboardingData.preferences.language}</li>
                    <li>Auto Start: {onboardingData.preferences.autoStart ? 'Yes' : 'No'}</li>
                    <li>Shortcuts: {Object.keys(onboardingData.preferences.shortcuts || {}).length} configured</li>
                  </ul>
                </div>
              )}

              {onboardingData.team && (
                <div className="glass-bg-subtle p-3 rounded-lg">
                  <h4 className="font-semibold text-white mb-2">Team Setup</h4>
                  <ul className="text-white/70 space-y-1">
                    <li>Join Team: {onboardingData.team.joinTeam ? 'Yes' : 'No'}</li>
                    {onboardingData.team.inviteCode && (
                      <li>Invite Code: {onboardingData.team.inviteCode}</li>
                    )}
                    {onboardingData.team.createTeam && (
                      <>
                        <li>Team Name: {onboardingData.team.createTeam.name}</li>
                        <li>Members Invited: {onboardingData.team.createTeam.inviteMembers?.length || 0}</li>
                      </>
                    )}
                  </ul>
                </div>
              )}

              {onboardingData.sampleSession && (
                <div className="glass-bg-subtle p-3 rounded-lg">
                  <h4 className="font-semibold text-white mb-2">Sample Session</h4>
                  <ul className="text-white/70 space-y-1">
                    <li>Completed Demo: {onboardingData.sampleSession.completedDemo ? 'Yes' : 'No'}</li>
                    <li>Recorded Sample: {onboardingData.sampleSession.recordedSample ? 'Yes' : 'No'}</li>
                    <li>Features Explored: {onboardingData.sampleSession.exploredFeatures?.length || 0}</li>
                  </ul>
                </div>
              )}
            </div>
          </EnhancedCard>
        )}

        {/* Integration Guide */}
        <EnhancedCard variant="glass-subtle">
          <h3 className="text-xl font-bold text-white mb-4">Integration Guide</h3>
          <div className="space-y-4 text-white/80">
            <div>
              <h4 className="font-semibold text-white mb-2">Basic Usage</h4>
              <pre className="glass-bg-subtle p-3 rounded text-sm text-white/70 overflow-x-auto">
{`import { OnboardingFlow } from '@/ui/components/onboarding';

function App() {
  const handleOnboardingComplete = (data) => {
    // Process onboarding data
    // Apply user preferences
    // Configure API keys
    // Set up team collaboration
  };

  return (
    <OnboardingFlow
      onComplete={handleOnboardingComplete}
      showProgress={true}
      allowKeyboardNavigation={true}
    />
  );
}`}
              </pre>
            </div>

            <div>
              <h4 className="font-semibold text-white mb-2">Features</h4>
              <ul className="space-y-1 text-sm">
                <li>• Beautiful glassmorphism design system</li>
                <li>• Fully accessible with keyboard navigation</li>
                <li>• Progressive disclosure of features</li>
                <li>• Interactive demos and tutorials</li>
                <li>• Flexible step configuration</li>
                <li>• TypeScript support with full type safety</li>
                <li>• Responsive design for all screen sizes</li>
                <li>• Smooth animations and transitions</li>
              </ul>
            </div>
          </div>
        </EnhancedCard>
      </div>
    </div>
  );
};