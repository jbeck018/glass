import React, { useState } from 'react';
import { Button } from '../ui/Button';
import { cn } from '../../lib/utils';
import { ArrowLeft, Eye, EyeOff, Save } from 'lucide-react';

interface ApiKeyHeaderProps {
  onBack: () => void;
  onStateUpdate: (userState: { configured: boolean }) => void;
  isLoading?: boolean;
  errorMessage?: string | null;
  onErrorChange: (error: string | null) => void;
  onLoadingChange: (loading: boolean) => void;
  onRequestResize: (height: number) => void;
  className?: string;
}

export function ApiKeyHeader({
  onBack,
  onStateUpdate,
  isLoading = false,
  errorMessage,
  onErrorChange,
  onLoadingChange,
  _onRequestResize,
  className,
}: ApiKeyHeaderProps) {
  const [showKeys, setShowKeys] = useState(false);
  const [apiKeys, setApiKeys] = useState({
    openai: '',
    anthropic: '',
    google: '',
  });

  const handleApiKeyChange = (provider: string, value: string) => {
    setApiKeys(prev => ({
      ...prev,
      [provider]: value,
    }));
  };

  const handleSave = async () => {
    onLoadingChange(true);
    onErrorChange(null);

    try {
      // Simulate API key validation and saving
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Simulate successful state update
      onStateUpdate({ configured: true });
    } catch (_error) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      onErrorChange('Failed to save API keys. Please try again.');
    } finally {
      onLoadingChange(false);
    }
  };

  return (
    <div className={cn("api-key-header w-full h-full glass-bg glass-border rounded-lg animate-fade-in", className)}>
      <div className="flex flex-col h-full p-6">
        {/* Header with back button */}
        <div className="flex items-center mb-6">
          <Button
            variant="glass-ghost"
            size="sm"
            onClick={onBack}
            className="mr-3"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h2 className="text-lg font-semibold glass-text">API Configuration</h2>
            <p className="text-sm glass-text-muted">Enter your AI provider API keys</p>
          </div>
        </div>

        {/* Error message */}
        {errorMessage && (
          <div className="mb-4 p-3 rounded-lg bg-red-500/20 border border-red-500/30">
            <p className="text-sm text-red-200">{errorMessage}</p>
          </div>
        )}

        {/* API Key inputs */}
        <div className="flex-1 space-y-4">
          {Object.entries(apiKeys).map(([provider, value]) => (
            <div key={provider} className="space-y-2">
              <label className="text-sm glass-text font-medium capitalize">
                {provider} API Key
              </label>
              <div className="relative">
                <input
                  type={showKeys ? 'text' : 'password'}
                  value={value}
                  onChange={(e) => handleApiKeyChange(provider, e.target.value)}
                  placeholder={`Enter your ${provider} API key`}
                  className="w-full glass-input pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowKeys(!showKeys)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 glass-text-muted hover:glass-text"
                >
                  {showKeys ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex gap-3 pt-4 border-t border-white/10">
          <Button
            variant="glass-outline"
            onClick={onBack}
            disabled={isLoading}
            className="flex-1"
          >
            Back
          </Button>
          <Button
            variant="glass-solid"
            onClick={handleSave}
            disabled={isLoading || !Object.values(apiKeys).some(key => key.trim())}
            loading={isLoading}
            leftIcon={<Save className="h-4 w-4" />}
            className="flex-1"
          >
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}

export default ApiKeyHeader;