import React, { useState, useEffect } from 'react';
import { OnboardingStepProps, WelcomeData } from '../types';
import { EnhancedButton } from '../../EnhancedButton';
import { EnhancedCard } from '../../EnhancedCard';
import { cn, animations } from '../../../lib/utils';

const USER_TYPES = [
  {
    id: 'individual' as const,
    title: 'Individual Creator',
    description: 'Perfect for personal productivity, research, and content creation',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
      </svg>
    ),
    features: ['Personal AI Assistant', 'Voice-to-Text', 'Smart Summaries', 'Custom Shortcuts'],
  },
  {
    id: 'team' as const,
    title: 'Team Collaboration',
    description: 'Built for teams that need shared knowledge and seamless collaboration',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
      </svg>
    ),
    features: ['Shared Sessions', 'Real-time Collaboration', 'Team Analytics', 'Access Controls'],
  },
  {
    id: 'enterprise' as const,
    title: 'Enterprise Solution',
    description: 'Advanced features for large organizations with enterprise needs',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
      </svg>
    ),
    features: ['SSO Integration', 'Advanced Security', 'Custom Deployment', 'Priority Support'],
  },
];

const USE_CASES = [
  {
    id: 'productivity' as const,
    title: 'Personal Productivity',
    description: 'Streamline daily tasks and capture ideas effortlessly',
    icon: '⚡',
  },
  {
    id: 'research' as const,
    title: 'Research & Analysis',
    description: 'Collect, organize, and analyze information efficiently',
    icon: '🔍',
  },
  {
    id: 'meetings' as const,
    title: 'Meetings & Interviews',
    description: 'Record, transcribe, and summarize conversations',
    icon: '🎙️',
  },
  {
    id: 'content-creation' as const,
    title: 'Content Creation',
    description: 'Generate ideas, scripts, and written content',
    icon: '✍️',
  },
  {
    id: 'other' as const,
    title: 'Other',
    description: 'Custom workflows and specialized use cases',
    icon: '🎯',
  },
];

const FEATURE_HIGHLIGHTS = [
  {
    title: 'AI-Powered Intelligence',
    description: 'Advanced AI models for transcription, summarization, and insights',
    icon: '🧠',
  },
  {
    title: 'Glass-Morphic Design',
    description: 'Beautiful, translucent interface that stays out of your way',
    icon: '✨',
  },
  {
    title: 'Privacy-First',
    description: 'Your data stays yours. Local processing with optional cloud sync',
    icon: '🔒',
  },
  {
    title: 'Cross-Platform',
    description: 'Seamless experience across desktop, web, and mobile devices',
    icon: '🌐',
  },
];

