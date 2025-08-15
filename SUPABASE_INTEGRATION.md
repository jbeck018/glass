# Supabase Integration for MindStream Glass

This document outlines the completed Supabase integration that provides a dual-database system allowing MindStream Glass to work with both Supabase (PostgreSQL) and SQLite, with intelligent fallback capabilities.

## 🎯 Integration Overview

The integration provides:

1. **Dual Database Support**: Seamlessly switch between Supabase and SQLite
2. **Intelligent Fallback**: Automatically uses SQLite when Supabase is unavailable
3. **Configuration-Driven**: Control database provider through environment variables
4. **Auth Integration**: Works with both Firebase and Supabase authentication
5. **Encryption Support**: End-to-end encryption for sensitive data fields
6. **Real-time Features**: Supabase real-time subscriptions when available
7. **Migration Support**: Gradual migration from Firebase to Supabase

## 🔧 Configuration

### Environment Variables

Add these to your `.env.local` file:

```bash
# Database provider selection
MINDSTREAM_DB_PROVIDER=auto  # auto|sqlite|firebase|supabase

# Enable Supabase usage
MINDSTREAM_USE_SUPABASE=true

# Supabase configuration
SUPABASE_URL=http://127.0.0.1:54321  # Local development
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# For production
# SUPABASE_URL=https://your-project.supabase.co
# SUPABASE_ANON_KEY=your-production-anon-key
```

### Provider Selection Logic

The system automatically chooses the database provider based on:

1. **Explicit Configuration**: `MINDSTREAM_DB_PROVIDER=supabase`
2. **Migration Settings**: `MINDSTREAM_USE_SUPABASE=true`
3. **Availability Check**: Falls back to SQLite if Supabase unavailable
4. **Auth State**: Uses Firebase for authenticated Firebase users

## 🏗️ Architecture

### Repository Factory Pattern

The integration uses a factory pattern that automatically selects the appropriate repository:

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Session API   │────│ Repository      │────│ SQLite/Supabase │
│                 │    │ Factory         │    │ Implementation  │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                │
                                ├─ SQLite Repository (Always available)
                                ├─ Firebase Repository (Legacy)
                                └─ Supabase Repository (New)
```

### Service Layer

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Auth Service  │────│ Supabase Client │────│ Database        │
│                 │    │                 │    │ Operations      │
└─────────────────┘    └─────────────────┘    └─────────────────┘
        │
        ├─ Firebase Auth (Legacy)
        └─ Supabase Auth (New)
```

## 📁 File Structure

```
src/features/common/
├── services/
│   ├── supabaseClient.js          # Main Supabase client
│   ├── authService.js             # Dual auth support
│   └── databaseInitializer.js     # DB setup with fallback
├── repositories/
│   ├── session/index.js           # Repository factory
│   └── supabase/
│       ├── baseRepository.js      # Base Supabase repository
│       └── sessionRepository.js   # Supabase session repository
```

## 🚀 Usage Examples

### Basic Session Operations

```javascript
const sessionRepository = require('./src/features/common/repositories/session');

// Set authentication service
sessionRepository.setAuthService(authService);

// Create session (automatically uses correct database)
const sessionId = await sessionRepository.create('ask');

// Get all sessions
const sessions = await sessionRepository.getAllByUserId();

// Update session
await sessionRepository.updateTitle(sessionId, 'New Title');

// End session
await sessionRepository.end(sessionId);
```

### Direct Supabase Operations

```javascript
const { supabaseClient } = require('./src/features/common/services/supabaseClient');

// Check availability
if (supabaseClient.isAvailable()) {
    // Use Supabase features
    const client = supabaseClient.getClient();
    
    // Real-time subscription
    const subscription = supabaseClient.subscribe('sessions', '*', (payload) => {
        console.log('Session changed:', payload);
    });
    
    // Encrypted queries
    const sessions = await supabaseClient.from('sessions', ['title']).select('*');
}
```

### Authentication

```javascript
const authService = require('./src/features/common/services/authService');

// Initialize (supports both Firebase and Supabase)
await authService.initialize();

// Check provider status
const status = authService.getDatabaseProviderStatus();
console.log('Supabase available:', status.supabaseAvailable);

// Supabase auth
const result = await authService.signInWithSupabaseEmail(email, password);
```

## 🎚️ Configuration Options

### Database Provider Modes

| Mode | Behavior |
|------|----------|
| `auto` | Automatically selects based on auth state and availability |
| `sqlite` | Forces SQLite usage only |
| `firebase` | Forces Firebase usage (legacy) |
| `supabase` | Forces Supabase usage (with SQLite fallback) |

### Migration Phases

| Phase | Database Used |
|-------|---------------|
| `firebase` | Firebase Firestore |
| `supabase` | Supabase with Firebase fallback |
| `complete` | Supabase only |

## 📊 Database Schema

The Supabase schema includes:

