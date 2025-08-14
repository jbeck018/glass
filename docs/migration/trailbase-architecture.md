# TrailBase Architecture Design for Glass

## Overview

This document defines the comprehensive architecture design for migrating Glass from Firebase/SQLite to TrailBase, focusing on team collaboration features, real-time performance, and custom AI provider support.

## Architecture Principles

### Core Design Principles
1. **Single Source of Truth**: TrailBase replaces both Firebase and SQLite
2. **Real-time First**: Sub-100ms performance for live sales call features
3. **Team-Centric**: Built-in multi-tenancy and team collaboration
4. **Provider Agnostic**: Flexible AI provider integration architecture
5. **Security by Design**: End-to-end encryption and team-based access controls

### Performance Requirements
- **Latency**: <50ms for database operations
- **Throughput**: 1000+ concurrent real-time sessions
- **Availability**: 99.9% uptime with automatic failover
- **Scalability**: Horizontal scaling for team growth

## Database Schema Design

### Core Tables

#### Teams Table
```sql
CREATE TABLE teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    created_by UUID NOT NULL,
    billing_plan VARCHAR(50) DEFAULT 'starter',
    settings JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_teams_slug ON teams(slug);
CREATE INDEX idx_teams_created_by ON teams(created_by);
```

#### Team Members Table
```sql
CREATE TABLE team_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL DEFAULT 'member', -- admin, member, viewer
    permissions JSONB DEFAULT '{}',
    joined_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(team_id, user_id)
);

CREATE INDEX idx_team_members_team_id ON team_members(team_id);
CREATE INDEX idx_team_members_user_id ON team_members(user_id);
```

#### Users Table (Enhanced)
```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    display_name VARCHAR(255),
    avatar_url VARCHAR(500),
    default_team_id UUID REFERENCES teams(id),
    preferences JSONB DEFAULT '{}',
    encryption_key_hash VARCHAR(255), -- For client-side encryption
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_default_team ON users(default_team_id);
```

#### Sessions Table (Migrated from Firebase)
```sql
CREATE TABLE sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(500) NOT NULL, -- Encrypted
    session_type VARCHAR(50) DEFAULT 'ask', -- ask, listen
    participants UUID[] DEFAULT '{}', -- Array of user IDs who can access
    visibility VARCHAR(50) DEFAULT 'private', -- private, team, shared
    metadata JSONB DEFAULT '{}',
    started_at TIMESTAMP DEFAULT NOW(),
    ended_at TIMESTAMP,
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_sessions_team_id ON sessions(team_id);
CREATE INDEX idx_sessions_created_by ON sessions(created_by);
CREATE INDEX idx_sessions_started_at ON sessions(started_at);
CREATE INDEX idx_sessions_type ON sessions(session_type);
```

#### Transcripts Table
```sql
CREATE TABLE transcripts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    speaker_id VARCHAR(100), -- user, system, or participant identifier
    content TEXT NOT NULL, -- Encrypted
    confidence DECIMAL(3,2),
    timestamp_offset INTEGER, -- Milliseconds from session start
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_transcripts_session_id ON transcripts(session_id);
CREATE INDEX idx_transcripts_timestamp ON transcripts(timestamp_offset);
```

#### AI Messages Table
```sql
CREATE TABLE ai_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    provider_id UUID NOT NULL REFERENCES ai_providers(id),
    prompt_text TEXT NOT NULL, -- Encrypted
    response_text TEXT NOT NULL, -- Encrypted
    model_used VARCHAR(100),
    tokens_used INTEGER,
    processing_time_ms INTEGER,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_ai_messages_session_id ON ai_messages(session_id);
CREATE INDEX idx_ai_messages_provider_id ON ai_messages(provider_id);
```

#### AI Providers Table (New)
```sql
CREATE TABLE ai_providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id UUID REFERENCES teams(id) ON DELETE CASCADE,
    created_by UUID NOT NULL REFERENCES users(id),
    name VARCHAR(255) NOT NULL,
    provider_type VARCHAR(50) NOT NULL, -- openai, anthropic, gemini, ollama, custom
    base_url VARCHAR(500), -- For custom providers
    api_key_encrypted TEXT, -- Encrypted API key
    model_config JSONB DEFAULT '{}', -- Model settings, parameters
    is_active BOOLEAN DEFAULT true,
    is_shared BOOLEAN DEFAULT false, -- Available to team members
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_ai_providers_team_id ON ai_providers(team_id);
CREATE INDEX idx_ai_providers_type ON ai_providers(provider_type);
```

