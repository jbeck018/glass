import { proxy, subscribe } from 'valtio';
import { subscribeKey } from 'valtio/utils';

export interface AppState {
  // View management
  currentView: 'listen' | 'ask' | 'settings' | 'shortcut-settings' | 'team-dashboard' | 'history' | 'help' | 'setup';
  isMainViewVisible: boolean;
  
  // User preferences
  selectedProfile: string;
  selectedLanguage: string;
  selectedScreenshotInterval: string;
  selectedImageQuality: string;
  
  // UI state
  isClickThrough: boolean;
  layoutMode: string;
  statusText: string;
  startTime: number;
  currentResponseIndex: number;
  
  // Data
  structuredData?: Record<string, unknown>;
  
  // Team state
  teamMode: boolean;
  currentTeam: any | null;
  showTeamCreationWizard: boolean;
  teamSidebarCollapsed: boolean;
  
  // Loading and error states
  isLoading: boolean;
  error: string | null;
  
  // Header state
  headerType: 'welcome' | 'apikey' | 'main' | 'permission' | null;
  
  // Provider configuration
  providersConfigured: boolean;
  
  // Permissions
  permissionsGranted: boolean;
  needsPermissionSetup: boolean;
}

// Default state
export const appState = proxy<AppState>({
  // View management
  currentView: (() => {
    const urlParams = new URLSearchParams(window.location.search);
    return (urlParams.get('view') as AppState['currentView']) || 'listen';
  })(),
  isMainViewVisible: true,
  
  // User preferences from localStorage with migration support
  selectedProfile: localStorage.getItem('selectedProfile') || 'interview',
  selectedLanguage: (() => {
    let lang = localStorage.getItem('selectedLanguage') || 'en';
    // Language format migration for legacy users
    if (lang.includes('-')) {
      const newLang = lang.split('-')[0];
      console.warn(`[Migration] Correcting language format from "${lang}" to "${newLang}".`);
      localStorage.setItem('selectedLanguage', newLang);
      lang = newLang;
    }
    return lang;
  })(),
  selectedScreenshotInterval: localStorage.getItem('selectedScreenshotInterval') || '5',
  selectedImageQuality: localStorage.getItem('selectedImageQuality') || 'medium',
  
  // UI state
  isClickThrough: false,
  layoutMode: 'default',
  statusText: '',
  startTime: 0,
  currentResponseIndex: -1,
  
  // Data
  structuredData: undefined,
  
  // Team state
  teamMode: false,
  currentTeam: null,
  showTeamCreationWizard: false,
  teamSidebarCollapsed: false,
  
  // Loading and error states
  isLoading: false,
  error: null,
  
  // Header state
  headerType: null,
  
  // Provider configuration
  providersConfigured: false,
  
  // Permissions
  permissionsGranted: false,
  needsPermissionSetup: false,
});

// Actions for updating state
export const appActions = {
  // View management
  setCurrentView: (view: AppState['currentView']) => {
    appState.currentView = view;
  },
  
  setMainViewVisible: (visible: boolean) => {
    appState.isMainViewVisible = visible;
  },
  
  // User preferences
  setSelectedProfile: (profile: string) => {
    appState.selectedProfile = profile;
    localStorage.setItem('selectedProfile', profile);
  },
  
  setSelectedLanguage: (language: string) => {
    appState.selectedLanguage = language;
    localStorage.setItem('selectedLanguage', language);
  },
  
  setSelectedScreenshotInterval: (interval: string) => {
    appState.selectedScreenshotInterval = interval;
    localStorage.setItem('selectedScreenshotInterval', interval);
  },
  
  setSelectedImageQuality: (quality: string) => {
    appState.selectedImageQuality = quality;
    localStorage.setItem('selectedImageQuality', quality);
  },
  
  // UI state
  setClickThrough: (clickThrough: boolean) => {
    appState.isClickThrough = clickThrough;
  },
  
  setLayoutMode: (mode: string) => {
    appState.layoutMode = mode;
  },
  
  setStatusText: (text: string) => {
    appState.statusText = text;
  },
  
  setStartTime: (time: number) => {
    appState.startTime = time;
  },
  
  setCurrentResponseIndex: (index: number) => {
    appState.currentResponseIndex = index;
  },
  
  // Data
  setStructuredData: (data: Record<string, unknown>) => {
    appState.structuredData = data;
  },
  
  // Team state
  setTeamMode: (enabled: boolean) => {
    appState.teamMode = enabled;
  },
  
  setCurrentTeam: (team: any) => {
    appState.currentTeam = team;
  },
  
  setShowTeamCreationWizard: (show: boolean) => {
    appState.showTeamCreationWizard = show;
  },
  
  setTeamSidebarCollapsed: (collapsed: boolean) => {
    appState.teamSidebarCollapsed = collapsed;
  },
  
  // Team management actions
  handleTeamCreationComplete: (team: any) => {
    appState.showTeamCreationWizard = false;
    if (team) {
      appState.currentTeam = team;
      appState.teamMode = true;
    }
  },
  
  handleTeamCreationCancel: () => {
    appState.showTeamCreationWizard = false;
  },
  
  toggleTeamSidebar: () => {
    appState.teamSidebarCollapsed = !appState.teamSidebarCollapsed;
  },
  
  // Loading and error states
  setLoading: (loading: boolean) => {
    appState.isLoading = loading;
  },
  
  setError: (error: string | null) => {
    appState.error = error;
  },
  
  // Header state
  setHeaderType: (type: AppState['headerType']) => {
    appState.headerType = type;
  },
  
  // Provider configuration
  setProvidersConfigured: (configured: boolean) => {
    appState.providersConfigured = configured;
  },
  
  // Permissions
  setPermissionsGranted: (granted: boolean) => {
    appState.permissionsGranted = granted;
  },
  
  setNeedsPermissionSetup: (needs: boolean) => {
    appState.needsPermissionSetup = needs;
  },
  
  // Reset state
  reset: () => {
    appState.currentView = 'listen';
    appState.isMainViewVisible = true;
    appState.isClickThrough = false;
    appState.layoutMode = 'default';
    appState.statusText = '';
    appState.startTime = 0;
    appState.currentResponseIndex = -1;
    appState.structuredData = undefined;
    appState.teamMode = false;
    appState.currentTeam = null;
    appState.showTeamCreationWizard = false;
    appState.teamSidebarCollapsed = false;
    appState.isLoading = false;
    appState.error = null;
    appState.headerType = null;
    appState.providersConfigured = false;
    appState.permissionsGranted = false;
    appState.needsPermissionSetup = false;
  },
};

// Subscribe to state changes for debugging in development
if (process.env.NODE_ENV === 'development') {
  subscribe(appState, () => {
    console.log('[AppState] State updated:', appState);
  });
  
  // Subscribe to specific keys for localStorage persistence
  subscribeKey(appState, 'selectedProfile', (profile) => {
    localStorage.setItem('selectedProfile', profile);
  });
  
  subscribeKey(appState, 'selectedLanguage', (language) => {
    localStorage.setItem('selectedLanguage', language);
  });
  
  subscribeKey(appState, 'selectedScreenshotInterval', (interval) => {
    localStorage.setItem('selectedScreenshotInterval', interval);
  });
  
  subscribeKey(appState, 'selectedImageQuality', (quality) => {
    localStorage.setItem('selectedImageQuality', quality);
  });
}

export default appState;