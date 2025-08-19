import React, { useEffect, useState, useCallback } from 'react';
import { useSnapshot } from 'valtio';
import { appState, appActions } from '../store/appState';
import { 
  useCurrentUser, 
  useProvidersConfigured, 
  useUserStateListener,
  useResizeHeaderWindow 
} from '../hooks/useIPC';
import { 
  useStartFirebaseAuth
  // Removed unused import: useValidateApiKey 
} from '../hooks/useIPCMutation';
import { MainHeader } from './headers/MainHeader';
import { ApiKeyHeader } from './headers/ApiKeyHeader';
import { WelcomeHeader } from './headers/WelcomeHeader';
import { PermissionHeader } from './headers/PermissionHeader';
import { cn } from '../lib/utils';

interface HeaderControllerProps {
  className?: string;
}

export function HeaderController({ className }: HeaderControllerProps) {
  const _appSnap = useSnapshot(appState);
  const [isInitialized, setIsInitialized] = useState(false);
  
  // IPC hooks
  const { data: currentUser } = useCurrentUser();
  const { data: providersConfigured, refetch: refetchProvidersConfigured } = useProvidersConfigured();
  const resizeHeaderWindow = useResizeHeaderWindow();
  const startFirebaseAuth = useStartFirebaseAuth();
  
  // State for header management
  const [currentHeaderType, setCurrentHeaderType] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Listen for user state changes
  useUserStateListener((userState) => {
    console.log('[HeaderController] Received user state change:', userState);
    handleStateUpdate(userState);
  });

  // Listen for auth failures from main process
  useEffect(() => {
    if (typeof window !== 'undefined' && window.electronAPI?.headerController) {
      const removeAuthFailedListener = window.electronAPI.headerController.onAuthFailed((_, { message }) => {
        console.error('[HeaderController] Received auth failure from main process:', message);
        setErrorMessage('Authentication failed. Please try again.');
        setIsLoading(false);
      });

      const removeForceShowApiKeyListener = window.electronAPI.headerController.onForceShowApiKeyHeader(async () => {
        console.log('[HeaderController] Received broadcast to show apikey header. Switching now.');
        const isConfigured = await refetchProvidersConfigured();
        if (!isConfigured) {
          await resizeForWelcome();
          ensureHeader('welcome');
        } else {
          await resizeForApiKey();
          ensureHeader('apikey');
        }
      });

      return () => {
        removeAuthFailedListener?.();
        removeForceShowApiKeyListener?.();
      };
    }
  }, []);

  // Bootstrap initial state
  useEffect(() => {
    const bootstrap = async () => {
      if (!isInitialized) {
        console.log('[HeaderController] Bootstrapping with initial user state:', currentUser);
        if (currentUser) {
          await handleStateUpdate(currentUser);
        } else {
          // Fallback for non-electron environment
          ensureHeader('welcome');
        }
        setIsInitialized(true);
      }
    };

    bootstrap();
  }, [currentUser, isInitialized]);

  // Header management functions
  const ensureHeader = useCallback((type: string) => {
    console.log('[HeaderController] ensureHeader: Ensuring header of type:', type);
    if (currentHeaderType === type) {
      console.log('[HeaderController] ensureHeader: Header of type:', type, 'already exists.');
      return;
    }

    setCurrentHeaderType(type);
    appActions.setHeaderType(type as 'main' | 'apikey' | 'welcome' | 'permission');
    notifyHeaderState(type === 'permission' ? 'apikey' : type);
  }, [currentHeaderType]);

  const notifyHeaderState = useCallback((stateOverride?: string) => {
    const state = stateOverride || currentHeaderType || 'apikey';
    if (typeof window !== 'undefined' && window.electronAPI?.headerController) {
      window.electronAPI.headerController.sendHeaderStateChanged(state);
    }
  }, [currentHeaderType]);

  // State update handler
  const handleStateUpdate = useCallback(async (_userState: unknown) => {
    const isConfigured = providersConfigured ?? false;

    if (isConfigured) {
      // If providers are configured, always check permissions regardless of login state.
      const permissionResult = await checkPermissions();
      if (permissionResult.success) {
        transitionToMainHeader();
      } else {
        transitionToPermissionHeader();
      }
    } else {
      // If no providers are configured, show the welcome header to prompt for setup.
      await resizeForWelcome();
      ensureHeader('welcome');
    }
  }, [providersConfigured, ensureHeader]);

  // Permission checking
  const checkPermissions = useCallback(async () => {
    if (typeof window === 'undefined' || !window.electronAPI?.headerController) {
      return { success: true };
    }
    
    try {
      const permissions = await window.electronAPI.headerController.checkSystemPermissions();
      console.log('[HeaderController] Current permissions:', permissions);
      
      if (!permissions.needsSetup) {
        return { success: true };
      }

      let errorMessage = '';
      if (!permissions.microphone && !permissions.screen) {
        errorMessage = 'Microphone and screen recording access required';
      }
      
      return { 
        success: false, 
        error: errorMessage
      };
    } catch (error) {
      console.error('[HeaderController] Error checking permissions:', error);
      return { 
        success: false, 
        error: 'Failed to check permissions' 
      };
    }
  }, []);

  // Header transition functions
  const transitionToWelcomeHeader = useCallback(async () => {
    if (currentHeaderType === 'welcome') {
      return resizeForWelcome();
    }
    await resizeForWelcome();
    ensureHeader('welcome');
  }, [currentHeaderType, ensureHeader]);

  const transitionToPermissionHeader = useCallback(async () => {
    if (currentHeaderType === 'permission') {
      console.log('[HeaderController] Already showing permission setup, skipping transition');
      return;
    }

    // Check if permissions were previously completed
    if (typeof window !== 'undefined' && window.electronAPI?.headerController) {
      try {
        const permissionsCompleted = await window.electronAPI.headerController.checkPermissionsCompleted();
        if (permissionsCompleted) {
          console.log('[HeaderController] Permissions were previously completed, checking current status...');
          
          const permissionResult = await checkPermissions();
          if (permissionResult.success) {
            transitionToMainHeader();
            return;
          }
          
          console.log('[HeaderController] Permissions were revoked, showing setup again');
        }
      } catch (error) {
        console.error('[HeaderController] Error checking permissions completed status:', error);
      }
    }

    let initialHeight = 220;
    if (typeof window !== 'undefined' && window.electronAPI?.common) {
      try {
        const userState = await window.electronAPI.common.getCurrentUser();
        if (userState.mode === 'firebase') {
          initialHeight = 280;
        }
      } catch (e) {
        console.error('Could not get user state for resize', e);
      }
    }

    await resizeForPermissionHeader(initialHeight);
    ensureHeader('permission');
  }, [currentHeaderType, ensureHeader, checkPermissions]);

  const transitionToMainHeader = useCallback(async () => {
    if (currentHeaderType === 'main') {
      return resizeForMain();
    }
    await resizeForMain();
    ensureHeader('main');
  }, [currentHeaderType, ensureHeader]);

  // Resize functions
  const resizeForMain = useCallback(async () => {
    console.log('[HeaderController] _resizeForMain: Resizing window to 353x47');
    return resizeHeaderWindow.mutateAsync({ width: 353, height: 47 }).catch(() => {});
  }, [resizeHeaderWindow]);

  const resizeForApiKey = useCallback(async (height = 370) => {
    console.log(`[HeaderController] _resizeForApiKey: Resizing window to 456x${height}`);
    return resizeHeaderWindow.mutateAsync({ width: 456, height: height }).catch(() => {});
  }, [resizeHeaderWindow]);

  const resizeForPermissionHeader = useCallback(async (height?: number) => {
    const finalHeight = height || 220;
    return resizeHeaderWindow.mutateAsync({ width: 285, height: finalHeight }).catch(() => {});
  }, [resizeHeaderWindow]);

  const resizeForWelcome = useCallback(async () => {
    console.log('[HeaderController] _resizeForWelcome: Resizing window to 456x370');
    return resizeHeaderWindow.mutateAsync({ width: 456, height: 364 }).catch(() => {});
  }, [resizeHeaderWindow]);

  // Event handlers
  const handleLoginOption = useCallback(async () => {
    console.log('[HeaderController] Login option selected');
    setIsLoading(true);
    try {
      await startFirebaseAuth.mutateAsync();
    } catch (error) {
      console.error('[HeaderController] Firebase auth failed:', error);
      setErrorMessage('Login failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, [startFirebaseAuth]);

  const handleApiKeyOption = useCallback(async () => {
    console.log('[HeaderController] API key option selected');
    await resizeForApiKey(400);
    ensureHeader('apikey');
  }, [resizeForApiKey, ensureHeader]);

  const handlePermissionContinue = useCallback(async () => {
    if (typeof window !== 'undefined' && window.electronAPI?.headerController) {
      console.log('[HeaderController] Re-initializing model state after permission grant...');
      await window.electronAPI.headerController.reInitializeModelState();
    }
    transitionToMainHeader();
  }, [transitionToMainHeader]);

  // Render the appropriate header based on current type
  const renderHeader = () => {
    switch (currentHeaderType) {
      case 'welcome':
        return (
          <WelcomeHeader
            onLoginOption={handleLoginOption}
            onApiKeyOption={handleApiKeyOption}
            isLoading={isLoading}
            errorMessage={errorMessage}
          />
        );
      
      case 'apikey':
        return (
          <ApiKeyHeader
            onBack={transitionToWelcomeHeader}
            onStateUpdate={handleStateUpdate}
            isLoading={isLoading}
            errorMessage={errorMessage}
            onErrorChange={setErrorMessage}
            onLoadingChange={setIsLoading}
            onRequestResize={(height) => resizeForApiKey(height)}
          />
        );
      
      case 'permission':
        return (
          <PermissionHeader
            onContinue={handlePermissionContinue}
            onRequestResize={(height) => resizeForPermissionHeader(height)}
          />
        );
      
      case 'main':
        return <MainHeader />;
      
      default:
        return (
          <div className="flex items-center justify-center h-full glass-text">
            Loading...
          </div>
        );
    }
  };

  return (
    <div 
      id="header-container" 
      className={cn("w-full h-full glass-bg rounded-lg", className)}
    >
      {renderHeader()}
    </div>
  );
}

export default HeaderController;