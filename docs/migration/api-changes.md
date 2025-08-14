# API Changes: Firebase to TrailBase Migration

## Overview

This document details all required API layer changes for migrating from Firebase Firestore to TrailBase, including repository pattern updates, service layer modifications, and endpoint restructuring for team-based functionality.

## Repository Layer Changes

### Current Repository Structure
```
src/features/common/repositories/
├── session/
│   ├── firebase.repository.js
│   ├── sqlite.repository.js
│   └── index.js
├── preset/
│   ├── firebase.repository.js  
│   ├── sqlite.repository.js
│   └── index.js
└── user/
    ├── firebase.repository.js
    ├── sqlite.repository.js
    └── index.js
```

### New Repository Structure
```
src/features/common/repositories/
├── base/
│   └── trailbase.repository.js
├── session/
│   ├── trailbase.repository.js
│   └── index.js
├── team/
│   ├── trailbase.repository.js
│   └── index.js
├── preset/
│   ├── trailbase.repository.js
│   └── index.js
├── aiProvider/
│   ├── trailbase.repository.js
│   └── index.js
├── knowledge/
│   ├── trailbase.repository.js
│   └── index.js
└── user/
    ├── trailbase.repository.js
    └── index.js
```

## Base Repository Implementation

### TrailBase Base Repository
```javascript
// src/features/common/repositories/base/trailbase.repository.js
class TrailBaseRepository {
  constructor(tableName, trailbaseClient) {
    this.tableName = tableName;
    this.client = trailbaseClient;
  }

  async findById(id, teamId = null) {
    const query = teamId 
      ? `SELECT * FROM ${this.tableName} WHERE id = ? AND team_id = ?`
      : `SELECT * FROM ${this.tableName} WHERE id = ?`;
    
    const params = teamId ? [id, teamId] : [id];
    const results = await this.client.query(query, params);
    
    return results[0] || null;
  }

  async findAll(filters = {}, teamId = null) {
    let query = `SELECT * FROM ${this.tableName}`;
    const params = [];
    const conditions = [];

    if (teamId) {
      conditions.push('team_id = ?');
      params.push(teamId);
    }

    // Add dynamic filters
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        conditions.push(`${key} = ?`);
        params.push(value);
      }
    });

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' ORDER BY created_at DESC';
    
    return await this.client.query(query, params);
  }

  async create(data, teamId) {
    const fields = Object.keys(data);
    if (teamId) {
      fields.unshift('team_id');
      data = { team_id: teamId, ...data };
    }
    
    const placeholders = fields.map(() => '?').join(', ');
    const query = `
      INSERT INTO ${this.tableName} (${fields.join(', ')})
      VALUES (${placeholders})
      RETURNING *
    `;
    
    const values = fields.map(field => data[field]);
    const results = await this.client.query(query, values);
    
    return results[0];
  }

  async update(id, data, teamId = null) {
    const fields = Object.keys(data);
    const setClause = fields.map(field => `${field} = ?`).join(', ');
    
    let query = `UPDATE ${this.tableName} SET ${setClause}, updated_at = NOW() WHERE id = ?`;
    const params = [...fields.map(field => data[field]), id];
    
    if (teamId) {
      query += ' AND team_id = ?';
      params.push(teamId);
    }
    
    query += ' RETURNING *';
    
    const results = await this.client.query(query, params);
    return results[0] || null;
  }

  async delete(id, teamId = null) {
    let query = `DELETE FROM ${this.tableName} WHERE id = ?`;
    const params = [id];
    
    if (teamId) {
      query += ' AND team_id = ?';
      params.push(teamId);
    }
    
    const result = await this.client.query(query, params);
    return { changes: result.affectedRows || 0 };
  }

  async count(filters = {}, teamId = null) {
    let query = `SELECT COUNT(*) as count FROM ${this.tableName}`;
    const params = [];
    const conditions = [];

    if (teamId) {
      conditions.push('team_id = ?');
      params.push(teamId);
    }

    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        conditions.push(`${key} = ?`);
        params.push(value);
      }
    });

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    const results = await this.client.query(query, params);
    return results[0].count;
  }
}

module.exports = TrailBaseRepository;
```

