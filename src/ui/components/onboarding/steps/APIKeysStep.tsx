import React, { useState, useEffect } from 'react';
import { OnboardingStepProps, APIKeyData } from '../types';
import { EnhancedButton } from '../../EnhancedButton';
import { EnhancedCard } from '../../EnhancedCard';
import { EnhancedInput } from '../../EnhancedInput';
import { cn } from '../../../lib/utils';

interface Provider {
  id: APIKeyData['provider'];
  name: string;
  description: string;
  icon: React.ReactNode;
  features: string[];
  pricing: string;
  setupComplexity: 'easy' | 'medium' | 'advanced';
  capabilities: {
    chat: boolean;
    transcription: boolean;
    summary: boolean;
    multimodal: boolean;
  };
  keyFormat?: string;
  helpUrl: string;
}

const PROVIDERS: Provider[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    description: 'Industry-leading AI with GPT models for chat, transcription, and analysis',
    icon: (
      <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
        <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944z"/>
      </svg>
    ),
    features: ['GPT-4 Turbo', 'Whisper', 'DALL-E 3', 'Function Calling'],
    pricing: 'Pay-per-use',
    setupComplexity: 'easy',
    capabilities: {
      chat: true,
      transcription: true,
      summary: true,
      multimodal: true,
    },
    keyFormat: 'sk-...',
    helpUrl: 'https://platform.openai.com/api-keys',
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    description: 'Claude AI models optimized for safety, reasoning, and long conversations',
    icon: (
      <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
        <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
      </svg>
    ),
    features: ['Claude 3 Opus', 'Claude 3 Sonnet', 'Long Context', 'Constitutional AI'],
    pricing: 'Pay-per-use',
    setupComplexity: 'easy',
    capabilities: {
      chat: true,
      transcription: false,
      summary: true,
      multimodal: true,
    },
    keyFormat: 'sk-ant-...',
    helpUrl: 'https://console.anthropic.com/',
  },
  {
    id: 'google',
    name: 'Google AI',
    description: 'Gemini models with strong multimodal capabilities and integration',
    icon: (
      <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
      </svg>
    ),
    features: ['Gemini Pro', 'Gemini Vision', 'PaLM 2', 'Vertex AI'],
    pricing: 'Freemium + Pay-per-use',
    setupComplexity: 'medium',
    capabilities: {
      chat: true,
      transcription: true,
      summary: true,
      multimodal: true,
    },
    keyFormat: 'AIza...',
    helpUrl: 'https://console.cloud.google.com/apis/credentials',
  },
  {
    id: 'custom',
    name: 'Custom Endpoint',
    description: 'Connect to your own AI models or local installations like Ollama',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
      </svg>
    ),
    features: ['Ollama', 'Local Models', 'OpenAI Compatible', 'Full Control'],
    pricing: 'Free (your hardware)',
    setupComplexity: 'advanced',
    capabilities: {
      chat: true,
      transcription: true,
      summary: true,
      multimodal: false,
    },
    helpUrl: 'https://docs.mindstream.glass/custom-providers',
  },
];

const COMPLEXITY_COLORS = {
  easy: 'text-green-400 bg-green-400/10',
  medium: 'text-yellow-400 bg-yellow-400/10',
  advanced: 'text-red-400 bg-red-400/10',
};

