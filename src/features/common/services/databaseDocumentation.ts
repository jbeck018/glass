/**
 * @fileoverview Comprehensive Database Documentation for MindStream Glass
 * 
 * This file provides complete JSDoc documentation for all database operations,
 * type definitions, error handling, and best practices for working with the
 * MindStream Glass database layer.
 * 
 * @version 2.0.0
 * @author MindStream Glass Development Team
 * @since 2025-01-15
 */

/**
 * @namespace DatabaseModule
 * @description Core database functionality for MindStream Glass application
 * 
 * The database module provides a comprehensive, type-safe interface for managing
 * data persistence across SQLite (local) and Supabase (cloud) backends. It includes
 * sophisticated error handling, query optimization, transaction management, and
 * real-time synchronization capabilities.
 * 
 * ## Architecture Overview
 * 
 * The database layer is organized into several key components:
 * 
 * - **Clients**: Type-safe database connection managers
 * - **Query Builders**: Fluent, type-safe query construction
 * - **Transaction Managers**: ACID-compliant transaction handling
 * - **Error Handlers**: Comprehensive error classification and recovery
 * - **Migration Services**: Schema evolution and data migration
 * 
 * ## Key Features
 * 
 * - ✅ **Type Safety**: Full TypeScript support with compile-time validation
 * - ✅ **Dual Backend**: Seamless SQLite/Supabase operation with automatic fallback
 * - ✅ **Performance**: Query optimization, caching, and connection pooling
 * - ✅ **Reliability**: Comprehensive error handling and recovery mechanisms
 * - ✅ **Real-time**: Live data synchronization via Supabase subscriptions
 * - ✅ **Security**: Data encryption, SQL injection prevention, and RLS support
 * 
 * @example
 * ```typescript
 * // Basic database operations
 * import { sqliteClient, supabaseClient } from './services';
 * import { QueryBuilderFactory } from './queryBuilder';
 * 
 * // Type-safe SQLite operations
 * const sqliteBuilder = QueryBuilderFactory.createSQLiteBuilder(
 *   sqliteClient.getKysely(),
 *   'users'
 * );
 * 
 * const users = await sqliteBuilder.select(['uid', 'email', 'display_name']);
 * 
 * // Type-safe Supabase operations with real-time
 * const supabaseBuilder = QueryBuilderFactory.createSupabaseBuilder(
 *   supabaseClient.getClient(),
 *   'sessions'
 * );
 * 
 * const subscription = supabaseBuilder.subscribe((payload) => {
 *   console.log('Session updated:', payload);
 * }, 'UPDATE');
 * ```
 */

/**
 * @namespace SQLiteModule
 * @memberof DatabaseModule
 * @description SQLite-specific database operations and utilities
 * 
 * SQLite serves as the primary local database for MindStream Glass, providing
 * fast, reliable offline access to user data. The SQLite module includes
 * advanced features like WAL mode, query optimization, and schema migration.
 * 
 * ## Connection Management
 * 
 * The SQLite client manages database connections with automatic retry logic,
 * connection pooling, and proper resource cleanup. It uses better-sqlite3
 * for optimal performance and Kysely for type-safe query building.
 * 
 * @example
 * ```typescript
 * import sqliteClient from './sqliteClient';
 * 
 * // Connect to database with error handling
 * try {
 *   sqliteClient.connect('/path/to/database.db');
 *   await sqliteClient.initTables();
 *   console.log('SQLite connected successfully');
 * } catch (error) {
 *   if (error instanceof SQLiteConnectionError) {
 *     console.error('Connection failed:', error.getUserMessage());
 *     // Handle connection error
 *   }
 * }
 * ```
 */

/**
 * @namespace SupabaseModule
 * @memberof DatabaseModule
 * @description Supabase-specific database operations and real-time features
 * 
 * Supabase provides cloud-based PostgreSQL with real-time capabilities,
 * authentication, and Row Level Security (RLS). The Supabase module handles
 * authentication state, real-time subscriptions, and encrypted data storage.
 * 
 * ## Authentication Integration
 * 
 * The Supabase client seamlessly integrates with authentication, automatically
 * managing user sessions and applying RLS policies for data isolation.
 * 
 * @example
 * ```typescript
 * import { supabaseClient } from './supabaseClient';
 * 
 * // Initialize with authentication
 * await supabaseClient.initialize({
 *   url: process.env.SUPABASE_URL,
 *   anonKey: process.env.SUPABASE_ANON_KEY
 * });
 * 
 * // Sign in user
 * const { user, session } = await supabaseClient.signInWithEmail(
 *   'user@example.com',
 *   'password'
 * );
 * 
 * // Query user-specific data with automatic RLS
 * const userSessions = await supabaseClient
 *   .from('sessions')
 *   .select('*')
 *   .eq('uid', user.id);
 * ```
 */