## Repository Implementations

### Session Repository
```javascript
// src/features/common/repositories/session/trailbase.repository.js
const TrailBaseRepository = require('../base/trailbase.repository');
const { encryptionService } = require('../../services/encryptionService');

class SessionTrailBaseRepository extends TrailBaseRepository {
  constructor(trailbaseClient) {
    super('sessions', trailbaseClient);
  }

  async create(uid, teamId, type = 'ask') {
    const now = new Date();
    const sessionData = {
      created_by: uid,
      title: encryptionService.encrypt(`Session @ ${now.toLocaleTimeString()}`),
      session_type: type,
      participants: JSON.stringify([uid]),
      visibility: 'private',
      started_at: now,
      updated_at: now
    };

    const session = await super.create(sessionData, teamId);
    console.log(`TrailBase: Created session ${session.id} for user ${uid} in team ${teamId}`);
    return session.id;
  }

  async getAllByUserId(uid, teamId) {
    const query = `
      SELECT s.* FROM sessions s
      WHERE s.team_id = ? 
      AND (s.created_by = ? OR ? = ANY(string_to_array(TRIM(s.participants, '[]"'), '","')))
      ORDER BY s.started_at DESC
    `;
    
    const sessions = await this.client.query(query, [teamId, uid, uid]);
    
    return sessions.map(session => ({
      ...session,
      title: encryptionService.decrypt(session.title),
      members: JSON.parse(session.participants || '[]')
    }));
  }

  async updateTitle(id, title, teamId) {
    const encryptedTitle = encryptionService.encrypt(title);
    const result = await this.update(id, { 
      title: encryptedTitle 
    }, teamId);
    
    return result ? { changes: 1 } : { changes: 0 };
  }

  async getOrCreateActive(uid, teamId, requestedType = 'ask') {
    // Find active session for user in team
    const query = `
      SELECT * FROM sessions 
      WHERE team_id = ? 
      AND created_by = ? 
      AND ended_at IS NULL 
      ORDER BY started_at DESC 
      LIMIT 1
    `;
    
    const activeSessions = await this.client.query(query, [teamId, uid]);
    
    if (activeSessions.length > 0) {
      const activeSession = activeSessions[0];
      console.log(`[Repo] Found active TrailBase session ${activeSession.id}`);
      
      const updates = { updated_at: new Date() };
      if (activeSession.session_type === 'ask' && requestedType === 'listen') {
        updates.session_type = 'listen';
        console.log(`[Repo] Promoted TrailBase session ${activeSession.id} to 'listen' type.`);
      }
      
      await this.update(activeSession.id, updates, teamId);
      return activeSession.id;
    } else {
      console.log(`[Repo] No active TrailBase session for user ${uid} in team ${teamId}. Creating new.`);
      return this.create(uid, teamId, requestedType);
    }
  }

  async shareWithTeamMembers(sessionId, teamId, userIds, visibility = 'shared') {
    const currentSession = await this.findById(sessionId, teamId);
    if (!currentSession) {
      throw new Error('Session not found');
    }
    
    const currentParticipants = JSON.parse(currentSession.participants || '[]');
    const newParticipants = [...new Set([...currentParticipants, ...userIds])];
    
    return await this.update(sessionId, {
      participants: JSON.stringify(newParticipants),
      visibility: visibility
    }, teamId);
  }

  async deleteWithRelatedData(id, teamId) {
    const transaction = await this.client.beginTransaction();
    
    try {
      // Delete related data
      await transaction.query('DELETE FROM transcripts WHERE session_id = ?', [id]);
      await transaction.query('DELETE FROM ai_messages WHERE session_id = ?', [id]);
      
      // Delete session
      await transaction.query('DELETE FROM sessions WHERE id = ? AND team_id = ?', [id, teamId]);
      
      await transaction.commit();
      return { success: true };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  async end(id, teamId) {
    const result = await this.update(id, { 
      ended_at: new Date() 
    }, teamId);
    
    return result ? { changes: 1 } : { changes: 0 };
  }

  async touch(id, teamId) {
    const result = await this.update(id, { 
      updated_at: new Date() 
    }, teamId);
    
    return result ? { changes: 1 } : { changes: 0 };
  }

  async endAllActiveSessions(uid, teamId) {
    const query = `
      UPDATE sessions 
      SET ended_at = NOW() 
      WHERE team_id = ? AND created_by = ? AND ended_at IS NULL
    `;
    
    const result = await this.client.query(query, [teamId, uid]);
    console.log(`[Repo] Ended ${result.affectedRows} active session(s) for user ${uid} in team ${teamId}.`);
    
    return { changes: result.affectedRows || 0 };
  }
}

module.exports = SessionTrailBaseRepository;
```