#### Presets Table (Migrated from SQLite)
```sql
CREATE TABLE presets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id UUID REFERENCES teams(id) ON DELETE CASCADE,
    created_by UUID NOT NULL REFERENCES users(id),
    title VARCHAR(255) NOT NULL,
    prompt TEXT NOT NULL, -- Encrypted
    is_default BOOLEAN DEFAULT false,
    is_shared BOOLEAN DEFAULT false,
    tags VARCHAR(255)[], -- For categorization
    usage_count INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_presets_team_id ON presets(team_id);
CREATE INDEX idx_presets_created_by ON presets(created_by);
CREATE INDEX idx_presets_tags ON presets USING GIN(tags);
```

#### Knowledge Base Table (New)
```sql
CREATE TABLE knowledge_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    created_by UUID NOT NULL REFERENCES users(id),
    title VARCHAR(500) NOT NULL,
    content TEXT NOT NULL, -- Encrypted
    entry_type VARCHAR(50) DEFAULT 'note', -- note, template, procedure
    tags VARCHAR(255)[],
    linked_sessions UUID[], -- Sessions this entry references
    search_vector TSVECTOR, -- Full-text search
    is_pinned BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_knowledge_team_id ON knowledge_entries(team_id);
CREATE INDEX idx_knowledge_search ON knowledge_entries USING GIN(search_vector);
CREATE INDEX idx_knowledge_tags ON knowledge_entries USING GIN(tags);
```

## API Architecture

### RESTful API Structure

#### Base URL Structure
```
/api/v1/
├── teams/
├── sessions/
├── transcripts/
├── ai-messages/
├── ai-providers/
├── presets/
├── knowledge/
└── users/
```

#### Authentication & Authorization
```javascript
// JWT-based authentication with team context
{
  "sub": "user_uuid",
  "team_id": "current_team_uuid",
  "role": "admin|member|viewer",
  "permissions": ["read:sessions", "write:knowledge", ...]
}
```

### Real-time WebSocket Architecture

#### WebSocket Endpoint Structure
```
wss://api.glass.com/v1/realtime/
├── sessions/{session_id}/transcription
├── sessions/{session_id}/ai-responses
├── teams/{team_id}/notifications
└── teams/{team_id}/presence
```

#### Real-time Message Format
```json
{
  "type": "transcript_chunk",
  "session_id": "uuid",
  "data": {
    "speaker_id": "user_123",
    "content": "encrypted_content",
    "confidence": 0.95,
    "timestamp_offset": 1234
  },
  "timestamp": "2025-08-14T10:30:00Z"
}
```

## Service Layer Architecture

### Core Services

#### Session Service
```javascript
class SessionService {
  async createSession(teamId, userId, type = 'ask') {
    // Create new session with team context
  }
  
  async getTeamSessions(teamId, userId, filters = {}) {
    // Get sessions based on user permissions
  }
  
  async shareSession(sessionId, userIds, permissions = {}) {
    // Share session with specific team members
  }
  
  async addTranscript(sessionId, transcriptData) {
    // Real-time transcript addition with encryption
  }
}
```

#### AI Provider Service
```javascript
class AIProviderService {
  async registerCustomProvider(teamId, providerConfig) {
    // Register custom AI provider with base_url
  }
  
  async validateProvider(providerId) {
    // Health check and API validation
  }
  
  async getAvailableProviders(teamId, userId) {
    // Get providers based on team and user permissions
  }
  
  async processRequest(providerId, prompt, options = {}) {
    // Route request to appropriate provider
  }
}
```

#### Team Service
```javascript
class TeamService {
  async createTeam(name, createdBy) {
    // Create new team with default settings
  }
  
  async inviteMembers(teamId, emails, role = 'member') {
    // Send team invitations
  }
  
  async updateMemberRole(teamId, userId, newRole) {
    // Update team member permissions
  }
  
  async getTeamAnalytics(teamId, dateRange) {
    // Team usage and performance metrics
  }
}
```

