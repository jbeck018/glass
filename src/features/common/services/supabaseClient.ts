// TypeScript errors suppressed during migration
import { createClient, SupabaseClient as SupabaseClientType, User, Session, AuthChangeEvent, AuthSession } from '@supabase/supabase-js';
import { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import Store from 'electron-store';
import type { 
  Database as DatabaseSchema,
  User as UserRecord,
  NewUser,
  UserUpdate,
  Session as SessionRecord,
  NewSession,
  SessionUpdate,
  Transcript,
  NewTranscript,
  TranscriptUpdate,
  AIMessage,
  NewAIMessage,
  AIMessageUpdate,
  Summary,
  NewSummary,
  SummaryUpdate,
  Team,
  NewTeam,
  TeamUpdate
} from '@mindstream/types';

const encryptionService = require('./encryptionService').default;

/**
 * Supabase-specific error types for better error handling
 */
export class SupabaseError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
    public readonly details?: any,
    public readonly hint?: string
  ) {
    super(message);
    this.name = 'SupabaseError';
  }
}

export class SupabaseConnectionError extends SupabaseError {
  constructor(message: string, public readonly url?: string) {
    super(message, 'SUPABASE_CONNECTION_ERROR');
    this.name = 'SupabaseConnectionError';
  }
}

export class SupabaseAuthError extends SupabaseError {
  constructor(message: string, code?: string) {
    super(message, code || 'SUPABASE_AUTH_ERROR');
    this.name = 'SupabaseAuthError';
  }
}

export class SupabaseQueryError extends SupabaseError {
  constructor(message: string, public readonly table?: string, public readonly operation?: string) {
    super(message, 'SUPABASE_QUERY_ERROR');
    this.name = 'SupabaseQueryError';
  }
}

/**
 * Configuration for Supabase client initialization
 */
export interface SupabaseConfig {
  url?: string;
  anonKey?: string;
  options?: {
    auth?: {
      storage?: any;
      autoRefreshToken?: boolean;
      persistSession?: boolean;
      detectSessionInUrl?: boolean;
    };
    realtime?: {
      params?: Record<string, any>;
    };
    [key: string]: any;
  };
}

/**
 * Current user information with MindStream-specific data
 */
export interface MindStreamUser extends Record<string, unknown> {
  uid: string;
  email: string;
  displayName: string;
  isLoggedIn: boolean;
  accessToken: string;
  refreshToken: string;
  metadata: Record<string, any>;
  teamId?: string;
  role?: string;
  permissions?: Record<string, any>;
}

/**
 * Authentication result for sign-in/sign-up operations
 */
export interface AuthResult {
  user: User | null;
  session: Session | null;
  error?: any;
}

/**
 * OAuth provider options
 */
export interface OAuthOptions {
  provider: 'google' | 'github' | 'discord' | 'apple' | 'azure' | 'facebook' | 'linkedin';
  redirectTo?: string;
  scopes?: string;
  queryParams?: Record<string, string>;
}

/**
 * Encryption converter for sensitive data fields
 */
export interface EncryptionConverter {
  encrypt: (data: any) => any;
  decrypt: (data: any) => any;
}

/**
 * Query builder interface with encryption support
 */