### Team Repository
```javascript
// src/features/common/repositories/team/trailbase.repository.js
const TrailBaseRepository = require('../base/trailbase.repository');

class TeamTrailBaseRepository extends TrailBaseRepository {
  constructor(trailbaseClient) {
    super('teams', trailbaseClient);
  }

  async createTeam(name, createdBy) {
    const slug = this.generateSlug(name);
    const team = await this.create({
      name,
      slug,
      created_by: createdBy
    });

    // Add creator as admin
    await this.client.query(`
      INSERT INTO team_members (team_id, user_id, role)
      VALUES (?, ?, 'admin')
    `, [team.id, createdBy]);

    return team;
  }

  async getTeamsByUser(userId) {
    const query = `
      SELECT t.*, tm.role, tm.joined_at
      FROM teams t
      JOIN team_members tm ON t.id = tm.team_id
      WHERE tm.user_id = ?
      ORDER BY tm.joined_at DESC
    `;
    
    return await this.client.query(query, [userId]);
  }

  async getTeamMembers(teamId) {
    const query = `
      SELECT u.id, u.email, u.display_name, u.avatar_url, 
             tm.role, tm.permissions, tm.joined_at
      FROM users u
      JOIN team_members tm ON u.id = tm.user_id
      WHERE tm.team_id = ?
      ORDER BY tm.joined_at ASC
    `;
    
    return await this.client.query(query, [teamId]);
  }

  async inviteMembers(teamId, userIds, role = 'member') {
    const insertPromises = userIds.map(userId => 
      this.client.query(`
        INSERT INTO team_members (team_id, user_id, role)
        VALUES (?, ?, ?)
        ON CONFLICT (team_id, user_id) 
        DO UPDATE SET role = EXCLUDED.role
      `, [teamId, userId, role])
    );

    await Promise.all(insertPromises);
    return { invited: userIds.length };
  }

  async updateMemberRole(teamId, userId, newRole) {
    const result = await this.client.query(`
      UPDATE team_members 
      SET role = ?
      WHERE team_id = ? AND user_id = ?
    `, [newRole, teamId, userId]);

    return { changes: result.affectedRows || 0 };
  }

  async removeMember(teamId, userId) {
    const result = await this.client.query(`
      DELETE FROM team_members 
      WHERE team_id = ? AND user_id = ?
    `, [teamId, userId]);

    return { changes: result.affectedRows || 0 };
  }

  async getUserRole(teamId, userId) {
    const query = `
      SELECT role, permissions 
      FROM team_members 
      WHERE team_id = ? AND user_id = ?
    `;
    
    const results = await this.client.query(query, [teamId, userId]);
    return results[0] || null;
  }

  generateSlug(name) {
    return name.toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }
}

module.exports = TeamTrailBaseRepository;
```