#### Knowledge Service
```javascript
class KnowledgeService {
  async createEntry(teamId, userId, entryData) {
    // Create knowledge base entry
  }
  
  async searchKnowledge(teamId, query, filters = {}) {
    // Full-text search with permissions
  }
  
  async linkToSession(entryId, sessionId) {
    // Link knowledge entry to session
  }
  
  async getTeamKnowledge(teamId, userId, pagination) {
    // Get team knowledge with access controls
  }
}
```

## Integration Layer

### Repository Pattern for TrailBase

#### Base Repository
```javascript
class BaseRepository {
  constructor(tableName, trailbaseClient) {
    this.tableName = tableName;
    this.client = trailbaseClient;
  }
  
  async findById(id, teamId = null) {
    // Team-scoped record retrieval
  }
  
  async create(data, teamId) {
    // Team-scoped record creation with encryption
  }
  
  async update(id, data, teamId) {
    // Team-scoped updates with validation
  }
  
  async delete(id, teamId) {
    // Soft delete with audit trail
  }
}
```

#### Session Repository Implementation
```javascript
class SessionRepository extends BaseRepository {
  constructor(trailbaseClient) {
    super('sessions', trailbaseClient);
  }
  
  async getActiveByTeam(teamId, userId) {
    const query = `
      SELECT s.* FROM sessions s
      JOIN team_members tm ON s.team_id = tm.team_id
      WHERE s.team_id = ? AND tm.user_id = ? 
      AND s.ended_at IS NULL
      AND (s.visibility = 'team' OR s.created_by = ? OR ? = ANY(s.participants))
    `;
    return this.client.query(query, [teamId, userId, userId, userId]);
  }
  
  async shareWithTeamMembers(sessionId, userIds) {
    // Update session participants list
  }
}
```

### Custom AI Provider Integration

#### Provider Factory with Custom Support
```javascript
class EnhancedAIProviderFactory {
  static async createProvider(providerConfig) {
    const { provider_type, base_url, api_key_encrypted, model_config } = providerConfig;
    
    switch (provider_type) {
      case 'custom':
        return this.createCustomProvider(base_url, api_key_encrypted, model_config);
      case 'openai':
        return this.createOpenAIProvider(api_key_encrypted, model_config);
      // ... other providers
    }
  }
  
  static createCustomProvider(baseUrl, encryptedApiKey, modelConfig) {
    return new CustomAIProvider({
      baseUrl,
      apiKey: decrypt(encryptedApiKey),
      models: modelConfig.models || [],
      endpoints: modelConfig.endpoints || {},
      headers: modelConfig.headers || {},
      timeout: modelConfig.timeout || 30000
    });
  }
}
```

#### Custom Provider Implementation
```javascript
class CustomAIProvider {
  constructor(config) {
    this.baseUrl = config.baseUrl;
    this.apiKey = config.apiKey;
    this.models = config.models;
    this.endpoints = config.endpoints;
  }
  
  async generateContent(prompt, options = {}) {
    const endpoint = this.endpoints.chat || '/v1/chat/completions';
    const url = `${this.baseUrl}${endpoint}`;
    
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
        ...this.config.headers
      },
      body: JSON.stringify({
        model: options.model || this.models[0],
        messages: prompt,
        ...options
      })
    });
    
    return this.parseResponse(response);
  }
  
  async validateConnection() {
    // Health check implementation
    const healthEndpoint = this.endpoints.health || '/v1/models';
    // ... validation logic
  }
}
```

## Performance Optimization

### Caching Strategy

#### Redis Cache Layer
```javascript
class CacheService {
  constructor(redisClient) {
    this.redis = redisClient;
  }
  
  // Hot session data caching
  async cacheActiveSession(sessionId, sessionData) {
    await this.redis.setex(`session:${sessionId}`, 3600, JSON.stringify(sessionData));
  }
  
  // Team member permissions caching
  async cacheTeamPermissions(teamId, userId, permissions) {
    await this.redis.setex(`permissions:${teamId}:${userId}`, 1800, JSON.stringify(permissions));
  }
  
  // AI provider response caching for similar queries
  async cacheAIResponse(queryHash, response) {
    await this.redis.setex(`ai:${queryHash}`, 300, JSON.stringify(response));
  }
}
```

#### Database Connection Pooling
```javascript
const trailbaseConfig = {
  host: process.env.TRAILBASE_HOST,
  database: process.env.TRAILBASE_DB,
  pool: {
    min: 10,
    max: 100,
    idle: 30000,
    acquire: 60000
  },
  logging: false, // Disable in production
  benchmark: true
};
```

