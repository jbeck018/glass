# Cloud Sync Integration Guide for MindStream Glass

This document provides a comprehensive guide for the cloud synchronization system that enables seamless data sync between PGLite (local) and Supabase (cloud) with offline support, conflict resolution, and real-time updates.

## 🎯 Overview

The cloud sync system provides:

- **Bidirectional Sync**: Real-time sync between local PGLite and Supabase cloud
- **Offline Support**: Intelligent queuing and sync when connection is restored
- **Conflict Resolution**: Automatic conflict detection and resolution strategies
- **Real-time Updates**: Live updates via Supabase real-time subscriptions
- **Error Handling**: Comprehensive error management with retry logic and auto-recovery
- **Performance**: Optimized batch operations and intelligent sync strategies

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    MindStream Glass App                        │
├─────────────────────────────────────────────────────────────────┤
│  Repository Layer (Unified Interface)                          │
├─────────────────────────────────────────────────────────────────┤
│                Cloud Sync Services                             │
│  ┌─────────────────┬─────────────────┬─────────────────────────┐ │
│  │  CloudSyncService │ OfflineSyncQueue │  SyncErrorHandler      │ │
│  │  - Bidirectional  │ - Operation     │  - Error classification │ │
│  │    sync           │   queuing       │  - Retry logic          │ │
│  │  - Conflict       │ - Persistence   │  - Auto-recovery        │ │
│  │    resolution     │ - Priority      │  - Statistics           │ │
│  │  - Real-time      │   handling      │                         │ │
│  │    updates        │                 │                         │ │
│  └─────────────────┴─────────────────┴─────────────────────────┘ │
├─────────────────────────────────────────────────────────────────┤
│                Database Connectors                             │
│  ┌─────────────────────────────┬─────────────────────────────┐   │
│  │        PGLite (Local)       │      Supabase (Cloud)      │   │
│  │  - PostgreSQL WASM          │  - Managed PostgreSQL      │   │
│  │  - Tenant isolation         │  - Real-time subscriptions │   │
│  │  - Fast local operations    │  - Row Level Security      │   │
│  │  - Offline capability       │  - Authentication          │   │
│  └─────────────────────────────┴─────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

## 🚀 Quick Start

### 1. Basic Setup

```typescript
import { cloudSyncService } from './src/features/common/services/cloudSyncService';
import { supabaseClient } from './src/features/common/services/supabaseClient';

// Initialize the sync system
await supabaseClient.initialize();
await cloudSyncService.initialize();
```

### 2. Environment Configuration

Create or update your `.env.local` file:

```bash
# Supabase Configuration
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key

# Enable cloud sync
MINDSTREAM_USE_SUPABASE=true
MINDSTREAM_DB_PROVIDER=auto

# Sync Configuration (Optional)
SYNC_INTERVAL=30000
SYNC_BATCH_SIZE=50
CONFLICT_RESOLUTION=last-modified-wins
```

### 3. Basic Usage

```typescript
import { CloudSyncExample } from './src/features/common/services/cloudSyncExample';

const syncManager = new CloudSyncExample('user-123');

// Initialize
await syncManager.initialize();

// Perform initial sync
await syncManager.performInitialSync();

// Create data (works online and offline)
const sessionId = await syncManager.createSession('My Session', 'ask');

// Update data with conflict resolution
await syncManager.updateSession(sessionId, { title: 'Updated Session' });

// Monitor sync status
const status = syncManager.getSyncStatus();
console.log('Sync status:', status);
```

## 📋 Core Components

### 1. CloudSyncService

The main orchestrator for bidirectional synchronization.

**Key Features:**
- Bidirectional sync (local ↔ cloud)
- Real-time change processing
- Conflict detection and resolution
- Batch operations for performance
- Event-driven architecture

**API:**
```typescript
// Initialize sync service
await cloudSyncService.initialize();

// Sync data to cloud
await cloudSyncService.syncToCloud(userId);

// Sync data from cloud
await cloudSyncService.syncFromCloud(userId);

// Bidirectional sync
await cloudSyncService.bidirectionalSync(userId);

// Queue operation for offline sync
await cloudSyncService.queueOperation('sessions', 'INSERT', data, userId);

// Get sync state
const state = cloudSyncService.getSyncState();

// Get sync statistics
const stats = cloudSyncService.getSyncStats();
```