export const WelcomeStep: React.FC<OnboardingStepProps> = ({
  onNext,
  stepData,
}) => {
  const [selectedUserType, setSelectedUserType] = useState<WelcomeData['userType']>(
    stepData?.userType || 'individual'
  );
  const [selectedUseCase, setSelectedUseCase] = useState<WelcomeData['primaryUseCase']>(
    stepData?.primaryUseCase || 'productivity'
  );
  const [selectedGoals, setSelectedGoals] = useState<string[]>(
    stepData?.goals || []
  );
  const [animationStep, setAnimationStep] = useState(0);

  // Staggered animation for feature cards
  useEffect(() => {
    const timer = setInterval(() => {
      setAnimationStep(prev => (prev + 1) % FEATURE_HIGHLIGHTS.length);
    }, 3000);

    return () => clearInterval(timer);
  }, []);

  const handleContinue = () => {
    const data: WelcomeData = {
      userType: selectedUserType,
      primaryUseCase: selectedUseCase,
      goals: selectedGoals,
    };
    onNext(data);
  };

  const toggleGoal = (goal: string) => {
    setSelectedGoals(prev =>
      prev.includes(goal)
        ? prev.filter(g => g !== goal)
        : [...prev, goal]
    );
  };

  return (
    <div className="space-y-8">
      {/* Hero Section */}
      <div className="text-center space-y-4">
        <div className="relative">
          <div className="w-24 h-24 mx-auto mb-6 glass-bg-strong rounded-3xl flex items-center justify-center relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-blue-400/20 to-purple-400/20 animate-pulse-soft" />
            <div className="relative text-blue-400 text-4xl font-bold">M</div>
            <div className="absolute inset-0 border-2 border-blue-400/30 rounded-3xl" />
          </div>
        </div>
        
        <h2 className="text-4xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
          Welcome to MindStream Glass
        </h2>
        
        <p className="text-xl text-white/80 max-w-2xl mx-auto leading-relaxed">
          The most advanced AI-powered voice and productivity assistant. 
          Let's set up your perfect workflow in just a few steps.
        </p>
      </div>

      {/* Feature Highlights */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {FEATURE_HIGHLIGHTS.map((feature, index) => (
          <div
            key={feature.title}
            className={cn(
              'glass-bg-subtle glass-border rounded-xl p-4 text-center transition-all duration-500',
              'hover:glass-bg-strong hover:scale-105',
              index === animationStep && 'ring-2 ring-blue-400/50 glass-bg-strong'
            )}
          >
            <div className="text-2xl mb-2">{feature.icon}</div>
            <h3 className="font-semibold text-white text-sm mb-1">{feature.title}</h3>
            <p className="text-xs text-white/60">{feature.description}</p>
          </div>
        ))}
      </div>

      {/* User Type Selection */}
      <div className="space-y-4">
        <h3 className="text-xl font-semibold text-white">
          Which best describes you?
        </h3>
        
        <div className="grid gap-4">
          {USER_TYPES.map((type) => (
            <EnhancedCard
              key={type.id}
              variant={selectedUserType === type.id ? 'glass-strong' : 'glass-subtle'}
              className={cn(
                'cursor-pointer transition-all duration-300 group',
                'hover:scale-[1.02] hover:glass-bg-strong',
                selectedUserType === type.id && 'ring-2 ring-blue-400/50'
              )}
              onClick={() => setSelectedUserType(type.id)}
            >
              <div className="flex items-start space-x-4">
                <div className="flex-shrink-0 w-12 h-12 glass-bg rounded-lg flex items-center justify-center text-blue-400 group-hover:text-blue-300 transition-colors">
                  {type.icon}
                </div>
                
                <div className="flex-1">
                  <h4 className="font-semibold text-white text-lg mb-2">
                    {type.title}
                  </h4>
                  <p className="text-white/70 mb-3">
                    {type.description}
                  </p>
                  
                  <div className="flex flex-wrap gap-2">
                    {type.features.map((feature) => (
                      <span
                        key={feature}
                        className="px-2 py-1 glass-bg-subtle rounded-md text-xs text-white/80"
                      >
                        {feature}
                      </span>
                    ))}
                  </div>
                </div>
                
                <div className={cn(
                  'w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all',
                  selectedUserType === type.id
                    ? 'border-blue-400 bg-blue-400'
                    : 'border-white/30'
                )}>
                  {selectedUserType === type.id && (
                    <div className="w-2 h-2 bg-white rounded-full" />
                  )}
                </div>
              </div>
            </EnhancedCard>
          ))}
        </div>
      </div>

      {/* Primary Use Case */}
      <div className="space-y-4">
        <h3 className="text-xl font-semibold text-white">
          What's your primary use case?
        </h3>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {USE_CASES.map((useCase) => (
            <EnhancedCard
              key={useCase.id}
              variant={selectedUseCase === useCase.id ? 'glass-strong' : 'glass-subtle'}
              className={cn(
                'cursor-pointer transition-all duration-300 text-center group',
                'hover:scale-105 hover:glass-bg-strong',
                selectedUseCase === useCase.id && 'ring-2 ring-blue-400/50'
              )}
              onClick={() => setSelectedUseCase(useCase.id)}
            >
              <div className="text-3xl mb-3">{useCase.icon}</div>
              <h4 className="font-semibold text-white mb-2">{useCase.title}</h4>
              <p className="text-sm text-white/70">{useCase.description}</p>
              
              <div className={cn(
                'w-4 h-4 rounded-full border-2 mx-auto mt-3 transition-all',
                selectedUseCase === useCase.id
                  ? 'border-blue-400 bg-blue-400'
                  : 'border-white/30'
              )}>
                {selectedUseCase === useCase.id && (
                  <div className="w-2 h-2 bg-white rounded-full m-0.5" />
                )}
              </div>
            </EnhancedCard>
          ))}
        </div>
      </div>

      {/* Call to Action */}
      <div className="text-center pt-6 border-t glass-border">
        <p className="text-white/70 mb-4">
          Ready to transform how you work with AI? Let's get you set up!
        </p>
        
        <EnhancedButton
          variant="glass-primary"
          size="xl"
          animation="shimmer"
          onClick={handleContinue}
          rightIcon={
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
          }
        >
          Let's Get Started
        </EnhancedButton>
      </div>
    </div>
  );
};