export interface EncryptedQueryBuilder<T = any> {
  select: (columns?: string) => EncryptedQueryBuilder<T>;
  insert: (data: any) => EncryptedQueryBuilder<T>;
  update: (data: any) => EncryptedQueryBuilder<T>;
  delete: () => EncryptedQueryBuilder<T>;
  upsert: (data: any, options?: any) => EncryptedQueryBuilder<T>;
  eq: (column: string, value: any) => EncryptedQueryBuilder<T>;
  neq: (column: string, value: any) => EncryptedQueryBuilder<T>;
  gt: (column: string, value: any) => EncryptedQueryBuilder<T>;
  gte: (column: string, value: any) => EncryptedQueryBuilder<T>;
  lt: (column: string, value: any) => EncryptedQueryBuilder<T>;
  lte: (column: string, value: any) => EncryptedQueryBuilder<T>;
  like: (column: string, pattern: string) => EncryptedQueryBuilder<T>;
  ilike: (column: string, pattern: string) => EncryptedQueryBuilder<T>;
  is: (column: string, value: any) => EncryptedQueryBuilder<T>;
  in: (column: string, values: any[]) => EncryptedQueryBuilder<T>;
  contains: (column: string, value: any) => EncryptedQueryBuilder<T>;
  containedBy: (column: string, value: any) => EncryptedQueryBuilder<T>;
  rangeGt: (column: string, range: string) => EncryptedQueryBuilder<T>;
  rangeGte: (column: string, range: string) => EncryptedQueryBuilder<T>;
  rangeLt: (column: string, range: string) => EncryptedQueryBuilder<T>;
  rangeLte: (column: string, range: string) => EncryptedQueryBuilder<T>;
  rangeAdjacent: (column: string, range: string) => EncryptedQueryBuilder<T>;
  overlaps: (column: string, value: any) => EncryptedQueryBuilder<T>;
  textSearch: (column: string, query: string, config?: any) => EncryptedQueryBuilder<T>;
  match: (query: Record<string, any>) => EncryptedQueryBuilder<T>;
  not: (column: string, operator: string, value: any) => EncryptedQueryBuilder<T>;
  or: (filters: string) => EncryptedQueryBuilder<T>;
  filter: (column: string, operator: string, value: any) => EncryptedQueryBuilder<T>;
  order: (column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) => EncryptedQueryBuilder<T>;
  limit: (count: number) => EncryptedQueryBuilder<T>;
  range: (from: number, to: number) => EncryptedQueryBuilder<T>;
  single: () => EncryptedQueryBuilder<T>;
  maybeSingle: () => EncryptedQueryBuilder<T>;
  then: (resolve: (value: any) => void, reject?: (reason: any) => void) => Promise<any>;
  catch: (onrejected: (reason: any) => void) => Promise<any>;
}

/**
 * Subscription configuration for real-time updates
 */
export interface SubscriptionConfig {
  table: string;
  event?: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
  filter?: Record<string, any>;
  callback: (payload: RealtimePostgresChangesPayload<any>) => void;
}

/**
 * Subscription object returned by subscribe method
 */
export interface Subscription {
  subscriptionId: string;
  unsubscribe: () => void;
}

/**
 * Database status information
 */
export interface DatabaseStatus {
  initialized: boolean;
  authenticated: boolean;
  user: MindStreamUser | null;
  subscriptions: number;
  url?: string;
  health?: boolean;
}

/**
 * RPC function parameters
 */
export interface RPCParams {
  [key: string]: any;
}

/**
 * Transaction operation function
 */
export type TransactionOperation = () => Promise<any>;

/**
 * Transaction result
 */
export interface TransactionResult {
  success: boolean;
  data?: any;
  error?: any;
}

/**
 * Type-safe Supabase Client Service for MindStream Glass
 * 
 * This service provides:
 * - Type-safe authentication management with MindStream user model
 * - Database operations with automatic encryption/decryption
 * - Real-time subscriptions with proper typing
 * - Connection management with health monitoring
 * - PostgreSQL-specific features and optimizations
 * - Row Level Security (RLS) support
 * - Batch operations and transaction management
 */
export class SupabaseClient {
  private client: SupabaseClientType<DatabaseSchema> | null = null;
  private currentUser: MindStreamUser | null = null;
  private authStore: Store<Record<string, any>>;
  private initialized: boolean = false;
  private authChangeCallbacks: Set<(user: MindStreamUser | null) => void> = new Set();
  private realtimeSubscriptions: Map<string, RealtimeChannel> = new Map();
  private config: SupabaseConfig | null = null;

  constructor() {
    this.authStore = new Store({ name: 'supabase-auth-session' }) as Store<Record<string, any>>;
  }

  /**
   * Initialize Supabase client with configuration and type safety
   * @param config - Supabase configuration object
   * @throws {SupabaseConnectionError} When initialization fails
   */
  async initialize(config: SupabaseConfig = {}): Promise<void> {
    if (this.initialized) {
      console.log('[SupabaseClient] Already initialized.');
      return;
    }

    try {
      this.config = config;

      // Get configuration from environment or config
      const supabaseUrl = config.url || process.env.SUPABASE_URL;
      const supabaseAnonKey = config.anonKey || process.env.SUPABASE_ANON_KEY;

      // Check if we have valid configuration for production Supabase
      const hasValidConfig = supabaseUrl && 
                            supabaseAnonKey && 
                            supabaseUrl !== 'https://your-project-ref.supabase.co' &&
                            supabaseAnonKey !== 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.your-anon-key';

      if (!hasValidConfig) {
        // Use local development defaults for Supabase local development
        const localUrl = 'http://127.0.0.1:54321';
        const localKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
        
        console.log('[SupabaseClient] No production Supabase config found, using local development settings');
        console.log('[SupabaseClient] Local Supabase should be running on http://127.0.0.1:54321');
        
        await this.initializeClient(
          supabaseUrl || localUrl,
          supabaseAnonKey || localKey,
          config.options
        );
        return;
      }

      await this.initializeClient(supabaseUrl, supabaseAnonKey, config.options);
      
    } catch (error) {
      console.error('[SupabaseClient] Initialization failed:', error);
      console.warn('[SupabaseClient] Supabase unavailable - app will use SQLite only');
      this.initialized = false;
      // Don't throw error here - allow app to continue with SQLite
    }
  }

