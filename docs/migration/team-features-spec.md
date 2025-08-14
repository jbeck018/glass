# Team Features Specification for Glass

## Overview

This document specifies the comprehensive team collaboration features to be implemented during the TrailBase migration, enabling sales teams to share knowledge, collaborate on sessions, and manage team-wide AI configurations.

## Core Team Features

### 1. Team Management System

#### Team Creation and Setup
```typescript
interface Team {
  id: string;
  name: string;
  slug: string; // URL-friendly identifier
  created_by: string;
  billing_plan: 'starter' | 'professional' | 'enterprise';
  settings: TeamSettings;
  created_at: Date;
  updated_at: Date;
}

interface TeamSettings {
  session_sharing_default: 'private' | 'team' | 'shared';
  ai_provider_sharing: boolean;
  knowledge_base_enabled: boolean;
  real_time_collaboration: boolean;
  data_retention_days: number;
  custom_branding?: {
    logo_url?: string;
    primary_color?: string;
    company_name?: string;
  };
}
```

#### Team Member Management
```typescript
interface TeamMember {
  id: string;
  team_id: string;
  user_id: string;
  role: 'admin' | 'member' | 'viewer';
  permissions: Permission[];
  joined_at: Date;
  last_active?: Date;
}

interface Permission {
  resource: 'sessions' | 'knowledge' | 'providers' | 'team' | 'billing';
  actions: ('read' | 'write' | 'delete' | 'share' | 'admin')[];
}
```

### 2. Session Sharing and Collaboration

#### Enhanced Session Model
```typescript
interface TeamSession extends Session {
  team_id: string;
  created_by: string;
  participants: string[]; // User IDs who can access
  visibility: 'private' | 'team' | 'shared';
  sharing_permissions: {
    can_view: string[];
    can_edit: string[];
    can_share: string[];
  };
  collaboration_settings: {
    real_time_editing: boolean;
    comments_enabled: boolean;
    annotations_enabled: boolean;
  };
}
```

#### Session Sharing Levels
1. **Private**: Only creator can access
2. **Team**: All team members can view
3. **Shared**: Specific users have access with defined permissions

#### Real-time Collaboration Features
- Live session viewing for team members
- Real-time transcript sharing during calls
- Collaborative note-taking and annotations
- Shared AI responses and insights

### 3. Knowledge Base System

#### Knowledge Entry Structure
```typescript
interface KnowledgeEntry {
  id: string;
  team_id: string;
  created_by: string;
  title: string;
  content: string; // Encrypted
  entry_type: 'note' | 'template' | 'procedure' | 'insight' | 'script';
  tags: string[];
  linked_sessions: string[]; // Sessions this entry references
  attachments?: Attachment[];
  metadata: {
    source?: 'session' | 'manual' | 'imported';
    confidence_score?: number; // For AI-generated entries
    usage_count: number;
    last_accessed: Date;
  };
  visibility: 'private' | 'team' | 'public';
  is_pinned: boolean;
  created_at: Date;
  updated_at: Date;
}

interface Attachment {
  id: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  url: string;
  uploaded_by: string;
  uploaded_at: Date;
}
```

#### Knowledge Base Features
- Full-text search across all team knowledge
- AI-powered content suggestions
- Template library for common sales scenarios
- Automated knowledge extraction from sessions
- Version control for knowledge entries
- Team knowledge analytics and insights

### 4. Shared AI Provider Management

#### Team Provider Configuration
```typescript
interface TeamAIProvider extends AIProvider {
  sharing_scope: 'personal' | 'team' | 'organization';
  usage_limits?: {
    daily_requests?: number;
    monthly_tokens?: number;
    cost_limit_usd?: number;
  };
  usage_analytics: {
    total_requests: number;
    successful_requests: number;
    total_tokens_used: number;
    total_cost_usd: number;
    top_users: { user_id: string; usage_count: number; }[];
    model_usage: { model: string; usage_count: number; }[];
  };
  team_model_configs: {
    [model: string]: {
      temperature: number;
      max_tokens: number;
      custom_parameters: Record<string, any>;
    };
  };
}
```