### Real-time Optimization

#### WebSocket Connection Management
```javascript
class RealtimeManager {
  constructor() {
    this.connections = new Map(); // sessionId -> Set of WebSocket connections
    this.userSessions = new Map(); // userId -> Set of sessionIds
  }
  
  async joinSession(ws, sessionId, userId, teamId) {
    // Validate permissions before joining
    const hasAccess = await this.validateSessionAccess(sessionId, userId, teamId);
    if (!hasAccess) throw new Error('Access denied');
    
    // Add to connection pools
    this.addConnection(sessionId, ws);
    this.trackUserSession(userId, sessionId);
  }
  
  async broadcastToSession(sessionId, message) {
    const connections = this.connections.get(sessionId);
    if (connections) {
      connections.forEach(ws => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(message));
        }
      });
    }
  }
}
```

## Security Architecture

### Encryption Strategy

#### Client-side Encryption
```javascript
class ClientEncryption {
  constructor(userKey) {
    this.key = userKey; // Derived from user password
  }
  
  encryptSensitiveData(data) {
    // Encrypt titles, prompts, transcripts, and AI responses
    return encrypt(JSON.stringify(data), this.key);
  }
  
  decryptSensitiveData(encryptedData) {
    return JSON.parse(decrypt(encryptedData, this.key));
  }
}
```

#### Team-based Access Control
```javascript
class TeamAccessControl {
  static async validateAccess(userId, teamId, resource, action) {
    const member = await TeamMemberRepository.findByUserAndTeam(userId, teamId);
    if (!member) return false;
    
    const permissions = this.getRolePermissions(member.role);
    return permissions.includes(`${action}:${resource}`);
  }
  
  static getRolePermissions(role) {
    const rolePermissions = {
      admin: ['*:*'], // All permissions
      member: ['read:sessions', 'write:sessions', 'read:knowledge', 'write:knowledge'],
      viewer: ['read:sessions', 'read:knowledge']
    };
    return rolePermissions[role] || [];
  }
}
```

## Monitoring and Observability

### Performance Metrics
```javascript
class PerformanceMonitor {
  static trackDatabaseQuery(query, duration) {
    metrics.histogram('db_query_duration', duration, {
      query_type: this.categorizeQuery(query)
    });
  }
  
  static trackAIProviderResponse(providerId, duration, tokens) {
    metrics.histogram('ai_response_duration', duration, {
      provider: providerId
    });
    metrics.counter('ai_tokens_used', tokens, {
      provider: providerId
    });
  }
  
  static trackRealtimeLatency(sessionId, latency) {
    metrics.histogram('realtime_latency', latency, {
      session_type: 'transcription'
    });
  }
}
```

### Health Check Endpoints
```javascript
app.get('/health', async (req, res) => {
  const checks = await Promise.allSettled([
    checkDatabase(),
    checkRedis(),
    checkAIProviders(),
    checkWebSocketConnections()
  ]);
  
  const status = checks.every(check => check.status === 'fulfilled') ? 'healthy' : 'degraded';
  res.json({ status, checks });
});
```

## Deployment Architecture

### Container Configuration
```dockerfile
# TrailBase API Service
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3000
CMD ["node", "src/index.js"]
```

### Kubernetes Deployment
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: glass-api
spec:
  replicas: 3
  selector:
    matchLabels:
      app: glass-api
  template:
    metadata:
      labels:
        app: glass-api
    spec:
      containers:
      - name: glass-api
        image: glass-api:latest
        ports:
        - containerPort: 3000
        env:
        - name: TRAILBASE_URL
          valueFrom:
            secretKeyRef:
              name: trailbase-config
              key: url
```

## Migration Compatibility

### Backward Compatibility Layer
```javascript
class LegacyAPIAdapter {
  // Maintain Firebase-style API responses during transition
  static adaptSessionResponse(trailbaseSession) {
    return {
      id: trailbaseSession.id,
      uid: trailbaseSession.created_by,
      title: trailbaseSession.title,
      session_type: trailbaseSession.session_type,
      started_at: { seconds: trailbaseSession.started_at.getTime() / 1000 },
      // ... other field mappings
    };
  }
}
```

---

**Document Version**: 1.0  
**Last Updated**: 2025-08-14  
**Review Schedule**: Weekly during development phases