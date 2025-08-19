/**
 * Migration 001: Initial Schema
 * Creates the base schema with existing tables
 */

/**
 * Database interface for migrations
 */
export interface MigrationDatabase {
  exec(sql: string): Promise<void>;
  get<T = any>(sql: string, params?: any[]): Promise<T | undefined>;
  all<T = any>(sql: string, params?: any[]): Promise<T[]>;
}

/**
 * Migration interface defining the structure of a database migration
 */
export interface Migration {
  /** Migration version number */
  version: number;
  /** Human-readable description of what this migration does */
  description: string;
  /** Filename of the migration (set by migration loader) */
  filename?: string;
  /** Apply the migration (upgrade) */
  up(db: MigrationDatabase): Promise<void>;
  /** Rollback the migration (downgrade) */
  down(db: MigrationDatabase): Promise<void>;
}

/**
 * SQL template literal for better syntax highlighting and type safety
 */
function sql(strings: TemplateStringsArray, ...values: any[]): string {
  return strings.reduce((result, string, i) => {
    return result + string + (values[i] || '');
  }, '');
}

const migration: Migration = {
  version: 1,
  description: 'Initial schema with core tables',
  
  async up(db: MigrationDatabase): Promise<void> {
    console.log('[Migration 001] Applying initial schema...');
    
    // Users table
    await db.exec(sql`
      CREATE TABLE IF NOT EXISTS users (
        uid TEXT PRIMARY KEY,
        display_name TEXT NOT NULL,
        email TEXT NOT NULL,
        created_at INTEGER,
        auto_update_enabled INTEGER DEFAULT 1,
        has_migrated_to_firebase INTEGER DEFAULT 0
      )
    `);

    // Sessions table
    await db.exec(sql`
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        uid TEXT NOT NULL,
        title TEXT,
        session_type TEXT DEFAULT 'ask',
        started_at INTEGER,
        ended_at INTEGER,
        sync_state TEXT DEFAULT 'clean',
        updated_at INTEGER
      )
    `);

    // Transcripts table
    await db.exec(sql`
      CREATE TABLE IF NOT EXISTS transcripts (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        start_at INTEGER,
        end_at INTEGER,
        speaker TEXT,
        text TEXT,
        lang TEXT,
        created_at INTEGER,
        sync_state TEXT DEFAULT 'clean'
      )
    `);

    // AI Messages table
    await db.exec(sql`
      CREATE TABLE IF NOT EXISTS ai_messages (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        sent_at INTEGER,
        role TEXT,
        content TEXT,
        tokens INTEGER,
        model TEXT,
        created_at INTEGER,
        sync_state TEXT DEFAULT 'clean'
      )
    `);

    // Summaries table
    await db.exec(sql`
      CREATE TABLE IF NOT EXISTS summaries (
        session_id TEXT PRIMARY KEY,
        generated_at INTEGER,
        model TEXT,
        text TEXT,
        tldr TEXT,
        bullet_json TEXT,
        action_json TEXT,
        tokens_used INTEGER,
        updated_at INTEGER,
        sync_state TEXT DEFAULT 'clean'
      )
    `);

    // Prompt Presets table
    await db.exec(sql`
      CREATE TABLE IF NOT EXISTS prompt_presets (
        id TEXT PRIMARY KEY,
        uid TEXT NOT NULL,
        title TEXT NOT NULL,
        prompt TEXT NOT NULL,
        is_default INTEGER NOT NULL,
        created_at INTEGER,
        sync_state TEXT DEFAULT 'clean'
      )
    `);

    // Ollama Models table
    await db.exec(sql`
      CREATE TABLE IF NOT EXISTS ollama_models (
        name TEXT PRIMARY KEY,
        size TEXT NOT NULL,
        installed INTEGER DEFAULT 0,
        installing INTEGER DEFAULT 0
      )
    `);

    // Whisper Models table
    await db.exec(sql`
      CREATE TABLE IF NOT EXISTS whisper_models (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        size TEXT NOT NULL,
        installed INTEGER DEFAULT 0,
        installing INTEGER DEFAULT 0
      )
    `);

    // Provider Settings table
    await db.exec(sql`
      CREATE TABLE IF NOT EXISTS provider_settings (
        provider TEXT NOT NULL,
        api_key TEXT,
        selected_llm_model TEXT,
        selected_stt_model TEXT,
        is_active_llm INTEGER DEFAULT 0,
        is_active_stt INTEGER DEFAULT 0,
        created_at INTEGER,
        updated_at INTEGER,
        PRIMARY KEY (provider)
      )
    `);

    // Shortcuts table
    await db.exec(sql`
      CREATE TABLE IF NOT EXISTS shortcuts (
        action TEXT PRIMARY KEY,
        accelerator TEXT NOT NULL,
        created_at INTEGER
      )
    `);

    // Permissions table
    await db.exec(sql`
      CREATE TABLE IF NOT EXISTS permissions (
        uid TEXT PRIMARY KEY,
        keychain_completed INTEGER DEFAULT 0
      )
    `);

    console.log('[Migration 001] Initial schema applied successfully');
  },

  async down(db: MigrationDatabase): Promise<void> {
    console.log('[Migration 001] Rolling back initial schema...');
    
    const tables: readonly string[] = [
      'permissions', 'shortcuts', 'provider_settings', 'whisper_models',
      'ollama_models', 'prompt_presets', 'summaries', 'ai_messages',
      'transcripts', 'sessions', 'users'
    ] as const;

    for (const table of tables) {
      await db.exec(sql`DROP TABLE IF EXISTS ${table}`);
    }

    console.log('[Migration 001] Initial schema rolled back successfully');
  }
};

export default migration;