## Feature Implementation Details

### Team Dashboard and Analytics

#### Dashboard Components
```javascript
// components/TeamDashboard.tsx
export default function TeamDashboard({ team }) {
  return (
    <div className="team-dashboard">
      {/* Team Overview */}
      <section className="overview">
        <TeamStatsCards team={team} />
        <RecentActivity teamId={team.id} />
        <ActiveSessions teamId={team.id} />
      </section>

      {/* Knowledge Highlights */}
      <section className="knowledge">
        <PopularKnowledge teamId={team.id} />
        <RecentlyAdded teamId={team.id} />
        <AIGeneratedInsights teamId={team.id} />
      </section>

      {/* Team Performance */}
      <section className="analytics">
        <SessionMetrics teamId={team.id} />
        <AIUsageMetrics teamId={team.id} />
        <MemberActivity teamId={team.id} />
      </section>
    </div>
  );
}
```

#### Team Analytics Service
```javascript
// services/teamAnalyticsService.js
class TeamAnalyticsService {
  async getTeamMetrics(teamId, dateRange = '30d') {
    const metrics = await trailbaseClient.query(`
      SELECT 
        COUNT(DISTINCT s.id) as total_sessions,
        COUNT(DISTINCT s.created_by) as active_users,
        COUNT(DISTINCT t.id) as total_transcripts,
        COUNT(DISTINCT a.id) as ai_interactions,
        AVG(a.processing_time_ms) as avg_ai_response_time,
        SUM(a.tokens_used) as total_tokens_used
      FROM sessions s
      LEFT JOIN transcripts t ON s.id = t.session_id
      LEFT JOIN ai_messages a ON s.id = a.session_id
      WHERE s.team_id = ? AND s.created_at >= ?
    `, [teamId, this.getDateFilter(dateRange)]);

    return metrics[0];
  }

  async getKnowledgeMetrics(teamId, dateRange = '30d') {
    return await trailbaseClient.query(`
      SELECT 
        COUNT(*) as total_entries,
        COUNT(CASE WHEN entry_type = 'insight' THEN 1 END) as insights,
        COUNT(CASE WHEN entry_type = 'template' THEN 1 END) as templates,
        SUM(usage_count) as total_views,
        COUNT(DISTINCT created_by) as contributors
      FROM knowledge_entries
      WHERE team_id = ? AND created_at >= ?
    `, [teamId, this.getDateFilter(dateRange)]);
  }

  async getProviderUsageMetrics(teamId, dateRange = '30d') {
    return await trailbaseClient.query(`
      SELECT 
        p.name as provider_name,
        p.provider_type,
        COUNT(ul.id) as total_requests,
        AVG(ul.response_time_ms) as avg_response_time,
        SUM(ul.total_tokens) as total_tokens,
        COUNT(DISTINCT ul.user_id) as unique_users
      FROM ai_providers p
      JOIN provider_usage_logs ul ON p.id = ul.provider_id
      WHERE p.team_id = ? AND ul.created_at >= ?
      GROUP BY p.id, p.name, p.provider_type
      ORDER BY total_requests DESC
    `, [teamId, this.getDateFilter(dateRange)]);
  }
}
```

### Session Collaboration Features