### AI Provider Repository
```javascript
// src/features/common/repositories/aiProvider/trailbase.repository.js
const TrailBaseRepository = require('../base/trailbase.repository');
const { encryptionService } = require('../../services/encryptionService');

class AIProviderTrailBaseRepository extends TrailBaseRepository {
  constructor(trailbaseClient) {
    super('ai_providers', trailbaseClient);
  }

  async createCustomProvider(teamId, createdBy, config) {
    const providerData = {
      created_by: createdBy,
      name: config.name,
      provider_type: config.provider_type || 'custom',
      base_url: config.base_url,
      api_key_encrypted: encryptionService.encrypt(config.api_key),
      model_config: JSON.stringify(config.model_config || {}),
      is_active: true,
      is_shared: config.is_shared || false
    };

    return await this.create(providerData, teamId);
  }

  async getAvailableProviders(teamId, userId) {
    const query = `
      SELECT * FROM ai_providers 
      WHERE team_id = ? 
      AND (created_by = ? OR is_shared = true)
      AND is_active = true
      ORDER BY created_at DESC
    `;
    
    const providers = await this.client.query(query, [teamId, userId]);
    
    return providers.map(provider => ({
      ...provider,
      api_key_encrypted: undefined, // Don't expose encrypted keys
      model_config: JSON.parse(provider.model_config || '{}')
    }));
  }

  async getProviderWithCredentials(providerId, teamId, userId) {
    const query = `
      SELECT * FROM ai_providers 
      WHERE id = ? AND team_id = ?
      AND (created_by = ? OR is_shared = true)
      AND is_active = true
    `;
    
    const results = await this.client.query(query, [providerId, teamId, userId]);
    const provider = results[0];
    
    if (!provider) return null;

    return {
      ...provider,
      api_key: encryptionService.decrypt(provider.api_key_encrypted),
      model_config: JSON.parse(provider.model_config || '{}')
    };
  }

  async updateProvider(providerId, teamId, createdBy, updates) {
    // Encrypt API key if provided
    if (updates.api_key) {
      updates.api_key_encrypted = encryptionService.encrypt(updates.api_key);
      delete updates.api_key;
    }

    // Stringify model config if provided
    if (updates.model_config && typeof updates.model_config === 'object') {
      updates.model_config = JSON.stringify(updates.model_config);
    }

    const query = `
      UPDATE ai_providers 
      SET ${Object.keys(updates).map(key => `${key} = ?`).join(', ')}, updated_at = NOW()
      WHERE id = ? AND team_id = ? AND created_by = ?
      RETURNING *
    `;

    const values = [...Object.values(updates), providerId, teamId, createdBy];
    const results = await this.client.query(query, values);
    
    return results[0] || null;
  }

  async validateProviderHealth(providerId, teamId, userId) {
    const provider = await this.getProviderWithCredentials(providerId, teamId, userId);
    if (!provider) throw new Error('Provider not found');

    try {
      // Basic health check based on provider type
      switch (provider.provider_type) {
        case 'custom':
          return await this.validateCustomProvider(provider);
        case 'openai':
          return await this.validateOpenAIProvider(provider);
        // Add other provider validations
        default:
          return { healthy: false, error: 'Unsupported provider type' };
      }
    } catch (error) {
      return { healthy: false, error: error.message };
    }
  }

  async validateCustomProvider(provider) {
    const healthUrl = `${provider.base_url}/health`;
    
    try {
      const response = await fetch(healthUrl, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${provider.api_key}`,
          'Content-Type': 'application/json'
        },
        timeout: 5000
      });

      return { 
        healthy: response.ok, 
        status: response.status,
        response_time: Date.now() - startTime
      };
    } catch (error) {
      return { healthy: false, error: error.message };
    }
  }
}

module.exports = AIProviderTrailBaseRepository;
```

## Service Layer Changes

### Updated Session Service
```javascript
// src/features/common/services/sessionService.js
class SessionService {
  constructor(sessionRepository, teamRepository) {
    this.sessionRepo = sessionRepository;
    this.teamRepo = teamRepository;
  }

  async createSession(userId, teamId, type = 'ask') {
    // Validate team membership
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    if (!userRole) {
      throw new Error('User is not a member of this team');
    }

    return await this.sessionRepo.create(userId, teamId, type);
  }

  async getSessionsForUser(userId, teamId, options = {}) {
    // Validate team membership
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    if (!userRole) {
      throw new Error('User is not a member of this team');
    }

    return await this.sessionRepo.getAllByUserId(userId, teamId);
  }