/**
 * @namespace ErrorHandling
 * @memberof DatabaseModule
 * @description Comprehensive error classification and recovery strategies
 * 
 * The error handling system provides detailed error classification, user-friendly
 * messages, and automatic recovery suggestions. All database errors extend the
 * base DatabaseError class with specific error types for different scenarios.
 * 
 * ## Error Hierarchy
 * 
 * - `DatabaseError` - Base error class with common properties
 * - `SQLiteError` - SQLite-specific errors with recovery actions
 * - `SupabaseError` - Supabase/PostgreSQL errors with context
 * - `MigrationError` - Schema and data migration errors
 * - `ValidationError` - Data validation and constraint errors
 * 
 * @example
 * ```typescript
 * import { DatabaseErrorHandler, SQLiteConstraintError } from './databaseErrors';
 * 
 * try {
 *   await sqliteClient.insert('users', userData);
 * } catch (error) {
 *   const dbError = DatabaseErrorHandler.handle(error, 'user_creation');
 *   
 *   if (dbError instanceof SQLiteConstraintError) {
 *     console.log('User message:', dbError.getUserMessage());
 *     console.log('Recovery actions:', dbError.getRecoveryActions());
 *   }
 *   
 *   // Retry if recoverable
 *   if (DatabaseErrorHandler.shouldRetry(dbError)) {
 *     // Implement retry logic
 *   }
 * }
 * ```
 */

/**
 * @namespace QueryBuilding
 * @memberof DatabaseModule
 * @description Type-safe query construction and execution
 * 
 * The query building system provides fluent, type-safe interfaces for constructing
 * database queries. It supports both SQLite (via Kysely) and Supabase with
 * automatic query optimization, caching, and performance monitoring.
 * 
 * ## Query Optimization
 * 
 * - **Automatic Indexing**: Suggests optimal indexes for query patterns
 * - **Query Caching**: Intelligent caching with TTL and invalidation
 * - **Batch Operations**: Efficient bulk operations with progress tracking
 * - **Performance Metrics**: Detailed timing and resource usage tracking
 * 
 * @example
 * ```typescript
 * import { QueryBuilderFactory, QueryOptions } from './queryBuilder';
 * 
 * const options: QueryOptions = {
 *   timeout: 5000,
 *   retryCount: 3,
 *   skipCache: false
 * };
 * 
 * const builder = QueryBuilderFactory.createSQLiteBuilder(
 *   kysely, 
 *   'sessions',
 *   options
 * );
 * 
 * // Complex query with joins and filtering
 * const { data, metrics } = await builder
 *   .select(['id', 'title', 'created_at'])
 *   .where('uid', '=', userId)
 *   .where('created_at', '>', startDate)
 *   .orderBy('created_at', 'desc')
 *   .limit(50);
 * 
 * console.log(`Query took ${metrics.queryTime}ms`);
 * ```
 */

/**
 * @namespace TransactionManagement
 * @memberof DatabaseModule
 * @description ACID-compliant transaction handling and batch operations
 * 
 * The transaction management system provides sophisticated transaction handling
 * with automatic rollback, deadlock detection, and performance optimization.
 * It supports both SQLite and Supabase transaction patterns.
 * 
 * ## Transaction Types
 * 
 * - **Immediate**: For write operations requiring immediate locking
 * - **Deferred**: For read-heavy operations with lazy locking
 * - **Exclusive**: For operations requiring full database access
 * - **Read-Only**: For read-only operations with optimizations
 * 
 * @example
 * ```typescript
 * import { transactionManager, TransactionOptions } from './queryBuilder';
 * 
 * const options: TransactionOptions = {
 *   isolationLevel: 'serializable',
 *   timeout: 10000,
 *   retryOnConflict: true,
 *   maxRetries: 3
 * };
 * 
 * const result = await transactionManager.executeSQLiteTransaction(
 *   database,
 *   async (tx) => {
 *     // Create user
 *     const user = await tx.insertInto('users')
 *       .values(userData)
 *       .returning('uid')
 *       .executeTakeFirstOrThrow();
 * 
 *     // Create default session
 *     await tx.insertInto('sessions')
 *       .values({
 *         uid: user.uid,
 *         title: 'Welcome Session',
 *         created_at: Date.now()
 *       })
 *       .execute();
 * 
 *     return user;
 *   },
 *   options
 * );
 * 
 * if (result.success) {
 *   console.log('Transaction completed:', result.result);
 * } else {
 *   console.error('Transaction failed:', result.error);
 * }
 * ```
 */