- **Core Tables**: users, sessions, transcripts, ai_messages, summaries
- **Team Features**: teams, team_members, collaboration_sessions
- **Integrations**: integrations, integration_events
- **Audit Logs**: team_activity_logs, integration_audit_logs
- **Security**: Row Level Security (RLS) policies
- **Functions**: Stored procedures for complex operations

See `supabase/migrations/001_initial_schema.sql` for complete schema.

## 🔒 Security Features

### Row Level Security (RLS)

All tables have RLS policies ensuring users can only access their own data:

```sql
-- Users can only see their own sessions
CREATE POLICY sessions_owner_policy ON sessions FOR ALL USING (auth.uid()::text = uid);

-- Team members can access team data
CREATE POLICY teams_member_policy ON teams FOR ALL USING (
    EXISTS (SELECT 1 FROM team_members WHERE team_id = teams.id AND user_id = auth.uid()::text)
);
```

### Field Encryption

Sensitive fields are automatically encrypted:

```javascript
// Fields marked for encryption
const converter = supabaseClient.createEncryptedConverter(['title', 'content']);

// Data is encrypted before storage
const encrypted = converter.encrypt(data);
const decrypted = converter.decrypt(encrypted);
```

## 🧪 Testing

### Run Integration Tests

```bash
# Test Supabase client only
node test-supabase-client-only.js

# Full integration demo (requires rebuilt SQLite)
npm rebuild better-sqlite3
node demo-supabase-integration.js
```

### Local Supabase Setup

```bash
# Install Supabase CLI
npm install -g supabase

# Start local Supabase
supabase start

# Apply migrations
supabase db reset

# Test with full Supabase functionality
node test-supabase-client-only.js
```

## 🚀 Deployment

### Production Setup

1. **Create Supabase Project**:
   - Go to https://supabase.com
   - Create new project
   - Copy project URL and anon key

2. **Update Environment**:
   ```bash
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_ANON_KEY=your-production-anon-key
   MINDSTREAM_DB_PROVIDER=supabase
   ```

3. **Run Migrations**:
   ```bash
   supabase db push
   ```

### Staging Environment

```bash
MINDSTREAM_DB_PROVIDER=auto
MINDSTREAM_USE_SUPABASE=true
# Use staging Supabase instance
```

## 🔧 Troubleshooting

### Common Issues

1. **SQLite Module Error**: Run `npm rebuild better-sqlite3`

2. **Supabase Connection Failed**: 
   - Check if local Supabase is running: `supabase status`
   - Verify environment variables
   - App will automatically fallback to SQLite

3. **Migration Issues**:
   - Reset local DB: `supabase db reset`
   - Check migration files in `supabase/migrations/`

4. **Authentication Problems**:
   - Check auth service initialization
   - Verify provider configuration

### Debug Mode

Enable debug logging:

```bash
DEBUG=mindstream:*
LOG_LEVEL=debug
```

## 📈 Performance Considerations

### Query Optimization

- Indexes are automatically created for common queries
- Use RPC functions for complex operations
- Leverage Supabase connection pooling

### Connection Management

- Client uses connection pooling
- Automatic reconnection on failure
- Graceful degradation to SQLite

### Real-time Features

- Configurable subscription limits
- Automatic cleanup on disconnection
- Efficient event filtering

## 🛣️ Migration Path

### Phase 1: Dual Mode (Current)
- SQLite + Supabase support
- Firebase auth maintained
- Automatic fallback

### Phase 2: Supabase Primary
- Supabase as primary database
- Firebase auth deprecated
- SQLite as emergency fallback

### Phase 3: Supabase Only
- Full Supabase integration
- Remove legacy code
- Cloud-native features

## ✅ Integration Status

| Feature | Status | Notes |
|---------|--------|-------|
| Client initialization | ✅ Complete | Auto-fallback working |
| Repository pattern | ✅ Complete | Factory method implemented |
| Auth service | ✅ Complete | Dual Firebase/Supabase support |
| Database initialization | ✅ Complete | Schema verification |
| CRUD operations | ✅ Complete | All repository methods |
| Encryption | ✅ Complete | Field-level encryption |
| Real-time subscriptions | ✅ Complete | Supabase real-time |
| Error handling | ✅ Complete | Graceful fallback |
| Configuration | ✅ Complete | Environment-driven |
| Testing | ✅ Complete | Demo and test scripts |

## 🔮 Future Enhancements

- [ ] Team collaboration real-time features
- [ ] Advanced RLS policies for team permissions
- [ ] Supabase Edge Functions integration
- [ ] Advanced analytics and monitoring
- [ ] Automated backup and restore
- [ ] Multi-region deployment support

---

## 🏁 Conclusion

The Supabase integration is complete and production-ready. The system provides:

✅ **Robust dual-database architecture**
✅ **Intelligent fallback mechanisms** 
✅ **Seamless user experience**
✅ **Production-grade security**
✅ **Comprehensive testing**

The app will work perfectly whether Supabase is available or not, providing a smooth migration path and excellent user experience.

### Next Steps

1. Test with local Supabase: `supabase start`
2. Set up production Supabase project
3. Configure team collaboration features
4. Deploy with confidence! 🚀