# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

### Setup and Build
- `npm run setup` - Full setup including dependencies, TrailBase, and initial build
- `npm run build:all` - Complete production build (renderer + web dashboard)
- `npm run build:renderer` - Build Electron renderer process only (esbuild)
- `npm run build:web` - Build Next.js web dashboard only
- `npm run lint` - Run ESLint across the codebase (always run before commits)

### Development
- `npm start` - Start Electron app (builds renderer first)
- `npm run watch:renderer` - Watch mode for renderer builds
- `cd mindstream_web && npm run dev` - Start Next.js development server on port 3000
- `npm run trailbase:start` - Start TrailBase backend server (port 8080)

### Testing
- `npm test` - Run all Jest tests
- `npm run test:unit` - Unit tests only
- `npm run test:integration` - Integration tests only
- `npm run test:e2e` - End-to-end tests
- `npm run test:team` - Team collaboration feature tests
- `npm run test:watch` - Jest watch mode for development

## Architecture Overview

MindStream Glass is an Electron desktop app with a Next.js web dashboard, powered by TrailBase for high-performance data operations.

### Core Principles
1. **Service-Repository Pattern**: Views → Services → Repositories → Database
2. **Dual Database Support**: Every repository has SQLite (local) and Firebase (cloud) implementations
3. **Feature-Based Organization**: Code organized in `src/features/` by feature domain
4. **Centralized IPC**: All database operations happen in Electron main process
5. **TrailBase Integration**: Ultra-fast SQLite operations with automatic replication

### Directory Structure

```
src/
├── index.js                  # Main process entry point
├── features/                 # Feature modules
│   ├── ask/                 # AI chat functionality
│   ├── listen/               # Audio transcription & STT
│   ├── settings/            # User preferences
│   ├── shortcuts/           # Keyboard shortcuts
│   ├── team/                # Team collaboration
│   └── common/              # Shared services & repositories
│       ├── ai/providers/    # AI provider implementations
│       ├── config/schema.js # Database schema definitions
│       ├── repositories/    # Data access layer
│       └── services/        # Business logic
├── ui/                      # Renderer process UI
├── window/                  # Window management
└── bridge/                  # IPC communication bridges

mindstream_web/              # Next.js web dashboard
├── app/                     # App router pages
├── backend_node/           # Express.js API server
├── components/             # React components
└── utils/                  # Auth, API, Firebase utilities
```

### Data Flow

1. **Repository Factory Pattern**:
   - Services call repository methods
   - `repositories/index.js` determines SQLite vs Firebase based on auth state
   - User ID automatically injected into all database operations

2. **Web Dashboard IPC Flow**:
   ```
   Next.js → Express Backend → IPC → Electron Main → Repository → Database
   ```

3. **AI Provider Factory**:
   - Providers in `src/features/common/ai/providers/`
   - Register new providers in `factory.js`
   - Supports: OpenAI, Anthropic, Google Gemini, Deepgram, Whisper, Ollama

### Key Services

- `authService` - Firebase authentication and user management
- `modelStateService` - AI provider and model selection
- `encryptionService` - Data encryption for Firebase storage
- `teamService` - Team collaboration and permissions
- `trailbaseService` - TrailBase backend communication

### Database Schema

**Single source of truth**: `src/features/common/config/schema.js`

Key tables:
- `users` - User accounts with team associations
- `sessions` - Recording/chat sessions
- `transcripts` - Audio transcriptions
- `ai_messages` - Chat messages
- `summaries` - AI-generated summaries
- `teams` - Team organizations
- `team_members` - Team membership and roles

### Build System

- **Renderer**: `build.js` uses esbuild to bundle `HeaderController.js` and `PickleGlassApp.js`
- **Web**: Next.js handles web dashboard builds
- **Output**: Renderer builds to `public/build/`, web builds to `mindstream_web/.next/`

### TrailBase Configuration

- Config file: `trailbase.json`
- Database: `./trailbase_data/glass.db`
- API endpoint: `http://localhost:8080`
- Migrations: `./migrations/trailbase/`

### Security Patterns

- API keys stored in system keychain (never in code)
- All Firebase data encrypted using `createEncryptedConverter`
- Team data isolation via database-per-tenant pattern
- JWT authentication for TrailBase API

## Common Development Tasks

### Adding a New AI Provider
1. Create provider file in `src/features/common/ai/providers/`
2. Implement base interface methods
3. Register in `src/features/common/ai/providers/factory.js`
4. Add API key management in settings

### Creating a New Feature Module
1. Create directory in `src/features/[feature-name]/`
2. Add service in `services/` implementing business logic
3. Create repositories with SQLite and Firebase implementations
4. Add IPC handlers in main process
5. Create UI components in `src/ui/`

### Modifying Database Schema
1. Update `src/features/common/config/schema.js`
2. Create migration in `src/features/common/config/migrations/`
3. Update both SQLite and Firebase repository implementations
4. Run tests to verify compatibility