/**
 * @namespace MigrationSystem
 * @memberof DatabaseModule
 * @description Schema evolution and data migration management
 * 
 * The migration system handles database schema evolution, data migrations,
 * and integrity validation. It supports both forward migrations and rollback
 * capabilities with comprehensive error handling and recovery.
 * 
 * ## Migration Features
 * 
 * - **Schema Migrations**: DDL changes with automatic rollback
 * - **Data Migrations**: Complex data transformations and transfers
 * - **Integrity Validation**: Comprehensive database health checks
 * - **Backup Integration**: Automatic backups before major changes
 * - **Progress Tracking**: Detailed migration progress and metrics
 * 
 * @example
 * ```typescript
 * import { 
 *   migrationService, 
 *   MigrationOptions,
 *   ValidationResult 
 * } from './migrationService';
 * 
 * const options: MigrationOptions = {
 *   dryRun: false,
 *   skipValidation: false,
 *   backupBeforeMigration: true,
 *   timeout: 300000 // 5 minutes
 * };
 * 
 * // Run schema migrations
 * const migrationResult = await migrationService.runSchemaMigrations(
 *   database,
 *   options
 * );
 * 
 * if (migrationResult.success) {
 *   console.log(`Applied ${migrationResult.migrationsApplied} migrations`);
 *   console.log(`Migration took ${migrationResult.duration}ms`);
 * }
 * 
 * // Validate database integrity
 * const validation: ValidationResult = await migrationService
 *   .validateDatabaseIntegrity(database);
 * 
 * if (!validation.valid) {
 *   console.error('Validation errors:', validation.errors);
 *   console.warn('Validation warnings:', validation.warnings);
 * }
 * ```
 */

/**
 * @namespace RealTimeFeatures
 * @memberof DatabaseModule
 * @description Real-time data synchronization and subscription management
 * 
 * The real-time system provides live data synchronization via Supabase
 * subscriptions, allowing applications to react to data changes in real-time.
 * It includes connection management, subscription lifecycle, and event filtering.
 * 
 * ## Subscription Management
 * 
 * - **Table Subscriptions**: Listen to changes on specific tables
 * - **Row-Level Filters**: Subscribe to specific rows or conditions
 * - **Event Filtering**: Filter by INSERT, UPDATE, DELETE, or all events
 * - **Connection Resilience**: Automatic reconnection and error recovery
 * 
 * @example
 * ```typescript
 * import { supabaseClient, SubscriptionConfig } from './supabaseClient';
 * 
 * // Subscribe to user's session changes
 * const sessionSubscription = supabaseClient.subscribe({
 *   table: 'sessions',
 *   event: 'UPDATE',
 *   filter: { uid: currentUser.uid },
 *   callback: (payload) => {
 *     console.log('Session updated:', payload.new);
 *     // Update UI with new session data
 *     updateSessionUI(payload.new);
 *   }
 * });
 * 
 * // Subscribe to new messages in current session
 * const messageSubscription = supabaseClient.subscribe({
 *   table: 'ai_messages',
 *   event: 'INSERT',
 *   filter: { session_id: currentSessionId },
 *   callback: (payload) => {
 *     // Real-time message display
 *     displayNewMessage(payload.new);
 *   }
 * });
 * 
 * // Cleanup subscriptions
 * sessionSubscription.unsubscribe();
 * messageSubscription.unsubscribe();
 * ```
 */

