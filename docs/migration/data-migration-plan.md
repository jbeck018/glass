# Data Migration Plan: Firebase to TrailBase

## Overview

This document provides a comprehensive step-by-step plan for migrating all data from Firebase Firestore to TrailBase while maintaining data integrity, preserving encryption, and ensuring zero downtime for users.

## Migration Scope

### Data to Migrate

#### Firebase Collections
1. **sessions**: User sessions with encrypted titles and metadata
2. **sessions/{id}/transcripts**: Real-time transcripts with speaker identification
3. **sessions/{id}/ai_messages**: AI responses with provider information
4. **sessions/{id}/summary**: Session summaries and insights
5. **users**: User profiles and preferences
6. **presets**: User-created prompt presets (from Firebase backup)

#### SQLite Tables (Local)
1. **prompt_presets**: User prompt templates and defaults
2. **provider_settings**: AI provider configurations
3. **user_settings**: Application preferences
4. **ollama_models**: Local AI model configurations
5. **whisper_models**: Speech-to-text model settings
6. **permissions**: User permissions and access controls

### Data Integrity Requirements
- Preserve all encryption for sensitive data
- Maintain referential integrity across related records
- Preserve timestamps with timezone information
- Validate data completeness post-migration
- Generate audit trail for migration process

## Pre-Migration Analysis

### Data Discovery Script
```javascript
// scripts/analyze-firebase-data.js
const admin = require('firebase-admin');

class DataAnalyzer {
  async analyzeFirebaseData() {
    const db = admin.firestore();
    const analysis = {
      collections: {},
      totalDocuments: 0,
      dataVolume: 0
    };
    
    // Analyze sessions collection
    const sessionsRef = db.collection('sessions');
    const sessionsSnapshot = await sessionsRef.get();
    
    analysis.collections.sessions = {
      count: sessionsSnapshot.size,
      subcollections: {}
    };
    
    // Analyze subcollections for each session
    for (const sessionDoc of sessionsSnapshot.docs) {
      const sessionId = sessionDoc.id;
      
      // Analyze transcripts
      const transcriptsRef = sessionsRef.doc(sessionId).collection('transcripts');
      const transcriptsSnapshot = await transcriptsRef.get();
      
      // Analyze AI messages
      const aiMessagesRef = sessionsRef.doc(sessionId).collection('ai_messages');
      const aiMessagesSnapshot = await aiMessagesRef.get();
      
      // Analyze summaries
      const summaryRef = sessionsRef.doc(sessionId).collection('summary');
      const summarySnapshot = await summaryRef.get();
      
      analysis.collections.sessions.subcollections[sessionId] = {
        transcripts: transcriptsSnapshot.size,
        ai_messages: aiMessagesSnapshot.size,
        summary: summarySnapshot.size
      };
    }
    
    return analysis;
  }
  
  async analyzeSQLiteData() {
    const sqlite = require('better-sqlite3');
    const db = sqlite('./user_data.db');
    
    const analysis = {
      tables: {},
      totalRows: 0
    };
    
    const tables = ['prompt_presets', 'provider_settings', 'user_settings', 
                   'ollama_models', 'whisper_models', 'permissions'];
    
    for (const table of tables) {
      const count = db.prepare(`SELECT COUNT(*) as count FROM ${table}`).get();
      analysis.tables[table] = count.count;
      analysis.totalRows += count.count;
    }
    
    return analysis;
  }
}
```

### Data Volume Assessment
```bash
#!/bin/bash
# scripts/estimate-migration-time.sh

echo "=== Firebase Data Volume Assessment ==="
node scripts/analyze-firebase-data.js > firebase-analysis.json

echo "=== SQLite Data Volume Assessment ==="
find . -name "*.db" -exec ls -lh {} \; | awk '{print $5 " " $9}'

echo "=== Estimated Migration Time ==="
# Based on 1000 documents per minute processing rate
node -e "
const analysis = require('./firebase-analysis.json');
const totalDocs = analysis.totalDocuments;
const estimatedMinutes = Math.ceil(totalDocs / 1000);
console.log(\`Estimated migration time: \${estimatedMinutes} minutes\`);
"
```

## Migration Architecture