  async shareSessionWithTeam(sessionId, teamId, userId, targetUserIds) {
    // Validate ownership or admin role
    const session = await this.sessionRepo.findById(sessionId, teamId);
    if (!session) {
      throw new Error('Session not found');
    }

    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    const canShare = session.created_by === userId || userRole?.role === 'admin';
    
    if (!canShare) {
      throw new Error('Permission denied: Cannot share session');
    }

    return await this.sessionRepo.shareWithTeamMembers(sessionId, teamId, targetUserIds);
  }

  async getActiveSession(userId, teamId, requestedType = 'ask') {
    return await this.sessionRepo.getOrCreateActive(userId, teamId, requestedType);
  }

  async endSession(sessionId, teamId, userId) {
    const session = await this.sessionRepo.findById(sessionId, teamId);
    if (!session) {
      throw new Error('Session not found');
    }

    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    const canEnd = session.created_by === userId || userRole?.role === 'admin';
    
    if (!canEnd) {
      throw new Error('Permission denied: Cannot end session');
    }

    return await this.sessionRepo.end(sessionId, teamId);
  }
}

module.exports = SessionService;
```

### New Team Service
```javascript
// src/features/common/services/teamService.js
class TeamService {
  constructor(teamRepository, userRepository) {
    this.teamRepo = teamRepository;
    this.userRepo = userRepository;
  }

  async createTeam(name, createdBy) {
    const team = await this.teamRepo.createTeam(name, createdBy);
    
    // Update user's default team if they don't have one
    const user = await this.userRepo.findById(createdBy);
    if (!user.default_team_id) {
      await this.userRepo.update(createdBy, { default_team_id: team.id });
    }

    return team;
  }

  async getUserTeams(userId) {
    return await this.teamRepo.getTeamsByUser(userId);
  }

  async inviteUsersToTeam(teamId, inviterUserId, emails, role = 'member') {
    // Verify inviter is admin
    const inviterRole = await this.teamRepo.getUserRole(teamId, inviterUserId);
    if (inviterRole?.role !== 'admin') {
      throw new Error('Permission denied: Only team admins can invite users');
    }

    // Find or create users by email
    const userIds = [];
    for (const email of emails) {
      let user = await this.userRepo.findByEmail(email);
      if (!user) {
        // Create user account - in real implementation, send invitation email
        user = await this.userRepo.create({
          email,
          display_name: email.split('@')[0]
        });
      }
      userIds.push(user.id);
    }

    return await this.teamRepo.inviteMembers(teamId, userIds, role);
  }

  async updateMemberRole(teamId, adminUserId, targetUserId, newRole) {
    // Verify admin permissions
    const adminRole = await this.teamRepo.getUserRole(teamId, adminUserId);
    if (adminRole?.role !== 'admin') {
      throw new Error('Permission denied: Only team admins can change roles');
    }

    return await this.teamRepo.updateMemberRole(teamId, targetUserId, newRole);
  }

  async getTeamMembers(teamId, userId) {
    // Verify team membership
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    if (!userRole) {
      throw new Error('Permission denied: User is not a team member');
    }

    return await this.teamRepo.getTeamMembers(teamId);
  }

  async removeTeamMember(teamId, adminUserId, targetUserId) {
    // Verify admin permissions
    const adminRole = await this.teamRepo.getUserRole(teamId, adminUserId);
    if (adminRole?.role !== 'admin') {
      throw new Error('Permission denied: Only team admins can remove members');
    }

    return await this.teamRepo.removeMember(teamId, targetUserId);
  }
}

module.exports = TeamService;
```

### Enhanced AI Provider Service
```javascript
// src/features/common/services/aiProviderService.js
class AIProviderService {
  constructor(aiProviderRepository, teamRepository) {
    this.providerRepo = aiProviderRepository;
    this.teamRepo = teamRepository;
  }

  async registerCustomProvider(teamId, userId, providerConfig) {
    // Validate team membership and permissions
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    if (!userRole) {
      throw new Error('User is not a member of this team');
    }

    // Validate provider configuration
    await this.validateProviderConfig(providerConfig);

    const provider = await this.providerRepo.createCustomProvider(
      teamId, 
      userId, 
      providerConfig
    );

    // Test the provider
    const healthCheck = await this.providerRepo.validateProviderHealth(
      provider.id, 
      teamId, 
      userId
    );

    return {
      provider,
      healthCheck
    };
  }