### 2. OfflineSyncQueue

Persistent operation queue for offline support.

**Key Features:**
- Priority-based queue management
- Persistent storage with Electron Store
- Intelligent retry logic with exponential backoff
- Dependency management between operations
- Operation expiration and cleanup

**API:**
```typescript
// Add operation to queue
await offlineSyncQueue.addOperation(
  'sessions',
  'INSERT',
  sessionData,
  userId,
  { priority: 'high', maxRetries: 5 }
);

// Process queue manually
await offlineSyncQueue.processQueue();

// Get queue statistics
const stats = offlineSyncQueue.getStats();

// Clear expired operations
offlineSyncQueue.cleanupExpiredOperations();
```

### 3. SyncErrorHandler

Comprehensive error handling with auto-recovery.

**Key Features:**
- Error classification by type and severity
- Multiple retry strategies
- Auto-recovery mechanisms
- Error statistics and reporting
- Custom recovery strategy registration

**API:**
```typescript
// Handle an error
const syncError = await syncErrorHandler.handleError(
  error,
  { operation: 'sync', userId, timestamp: Date.now() }
);

// Retry a failed operation
const success = await syncErrorHandler.retryOperation(
  errorId,
  () => performOperation()
);

// Get error statistics
const stats = syncErrorHandler.getStats();

// Register custom recovery strategy
syncErrorHandler.registerRecoveryStrategy({
  name: 'custom-recovery',
  canHandle: (error) => error.type === 'CUSTOM_ERROR',
  recover: async (error) => { /* recovery logic */ },
  priority: 100,
});
```

## ⚙️ Configuration Options

### CloudSyncService Configuration

```typescript
const config = {
  enabledTables: ['sessions', 'transcripts', 'ai_messages'], // Tables to sync
  batchSize: 50,                    // Records per batch
  syncInterval: 30000,              // Auto-sync interval (ms)
  conflictResolution: 'last-modified-wins', // Conflict strategy
  maxRetries: 3,                    // Max retry attempts
  retryDelay: 5000,                 // Base retry delay (ms)
  offlineQueueSize: 1000,           // Max offline operations
};

const syncService = new CloudSyncService('org-id', config);
```

### Conflict Resolution Strategies

- **`local-wins`**: Local changes always take precedence
- **`remote-wins`**: Remote changes always take precedence  
- **`last-modified-wins`**: Most recent timestamp wins (default)
- **`merge`**: Intelligent merging of changes

### Error Handling Configuration

```typescript
const errorConfig = {
  maxErrorHistory: 1000,            // Max errors to store
  defaultMaxRetries: 3,             // Default retry count
  retryDelays: {                    // Retry strategies
    exponential_backoff: [1000, 2000, 4000, 8000],
    linear_backoff: [1000, 2000, 3000, 4000],
    fixed_delay: [5000, 5000, 5000, 5000],
  },
  autoRecovery: {
    enabled: true,
    strategies: ['reconnect', 'refresh-auth'],
  },
};
```

## 🔄 Real-time Synchronization

### Real-time Updates

The system automatically sets up real-time subscriptions for all enabled tables:

```typescript
// Real-time changes are handled automatically
cloudSyncService.on('realtime-change', (data) => {
  console.log(`Real-time change in ${data.table}:`, data.eventType);
  // Handle UI updates, notifications, etc.
});
```

### Conflict Resolution in Real-time

When real-time changes arrive, the system:

1. **Detects conflicts** by comparing timestamps
2. **Applies resolution strategy** (e.g., last-modified-wins)
3. **Updates local database** with resolved data
4. **Emits events** for UI updates

## 📱 Offline Support

### Automatic Offline Detection

The system automatically detects online/offline status and adjusts behavior:

```typescript
// Listen for online/offline events
cloudSyncService.on('status-change', ({ isOnline }) => {
  if (isOnline) {
    console.log('Back online - processing queued operations');
  } else {
    console.log('Gone offline - queuing operations');
  }
});
```

### Operation Queuing

When offline, all operations are automatically queued:

