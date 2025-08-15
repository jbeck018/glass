# MindStream Glass Team Management API Documentation

*Complete API reference for team collaboration, management, and integration*

---

## Table of Contents

1. [Authentication & Authorization](#authentication--authorization)
2. [Team Management API](#team-management-api)
3. [Member Management API](#member-management-api)
4. [Collaboration API](#collaboration-api)
5. [Permissions API](#permissions-api)
6. [Analytics API](#analytics-api)
7. [WebSocket Real-Time API](#websocket-real-time-api)
8. [Integration APIs](#integration-apis)
9. [Error Handling](#error-handling)
10. [Rate Limiting & Performance](#rate-limiting--performance)

---

## Authentication & Authorization

### Overview

All API endpoints require authentication. MindStream Glass uses Firebase Authentication with additional team-based authorization.

### Authentication Methods

#### 1. Firebase Token Authentication
```http
Authorization: Bearer <firebase_token>
X-User-ID: <user_id>
```

#### 2. IPC Authentication (Electron)
```javascript
// Authentication handled automatically via authService
const result = await window.api.invoke('team:create', teamData);
```

### Authorization Levels

| Level | Description | Capabilities |
|-------|-------------|--------------|
| **Guest** | Unauthenticated user | Public team discovery only |
| **User** | Authenticated user | Create teams, join invited teams |
| **Member** | Team member | View team data, participate in sessions |
| **Admin** | Team administrator | Manage members, configure settings |
| **Owner** | Team owner | Full control, including deletion |

---

## Team Management API

### Create Team

Create a new team with the authenticated user as owner.

```javascript
// IPC Method
const result = await window.api.invoke('team:create', {
    name: "Sales Team Alpha",
    description: "Customer-facing sales team",
    settings: {
        session_sharing_default: "team",
        ai_provider_sharing: true,
        knowledge_base_enabled: true,
        require_approval_for_joins: false
    },
    industry: "Technology/SaaS",
    timezone: "America/New_York"
});
```

```http
POST /api/teams
Content-Type: application/json
Authorization: Bearer <token>

{
    "name": "Sales Team Alpha",
    "description": "Customer-facing sales team",
    "settings": {
        "session_sharing_default": "team",
        "ai_provider_sharing": true,
        "knowledge_base_enabled": true,
        "require_approval_for_joins": false
    },
    "industry": "Technology/SaaS",
    "timezone": "America/New_York"
}
```

**Response:**
```json
{
    "success": true,
    "data": {
        "team": {
            "id": "team_abc123",
            "name": "Sales Team Alpha",
            "description": "Customer-facing sales team",
            "owner_id": "user_xyz789",
            "created_at": 1692118800000,
            "member_count": 1,
            "settings": {...},
            "status": "active"
        },
        "membership": {
            "role": "owner",
            "joined_at": 1692118800000,
            "permissions": ["all"]
        }
    }
}
```

### Get User Teams

Retrieve all teams the authenticated user belongs to.

```javascript
// IPC Method
const result = await window.api.invoke('team:get-user-teams');
```

```http
GET /api/teams/user
Authorization: Bearer <token>
```

**Response:**
```json
{
    "success": true,
    "data": [
        {
            "id": "team_abc123",
            "name": "Sales Team Alpha",
            "role": "owner",
            "member_count": 8,
            "last_activity": 1692118800000,
            "unread_notifications": 3
        },
        {
            "id": "team_def456",
            "name": "Customer Success",
            "role": "member",
            "member_count": 12,
            "last_activity": 1692115200000,
            "unread_notifications": 0
        }
    ]
}
```

### Get Team Details

Retrieve comprehensive information about a specific team.

```javascript
// IPC Method
const result = await window.api.invoke('team:get-details', teamId);
```

```http
GET /api/teams/{team_id}
Authorization: Bearer <token>
```

**Response:**
```json
{
    "success": true,
    "data": {
        "team": {
            "id": "team_abc123",
            "name": "Sales Team Alpha",
            "description": "Customer-facing sales team",
            "owner_id": "user_xyz789",
            "created_at": 1692118800000,
            "updated_at": 1692118800000,
            "member_count": 8,
            "settings": {
                "session_sharing_default": "team",
                "ai_provider_sharing": true,
                "knowledge_base_enabled": true,
                "require_approval_for_joins": false
            },
            "status": "active"
        },
        "user_role": "owner",
        "user_permissions": ["all"],
        "recent_activity": [
            {
                "type": "member_joined",
                "user_id": "user_abc123",
                "timestamp": 1692118800000,
                "metadata": {}
            }
        ]
    }
}
```

### Update Team

Update team settings and information.

```javascript
// IPC Method
const result = await window.api.invoke('team:update', {
    teamId: "team_abc123",
    updates: {
        description: "Updated team description",
        settings: {
            session_sharing_default: "private"
        }
    }
});
```

```http
PUT /api/teams/{team_id}
Content-Type: application/json
Authorization: Bearer <token>

{
    "description": "Updated team description",
    "settings": {
        "session_sharing_default": "private"
    }
}
```

**Response:**
```json
{
    "success": true,
    "data": {
        "team": {
            "id": "team_abc123",
            "name": "Sales Team Alpha",
            "description": "Updated team description",
            "updated_at": 1692119400000,
            "settings": {
                "session_sharing_default": "private",
                "ai_provider_sharing": true,
                "knowledge_base_enabled": true
            }
        }
    }
}
```

### Delete Team

Permanently delete a team (owner only).

```javascript
// IPC Method
const result = await window.api.invoke('team:delete', teamId);
```

```http
DELETE /api/teams/{team_id}
Authorization: Bearer <token>
```

**Response:**
```json
{
    "success": true,
    "data": {
        "message": "Team deleted successfully",
        "deleted_at": 1692119400000,
        "affected_members": 8
    }
}
```

---

## Member Management API

### Get Team Members

Retrieve all members of a team.

```javascript
// IPC Method
const result = await window.api.invoke('team:get-members', teamId);
```

```http
GET /api/teams/{team_id}/members
Authorization: Bearer <token>
```

**Response:**
```json
{
    "success": true,
    "data": [
        {
            "user_id": "user_xyz789",
            "display_name": "John Smith",
            "email": "john@company.com",
            "role": "owner",
            "joined_at": 1692118800000,
            "last_active_at": 1692118800000,
            "status": "active",
            "permissions": ["all"]
        },
        {
            "user_id": "user_abc123",
            "display_name": "Sarah Johnson",
            "email": "sarah@company.com",
            "role": "admin",
            "joined_at": 1692119400000,
            "last_active_at": 1692119100000,
            "status": "active",
            "permissions": ["manage_members", "manage_settings"]
        }
    ]
}
```

### Invite Team Member

Send an invitation to join the team.

```javascript
// IPC Method
const result = await window.api.invoke('team:invite-member', {
    teamId: "team_abc123",
    email: "newmember@company.com",
    role: "member"
});
```

```http
POST /api/teams/{team_id}/invitations
Content-Type: application/json
Authorization: Bearer <token>

{
    "email": "newmember@company.com",
    "role": "member",
    "message": "Welcome to our sales team!"
}
```

**Response:**
```json
{
    "success": true,
    "data": {
        "invitation": {
            "id": "inv_def456",
            "team_id": "team_abc123",
            "email": "newmember@company.com",
            "role": "member",
            "invited_by": "user_xyz789",
            "invited_at": 1692119400000,
            "expires_at": 1692724200000,
            "status": "pending"
        },
        "email_sent": true
    }
}
```

### Update Member Role

Change a team member's role and permissions.

```javascript
// IPC Method
const result = await window.api.invoke('team:update-member-role', {
    teamId: "team_abc123",
    memberId: "user_abc123",
    newRole: "admin"
});
```

```http
PUT /api/teams/{team_id}/members/{user_id}/role
Content-Type: application/json
Authorization: Bearer <token>

{
    "role": "admin"
}
```

**Response:**
```json
{
    "success": true,
    "data": {
        "user_id": "user_abc123",
        "old_role": "member",
        "new_role": "admin",
        "updated_at": 1692119400000,
        "updated_by": "user_xyz789"
    }
}
```

### Remove Team Member

Remove a member from the team.

```javascript
// IPC Method
const result = await window.api.invoke('team:remove-member', {
    teamId: "team_abc123",
    memberId: "user_abc123"
});
```

```http
DELETE /api/teams/{team_id}/members/{user_id}
Authorization: Bearer <token>
```

**Response:**
```json
{
    "success": true,
    "data": {
        "user_id": "user_abc123",
        "removed_at": 1692119400000,
        "removed_by": "user_xyz789"
    }
}
```

### Get Team Invitations

Retrieve pending invitations for a team.

```javascript
// IPC Method
const result = await window.api.invoke('team:get-invitations', teamId);
```

```http
GET /api/teams/{team_id}/invitations
Authorization: Bearer <token>
```

**Response:**
```json
{
    "success": true,
    "data": [
        {
            "id": "inv_def456",
            "email": "pending@company.com",
            "role": "member",
            "invited_by": "user_xyz789",
            "invited_at": 1692119400000,
            "expires_at": 1692724200000,
            "status": "pending"
        }
    ]
}
```

### Accept Invitation

Accept a team invitation.

```javascript
// IPC Method
const result = await window.api.invoke('team:accept-invitation', invitationId);
```

```http
POST /api/invitations/{invitation_id}/accept
Authorization: Bearer <token>
```

**Response:**
```json
{
    "success": true,
    "data": {
        "team_id": "team_abc123",
        "role": "member",
        "joined_at": 1692119400000,
        "welcome_message": "Welcome to Sales Team Alpha!"
    }
}
```

---

## Collaboration API

### Share Session Live

Share a session with team members in real-time.

```javascript
// IPC Method
const result = await window.api.invoke('collaboration:share-session', {
    sessionId: "session_123",
    teamId: "team_abc123",
    participants: ["user_abc123", "user_def456"],
    permissions: {
        can_view: true,
        can_annotate: true,
        can_edit_notes: false
    }
});
```

```http
POST /api/collaboration/sessions/{session_id}/share
Content-Type: application/json
Authorization: Bearer <token>

{
    "team_id": "team_abc123",
    "participants": ["user_abc123", "user_def456"],
    "permissions": {
        "can_view": true,
        "can_annotate": true,
        "can_edit_notes": false
    }
}
```

**Response:**
```json
{
    "success": true,
    "data": {
        "collaboration_id": "collab_789",
        "session_id": "session_123",
        "participants": [
            {
                "user_id": "user_abc123",
                "joined_at": 1692119400000,
                "permissions": {...}
            }
        ],
        "live_url": "wss://websocket.mindstream.ai/collab_789"
    }
}
```

### Join Live Session

Join an ongoing collaborative session.

```javascript
// IPC Method
const result = await window.api.invoke('collaboration:join-session', {
    sessionId: "session_123",
    collaborationToken: "token_abc123"
});
```

```http
POST /api/collaboration/sessions/{session_id}/join
Content-Type: application/json
Authorization: Bearer <token>

{
    "collaboration_token": "token_abc123"
}
```

### Add Session Annotation

Add a real-time annotation to a session.

```javascript
// IPC Method
const result = await window.api.invoke('collaboration:add-annotation', {
    sessionId: "session_123",
    teamId: "team_abc123",
    annotation: {
        content: "Important customer insight here",
        timestamp_offset: 120000, // 2 minutes into session
        type: "highlight",
        tags: ["customer-insight", "pricing"]
    }
});
```

```http
POST /api/collaboration/sessions/{session_id}/annotations
Content-Type: application/json
Authorization: Bearer <token>

{
    "content": "Important customer insight here",
    "timestamp_offset": 120000,
    "type": "highlight",
    "tags": ["customer-insight", "pricing"]
}
```

### Update Collaborative Notes

Update shared notes in real-time.

```javascript
// IPC Method
const result = await window.api.invoke('collaboration:update-notes', {
    sessionId: "session_123",
    teamId: "team_abc123",
    notes: {
        content: "## Key Discussion Points\n- Budget: $50K range\n- Timeline: Q1 implementation",
        version: 5,
        last_modified_by: "user_xyz789"
    }
});
```

### Get Session Participants

Get current participants in a live session.

```javascript
// IPC Method
const result = await window.api.invoke('collaboration:get-participants', sessionId);
```

```http
GET /api/collaboration/sessions/{session_id}/participants
Authorization: Bearer <token>
```

**Response:**
```json
{
    "success": true,
    "data": {
        "active_participants": [
            {
                "user_id": "user_xyz789",
                "display_name": "John Smith",
                "role": "presenter",
                "joined_at": 1692119400000,
                "status": "active",
                "typing": false
            },
            {
                "user_id": "user_abc123",
                "display_name": "Sarah Johnson",
                "role": "participant",
                "joined_at": 1692119460000,
                "status": "active",
                "typing": true
            }
        ],
        "total_participants": 2
    }
}
```

---

## Permissions API

### Check Permission

Verify if a user has specific permissions.

```javascript
// IPC Method
const result = await window.api.invoke('team:check-permission', {
    teamId: "team_abc123",
    resource: "sessions",
    action: "share",
    resourceId: "session_123" // optional
});
```

```http
GET /api/teams/{team_id}/permissions/check
Authorization: Bearer <token>
?resource=sessions&action=share&resource_id=session_123
```

**Response:**
```json
{
    "success": true,
    "data": {
        "has_permission": true,
        "reason": "User has 'member' role with 'sessions:share' permission"
    }
}
```

### Get User Permissions

Get all permissions for a user in a team.

```javascript
// IPC Method
const result = await window.api.invoke('team:get-user-permissions', teamId);
```

```http
GET /api/teams/{team_id}/permissions/user
Authorization: Bearer <token>
```

**Response:**
```json
{
    "success": true,
    "data": {
        "user_id": "user_xyz789",
        "role": "admin",
        "permissions": {
            "team": ["read", "write"],
            "members": ["read", "invite", "manage"],
            "sessions": ["read", "write", "share"],
            "knowledge": ["read", "write", "delete"],
            "analytics": ["read"],
            "settings": ["read", "write"]
        },
        "resource_permissions": {
            "session_123": ["read", "write", "share"]
        }
    }
}
```

### Grant Resource Permission

Grant temporary permission to a specific resource.

```javascript
// IPC Method
const result = await window.api.invoke('permissions:grant-resource', {
    teamId: "team_abc123",
    userId: "user_def456",
    resource: "knowledge",
    resourceId: "kb_article_789",
    action: "write",
    expiresAt: Date.now() + (24 * 60 * 60 * 1000) // 24 hours
});
```

```http
POST /api/teams/{team_id}/permissions/grant
Content-Type: application/json
Authorization: Bearer <token>

{
    "user_id": "user_def456",
    "resource": "knowledge",
    "resource_id": "kb_article_789",
    "action": "write",
    "expires_at": 1692206200000
}
```

---

## Analytics API

### Get Team Analytics

Retrieve comprehensive team performance analytics.

```javascript
// IPC Method
const result = await window.api.invoke('team:get-analytics', {
    teamId: "team_abc123",
    options: {
        dateRange: "30d",
        metrics: ["sessions", "collaboration", "knowledge"],
        includeUsers: true
    }
});
```

```http
GET /api/teams/{team_id}/analytics
Authorization: Bearer <token>
?date_range=30d&metrics=sessions,collaboration,knowledge&include_users=true
```

**Response:**
```json
{
    "success": true,
    "data": {
        "overview": {
            "total_sessions": 156,
            "total_collaboration_time": 43200000,
            "knowledge_entries": 89,
            "active_members": 8,
            "ai_interactions": 1247
        },
        "trends": {
            "sessions_per_day": [5, 8, 12, 7, 9, 11, 6],
            "collaboration_score": 8.7,
            "knowledge_usage_rate": 0.89
        },
        "top_performers": [
            {
                "user_id": "user_abc123",
                "metrics": {
                    "sessions_shared": 23,
                    "knowledge_contributions": 12,
                    "collaboration_score": 9.2
                }
            }
        ],
        "knowledge_analytics": {
            "most_accessed": [
                {
                    "id": "kb_123",
                    "title": "Enterprise Pricing Guide",
                    "access_count": 45
                }
            ],
            "contribution_rate": 0.75
        }
    }
}
```

### Track Activity

Record team activity for analytics.

```javascript
// IPC Method
const result = await window.api.invoke('team:track-activity', {
    teamId: "team_abc123",
    activity: {
        type: "session_shared",
        metadata: {
            session_id: "session_123",
            participants: 3,
            duration: 1800000
        }
    }
});
```

```http
POST /api/teams/{team_id}/analytics/track
Content-Type: application/json
Authorization: Bearer <token>

{
    "activity": {
        "type": "session_shared",
        "metadata": {
            "session_id": "session_123",
            "participants": 3,
            "duration": 1800000
        }
    }
}
```

### Generate Custom Report

Generate custom analytics reports.

```javascript
// IPC Method
const result = await window.api.invoke('analytics:generate-report', {
    teamId: "team_abc123",
    reportConfig: {
        type: "performance",
        dateRange: "90d",
        metrics: ["sessions", "knowledge", "collaboration"],
        groupBy: "week",
        format: "json"
    }
});
```

```http
POST /api/teams/{team_id}/analytics/reports
Content-Type: application/json
Authorization: Bearer <token>

{
    "type": "performance",
    "date_range": "90d",
    "metrics": ["sessions", "knowledge", "collaboration"],
    "group_by": "week",
    "format": "json"
}
```

---

## WebSocket Real-Time API

### Connection

Connect to the real-time collaboration service.

```javascript
// WebSocket Connection
const ws = new WebSocket('wss://api.mindstream.ai/ws');

// Authentication
ws.send(JSON.stringify({
    type: 'auth',
    token: 'firebase_token',
    user_id: 'user_xyz789',
    team_id: 'team_abc123'
}));
```

### Room Management

#### Join Room
```javascript
ws.send(JSON.stringify({
    type: 'join_room',
    room_id: 'session:session_123',
    metadata: {
        role: 'participant',
        permissions: ['read', 'write']
    }
}));
```

#### Leave Room
```javascript
ws.send(JSON.stringify({
    type: 'leave_room',
    room_id: 'session:session_123'
}));
```

### Real-Time Events

#### Typing Indicators
```javascript
// Send typing indicator
ws.send(JSON.stringify({
    type: 'typing',
    room_id: 'session:session_123',
    typing: true
}));

// Receive typing indicator
{
    type: 'user_typing',
    room_id: 'session:session_123',
    user_id: 'user_abc123',
    typing: true
}
```

#### Live Annotations
```javascript
// Send annotation
ws.send(JSON.stringify({
    type: 'annotation_added',
    room_id: 'session:session_123',
    data: {
        content: 'Important insight',
        timestamp: 120000,
        type: 'highlight'
    }
}));
```

#### Presence Updates
```javascript
// Receive presence update
{
    type: 'presence_update',
    room_id: 'session:session_123',
    users: [
        {
            user_id: 'user_xyz789',
            status: 'active',
            last_seen: 1692119400000
        }
    ]
}
```

### Message Types

| Type | Direction | Description |
|------|-----------|-------------|
| `auth` | Client → Server | Authenticate connection |
| `join_room` | Client → Server | Join collaboration room |
| `leave_room` | Client → Server | Leave collaboration room |
| `typing` | Client → Server | Send typing indicator |
| `annotation_added` | Both | Real-time annotation |
| `note_updated` | Both | Collaborative note update |
| `presence_update` | Server → Client | User presence changes |
| `user_typing` | Server → Client | Typing indicator broadcast |
| `error` | Server → Client | Error message |

---

## Integration APIs

### CRM Integration

#### Sync with Salesforce
```http
POST /api/integrations/salesforce/sync
Content-Type: application/json
Authorization: Bearer <token>

{
    "team_id": "team_abc123",
    "sync_type": "contacts",
    "filters": {
        "modified_since": "2023-08-01T00:00:00Z"
    }
}
```

#### Update CRM Record
```http
PUT /api/integrations/crm/records/{record_id}
Content-Type: application/json
Authorization: Bearer <token>

{
    "fields": {
        "last_interaction": "2023-08-15T10:30:00Z",
        "notes": "Discussed Q4 renewal, positive response",
        "next_follow_up": "2023-08-22T14:00:00Z"
    },
    "source": "mindstream_session",
    "session_id": "session_123"
}
```

### Calendar Integration

#### Create Meeting from Session
```http
POST /api/integrations/calendar/meetings
Content-Type: application/json
Authorization: Bearer <token>

{
    "session_id": "session_123",
    "meeting": {
        "title": "Follow-up: Acme Corp Discussion",
        "start_time": "2023-08-22T14:00:00Z",
        "duration": 3600,
        "attendees": ["john@company.com", "contact@acme.com"],
        "description": "Follow-up meeting based on session insights"
    }
}
```

### Webhook Integration

#### Configure Webhooks
```http
POST /api/teams/{team_id}/webhooks
Content-Type: application/json
Authorization: Bearer <token>

{
    "url": "https://your-app.com/webhooks/mindstream",
    "events": [
        "session.shared",
        "knowledge.created",
        "team.member_joined"
    ],
    "secret": "webhook_secret_key"
}
```

#### Webhook Event Examples

**Session Shared Event:**
```json
{
    "event": "session.shared",
    "timestamp": 1692119400000,
    "data": {
        "team_id": "team_abc123",
        "session_id": "session_123",
        "shared_by": "user_xyz789",
        "participants": ["user_abc123", "user_def456"]
    }
}
```

---

## Error Handling

### Standard Error Response

All API endpoints return errors in a consistent format:

```json
{
    "success": false,
    "error": "PERMISSION_DENIED",
    "message": "Insufficient permissions to access team details",
    "details": {
        "required_permission": "team:read",
        "user_role": "viewer",
        "team_id": "team_abc123"
    },
    "timestamp": 1692119400000,
    "request_id": "req_abc123"
}
```

### Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `AUTHENTICATION_REQUIRED` | 401 | Valid authentication token required |
| `PERMISSION_DENIED` | 403 | Insufficient permissions for operation |
| `TEAM_NOT_FOUND` | 404 | Team does not exist or user lacks access |
| `MEMBER_NOT_FOUND` | 404 | Team member not found |
| `INVITATION_EXPIRED` | 410 | Team invitation has expired |
| `TEAM_LIMIT_EXCEEDED` | 429 | User has reached maximum team limit |
| `RATE_LIMIT_EXCEEDED` | 429 | API rate limit exceeded |
| `VALIDATION_ERROR` | 400 | Request data validation failed |
| `INTERNAL_ERROR` | 500 | Internal server error |
| `SERVICE_UNAVAILABLE` | 503 | Team services temporarily unavailable |

### Retry Logic

```javascript
async function apiWithRetry(operation, maxRetries = 3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            return await operation();
        } catch (error) {
            if (attempt === maxRetries || !isRetryableError(error)) {
                throw error;
            }
            
            const delay = Math.min(1000 * Math.pow(2, attempt), 10000);
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }
}

function isRetryableError(error) {
    return ['INTERNAL_ERROR', 'SERVICE_UNAVAILABLE', 'TIMEOUT'].includes(error.code);
}
```

---

## Rate Limiting & Performance

### Rate Limits

| Endpoint Category | Limit | Window |
|-------------------|-------|--------|
| **Team Management** | 100 requests | 1 hour |
| **Member Operations** | 50 requests | 1 hour |
| **Analytics** | 20 requests | 1 hour |
| **Real-time WebSocket** | 1000 messages | 1 minute |
| **Collaboration** | 200 requests | 1 hour |

### Rate Limit Headers

```http
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 85
X-RateLimit-Reset: 1692123000
X-RateLimit-Window: 3600
```

### Performance Optimization

#### Caching

- **Team Data**: 5-minute cache
- **Member Lists**: 2-minute cache
- **Permissions**: 15-minute cache
- **Analytics**: 10-minute cache

#### Batch Operations

```javascript
// Batch member operations
const result = await window.api.invoke('team:batch-operations', {
    teamId: "team_abc123",
    operations: [
        { type: 'invite', email: 'user1@company.com', role: 'member' },
        { type: 'invite', email: 'user2@company.com', role: 'member' },
        { type: 'update_role', userId: 'user_abc123', role: 'admin' }
    ]
});
```

#### Pagination

```http
GET /api/teams/{team_id}/activity
?limit=50&offset=100&sort=created_at&order=desc
```

**Response:**
```json
{
    "success": true,
    "data": [...],
    "pagination": {
        "total": 500,
        "limit": 50,
        "offset": 100,
        "has_next": true,
        "has_previous": true
    }
}
```

---

## SDK Examples

### JavaScript/TypeScript SDK

```typescript
import { MindStreamAPI } from '@mindstream/api-client';

const api = new MindStreamAPI({
    apiUrl: 'https://api.mindstream.ai',
    authToken: 'firebase_token'
});

// Create team
const team = await api.teams.create({
    name: 'Sales Team Alpha',
    description: 'Customer-facing team'
});

// Invite members
await api.teams.inviteMembers(team.id, [
    { email: 'john@company.com', role: 'admin' },
    { email: 'sarah@company.com', role: 'member' }
]);

// Real-time collaboration
const collaboration = await api.collaboration.shareSession({
    sessionId: 'session_123',
    teamId: team.id,
    participants: ['user_abc123']
});
```

### Python SDK

```python
from mindstream_api import MindStreamClient

client = MindStreamClient(
    api_url='https://api.mindstream.ai',
    auth_token='firebase_token'
)

# Create team
team = client.teams.create(
    name='Sales Team Alpha',
    description='Customer-facing team'
)

# Get analytics
analytics = client.analytics.get_team_metrics(
    team_id=team['id'],
    date_range='30d'
)
```

---

## Testing

### API Testing Examples

```javascript
// Jest test example
describe('Team Management API', () => {
    test('should create team successfully', async () => {
        const teamData = {
            name: 'Test Team',
            description: 'Test team for API testing'
        };
        
        const result = await window.api.invoke('team:create', teamData);
        
        expect(result.success).toBe(true);
        expect(result.data.team.name).toBe(teamData.name);
        expect(result.data.membership.role).toBe('owner');
    });
    
    test('should handle permission denied error', async () => {
        const result = await window.api.invoke('team:delete', 'unauthorized_team');
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('PERMISSION_DENIED');
    });
});
```

### Postman Collection

A comprehensive Postman collection is available for API testing:

```json
{
    "info": {
        "name": "MindStream Glass Team API",
        "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
    },
    "auth": {
        "type": "bearer",
        "bearer": [
            {
                "key": "token",
                "value": "{{firebase_token}}",
                "type": "string"
            }
        ]
    },
    "variable": [
        {
            "key": "base_url",
            "value": "https://api.mindstream.ai"
        }
    ]
}
```

---

*This API documentation is regularly updated. Last update: August 15, 2025*  
*For the latest version and interactive API explorer, visit: https://api.mindstream.ai/docs*