  async getAvailableProviders(teamId, userId) {
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    if (!userRole) {
      throw new Error('User is not a member of this team');
    }

    return await this.providerRepo.getAvailableProviders(teamId, userId);
  }

  async updateProvider(providerId, teamId, userId, updates) {
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    if (!userRole) {
      throw new Error('User is not a member of this team');
    }

    // Validate configuration if provided
    if (updates.model_config || updates.base_url) {
      await this.validateProviderConfig(updates);
    }

    return await this.providerRepo.updateProvider(
      providerId, 
      teamId, 
      userId, 
      updates
    );
  }

  async processAIRequest(providerId, teamId, userId, prompt, options = {}) {
    const provider = await this.providerRepo.getProviderWithCredentials(
      providerId, 
      teamId, 
      userId
    );

    if (!provider) {
      throw new Error('AI Provider not found or access denied');
    }

    // Create provider instance using the factory
    const { AIProviderFactory } = require('../ai/factory');
    const aiProvider = await AIProviderFactory.createProvider(provider);

    // Process the request
    const startTime = Date.now();
    try {
      const response = await aiProvider.generateContent(prompt, options);
      const processingTime = Date.now() - startTime;

      // Log usage for analytics
      await this.logProviderUsage(providerId, processingTime, response.tokens);

      return response;
    } catch (error) {
      await this.logProviderError(providerId, error);
      throw error;
    }
  }

  async validateProviderConfig(config) {
    if (config.provider_type === 'custom') {
      if (!config.base_url) {
        throw new Error('Base URL is required for custom providers');
      }
      
      if (!config.api_key) {
        throw new Error('API key is required for custom providers');
      }

      // Validate URL format
      try {
        new URL(config.base_url);
      } catch (error) {
        throw new Error('Invalid base URL format');
      }
    }

    return true;
  }

  async logProviderUsage(providerId, processingTime, tokens = 0) {
    // Implementation for usage analytics
    // This could write to a separate analytics table
  }

  async logProviderError(providerId, error) {
    // Implementation for error tracking
    // This could write to an error log table
  }
}

module.exports = AIProviderService;
```

## API Endpoint Changes

### Authentication Middleware Update
```javascript
// src/middleware/auth.js
class AuthMiddleware {
  static async verifyTeamAccess(req, res, next) {
    try {
      const { teamId } = req.params;
      const userId = req.user.id; // From JWT token

      if (!teamId) {
        return res.status(400).json({ error: 'Team ID required' });
      }

      const teamRepo = new TeamTrailBaseRepository(trailbaseClient);
      const userRole = await teamRepo.getUserRole(teamId, userId);

      if (!userRole) {
        return res.status(403).json({ error: 'Access denied to team' });
      }

      req.team = { id: teamId };
      req.userRole = userRole;
      next();
    } catch (error) {
      res.status(500).json({ error: 'Team access verification failed' });
    }
  }

  static requireRole(requiredRole) {
    return (req, res, next) => {
      const userRole = req.userRole?.role;
      
      if (!userRole) {
        return res.status(403).json({ error: 'Role information not available' });
      }

      const roleHierarchy = { admin: 3, member: 2, viewer: 1 };
      const requiredLevel = roleHierarchy[requiredRole];
      const userLevel = roleHierarchy[userRole];

      if (userLevel < requiredLevel) {
        return res.status(403).json({ 
          error: `Insufficient permissions. Required: ${requiredRole}, Current: ${userRole}` 
        });
      }

      next();
    };
  }
}
```

### Updated API Routes
```javascript
// routes/sessions.js
const express = require('express');
const router = express.Router();
const { AuthMiddleware } = require('../middleware/auth');
const SessionService = require('../services/sessionService');

// All session routes require team context
router.use('/:teamId/*', AuthMiddleware.verifyTeamAccess);