/**
 * @namespace SecurityFeatures
 * @memberof DatabaseModule
 * @description Data security, encryption, and access control
 * 
 * The security system provides comprehensive data protection including
 * field-level encryption, SQL injection prevention, and Row Level Security (RLS)
 * for Supabase operations. All sensitive data is encrypted before storage.
 * 
 * ## Security Layers
 * 
 * - **Field Encryption**: AES encryption for sensitive fields
 * - **SQL Injection Prevention**: Parameterized queries and validation
 * - **Row Level Security**: PostgreSQL RLS for data isolation
 * - **Authentication Integration**: Seamless auth state management
 * - **Audit Logging**: Comprehensive operation logging for compliance
 * 
 * @example
 * ```typescript
 * import { supabaseClient, EncryptionConverter } from './supabaseClient';
 * 
 * // Create encrypted query builder for sensitive data
 * const encryptedFields = ['api_key', 'personal_notes', 'phone_number'];
 * const userBuilder = supabaseClient.from('users', encryptedFields);
 * 
 * // Data is automatically encrypted before storage
 * await userBuilder.insert({
 *   uid: user.id,
 *   email: user.email,
 *   api_key: 'sensitive-api-key', // Automatically encrypted
 *   personal_notes: 'private notes' // Automatically encrypted
 * });
 * 
 * // Data is automatically decrypted when retrieved
 * const { data } = await userBuilder
 *   .select('*')
 *   .eq('uid', user.id)
 *   .single();
 * 
 * // data.api_key and data.personal_notes are automatically decrypted
 * ```
 */

/**
 * @namespace PerformanceOptimization
 * @memberof DatabaseModule
 * @description Query optimization, caching, and performance monitoring
 * 
 * The performance system includes intelligent query optimization, result caching,
 * connection pooling, and comprehensive performance metrics. It automatically
 * optimizes queries and suggests improvements for better performance.
 * 
 * ## Optimization Features
 * 
 * - **Query Plan Analysis**: Automatic EXPLAIN analysis and optimization
 * - **Intelligent Caching**: TTL-based caching with smart invalidation
 * - **Connection Pooling**: Efficient connection reuse and management
 * - **Index Suggestions**: Automatic index recommendations
 * - **Performance Metrics**: Detailed timing and resource usage tracking
 * 
 * @example
 * ```typescript
 * import { 
 *   QueryBuilderFactory, 
 *   QueryOptions,
 *   QueryMetrics 
 * } from './queryBuilder';
 * 
 * const options: QueryOptions = {
 *   timeout: 5000,
 *   retryCount: 3,
 *   skipCache: false,
 *   priority: 'high'
 * };
 * 
 * const builder = QueryBuilderFactory.createSQLiteBuilder(
 *   kysely,
 *   'sessions',
 *   options
 * );
 * 
 * // Execute query with performance monitoring
 * const { data, metrics }: { data: Session[], metrics: QueryMetrics } = 
 *   await builder.select(['id', 'title', 'created_at']);
 * 
 * // Analyze performance
 * console.log(`Query executed in ${metrics.queryTime}ms`);
 * console.log(`Returned ${metrics.rowsReturned} rows`);
 * console.log(`Cache hit: ${metrics.cacheHit}`);
 * 
 * if (metrics.queryTime > 1000) {
 *   console.warn('Slow query detected - consider optimization');
 * }
 * ```
 */

/**
 * @namespace TypeDefinitions
 * @memberof DatabaseModule
 * @description Comprehensive type definitions for database operations
 * 
 * The type system provides complete TypeScript definitions for all database
 * operations, ensuring compile-time type safety and excellent developer
 * experience with intelligent auto-completion and error detection.
 * 
 * ## Core Types
 * 
 * All database types are derived from the central schema definition, ensuring
 * consistency across the application. The type system includes:
 * 
 * - **Table Types**: Complete table schemas with column definitions
 * - **CRUD Types**: Insertable, Selectable, and Updateable variants
 * - **Query Types**: Type-safe query builders and result types
 * - **Error Types**: Comprehensive error classification and handling
 * - **Configuration Types**: Type-safe configuration options
 * 
 * @example
 * ```typescript
 * import type {
 *   Database,
 *   User,
 *   NewUser,
 *   UserUpdate,
 *   Session,
 *   NewSession,
 *   SessionUpdate
 * } from './schema';
 * 
 * // Type-safe user operations
 * const createUser = async (userData: NewUser): Promise<User> => {
 *   const result = await sqliteClient.query<User>(
 *     'INSERT INTO users (uid, email, display_name) VALUES (?, ?, ?) RETURNING *',
 *     [userData.uid, userData.email, userData.display_name]
 *   );
 *   return result[0];
 * };
 * 
 * // Type-safe updates with partial data
 * const updateUser = async (
 *   uid: string, 
 *   updates: UserUpdate
 * ): Promise<User> => {
 *   // TypeScript ensures only valid User fields can be updated
 *   const builder = QueryBuilderFactory.createSQLiteBuilder(kysely, 'users');
 *   const { data } = await builder.update(updates, { uid });
 *   return data[0];
 * };
 * ```
 */