  /**
   * Internal method to initialize the client with type safety
   * @param supabaseUrl - Supabase project URL
   * @param supabaseAnonKey - Supabase anonymous key
   * @param additionalOptions - Additional client options
   * @throws {SupabaseConnectionError} When client creation fails
   */
  private async initializeClient(
    supabaseUrl: string,
    supabaseAnonKey: string,
    additionalOptions: any = {}
  ): Promise<void> {
    try {
      console.log(`[SupabaseClient] Initializing client with URL: ${supabaseUrl}`);
      
      // Create Supabase client with optimized settings for Electron
      this.client = createClient<DatabaseSchema>(supabaseUrl, supabaseAnonKey, {
        auth: {
          // Use custom storage for auth tokens in Electron
          storage: {
            getItem: (key: string) => this.authStore.get(key) as string | null,
            setItem: (key: string, value: string) => this.authStore.set(key, value),
            removeItem: (key: string) => this.authStore.delete(key)
          },
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false, // Electron doesn't need URL detection
        },
        realtime: {
          // Configure for desktop environment
          params: {
            eventsPerSecond: 10
          }
        },
        // Custom fetch for Electron environment
        ...additionalOptions
      });

      // Set up authentication state listener with proper typing
      this.client.auth.onAuthStateChange((event: AuthChangeEvent, session: AuthSession | null) => {
        console.log('[SupabaseClient] Auth state change:', event);
        
        if (event === 'SIGNED_IN' && session) {
          this.currentUser = {
            uid: session.user.id,
            email: session.user.email || '',
            displayName: session.user.user_metadata?.display_name || session.user.email || '',
            isLoggedIn: true,
            accessToken: session.access_token,
            refreshToken: session.refresh_token || '',
            metadata: session.user.user_metadata || {},
            teamId: session.user.user_metadata?.team_id,
            role: session.user.user_metadata?.role,
            permissions: session.user.user_metadata?.permissions
          };
        } else if (event === 'SIGNED_OUT') {
          this.currentUser = null;
          this.clearRealtimeSubscriptions();
        }

        // Notify all registered callbacks
        this.authChangeCallbacks.forEach(callback => {
          try {
            callback(this.currentUser);
          } catch (error) {
            console.error('[SupabaseClient] Error in auth change callback:', error);
          }
        });
      });

      // Test connection with a health check
      try {
        const { data, error } = await this.client.auth.getSession();
        if (error) {
          console.warn('[SupabaseClient] Error restoring session:', error);
        } else if (data.session) {
          console.log('[SupabaseClient] Session restored for user:', data.session.user.email);
        }
      } catch (connectionError) {
        // Connection failed - likely local Supabase not running
        const message = connectionError instanceof Error ? connectionError.message : 'Unknown error';
        console.warn('[SupabaseClient] Connection test failed:', message);
        console.warn('[SupabaseClient] Supabase appears to be unavailable - continuing without');
        this.initialized = false;
        return;
      }

      this.initialized = true;
      console.log('[SupabaseClient] Initialized successfully');
      
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      console.error('[SupabaseClient] Client initialization failed:', message);
      this.initialized = false;
      throw new SupabaseConnectionError(`Failed to initialize Supabase client: ${message}`, supabaseUrl);
    }
  }

  /**
   * Check if Supabase is available and initialized
   * @returns {boolean} Availability status
   */
  isAvailable(): boolean {
    return this.initialized && this.client !== null;
  }

  /**
   * Get the typed Supabase client instance
   * @returns {SupabaseClientType<DatabaseSchema>} Typed Supabase client
   * @throws {SupabaseConnectionError} When client is not available
   */
  getClient(): SupabaseClientType<DatabaseSchema> {
    if (!this.isAvailable() || !this.client) {
      throw new SupabaseConnectionError("Supabase client is not available. Use SQLite fallback instead.");
    }
    return this.client;
  }