#### Real-time Session Sharing
```javascript
// services/sessionCollaborationService.js
class SessionCollaborationService {
  constructor(websocketManager, sessionService) {
    this.ws = websocketManager;
    this.sessionService = sessionService;
  }

  async shareSessionLive(sessionId, teamId, userId, participantIds) {
    // Validate permissions
    const session = await this.sessionService.getSession(sessionId, teamId, userId);
    if (!session || session.created_by !== userId) {
      throw new Error('Permission denied');
    }

    // Add participants to session
    await this.sessionService.addParticipants(sessionId, participantIds);

    // Notify participants via WebSocket
    participantIds.forEach(participantId => {
      this.ws.sendToUser(participantId, {
        type: 'session_invite',
        data: {
          session_id: sessionId,
          session_title: session.title,
          invited_by: userId,
          join_url: `/sessions/${sessionId}`
        }
      });
    });

    return { success: true, participants_added: participantIds.length };
  }

  async joinLiveSession(sessionId, teamId, userId) {
    // Validate access
    const hasAccess = await this.sessionService.validateSessionAccess(
      sessionId, 
      teamId, 
      userId
    );
    
    if (!hasAccess) {
      throw new Error('Access denied to session');
    }

    // Join WebSocket room for real-time updates
    await this.ws.joinRoom(`session:${sessionId}`, userId);

    // Get current session state
    const sessionState = await this.getSessionState(sessionId);

    return sessionState;
  }

  async addSessionAnnotation(sessionId, teamId, userId, annotation) {
    const annotationData = {
      id: crypto.randomUUID(),
      session_id: sessionId,
      created_by: userId,
      content: annotation.content,
      timestamp_offset: annotation.timestamp_offset,
      annotation_type: annotation.type || 'note',
      created_at: new Date()
    };

    await trailbaseClient.query(`
      INSERT INTO session_annotations (
        id, session_id, created_by, content, 
        timestamp_offset, annotation_type, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [
      annotationData.id,
      annotationData.session_id,
      annotationData.created_by,
      annotationData.content,
      annotationData.timestamp_offset,
      annotationData.annotation_type,
      annotationData.created_at
    ]);

    // Broadcast to all session participants
    this.ws.broadcast(`session:${sessionId}`, {
      type: 'annotation_added',
      data: annotationData
    });

    return annotationData;
  }
}
```

#### Collaborative Note-taking Component
```javascript
// components/CollaborativeNotes.tsx
import React, { useState, useEffect } from 'react';
import { useWebSocket } from '../hooks/useWebSocket';

