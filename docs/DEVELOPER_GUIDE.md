# MindStream Glass Developer Guide

*Comprehensive technical documentation for team features, architecture, and integration development*

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Team Services Framework](#team-services-framework)
3. [Database Schema & Models](#database-schema--models)
4. [IPC Bridge System](#ipc-bridge-system)
5. [Real-Time WebSocket Architecture](#real-time-websocket-architecture)
6. [UI Component Framework](#ui-component-framework)
7. [API Integration Development](#api-integration-development)
8. [Testing Framework](#testing-framework)
9. [Performance Optimization](#performance-optimization)
10. [Deployment & Scaling](#deployment--scaling)

---

## Architecture Overview

### System Architecture

```mermaid
graph TB
    subgraph "Electron Main Process"
        A[App Lifecycle] --> B[Team Services]
        B --> C[IPC Bridges]
        C --> D[WebSocket Server]
        B --> E[TrailBase Client]
    end
    
    subgraph "Renderer Process"
        F[Team UI Components] --> G[IPC Handlers]
        G --> H[State Management]
        H --> I[Component Framework]
    end
    
    subgraph "Backend Services"
        J[TrailBase Database] --> K[Multi-Tenant Data]
        L[Firebase Auth] --> M[User Context]
        N[WebSocket Rooms] --> O[Real-Time Events]
    end
    
    A -.-> F
    E --> J
    M --> B
    D --> N
```

### Core Design Principles

#### 1. Service-Oriented Architecture
```javascript
// Service layer abstraction
const ServiceLayer = {
    // Business logic encapsulation
    TeamService: require('./teamService'),
    CollaborationService: require('./collaborationService'),
    AnalyticsService: require('./analyticsService'),
    PermissionService: require('./permissionService'),
    
    // Cross-cutting concerns
    CachingService: require('./cachingService'),
    EventBus: require('./eventBus'),
    LoggingService: require('./loggingService')
};
```

#### 2. Repository Pattern
```javascript
// Data access abstraction
class TeamRepository {
    constructor(dataSource = 'trailbase') {
        this.adapter = RepositoryFactory.create(dataSource);
    }
    
    async create(teamData, userId) {
        const team = await this.adapter.create('teams', {
            ...teamData,
            owner_id: userId,
            created_at: Date.now()
        });
        
        // Trigger events
        this.eventBus.emit('team:created', { team, userId });
        return team;
    }
}
```

#### 3. Event-Driven Communication
```javascript
// Event bus for loose coupling
class TeamEventBus extends EventEmitter {
    constructor() {
        super();
        this.setupEventHandlers();
    }
    
    setupEventHandlers() {
        this.on('team:created', this.handleTeamCreated.bind(this));
        this.on('member:joined', this.handleMemberJoined.bind(this));
        this.on('session:shared', this.handleSessionShared.bind(this));
    }
    
    async handleTeamCreated({ team, userId }) {
        // Update analytics
        await this.analyticsService.trackEvent('team_created', {
            team_id: team.id,
            user_id: userId
        });
        
        // Send notifications
        await this.notificationService.sendWelcome(userId, team);
    }
}
```

### Technology Stack

| Layer | Technology | Purpose |
|-------|------------|---------|
| **Frontend** | Lit Elements, TypeScript | Team UI components |
| **Desktop App** | Electron, Node.js | Main application framework |
| **Database** | TrailBase (SQLite) | Primary data storage |
| **Authentication** | Firebase Auth | User authentication |
| **Real-Time** | WebSocket (ws) | Live collaboration |
| **State Management** | Custom Event-Based | Team context management |
| **Testing** | Jest, Playwright | Unit and E2E testing |
| **Build** | esbuild, npm scripts | Development tooling |

---

## Team Services Framework

### Service Initialization

#### Global Service Registry
```javascript
// src/index.js - Service initialization
async function initializeTeamServices() {
    console.log('[Main] Initializing team services...');
    
    try {
        // Initialize services with dependency injection
        const services = await getTeamServices({
            sessionRepository: sessionRepo,
            userService: userSvc,
            emailService: emailSvc,
            encryptionService: encryptionSvc
        });
        
        // Make services globally available
        global.teamServices = services;
        global.teamContextService = new TeamContextService(services);
        
        // Initialize WebSocket server for real-time features
        const wsPort = await initializeWebSocketServer(services);
        console.log(`[Main] WebSocket server started on port ${wsPort}`);
        
        return services;
    } catch (error) {
        console.error('[Main] Failed to initialize team services:', error);
        throw error;
    }
}
```

#### Service Factory Pattern
```javascript
// src/features/team/services/index.js
const serviceCache = new Map();

async function getTeamServices(dependencies = {}) {
    const cacheKey = JSON.stringify(Object.keys(dependencies));
    
    if (serviceCache.has(cacheKey)) {
        return serviceCache.get(cacheKey);
    }
    
    // Initialize repositories
    const teamRepository = new TeamRepository();
    const collaborationRepository = new CollaborationRepository();
    
    // Create services with dependency injection
    const services = {
        teamService: new TeamService({
            teamRepository,
            userService: dependencies.userService,
            emailService: dependencies.emailService
        }),
        
        collaborationService: new TeamCollaborationService({
            collaborationRepository,
            sessionRepository: dependencies.sessionRepository,
            teamRepository
        }),
        
        analyticsService: new TeamAnalyticsService({
            teamRepository,
            activityRepository: new ActivityRepository()
        }),
        
        permissionService: new TeamPermissionService({
            teamRepository,
            permissionRepository: new PermissionRepository()
        }),
        
        webSocketService: new TeamWebSocketService({
            permissionService: null // Will be set after creation
        })
    };
    
    // Set circular dependencies
    services.webSocketService.permissionService = services.permissionService;
    
    serviceCache.set(cacheKey, services);
    return services;
}
```

### Service Interface Design

#### Base Service Contract
```typescript
interface ITeamService {
    // Core operations
    createTeam(teamData: TeamCreationData, userId: string): Promise<TeamResult>;
    getTeam(teamId: string, userId: string): Promise<Team>;
    updateTeam(teamId: string, updates: TeamUpdates, userId: string): Promise<Team>;
    deleteTeam(teamId: string, userId: string): Promise<void>;
    
    // Member management
    inviteMember(teamId: string, email: string, role: string, inviterId: string): Promise<Invitation>;
    removeMember(teamId: string, memberId: string, adminId: string): Promise<void>;
    updateMemberRole(teamId: string, memberId: string, role: string, adminId: string): Promise<void>;
    
    // Utility methods
    getUserTeams(userId: string): Promise<Team[]>;
    getTeamStatistics(teamId: string): Promise<TeamStats>;
    searchTeams(query: string, filters: SearchFilters, userId: string): Promise<Team[]>;
}
```

#### Service Implementation
```javascript
class TeamService {
    constructor({ teamRepository, userService, emailService, eventBus }) {
        this.teamRepository = teamRepository;
        this.userService = userService;
        this.emailService = emailService;
        this.eventBus = eventBus;
        this.cache = new LRUCache({ max: 1000, ttl: 300000 }); // 5-minute cache
    }
    
    async createTeam(teamData, userId) {
        // Validate input
        const validation = this.validateTeamData(teamData);
        if (!validation.isValid) {
            throw new ValidationError(validation.errors);
        }
        
        // Check user permissions
        const user = await this.userService.getUser(userId);
        if (!user) {
            throw new AuthenticationError('User not found');
        }
        
        // Create team with transaction
        const team = await this.teamRepository.createWithTransaction(async (tx) => {
            // Create team record
            const newTeam = await tx.create('teams', {
                ...teamData,
                id: generateTeamId(),
                owner_id: userId,
                created_at: Date.now(),
                status: 'active'
            });
            
            // Add owner as admin member
            await tx.create('team_members', {
                team_id: newTeam.id,
                user_id: userId,
                role: 'owner',
                joined_at: Date.now(),
                status: 'active'
            });
            
            // Initialize team settings
            await tx.create('team_settings', {
                team_id: newTeam.id,
                settings: JSON.stringify(DEFAULT_TEAM_SETTINGS)
            });
            
            return newTeam;
        });
        
        // Clear relevant caches
        this.cache.delete(`user_teams:${userId}`);
        
        // Emit events
        this.eventBus.emit('team:created', { team, userId });
        
        return {
            success: true,
            team: team,
            membership: {
                role: 'owner',
                permissions: ['all']
            }
        };
    }
    
    async inviteMember(teamId, email, role = 'member', inviterId) {
        // Validate permissions
        const canInvite = await this.permissionService.hasPermission(
            teamId, inviterId, 'members', 'invite'
        );
        
        if (!canInvite) {
            throw new PermissionError('Insufficient permissions to invite members');
        }
        
        // Check if already member or invited
        const existingMember = await this.teamRepository.findMember(teamId, { email });
        if (existingMember) {
            throw new ConflictError('User is already a team member');
        }
        
        const existingInvitation = await this.teamRepository.findInvitation(teamId, email);
        if (existingInvitation && existingInvitation.status === 'pending') {
            throw new ConflictError('Invitation already sent to this email');
        }
        
        // Create invitation
        const invitation = await this.teamRepository.createInvitation({
            id: generateInvitationId(),
            team_id: teamId,
            email: email,
            role: role,
            invited_by: inviterId,
            invited_at: Date.now(),
            expires_at: Date.now() + (7 * 24 * 60 * 60 * 1000), // 7 days
            status: 'pending'
        });
        
        // Send invitation email
        try {
            await this.emailService.sendTeamInvitation({
                to: email,
                team: await this.getTeam(teamId, inviterId),
                inviter: await this.userService.getUser(inviterId),
                invitation: invitation
            });
        } catch (emailError) {
            console.error('Failed to send invitation email:', emailError);
            // Don't fail the invitation creation, just log the error
        }
        
        // Emit event
        this.eventBus.emit('member:invited', { teamId, email, role, inviterId });
        
        return invitation;
    }
}
```

---

## Database Schema & Models

### TrailBase Schema Definition

#### Core Team Tables
```sql
-- teams table
CREATE TABLE teams (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    owner_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    status TEXT DEFAULT 'active',
    settings TEXT, -- JSON
    metadata TEXT, -- JSON for custom fields
    FOREIGN KEY (owner_id) REFERENCES users(uid)
);

-- team_members table
CREATE TABLE team_members (
    id TEXT PRIMARY KEY,
    team_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    joined_at INTEGER NOT NULL,
    last_active_at INTEGER,
    status TEXT DEFAULT 'active',
    permissions TEXT, -- JSON for custom permissions
    metadata TEXT, -- JSON for custom member fields
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(uid),
    UNIQUE(team_id, user_id)
);

-- team_invitations table
CREATE TABLE team_invitations (
    id TEXT PRIMARY KEY,
    team_id TEXT NOT NULL,
    email TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    invited_by TEXT NOT NULL,
    invited_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    accepted_at INTEGER,
    rejected_at INTEGER,
    status TEXT DEFAULT 'pending',
    message TEXT,
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (invited_by) REFERENCES users(uid)
);
```

#### Collaboration Tables
```sql
-- session_collaborations table
CREATE TABLE session_collaborations (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    team_id TEXT NOT NULL,
    owner_id TEXT NOT NULL,
    shared_at INTEGER NOT NULL,
    status TEXT DEFAULT 'active',
    permissions TEXT, -- JSON for collaboration permissions
    metadata TEXT, -- JSON for collaboration settings
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (owner_id) REFERENCES users(uid)
);

-- collaboration_participants table
CREATE TABLE collaboration_participants (
    id TEXT PRIMARY KEY,
    collaboration_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    joined_at INTEGER NOT NULL,
    left_at INTEGER,
    role TEXT DEFAULT 'participant', -- presenter, participant, observer
    permissions TEXT, -- JSON for participant permissions
    status TEXT DEFAULT 'active',
    FOREIGN KEY (collaboration_id) REFERENCES session_collaborations(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(uid),
    UNIQUE(collaboration_id, user_id)
);

-- session_annotations table
CREATE TABLE session_annotations (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    collaboration_id TEXT,
    user_id TEXT NOT NULL,
    content TEXT NOT NULL,
    timestamp_offset INTEGER NOT NULL, -- milliseconds into session
    annotation_type TEXT DEFAULT 'note', -- note, highlight, bookmark, action_item
    tags TEXT, -- JSON array of tags
    created_at INTEGER NOT NULL,
    updated_at INTEGER,
    metadata TEXT, -- JSON for additional annotation data
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
    FOREIGN KEY (collaboration_id) REFERENCES session_collaborations(id) ON DELETE SET NULL,
    FOREIGN KEY (user_id) REFERENCES users(uid)
);

-- collaborative_notes table
CREATE TABLE collaborative_notes (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    collaboration_id TEXT NOT NULL,
    content TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    last_modified_by TEXT NOT NULL,
    last_modified_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    metadata TEXT, -- JSON for versioning and conflict resolution
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
    FOREIGN KEY (collaboration_id) REFERENCES session_collaborations(id) ON DELETE CASCADE,
    FOREIGN KEY (last_modified_by) REFERENCES users(uid)
);
```

#### Analytics & Monitoring Tables
```sql
-- team_activity_logs table
CREATE TABLE team_activity_logs (
    id TEXT PRIMARY KEY,
    team_id TEXT NOT NULL,
    user_id TEXT,
    action TEXT NOT NULL,
    resource_type TEXT,
    resource_id TEXT,
    metadata TEXT, -- JSON for action details
    ip_address TEXT,
    user_agent TEXT,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(uid)
);

-- team_feature_flags table
CREATE TABLE team_feature_flags (
    id TEXT PRIMARY KEY,
    team_id TEXT NOT NULL,
    feature_key TEXT NOT NULL,
    enabled INTEGER DEFAULT 0,
    config TEXT, -- JSON for feature configuration
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    expires_at INTEGER,
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    UNIQUE(team_id, feature_key)
);

-- team_usage_metrics table
CREATE TABLE team_usage_metrics (
    id TEXT PRIMARY KEY,
    team_id TEXT NOT NULL,
    metric_date DATE NOT NULL,
    active_users INTEGER DEFAULT 0,
    sessions_created INTEGER DEFAULT 0,
    sessions_shared INTEGER DEFAULT 0,
    knowledge_entries_added INTEGER DEFAULT 0,
    collaboration_hours REAL DEFAULT 0,
    ai_interactions INTEGER DEFAULT 0,
    metrics_data TEXT, -- JSON for detailed metrics
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    UNIQUE(team_id, metric_date)
);
```

### Data Models

#### TypeScript Model Definitions
```typescript
// Team models
interface Team {
    id: string;
    name: string;
    description?: string;
    owner_id: string;
    created_at: number;
    updated_at: number;
    status: 'active' | 'archived' | 'suspended';
    settings: TeamSettings;
    metadata?: Record<string, any>;
    
    // Computed fields
    member_count?: number;
    last_activity?: number;
}

interface TeamSettings {
    session_sharing_default: 'private' | 'team' | 'public';
    ai_provider_sharing: boolean;
    knowledge_base_enabled: boolean;
    require_approval_for_joins: boolean;
    notification_preferences: NotificationSettings;
    collaboration_settings: CollaborationSettings;
}

interface TeamMember {
    id: string;
    team_id: string;
    user_id: string;
    role: 'owner' | 'admin' | 'lead' | 'member' | 'viewer';
    joined_at: number;
    last_active_at?: number;
    status: 'active' | 'inactive' | 'suspended';
    permissions?: Permission[];
    metadata?: Record<string, any>;
    
    // User data (from join)
    display_name?: string;
    email?: string;
    avatar_url?: string;
}

interface TeamInvitation {
    id: string;
    team_id: string;
    email: string;
    role: string;
    invited_by: string;
    invited_at: number;
    expires_at: number;
    accepted_at?: number;
    rejected_at?: number;
    status: 'pending' | 'accepted' | 'rejected' | 'expired';
    message?: string;
}

// Collaboration models
interface SessionCollaboration {
    id: string;
    session_id: string;
    team_id: string;
    owner_id: string;
    shared_at: number;
    status: 'active' | 'ended' | 'paused';
    permissions: CollaborationPermissions;
    metadata?: Record<string, any>;
    
    // Computed fields
    participant_count?: number;
    duration?: number;
}

interface CollaborationPermissions {
    can_view: boolean;
    can_annotate: boolean;
    can_edit_notes: boolean;
    can_invite_others: boolean;
    can_record: boolean;
}

interface SessionAnnotation {
    id: string;
    session_id: string;
    collaboration_id?: string;
    user_id: string;
    content: string;
    timestamp_offset: number;
    annotation_type: 'note' | 'highlight' | 'bookmark' | 'action_item';
    tags: string[];
    created_at: number;
    updated_at?: number;
    metadata?: Record<string, any>;
}
```

#### Model Validation
```javascript
// Validation schemas using Joi or similar
const teamValidationSchema = {
    create: {
        name: Joi.string().min(1).max(100).required(),
        description: Joi.string().max(500).optional(),
        settings: Joi.object({
            session_sharing_default: Joi.string().valid('private', 'team', 'public').default('team'),
            ai_provider_sharing: Joi.boolean().default(true),
            knowledge_base_enabled: Joi.boolean().default(true)
        }).optional()
    },
    
    update: {
        name: Joi.string().min(1).max(100).optional(),
        description: Joi.string().max(500).optional(),
        settings: Joi.object().optional()
    }
};

const memberValidationSchema = {
    invite: {
        email: Joi.string().email().required(),
        role: Joi.string().valid('owner', 'admin', 'lead', 'member', 'viewer').default('member'),
        message: Joi.string().max(500).optional()
    },
    
    updateRole: {
        role: Joi.string().valid('admin', 'lead', 'member', 'viewer').required()
    }
};
```

---

## IPC Bridge System

### Bridge Architecture

#### Bridge Factory Pattern
```javascript
// src/bridge/index.js
class BridgeManager {
    constructor() {
        this.bridges = new Map();
        this.initialized = false;
    }
    
    async initialize() {
        if (this.initialized) return;
        
        // Initialize bridges in dependency order
        const bridgeConfig = [
            { name: 'internal', module: require('./internalBridge') },
            { name: 'window', module: require('./windowBridge') },
            { name: 'feature', module: require('./featureBridge') },
            { name: 'team', module: require('./teamBridge') },
            { name: 'collaboration', module: require('./collaborationBridge') }
        ];
        
        for (const { name, module } of bridgeConfig) {
            try {
                if (module.initialize) {
                    await module.initialize();
                    this.bridges.set(name, module);
                    console.log(`[BridgeManager] ${name} bridge initialized`);
                }
            } catch (error) {
                console.error(`[BridgeManager] Failed to initialize ${name} bridge:`, error);
                throw error;
            }
        }
        
        this.initialized = true;
        console.log('[BridgeManager] All bridges initialized successfully');
    }
    
    getBridge(name) {
        return this.bridges.get(name);
    }
    
    getAllBridges() {
        return Array.from(this.bridges.values());
    }
}
```

#### Team Bridge Implementation
```javascript
// src/bridge/teamBridge.js
const { ipcMain, BrowserWindow } = require('electron');
const { performance } = require('perf_hooks');

class TeamBridge {
    constructor() {
        this.eventHandlers = new Map();
        this.metrics = {
            requestCount: 0,
            errorCount: 0,
            avgResponseTime: 0
        };
    }
    
    initialize() {
        this.registerHandlers();
        this.setupEventListeners();
        this.startMetricsCollection();
    }
    
    registerHandlers() {
        // Team management handlers
        this.registerHandler('team:create', this.handleCreateTeam.bind(this));
        this.registerHandler('team:get-user-teams', this.handleGetUserTeams.bind(this));
        this.registerHandler('team:get-details', this.handleGetTeamDetails.bind(this));
        this.registerHandler('team:update', this.handleUpdateTeam.bind(this));
        this.registerHandler('team:delete', this.handleDeleteTeam.bind(this));
        
        // Member management handlers
        this.registerHandler('team:get-members', this.handleGetMembers.bind(this));
        this.registerHandler('team:invite-member', this.handleInviteMember.bind(this));
        this.registerHandler('team:update-member-role', this.handleUpdateMemberRole.bind(this));
        this.registerHandler('team:remove-member', this.handleRemoveMember.bind(this));
        
        // Invitation handlers
        this.registerHandler('team:accept-invitation', this.handleAcceptInvitation.bind(this));
        this.registerHandler('team:reject-invitation', this.handleRejectInvitation.bind(this));
        
        // Permission handlers
        this.registerHandler('team:check-permission', this.handleCheckPermission.bind(this));
        this.registerHandler('team:get-user-permissions', this.handleGetUserPermissions.bind(this));
        
        // Analytics handlers
        this.registerHandler('team:get-analytics', this.handleGetAnalytics.bind(this));
        this.registerHandler('team:track-activity', this.handleTrackActivity.bind(this));
    }
    
    registerHandler(channel, handler) {
        const wrappedHandler = this.wrapHandler(handler, channel);
        ipcMain.handle(channel, wrappedHandler);
        this.eventHandlers.set(channel, wrappedHandler);
    }
    
    wrapHandler(handler, channel) {
        return async (event, ...args) => {
            const startTime = performance.now();
            const requestId = this.generateRequestId();
            
            try {
                this.metrics.requestCount++;
                
                console.log(`[TeamBridge:${requestId}] ${channel} request started`);
                
                // Get services with error handling
                const services = this.getTeamServices();
                
                // Execute handler with timeout
                const result = await Promise.race([
                    handler(event, ...args, services),
                    this.timeoutPromise(30000) // 30 second timeout
                ]);
                
                const duration = performance.now() - startTime;
                this.updateMetrics(duration);
                
                console.log(`[TeamBridge:${requestId}] ${channel} completed in ${duration.toFixed(2)}ms`);
                
                return result;
            } catch (error) {
                this.metrics.errorCount++;
                const duration = performance.now() - startTime;
                
                console.error(`[TeamBridge:${requestId}] ${channel} failed after ${duration.toFixed(2)}ms:`, error);
                
                return {
                    success: false,
                    error: error.code || 'INTERNAL_ERROR',
                    message: error.message || 'An internal error occurred',
                    requestId: requestId
                };
            }
        };
    }
    
    async handleCreateTeam(event, teamData, services) {
        const { teamService } = services;
        const currentUserId = this.getCurrentUserId();
        
        if (!currentUserId) {
            throw new Error('Authentication required to create team');
        }
        
        // Validate team data
        const validation = this.validateTeamData(teamData);
        if (!validation.isValid) {
            throw new ValidationError(validation.errors);
        }
        
        const result = await teamService.createTeam(teamData, currentUserId);
        
        // Broadcast to all windows
        this.broadcastEvent('team:created', {
            team: result.team,
            creator: currentUserId
        });
        
        return { success: true, data: result };
    }
    
    broadcastEvent(eventName, data) {
        BrowserWindow.getAllWindows().forEach(win => {
            if (win && !win.isDestroyed()) {
                win.webContents.send(eventName, data);
            }
        });
    }
    
    getTeamServices() {
        if (!global.teamServices) {
            throw new Error('Team services not initialized');
        }
        return global.teamServices;
    }
    
    getCurrentUserId() {
        const authService = require('../features/common/services/authService');
        return authService.getCurrentUserId();
    }
}
```

### Advanced IPC Patterns

#### Request/Response with Caching
```javascript
class CachedBridgeHandler {
    constructor() {
        this.cache = new LRUCache({ max: 1000, ttl: 300000 }); // 5 minutes
        this.pendingRequests = new Map();
    }
    
    async handleWithCache(cacheKey, handler, ...args) {
        // Check cache first
        const cached = this.cache.get(cacheKey);
        if (cached) {
            return { success: true, data: cached, fromCache: true };
        }
        
        // Prevent duplicate requests
        if (this.pendingRequests.has(cacheKey)) {
            return await this.pendingRequests.get(cacheKey);
        }
        
        // Execute request
        const promise = (async () => {
            try {
                const result = await handler(...args);
                this.cache.set(cacheKey, result.data);
                return result;
            } finally {
                this.pendingRequests.delete(cacheKey);
            }
        })();
        
        this.pendingRequests.set(cacheKey, promise);
        return await promise;
    }
}
```

#### Streaming Responses
```javascript
class StreamingBridge {
    handleStreamingRequest(channel, generator) {
        ipcMain.handle(channel, async (event, ...args) => {
            const streamId = this.generateStreamId();
            
            // Start streaming
            const stream = generator(...args);
            
            for await (const chunk of stream) {
                event.sender.send(`${channel}:stream`, {
                    streamId,
                    chunk,
                    done: false
                });
            }
            
            // Signal completion
            event.sender.send(`${channel}:stream`, {
                streamId,
                chunk: null,
                done: true
            });
            
            return { success: true, streamId };
        });
    }
}
```

---

## Real-Time WebSocket Architecture

### WebSocket Server Implementation

#### Server Setup
```javascript
// src/features/team/services/teamWebSocketService.js
const WebSocket = require('ws');
const { EventEmitter } = require('events');

class TeamWebSocketService extends EventEmitter {
    constructor({ permissionService }) {
        super();
        this.wss = null;
        this.clients = new Map(); // userId -> WebSocket
        this.rooms = new Map();   // roomId -> Set of userIds
        this.heartbeat = new Map(); // userId -> timestamp
        this.messageQueue = new Map(); // userId -> message[]
        this.permissionService = permissionService;
        
        this.setupHeartbeat();
    }
    
    async start(port) {
        this.wss = new WebSocket.Server({ port });
        
        this.wss.on('connection', (ws, request) => {
            this.handleConnection(ws, request);
        });
        
        console.log(`[WebSocket] Server started on port ${port}`);
        return port;
    }
    
    async handleConnection(ws, request) {
        const connectionId = this.generateConnectionId();
        
        ws.on('message', async (data) => {
            try {
                const message = JSON.parse(data);
                await this.handleMessage(ws, message, connectionId);
            } catch (error) {
                console.error('[WebSocket] Message parsing error:', error);
                this.sendError(ws, 'INVALID_MESSAGE_FORMAT');
            }
        });
        
        ws.on('close', () => {
            this.handleDisconnection(connectionId);
        });
        
        ws.on('error', (error) => {
            console.error('[WebSocket] Connection error:', error);
            this.handleDisconnection(connectionId);
        });
        
        // Set up ping/pong for connection health
        ws.isAlive = true;
        ws.on('pong', () => {
            ws.isAlive = true;
        });
        
        console.log(`[WebSocket] New connection: ${connectionId}`);
    }
    
    async handleMessage(ws, message, connectionId) {
        const { type, ...payload } = message;
        
        switch (type) {
            case 'auth':
                await this.handleAuth(ws, payload, connectionId);
                break;
                
            case 'join_room':
                await this.handleJoinRoom(ws, payload, connectionId);
                break;
                
            case 'leave_room':
                await this.handleLeaveRoom(ws, payload, connectionId);
                break;
                
            case 'message':
                await this.handleRoomMessage(ws, payload, connectionId);
                break;
                
            case 'typing':
                await this.handleTypingIndicator(ws, payload, connectionId);
                break;
                
            case 'ping':
                this.sendMessage(ws, { type: 'pong', timestamp: Date.now() });
                break;
                
            default:
                this.sendError(ws, 'UNKNOWN_MESSAGE_TYPE');
        }
    }
    
    async handleAuth(ws, { token, user_id, team_id }, connectionId) {
        try {
            // Verify authentication token
            const isValid = await this.verifyAuthToken(token, user_id);
            if (!isValid) {
                this.sendError(ws, 'AUTHENTICATION_FAILED');
                ws.close(1008, 'Authentication failed');
                return;
            }
            
            // Store connection info
            ws.userId = user_id;
            ws.teamId = team_id;
            ws.authenticated = true;
            ws.connectionId = connectionId;
            
            this.clients.set(user_id, ws);
            this.heartbeat.set(user_id, Date.now());
            
            // Send queued messages
            this.deliverQueuedMessages(user_id);
            
            this.sendMessage(ws, {
                type: 'auth_success',
                user_id: user_id,
                server_time: Date.now()
            });
            
            // Notify team of user presence
            this.broadcastToTeam(team_id, {
                type: 'user_online',
                user_id: user_id
            }, [user_id]);
            
        } catch (error) {
            console.error('[WebSocket] Auth error:', error);
            this.sendError(ws, 'AUTHENTICATION_ERROR');
            ws.close(1011, 'Authentication error');
        }
    }
    
    async handleJoinRoom(ws, { room_id, metadata }, connectionId) {
        if (!ws.authenticated) {
            this.sendError(ws, 'NOT_AUTHENTICATED');
            return;
        }
        
        try {
            // Check permissions
            const hasPermission = await this.checkRoomPermission(
                ws.userId, 
                ws.teamId, 
                room_id, 
                'join'
            );
            
            if (!hasPermission) {
                this.sendError(ws, 'PERMISSION_DENIED');
                return;
            }
            
            // Add to room
            if (!this.rooms.has(room_id)) {
                this.rooms.set(room_id, new Set());
            }
            
            this.rooms.get(room_id).add(ws.userId);
            ws.currentRoom = room_id;
            
            // Notify room members
            this.broadcastToRoom(room_id, {
                type: 'user_joined_room',
                room_id: room_id,
                user_id: ws.userId,
                metadata: metadata
            }, [ws.userId]);
            
            // Send room state to new member
            const roomState = await this.getRoomState(room_id);
            this.sendMessage(ws, {
                type: 'room_joined',
                room_id: room_id,
                state: roomState
            });
            
        } catch (error) {
            console.error('[WebSocket] Join room error:', error);
            this.sendError(ws, 'JOIN_ROOM_ERROR');
        }
    }
    
    async broadcastToRoom(roomId, message, excludeUsers = []) {
        const room = this.rooms.get(roomId);
        if (!room) return;
        
        const promises = [];
        
        for (const userId of room) {
            if (excludeUsers.includes(userId)) continue;
            
            const client = this.clients.get(userId);
            if (client && client.readyState === WebSocket.OPEN) {
                promises.push(this.sendMessage(client, message));
            }
        }
        
        await Promise.all(promises);
    }
    
    async sendToUser(userId, message) {
        const client = this.clients.get(userId);
        
        if (client && client.readyState === WebSocket.OPEN) {
            await this.sendMessage(client, message);
        } else {
            // Queue message for offline user
            this.queueMessage(userId, message);
        }
    }
    
    queueMessage(userId, message) {
        if (!this.messageQueue.has(userId)) {
            this.messageQueue.set(userId, []);
        }
        
        const queue = this.messageQueue.get(userId);
        queue.push({
            message,
            timestamp: Date.now()
        });
        
        // Limit queue size
        if (queue.length > 100) {
            queue.splice(0, queue.length - 100);
        }
    }
    
    deliverQueuedMessages(userId) {
        const queue = this.messageQueue.get(userId);
        if (!queue || queue.length === 0) return;
        
        const client = this.clients.get(userId);
        if (!client) return;
        
        for (const { message } of queue) {
            this.sendMessage(client, {
                ...message,
                queued: true
            });
        }
        
        this.messageQueue.delete(userId);
    }
    
    setupHeartbeat() {
        const interval = setInterval(() => {
            this.wss?.clients.forEach(ws => {
                if (!ws.isAlive) {
                    ws.terminate();
                    return;
                }
                
                ws.isAlive = false;
                ws.ping();
            });
        }, 30000); // 30 seconds
        
        this.wss?.on('close', () => {
            clearInterval(interval);
        });
    }
}
```

### Real-Time Event Handling

#### Event Dispatcher
```javascript
class RealTimeEventDispatcher {
    constructor(webSocketService) {
        this.wsService = webSocketService;
        this.eventHandlers = new Map();
        this.setupDefaultHandlers();
    }
    
    setupDefaultHandlers() {
        // Session collaboration events
        this.registerHandler('session:shared', this.handleSessionShared.bind(this));
        this.registerHandler('session:annotation_added', this.handleAnnotationAdded.bind(this));
        this.registerHandler('session:note_updated', this.handleNoteUpdated.bind(this));
        
        // Team management events
        this.registerHandler('team:member_joined', this.handleMemberJoined.bind(this));
        this.registerHandler('team:member_left', this.handleMemberLeft.bind(this));
        this.registerHandler('team:updated', this.handleTeamUpdated.bind(this));
        
        // Knowledge base events
        this.registerHandler('knowledge:entry_added', this.handleKnowledgeAdded.bind(this));
        this.registerHandler('knowledge:entry_updated', this.handleKnowledgeUpdated.bind(this));
    }
    
    async handleSessionShared({ sessionId, teamId, sharedBy, participants }) {
        const roomId = `session:${sessionId}`;
        
        // Create collaboration room
        await this.wsService.createRoom(roomId, {
            type: 'session_collaboration',
            session_id: sessionId,
            team_id: teamId,
            owner_id: sharedBy
        });
        
        // Notify participants
        for (const participantId of participants) {
            await this.wsService.sendToUser(participantId, {
                type: 'session_shared',
                session_id: sessionId,
                room_id: roomId,
                shared_by: sharedBy,
                join_url: `/collaborate/${sessionId}`
            });
        }
        
        // Broadcast to team
        await this.wsService.broadcastToTeam(teamId, {
            type: 'team_session_shared',
            session_id: sessionId,
            shared_by: sharedBy
        }, participants);
    }
    
    async handleAnnotationAdded({ sessionId, annotation, userId }) {
        const roomId = `session:${sessionId}`;
        
        await this.wsService.broadcastToRoom(roomId, {
            type: 'annotation_added',
            session_id: sessionId,
            annotation: annotation,
            added_by: userId
        }, [userId]);
    }
    
    async handleNoteUpdated({ sessionId, notes, updatedBy, version }) {
        const roomId = `session:${sessionId}`;
        
        await this.wsService.broadcastToRoom(roomId, {
            type: 'notes_updated',
            session_id: sessionId,
            notes: notes,
            updated_by: updatedBy,
            version: version
        }, [updatedBy]);
    }
}
```

---

## UI Component Framework

### Lit Element Components

#### Base Team Component
```javascript
// src/ui/team/shared/baseTeamComponent.js
import { LitElement, html, css } from 'lit';
import { teamContext } from './teamContext.js';
import { glassBaseStyles } from './glassStyles.js';

class BaseTeamComponent extends LitElement {
    static styles = [
        glassBaseStyles,
        css`
            :host {
                display: block;
                font-family: var(--glass-font-family, 'Inter', sans-serif);
            }
            
            .loading {
                display: flex;
                justify-content: center;
                align-items: center;
                padding: 2rem;
            }
            
            .error {
                color: var(--glass-error-color, #ef4444);
                padding: 1rem;
                border-radius: 0.5rem;
                background: var(--glass-error-bg, rgba(239, 68, 68, 0.1));
            }
        `
    ];
    
    constructor() {
        super();
        this.loading = false;
        this.error = null;
        this.teamContext = teamContext;
    }
    
    connectedCallback() {
        super.connectedCallback();
        this.teamContext.addEventListener('team-changed', this.handleTeamChanged.bind(this));
        this.teamContext.addEventListener('permissions-updated', this.handlePermissionsUpdated.bind(this));
    }
    
    disconnectedCallback() {
        super.disconnectedCallback();
        this.teamContext.removeEventListener('team-changed', this.handleTeamChanged.bind(this));
        this.teamContext.removeEventListener('permissions-updated', this.handlePermissionsUpdated.bind(this));
    }
    
    handleTeamChanged(event) {
        this.requestUpdate();
    }
    
    handlePermissionsUpdated(event) {
        this.requestUpdate();
    }
    
    async apiCall(method, ...args) {
        this.loading = true;
        this.error = null;
        
        try {
            const result = await window.api.invoke(method, ...args);
            
            if (!result.success) {
                throw new Error(result.error || 'API call failed');
            }
            
            return result.data;
        } catch (error) {
            this.error = error.message;
            throw error;
        } finally {
            this.loading = false;
            this.requestUpdate();
        }
    }
    
    renderLoading() {
        return html`
            <div class="loading">
                <div class="spinner"></div>
                <span>Loading...</span>
            </div>
        `;
    }
    
    renderError() {
        return html`
            <div class="error">
                <strong>Error:</strong> ${this.error}
            </div>
        `;
    }
    
    hasPermission(resource, action) {
        return this.teamContext.hasPermission(resource, action);
    }
    
    getCurrentTeam() {
        return this.teamContext.getCurrentTeam();
    }
    
    getCurrentUser() {
        return this.teamContext.getCurrentUser();
    }
}
```

#### Team Switcher Component
```javascript
// src/ui/team/components/TeamSwitcher.js
import { html, css } from 'lit';
import { BaseTeamComponent } from '../shared/baseTeamComponent.js';

class TeamSwitcher extends BaseTeamComponent {
    static properties = {
        teams: { type: Array },
        currentTeam: { type: Object },
        compact: { type: Boolean }
    };
    
    static styles = [
        super.styles,
        css`
            .team-switcher {
                position: relative;
                display: inline-block;
            }
            
            .current-team {
                display: flex;
                align-items: center;
                padding: 0.5rem 1rem;
                background: var(--glass-bg-primary);
                border: 1px solid var(--glass-border-color);
                border-radius: 0.5rem;
                cursor: pointer;
                transition: all 0.2s ease;
            }
            
            .current-team:hover {
                background: var(--glass-bg-hover);
            }
            
            .team-avatar {
                width: 24px;
                height: 24px;
                border-radius: 50%;
                margin-right: 0.5rem;
                background: var(--glass-accent-color);
                display: flex;
                align-items: center;
                justify-content: center;
                color: white;
                font-size: 0.75rem;
                font-weight: 600;
            }
            
            .team-info {
                flex: 1;
                min-width: 0;
            }
            
            .team-name {
                font-weight: 500;
                color: var(--glass-text-primary);
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            
            .team-role {
                font-size: 0.75rem;
                color: var(--glass-text-secondary);
                margin-top: 0.125rem;
            }
            
            .dropdown-icon {
                margin-left: 0.5rem;
                transition: transform 0.2s ease;
            }
            
            .dropdown-icon.open {
                transform: rotate(180deg);
            }
            
            .dropdown {
                position: absolute;
                top: 100%;
                left: 0;
                right: 0;
                background: var(--glass-bg-secondary);
                border: 1px solid var(--glass-border-color);
                border-radius: 0.5rem;
                box-shadow: var(--glass-shadow-lg);
                z-index: 1000;
                max-height: 300px;
                overflow-y: auto;
            }
            
            .team-option {
                padding: 0.75rem 1rem;
                cursor: pointer;
                border-bottom: 1px solid var(--glass-border-light);
                transition: background 0.2s ease;
            }
            
            .team-option:hover {
                background: var(--glass-bg-hover);
            }
            
            .team-option:last-child {
                border-bottom: none;
            }
            
            .team-option.current {
                background: var(--glass-bg-selected);
            }
            
            .create-team {
                padding: 0.75rem 1rem;
                color: var(--glass-accent-color);
                font-weight: 500;
                border-top: 1px solid var(--glass-border-light);
            }
            
            .compact .team-role {
                display: none;
            }
            
            .compact .team-info {
                display: none;
            }
        `
    ];
    
    constructor() {
        super();
        this.teams = [];
        this.currentTeam = null;
        this.compact = false;
        this.dropdownOpen = false;
        this.loadTeams();
    }
    
    async loadTeams() {
        try {
            this.teams = await this.apiCall('team:get-user-teams');
            this.currentTeam = await this.apiCall('team:get-current');
        } catch (error) {
            console.error('Failed to load teams:', error);
        }
    }
    
    toggleDropdown() {
        this.dropdownOpen = !this.dropdownOpen;
        this.requestUpdate();
        
        if (this.dropdownOpen) {
            // Close dropdown when clicking outside
            setTimeout(() => {
                document.addEventListener('click', this.handleOutsideClick.bind(this), { once: true });
            }, 0);
        }
    }
    
    handleOutsideClick(event) {
        if (!this.contains(event.target)) {
            this.dropdownOpen = false;
            this.requestUpdate();
        }
    }
    
    async switchTeam(teamId) {
        try {
            await this.apiCall('team:switch', teamId);
            this.dropdownOpen = false;
            
            this.dispatchEvent(new CustomEvent('team-switched', {
                detail: { teamId },
                bubbles: true
            }));
            
            // Reload teams to update current team
            await this.loadTeams();
        } catch (error) {
            console.error('Failed to switch team:', error);
        }
    }
    
    createTeam() {
        this.dropdownOpen = false;
        this.dispatchEvent(new CustomEvent('create-team', {
            bubbles: true
        }));
    }
    
    getTeamInitials(teamName) {
        return teamName
            .split(' ')
            .map(word => word[0])
            .join('')
            .toUpperCase()
            .slice(0, 2);
    }
    
    render() {
        if (this.loading) return this.renderLoading();
        if (this.error) return this.renderError();
        
        return html`
            <div class="team-switcher ${this.compact ? 'compact' : ''}">
                <div class="current-team" @click="${this.toggleDropdown}">
                    ${this.currentTeam ? html`
                        <div class="team-avatar">
                            ${this.getTeamInitials(this.currentTeam.name)}
                        </div>
                        <div class="team-info">
                            <div class="team-name">${this.currentTeam.name}</div>
                            <div class="team-role">${this.currentTeam.role}</div>
                        </div>
                        <svg class="dropdown-icon ${this.dropdownOpen ? 'open' : ''}" 
                             width="16" height="16" viewBox="0 0 16 16">
                            <path d="M4 6l4 4 4-4" stroke="currentColor" fill="none" stroke-width="2"/>
                        </svg>
                    ` : html`
                        <span>No Team Selected</span>
                    `}
                </div>
                
                ${this.dropdownOpen ? html`
                    <div class="dropdown">
                        ${this.teams.map(team => html`
                            <div class="team-option ${team.id === this.currentTeam?.id ? 'current' : ''}"
                                 @click="${() => this.switchTeam(team.id)}">
                                <div style="display: flex; align-items: center;">
                                    <div class="team-avatar">
                                        ${this.getTeamInitials(team.name)}
                                    </div>
                                    <div class="team-info">
                                        <div class="team-name">${team.name}</div>
                                        <div class="team-role">${team.role}</div>
                                    </div>
                                </div>
                            </div>
                        `)}
                        <div class="create-team" @click="${this.createTeam}">
                            + Create New Team
                        </div>
                    </div>
                ` : ''}
            </div>
        `;
    }
}

customElements.define('team-switcher', TeamSwitcher);
```

### Component State Management

#### Team Context Service
```javascript
// src/ui/team/shared/teamContext.js
class TeamContextService extends EventTarget {
    constructor() {
        super();
        this.currentTeam = null;
        this.currentUser = null;
        this.permissions = new Map();
        this.members = [];
        this.initialized = false;
        
        this.init();
    }
    
    async init() {
        try {
            // Load initial state
            await this.loadCurrentTeam();
            await this.loadCurrentUser();
            await this.loadPermissions();
            
            // Listen for team events
            this.setupEventListeners();
            
            this.initialized = true;
            this.dispatchEvent(new CustomEvent('initialized'));
            
        } catch (error) {
            console.error('Failed to initialize team context:', error);
        }
    }
    
    setupEventListeners() {
        // Listen for team switching events
        window.addEventListener('team:switched', (event) => {
            this.handleTeamSwitched(event.detail);
        });
        
        // Listen for permission updates
        window.addEventListener('team:permissions-updated', (event) => {
            this.handlePermissionsUpdated(event.detail);
        });
        
        // Listen for member changes
        window.addEventListener('team:member-joined', (event) => {
            this.handleMemberJoined(event.detail);
        });
        
        window.addEventListener('team:member-left', (event) => {
            this.handleMemberLeft(event.detail);
        });
    }
    
    async loadCurrentTeam() {
        try {
            const result = await window.api.invoke('team:get-current');
            if (result.success) {
                this.currentTeam = result.data;
                this.dispatchEvent(new CustomEvent('team-changed', {
                    detail: { team: this.currentTeam }
                }));
            }
        } catch (error) {
            console.error('Failed to load current team:', error);
        }
    }
    
    async loadPermissions() {
        if (!this.currentTeam) return;
        
        try {
            const result = await window.api.invoke('team:get-user-permissions', this.currentTeam.id);
            if (result.success) {
                this.permissions.clear();
                
                // Store permissions in a flat structure for easy lookup
                for (const [resource, actions] of Object.entries(result.data.permissions)) {
                    for (const action of actions) {
                        this.permissions.set(`${resource}:${action}`, true);
                    }
                }
                
                this.dispatchEvent(new CustomEvent('permissions-updated', {
                    detail: { permissions: result.data.permissions }
                }));
            }
        } catch (error) {
            console.error('Failed to load permissions:', error);
        }
    }
    
    hasPermission(resource, action) {
        return this.permissions.has(`${resource}:${action}`);
    }
    
    getCurrentTeam() {
        return this.currentTeam;
    }
    
    getCurrentUser() {
        return this.currentUser;
    }
    
    isTeamAdmin() {
        return this.currentTeam?.role === 'admin' || this.currentTeam?.role === 'owner';
    }
    
    canManageMembers() {
        return this.hasPermission('members', 'manage');
    }
    
    canShareSessions() {
        return this.hasPermission('sessions', 'share');
    }
    
    async switchTeam(teamId) {
        try {
            const result = await window.api.invoke('team:switch', teamId);
            if (result.success) {
                await this.loadCurrentTeam();
                await this.loadPermissions();
                return true;
            }
            return false;
        } catch (error) {
            console.error('Failed to switch team:', error);
            return false;
        }
    }
    
    handleTeamSwitched({ team_id, team_data }) {
        this.currentTeam = team_data;
        this.loadPermissions();
        this.dispatchEvent(new CustomEvent('team-changed', {
            detail: { team: this.currentTeam }
        }));
    }
}

// Export singleton instance
export const teamContext = new TeamContextService();
```

---

## Testing Framework

### Unit Testing Setup

#### Service Testing
```javascript
// tests/__tests__/unit/teamService.test.js
const { TeamService } = require('../../../src/features/team/services/teamService');
const { MockRepository } = require('../../helpers/mockRepository');
const { MockEventBus } = require('../../helpers/mockEventBus');

describe('TeamService', () => {
    let teamService;
    let mockRepository;
    let mockEventBus;
    let mockUserService;
    let mockEmailService;
    
    beforeEach(() => {
        mockRepository = new MockRepository();
        mockEventBus = new MockEventBus();
        mockUserService = {
            getUser: jest.fn()
        };
        mockEmailService = {
            sendTeamInvitation: jest.fn()
        };
        
        teamService = new TeamService({
            teamRepository: mockRepository,
            userService: mockUserService,
            emailService: mockEmailService,
            eventBus: mockEventBus
        });
    });
    
    afterEach(() => {
        jest.clearAllMocks();
    });
    
    describe('createTeam', () => {
        it('should create team successfully with valid data', async () => {
            const teamData = {
                name: 'Test Team',
                description: 'Test team description'
            };
            const userId = 'user_123';
            
            mockUserService.getUser.mockResolvedValue({
                uid: userId,
                display_name: 'Test User'
            });
            
            mockRepository.createWithTransaction.mockImplementation(async (callback) => {
                const mockTx = {
                    create: jest.fn().mockImplementation((table, data) => ({
                        id: 'team_123',
                        ...data
                    }))
                };
                return await callback(mockTx);
            });
            
            const result = await teamService.createTeam(teamData, userId);
            
            expect(result.success).toBe(true);
            expect(result.team.name).toBe(teamData.name);
            expect(result.membership.role).toBe('owner');
            expect(mockEventBus.emit).toHaveBeenCalledWith('team:created', {
                team: expect.objectContaining({ name: teamData.name }),
                userId
            });
        });
        
        it('should throw ValidationError for invalid team data', async () => {
            const invalidTeamData = {
                name: '', // Empty name should fail validation
                description: 'Valid description'
            };
            const userId = 'user_123';
            
            await expect(teamService.createTeam(invalidTeamData, userId))
                .rejects
                .toThrow('Team name is required');
        });
        
        it('should throw AuthenticationError for invalid user', async () => {
            const teamData = {
                name: 'Test Team',
                description: 'Test description'
            };
            const userId = 'invalid_user';
            
            mockUserService.getUser.mockResolvedValue(null);
            
            await expect(teamService.createTeam(teamData, userId))
                .rejects
                .toThrow('User not found');
        });
    });
    
    describe('inviteMember', () => {
        it('should invite member successfully', async () => {
            const teamId = 'team_123';
            const email = 'newmember@test.com';
            const role = 'member';
            const inviterId = 'user_123';
            
            teamService.permissionService = {
                hasPermission: jest.fn().mockResolvedValue(true)
            };
            
            mockRepository.findMember.mockResolvedValue(null);
            mockRepository.findInvitation.mockResolvedValue(null);
            mockRepository.createInvitation.mockResolvedValue({
                id: 'inv_123',
                team_id: teamId,
                email: email,
                role: role
            });
            
            teamService.getTeam = jest.fn().mockResolvedValue({
                id: teamId,
                name: 'Test Team'
            });
            
            mockUserService.getUser.mockResolvedValue({
                uid: inviterId,
                display_name: 'Inviter'
            });
            
            mockEmailService.sendTeamInvitation.mockResolvedValue(true);
            
            const result = await teamService.inviteMember(teamId, email, role, inviterId);
            
            expect(result.email).toBe(email);
            expect(result.role).toBe(role);
            expect(mockEmailService.sendTeamInvitation).toHaveBeenCalled();
            expect(mockEventBus.emit).toHaveBeenCalledWith('member:invited', {
                teamId,
                email,
                role,
                inviterId
            });
        });
    });
});
```

### Integration Testing

#### Team Workflow Testing
```javascript
// tests/__tests__/integration/teamWorkflows.test.js
const { app } = require('electron');
const { TeamTestHelper } = require('../../helpers/teamTestHelper');

describe('Team Management Integration', () => {
    let testHelper;
    let testUser1, testUser2;
    let testTeam;
    
    beforeAll(async () => {
        testHelper = new TeamTestHelper();
        await testHelper.setup();
        
        // Create test users
        testUser1 = await testHelper.createTestUser('user1@test.com');
        testUser2 = await testHelper.createTestUser('user2@test.com');
    });
    
    afterAll(async () => {
        await testHelper.cleanup();
    });
    
    describe('Complete team creation and collaboration workflow', () => {
        it('should handle full team lifecycle', async () => {
            // 1. Create team
            testTeam = await testHelper.createTeam({
                name: 'Integration Test Team',
                description: 'Team for integration testing'
            }, testUser1.uid);
            
            expect(testTeam.name).toBe('Integration Test Team');
            expect(testTeam.owner_id).toBe(testUser1.uid);
            
            // 2. Invite member
            const invitation = await testHelper.inviteMember(
                testTeam.id,
                testUser2.email,
                'member',
                testUser1.uid
            );
            
            expect(invitation.email).toBe(testUser2.email);
            expect(invitation.status).toBe('pending');
            
            // 3. Accept invitation
            await testHelper.acceptInvitation(invitation.id, testUser2.uid);
            
            // 4. Verify team membership
            const members = await testHelper.getTeamMembers(testTeam.id);
            expect(members).toHaveLength(2);
            expect(members.some(m => m.user_id === testUser2.uid)).toBe(true);
            
            // 5. Share session
            const session = await testHelper.createTestSession(testUser1.uid);
            const collaboration = await testHelper.shareSession(
                session.id,
                testTeam.id,
                [testUser2.uid],
                testUser1.uid
            );
            
            expect(collaboration.participants).toContain(testUser2.uid);
            
            // 6. Add collaborative notes
            const notes = await testHelper.updateCollaborativeNotes(
                session.id,
                collaboration.id,
                'Test collaborative notes content',
                testUser2.uid
            );
            
            expect(notes.content).toBe('Test collaborative notes content');
            expect(notes.last_modified_by).toBe(testUser2.uid);
            
            // 7. Verify analytics tracking
            const analytics = await testHelper.getTeamAnalytics(testTeam.id);
            expect(analytics.total_sessions).toBeGreaterThan(0);
            expect(analytics.collaboration_score).toBeGreaterThan(0);
        });
    });
});
```

### E2E Testing with Playwright

#### Team UI Testing
```javascript
// tests/e2e/teamUI.test.js
const { test, expect } = require('@playwright/test');
const { ElectronApplication, electron } = require('@playwright/test');

test.describe('Team UI Integration', () => {
    let electronApp;
    let page;
    
    test.beforeAll(async () => {
        electronApp = await electron.launch({ args: ['src/index.js'] });
        page = await electronApp.firstWindow();
        
        // Wait for app to be ready
        await page.waitForSelector('[data-testid="main-app"]');
    });
    
    test.afterAll(async () => {
        await electronApp.close();
    });
    
    test('should create team and invite members', async () => {
        // Navigate to team creation
        await page.click('[data-testid="team-switcher"]');
        await page.click('[data-testid="create-team"]');
        
        // Fill team creation form
        await page.fill('[data-testid="team-name"]', 'E2E Test Team');
        await page.fill('[data-testid="team-description"]', 'Team created by E2E test');
        await page.click('[data-testid="create-team-submit"]');
        
        // Wait for team creation success
        await page.waitForSelector('[data-testid="team-created-success"]');
        
        // Verify team appears in switcher
        await page.click('[data-testid="team-switcher"]');
        const teamOption = page.locator('[data-testid="team-option"]', { hasText: 'E2E Test Team' });
        await expect(teamOption).toBeVisible();
        
        // Navigate to team settings
        await page.click('[data-testid="team-settings"]');
        await page.click('[data-testid="members-tab"]');
        
        // Invite new member
        await page.click('[data-testid="invite-member"]');
        await page.fill('[data-testid="member-email"]', 'test@example.com');
        await page.selectOption('[data-testid="member-role"]', 'member');
        await page.click('[data-testid="send-invitation"]');
        
        // Verify invitation appears in pending list
        const invitation = page.locator('[data-testid="pending-invitation"]', { hasText: 'test@example.com' });
        await expect(invitation).toBeVisible();
    });
    
    test('should handle real-time collaboration', async () => {
        // Start a session
        await page.click('[data-testid="start-session"]');
        await page.waitForSelector('[data-testid="session-active"]');
        
        // Share session with team
        await page.click('[data-testid="share-session"]');
        await page.check('[data-testid="share-with-team"]');
        await page.click('[data-testid="start-sharing"]');
        
        // Verify sharing indicator
        const sharingIndicator = page.locator('[data-testid="session-sharing-active"]');
        await expect(sharingIndicator).toBeVisible();
        
        // Add collaborative note
        await page.click('[data-testid="collaborative-notes"]');
        await page.fill('[data-testid="notes-editor"]', 'This is a test note added during E2E testing');
        
        // Verify note is saved
        const savedNote = page.locator('[data-testid="saved-note"]', { hasText: 'This is a test note' });
        await expect(savedNote).toBeVisible();
        
        // Verify real-time typing indicator
        await page.type('[data-testid="notes-editor"]', ' - additional content');
        const typingIndicator = page.locator('[data-testid="typing-indicator"]');
        await expect(typingIndicator).toBeVisible();
    });
});
```

---

## Performance Optimization

### Caching Strategies

#### Multi-Level Caching
```javascript
// src/features/common/services/cachingService.js
class CachingService {
    constructor() {
        this.memoryCache = new LRUCache({
            max: 1000,
            ttl: 300000 // 5 minutes
        });
        
        this.redisCache = null; // Initialize Redis client if available
        this.persistentCache = new Map(); // Local storage for critical data
    }
    
    async get(key, options = {}) {
        const { ttl = 300000, fallback = null, skipMemory = false } = options;
        
        // Try memory cache first
        if (!skipMemory) {
            const memoryValue = this.memoryCache.get(key);
            if (memoryValue !== undefined) {
                return memoryValue;
            }
        }
        
        // Try Redis cache
        if (this.redisCache) {
            try {
                const redisValue = await this.redisCache.get(key);
                if (redisValue) {
                    const parsed = JSON.parse(redisValue);
                    // Update memory cache
                    this.memoryCache.set(key, parsed);
                    return parsed;
                }
            } catch (error) {
                console.warn('Redis cache error:', error);
            }
        }
        
        // Try persistent cache
        const persistentValue = this.persistentCache.get(key);
        if (persistentValue && Date.now() - persistentValue.timestamp < ttl) {
            return persistentValue.data;
        }
        
        return fallback;
    }
    
    async set(key, value, options = {}) {
        const { ttl = 300000, persistent = false } = options;
        
        // Set in memory cache
        this.memoryCache.set(key, value);
        
        // Set in Redis cache
        if (this.redisCache) {
            try {
                await this.redisCache.setex(key, Math.floor(ttl / 1000), JSON.stringify(value));
            } catch (error) {
                console.warn('Redis cache set error:', error);
            }
        }
        
        // Set in persistent cache if needed
        if (persistent) {
            this.persistentCache.set(key, {
                data: value,
                timestamp: Date.now()
            });
        }
    }
    
    async invalidate(pattern) {
        // Clear memory cache
        if (pattern.includes('*')) {
            const regex = new RegExp(pattern.replace('*', '.*'));
            for (const key of this.memoryCache.keys()) {
                if (regex.test(key)) {
                    this.memoryCache.delete(key);
                }
            }
        } else {
            this.memoryCache.delete(pattern);
        }
        
        // Clear Redis cache
        if (this.redisCache) {
            try {
                if (pattern.includes('*')) {
                    const keys = await this.redisCache.keys(pattern);
                    if (keys.length > 0) {
                        await this.redisCache.del(...keys);
                    }
                } else {
                    await this.redisCache.del(pattern);
                }
            } catch (error) {
                console.warn('Redis cache invalidation error:', error);
            }
        }
        
        // Clear persistent cache
        if (pattern.includes('*')) {
            const regex = new RegExp(pattern.replace('*', '.*'));
            for (const key of this.persistentCache.keys()) {
                if (regex.test(key)) {
                    this.persistentCache.delete(key);
                }
            }
        } else {
            this.persistentCache.delete(pattern);
        }
    }
}
```

### Database Optimization

#### Query Optimization
```javascript
// Query optimization patterns for TrailBase
class OptimizedQueries {
    constructor(trailbaseClient) {
        this.client = trailbaseClient;
    }
    
    async getTeamWithMembers(teamId, userId) {
        // Single optimized query instead of multiple round trips
        const query = `
            SELECT 
                t.*,
                tm.role as user_role,
                tm.joined_at as user_joined_at,
                (
                    SELECT COUNT(*) 
                    FROM team_members tm2 
                    WHERE tm2.team_id = t.id AND tm2.status = 'active'
                ) as member_count,
                (
                    SELECT MAX(created_at) 
                    FROM team_activity_logs tal 
                    WHERE tal.team_id = t.id
                ) as last_activity
            FROM teams t
            INNER JOIN team_members tm ON t.id = tm.team_id
            WHERE t.id = ? AND tm.user_id = ? AND t.status = 'active'
        `;
        
        return await this.client.queryOne(query, [teamId, userId]);
    }
    
    async getTeamAnalyticsBatch(teamId, dateRange = '30d') {
        // Batch multiple analytics queries for efficiency
        const queries = [
            {
                name: 'session_stats',
                query: `
                    SELECT 
                        COUNT(*) as total_sessions,
                        AVG(ended_at - started_at) as avg_duration,
                        COUNT(CASE WHEN session_type = 'collaboration' THEN 1 END) as shared_sessions
                    FROM sessions s
                    INNER JOIN session_collaborations sc ON s.id = sc.session_id
                    WHERE sc.team_id = ? AND s.started_at > ?
                `,
                params: [teamId, this.getDateRange(dateRange)]
            },
            {
                name: 'knowledge_stats',
                query: `
                    SELECT 
                        COUNT(*) as total_entries,
                        COUNT(CASE WHEN created_at > ? THEN 1 END) as recent_entries
                    FROM knowledge_entries ke
                    INNER JOIN team_members tm ON ke.user_id = tm.user_id
                    WHERE tm.team_id = ?
                `,
                params: [this.getDateRange(dateRange), teamId]
            },
            {
                name: 'member_activity',
                query: `
                    SELECT 
                        COUNT(DISTINCT tm.user_id) as active_members,
                        AVG(
                            CASE WHEN tm.last_active_at > ? THEN 1 ELSE 0 END
                        ) as activity_rate
                    FROM team_members tm
                    WHERE tm.team_id = ? AND tm.status = 'active'
                `,
                params: [this.getDateRange('7d'), teamId]
            }
        ];
        
        const results = await Promise.all(
            queries.map(({ query, params }) => this.client.queryOne(query, params))
        );
        
        return queries.reduce((acc, { name }, index) => {
            acc[name] = results[index];
            return acc;
        }, {});
    }
    
    getDateRange(range) {
        const now = Date.now();
        const ranges = {
            '7d': 7 * 24 * 60 * 60 * 1000,
            '30d': 30 * 24 * 60 * 60 * 1000,
            '90d': 90 * 24 * 60 * 60 * 1000
        };
        return now - (ranges[range] || ranges['30d']);
    }
}
```

### Memory Management

#### Resource Cleanup
```javascript
// Memory management for long-running services
class ResourceManager {
    constructor() {
        this.resources = new Map();
        this.cleanupIntervals = new Map();
        this.setupGlobalCleanup();
    }
    
    registerResource(id, resource, options = {}) {
        const { autoCleanup = true, cleanupInterval = 300000 } = options;
        
        this.resources.set(id, {
            resource,
            createdAt: Date.now(),
            lastAccessed: Date.now(),
            autoCleanup
        });
        
        if (autoCleanup) {
            this.scheduleCleanup(id, cleanupInterval);
        }
    }
    
    scheduleCleanup(id, interval) {
        const existingInterval = this.cleanupIntervals.get(id);
        if (existingInterval) {
            clearInterval(existingInterval);
        }
        
        const intervalId = setInterval(() => {
            const resource = this.resources.get(id);
            if (resource && Date.now() - resource.lastAccessed > interval) {
                this.cleanup(id);
            }
        }, interval);
        
        this.cleanupIntervals.set(id, intervalId);
    }
    
    cleanup(id) {
        const resource = this.resources.get(id);
        if (!resource) return;
        
        // Call cleanup method if available
        if (resource.resource && typeof resource.resource.cleanup === 'function') {
            try {
                resource.resource.cleanup();
            } catch (error) {
                console.error(`Cleanup error for resource ${id}:`, error);
            }
        }
        
        // Clear interval
        const intervalId = this.cleanupIntervals.get(id);
        if (intervalId) {
            clearInterval(intervalId);
            this.cleanupIntervals.delete(id);
        }
        
        // Remove resource
        this.resources.delete(id);
        
        console.log(`[ResourceManager] Cleaned up resource: ${id}`);
    }
    
    setupGlobalCleanup() {
        // Force garbage collection periodically in development
        if (process.env.NODE_ENV === 'development') {
            setInterval(() => {
                if (global.gc) {
                    global.gc();
                    console.log('[ResourceManager] Manual garbage collection triggered');
                }
            }, 60000); // 1 minute
        }
        
        // Monitor memory usage
        setInterval(() => {
            const usage = process.memoryUsage();
            if (usage.heapUsed > 500 * 1024 * 1024) { // 500MB threshold
                console.warn('[ResourceManager] High memory usage detected:', {
                    heapUsed: Math.round(usage.heapUsed / 1024 / 1024) + 'MB',
                    heapTotal: Math.round(usage.heapTotal / 1024 / 1024) + 'MB',
                    external: Math.round(usage.external / 1024 / 1024) + 'MB'
                });
            }
        }, 30000); // 30 seconds
    }
}
```

---

## Deployment & Scaling

### Production Configuration

#### Environment Configuration
```javascript
// config/production.js
module.exports = {
    // Database configuration
    database: {
        trailbase: {
            url: process.env.TRAILBASE_URL || 'https://api.mindstream.ai',
            api_key: process.env.TRAILBASE_API_KEY,
            timeout: 30000,
            retries: 3,
            connection_pool: {
                min: 5,
                max: 20,
                idle_timeout: 300000
            }
        },
        
        redis: {
            url: process.env.REDIS_URL,
            options: {
                retryDelayOnFailover: 100,
                enableReadyCheck: false,
                maxRetriesPerRequest: null
            }
        }
    },
    
    // WebSocket configuration
    websocket: {
        port: process.env.WS_PORT || 8080,
        max_connections: 10000,
        heartbeat_interval: 30000,
        message_rate_limit: {
            points: 100,
            duration: 60
        }
    },
    
    // Caching configuration
    cache: {
        ttl: {
            teams: 300000,      // 5 minutes
            members: 180000,    // 3 minutes
            permissions: 900000, // 15 minutes
            analytics: 600000   // 10 minutes
        },
        
        redis_prefix: 'mindstream:cache:',
        compression: true
    },
    
    // Security configuration
    security: {
        rate_limiting: {
            enabled: true,
            window_ms: 60000,
            max_requests: 100
        },
        
        cors: {
            origin: [
                'https://mindstream.ai',
                'https://*.mindstream.ai'
            ],
            credentials: true
        },
        
        encryption: {
            algorithm: 'aes-256-gcm',
            key_rotation_days: 90
        }
    },
    
    // Monitoring configuration
    monitoring: {
        metrics: {
            enabled: true,
            interval: 60000,
            retention_days: 30
        },
        
        logging: {
            level: 'info',
            format: 'json',
            max_file_size: '100MB',
            max_files: 10
        },
        
        alerts: {
            error_rate_threshold: 0.05,
            response_time_threshold: 2000,
            memory_threshold: 1024 * 1024 * 1024 // 1GB
        }
    }
};
```

#### Docker Configuration
```dockerfile
# Dockerfile for production deployment
FROM node:20-alpine AS base

# Install system dependencies
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    sqlite \
    ca-certificates

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY .nvmrc ./

# Install dependencies
RUN npm ci --only=production && npm cache clean --force

# Copy application code
COPY . .

# Build the application
RUN npm run build

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nextjs -u 1001

# Set ownership
RUN chown -R nextjs:nodejs /app
USER nextjs

# Expose ports
EXPOSE 3000 8080

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:3000/api/health || exit 1

# Start command
CMD ["npm", "start"]
```

### Kubernetes Deployment

#### Deployment Configuration
```yaml
# k8s/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: mindstream-glass
  labels:
    app: mindstream-glass
spec:
  replicas: 3
  selector:
    matchLabels:
      app: mindstream-glass
  template:
    metadata:
      labels:
        app: mindstream-glass
    spec:
      containers:
      - name: mindstream-glass
        image: mindstream/glass:latest
        ports:
        - containerPort: 3000
          name: http
        - containerPort: 8080
          name: websocket
        env:
        - name: NODE_ENV
          value: "production"
        - name: TRAILBASE_URL
          valueFrom:
            secretKeyRef:
              name: mindstream-secrets
              key: trailbase-url
        - name: TRAILBASE_API_KEY
          valueFrom:
            secretKeyRef:
              name: mindstream-secrets
              key: trailbase-api-key
        - name: REDIS_URL
          valueFrom:
            secretKeyRef:
              name: mindstream-secrets
              key: redis-url
        resources:
          limits:
            memory: "1Gi"
            cpu: "500m"
          requests:
            memory: "512Mi"
            cpu: "250m"
        livenessProbe:
          httpGet:
            path: /api/health
            port: 3000
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /api/ready
            port: 3000
          initialDelaySeconds: 5
          periodSeconds: 5
---
apiVersion: v1
kind: Service
metadata:
  name: mindstream-glass-service
spec:
  selector:
    app: mindstream-glass
  ports:
  - name: http
    port: 80
    targetPort: 3000
  - name: websocket
    port: 8080
    targetPort: 8080
  type: LoadBalancer
```

### Auto-Scaling Configuration

#### Horizontal Pod Autoscaler
```yaml
# k8s/hpa.yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: mindstream-glass-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: mindstream-glass
  minReplicas: 3
  maxReplicas: 20
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: 80
  - type: Pods
    pods:
      metric:
        name: websocket_connections
      target:
        type: AverageValue
        averageValue: "1000"
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300
      policies:
      - type: Percent
        value: 10
        periodSeconds: 60
    scaleUp:
      stabilizationWindowSeconds: 60
      policies:
      - type: Percent
        value: 50
        periodSeconds: 60
```

### Monitoring & Observability

#### Prometheus Metrics
```javascript
// monitoring/metrics.js
const promClient = require('prom-client');

class MetricsCollector {
    constructor() {
        this.register = new promClient.Registry();
        this.setupMetrics();
        
        // Collect default metrics
        promClient.collectDefaultMetrics({ register: this.register });
    }
    
    setupMetrics() {
        // Team management metrics
        this.teamCreationCounter = new promClient.Counter({
            name: 'mindstream_teams_created_total',
            help: 'Total number of teams created',
            labelNames: ['user_type']
        });
        
        this.teamMemberGauge = new promClient.Gauge({
            name: 'mindstream_team_members_active',
            help: 'Number of active team members',
            labelNames: ['team_id']
        });
        
        // Collaboration metrics
        this.sessionSharingCounter = new promClient.Counter({
            name: 'mindstream_sessions_shared_total',
            help: 'Total number of sessions shared',
            labelNames: ['team_id', 'session_type']
        });
        
        this.collaborationDurationHistogram = new promClient.Histogram({
            name: 'mindstream_collaboration_duration_seconds',
            help: 'Duration of collaboration sessions',
            buckets: [60, 300, 900, 1800, 3600, 7200], // 1min to 2hrs
            labelNames: ['team_id']
        });
        
        // WebSocket metrics
        this.websocketConnectionsGauge = new promClient.Gauge({
            name: 'mindstream_websocket_connections_active',
            help: 'Number of active WebSocket connections'
        });
        
        this.websocketMessagesCounter = new promClient.Counter({
            name: 'mindstream_websocket_messages_total',
            help: 'Total WebSocket messages sent/received',
            labelNames: ['direction', 'type']
        });
        
        // Performance metrics
        this.apiRequestDurationHistogram = new promClient.Histogram({
            name: 'mindstream_api_request_duration_seconds',
            help: 'API request duration',
            buckets: [0.1, 0.5, 1, 2, 5, 10],
            labelNames: ['method', 'endpoint', 'status']
        });
        
        // Register all metrics
        this.register.registerMetric(this.teamCreationCounter);
        this.register.registerMetric(this.teamMemberGauge);
        this.register.registerMetric(this.sessionSharingCounter);
        this.register.registerMetric(this.collaborationDurationHistogram);
        this.register.registerMetric(this.websocketConnectionsGauge);
        this.register.registerMetric(this.websocketMessagesCounter);
        this.register.registerMetric(this.apiRequestDurationHistogram);
    }
    
    recordTeamCreation(userType = 'standard') {
        this.teamCreationCounter.inc({ user_type: userType });
    }
    
    updateTeamMembers(teamId, memberCount) {
        this.teamMemberGauge.set({ team_id: teamId }, memberCount);
    }
    
    recordSessionSharing(teamId, sessionType = 'standard') {
        this.sessionSharingCounter.inc({ team_id: teamId, session_type: sessionType });
    }
    
    recordCollaborationDuration(teamId, durationSeconds) {
        this.collaborationDurationHistogram.observe({ team_id: teamId }, durationSeconds);
    }
    
    updateWebSocketConnections(count) {
        this.websocketConnectionsGauge.set(count);
    }
    
    recordWebSocketMessage(direction, type) {
        this.websocketMessagesCounter.inc({ direction, type });
    }
    
    recordApiRequest(method, endpoint, status, durationSeconds) {
        this.apiRequestDurationHistogram.observe(
            { method, endpoint, status },
            durationSeconds
        );
    }
    
    getMetrics() {
        return this.register.metrics();
    }
}

module.exports = new MetricsCollector();
```

---

*This developer guide is regularly updated with new features and best practices. Last update: August 15, 2025*  
*For the latest technical updates and community contributions, visit: https://github.com/mindstream-ai/glass*