/**
 * @namespace BestPractices
 * @memberof DatabaseModule
 * @description Development best practices and common patterns
 * 
 * This section outlines recommended patterns, common pitfalls to avoid,
 * and best practices for working with the MindStream Glass database layer.
 * 
 * ## Connection Management
 * 
 * Always properly manage database connections and clean up resources:
 * 
 * ```typescript
 * // ✅ Good: Proper connection management
 * try {
 *   sqliteClient.connect(dbPath);
 *   await performDatabaseOperations();
 * } finally {
 *   sqliteClient.close(); // Always cleanup
 * }
 * 
 * // ❌ Bad: No cleanup
 * sqliteClient.connect(dbPath);
 * await performDatabaseOperations();
 * // Connection left open!
 * ```
 * 
 * ## Error Handling
 * 
 * Use specific error types for targeted error handling:
 * 
 * ```typescript
 * // ✅ Good: Specific error handling
 * try {
 *   await databaseOperation();
 * } catch (error) {
 *   if (error instanceof SQLiteConstraintError) {
 *     // Handle constraint violations
 *   } else if (error instanceof SupabaseConnectionError) {
 *     // Handle connection issues
 *   } else {
 *     // Handle unknown errors
 *   }
 * }
 * 
 * // ❌ Bad: Generic error handling
 * try {
 *   await databaseOperation();
 * } catch (error) {
 *   console.error('Something went wrong:', error);
 * }
 * ```
 * 
 * ## Transaction Usage
 * 
 * Use transactions for multi-step operations:
 * 
 * ```typescript
 * // ✅ Good: Atomic operations
 * const result = await transactionManager.executeSQLiteTransaction(
 *   db,
 *   async (tx) => {
 *     const user = await createUser(userData, tx);
 *     await createDefaultSession(user.uid, tx);
 *     await logUserCreation(user.uid, tx);
 *     return user;
 *   }
 * );
 * 
 * // ❌ Bad: Non-atomic operations
 * const user = await createUser(userData);
 * await createDefaultSession(user.uid); // Could fail leaving partial state
 * await logUserCreation(user.uid);
 * ```
 * 
 * ## Query Optimization
 * 
 * Use appropriate indexes and query patterns:
 * 
 * ```typescript
 * // ✅ Good: Indexed queries
 * const sessions = await builder
 *   .select(['id', 'title']) // Only select needed columns
 *   .where('uid', '=', userId) // Use indexed column
 *   .where('created_at', '>', startDate) // Range on indexed column
 *   .limit(50); // Limit results
 * 
 * // ❌ Bad: Unoptimized queries
 * const sessions = await builder
 *   .select('*') // Selects all columns
 *   .where('title', 'LIKE', '%' + searchTerm + '%') // No leading wildcard index
 *   .orderBy('random()'); // No limit, random order
 * ```
 * 
 * ## Type Safety
 * 
 * Leverage TypeScript for compile-time safety:
 * 
 * ```typescript
 * // ✅ Good: Full type safety
 * interface CreateSessionParams {
 *   uid: string;
 *   title: string;
 *   sessionType: SessionType;
 * }
 * 
 * const createSession = async (params: CreateSessionParams): Promise<Session> => {
 *   const sessionData: NewSession = {
 *     id: generateId(),
 *     uid: params.uid,
 *     title: params.title,
 *     session_type: params.sessionType,
 *     started_at: Date.now()
 *   };
 *   
 *   return await insertSession(sessionData);
 * };
 * 
 * // ❌ Bad: No type safety
 * const createSession = async (uid, title, type) => {
 *   return await insertSession({
 *     uid, title, session_type: type, started_at: Date.now()
 *   });
 * };
 * ```
 */

export {};

