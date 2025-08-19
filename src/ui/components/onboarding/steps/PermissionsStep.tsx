import React, { useState, useEffect } from 'react';
import { OnboardingStepProps, PermissionData } from '../types';
import { EnhancedButton } from '../../EnhancedButton';
import { EnhancedCard } from '../../EnhancedCard';
import { cn } from '../../../lib/utils';

interface Permission {
  id: keyof PermissionData;
  title: string;
  description: string;
  reason: string;
  icon: React.ReactNode;
  required: boolean;
  riskLevel: 'low' | 'medium' | 'high';
  examples: string[];
}

const PERMISSIONS: Permission[] = [
  {
    id: 'microphone',
    title: 'Microphone Access',
    description: 'Required for voice recording and real-time transcription',
    reason: 'MindStream Glass needs microphone access to capture your voice for transcription, AI conversations, and meeting recordings.',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
      </svg>
    ),
    required: true,
    riskLevel: 'medium',
    examples: [
      'Voice-to-text transcription',
      'AI conversations',
      'Meeting recordings',
      'Voice commands'
    ],
  },
  {
    id: 'screenRecording',
    title: 'Screen Recording',
    description: 'Enables screen capture for comprehensive session recording',
    reason: 'Screen recording allows MindStream to capture visual context alongside audio, creating rich, searchable meeting records.',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
      </svg>
    ),
    required: false,
    riskLevel: 'high',
    examples: [
      'Screen sharing recordings',
      'Presentation capture',
      'Visual meeting notes',
      'Demo recordings'
    ],
  },
  {
    id: 'notifications',
    title: 'Notifications',
    description: 'Show alerts for recordings, summaries, and important events',
    reason: 'Notifications keep you informed about recording status, AI processing completion, and team collaboration updates.',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-5 5v-5zM11 19H4a2 2 0 01-2-2V7a2 2 0 012-2h9a2 2 0 012 2v4" />
      </svg>
    ),
    required: false,
    riskLevel: 'low',
    examples: [
      'Recording started/stopped',
      'Transcription completed',
      'Team updates',
      'System alerts'
    ],
  },
  {
    id: 'accessibility',
    title: 'Accessibility Features',
    description: 'Enable enhanced accessibility and system integration',
    reason: 'Accessibility permissions allow MindStream to provide better keyboard navigation, screen reader support, and system-wide shortcuts.',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zM12 4c4.41 0 8 3.59 8 8s-3.59 8-8 8-8-3.59-8-8 3.59-8 8-8zM12 8c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM7 18v-1.5c0-1.38 2.24-2.5 5-2.5s5 1.12 5 2.5V18H7z" />
      </svg>
    ),
    required: false,
    riskLevel: 'low',
    examples: [
      'Global keyboard shortcuts',
      'Screen reader support',
      'System integration',
      'Focus management'
    ],
  },
  {
    id: 'fileSystem',
    title: 'File System Access',
    description: 'Save recordings, exports, and backups to your chosen locations',
    reason: 'File system access allows you to save recordings, export transcripts, and backup your data to custom locations.',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
      </svg>
    ),
    required: false,
    riskLevel: 'medium',
    examples: [
      'Save recordings locally',
      'Export transcripts',
      'Backup data',
      'Import files'
    ],
  },
];

const RISK_COLORS = {
  low: 'text-green-400 bg-green-400/10',
  medium: 'text-yellow-400 bg-yellow-400/10',
  high: 'text-red-400 bg-red-400/10',
};

