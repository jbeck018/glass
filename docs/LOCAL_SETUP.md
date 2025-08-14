# Glass Local Setup Guide - TrailBase Migration

This guide will help you set up the newly migrated Glass application locally with TrailBase instead of Firebase.

## Prerequisites

Ensure you have the required dependencies:

```bash
# Check Node.js version (must be 20.x.x)
node --version

# Check Python installation
python --version

# Windows users need Build Tools for Visual Studio
```

## Step 1: Install TrailBase

### macOS/Linux
```bash
# Download TrailBase binary
curl -L https://github.com/trailbaseio/trailbase/releases/latest/download/trailbase-macos -o trailbase
chmod +x trailbase
sudo mv trailbase /usr/local/bin/

# Verify installation
trailbase --version
```

### Windows
```bash
# Download Windows binary
curl -L https://github.com/trailbaseio/trailbase/releases/latest/download/trailbase-windows.exe -o trailbase.exe

# Move to PATH or use local path
```

### Alternative: Install via npm (if available)
```bash
npm install -g trailbase
```

## Step 2: Create TrailBase Configuration

Create a TrailBase configuration file:

```bash
# Create TrailBase directory
mkdir -p trailbase_data

# Create configuration file
cat > trailbase.json << 'EOF'
{
  "server": {
    "host": "localhost",
    "port": 8080,
    "dev": true
  },
  "database": {
    "path": "./trailbase_data/glass.db",
    "migrations": "./migrations/trailbase",
    "auto_migrate": true
  },
  "auth": {
    "jwt_secret": "your-jwt-secret-key-change-in-production",
    "session_duration": "24h",
    "refresh_duration": "7d"
  },
  "cors": {
    "allowed_origins": ["http://localhost:3000", "http://localhost:8080"],
    "allowed_methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    "allowed_headers": ["*"]
  }
}
EOF
```

## Step 3: Set Up Environment Variables

Create a `.env.local` file in the project root:

```bash
cat > .env.local << 'EOF'
# TrailBase Configuration
TRAILBASE_URL=http://localhost:8080
TRAILBASE_DATABASE_PATH=./trailbase_data/glass.db
TRAILBASE_JWT_SECRET=your-jwt-secret-key-change-in-production

# Glass App Configuration  
NODE_ENV=development
USE_TRAILBASE=true
USE_FIREBASE=false

# API Keys (for AI providers)
OPENAI_API_KEY=your-openai-key
ANTHROPIC_API_KEY=your-anthropic-key
GEMINI_API_KEY=your-gemini-key

# Optional: Custom AI Provider
CUSTOM_AI_PROVIDER_URL=http://localhost:8000
CUSTOM_AI_PROVIDER_MODEL=llama-3.1-8b
EOF
```

## Step 4: Initialize TrailBase Database

Run the TrailBase server with auto-migration:

```bash
# Start TrailBase server (will auto-apply migrations)
trailbase serve --config trailbase.json

# In another terminal, verify the server is running
curl http://localhost:8080/health
```

TrailBase will automatically:
- Create the SQLite database at `./trailbase_data/glass.db`
- Apply migrations from `./migrations/trailbase/`
- Set up the team collaboration schema

## Step 5: Update Glass Configuration

Update the Glass app to use TrailBase instead of Firebase.

### Option A: Quick Setup (Recommended)
```bash
# Install any new dependencies
npm install

# Build with TrailBase configuration
npm run build:all

# Start Glass with TrailBase
USE_TRAILBASE=true npm start
```

### Option B: Manual Configuration
Edit `src/index.js` to prioritize TrailBase:

```javascript
// Add this near the top of src/index.js
if (process.env.USE_TRAILBASE === 'true') {
    // Initialize TrailBase instead of Firebase
    const trailbaseClient = require('./features/common/repositories/trailbase/trailbaseClient');
    await trailbaseClient.connect();
    console.log('Using TrailBase backend');
} else {
    // Existing Firebase initialization
    initializeFirebase();
}
```

## Step 6: Test Team Features

Once both TrailBase and Glass are running:

### 1. Create a Test Team
```bash
# Via TrailBase API
curl -X POST http://localhost:8080/api/teams \
  -H "Content-Type: application/json" \
  -d '{"name": "Test Sales Team", "slug": "test-sales"}'
```

### 2. Test Custom AI Provider
1. Open Glass settings
2. Navigate to "AI Providers" section  
3. Add a custom provider with your API endpoint
4. Test the connection

### 3. Test Real-Time Collaboration
1. Open multiple Glass windows
2. Start a session in one window
3. Join the session from another window
4. Test real-time note synchronization

## Step 7: Development Workflow

### Running in Development Mode

Terminal 1 - TrailBase Server:
```bash
trailbase serve --config trailbase.json --dev
```

Terminal 2 - Glass App:
```bash
# Watch mode for renderer
npm run watch:renderer

# In another terminal
npm start
```

Terminal 3 - Web Dashboard (optional):
```bash
cd pickleglass_web
npm run dev
```

### Database Management

View database contents:
```bash
# Connect to SQLite database
sqlite3 trailbase_data/glass.db

# List tables
.tables

# View team data
SELECT * FROM teams;
SELECT * FROM team_members;
```

## Step 8: Troubleshooting

### Common Issues

**1. TrailBase Binary Not Found**
```bash
# Check if TrailBase is in PATH
which trailbase

# If not found, use full path
./trailbase serve --config trailbase.json
```

**2. Database Connection Failed**
```bash
# Check if database directory exists
mkdir -p trailbase_data

# Check permissions
chmod 755 trailbase_data
```

**3. Glass App Won't Connect to TrailBase**
```bash
# Verify TrailBase is running
curl http://localhost:8080/health

# Check environment variables
echo $TRAILBASE_URL
```

**4. Migration Errors**
```bash
# Manually apply migrations
trailbase migrate --config trailbase.json --up

# Check migration status
trailbase migrate --config trailbase.json --status
```

### Performance Verification

Test the sub-millisecond performance:
```bash
# Time a simple query
time curl http://localhost:8080/api/sessions

# Should return in <100ms
```

## Step 9: Team Collaboration Testing

### Create Test Data
```bash
# Create users and teams via TrailBase API
curl -X POST http://localhost:8080/api/users \
  -H "Content-Type: application/json" \
  -d '{"email": "test@example.com", "display_name": "Test User"}'

# Create team session
curl -X POST http://localhost:8080/api/sessions \
  -H "Content-Type: application/json" \
  -d '{"title": "Sales Call - ACME Corp", "session_type": "team_call"}'
```

### Test Real-Time Features
1. Open Glass in multiple windows
2. Join the same session
3. Test collaborative note-taking
4. Verify real-time synchronization

## Next Steps

Once local setup is working:

1. **Test Team Features**: Create teams, invite members, test permissions
2. **Custom AI Providers**: Set up your deployed models
3. **Performance Testing**: Verify <100ms response times
4. **Data Migration**: Import existing Firebase data if needed
5. **Production Deployment**: Follow deployment guide for hosting

## Support

If you encounter issues:

1. Check TrailBase logs: `tail -f trailbase.log`
2. Check Glass logs in DevTools console
3. Verify all environment variables are set
4. Ensure ports 8080 and 3000 are not in use by other services

The local setup should provide:
- ✅ Sub-millisecond database queries
- ✅ Real-time team collaboration  
- ✅ Custom AI provider support
- ✅ Team member management
- ✅ Session sharing capabilities

You're now ready to develop and test the enhanced Glass team collaboration features!