// Get team sessions
router.get('/:teamId/sessions', async (req, res) => {
  try {
    const { teamId } = req.params;
    const userId = req.user.id;
    
    const sessions = await SessionService.getSessionsForUser(userId, teamId);
    res.json(sessions);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create new session
router.post('/:teamId/sessions', async (req, res) => {
  try {
    const { teamId } = req.params;
    const { type = 'ask' } = req.body;
    const userId = req.user.id;
    
    const sessionId = await SessionService.createSession(userId, teamId, type);
    res.json({ sessionId });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Share session with team members
router.post('/:teamId/sessions/:sessionId/share', 
  AuthMiddleware.requireRole('member'),
  async (req, res) => {
    try {
      const { teamId, sessionId } = req.params;
      const { userIds } = req.body;
      const userId = req.user.id;
      
      const result = await SessionService.shareSessionWithTeam(
        sessionId, 
        teamId, 
        userId, 
        userIds
      );
      
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

// Get active session
router.get('/:teamId/sessions/active', async (req, res) => {
  try {
    const { teamId } = req.params;
    const { type = 'ask' } = req.query;
    const userId = req.user.id;
    
    const sessionId = await SessionService.getActiveSession(userId, teamId, type);
    res.json({ sessionId });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
```

### Team Management Routes
```javascript
// routes/teams.js
const express = require('express');
const router = express.Router();
const TeamService = require('../services/teamService');
const { AuthMiddleware } = require('../middleware/auth');

// Get user's teams
router.get('/my-teams', async (req, res) => {
  try {
    const userId = req.user.id;
    const teams = await TeamService.getUserTeams(userId);
    res.json(teams);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create new team
router.post('/', async (req, res) => {
  try {
    const { name } = req.body;
    const createdBy = req.user.id;
    
    if (!name) {
      return res.status(400).json({ error: 'Team name is required' });
    }
    
    const team = await TeamService.createTeam(name, createdBy);
    res.json(team);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Team-specific routes require team access
router.use('/:teamId/*', AuthMiddleware.verifyTeamAccess);

// Get team members
router.get('/:teamId/members', async (req, res) => {
  try {
    const { teamId } = req.params;
    const userId = req.user.id;
    
    const members = await TeamService.getTeamMembers(teamId, userId);
    res.json(members);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Invite team members (admin only)
router.post('/:teamId/invite', 
  AuthMiddleware.requireRole('admin'),
  async (req, res) => {
    try {
      const { teamId } = req.params;
      const { emails, role = 'member' } = req.body;
      const inviterUserId = req.user.id;
      
      const result = await TeamService.inviteUsersToTeam(
        teamId, 
        inviterUserId, 
        emails, 
        role
      );
      
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

// Update member role (admin only)
router.put('/:teamId/members/:memberId/role',
  AuthMiddleware.requireRole('admin'),
  async (req, res) => {
    try {
      const { teamId, memberId } = req.params;
      const { role } = req.body;
      const adminUserId = req.user.id;
      
      const result = await TeamService.updateMemberRole(
        teamId, 
        adminUserId, 
        memberId, 
        role
      );
      
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

module.exports = router;
```

### AI Provider Routes
```javascript
// routes/ai-providers.js
const express = require('express');
const router = express.Router();
const AIProviderService = require('../services/aiProviderService');
const { AuthMiddleware } = require('../middleware/auth');

// Team-specific routes
router.use('/:teamId/*', AuthMiddleware.verifyTeamAccess);

// Get available providers
router.get('/:teamId/providers', async (req, res) => {
  try {
    const { teamId } = req.params;
    const userId = req.user.id;
    
    const providers = await AIProviderService.getAvailableProviders(teamId, userId);
    res.json(providers);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Register custom provider
router.post('/:teamId/providers', 
  AuthMiddleware.requireRole('member'),
  async (req, res) => {
    try {
      const { teamId } = req.params;
      const userId = req.user.id;
      const providerConfig = req.body;
      
      const result = await AIProviderService.registerCustomProvider(
        teamId, 
        userId, 
        providerConfig
      );
      
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

// Process AI request
router.post('/:teamId/providers/:providerId/generate',
  async (req, res) => {
    try {
      const { teamId, providerId } = req.params;
      const { prompt, options = {} } = req.body;
      const userId = req.user.id;
      
      const response = await AIProviderService.processAIRequest(
        providerId,
        teamId,
        userId,
        prompt,
        options
      );
      
      res.json(response);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

// Test provider health
router.get('/:teamId/providers/:providerId/health',
  async (req, res) => {
    try {
      const { teamId, providerId } = req.params;
      const userId = req.user.id;
      
      const healthCheck = await AIProviderService.validateProviderHealth(
        providerId,
        teamId,
        userId
      );
      
      res.json(healthCheck);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

module.exports = router;
```

## Migration Compatibility Layer

### Legacy API Adapter
```javascript
// services/legacyAPIAdapter.js
class LegacyAPIAdapter {
  constructor(trailbaseService) {
    this.trailbase = trailbaseService;
  }

  // Convert TrailBase response to Firebase-style format
  adaptSessionResponse(trailbaseSession, userId) {
    return {
      id: trailbaseSession.id,
      uid: trailbaseSession.created_by,
      members: JSON.parse(trailbaseSession.participants || '[]'),
      title: trailbaseSession.title, // Already decrypted by repository
      session_type: trailbaseSession.session_type,
      started_at: {
        seconds: Math.floor(trailbaseSession.started_at.getTime() / 1000),
        nanoseconds: (trailbaseSession.started_at.getTime() % 1000) * 1000000
      },
      updated_at: {
        seconds: Math.floor(trailbaseSession.updated_at.getTime() / 1000),
        nanoseconds: (trailbaseSession.updated_at.getTime() % 1000) * 1000000
      },
      ended_at: trailbaseSession.ended_at ? {
        seconds: Math.floor(trailbaseSession.ended_at.getTime() / 1000),
        nanoseconds: (trailbaseSession.ended_at.getTime() % 1000) * 1000000
      } : null
    };
  }

  // Maintain backward compatibility for existing client code
  async getSessionsLegacy(uid) {
    // Get user's default team
    const user = await this.trailbase.userRepo.findById(uid);
    if (!user || !user.default_team_id) {
      return [];
    }

    const sessions = await this.trailbase.sessionRepo.getAllByUserId(uid, user.default_team_id);
    return sessions.map(session => this.adaptSessionResponse(session, uid));
  }
}

module.exports = LegacyAPIAdapter;
```

## Client-Side Changes

### Updated API Client
```javascript
// utils/api.ts (for pickleglass_web)
class GlassAPI {
  constructor(baseUrl, authToken) {
    this.baseUrl = baseUrl;
    this.authToken = authToken;
    this.currentTeamId = null;
  }

  setCurrentTeam(teamId) {
    this.currentTeamId = teamId;
  }

  async getSessions() {
    if (!this.currentTeamId) {
      throw new Error('No team selected');
    }

    const response = await fetch(`${this.baseUrl}/api/v1/${this.currentTeamId}/sessions`, {
      headers: {
        'Authorization': `Bearer ${this.authToken}`,
        'Content-Type': 'application/json'
      }
    });

    return await response.json();
  }

  async createSession(type = 'ask') {
    if (!this.currentTeamId) {
      throw new Error('No team selected');
    }

    const response = await fetch(`${this.baseUrl}/api/v1/${this.currentTeamId}/sessions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.authToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ type })
    });

    return await response.json();
  }

  async getTeams() {
    const response = await fetch(`${this.baseUrl}/api/v1/teams/my-teams`, {
      headers: {
        'Authorization': `Bearer ${this.authToken}`,
        'Content-Type': 'application/json'
      }
    });

    return await response.json();
  }

  async getAIProviders() {
    if (!this.currentTeamId) {
      throw new Error('No team selected');
    }

    const response = await fetch(`${this.baseUrl}/api/v1/${this.currentTeamId}/providers`, {
      headers: {
        'Authorization': `Bearer ${this.authToken}`,
        'Content-Type': 'application/json'
      }
    });

    return await response.json();
  }
}

export default GlassAPI;
```

---

**Document Version**: 1.0  
**Last Updated**: 2025-08-14  
**Implementation Timeline**: Week 3-4 of migration plan