```typescript
// This works the same online or offline
await syncManager.createSession('Offline Session');
// If offline, operation is queued and processed when online
```

### Queue Management

```typescript
// Monitor queue status
const queueStats = offlineSyncQueue.getStats();
console.log(`Pending operations: ${queueStats.pendingOperations}`);

// Priority levels: 'critical', 'high', 'normal', 'low'
await offlineSyncQueue.addOperation(
  'sessions',
  'INSERT',
  data,
  userId,
  { priority: 'critical' }
);
```

## 🛠️ Error Handling and Recovery

### Error Types

The system classifies errors into categories:

- **Network Errors**: Connection issues, timeouts
- **Authentication Errors**: Token expiry, permissions
- **Validation Errors**: Data format issues
- **Conflict Errors**: Simultaneous modifications
- **Quota Errors**: Rate limiting, storage limits
- **Database Errors**: SQL errors, constraint violations

### Automatic Recovery

Built-in recovery strategies:

1. **Network Reconnection**: Automatic retry when connection restored
2. **Authentication Refresh**: Token refresh on auth errors
3. **Quota Wait**: Intelligent waiting for quota reset
4. **Custom Strategies**: Register domain-specific recovery logic

### Manual Error Resolution

```typescript
// Get all unresolved errors
const errors = syncErrorHandler.getErrors({ resolved: false });

// Resolve an error manually
await syncErrorHandler.resolveError(errorId, 'manual-intervention');

// Retry a specific operation
await syncErrorHandler.retryOperation(errorId, retryFunction);
```

## 📊 Monitoring and Analytics

### Sync Statistics

```typescript
const syncStats = cloudSyncService.getSyncStats();
console.log({
  totalOperations: syncStats.totalOperations,
  successRate: syncStats.successfulOperations / syncStats.totalOperations,
  avgSyncTime: syncStats.averageSyncTime,
  conflictsResolved: syncStats.conflictsResolved,
});
```

### Error Analytics

```typescript
const errorStats = syncErrorHandler.getStats();
console.log({
  totalErrors: errorStats.totalErrors,
  errorsByType: errorStats.errorsByType,
  resolutionRate: errorStats.resolvedErrors / errorStats.totalErrors,
  averageResolutionTime: errorStats.averageResolutionTime,
});
```

### Real-time Monitoring

```typescript
// Set up comprehensive monitoring
cloudSyncService.on('sync-start', (data) => {
  console.log(`Sync started: ${data.direction} for ${data.userId}`);
});

cloudSyncService.on('sync-complete', (data) => {
  console.log(`Sync completed in ${data.duration}ms`);
});

cloudSyncService.on('conflict-resolved', (data) => {
  console.log(`Conflict resolved using ${data.strategy}`);
});
```

## 🧪 Testing

### Running Tests

```bash
# Run all sync tests
npm test -- --testMatch="**/*cloudSync*.test.ts"

# Run with coverage
npm run test:coverage -- --testMatch="**/*cloudSync*.test.ts"

# Test specific components
npm test src/features/common/services/__tests__/cloudSync.test.ts
```

### Integration Testing

```typescript
import { demonstrateCloudSync } from './cloudSyncExample';

// Run complete integration demo
await demonstrateCloudSync();
```

### Manual Testing Scenarios

1. **Offline Operations**: Disconnect network, perform operations, reconnect
2. **Conflict Resolution**: Modify same record in multiple clients
3. **Error Recovery**: Simulate various error conditions
4. **Performance**: Test with large datasets and many operations

## 🚀 Deployment

### Production Setup

1. **Environment Variables**:
   ```bash
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_ANON_KEY=your-production-anon-key
   MINDSTREAM_DB_PROVIDER=supabase
   ```

2. **Database Setup**:
   ```sql
   -- Apply Supabase migrations
   supabase db push
   
   -- Enable real-time for tables
   alter publication supabase_realtime add table sessions;
   alter publication supabase_realtime add table transcripts;
   alter publication supabase_realtime add table ai_messages;
   ```

3. **Monitoring Setup**:
   - Configure error reporting endpoint
   - Set up performance monitoring
   - Enable analytics collection

### Performance Optimization

1. **Batch Size Tuning**:
   ```typescript
   const config = {
     batchSize: 100,        // Increase for better throughput
     syncInterval: 15000,   // Decrease for more frequent sync
   };
   ```

