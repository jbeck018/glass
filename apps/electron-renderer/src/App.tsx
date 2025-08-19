import React, { useEffect, useMemo, Suspense, lazy } from 'react';
import { useSnapshot } from 'valtio';
import { appState, appActions } from './store/appState';
import { collaborationState } from './store/collaborationState';
import { useUserStateListener } from './hooks/useIPC';
import { cn } from './lib/utils';

// Lazy load heavy components to reduce initial bundle size
const MainPanel = lazy(() => 
  import('./components/MainPanel').then(module => ({ default: module.MainPanel }))
);
const TeamPanel = lazy(() => 
  import('./components/TeamPanel').then(module => ({ default: module.TeamPanel }))
);

interface MindStreamAppProps {
  className?: string;
}

// Loading component for panels
function PanelLoading() {
  return (
    <div className="flex items-center justify-center h-full w-full">
      <div className="glass-panel p-4">
        <div className="animate-pulse flex space-x-4">
          <div className="h-4 bg-white/20 rounded w-24"></div>
          <div className="h-4 bg-white/20 rounded w-32"></div>
        </div>
      </div>
    </div>
  );
}

export function MindStreamApp({ className }: MindStreamAppProps) {
  const appSnap = useSnapshot(appState);
  const _collaborationSnap = useSnapshot(collaborationState);
  
  // Listen for user state changes from the main process
  useUserStateListener((user) => {
    console.log('[App] User state changed:', user);
    // Handle user state updates here if needed
  });

  // Initialize app state based on URL parameters
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const view = urlParams.get('view');
    if (view && view !== appSnap.currentView) {
      appActions.setCurrentView(view as 'main' | 'team' | 'settings');
    }
  }, []);

  // Handle click-through state changes from main process
  useEffect(() => {
    if (typeof window !== 'undefined' && window.electronAPI?.mindStreamApp) {
      const removeListener = window.electronAPI.mindStreamApp.onClickThroughToggled((_, isEnabled) => {
        appActions.setClickThrough(isEnabled);
      });
      
      return removeListener;
    }
  }, []);

  // Handle team state changes from main process
  useEffect(() => {
    if (typeof window !== 'undefined' && window.electronAPI?.teamView) {
      const removeTeamStateListener = window.electronAPI.teamView.onTeamStateChanged((_, teamData) => {
        appActions.setTeamMode(teamData.isInTeamMode);
        appActions.setCurrentTeam(teamData.currentTeam);
      });

      const removeTeamWizardListener = window.electronAPI.teamView.onShowTeamCreationWizard(() => {
        appActions.setShowTeamCreationWizard(true);
      });

      return () => {
        removeTeamStateListener?.();
        removeTeamWizardListener?.();
      };
    }
  }, []);

  // App layout classes based on team mode
  const appContainerClasses = useMemo(() => {
    return cn(
      "app-container flex flex-row h-full w-full",
      appSnap.teamMode && appSnap.currentTeam ? "team-mode-enabled" : "team-mode-disabled"
    );
  }, [appSnap.teamMode, appSnap.currentTeam]);

  const mainContentClasses = useMemo(() => {
    return cn(
      "main-content flex flex-col h-full",
      appSnap.teamMode && appSnap.currentTeam && !appSnap.teamSidebarCollapsed ? "flex-1" : "w-full"
    );
  }, [appSnap.teamMode, appSnap.currentTeam, appSnap.teamSidebarCollapsed]);

  const teamSidebarClasses = useMemo(() => {
    return cn(
      "team-sidebar h-full transition-all duration-300 ease-in-out",
      "glass-bg glass-border overflow-hidden",
      "border-r border-white/10 rounded-l-xl",
      appSnap.teamSidebarCollapsed ? "w-0" : "w-80",
      !appSnap.teamMode || !appSnap.currentTeam ? "hidden" : "block"
    );
  }, [appSnap.teamMode, appSnap.currentTeam, appSnap.teamSidebarCollapsed]);

  // Show team creation wizard if needed
  if (appSnap.showTeamCreationWizard) {
    return (
      <div className={cn("w-full h-full", className)}>
        <TeamCreationWizard
          onTeamCreated={(team) => appActions.handleTeamCreationComplete(team)}
          onCreationCancelled={() => appActions.handleTeamCreationCancel()}
        />
      </div>
    );
  }

  return (
    <div className={cn(appContainerClasses, className)}>
      {/* Team Sidebar */}
      {appSnap.teamMode && appSnap.currentTeam && (
        <div className={teamSidebarClasses}>
          <Suspense fallback={<PanelLoading />}>
            <TeamPanel
              currentTeam={appSnap.currentTeam}
              currentView={appSnap.currentView}
              onToggleSidebar={() => appActions.toggleTeamSidebar()}
              collapsed={appSnap.teamSidebarCollapsed}
            />
          </Suspense>
        </div>
      )}

      {/* Main Content Area */}
      <div className={mainContentClasses}>
        <Suspense fallback={<PanelLoading />}>
          <MainPanel
            currentView={appSnap.currentView}
            currentResponseIndex={appSnap.currentResponseIndex}
            selectedProfile={appSnap.selectedProfile}
            selectedLanguage={appSnap.selectedLanguage}
            structuredData={appSnap.structuredData}
            teamMode={appSnap.teamMode}
            currentTeam={appSnap.currentTeam}
            onResponseIndexChanged={(index) => appActions.setCurrentResponseIndex(index)}
            onProfileChange={(profile) => appActions.setSelectedProfile(profile)}
            onLanguageChange={(language) => appActions.setSelectedLanguage(language)}
          />
        </Suspense>
      </div>
    </div>
  );
}

// Placeholder for TeamCreationWizard component
// This will be implemented in the TeamPanel component file
function TeamCreationWizard({ 
  onTeamCreated, 
  onCreationCancelled 
}: { 
  onTeamCreated: (team: { id: string; name: string }) => void;
  onCreationCancelled: () => void;
}) {
  return (
    <div className="flex items-center justify-center h-full w-full glass-bg">
      <div className="glass-panel p-8 max-w-md w-full mx-4">
        <h2 className="text-2xl font-semibold glass-text mb-4">Create Team</h2>
        <p className="glass-text-muted mb-6">
          Team creation wizard will be implemented in the TeamPanel component.
        </p>
        <div className="flex gap-3">
          <button
            onClick={() => onTeamCreated({ id: 'test', name: 'Test Team' })}
            className="glass-button flex-1"
          >
            Create Team
          </button>
          <button
            onClick={onCreationCancelled}
            className="glass-button flex-1 bg-white/10"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export default MindStreamApp;