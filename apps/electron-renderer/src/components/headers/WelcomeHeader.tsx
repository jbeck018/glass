import React from 'react';
import { Button } from '../ui/Button';
import { cn } from '../../lib/utils';
import { LogIn, Key } from 'lucide-react';

interface WelcomeHeaderProps {
  onLoginOption: () => void;
  onApiKeyOption: () => void;
  isLoading?: boolean;
  errorMessage?: string | null;
  className?: string;
}

export function WelcomeHeader({
  onLoginOption,
  onApiKeyOption,
  isLoading = false,
  errorMessage,
  className,
}: WelcomeHeaderProps) {
  return (
    <div className={cn("welcome-header w-full h-full glass-bg glass-border rounded-lg animate-fade-in", className)}>
      <div className="flex flex-col h-full p-6">
        {/* Header */}
        <div className="text-center mb-6">
          <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-white/20 flex items-center justify-center">
            <span className="text-xl glass-text font-bold">M</span>
          </div>
          <h1 className="text-xl font-semibold glass-text mb-2">Welcome to MindStream</h1>
          <p className="text-sm glass-text-muted">
            Choose how you'd like to get started
          </p>
        </div>

        {/* Error message */}
        {errorMessage && (
          <div className="mb-4 p-3 rounded-lg bg-red-500/20 border border-red-500/30">
            <p className="text-sm text-red-200">{errorMessage}</p>
          </div>
        )}

        {/* Options */}
        <div className="flex-1 flex flex-col gap-3">
          <Button
            variant="glass-solid"
            size="lg"
            onClick={onLoginOption}
            disabled={isLoading}
            loading={isLoading}
            leftIcon={<LogIn className="h-4 w-4" />}
            className="w-full justify-start"
          >
            <div className="text-left">
              <div className="font-medium">Sign in with Firebase</div>
              <div className="text-xs glass-text-muted">
                Sync across devices and collaborate
              </div>
            </div>
          </Button>

          <Button
            variant="glass-outline"
            size="lg"
            onClick={onApiKeyOption}
            disabled={isLoading}
            leftIcon={<Key className="h-4 w-4" />}
            className="w-full justify-start"
          >
            <div className="text-left">
              <div className="font-medium">Use API Keys</div>
              <div className="text-xs glass-text-muted">
                Local setup with your own keys
              </div>
            </div>
          </Button>
        </div>

        {/* Footer */}
        <div className="text-center pt-4 border-t border-white/10">
          <p className="text-xs glass-text-muted">
            Both options provide full access to MindStream features
          </p>
        </div>
      </div>
    </div>
  );
}

export default WelcomeHeader;