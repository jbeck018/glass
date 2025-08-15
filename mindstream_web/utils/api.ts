export interface UserProfile {
  uid: string;
  display_name: string;
  email: string;
}

export interface Session {
  id: string;
  uid: string;
  title: string;
  session_type: string;
  started_at: number;
  ended_at?: number;
  sync_state: 'clean' | 'dirty';
  updated_at: number;
}

export interface Transcript {
  id: string;
  session_id: string;
  start_at: number;
  end_at?: number;
  speaker?: string;
  text: string;
  lang?: string;
  created_at: number;
  sync_state: 'clean' | 'dirty';
}

export interface AiMessage {
  id: string;
  session_id: string;
  sent_at: number;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  created_at: number;
  sync_state: 'clean' | 'dirty';
}

export interface Summary {
  id: string;
  session_id: string;
  tldr?: string;
  text?: string;
  bullet_json?: string;
  action_json?: string;
  model?: string;
  created_at: number;
  sync_state: 'clean' | 'dirty';
}

export interface PromptPreset {
  id: string;
  uid: string;
  title: string;
  prompt_text: string;
  model_provider: string;
  model_name?: string;
  created_at: number;
  updated_at: number;
  sync_state: 'clean' | 'dirty';
}

export interface BatchData {
  profile?: UserProfile;
  sessions?: Session[];
  presets?: PromptPreset[];
  teams?: any[];
  currentTeam?: any;
}

let userInfo: UserProfile | null = null;

export const setUserInfo = (user: UserProfile | null) => {
  userInfo = user;
  if (user) {
    localStorage.setItem('user_info', JSON.stringify(user));
  } else {
    localStorage.removeItem('user_info');
  }
};

export const getUserInfo = (): UserProfile | null => {
  if (userInfo) return userInfo;
  
  try {
    const stored = localStorage.getItem('user_info');
    if (stored) {
      userInfo = JSON.parse(stored);
      return userInfo;
    }
  } catch (e) {
    console.warn('Failed to parse stored user info:', e);
  }
  
  return null;
};

const apiCall = async (endpoint: string, options: RequestInit = {}): Promise<Response> => {
  const baseUrl = process.env.NODE_ENV === 'production' 
    ? (globalThis as any).runtimeConfig?.API_URL || 'http://localhost:3001'
    : 'http://localhost:3001';
  
  const url = `${baseUrl}${endpoint}`;
  
  const defaultHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  
  const config: RequestInit = {
    ...options,
    headers: {
      ...defaultHeaders,
      ...(options.headers || {}),
    },
  };
  
  return fetch(url, config);
};

// Session API
export const getSessions = async (): Promise<Session[]> => {
  const response = await apiCall('/api/sessions', { method: 'GET' });
  if (!response.ok) throw new Error('Failed to fetch sessions');
  const data = await response.json();
  return data.sessions || [];
};

export const getSessionDetails = async (sessionId: string): Promise<{
  session: Session;
  transcripts: Transcript[];
  ai_messages: AiMessage[];
  summary: Summary | null;
}> => {
  const response = await apiCall(`/api/sessions/${sessionId}`, { method: 'GET' });
  if (!response.ok) throw new Error('Failed to fetch session details');
  return response.json();
};

export const createSession = async (title?: string): Promise<{ id: string }> => {
  const response = await apiCall('/api/sessions', { 
    method: 'POST',
    body: JSON.stringify({ title })
  });
  if (!response.ok) throw new Error('Failed to create session');
  return response.json();
};

export const deleteSession = async (sessionId: string): Promise<void> => {
  const response = await apiCall(`/api/sessions/${sessionId}`, { method: 'DELETE' });
  if (!response.ok) throw new Error('Failed to delete session');
};

// User API
export const getUserProfile = async (): Promise<UserProfile> => {
  const response = await apiCall('/api/user/profile', { method: 'GET' });
  if (!response.ok) throw new Error('Failed to fetch user profile');
  return response.json();
};

export const updateUserProfile = async (data: { displayName: string }): Promise<UserProfile> => {
  const response = await apiCall('/api/user/profile', { 
    method: 'PUT',
    body: JSON.stringify(data)
  });
  if (!response.ok) throw new Error('Failed to update user profile');
  return response.json();
};

export const findOrCreateUser = async (user: UserProfile): Promise<UserProfile> => {
  const response = await apiCall('/api/user/find-or-create', { 
    method: 'POST',
    body: JSON.stringify(user)
  });
  if (!response.ok) throw new Error('Failed to find or create user');
  return response.json();
};

export const saveApiKey = async (provider: string, apiKey: string): Promise<void> => {
  const response = await apiCall('/api/user/api-key', { 
    method: 'POST',
    body: JSON.stringify({ provider, apiKey })
  });
  if (!response.ok) throw new Error('Failed to save API key');
};

export const deleteAccount = async (): Promise<void> => {
  const response = await apiCall('/api/user/profile', { method: 'DELETE' });
  if (!response.ok) throw new Error('Failed to delete account');
};

// Preset API
export const getPresets = async (): Promise<PromptPreset[]> => {
  const response = await apiCall('/api/presets', { method: 'GET' });
  if (!response.ok) throw new Error('Failed to fetch presets');
  const data = await response.json();
  return data.presets || [];
};

export const createPreset = async (preset: {
  title: string;
  prompt_text: string;
  model_provider: string;
  model_name?: string;
}): Promise<PromptPreset> => {
  const response = await apiCall('/api/presets', { 
    method: 'POST',
    body: JSON.stringify(preset)
  });
  if (!response.ok) throw new Error('Failed to create preset');
  return response.json();
};

export const updatePreset = async (id: string, preset: {
  title: string;
  prompt_text: string;
  model_provider: string;
  model_name?: string;
}): Promise<void> => {
  const response = await apiCall(`/api/presets/${id}`, { 
    method: 'PUT',
    body: JSON.stringify(preset)
  });
  if (!response.ok) throw new Error('Failed to update preset');
};

export const deletePreset = async (id: string): Promise<void> => {
  const response = await apiCall(`/api/presets/${id}`, { method: 'DELETE' });
  if (!response.ok) throw new Error('Failed to delete preset');
};

// Batch API
export const getBatchData = async (includes: string[] = ['profile', 'sessions', 'presets']): Promise<BatchData> => {
  const response = await apiCall(`/api/user/batch?include=${includes.join(',')}`, { method: 'GET' });
  if (!response.ok) throw new Error('Failed to fetch batch data');
  return response.json();
};

// API Key Management
export const checkApiKeyStatus = async (): Promise<{ hasApiKey: boolean }> => {
  // Since we're using local mode, check localStorage for API keys
  const openaiKey = localStorage.getItem('openai_api_key');
  return { hasApiKey: !!openaiKey };
};

// Search functionality
export const searchConversations = async (query: string): Promise<Session[]> => {
  // Simplified search - in a full implementation this would search through session titles and content
  const sessions = await getSessions();
  return sessions.filter(session => 
    session.title.toLowerCase().includes(query.toLowerCase())
  );
};

// Session Details type (for type exports)
export interface SessionDetails {
  session: Session;
  transcripts: Transcript[];
  ai_messages: AiMessage[];
  summary: Summary | null;
}

export const logout = async () => {
  setUserInfo(null);
  
  localStorage.removeItem('openai_api_key');
  localStorage.removeItem('user_info');
  
  window.location.href = '/login';
};