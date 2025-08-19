import React, { useMemo } from 'react';
import { cn } from '../lib/utils';

// Placeholder imports for view components that will be migrated later
// import { ListenView } from './views/ListenView';
// import { AskView } from './views/AskView';
// import { SettingsView } from './views/SettingsView';
// import { ShortcutSettingsView } from './views/ShortcutSettingsView';
// import { TeamDashboard } from './views/TeamDashboard';

interface MainPanelProps {
  currentView: string;
  currentResponseIndex: number;
  selectedProfile: string;
  selectedLanguage: string;
  structuredData?: Record<string, unknown>;
  teamMode: boolean;
  currentTeam: { id: string; name: string } | null;
  onResponseIndexChanged: (index: number) => void;
  onProfileChange: (profile: string) => void;
  onLanguageChange: (language: string) => void;
  className?: string;
}

export function MainPanel({
  currentView,
  currentResponseIndex,
  selectedProfile,
  selectedLanguage,
  structuredData,
  teamMode,
  currentTeam,
  onResponseIndexChanged,
  onProfileChange,
  onLanguageChange,
  className,
}: MainPanelProps) {
  
  const viewContainerClasses = useMemo(() => {
    return cn(
      "view-container w-full h-full transition-all duration-300 ease-in-out",
      "animate-fade-in",
      className
    );
  }, [className]);

  const renderCurrentView = () => {
    switch (currentView) {
      case 'listen':
        return (
          <ListenViewPlaceholder
            currentResponseIndex={currentResponseIndex}
            selectedProfile={selectedProfile}
            structuredData={structuredData}
            teamMode={teamMode}
            currentTeam={currentTeam}
            onResponseIndexChanged={onResponseIndexChanged}
          />
        );
      
      case 'ask':
        return (
          <AskViewPlaceholder
            teamMode={teamMode}
            currentTeam={currentTeam}
          />
        );
      
      case 'settings':
        return (
          <SettingsViewPlaceholder
            selectedProfile={selectedProfile}
            selectedLanguage={selectedLanguage}
            teamMode={teamMode}
            currentTeam={currentTeam}
            onProfileChange={onProfileChange}
            onLanguageChange={onLanguageChange}
          />
        );
      
      case 'shortcut-settings':
        return <ShortcutSettingsViewPlaceholder />;
      
      case 'team-dashboard':
        return (
          <TeamDashboardPlaceholder
            currentTeam={currentTeam}
          />
        );
      
      case 'history':
        return <HistoryViewPlaceholder />;
      
      case 'help':
        return <HelpViewPlaceholder />;
      
      case 'setup':
        return <SetupViewPlaceholder />;
      
      default:
        return (
          <div className="flex items-center justify-center h-full glass-text">
            <div className="text-center">
              <h2 className="text-xl font-semibold mb-2">Unknown View</h2>
              <p className="glass-text-muted">View "{currentView}" is not recognized</p>
            </div>
          </div>
        );
    }
  };

  return (
    <div className={viewContainerClasses}>
      {renderCurrentView()}
    </div>
  );
}

// Placeholder components for each view
// These will be replaced with actual React implementations of the existing views

function ListenViewPlaceholder({ 
  currentResponseIndex, 
  selectedProfile, 
  _structuredData, 
  teamMode, 
  currentTeam, 
  _onResponseIndexChanged 
}: {
  currentResponseIndex: number;
  selectedProfile: string;
  _structuredData?: Record<string, unknown>;
  teamMode: boolean;
  currentTeam: { id: string; name: string } | null;
  _onResponseIndexChanged: (index: number) => void;
}) {
  return (
    <div className="flex items-center justify-center h-full glass-bg glass-border rounded-lg">
      <div className="text-center glass-text">
        <h2 className="text-2xl font-semibold mb-4">Listen View</h2>
        <p className="glass-text-muted mb-2">Current Profile: {selectedProfile}</p>
        <p className="glass-text-muted mb-2">Response Index: {currentResponseIndex}</p>
        {teamMode && currentTeam && (
          <p className="glass-text-muted mb-2">Team: {currentTeam.name}</p>
        )}
        <p className="text-sm glass-text-muted">
          This view will be migrated from the existing ListenView.js component
        </p>
      </div>
    </div>
  );
}

