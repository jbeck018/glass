import React, { useState, useEffect } from 'react';
import { OnboardingStepProps, TeamData } from '../types';
import { EnhancedButton } from '../../EnhancedButton';
import { EnhancedCard } from '../../EnhancedCard';
import { EnhancedInput } from '../../EnhancedInput';
import { cn } from '../../../lib/utils';

interface TeamOption {
  id: 'join' | 'create' | 'skip';
  title: string;
  description: string;
  icon: React.ReactNode;
  benefits: string[];
  action: string;
}

const TEAM_OPTIONS: TeamOption[] = [
  {
    id: 'join',
    title: 'Join Existing Team',
    description: 'Join a team that someone else has already set up',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
      </svg>
    ),
    benefits: [
      'Access shared sessions and knowledge',
      'Collaborate on recordings in real-time',
      'Centralized team insights and analytics',
      'Shared AI models and configurations'
    ],
    action: 'Enter invitation code',
  },
  {
    id: 'create',
    title: 'Create New Team',
    description: 'Set up a new team workspace for your organization',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
      </svg>
    ),
    benefits: [
      'Full control over team settings',
      'Invite team members via email',
      'Set up access controls and permissions',
      'Custom team workflows and templates'
    ],
    action: 'Set up team workspace',
  },
  {
    id: 'skip',
    title: 'Continue Solo',
    description: 'Use MindStream Glass individually for now',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
      </svg>
    ),
    benefits: [
      'Full personal productivity features',
      'Private recordings and sessions',
      'Can join or create teams later',
      'No setup required'
    ],
    action: 'Continue to app',
  },
];

const EXAMPLE_TEAMS = [
  {
    name: 'Acme Corp Marketing',
    members: 12,
    avatar: '🏢',
    description: 'Marketing team collaboration workspace',
  },
  {
    name: 'Research Lab Alpha',
    members: 8,
    avatar: '🔬',
    description: 'Scientific research and documentation',
  },
  {
    name: 'Startup Founders',
    members: 4,
    avatar: '🚀',
    description: 'Early-stage startup team coordination',
  },
];