### Migration Service Design
```javascript
// services/migrationService.js
class MigrationService {
  constructor(firebaseAdmin, trailbaseClient, sqliteClient) {
    this.firebase = firebaseAdmin;
    this.trailbase = trailbaseClient;
    this.sqlite = sqliteClient;
    this.batchSize = 100;
    this.progress = new MigrationProgress();
  }
  
  async executeMigration() {
    try {
      await this.progress.initialize();
      
      // Phase 1: Users and Teams
      await this.migrateUsers();
      await this.createDefaultTeams();
      
      // Phase 2: AI Providers
      await this.migrateAIProviders();
      
      // Phase 3: Presets
      await this.migratePresets();
      
      // Phase 4: Sessions (main data)
      await this.migrateSessions();
      
      // Phase 5: Verification
      await this.verifyMigration();
      
    } catch (error) {
      await this.handleMigrationError(error);
      throw error;
    }
  }
}
```

### Migration Progress Tracking
```javascript
class MigrationProgress {
  constructor() {
    this.phases = [
      { name: 'users', total: 0, completed: 0 },
      { name: 'teams', total: 0, completed: 0 },
      { name: 'providers', total: 0, completed: 0 },
      { name: 'presets', total: 0, completed: 0 },
      { name: 'sessions', total: 0, completed: 0 },
      { name: 'transcripts', total: 0, completed: 0 },
      { name: 'ai_messages', total: 0, completed: 0 }
    ];
  }
  
  async updateProgress(phase, completed) {
    const phaseData = this.phases.find(p => p.name === phase);
    if (phaseData) {
      phaseData.completed = completed;
      await this.persistProgress();
      await this.notifyProgress();
    }
  }
  
  calculateOverallProgress() {
    const totalItems = this.phases.reduce((sum, phase) => sum + phase.total, 0);
    const completedItems = this.phases.reduce((sum, phase) => sum + phase.completed, 0);
    return totalItems > 0 ? (completedItems / totalItems) * 100 : 0;
  }
}
```

## Migration Steps

### Phase 1: User and Team Migration

#### Step 1.1: Extract User Data
```javascript
async function extractFirebaseUsers() {
  const usersData = [];
  const db = admin.firestore();
  
  // Firebase doesn't store user profiles in Firestore by default
  // We'll need to reconstruct from session ownership
  const sessionsRef = db.collection('sessions');
  const snapshot = await sessionsRef.get();
  
  const uniqueUsers = new Set();
  snapshot.forEach(doc => {
    const data = doc.data();
    if (data.uid) uniqueUsers.add(data.uid);
    if (data.members) {
      data.members.forEach(member => uniqueUsers.add(member));
    }
  });
  
  // Get user details from Firebase Auth
  for (const uid of uniqueUsers) {
    try {
      const userRecord = await admin.auth().getUser(uid);
      usersData.push({
        firebase_uid: uid,
        email: userRecord.email,
        display_name: userRecord.displayName,
        created_at: new Date(userRecord.metadata.creationTime)
      });
    } catch (error) {
      console.warn(`Could not fetch user ${uid}:`, error.message);
    }
  }
  
  return usersData;
}
```

#### Step 1.2: Create TrailBase Users
```javascript
async function createTrailBaseUsers(usersData) {
  const userMappings = new Map(); // firebase_uid -> trailbase_uuid
  
  for (const userData of usersData) {
    try {
      const trailbaseUser = await trailbaseClient.query(`
        INSERT INTO users (email, display_name, created_at, firebase_uid)
        VALUES (?, ?, ?, ?)
        RETURNING id
      `, [
        userData.email,
        userData.display_name,
        userData.created_at,
        userData.firebase_uid
      ]);
      
      userMappings.set(userData.firebase_uid, trailbaseUser[0].id);
      await migrationProgress.updateProgress('users', userMappings.size);
      
    } catch (error) {
      console.error(`Failed to create user ${userData.email}:`, error);
      // Log for manual resolution
    }
  }
  
  return userMappings;
}
```