/**
 * @example Complete Database Integration Example
 * 
 * This example demonstrates a complete integration of all database features
 * for a typical MindStream Glass operation:
 * 
 * ```typescript
 * import {
 *   sqliteClient,
 *   supabaseClient,
 *   QueryBuilderFactory,
 *   transactionManager,
 *   DatabaseErrorHandler
 * } from './services';
 * 
 * class SessionManager {
 *   private sqliteBuilder = QueryBuilderFactory.createSQLiteBuilder(
 *     sqliteClient.getKysely(),
 *     'sessions'
 *   );
 *   
 *   private supabaseBuilder = QueryBuilderFactory.createSupabaseBuilder(
 *     supabaseClient.getClient(),
 *     'sessions'
 *   );
 * 
 *   async createSessionWithTranscript(
 *     userId: string,
 *     sessionData: Omit<NewSession, 'id' | 'uid'>,
 *     transcriptData: Omit<NewTranscript, 'id' | 'session_id'>
 *   ): Promise<{ session: Session; transcript: Transcript }> {
 *     try {
 *       // Use transaction for atomic operation
 *       const result = await transactionManager.executeSQLiteTransaction(
 *         sqliteClient.getDb(),
 *         async (tx) => {
 *           // Create session
 *           const session = await tx
 *             .insertInto('sessions')
 *             .values({
 *               id: generateId(),
 *               uid: userId,
 *               ...sessionData
 *             })
 *             .returning('*')
 *             .executeTakeFirstOrThrow();
 * 
 *           // Create transcript
 *           const transcript = await tx
 *             .insertInto('transcripts')
 *             .values({
 *               id: generateId(),
 *               session_id: session.id,
 *               ...transcriptData
 *             })
 *             .returning('*')
 *             .executeTakeFirstOrThrow();
 * 
 *           return { session, transcript };
 *         },
 *         {
 *           isolationLevel: 'serializable',
 *           timeout: 10000
 *         }
 *       );
 * 
 *       if (!result.success) {
 *         throw result.error;
 *       }
 * 
 *       // Sync to Supabase if available
 *       if (supabaseClient.isAvailable()) {
 *         try {
 *           await this.syncToSupabase(result.result);
 *         } catch (syncError) {
 *           console.warn('Supabase sync failed:', syncError);
 *           // Continue with local data
 *         }
 *       }
 * 
 *       return result.result;
 * 
 *     } catch (error) {
 *       // Comprehensive error handling
 *       const dbError = DatabaseErrorHandler.handle(
 *         error, 
 *         'create_session_with_transcript',
 *         { userId, sessionData, transcriptData }
 *       );
 * 
 *       // Log for debugging
 *       console.error('Session creation failed:', dbError.toJSON());
 * 
 *       // Provide user-friendly error
 *       throw new Error(dbError.getUserMessage());
 *     }
 *   }
 * 
 *   private async syncToSupabase(data: { session: Session; transcript: Transcript }) {
 *     // Encrypt sensitive fields
 *     const encryptedBuilder = supabaseClient.from('sessions', ['notes']);
 *     
 *     await encryptedBuilder.insert(data.session);
 *     await supabaseClient.from('transcripts').insert(data.transcript);
 *   }
 * 
 *   async subscribeToSessionUpdates(
 *     sessionId: string,
 *     callback: (session: Session) => void
 *   ): Promise<() => void> {
 *     if (!supabaseClient.isAvailable()) {
 *       return () => {}; // No-op for offline mode
 *     }
 * 
 *     const subscription = supabaseClient.subscribe({
 *       table: 'sessions',
 *       event: 'UPDATE',
 *       filter: { id: sessionId },
 *       callback: (payload) => {
 *         callback(payload.new as Session);
 *       }
 *     });
 * 
 *     return subscription.unsubscribe;
 *   }
 * }
 * 
 * // Usage
 * const sessionManager = new SessionManager();
 * 
 * const { session, transcript } = await sessionManager.createSessionWithTranscript(
 *   'user123',
 *   {
 *     title: 'Important Meeting',
 *     session_type: 'ask',
 *     started_at: Date.now()
 *   },
 *   {
 *     text: 'Meeting transcript content...',
 *     speaker: 'John Doe',
 *     start_at: Date.now()
 *   }
 * );
 * 
 * // Subscribe to real-time updates
 * const unsubscribe = await sessionManager.subscribeToSessionUpdates(
 *   session.id,
 *   (updatedSession) => {
 *     console.log('Session updated:', updatedSession);
 *   }
 * );
 * 
 * // Cleanup when done
 * unsubscribe();
 * ```
 */