export const APIKeysStep: React.FC<OnboardingStepProps> = ({
  onNext,
  stepData,
  onSkip,
}) => {
  const [selectedProvider, setSelectedProvider] = useState<APIKeyData['provider']>(
    stepData?.provider || 'openai'
  );
  const [apiKey, setApiKey] = useState(stepData?.apiKey || '');
  const [customEndpoint, setCustomEndpoint] = useState('');
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [showKeyInput, setShowKeyInput] = useState(false);

  const selectedProviderInfo = PROVIDERS.find(p => p.id === selectedProvider);

  const testConnection = async () => {
    if (!apiKey && selectedProvider !== 'custom') {
      setErrorMessage('Please enter your API key first');
      return;
    }

    setIsTestingConnection(true);
    setConnectionStatus('idle');
    setErrorMessage('');

    try {
      // Simulate API connection test
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // For demo purposes, randomly succeed or fail
      if (Math.random() > 0.3) {
        setConnectionStatus('success');
      } else {
        setConnectionStatus('error');
        setErrorMessage('Invalid API key or network error. Please check your key and try again.');
      }
    } catch (error) {
      setConnectionStatus('error');
      setErrorMessage('Failed to connect. Please check your internet connection and try again.');
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleContinue = () => {
    const data: APIKeyData = {
      provider: selectedProvider,
      apiKey,
      testConnection: connectionStatus === 'success',
    };
    onNext(data);
  };

  const handleSkip = () => {
    if (onSkip) {
      onSkip();
    }
  };

  const maskApiKey = (key: string) => {
    if (!key) return '';
    if (key.length <= 8) return '•'.repeat(key.length);
    return key.slice(0, 4) + '•'.repeat(key.length - 8) + key.slice(-4);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center space-y-2">
        <h2 className="text-2xl font-bold text-white">
          AI Provider Setup
        </h2>
        <p className="text-white/70">
          Choose your AI provider to unlock intelligent transcription, chat, and analysis features.
        </p>
      </div>

      {/* Provider Selection */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-white">
          Select AI Provider
        </h3>
        
        <div className="grid gap-4">
          {PROVIDERS.map((provider) => (
            <EnhancedCard
              key={provider.id}
              variant={selectedProvider === provider.id ? 'glass-strong' : 'glass-subtle'}
              className={cn(
                'cursor-pointer transition-all duration-300 group',
                'hover:scale-[1.02] hover:glass-bg-strong',
                selectedProvider === provider.id && 'ring-2 ring-blue-400/50'
              )}
              onClick={() => {
                setSelectedProvider(provider.id);
                setConnectionStatus('idle');
                setErrorMessage('');
              }}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-start space-x-4 flex-1">
                  <div className="flex-shrink-0 w-12 h-12 glass-bg rounded-lg flex items-center justify-center text-blue-400 group-hover:text-blue-300 transition-colors">
                    {provider.icon}
                  </div>
                  
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center space-x-3">
                      <h4 className="font-semibold text-white text-lg">
                        {provider.name}
                      </h4>
                      
                      <span className={cn(
                        'px-2 py-1 text-xs rounded-md',
                        COMPLEXITY_COLORS[provider.setupComplexity]
                      )}>
                        {provider.setupComplexity}
                      </span>
                      
                      <span className="px-2 py-1 glass-bg-subtle text-white/70 text-xs rounded-md">
                        {provider.pricing}
                      </span>
                    </div>
                    
                    <p className="text-white/70">
                      {provider.description}
                    </p>
                    
                    {/* Capabilities */}
                    <div className="flex items-center space-x-4 text-sm">
                      {Object.entries(provider.capabilities).map(([capability, supported]) => (
                        <div
                          key={capability}
                          className={cn(
                            'flex items-center space-x-1',
                            supported ? 'text-green-400' : 'text-white/40'
                          )}
                        >
                          <div className={cn(
                            'w-2 h-2 rounded-full',
                            supported ? 'bg-green-400' : 'bg-white/20'
                          )} />
                          <span className="capitalize">{capability}</span>
                        </div>
                      ))}
                    </div>
                    
                    {/* Features */}
                    <div className="flex flex-wrap gap-1">
                      {provider.features.map((feature) => (
                        <span
                          key={feature}
                          className="px-2 py-1 glass-bg-subtle rounded text-xs text-white/60"
                        >
                          {feature}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                
                <div className={cn(
                  'w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all',
                  selectedProvider === provider.id
                    ? 'border-blue-400 bg-blue-400'
                    : 'border-white/30'
                )}>
                  {selectedProvider === provider.id && (
                    <div className="w-2 h-2 bg-white rounded-full" />
                  )}
                </div>
              </div>
            </EnhancedCard>
          ))}
        </div>
      </div>

      {/* API Key Configuration */}
      {selectedProviderInfo && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-white">
              API Configuration
            </h3>
            
            <EnhancedButton
              variant="glass-outline"
              size="sm"
              onClick={() => window.open(selectedProviderInfo.helpUrl, '_blank')}
              rightIcon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
              }
            >
              Get API Key
            </EnhancedButton>
          </div>

          <EnhancedCard variant="glass-subtle">
            {selectedProvider === 'custom' ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-white font-medium mb-2">
                    Endpoint URL
                  </label>
                  <EnhancedInput
                    placeholder="http://localhost:11434 (for Ollama)"
                    value={customEndpoint}
                    onChange={(e) => setCustomEndpoint(e.target.value)}
                    className="w-full"
                  />
                </div>
                
                <div>
                  <label className="block text-white font-medium mb-2">
                    API Key (optional)
                  </label>
                  <EnhancedInput
                    type="password"
                    placeholder="Leave empty for local Ollama"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className="w-full"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <label className="block text-white font-medium">
                    {selectedProviderInfo.name} API Key
                  </label>
                  
                  <EnhancedButton
                    variant="glass-ghost"
                    size="sm"
                    onClick={() => setShowKeyInput(!showKeyInput)}
                    leftIcon={
                      showKeyInput ? (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.878 9.878L6.758 6.758M9.878 9.878a3 3 0 00-4.243-4.243M15.121 14.121L18.242 17.242M15.121 14.121A3 3 0 0019.364 9.879" />
                        </svg>
                      ) : (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                      )
                    }
                  >
                    {showKeyInput ? 'Hide' : 'Show'}
                  </EnhancedButton>
                </div>
                
                <EnhancedInput
                  type={showKeyInput ? 'text' : 'password'}
                  placeholder={`Enter your ${selectedProviderInfo.name} API key${selectedProviderInfo.keyFormat ? ` (${selectedProviderInfo.keyFormat})` : ''}`}
                  value={showKeyInput ? apiKey : maskApiKey(apiKey)}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="w-full"
                />
                
                {selectedProviderInfo.keyFormat && (
                  <p className="text-white/50 text-sm">
                    Format: {selectedProviderInfo.keyFormat}
                  </p>
                )}
              </div>
            )}

            {/* Connection Test */}
            <div className="pt-4 border-t glass-border">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <EnhancedButton
                    variant="glass-outline"
                    size="sm"
                    loading={isTestingConnection}
                    onClick={testConnection}
                    disabled={!apiKey && selectedProvider !== 'custom'}
                    leftIcon={
                      connectionStatus === 'success' ? (
                        <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                      ) : connectionStatus === 'error' ? (
                        <svg className="w-4 h-4 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      ) : (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" />
                        </svg>
                      )
                    }
                  >
                    Test Connection
                  </EnhancedButton>
                  
                  {connectionStatus === 'success' && (
                    <span className="text-green-400 text-sm">
                      ✅ Connection successful!
                    </span>
                  )}
                </div>
              </div>

              {errorMessage && (
                <div className="mt-2 text-red-400 text-sm">
                  {errorMessage}
                </div>
              )}
            </div>
          </EnhancedCard>
        </div>
      )}

      {/* Info Box */}
      <div className="glass-bg-subtle glass-border rounded-xl p-4">
        <h3 className="font-semibold text-white text-sm mb-2">
          💡 Pro Tip
        </h3>
        <p className="text-white/70 text-sm">
          You can add multiple providers later in settings. Each provider excels in different areas - 
          OpenAI for transcription, Anthropic for reasoning, and local models for privacy.
        </p>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center justify-between pt-4 border-t glass-border">
        <EnhancedButton
          variant="glass-ghost"
          size="lg"
          onClick={handleSkip}
        >
          Skip for now
        </EnhancedButton>
        
        <EnhancedButton
          variant="glass-primary"
          size="lg"
          onClick={handleContinue}
          disabled={!apiKey && selectedProvider !== 'custom'}
          rightIcon={
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          }
        >
          Continue
        </EnhancedButton>
      </div>
    </div>
  );
};