export const PermissionsStep: React.FC<OnboardingStepProps> = ({
  onNext,
  stepData,
}) => {
  const [permissions, setPermissions] = useState<PermissionData>(
    stepData || {
      microphone: false,
      screenRecording: false,
      notifications: false,
      accessibility: false,
      fileSystem: false,
    }
  );
  const [requesting, setRequesting] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Check if all required permissions are granted
  const requiredPermissionsGranted = PERMISSIONS
    .filter(p => p.required)
    .every(p => permissions[p.id]);

  const requestPermission = async (permissionId: keyof PermissionData) => {
    setRequesting(permissionId);
    setErrors(prev => ({ ...prev, [permissionId]: '' }));

    try {
      // Simulate permission request based on type
      let granted = false;

      switch (permissionId) {
        case 'microphone':
          if ('mediaDevices' in navigator && 'getUserMedia' in navigator.mediaDevices) {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            stream.getTracks().forEach(track => track.stop());
            granted = true;
          }
          break;

        case 'screenRecording':
          if ('mediaDevices' in navigator && 'getDisplayMedia' in navigator.mediaDevices) {
            // Note: This is just for demonstration. Real implementation would need proper Electron APIs
            granted = confirm('Grant screen recording permission? (This is a demo)');
          }
          break;

        case 'notifications':
          if ('Notification' in window) {
            const permission = await Notification.requestPermission();
            granted = permission === 'granted';
          }
          break;

        case 'accessibility':
        case 'fileSystem':
          // These would be handled by Electron main process
          granted = confirm(`Grant ${permissionId} permission? (This is a demo)`);
          break;
      }

      setPermissions(prev => ({
        ...prev,
        [permissionId]: granted,
      }));

      if (!granted) {
        setErrors(prev => ({
          ...prev,
          [permissionId]: 'Permission denied. You can change this later in system settings.',
        }));
      }
    } catch (error) {
      console.error(`Error requesting ${permissionId} permission:`, error);
      setErrors(prev => ({
        ...prev,
        [permissionId]: 'Failed to request permission. Please try again.',
      }));
    } finally {
      setRequesting(null);
    }
  };

  const handleContinue = () => {
    onNext(permissions);
  };

  const togglePermission = (permissionId: keyof PermissionData) => {
    if (permissions[permissionId]) {
      // If already granted, just toggle off (would need to inform user to change in system settings)
      setPermissions(prev => ({
        ...prev,
        [permissionId]: false,
      }));
    } else {
      // Request permission
      requestPermission(permissionId);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center space-y-2">
        <h2 className="text-2xl font-bold text-white">
          System Permissions
        </h2>
        <p className="text-white/70">
          MindStream Glass needs certain permissions to provide the best experience. 
          You can always change these later in system settings.
        </p>
      </div>

      {/* Privacy Notice */}
      <div className="glass-bg-subtle glass-border rounded-xl p-4">
        <div className="flex items-start space-x-3">
          <div className="flex-shrink-0 w-8 h-8 bg-blue-500/20 rounded-lg flex items-center justify-center">
            <svg className="w-4 h-4 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <div>
            <h3 className="font-semibold text-white text-sm mb-1">Privacy First</h3>
            <p className="text-white/70 text-sm">
              All data processing happens locally on your device by default. 
              Your recordings and conversations never leave your computer unless you explicitly choose cloud sync.
            </p>
          </div>
        </div>
      </div>

      {/* Permissions List */}
      <div className="space-y-4">
        {PERMISSIONS.map((permission) => (
          <EnhancedCard
            key={permission.id}
            variant="glass-subtle"
            className="transition-all duration-300 hover:glass-bg-strong"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-start space-x-4 flex-1">
                <div className={cn(
                  'flex-shrink-0 w-12 h-12 rounded-lg flex items-center justify-center',
                  permissions[permission.id] 
                    ? 'bg-green-500/20 text-green-400' 
                    : 'glass-bg text-white/70'
                )}>
                  {permission.icon}
                </div>

                <div className="flex-1 space-y-2">
                  <div className="flex items-center space-x-3">
                    <h3 className="font-semibold text-white text-lg">
                      {permission.title}
                    </h3>
                    
                    {permission.required && (
                      <span className="px-2 py-1 bg-red-500/20 text-red-400 text-xs rounded-md">
                        Required
                      </span>
                    )}
                    
                    <span className={cn(
                      'px-2 py-1 text-xs rounded-md',
                      RISK_COLORS[permission.riskLevel]
                    )}>
                      {permission.riskLevel} risk
                    </span>
                  </div>
                  
                  <p className="text-white/70">
                    {permission.description}
                  </p>
                  
                  <p className="text-white/50 text-sm">
                    {permission.reason}
                  </p>

                  {/* Examples */}
                  <div className="flex flex-wrap gap-1 mt-2">
                    {permission.examples.map((example) => (
                      <span
                        key={example}
                        className="px-2 py-1 glass-bg-subtle rounded text-xs text-white/60"
                      >
                        {example}
                      </span>
                    ))}
                  </div>

                  {/* Error message */}
                  {errors[permission.id] && (
                    <div className="text-red-400 text-sm">
                      {errors[permission.id]}
                    </div>
                  )}
                </div>
              </div>

              {/* Permission toggle */}
              <div className="flex-shrink-0 ml-4">
                <EnhancedButton
                  variant={permissions[permission.id] ? 'glass-success' : 'glass-primary'}
                  size="sm"
                  loading={requesting === permission.id}
                  onClick={() => togglePermission(permission.id)}
                  leftIcon={
                    permissions[permission.id] ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                    )
                  }
                >
                  {permissions[permission.id] ? 'Granted' : 'Grant'}
                </EnhancedButton>
              </div>
            </div>
          </EnhancedCard>
        ))}
      </div>

      {/* System Integration Note */}
      <div className="glass-bg-subtle glass-border rounded-xl p-4">
        <h3 className="font-semibold text-white text-sm mb-2">
          System Integration
        </h3>
        <p className="text-white/70 text-sm mb-3">
          Some permissions may require additional system configuration:
        </p>
        <ul className="space-y-1 text-white/60 text-sm">
          <li>• Microphone: Check System Preferences → Security & Privacy → Microphone</li>
          <li>• Screen Recording: Check System Preferences → Security & Privacy → Screen Recording</li>
          <li>• Accessibility: Check System Preferences → Security & Privacy → Accessibility</li>
        </ul>
      </div>

      {/* Continue button */}
      <div className="flex items-center justify-between pt-4 border-t glass-border">
        {!requiredPermissionsGranted && (
          <div className="text-yellow-400 text-sm">
            ⚠️ Some required permissions are missing. You can continue but some features won't work.
          </div>
        )}
        
        <div className="ml-auto">
          <EnhancedButton
            variant="glass-primary"
            size="lg"
            onClick={handleContinue}
            rightIcon={
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            }
          >
            {requiredPermissionsGranted ? 'Continue Setup' : 'Continue Anyway'}
          </EnhancedButton>
        </div>
      </div>
    </div>
  );
};