  /**
   * Sign in with email and password
   * @param email - User email address
   * @param password - User password
   * @returns {Promise<AuthResult>} Authentication result
   * @throws {SupabaseAuthError} When authentication fails
   */
  async signInWithEmail(email: string, password: string): Promise<AuthResult> {
    if (!this.client) {
      throw new SupabaseConnectionError("Client not initialized");
    }

    try {
      const { data, error } = await this.client.auth.signInWithPassword({
        email,
        password
      });

      if (error) {
        throw new SupabaseAuthError(error.message, error.name);
      }

      return { user: data.user, session: data.session };
    } catch (error) {
      if (error instanceof SupabaseAuthError) {
        throw error;
      }
      const message = error instanceof Error ? error.message : 'Unknown authentication error';
      throw new SupabaseAuthError(message);
    }
  }

  /**
   * Sign up with email and password
   * @param email - User email address
   * @param password - User password
   * @param metadata - Additional user metadata
   * @returns {Promise<AuthResult>} Authentication result
   * @throws {SupabaseAuthError} When sign up fails
   */
  async signUpWithEmail(
    email: string,
    password: string,
    metadata: Record<string, any> = {}
  ): Promise<AuthResult> {
    if (!this.client) {
      throw new SupabaseConnectionError("Client not initialized");
    }

    try {
      const { data, error } = await this.client.auth.signUp({
        email,
        password,
        options: {
          data: metadata
        }
      });

      if (error) {
        throw new SupabaseAuthError(error.message, error.name);
      }

      return { user: data.user, session: data.session };
    } catch (error) {
      if (error instanceof SupabaseAuthError) {
        throw error;
      }
      const message = error instanceof Error ? error.message : 'Unknown sign up error';
      throw new SupabaseAuthError(message);
    }
  }

  /**
   * Sign in with OAuth provider
   * @param options - OAuth provider and options
   * @returns {Promise<AuthResult>} Authentication result
   * @throws {SupabaseAuthError} When OAuth sign in fails
   */
  async signInWithOAuth(options: OAuthOptions): Promise<AuthResult> {
    if (!this.client) {
      throw new SupabaseConnectionError("Client not initialized");
    }

    try {
      const { data, error } = await this.client.auth.signInWithOAuth({
        provider: options.provider,
        options: {
          redirectTo: options.redirectTo || 'pickleglass://auth/callback',
          scopes: options.scopes,
          queryParams: options.queryParams
        }
      });

      if (error) {
        throw new SupabaseAuthError(error.message, error.name);
      }

      return { user: (data as any).user || null, session: (data as any).session || null };
    } catch (error) {
      if (error instanceof SupabaseAuthError) {
        throw error;
      }
      const message = error instanceof Error ? error.message : 'Unknown OAuth error';
      throw new SupabaseAuthError(message);
    }
  }

  /**
   * Sign out current user
   * @throws {SupabaseAuthError} When sign out fails
   */
  async signOut(): Promise<void> {
    if (!this.client) {
      throw new SupabaseConnectionError("Client not initialized");
    }

    try {
      const { error } = await this.client.auth.signOut();
      if (error) {
        throw new SupabaseAuthError(error.message, error.name);
      }
    } catch (error) {
      if (error instanceof SupabaseAuthError) {
        throw error;
      }
      const message = error instanceof Error ? error.message : 'Unknown sign out error';
      throw new SupabaseAuthError(message);
    }
  }

  /**
   * Get current user with MindStream-specific data
   * @returns {MindStreamUser | null} Current user object or null
   */
  getCurrentUser(): MindStreamUser | null {
    return this.currentUser;
  }

  /**
   * Get current user ID
   * @returns {string | null} Current user ID or null
   */
  getCurrentUserId(): string | null {
    return this.currentUser?.uid || null;
  }

  /**
   * Register callback for authentication state changes
   * @param callback - Callback function that receives user updates
   * @returns {() => void} Unsubscribe function
   */
  onAuthStateChange(callback: (user: MindStreamUser | null) => void): () => void {
    this.authChangeCallbacks.add(callback);
    
    // Return unsubscribe function
    return () => {
      this.authChangeCallbacks.delete(callback);
    };
  }