#### Step 1.3: Create Default Teams
```javascript
async function createDefaultTeams(userMappings) {
  const teamMappings = new Map(); // user_id -> default_team_id
  
  for (const [firebaseUid, trailbaseUserId] of userMappings) {
    try {
      // Create personal team for each user
      const team = await trailbaseClient.query(`
        INSERT INTO teams (name, slug, created_by)
        VALUES (?, ?, ?)
        RETURNING id
      `, [
        `Personal Team`,
        `user-${trailbaseUserId}`,
        trailbaseUserId
      ]);
      
      const teamId = team[0].id;
      
      // Add user as admin of their team
      await trailbaseClient.query(`
        INSERT INTO team_members (team_id, user_id, role)
        VALUES (?, ?, 'admin')
      `, [teamId, trailbaseUserId]);
      
      // Update user's default team
      await trailbaseClient.query(`
        UPDATE users SET default_team_id = ? WHERE id = ?
      `, [teamId, trailbaseUserId]);
      
      teamMappings.set(trailbaseUserId, teamId);
      
    } catch (error) {
      console.error(`Failed to create team for user ${trailbaseUserId}:`, error);
    }
  }
  
  return teamMappings;
}
```

### Phase 2: AI Provider Migration

#### Step 2.1: Extract SQLite Provider Settings
```javascript
async function extractSQLiteProviders() {
  const db = sqliteClient.getDb();
  const providers = db.prepare(`
    SELECT * FROM provider_settings
  `).all();
  
  return providers.map(provider => ({
    user_firebase_uid: provider.uid,
    provider_type: provider.provider_type,
    api_key_encrypted: provider.api_key,
    model_config: JSON.parse(provider.model_config || '{}'),
    is_active: provider.is_active === 1
  }));
}
```

