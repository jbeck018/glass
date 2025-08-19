import React, { useState, useEffect } from 'react';
import { Button } from '../ui/Button';
import { cn } from '../../lib/utils';
import { Mic, Monitor, CheckCircle, AlertCircle } from 'lucide-react';

interface PermissionHeaderProps {
  onContinue: () => void;
  onRequestResize: (height: number) => void;
  className?: string;
}

export function PermissionHeader({
  onContinue,
  _onRequestResize,
  className,
}: PermissionHeaderProps) {
  const [permissions, setPermissions] = useState({
    microphone: false,
    screen: false,
    needsSetup: true,
  });
  const [isChecking, setIsChecking] = useState(true);

  // Check permissions on mount
  useEffect(() => {
    checkPermissions();
  }, []);

  const checkPermissions = async () => {
    setIsChecking(true);
    
    try {
      if (typeof window !== 'undefined' && window.electronAPI?.headerController) {
        const permissionStatus = await window.electronAPI.headerController.checkSystemPermissions();
        setPermissions(permissionStatus);
      }
    } catch (error) {
      console.error('Failed to check permissions:', error);
    } finally {
      setIsChecking(false);
    }
  };

  const requestPermissions = async () => {
    try {
      if (typeof window !== 'undefined' && window.electronAPI?.headerController) {
        await window.electronAPI.headerController.requestSystemPermissions();
        await checkPermissions();
      }
    } catch (error) {
      console.error('Failed to request permissions:', error);
    }
  };

  const canContinue = !permissions.needsSetup || (permissions.microphone && permissions.screen);

  return (
    <div className={cn("permission-header w-full h-full glass-bg glass-border rounded-lg animate-fade-in", className)}>
      <div className="flex flex-col h-full p-6">
        {/* Header */}
        <div className="text-center mb-6">
          <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-white/20 flex items-center justify-center">
            <Mic className="h-6 w-6 glass-text" />
          </div>
          <h2 className="text-lg font-semibold glass-text mb-2">System Permissions</h2>
          <p className="text-sm glass-text-muted">
            MindStream needs access to provide its features
          </p>
        </div>

        {/* Permission status */}
        <div className="flex-1 space-y-4">
          {isChecking ? (
            <div className="text-center py-8">
              <div className="animate-spin w-6 h-6 border-2 border-white/20 border-t-white/60 rounded-full mx-auto mb-2"></div>
              <p className="text-sm glass-text-muted">Checking permissions...</p>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                <PermissionItem
                  icon={Mic}
                  title="Microphone Access"
                  description="Required for voice recording and transcription"
                  granted={permissions.microphone}
                />
                
                <PermissionItem
                  icon={Monitor}
                  title="Screen Recording"
                  description="Required for capturing screen content"
                  granted={permissions.screen}
                />
              </div>

              {permissions.needsSetup && (
                <div className="mt-6 p-4 rounded-lg bg-orange-500/20 border border-orange-500/30">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="h-5 w-5 text-orange-200 mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-sm text-orange-200 font-medium mb-1">
                        Permissions Required
                      </p>
                      <p className="text-xs text-orange-200/80">
                        Click "Grant Permissions" to allow MindStream to access your microphone and screen.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-3 pt-4 border-t border-white/10">
          {permissions.needsSetup ? (
            <>
              <Button
                variant="glass-outline"
                onClick={checkPermissions}
                disabled={isChecking}
                className="flex-1"
              >
                Refresh
              </Button>
              <Button
                variant="glass-solid"
                onClick={requestPermissions}
                disabled={isChecking}
                className="flex-1"
              >
                Grant Permissions
              </Button>
            </>
          ) : (
            <Button
              variant="glass-solid"
              onClick={onContinue}
              disabled={!canContinue}
              className="w-full"
            >
              Continue
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

// Permission item component
function PermissionItem({ 
  icon: Icon, 
  title, 
  description, 
  granted 
}: {
  icon: React.ComponentType<{ className?: string }>; 
  title: string;
  description: string;
  granted: boolean;
}) {
  return (
    <div className="flex items-start gap-3 p-3 rounded-lg glass-bg glass-border">
      <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center flex-shrink-0">
        <Icon className="h-4 w-4 glass-text" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-medium glass-text">{title}</h3>
          {granted ? (
            <CheckCircle className="h-4 w-4 text-green-400" />
          ) : (
            <AlertCircle className="h-4 w-4 text-orange-400" />
          )}
        </div>
        <p className="text-xs glass-text-muted mt-1">{description}</p>
      </div>
    </div>
  );
}

export default PermissionHeader;