export default function CollaborativeNotes({ sessionId, teamId, userId }) {
  const [notes, setNotes] = useState([]);
  const [currentNote, setCurrentNote] = useState('');
  const [collaborators, setCollaborators] = useState([]);
  
  const { sendMessage, lastMessage } = useWebSocket(`/sessions/${sessionId}/collaborate`);

  useEffect(() => {
    if (lastMessage) {
      const message = JSON.parse(lastMessage.data);
      
      switch (message.type) {
        case 'note_added':
          setNotes(prev => [...prev, message.data]);
          break;
        case 'note_updated':
          setNotes(prev => prev.map(note => 
            note.id === message.data.id ? message.data : note
          ));
          break;
        case 'collaborator_joined':
          setCollaborators(prev => [...prev, message.data.user]);
          break;
        case 'collaborator_left':
          setCollaborators(prev => prev.filter(c => c.id !== message.data.user_id));
          break;
      }
    }
  }, [lastMessage]);

  const addNote = async () => {
    if (!currentNote.trim()) return;

    const note = {
      id: crypto.randomUUID(),
      content: currentNote,
      created_by: userId,
      timestamp: Date.now(),
      session_offset: getCurrentSessionOffset()
    };

    // Send to server
    sendMessage({
      type: 'add_note',
      data: note
    });

    setCurrentNote('');
  };

  return (
    <div className="collaborative-notes">
      <div className="collaborators">
        <h4>Active Collaborators ({collaborators.length})</h4>
        <div className="collaborator-list">
          {collaborators.map(collaborator => (
            <div key={collaborator.id} className="collaborator">
              <img src={collaborator.avatar} alt={collaborator.name} />
              <span>{collaborator.name}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="notes-section">
        <div className="add-note">
          <textarea
            value={currentNote}
            onChange={(e) => setCurrentNote(e.target.value)}
            placeholder="Add a note to share with your team..."
            className="note-input"
          />
          <button onClick={addNote} disabled={!currentNote.trim()}>
            Add Note
          </button>
        </div>

        <div className="notes-list">
          {notes.map(note => (
            <div key={note.id} className="note-item">
              <div className="note-header">
                <span className="note-author">{note.created_by_name}</span>
                <span className="note-time">
                  {formatSessionTime(note.session_offset)}
                </span>
              </div>
              <div className="note-content">{note.content}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
```

### Knowledge Base Implementation

#### Knowledge Management Service
```javascript
// services/knowledgeBaseService.js
class KnowledgeBaseService {
  constructor(knowledgeRepository, teamRepository, aiService) {
    this.knowledgeRepo = knowledgeRepository;
    this.teamRepo = teamRepository;
    this.ai = aiService;
  }

  async createKnowledgeEntry(teamId, userId, entryData) {
    // Validate team membership
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    if (!userRole) {
      throw new Error('User is not a team member');
    }

    // Create entry
    const entry = await this.knowledgeRepo.create({
      team_id: teamId,
      created_by: userId,
      title: entryData.title,
      content: encryptionService.encrypt(entryData.content),
      entry_type: entryData.entry_type || 'note',
      tags: entryData.tags || [],
      linked_sessions: entryData.linked_sessions || [],
      visibility: entryData.visibility || 'team',
      is_pinned: entryData.is_pinned || false
    });

    // Generate AI insights if content is substantial
    if (entryData.content.length > 500) {
      this.generateAIInsights(entry.id, entryData.content);
    }

    // Update search index
    await this.updateSearchIndex(entry);

    return entry;
  }

  async searchKnowledge(teamId, userId, query, filters = {}) {
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    if (!userRole) {
      throw new Error('User is not a team member');
    }

    // Build search query
    const searchQuery = `
      SELECT k.*, u.display_name as created_by_name,
             ts_rank(k.search_vector, to_tsquery(?)) as rank
      FROM knowledge_entries k
      JOIN users u ON k.created_by = u.id
      WHERE k.team_id = ?
      AND k.search_vector @@ to_tsquery(?)
      AND (k.visibility = 'team' OR k.created_by = ?)
      ${this.buildFilterClause(filters)}
      ORDER BY rank DESC, k.is_pinned DESC, k.updated_at DESC
      LIMIT 50
    `;

    const results = await this.knowledgeRepo.client.query(searchQuery, [
      query, teamId, query, userId
    ]);

    // Decrypt content for results
    return results.map(result => ({
      ...result,
      content: encryptionService.decrypt(result.content)
    }));
  }

  async generateAIInsights(entryId, content) {
    try {
      const insights = await this.ai.generateContent([
        `Analyze this sales knowledge entry and provide key insights, 
         related topics, and suggested tags. Content: ${content}`
      ]);

      await this.knowledgeRepo.update(entryId, {
        metadata: {
          ai_insights: insights.response.text(),
          generated_tags: this.extractTagsFromInsights(insights.response.text())
        }
      });
    } catch (error) {
      console.error('Failed to generate AI insights:', error);
    }
  }

  async extractKnowledgeFromSession(sessionId, teamId, userId) {
    // Get session with transcripts and AI messages
    const sessionData = await this.getSessionWithContent(sessionId, teamId);
    
    if (!sessionData) {
      throw new Error('Session not found');
    }

    // Use AI to extract key insights
    const extractionPrompt = `
      Extract valuable sales knowledge from this session:
      
      Transcripts: ${sessionData.transcripts.map(t => t.content).join(' ')}
      
      AI Responses: ${sessionData.ai_messages.map(m => m.response_text).join(' ')}
      
      Please identify:
      1. Key talking points
      2. Successful techniques used
      3. Client objections and responses
      4. Important insights or learnings
      5. Reusable templates or scripts
      
      Format as structured knowledge entries.
    `;

    const extraction = await this.ai.generateContent([extractionPrompt]);
    const extractedContent = extraction.response.text();

    // Create knowledge entry
    return await this.createKnowledgeEntry(teamId, userId, {
      title: `Insights from ${sessionData.title}`,
      content: extractedContent,
      entry_type: 'insight',
      linked_sessions: [sessionId],
      tags: ['auto-generated', 'session-insights'],
      metadata: {
        source: 'session',
        confidence_score: 0.8
      }
    });
  }

  async getPopularKnowledge(teamId, userId, limit = 10) {
    return await this.knowledgeRepo.client.query(`
      SELECT k.*, u.display_name as created_by_name,
             k.usage_count,
             COUNT(kv.id) as recent_views
      FROM knowledge_entries k
      JOIN users u ON k.created_by = u.id
      LEFT JOIN knowledge_views kv ON k.id = kv.entry_id 
        AND kv.viewed_at >= NOW() - INTERVAL '7 days'
      WHERE k.team_id = ?
      AND (k.visibility = 'team' OR k.created_by = ?)
      GROUP BY k.id, u.display_name
      ORDER BY k.usage_count DESC, recent_views DESC
      LIMIT ?
    `, [teamId, userId, limit]);
  }

  async trackKnowledgeUsage(entryId, userId) {
    // Increment usage count
    await this.knowledgeRepo.client.query(`
      UPDATE knowledge_entries 
      SET usage_count = usage_count + 1,
          last_accessed = NOW()
      WHERE id = ?
    `, [entryId]);

    // Log the view
    await this.knowledgeRepo.client.query(`
      INSERT INTO knowledge_views (entry_id, user_id, viewed_at)
      VALUES (?, ?, NOW())
    `, [entryId, userId]);
  }
}
```

#### Knowledge Search Component
```javascript
// components/KnowledgeSearch.tsx
import React, { useState, useEffect, useMemo } from 'react';
import { useDebounce } from '../hooks/useDebounce';

export default function KnowledgeSearch({ teamId, onSelectEntry }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState({
    entry_type: '',
    tags: [],
    created_by: ''
  });

  const debouncedQuery = useDebounce(query, 300);

  useEffect(() => {
    if (debouncedQuery.length >= 2) {
      searchKnowledge(debouncedQuery);
    } else {
      setResults([]);
    }
  }, [debouncedQuery, filters]);

  const searchKnowledge = async (searchQuery) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/v1/${teamId}/knowledge/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: searchQuery,
          filters: filters
        })
      });
      
      const data = await response.json();
      setResults(data);
    } catch (error) {
      console.error('Search failed:', error);
    } finally {
      setLoading(false);
    }
  };

  const highlightedResults = useMemo(() => {
    return results.map(result => ({
      ...result,
      highlightedContent: highlightSearchTerms(result.content, query)
    }));
  }, [results, query]);

  return (
    <div className="knowledge-search">
      <div className="search-input-container">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search team knowledge..."
          className="search-input"
        />
        {loading && <div className="search-loading">Searching...</div>}
      </div>

      <div className="search-filters">
        <select
          value={filters.entry_type}
          onChange={(e) => setFilters({ ...filters, entry_type: e.target.value })}
        >
          <option value="">All Types</option>
          <option value="note">Notes</option>
          <option value="template">Templates</option>
          <option value="procedure">Procedures</option>
          <option value="insight">Insights</option>
        </select>

        {/* Add more filter controls */}
      </div>

      <div className="search-results">
        {highlightedResults.map(result => (
          <div 
            key={result.id} 
            className="search-result"
            onClick={() => onSelectEntry(result)}
          >
            <div className="result-header">
              <h4 className="result-title">{result.title}</h4>
              <div className="result-meta">
                <span className="result-type">{result.entry_type}</span>
                <span className="result-author">by {result.created_by_name}</span>
                <span className="result-date">
                  {formatRelativeTime(result.updated_at)}
                </span>
              </div>
            </div>
            
            <div className="result-content">
              <div 
                dangerouslySetInnerHTML={{ 
                  __html: result.highlightedContent.substring(0, 300) + '...' 
                }}
              />
            </div>
            
            <div className="result-tags">
              {result.tags.map(tag => (
                <span key={tag} className="tag">{tag}</span>
              ))}
            </div>
          </div>
        ))}
        
        {results.length === 0 && query.length >= 2 && !loading && (
          <div className="no-results">
            No knowledge entries found for "{query}"
          </div>
        )}
      </div>
    </div>
  );
}

function highlightSearchTerms(content, query) {
  const terms = query.split(' ').filter(term => term.length > 1);
  let highlightedContent = content;
  
  terms.forEach(term => {
    const regex = new RegExp(`(${term})`, 'gi');
    highlightedContent = highlightedContent.replace(
      regex, 
      '<mark>$1</mark>'
    );
  });
  
  return highlightedContent;
}
```

### Team Provider Sharing

#### Shared Provider Management
```javascript
// components/TeamProviderManager.tsx
export default function TeamProviderManager({ teamId, userRole }) {
  const [providers, setProviders] = useState([]);
  const [usage, setUsage] = useState({});
  const [showCreateForm, setShowCreateForm] = useState(false);

  useEffect(() => {
    loadProviders();
    loadUsageStats();
  }, [teamId]);

  const loadProviders = async () => {
    const response = await fetch(`/api/v1/${teamId}/providers`);
    const data = await response.json();
    setProviders(data);
  };

  const loadUsageStats = async () => {
    const response = await fetch(`/api/v1/${teamId}/providers/usage`);
    const data = await response.json();
    setUsage(data);
  };

  const shareProvider = async (providerId, isShared) => {
    await fetch(`/api/v1/${teamId}/providers/${providerId}/share`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_shared: isShared })
    });
    
    loadProviders();
  };

  return (
    <div className="team-provider-manager">
      <div className="provider-header">
        <h2>Team AI Providers</h2>
        {userRole !== 'viewer' && (
          <button 
            onClick={() => setShowCreateForm(true)}
            className="create-provider-btn"
          >
            Add Custom Provider
          </button>
        )}
      </div>

      <div className="providers-grid">
        {providers.map(provider => (
          <div key={provider.id} className="provider-card">
            <div className="provider-info">
              <h3>{provider.name}</h3>
              <span className="provider-type">{provider.provider_type}</span>
              <div className="provider-status">
                <span className={`status ${provider.health_status}`}>
                  {provider.health_status}
                </span>
              </div>
            </div>

            <div className="provider-usage">
              <div className="usage-metric">
                <span className="label">Requests (24h)</span>
                <span className="value">{usage[provider.id]?.requests || 0}</span>
              </div>
              <div className="usage-metric">
                <span className="label">Avg Response</span>
                <span className="value">
                  {usage[provider.id]?.avg_response_time || 0}ms
                </span>
              </div>
            </div>

            <div className="provider-sharing">
              <label className="sharing-toggle">
                <input
                  type="checkbox"
                  checked={provider.is_shared}
                  onChange={(e) => shareProvider(provider.id, e.target.checked)}
                  disabled={userRole === 'viewer' && provider.created_by !== userId}
                />
                Share with team
              </label>
            </div>

            <div className="provider-actions">
              <button className="test-btn">Test Connection</button>
              <button className="configure-btn">Configure</button>
            </div>
          </div>
        ))}
      </div>

      {showCreateForm && (
        <Modal onClose={() => setShowCreateForm(false)}>
          <ProviderConfigForm
            teamId={teamId}
            onSubmit={async (config) => {
              await createProvider(config);
              setShowCreateForm(false);
              loadProviders();
            }}
          />
        </Modal>
      )}
    </div>
  );
}
```

## Team Onboarding and Setup

### Team Creation Wizard
```javascript
// components/TeamCreationWizard.tsx
export default function TeamCreationWizard({ onComplete }) {
  const [step, setStep] = useState(1);
  const [teamData, setTeamData] = useState({
    name: '',
    settings: {
      session_sharing_default: 'private',
      ai_provider_sharing: true,
      knowledge_base_enabled: true,
      real_time_collaboration: true
    },
    initial_members: []
  });

  const steps = [
    { title: 'Team Details', component: TeamDetailsStep },
    { title: 'Team Settings', component: TeamSettingsStep },
    { title: 'Invite Members', component: InviteMembersStep },
    { title: 'Setup Providers', component: SetupProvidersStep }
  ];

  const createTeam = async () => {
    try {
      const response = await fetch('/api/v1/teams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(teamData)
      });
      
      const team = await response.json();
      onComplete(team);
    } catch (error) {
      console.error('Team creation failed:', error);
    }
  };

  return (
    <div className="team-creation-wizard">
      <div className="wizard-header">
        <h2>Create Your Team</h2>
        <div className="progress-bar">
          {steps.map((s, i) => (
            <div 
              key={i} 
              className={`step ${i + 1 === step ? 'active' : ''} ${i + 1 < step ? 'completed' : ''}`}
            >
              {s.title}
            </div>
          ))}
        </div>
      </div>

      <div className="wizard-content">
        {React.createElement(steps[step - 1].component, {
          data: teamData,
          onChange: setTeamData,
          onNext: () => setStep(step + 1),
          onPrev: () => setStep(step - 1),
          onComplete: createTeam,
          isLastStep: step === steps.length
        })}
      </div>
    </div>
  );
}
```

## Performance and Scalability Considerations

### Caching Strategy for Team Features
```javascript
// services/teamCacheService.js
class TeamCacheService {
  constructor(redisClient) {
    this.redis = redisClient;
    this.ttl = {
      team_info: 3600, // 1 hour
      member_permissions: 1800, // 30 minutes
      knowledge_search: 300, // 5 minutes
      provider_status: 300 // 5 minutes
    };
  }