#### Step 2.2: Migrate to TrailBase AI Providers
```javascript
async function migrateAIProviders(providersData, userMappings, teamMappings) {
  for (const providerData of providersData) {
    try {
      const trailbaseUserId = userMappings.get(providerData.user_firebase_uid);
      const teamId = teamMappings.get(trailbaseUserId);
      
      if (!trailbaseUserId || !teamId) {
        console.warn(`Skipping provider for unknown user: ${providerData.user_firebase_uid}`);
        continue;
      }
      
      await trailbaseClient.query(`
        INSERT INTO ai_providers (
          team_id, created_by, name, provider_type, 
          api_key_encrypted, model_config, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [
        teamId,
        trailbaseUserId,
        `${providerData.provider_type.toUpperCase()} Provider`,
        providerData.provider_type,
        providerData.api_key_encrypted,
        JSON.stringify(providerData.model_config),
        providerData.is_active
      ]);
      
    } catch (error) {
      console.error(`Failed to migrate provider:`, error);
    }
  }
}
```

### Phase 3: Preset Migration

#### Step 3.1: Extract Presets from Both Sources
```javascript
async function extractPresets() {
  const allPresets = [];
  
  // SQLite presets
  const db = sqliteClient.getDb();
  const sqlitePresets = db.prepare(`
    SELECT * FROM prompt_presets
  `).all();
  
  allPresets.push(...sqlitePresets.map(preset => ({
    source: 'sqlite',
    user_firebase_uid: preset.uid,
    title: preset.title,
    prompt: preset.prompt,
    is_default: preset.is_default === 1
  })));
  
  // Firebase presets (if any were backed up there)
  // This would depend on your specific Firebase structure
  
  return allPresets;
}
```

#### Step 3.2: Migrate Presets to TrailBase
```javascript
async function migratePresets(presetsData, userMappings, teamMappings) {
  for (const presetData of presetsData) {
    try {
      const trailbaseUserId = userMappings.get(presetData.user_firebase_uid);
      const teamId = teamMappings.get(trailbaseUserId);
      
      if (!trailbaseUserId) continue;
      
      await trailbaseClient.query(`
        INSERT INTO presets (
          team_id, created_by, title, prompt, is_default, is_shared
        ) VALUES (?, ?, ?, ?, ?, ?)
      `, [
        teamId,
        trailbaseUserId,
        presetData.title,
        presetData.prompt, // Keep encrypted if it was encrypted
        presetData.is_default,
        false // Default to not shared
      ]);
      
    } catch (error) {
      console.error(`Failed to migrate preset:`, error);
    }
  }
}
```

### Phase 4: Session Migration (Main Data)

#### Step 4.1: Extract Sessions with Subcollections
```javascript
async function extractFirebaseSessions() {
  const db = admin.firestore();
  const sessionsData = [];
  
  const sessionsRef = db.collection('sessions');
  const sessionsSnapshot = await sessionsRef.orderBy('started_at').get();
  
  for (const sessionDoc of sessionsSnapshot.docs) {
    const sessionData = sessionDoc.data();
    const sessionId = sessionDoc.id;
    
    // Extract subcollection data
    const [transcriptsSnapshot, aiMessagesSnapshot, summarySnapshot] = await Promise.all([
      sessionsRef.doc(sessionId).collection('transcripts').orderBy('created_at').get(),
      sessionsRef.doc(sessionId).collection('ai_messages').orderBy('created_at').get(),
      sessionsRef.doc(sessionId).collection('summary').get()
    ]);
    
    sessionsData.push({
      firebase_id: sessionId,
      ...sessionData,
      transcripts: transcriptsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })),
      ai_messages: aiMessagesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })),
      summary: summarySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
    });
  }
  
  return sessionsData;
}
```

#### Step 4.2: Migrate Sessions in Batches
```javascript
async function migrateSessions(sessionsData, userMappings, teamMappings) {
  const sessionMappings = new Map(); // firebase_session_id -> trailbase_session_id
  
  // Process in batches to avoid memory issues
  const batches = chunkArray(sessionsData, 50);
  
  for (const batch of batches) {
    await Promise.all(batch.map(async (sessionData) => {
      try {
        const trailbaseUserId = userMappings.get(sessionData.uid);
        const teamId = teamMappings.get(trailbaseUserId);
        
        if (!trailbaseUserId || !teamId) {
          console.warn(`Skipping session ${sessionData.firebase_id} - user not found`);
          return;
        }
        
        // Create main session
        const sessionResult = await trailbaseClient.query(`
          INSERT INTO sessions (
            team_id, created_by, title, session_type,
            participants, started_at, ended_at, metadata
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          RETURNING id
        `, [
          teamId,
          trailbaseUserId,
          sessionData.title, // Keep encrypted
          sessionData.session_type,
          JSON.stringify([trailbaseUserId]), // Convert members to participants
          new Date(sessionData.started_at.seconds * 1000),
          sessionData.ended_at ? new Date(sessionData.ended_at.seconds * 1000) : null,
          JSON.stringify(sessionData.metadata || {})
        ]);
        
        const newSessionId = sessionResult[0].id;
        sessionMappings.set(sessionData.firebase_id, newSessionId);
        
        // Migrate transcripts
        await migrateTranscripts(sessionData.transcripts, newSessionId);
        
        // Migrate AI messages
        await migrateAIMessages(sessionData.ai_messages, newSessionId);
        
        // Update progress
        await migrationProgress.updateProgress('sessions', sessionMappings.size);
        
      } catch (error) {
        console.error(`Failed to migrate session ${sessionData.firebase_id}:`, error);
      }
    }));
  }
  
  return sessionMappings;
}
```

#### Step 4.3: Migrate Transcripts
```javascript
async function migrateTranscripts(transcriptsData, sessionId) {
  for (const transcript of transcriptsData) {
    try {
      await trailbaseClient.query(`
        INSERT INTO transcripts (
          session_id, speaker_id, content, confidence, 
          timestamp_offset, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)
      `, [
        sessionId,
        transcript.speaker || 'unknown',
        transcript.text, // Keep encrypted
        transcript.confidence,
        transcript.timestamp || 0,
        new Date(transcript.created_at.seconds * 1000)
      ]);
    } catch (error) {
      console.error(`Failed to migrate transcript:`, error);
    }
  }
}
```

#### Step 4.4: Migrate AI Messages
```javascript
async function migrateAIMessages(aiMessagesData, sessionId) {
  // First, find or create a default AI provider for legacy data
  const defaultProvider = await trailbaseClient.query(`
    SELECT id FROM ai_providers WHERE name = 'Legacy Provider' LIMIT 1
  `);
  
  let defaultProviderId = defaultProvider[0]?.id;
  
  if (!defaultProviderId) {
    const newProvider = await trailbaseClient.query(`
      INSERT INTO ai_providers (name, provider_type, is_active)
      VALUES ('Legacy Provider', 'openai', true)
      RETURNING id
    `);
    defaultProviderId = newProvider[0].id;
  }
  
  for (const aiMessage of aiMessagesData) {
    try {
      await trailbaseClient.query(`
        INSERT INTO ai_messages (
          session_id, provider_id, prompt_text, response_text,
          model_used, tokens_used, processing_time_ms, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        sessionId,
        defaultProviderId,
        aiMessage.prompt || '', // Keep encrypted
        aiMessage.response || '', // Keep encrypted
        aiMessage.model || 'unknown',
        aiMessage.tokens || 0,
        aiMessage.processing_time || 0,
        new Date(aiMessage.created_at.seconds * 1000)
      ]);
    } catch (error) {
      console.error(`Failed to migrate AI message:`, error);
    }
  }
}
```

## Data Validation and Verification

### Migration Verification Script
```javascript
class MigrationVerifier {
  async verifyMigration(originalData, userMappings) {
    const report = {
      users: { expected: 0, migrated: 0, missing: [] },
      sessions: { expected: 0, migrated: 0, missing: [] },
      transcripts: { expected: 0, migrated: 0 },
      ai_messages: { expected: 0, migrated: 0 }
    };
    
    // Verify users
    report.users.expected = userMappings.size;
    const migratedUsers = await trailbaseClient.query('SELECT COUNT(*) as count FROM users');
    report.users.migrated = migratedUsers[0].count;
    
    // Verify sessions
    const originalSessions = await this.countFirebaseSessions();
    report.sessions.expected = originalSessions;
    const migratedSessions = await trailbaseClient.query('SELECT COUNT(*) as count FROM sessions');
    report.sessions.migrated = migratedSessions[0].count;
    
    // Verify transcripts
    const originalTranscripts = await this.countFirebaseTranscripts();
    report.transcripts.expected = originalTranscripts;
    const migratedTranscripts = await trailbaseClient.query('SELECT COUNT(*) as count FROM transcripts');
    report.transcripts.migrated = migratedTranscripts[0].count;
    
    // Verify AI messages
    const originalAIMessages = await this.countFirebaseAIMessages();
    report.ai_messages.expected = originalAIMessages;
    const migratedAIMessages = await trailbaseClient.query('SELECT COUNT(*) as count FROM ai_messages');
    report.ai_messages.migrated = migratedAIMessages[0].count;
    
    return report;
  }
  
  async validateDataIntegrity() {
    // Check for orphaned records
    const orphanedTranscripts = await trailbaseClient.query(`
      SELECT COUNT(*) as count FROM transcripts t
      LEFT JOIN sessions s ON t.session_id = s.id
      WHERE s.id IS NULL
    `);
    
    const orphanedAIMessages = await trailbaseClient.query(`
      SELECT COUNT(*) as count FROM ai_messages a
      LEFT JOIN sessions s ON a.session_id = s.id
      WHERE s.id IS NULL
    `);
    
    return {
      orphanedTranscripts: orphanedTranscripts[0].count,
      orphanedAIMessages: orphanedAIMessages[0].count
    };
  }
}
```

## Rollback Strategy

### Data Backup Before Migration
```javascript
async function createBackup() {
  const backupDir = `./migration-backup-${Date.now()}`;
  await fs.mkdir(backupDir, { recursive: true });
  
  // Backup Firebase data
  const firebaseData = await exportAllFirebaseData();
  await fs.writeFile(
    path.join(backupDir, 'firebase-export.json'),
    JSON.stringify(firebaseData, null, 2)
  );
  
  // Backup SQLite data
  await fs.copyFile('./user_data.db', path.join(backupDir, 'sqlite-backup.db'));
  
  // Create restoration script
  const restorationScript = generateRestorationScript(backupDir);
  await fs.writeFile(path.join(backupDir, 'restore.js'), restorationScript);
  
  console.log(`Backup created at: ${backupDir}`);
  return backupDir;
}
```

### Emergency Rollback Procedure
```javascript
async function rollbackMigration(backupDir) {
  console.log('Initiating emergency rollback...');
  
  try {
    // Clear TrailBase data
    await clearTrailBaseData();
    
    // Restore Firebase data
    const firebaseData = JSON.parse(
      await fs.readFile(path.join(backupDir, 'firebase-export.json'), 'utf-8')
    );
    await restoreFirebaseData(firebaseData);
    
    // Restore SQLite data
    await fs.copyFile(
      path.join(backupDir, 'sqlite-backup.db'),
      './user_data.db'
    );
    
    console.log('Rollback completed successfully');
    
  } catch (error) {
    console.error('Rollback failed:', error);
    throw new Error('Manual intervention required');
  }
}
```

## Migration Execution

### Migration Orchestrator
```javascript
// scripts/execute-migration.js
class MigrationOrchestrator {
  async execute() {
    console.log('Starting Glass data migration to TrailBase...');
    
    try {
      // Pre-migration checks
      await this.performPreMigrationChecks();
      
      // Create backup
      const backupDir = await createBackup();
      
      // Initialize migration service
      const migration = new MigrationService(
        admin.firestore(),
        trailbaseClient,
        sqliteClient
      );
      
      // Execute migration phases
      await migration.executeMigration();
      
      // Verify migration
      const verifier = new MigrationVerifier();
      const report = await verifier.verifyMigration();
      
      console.log('Migration completed successfully!');
      console.log('Verification report:', report);
      
    } catch (error) {
      console.error('Migration failed:', error);
      
      // Attempt rollback
      if (backupDir) {
        await rollbackMigration(backupDir);
      }
      
      throw error;
    }
  }
}

// Execute migration if called directly
if (require.main === module) {
  const orchestrator = new MigrationOrchestrator();
  orchestrator.execute().catch(console.error);
}
```

### Command Line Interface
```bash
#!/bin/bash
# scripts/migrate.sh

set -e

echo "Glass Migration Script"
echo "====================="

# Environment check
if [ -z "$TRAILBASE_URL" ]; then
  echo "Error: TRAILBASE_URL environment variable not set"
  exit 1
fi

# Dry run option
if [ "$1" = "--dry-run" ]; then
  echo "Performing dry run..."
  node scripts/migration-dry-run.js
  exit 0
fi

# Confirmation prompt
read -p "This will migrate all data from Firebase to TrailBase. Continue? (y/N) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
  echo "Migration cancelled"
  exit 1
fi

# Execute migration
echo "Starting migration..."
node scripts/execute-migration.js

echo "Migration completed!"
echo "Please verify the data in TrailBase before decommissioning Firebase."
```

## Post-Migration Tasks

### Data Verification Checklist
```javascript
const verificationTasks = [
  {
    name: 'User count verification',
    check: async () => {
      const firebaseUsers = await countFirebaseUsers();
      const trailbaseUsers = await countTrailBaseUsers();
      return firebaseUsers === trailbaseUsers;
    }
  },
  {
    name: 'Session count verification',
    check: async () => {
      const firebaseSessions = await countFirebaseSessions();
      const trailbaseSessions = await countTrailBaseSessions();
      return firebaseSessions === trailbaseSessions;
    }
  },
  {
    name: 'Encryption verification',
    check: async () => {
      // Verify that encrypted data is still encrypted and readable
      const session = await trailbaseClient.query('SELECT title FROM sessions LIMIT 1');
      return session[0].title.startsWith('encrypted:');
    }
  }
];
```

### Performance Optimization Post-Migration
```sql
-- Create indexes for optimal query performance
CREATE INDEX CONCURRENTLY idx_sessions_team_created ON sessions(team_id, created_at DESC);
CREATE INDEX CONCURRENTLY idx_transcripts_session_timestamp ON transcripts(session_id, timestamp_offset);
CREATE INDEX CONCURRENTLY idx_ai_messages_session_created ON ai_messages(session_id, created_at);

-- Update table statistics
ANALYZE sessions;
ANALYZE transcripts;
ANALYZE ai_messages;
ANALYZE users;
ANALYZE teams;
```

---

**Document Version**: 1.0  
**Last Updated**: 2025-08-14  
**Execution Timeline**: Week 3-4 of migration plan