export const TeamInviteStep: React.FC<OnboardingStepProps> = ({
  onNext,
  stepData,
  onSkip,
}) => {
  const [selectedOption, setSelectedOption] = useState<TeamData['joinTeam'] | 'create' | 'skip'>(
    stepData?.joinTeam ? 'join' : 'skip'
  );
  const [inviteCode, setInviteCode] = useState(stepData?.inviteCode || '');
  const [teamName, setTeamName] = useState(stepData?.createTeam?.name || '');
  const [teamDescription, setTeamDescription] = useState(stepData?.createTeam?.description || '');
  const [inviteEmails, setInviteEmails] = useState(stepData?.createTeam?.inviteMembers || ['']);
  const [validatingCode, setValidatingCode] = useState(false);
  const [codeStatus, setCodeStatus] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Auto-validate invite code
  useEffect(() => {
    if (inviteCode.length >= 6 && selectedOption === 'join') {
      validateInviteCode(inviteCode);
    } else {
      setCodeStatus('idle');
    }
  }, [inviteCode, selectedOption]);

  const validateInviteCode = async (code: string) => {
    setValidatingCode(true);
    setCodeStatus('idle');

    try {
      // Simulate API call to validate invite code
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // For demo purposes, validate specific codes
      const validCodes = ['TEAM123', 'ACME2024', 'STARTUP'];
      const isValid = validCodes.some(validCode => 
        code.toLowerCase().includes(validCode.toLowerCase())
      );
      
      setCodeStatus(isValid ? 'valid' : 'invalid');
    } catch (error) {
      setCodeStatus('invalid');
    } finally {
      setValidatingCode(false);
    }
  };

  const addEmailField = () => {
    setInviteEmails([...inviteEmails, '']);
  };

  const removeEmailField = (index: number) => {
    setInviteEmails(inviteEmails.filter((_, i) => i !== index));
  };

  const updateEmail = (index: number, email: string) => {
    const newEmails = [...inviteEmails];
    newEmails[index] = email;
    setInviteEmails(newEmails);
  };

  const handleContinue = () => {
    let data: TeamData;

    if (selectedOption === 'join') {
      data = {
        joinTeam: true,
        inviteCode,
      };
    } else if (selectedOption === 'create') {
      data = {
        joinTeam: false,
        createTeam: {
          name: teamName,
          description: teamDescription,
          inviteMembers: inviteEmails.filter(email => email.trim() !== ''),
        },
      };
    } else {
      data = {
        joinTeam: false,
      };
    }

    onNext(data);
  };

  const handleSkip = () => {
    if (onSkip) {
      onSkip();
    }
  };

  const canContinue = () => {
    if (selectedOption === 'join') {
      return codeStatus === 'valid';
    } else if (selectedOption === 'create') {
      return teamName.trim() !== '';
    }
    return true;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center space-y-2">
        <h2 className="text-2xl font-bold text-white">
          Team Collaboration
        </h2>
        <p className="text-white/70">
          MindStream Glass is more powerful when used with a team. 
          Choose how you'd like to get started.
        </p>
      </div>

      {/* Team Options */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-white">
          Choose Your Setup
        </h3>
        
        <div className="grid gap-4">
          {TEAM_OPTIONS.map((option) => (
            <EnhancedCard
              key={option.id}
              variant={selectedOption === option.id ? 'glass-strong' : 'glass-subtle'}
              className={cn(
                'cursor-pointer transition-all duration-300 group',
                'hover:scale-[1.02] hover:glass-bg-strong',
                selectedOption === option.id && 'ring-2 ring-blue-400/50'
              )}
              onClick={() => setSelectedOption(option.id)}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-start space-x-4 flex-1">
                  <div className="flex-shrink-0 w-12 h-12 glass-bg rounded-lg flex items-center justify-center text-blue-400 group-hover:text-blue-300 transition-colors">
                    {option.icon}
                  </div>
                  
                  <div className="flex-1 space-y-2">
                    <h4 className="font-semibold text-white text-lg">
                      {option.title}
                    </h4>
                    <p className="text-white/70">
                      {option.description}
                    </p>
                    
                    <div className="space-y-1">
                      {option.benefits.map((benefit, index) => (
                        <div key={index} className="flex items-center space-x-2">
                          <div className="w-1.5 h-1.5 bg-blue-400 rounded-full flex-shrink-0" />
                          <span className="text-white/60 text-sm">{benefit}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                
                <div className={cn(
                  'w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all',
                  selectedOption === option.id
                    ? 'border-blue-400 bg-blue-400'
                    : 'border-white/30'
                )}>
                  {selectedOption === option.id && (
                    <div className="w-2 h-2 bg-white rounded-full" />
                  )}
                </div>
              </div>
            </EnhancedCard>
          ))}
        </div>
      </div>

      {/* Join Team Form */}
      {selectedOption === 'join' && (
        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-white">
            Enter Invitation Code
          </h3>
          
          <div className="space-y-4">
            <div>
              <label className="block text-white font-medium mb-2">
                Team Invitation Code
              </label>
              <div className="relative">
                <EnhancedInput
                  placeholder="e.g., TEAM123-INVITE"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  className={cn(
                    "w-full pr-12",
                    codeStatus === 'valid' && 'border-green-400/50',
                    codeStatus === 'invalid' && 'border-red-400/50'
                  )}
                />
                <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                  {validatingCode ? (
                    <div className="w-5 h-5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                  ) : codeStatus === 'valid' ? (
                    <svg className="w-5 h-5 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  ) : codeStatus === 'invalid' ? (
                    <svg className="w-5 h-5 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  ) : null}
                </div>
              </div>
              
              {codeStatus === 'valid' && (
                <div className="mt-2 text-green-400 text-sm flex items-center space-x-2">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span>Valid invitation code! You'll join "Acme Corp Marketing" team.</span>
                </div>
              )}
              
              {codeStatus === 'invalid' && (
                <div className="mt-2 text-red-400 text-sm">
                  Invalid invitation code. Please check with your team admin.
                </div>
              )}
            </div>

            {/* Example Teams */}
            <div className="glass-bg-subtle glass-border rounded-xl p-4">
              <h4 className="font-semibold text-white text-sm mb-3">Example Teams</h4>
              <div className="space-y-2">
                {EXAMPLE_TEAMS.map((team, index) => (
                  <div key={index} className="flex items-center space-x-3 text-sm">
                    <span className="text-lg">{team.avatar}</span>
                    <div>
                      <span className="text-white font-medium">{team.name}</span>
                      <span className="text-white/60 ml-2">({team.members} members)</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Team Form */}
      {selectedOption === 'create' && (
        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-white">
            Create Your Team
          </h3>
          
          <div className="space-y-4">
            <div>
              <label className="block text-white font-medium mb-2">
                Team Name *
              </label>
              <EnhancedInput
                placeholder="e.g., Acme Marketing Team"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                className="w-full"
              />
            </div>
            
            <div>
              <label className="block text-white font-medium mb-2">
                Description (optional)
              </label>
              <textarea
                placeholder="Brief description of your team's purpose..."
                value={teamDescription}
                onChange={(e) => setTeamDescription(e.target.value)}
                className="w-full glass-bg glass-border rounded-lg p-3 text-white placeholder-white/50 outline-none focus:ring-2 focus:ring-blue-400/50 resize-none"
                rows={3}
              />
            </div>
            
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-white font-medium">
                  Invite Team Members (optional)
                </label>
                <EnhancedButton
                  variant="glass-outline"
                  size="sm"
                  onClick={() => setShowAdvanced(!showAdvanced)}
                >
                  {showAdvanced ? 'Hide' : 'Advanced'}
                </EnhancedButton>
              </div>
              
              <div className="space-y-2">
                {inviteEmails.map((email, index) => (
                  <div key={index} className="flex items-center space-x-2">
                    <EnhancedInput
                      type="email"
                      placeholder="colleague@company.com"
                      value={email}
                      onChange={(e) => updateEmail(index, e.target.value)}
                      className="flex-1"
                    />
                    {inviteEmails.length > 1 && (
                      <EnhancedButton
                        variant="glass-danger"
                        size="sm"
                        onClick={() => removeEmailField(index)}
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </EnhancedButton>
                    )}
                  </div>
                ))}
                
                <EnhancedButton
                  variant="glass-outline"
                  size="sm"
                  onClick={addEmailField}
                  leftIcon={
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                    </svg>
                  }
                >
                  Add Another Email
                </EnhancedButton>
              </div>
            </div>

            {showAdvanced && (
              <div className="glass-bg-subtle glass-border rounded-xl p-4 space-y-3">
                <h4 className="font-semibold text-white text-sm">Advanced Options</h4>
                
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-white/80">Default member role</span>
                    <select className="glass-bg glass-border rounded px-2 py-1 text-white text-sm outline-none">
                      <option>Member</option>
                      <option>Editor</option>
                      <option>Admin</option>
                    </select>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="text-white/80">Recording privacy</span>
                    <select className="glass-bg glass-border rounded px-2 py-1 text-white text-sm outline-none">
                      <option>Team shared</option>
                      <option>Private by default</option>
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Benefits Info */}
      {selectedOption !== 'skip' && (
        <div className="glass-bg-subtle glass-border rounded-xl p-4">
          <h3 className="font-semibold text-white text-sm mb-2">
            🎉 Team Features Include
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-white/70 text-sm">
            <div>• Real-time collaboration</div>
            <div>• Shared AI insights</div>
            <div>• Team analytics dashboard</div>
            <div>• Centralized knowledge base</div>
            <div>• Role-based permissions</div>
            <div>• Export to team tools</div>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex items-center justify-between pt-6 border-t glass-border">
        <EnhancedButton
          variant="glass-ghost"
          size="lg"
          onClick={handleSkip}
        >
          Maybe Later
        </EnhancedButton>
        
        <EnhancedButton
          variant="glass-primary"
          size="lg"
          onClick={handleContinue}
          disabled={!canContinue()}
          rightIcon={
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          }
        >
          {selectedOption === 'join' ? 'Join Team' : 
           selectedOption === 'create' ? 'Create Team' : 
           'Continue Solo'}
        </EnhancedButton>
      </div>
    </div>
  );
};