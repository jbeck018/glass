# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

### Setup and Build
- `npm run setup` - Full setup including web dependencies and build
- `npm run build` - Complete production build (renderer + web)
- `npm run build:renderer` - Build Electron renderer process only
- `npm run build:web` - Build Next.js web dashboard only
- `npm run build:all` - Build both renderer and web

### Development
- `npm start` - Start the Electron app (builds renderer first)
- `npm run watch:renderer` - Watch mode for renderer builds
- `cd pickleglass_web && npm run dev` - Start Next.js development server

### Code Quality
- `npm run lint` - Run ESLint across the codebase
- Always run lint before committing changes

### Testing
- No unified test command exists - check individual package.json files for testing scripts
- Tests should be run in both root and pickleglass_web directories

## Architecture Overview

Glass is an Electron-based desktop application with a Next.js web dashboard for account management. The architecture follows strict separation of concerns with centralized data logic.

### Core Principles
1. **Centralized Data Logic**: All database operations happen in the Electron main process
2. **Feature-Based Modularity**: Code organized by feature in `src/features/`
3. **Dual-Database Repositories**: Every repository has SQLite and Firebase implementations
4. **AI Provider Abstraction**: New AI providers added via factory pattern
5. **Encryption by Default**: All sensitive data encrypted before Firebase storage

### Directory Structure

#### Electron App (`src/`)
- `src/index.js` - Main process entry point with app lifecycle management
- `src/features/` - Feature-based modules (ask, listen, settings, shortcuts)
- `src/ui/` - Renderer process UI components and views
- `src/window/` - Window management and layout
- `src/bridge/` - IPC communication bridges
- `src/features/common/` - Shared services and repositories

#### Web Dashboard (`pickleglass_web/`)
- `app/` - Next.js app router pages
- `backend_node/` - Express.js API server
- `components/` - React components
- `utils/` - Utility functions for auth, API, Firebase

### Data Flow Architecture

**Service-Repository Pattern:**
- Views (UI) → Services (business logic) → Repositories (data access)
- Services are feature-specific or common (in `src/features/common/services/`)
- Repositories use factory pattern to switch between SQLite and Firebase

**Repository Factory Pattern:**
1. Service calls high-level repository function
2. Repository index.js determines SQLite vs Firebase based on auth state
3. User ID automatically injected into database calls
4. Selected repository executes operation

**Web Dashboard IPC Flow:**
Next.js Frontend → Express Backend → IPC Request → Electron Main Process → Repository → Database

### Key Services

- `authService` - Firebase authentication and user state management
- `modelStateService` - AI provider and model selection management  
- `encryptionService` - Data encryption for Firebase storage
- `ollamaService` - Local Ollama LLM management
- `whisperService` - Local Whisper STT management

### Database Schema

Single source of truth: `src/features/common/config/schema.js`
- Contains all SQLite table definitions
- Any schema changes must be updated here
- Supports sessions, transcripts, AI messages, summaries, presets, models

### AI Provider Integration

Add new providers in `src/features/common/ai/providers/`:
1. Create provider file implementing base interface
2. Register in `factory.js`
3. Providers handle: OpenAI, Anthropic, Google Gemini, Deepgram, Whisper, Ollama

### Build System

- `build.js` - esbuild configuration for renderer process
- Builds `HeaderController.js` and `PickleGlassApp.js` to `public/build/`
- Next.js handles web dashboard builds separately

### Security Considerations

- API keys stored encrypted via keychain/Windows Credential Manager
- All Firebase data encrypted using `createEncryptedConverter`
- No sensitive data in logs or commits
- Protocol handling for deep links (`pickleglass://`)

## Development Workflow

1. Always run `npm run setup` for new environments
2. Use `npm run lint` before committing
3. Feature development should follow existing patterns in `src/features/`
4. New repositories need both SQLite and Firebase implementations
5. UI changes require building renderer process
6. Web dashboard changes need separate Next.js build

## Common Issues

- Node.js version must be 20.x.x for native dependencies
- Windows requires Build Tools for Visual Studio
- Python required for native module compilation
- SQLite database automatically created on first run
- Firebase requires authentication for cloud features