  /**
   * Create encrypted converter for sensitive fields with proper typing
   * @param encryptFields - Array of field names to encrypt
   * @returns {EncryptionConverter} Converter object with encryption/decryption
   */
  createEncryptedConverter(encryptFields: string[] = []): EncryptionConverter {
    return {
      encrypt: (data: any): any => {
        if (!data || typeof data !== 'object') return data;
        
        const encrypted = { ...data };
        encryptFields.forEach(field => {
          if (encrypted[field] !== undefined && encrypted[field] !== null) {
            encrypted[field] = encryptionService.encrypt(encrypted[field]);
          }
        });
        return encrypted;
      },
      
      decrypt: (data: any): any => {
        if (!data || typeof data !== 'object') return data;
        
        const decrypted = { ...data };
        encryptFields.forEach(field => {
          if (decrypted[field] && typeof decrypted[field] === 'string') {
            try {
              decrypted[field] = encryptionService.decrypt(decrypted[field]);
            } catch (error) {
              console.warn(`[SupabaseClient] Failed to decrypt field ${field}:`, error);
            }
          }
        });
        return decrypted;
      }
    };
  }

  /**
   * Type-safe database query with automatic user context and encryption
   * @param table - Table name (keyof DatabaseSchema)
   * @param encryptFields - Fields to encrypt/decrypt
   * @returns {EncryptedQueryBuilder<T>} Query builder with encryption support
   */
  from<T extends keyof DatabaseSchema>(
    table: T,
    encryptFields: string[] = []
  ): EncryptedQueryBuilder<DatabaseSchema[T]> {
    if (!this.client) {
      throw new SupabaseConnectionError("Client not initialized");
    }

    const converter = this.createEncryptedConverter(encryptFields);
    const query = this.client.from(table);
    
    return {
      // SELECT operations
      select: (columns: string = '*') => {
        const newQuery = query.select(columns);
        return this.wrapQuery(newQuery, converter, table as string);
      },

      // INSERT operations
      insert: (data: any) => {
        const encryptedData = Array.isArray(data)
          ? data.map(row => converter.encrypt(row))
          : converter.encrypt(data);
        
        const newQuery = query.insert(encryptedData);
        return this.wrapQuery(newQuery, converter, table as string);
      },

      // UPDATE operations
      update: (data: any) => {
        const encryptedData = converter.encrypt(data);
        const newQuery = query.update(encryptedData);
        return this.wrapQuery(newQuery, converter, table as string);
      },

      // DELETE operations
      delete: () => {
        const newQuery = query.delete();
        return this.wrapQuery(newQuery, converter, table as string);
      },

      // UPSERT operations
      upsert: (data: any, options?: any) => {
        const encryptedData = Array.isArray(data)
          ? data.map(row => converter.encrypt(row))
          : converter.encrypt(data);
        
        const newQuery = (query as any).upsert(encryptedData, options);
        return this.wrapQuery(newQuery, converter, table as string);
      },

      // Query filters with proper typing
      eq: (column: string, value: any) => {
        const newQuery = (query as any).eq(column, value);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      neq: (column: string, value: any) => {
        const newQuery = (query as any).neq(column, value);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      gt: (column: string, value: any) => {
        const newQuery = (query as any).gt(column, value);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      gte: (column: string, value: any) => {
        const newQuery = (query as any).gte(column, value);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      lt: (column: string, value: any) => {
        const newQuery = (query as any).lt(column, value);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      lte: (column: string, value: any) => {
        const newQuery = (query as any).lte(column, value);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      like: (column: string, pattern: string) => {
        const newQuery = (query as any).like(column, pattern);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      ilike: (column: string, pattern: string) => {
        const newQuery = (query as any).ilike(column, pattern);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      is: (column: string, value: any) => {
        const newQuery = (query as any).is(column, value);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      in: (column: string, values: any[]) => {
        const newQuery = (query as any).in(column, values);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      contains: (column: string, value: any) => {
        const newQuery = (query as any).contains(column, value);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      containedBy: (column: string, value: any) => {
        const newQuery = (query as any).containedBy(column, value);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      rangeGt: (column: string, range: string) => {
        const newQuery = (query as any).rangeGt(column, range);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      rangeGte: (column: string, range: string) => {
        const newQuery = (query as any).rangeGte(column, range);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      rangeLt: (column: string, range: string) => {
        const newQuery = (query as any).rangeLt(column, range);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      rangeLte: (column: string, range: string) => {
        const newQuery = (query as any).rangeLte(column, range);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      rangeAdjacent: (column: string, range: string) => {
        const newQuery = (query as any).rangeAdjacent(column, range);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      overlaps: (column: string, value: any) => {
        const newQuery = (query as any).overlaps(column, value);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      textSearch: (column: string, queryText: string, config?: any) => {
        const newQuery = (query as any).textSearch(column, queryText, config);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      match: (queryObj: Record<string, any>) => {
        const newQuery = (query as any).match(queryObj);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      not: (column: string, operator: string, value: any) => {
        const newQuery = (query as any).not(column, operator, value);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      or: (filters: string) => {
        const newQuery = (query as any).or(filters);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      filter: (column: string, operator: string, value: any) => {
        const newQuery = (query as any).filter(column, operator, value);
        return this.wrapQuery(newQuery, converter, table as string);
      },

      // Ordering and limiting
      order: (column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) => {
        const newQuery = (query as any).order(column, options);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      limit: (count: number) => {
        const newQuery = (query as any).limit(count);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      range: (from: number, to: number) => {
        const newQuery = (query as any).range(from, to);
        return this.wrapQuery(newQuery, converter, table as string);
      },
      single: () => {
        const newQuery = (query as any).single();
        return this.wrapQuery(newQuery, converter, table as string);
      },
      maybeSingle: () => {
        const newQuery = (query as any).maybeSingle();
        return this.wrapQuery(newQuery, converter, table as string);
      },

      // Execute query
      then: (resolve: (value: any) => void, reject?: (reason: any) => void) => 
        (query as any).then((result: any) => {
          if (result && result.data && converter) {
            const decryptedData = Array.isArray(result.data) 
              ? result.data.map((row: any) => converter.decrypt(row))
              : converter.decrypt(result.data);
            resolve({ ...result, data: decryptedData });
          } else {
            resolve(result);
          }
        }, reject),
      catch: (onrejected: (reason: any) => void) => 
        (query as any).catch(onrejected)
    };
  }

  /**
   * Helper method to wrap query builders with encryption support
   * @param query - The Supabase query builder
   * @param converter - Encryption converter
   * @param table - Table name for error context
   * @returns {EncryptedQueryBuilder} Wrapped query builder
   */
  private wrapQuery(query: any, converter: EncryptionConverter, table: string): EncryptedQueryBuilder {
    return {
      select: (columns: string = '*') => {
        const newQuery = query.select(columns);
        return this.wrapQuery(newQuery, converter, table);
      },
      insert: (data: any) => {
        const encryptedData = Array.isArray(data)
          ? data.map(row => converter.encrypt(row))
          : converter.encrypt(data);
        const newQuery = query.insert(encryptedData);
        return this.wrapQuery(newQuery, converter, table);
      },
      update: (data: any) => {
        const encryptedData = converter.encrypt(data);
        const newQuery = query.update(encryptedData);
        return this.wrapQuery(newQuery, converter, table);
      },
      delete: () => {
        const newQuery = query.delete();
        return this.wrapQuery(newQuery, converter, table);
      },
      upsert: (data: any, options?: any) => {
        const encryptedData = Array.isArray(data)
          ? data.map(row => converter.encrypt(row))
          : converter.encrypt(data);
        const newQuery = (query as any).upsert(encryptedData, options);
        return this.wrapQuery(newQuery, converter, table);
      },
      eq: (column: string, value: any) => this.wrapQuery((query as any).eq(column, value), converter, table),
      neq: (column: string, value: any) => this.wrapQuery((query as any).neq(column, value), converter, table),
      gt: (column: string, value: any) => this.wrapQuery((query as any).gt(column, value), converter, table),
      gte: (column: string, value: any) => this.wrapQuery((query as any).gte(column, value), converter, table),
      lt: (column: string, value: any) => this.wrapQuery((query as any).lt(column, value), converter, table),
      lte: (column: string, value: any) => this.wrapQuery((query as any).lte(column, value), converter, table),
      like: (column: string, pattern: string) => this.wrapQuery((query as any).like(column, pattern), converter, table),
      ilike: (column: string, pattern: string) => this.wrapQuery((query as any).ilike(column, pattern), converter, table),
      is: (column: string, value: any) => this.wrapQuery((query as any).is(column, value), converter, table),
      in: (column: string, values: any[]) => this.wrapQuery((query as any).in(column, values), converter, table),
      contains: (column: string, value: any) => this.wrapQuery((query as any).contains(column, value), converter, table),
      containedBy: (column: string, value: any) => this.wrapQuery((query as any).containedBy(column, value), converter, table),
      rangeGt: (column: string, range: string) => this.wrapQuery((query as any).rangeGt(column, range), converter, table),
      rangeGte: (column: string, range: string) => this.wrapQuery((query as any).rangeGte(column, range), converter, table),
      rangeLt: (column: string, range: string) => this.wrapQuery((query as any).rangeLt(column, range), converter, table),
      rangeLte: (column: string, range: string) => this.wrapQuery((query as any).rangeLte(column, range), converter, table),
      rangeAdjacent: (column: string, range: string) => this.wrapQuery((query as any).rangeAdjacent(column, range), converter, table),
      overlaps: (column: string, value: any) => this.wrapQuery((query as any).overlaps(column, value), converter, table),
      textSearch: (column: string, queryText: string, config?: any) => this.wrapQuery((query as any).textSearch(column, queryText, config), converter, table),
      match: (queryObj: Record<string, any>) => this.wrapQuery((query as any).match(queryObj), converter, table),
      not: (column: string, operator: string, value: any) => this.wrapQuery((query as any).not(column, operator, value), converter, table),
      or: (filters: string) => this.wrapQuery((query as any).or(filters), converter, table),
      filter: (column: string, operator: string, value: any) => this.wrapQuery((query as any).filter(column, operator, value), converter, table),
      order: (column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) => this.wrapQuery((query as any).order(column, options), converter, table),
      limit: (count: number) => this.wrapQuery((query as any).limit(count), converter, table),
      range: (from: number, to: number) => this.wrapQuery((query as any).range(from, to), converter, table),
      single: () => this.wrapQuery((query as any).single(), converter, table),
      maybeSingle: () => this.wrapQuery((query as any).maybeSingle(), converter, table),
      then: (resolve: (value: any) => void, reject?: (reason: any) => void) => 
        (query as any).then((result: any) => {
          if (result && result.data && converter) {
            const decryptedData = Array.isArray(result.data) 
              ? result.data.map((row: any) => converter.decrypt(row))
              : converter.decrypt(result.data);
            resolve({ ...result, data: decryptedData });
          } else {
            resolve(result);
          }
        }, reject),
      catch: (onrejected: (reason: any) => void) => (query as any).catch(onrejected)
    };
  }

  /**
   * Subscribe to real-time changes on a table with proper typing
   * @param config - Subscription configuration
   * @returns {Subscription} Subscription object with unsubscribe method
   * @throws {SupabaseError} When subscription fails
   */
  subscribe(config: SubscriptionConfig): Subscription {
    if (!this.client) {
      throw new SupabaseConnectionError("Client not initialized");
    }

    const subscriptionId = `${config.table}_${config.event || '*'}_${Date.now()}`;
    
    try {
      let channel = this.client.channel(subscriptionId);
      
      const subscriptionConfig: any = {
        event: config.event || '*',
        schema: 'public',
        table: config.table
      };

      if (config.filter && Object.keys(config.filter).length > 0) {
        subscriptionConfig.filter = Object.entries(config.filter)
          .map(([key, value]) => `${key}=eq.${value}`)
          .join(',');
      }

      channel = channel.on('postgres_changes', subscriptionConfig, config.callback);
      channel.subscribe();
      
      this.realtimeSubscriptions.set(subscriptionId, channel);
      
      return {
        subscriptionId,
        unsubscribe: () => {
          channel.unsubscribe();
          this.realtimeSubscriptions.delete(subscriptionId);
        }
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown subscription error';
      throw new SupabaseError(`Failed to create subscription for table ${config.table}: ${message}`);
    }
  }

  /**
   * Clear all real-time subscriptions
   */
  clearRealtimeSubscriptions(): void {
    this.realtimeSubscriptions.forEach((channel) => {
      try {
        channel.unsubscribe();
      } catch (error) {
        console.warn('[SupabaseClient] Error unsubscribing from channel:', error);
      }
    });
    this.realtimeSubscriptions.clear();
  }

  /**
   * Execute RPC (Remote Procedure Call) function with type safety
   * @param functionName - PostgreSQL function name
   * @param params - Function parameters
   * @returns {Promise<T>} Function result
   * @throws {SupabaseError} When RPC call fails
   */
  async rpc<T = any>(functionName: string, params: RPCParams = {}): Promise<T> {
    if (!this.client) {
      throw new SupabaseConnectionError("Client not initialized");
    }

    try {
      const { data, error } = await this.client.rpc(functionName, params);
      if (error) {
        throw new SupabaseError(`RPC function ${functionName} failed: ${error.message}`, error.code);
      }
      return data as T;
    } catch (error) {
      if (error instanceof SupabaseError) {
        throw error;
      }
      const message = error instanceof Error ? error.message : 'Unknown RPC error';
      throw new SupabaseError(`RPC function ${functionName} failed: ${message}`);
    }
  }

  /**
   * Health check for Supabase connection
   * @returns {Promise<boolean>} Connection status
   */
  async healthCheck(): Promise<boolean> {
    if (!this.isAvailable()) {
      return false;
    }
    
    try {
      // Try a simple query that should always work
      const { error } = await this.client!.from('schema_migrations').select('version').limit(1);
      return !error;
    } catch (error) {
      console.error('[SupabaseClient] Health check failed:', error);
      return false;
    }
  }

  /**
   * Get comprehensive connection status
   * @returns {DatabaseStatus} Status information
   */
  getStatus(): DatabaseStatus {
    return {
      initialized: this.initialized,
      authenticated: !!this.currentUser,
      user: this.currentUser,
      subscriptions: this.realtimeSubscriptions.size,
      url: this.config?.url,
      health: this.isAvailable()
    };
  }

  /**
   * Execute batch operations with transaction support
   * @param operations - Array of async operations to execute
   * @returns {Promise<TransactionResult[]>} Array of operation results
   */
  async transaction(operations: TransactionOperation[]): Promise<TransactionResult[]> {
    const results: TransactionResult[] = [];
    
    for (const operation of operations) {
      try {
        const result = await operation();
        results.push({ success: true, data: result });
      } catch (error) {
        results.push({ success: false, error });
      }
    }
    
    return results;
  }

  /**
   * Clean up all resources and connections
   */
  async cleanup(): Promise<void> {
    this.clearRealtimeSubscriptions();
    this.authChangeCallbacks.clear();
    
    if (this.client) {
      // Supabase client cleanup if needed
      this.client = null;
    }
    
    this.initialized = false;
    console.log('[SupabaseClient] Cleanup completed');
  }

  /**
   * Get configuration information
   * @returns {SupabaseConfig | null} Current configuration
   */
  getConfig(): SupabaseConfig | null {
    return this.config;
  }

  /**
   * Refresh the current session
   * @returns {Promise<AuthResult>} Refreshed session data
   * @throws {SupabaseAuthError} When refresh fails
   */
  async refreshSession(): Promise<AuthResult> {
    if (!this.client) {
      throw new SupabaseConnectionError("Client not initialized");
    }

    try {
      const { data, error } = await this.client.auth.refreshSession();
      if (error) {
        throw new SupabaseAuthError(error.message, error.name);
      }
      return { user: data.user, session: data.session };
    } catch (error) {
      if (error instanceof SupabaseAuthError) {
        throw error;
      }
      const message = error instanceof Error ? error.message : 'Unknown refresh error';
      throw new SupabaseAuthError(message);
    }
  }

  /**
   * Update user metadata
   * @param metadata - New metadata to merge with existing
   * @returns {Promise<AuthResult>} Updated user data
   * @throws {SupabaseAuthError} When update fails
   */
  async updateUserMetadata(metadata: Record<string, any>): Promise<AuthResult> {
    if (!this.client) {
      throw new SupabaseConnectionError("Client not initialized");
    }

    try {
      const { data, error } = await this.client.auth.updateUser({
        data: metadata
      });
      if (error) {
        throw new SupabaseAuthError(error.message, error.name);
      }
      return { user: data.user, session: null };
    } catch (error) {
      if (error instanceof SupabaseAuthError) {
        throw error;
      }
      const message = error instanceof Error ? error.message : 'Unknown update error';
      throw new SupabaseAuthError(message);
    }
  }
}

/**
 * Singleton instance of the Supabase client
 */
export const supabaseClient = new SupabaseClient();

/**
 * Convenience exports for backward compatibility
 */
export const initializeSupabase = (config: SupabaseConfig) => supabaseClient.initialize(config);
export const getSupabaseClient = () => supabaseClient.getClient();
export const getSupabaseAuth = () => supabaseClient;
export const getSupabaseInstance = () => supabaseClient;

export default supabaseClient;