  async cacheTeamInfo(teamId, teamData) {
    await this.redis.setex(
      `team:${teamId}`, 
      this.ttl.team_info, 
      JSON.stringify(teamData)
    );
  }

  async getCachedTeamInfo(teamId) {
    const cached = await this.redis.get(`team:${teamId}`);
    return cached ? JSON.parse(cached) : null;
  }

  async cacheMemberPermissions(teamId, userId, permissions) {
    await this.redis.setex(
      `permissions:${teamId}:${userId}`,
      this.ttl.member_permissions,
      JSON.stringify(permissions)
    );
  }

  async invalidateTeamCache(teamId) {
    const pattern = `team:${teamId}*`;
    const keys = await this.redis.keys(pattern);
    if (keys.length > 0) {
      await this.redis.del(...keys);
    }
  }
}
```

### Database Optimization for Team Queries
```sql
-- Optimized indexes for team features
CREATE INDEX CONCURRENTLY idx_sessions_team_visibility ON sessions(team_id, visibility, created_at);
CREATE INDEX CONCURRENTLY idx_knowledge_team_search ON knowledge_entries USING GIN(team_id, search_vector);
CREATE INDEX CONCURRENTLY idx_team_members_user_role ON team_members(user_id, team_id, role);
CREATE INDEX CONCURRENTLY idx_provider_usage_team_date ON provider_usage_logs(provider_id, created_at) 
  WHERE created_at >= NOW() - INTERVAL '30 days';

-- Partitioning for large usage logs
CREATE TABLE provider_usage_logs_y2025m01 PARTITION OF provider_usage_logs
  FOR VALUES FROM ('2025-01-01') TO ('2025-02-01');

-- Materialized view for team analytics
CREATE MATERIALIZED VIEW team_daily_stats AS
SELECT 
  s.team_id,
  DATE(s.created_at) as date,
  COUNT(DISTINCT s.id) as sessions_count,
  COUNT(DISTINCT s.created_by) as active_users,
  COUNT(DISTINCT t.id) as transcripts_count,
  COUNT(DISTINCT a.id) as ai_messages_count
FROM sessions s
LEFT JOIN transcripts t ON s.id = t.session_id
LEFT JOIN ai_messages a ON s.id = a.session_id
WHERE s.created_at >= NOW() - INTERVAL '90 days'
GROUP BY s.team_id, DATE(s.created_at);

CREATE UNIQUE INDEX idx_team_daily_stats ON team_daily_stats(team_id, date);
```

---

**Document Version**: 1.0  
**Last Updated**: 2025-08-14  
**Implementation Timeline**: Week 5-6 of migration plan