function AskViewPlaceholder({ teamMode, currentTeam }: {
  teamMode: boolean;
  currentTeam: { id: string; name: string } | null;
}) {
  return (
    <div className="flex items-center justify-center h-full glass-bg glass-border rounded-lg">
      <div className="text-center glass-text">
        <h2 className="text-2xl font-semibold mb-4">Ask View</h2>
        {teamMode && currentTeam && (
          <p className="glass-text-muted mb-2">Team: {currentTeam.name}</p>
        )}
        <p className="text-sm glass-text-muted">
          This view will be migrated from the existing AskView.js component
        </p>
      </div>
    </div>
  );
}

function SettingsViewPlaceholder({ 
  selectedProfile, 
  selectedLanguage, 
  teamMode, 
  currentTeam, 
  _onProfileChange, 
  _onLanguageChange 
}: {
  selectedProfile: string;
  selectedLanguage: string;
  teamMode: boolean;
  currentTeam: { id: string; name: string } | null;
  _onProfileChange: (profile: string) => void;
  _onLanguageChange: (language: string) => void;
}) {
  return (
    <div className="flex items-center justify-center h-full glass-bg glass-border rounded-lg">
      <div className="text-center glass-text">
        <h2 className="text-2xl font-semibold mb-4">Settings View</h2>
        <p className="glass-text-muted mb-2">Profile: {selectedProfile}</p>
        <p className="glass-text-muted mb-2">Language: {selectedLanguage}</p>
        {teamMode && currentTeam && (
          <p className="glass-text-muted mb-2">Team: {currentTeam.name}</p>
        )}
        <p className="text-sm glass-text-muted">
          This view will be migrated from the existing SettingsView.js component
        </p>
      </div>
    </div>
  );
}

function ShortcutSettingsViewPlaceholder() {
  return (
    <div className="flex items-center justify-center h-full glass-bg glass-border rounded-lg">
      <div className="text-center glass-text">
        <h2 className="text-2xl font-semibold mb-4">Shortcut Settings</h2>
        <p className="text-sm glass-text-muted">
          This view will be migrated from the existing ShortcutSettingsView.js component
        </p>
      </div>
    </div>
  );
}

function TeamDashboardPlaceholder({ currentTeam }: {
  currentTeam: { id: string; name: string } | null;
}) {
  return (
    <div className="flex items-center justify-center h-full glass-bg glass-border rounded-lg">
      <div className="text-center glass-text">
        <h2 className="text-2xl font-semibold mb-4">Team Dashboard</h2>
        {currentTeam && (
          <p className="glass-text-muted mb-2">Team: {currentTeam.name}</p>
        )}
        <p className="text-sm glass-text-muted">
          This view will be migrated from the existing team dashboard components
        </p>
      </div>
    </div>
  );
}

function HistoryViewPlaceholder() {
  return (
    <div className="flex items-center justify-center h-full glass-bg glass-border rounded-lg">
      <div className="text-center glass-text">
        <h2 className="text-2xl font-semibold mb-4">History View</h2>
        <p className="text-sm glass-text-muted">
          This view needs to be implemented for session history
        </p>
      </div>
    </div>
  );
}

function HelpViewPlaceholder() {
  return (
    <div className="flex items-center justify-center h-full glass-bg glass-border rounded-lg">
      <div className="text-center glass-text">
        <h2 className="text-2xl font-semibold mb-4">Help View</h2>
        <p className="text-sm glass-text-muted">
          This view needs to be implemented for help and documentation
        </p>
      </div>
    </div>
  );
}

function SetupViewPlaceholder() {
  return (
    <div className="flex items-center justify-center h-full glass-bg glass-border rounded-lg">
      <div className="text-center glass-text">
        <h2 className="text-2xl font-semibold mb-4">Setup View</h2>
        <p className="text-sm glass-text-muted">
          This view needs to be implemented for initial setup
        </p>
      </div>
    </div>
  );
}

export default MainPanel;