2. **Index Optimization**:
   ```sql
   -- Add indexes for sync queries
   CREATE INDEX idx_sessions_user_updated ON sessions(uid, updated_at);
   CREATE INDEX idx_transcripts_session_updated ON transcripts(session_id, updated_at);
   ```

3. **Connection Pooling**:
   - Configure Supabase connection limits
   - Implement connection pooling for high-traffic scenarios

## 🔧 Troubleshooting

### Common Issues

**1. Sync Not Working**
```typescript
// Check sync status
const status = cloudSyncService.getSyncState();
console.log('Sync status:', status);

// Check Supabase connection
console.log('Supabase available:', supabaseClient.isAvailable());
```

**2. Offline Queue Not Processing**
```typescript
// Check queue status
const queueStats = offlineSyncQueue.getStats();
console.log('Queue stats:', queueStats);

// Force queue processing
await offlineSyncQueue.processQueue();
```

**3. Authentication Issues**
```typescript
// Check current user
const user = supabaseClient.getCurrentUser();
console.log('Current user:', user);

// Refresh session if needed
await supabaseClient.refreshSession();
```

### Debug Mode

Enable debug logging:

```bash
DEBUG=mindstream:sync
LOG_LEVEL=debug
```

### Health Checks

```typescript
// Comprehensive health check
async function healthCheck() {
  const health = {
    supabase: await supabaseClient.healthCheck(),
    sync: cloudSyncService.getSyncState(),
    queue: offlineSyncQueue.getStats(),
    errors: syncErrorHandler.getStats(),
  };
  
  console.log('System health:', health);
  return health;
}
```

## 📚 API Reference

### CloudSyncService Methods

| Method | Description | Parameters | Returns |
|--------|-------------|------------|---------|
| `initialize()` | Initialize sync service | - | `Promise<void>` |
| `syncToCloud(userId)` | Sync local to cloud | `userId: string` | `Promise<void>` |
| `syncFromCloud(userId)` | Sync cloud to local | `userId: string` | `Promise<void>` |
| `bidirectionalSync(userId)` | Full bidirectional sync | `userId: string` | `Promise<void>` |
| `queueOperation(...)` | Queue offline operation | See API docs | `Promise<void>` |
| `getSyncState()` | Get current sync state | - | `SyncState` |
| `getSyncStats()` | Get sync statistics | - | `SyncStats` |

### Events

| Event | Description | Data |
|-------|-------------|------|
| `sync-start` | Sync operation started | `{ direction, userId }` |
| `sync-complete` | Sync operation completed | `{ direction, duration, userId }` |
| `sync-error` | Sync operation failed | `{ direction, error, userId }` |
| `realtime-change` | Real-time change received | `{ table, eventType, data }` |
| `operation-queued` | Operation added to queue | `SyncOperation` |

## 🎯 Best Practices

### Performance

1. **Batch Operations**: Use batch operations for bulk data changes
2. **Selective Sync**: Only sync tables that need real-time updates
3. **Index Optimization**: Ensure proper database indexes
4. **Connection Management**: Reuse connections and implement pooling

### Error Handling

1. **Graceful Degradation**: Always provide offline fallback
2. **User Feedback**: Show sync status to users
3. **Error Recovery**: Implement automatic recovery strategies
4. **Logging**: Comprehensive error logging for debugging

### Security

1. **Row Level Security**: Use Supabase RLS policies
2. **Data Encryption**: Encrypt sensitive fields
3. **Authentication**: Proper token management
4. **Audit Logging**: Track all sync operations

### User Experience

1. **Seamless Offline**: Operations work identically online/offline
2. **Progress Indicators**: Show sync progress and status
3. **Conflict Resolution**: Clear conflict resolution strategies
4. **Error Messages**: User-friendly error messages

---

## 🎉 Conclusion

The MindStream Glass cloud sync system provides a robust, offline-capable, real-time synchronization solution that handles the complexities of modern data sync requirements. With comprehensive error handling, conflict resolution, and monitoring capabilities, it ensures a seamless user experience across all network conditions.

For additional support or questions, please refer to the test files and example implementations in the codebase.