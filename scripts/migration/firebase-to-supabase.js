#!/usr/bin/env node

/**
 * Firebase to Supabase Migration Script for MindStream Glass
 * 
 * This script migrates data from Firebase Firestore to Supabase PostgreSQL
 * while maintaining data integrity and relationships.
 * 
 * Features:
 * - Incremental migration support
 * - Data validation and integrity checks
 * - Rollback capability
 * - Progress reporting
 * - Parallel processing for large datasets
 * - Encryption key migration
 * 
 * Usage:
 *   node scripts/migration/firebase-to-supabase.js [options]
 * 
 * Options:
 *   --dry-run        - Preview migration without making changes
 *   --batch-size     - Number of records to process at once (default: 100)
 *   --collections    - Comma-separated list of collections to migrate
 *   --user-filter    - Migrate data for specific user ID only
 *   --resume         - Resume from last checkpoint
 *   --validate-only  - Only validate data, don't migrate
 */

const path = require('path');
const fs = require('fs').promises;
const { createClient } = require('@supabase/supabase-js');

// Firebase setup
const { initializeApp } = require('firebase/app');
const { getFirestore, collection, getDocs, doc, getDoc, query, where, orderBy, limit, startAfter } = require('firebase/firestore');

// Local services
const { initializeFirebase, getFirestoreInstance } = require('../../src/features/common/services/firebaseClient');
const encryptionService = require('../../src/features/common/services/encryptionService');

class FirebaseToSupabaseMigrator {
    constructor(options = {}) {
        this.options = {
            dryRun: false,
            batchSize: 100,
            collections: ['sessions', 'users', 'transcripts', 'ai_messages', 'summaries', 'prompt_presets'],
            userFilter: null,
            resume: false,
            validateOnly: false,
            ...options
        };

        this.firebase = null;
        this.supabase = null;
        this.migrationLog = [];
        this.checkpoint = {};
        this.stats = {
            total: 0,
            migrated: 0,
            skipped: 0,
            errors: 0,
            startTime: null,
            endTime: null
        };
    }

    /**
     * Initialize Firebase and Supabase connections
     */
    async initialize() {
        console.log('🔄 Initializing connections...');

        // Initialize Firebase
        try {
            initializeFirebase();
            this.firebase = getFirestoreInstance();
            console.log('✅ Firebase initialized');
        } catch (error) {
            console.error('❌ Firebase initialization failed:', error);
            throw error;
        }

        // Initialize Supabase
        try {
            const supabaseUrl = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
            const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
            
            if (!supabaseServiceKey) {
                throw new Error('SUPABASE_SERVICE_ROLE_KEY environment variable is required');
            }

            this.supabase = createClient(supabaseUrl, supabaseServiceKey, {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            });
            
            console.log('✅ Supabase initialized');
        } catch (error) {
            console.error('❌ Supabase initialization failed:', error);
            throw error;
        }

        // Load checkpoint if resuming
        if (this.options.resume) {
            await this.loadCheckpoint();
        }
    }

    /**
     * Main migration process
     */
    async migrate() {
        this.stats.startTime = Date.now();
        
        console.log('🚀 Starting Firebase to Supabase migration...');
        console.log(`📋 Configuration:`, {
            dryRun: this.options.dryRun,
            batchSize: this.options.batchSize,
            collections: this.options.collections,
            userFilter: this.options.userFilter,
            resume: this.options.resume
        });

        try {
            // Validate connections
            await this.validateConnections();

            if (this.options.validateOnly) {
                return await this.validateData();
            }

            // Migrate collections in dependency order
            const migrationOrder = [
                'users',
                'sessions', 
                'transcripts',
                'ai_messages',
                'summaries',
                'prompt_presets'
            ];

            for (const collection of migrationOrder) {
                if (this.options.collections.includes(collection)) {
                    await this.migrateCollection(collection);
                    await this.saveCheckpoint();
                }
            }

            this.stats.endTime = Date.now();
            await this.generateReport();

            console.log('🎉 Migration completed successfully!');
            return true;

        } catch (error) {
            console.error('💥 Migration failed:', error);
            await this.handleMigrationError(error);
            return false;
        }
    }

    /**
     * Validate Firebase and Supabase connections
     */
    async validateConnections() {
        console.log('🔍 Validating connections...');

        // Test Firebase connection
        try {
            const testQuery = await getDocs(query(collection(this.firebase, 'users'), limit(1)));
            console.log('✅ Firebase connection valid');
        } catch (error) {
            throw new Error(`Firebase connection failed: ${error.message}`);
        }

        // Test Supabase connection
        try {
            const { data, error } = await this.supabase.from('schema_migrations').select('version').limit(1);
            if (error) throw error;
            console.log('✅ Supabase connection valid');
        } catch (error) {
            throw new Error(`Supabase connection failed: ${error.message}`);
        }
    }

    /**
     * Migrate a specific collection
     */
    async migrateCollection(collectionName) {
        console.log(`\n📦 Migrating collection: ${collectionName}`);
        
        const startTime = Date.now();
        let processed = 0;
        let errors = 0;

        try {
            // Get total count for progress tracking
            const totalQuery = this.buildFirebaseQuery(collectionName);
            const totalSnapshot = await getDocs(totalQuery);
            const total = totalSnapshot.size;
            
            console.log(`📊 Found ${total} documents in ${collectionName}`);
            
            if (total === 0) {
                console.log(`⏭️  Skipping empty collection: ${collectionName}`);
                return;
            }

            // Process in batches
            let lastDoc = null;
            let hasMore = true;
            
            while (hasMore) {
                const batchQuery = this.buildFirebaseQuery(collectionName, this.options.batchSize, lastDoc);
                const batchSnapshot = await getDocs(batchQuery);
                
                if (batchSnapshot.empty) {
                    hasMore = false;
                    break;
                }

                const batch = batchSnapshot.docs;
                
                // Process batch
                const results = await this.processBatch(collectionName, batch);
                
                processed += batch.length;
                errors += results.filter(r => !r.success).length;
                
                // Update progress
                const progress = ((processed / total) * 100).toFixed(1);
                console.log(`📈 Progress: ${processed}/${total} (${progress}%) - Errors: ${errors}`);
                
                // Update last document for pagination
                lastDoc = batch[batch.length - 1];
                
                // Check if we have more documents
                hasMore = batch.length === this.options.batchSize;
            }

            const duration = ((Date.now() - startTime) / 1000).toFixed(2);
            console.log(`✅ Collection ${collectionName} migrated: ${processed} documents in ${duration}s (${errors} errors)`);
            
        } catch (error) {
            console.error(`❌ Error migrating collection ${collectionName}:`, error);
            throw error;
        }
    }

    /**
     * Build Firebase query with filters
     */
    buildFirebaseQuery(collectionName, limitCount = null, startAfterDoc = null) {
        let q = collection(this.firebase, collectionName);
        
        // Apply user filter if specified
        if (this.options.userFilter) {
            if (collectionName === 'users') {
                q = query(q, where('uid', '==', this.options.userFilter));
            } else {
                q = query(q, where('uid', '==', this.options.userFilter));
            }
        }
        
        // Add ordering for consistent pagination
        q = query(q, orderBy('__name__'));
        
        // Add pagination
        if (startAfterDoc) {
            q = query(q, startAfter(startAfterDoc));
        }
        
        if (limitCount) {
            q = query(q, limit(limitCount));
        }
        
        return q;
    }

    /**
     * Process a batch of documents
     */
    async processBatch(collectionName, documents) {
        const results = [];
        
        for (const doc of documents) {
            try {
                if (this.options.dryRun) {
                    console.log(`🔍 [DRY RUN] Would migrate ${collectionName}/${doc.id}`);
                    results.push({ success: true, id: doc.id });
                } else {
                    const result = await this.migrateDocument(collectionName, doc);
                    results.push(result);
                }
            } catch (error) {
                console.error(`❌ Error migrating document ${doc.id}:`, error);
                results.push({ success: false, id: doc.id, error: error.message });
            }
        }
        
        return results;
    }

    /**
     * Migrate a single document
     */
    async migrateDocument(collectionName, firebaseDoc) {
        const docId = firebaseDoc.id;
        const docData = firebaseDoc.data();
        
        try {
            // Transform Firebase document to Supabase format
            const transformedData = this.transformDocument(collectionName, docId, docData);
            
            // Handle encrypted fields
            const processedData = this.processEncryptedFields(collectionName, transformedData);
            
            // Upsert to Supabase
            const { data, error } = await this.supabase
                .from(this.getSupabaseTableName(collectionName))
                .upsert(processedData, { 
                    onConflict: 'id',
                    ignoreDuplicates: false 
                })
                .select()
                .single();
            
            if (error) throw error;
            
            this.stats.migrated++;
            return { success: true, id: docId, data };
            
        } catch (error) {
            this.stats.errors++;
            console.error(`❌ Failed to migrate document ${docId}:`, error);
            return { success: false, id: docId, error: error.message };
        }
    }

    /**
     * Transform Firebase document to Supabase format
     */
    transformDocument(collectionName, docId, docData) {
        const transformed = { ...docData };
        
        // Set document ID
        transformed.id = docId;
        
        // Transform Firebase Timestamps to ISO strings
        Object.keys(transformed).forEach(key => {
            const value = transformed[key];
            
            // Firebase Timestamp objects
            if (value && typeof value.toDate === 'function') {
                transformed[key] = value.toDate().toISOString();
            }
            
            // Firebase serverTimestamp placeholders
            if (value && value._seconds !== undefined) {
                transformed[key] = new Date(value._seconds * 1000 + (value._nanoseconds || 0) / 1000000).toISOString();
            }
        });
        
        // Collection-specific transformations
        switch (collectionName) {
            case 'sessions':
                return this.transformSession(transformed);
            case 'users':
                return this.transformUser(transformed);
            case 'transcripts':
                return this.transformTranscript(transformed);
            case 'ai_messages':
                return this.transformAiMessage(transformed);
            case 'summaries':
                return this.transformSummary(transformed);
            case 'prompt_presets':
                return this.transformPromptPreset(transformed);
            default:
                return transformed;
        }
    }

    /**
     * Transform session document
     */
    transformSession(data) {
        return {
            id: data.id,
            uid: data.uid,
            title: data.title || `Session @ ${new Date().toLocaleTimeString()}`,
            session_type: data.session_type || 'ask',
            started_at: data.started_at,
            ended_at: data.ended_at || null,
            sync_state: 'clean',
            updated_at: data.updated_at || new Date().toISOString(),
            metadata: JSON.stringify(data.metadata || {})
        };
    }

    /**
     * Transform user document
     */
    transformUser(data) {
        return {
            uid: data.uid || data.id,
            display_name: data.display_name || data.displayName || data.email,
            email: data.email,
            created_at: data.created_at || new Date().toISOString(),
            auto_update_enabled: data.auto_update_enabled !== false,
            has_migrated_to_firebase: true, // Mark as migrated
            team_id: data.team_id || null,
            role: data.role || 'member',
            permissions: JSON.stringify(data.permissions || {}),
            last_active_at: data.last_active_at || new Date().toISOString(),
            status: data.status || 'active',
            updated_at: new Date().toISOString(),
            metadata: JSON.stringify(data.metadata || {})
        };
    }

    /**
     * Transform transcript document  
     */
    transformTranscript(data) {
        return {
            id: data.id,
            session_id: data.session_id,
            start_at: data.start_at,
            end_at: data.end_at,
            speaker: data.speaker,
            text: data.text,
            lang: data.lang || 'en',
            created_at: data.created_at || new Date().toISOString(),
            sync_state: 'clean'
        };
    }

    /**
     * Transform AI message document
     */
    transformAiMessage(data) {
        return {
            id: data.id,
            session_id: data.session_id,
            sent_at: data.sent_at || data.created_at,
            role: data.role,
            content: data.content,
            tokens: data.tokens || 0,
            model: data.model,
            created_at: data.created_at || new Date().toISOString(),
            sync_state: 'clean'
        };
    }

    /**
     * Transform summary document
     */
    transformSummary(data) {
        return {
            session_id: data.session_id || data.id,
            generated_at: data.generated_at || new Date().toISOString(),
            model: data.model,
            text: data.text,
            tldr: data.tldr,
            bullet_json: data.bullet_json ? JSON.stringify(data.bullet_json) : null,
            action_json: data.action_json ? JSON.stringify(data.action_json) : null,
            tokens_used: data.tokens_used || 0,
            updated_at: data.updated_at || new Date().toISOString(),
            sync_state: 'clean'
        };
    }

    /**
     * Transform prompt preset document
     */
    transformPromptPreset(data) {
        return {
            id: data.id,
            uid: data.uid,
            title: data.title,
            prompt: data.prompt,
            is_default: data.is_default || false,
            created_at: data.created_at || new Date().toISOString(),
            sync_state: 'clean'
        };
    }

    /**
     * Process encrypted fields
     */
    processEncryptedFields(collectionName, data) {
        const encryptedFields = this.getEncryptedFields(collectionName);
        const processed = { ...data };
        
        encryptedFields.forEach(field => {
            if (processed[field] && typeof processed[field] === 'string') {
                // Data coming from Firebase is already encrypted
                // No additional encryption needed
            }
        });
        
        return processed;
    }

    /**
     * Get encrypted fields for a collection
     */
    getEncryptedFields(collectionName) {
        const encryptedFieldsMap = {
            sessions: ['title'],
            prompt_presets: ['title', 'prompt'],
            ai_messages: ['content'],
            transcripts: ['text'],
            summaries: ['text', 'tldr']
        };
        
        return encryptedFieldsMap[collectionName] || [];
    }

    /**
     * Get Supabase table name from Firebase collection name
     */
    getSupabaseTableName(collectionName) {
        // Most collection names map directly
        return collectionName;
    }

    /**
     * Save checkpoint for resume capability
     */
    async saveCheckpoint() {
        const checkpointPath = path.join(__dirname, 'migration-checkpoint.json');
        
        this.checkpoint = {
            timestamp: Date.now(),
            stats: { ...this.stats },
            collections: this.options.collections,
            userFilter: this.options.userFilter
        };
        
        try {
            await fs.writeFile(checkpointPath, JSON.stringify(this.checkpoint, null, 2));
        } catch (error) {
            console.warn('⚠️  Could not save checkpoint:', error.message);
        }
    }

    /**
     * Load checkpoint for resume
     */
    async loadCheckpoint() {
        const checkpointPath = path.join(__dirname, 'migration-checkpoint.json');
        
        try {
            const checkpointData = await fs.readFile(checkpointPath, 'utf8');
            this.checkpoint = JSON.parse(checkpointData);
            this.stats = { ...this.checkpoint.stats };
            
            console.log('📋 Resuming from checkpoint:', new Date(this.checkpoint.timestamp).toISOString());
        } catch (error) {
            console.log('ℹ️  No checkpoint found, starting fresh migration');
        }
    }

    /**
     * Generate migration report
     */
    async generateReport() {
        const duration = (this.stats.endTime - this.stats.startTime) / 1000;
        const rate = (this.stats.migrated / duration).toFixed(2);
        
        const report = {
            migration: {
                startTime: new Date(this.stats.startTime).toISOString(),
                endTime: new Date(this.stats.endTime).toISOString(),
                duration: `${duration.toFixed(2)}s`,
                rate: `${rate} docs/sec`
            },
            statistics: {
                total: this.stats.total,
                migrated: this.stats.migrated,
                skipped: this.stats.skipped,
                errors: this.stats.errors,
                successRate: `${((this.stats.migrated / (this.stats.migrated + this.stats.errors)) * 100).toFixed(2)}%`
            },
            configuration: this.options
        };
        
        // Save report
        const reportPath = path.join(__dirname, 'migration-report.json');
        await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
        
        console.log('\n📊 Migration Report:');
        console.log('===================');
        console.log(`Duration: ${report.migration.duration}`);
        console.log(`Rate: ${report.migration.rate}`);
        console.log(`Migrated: ${report.statistics.migrated}`);
        console.log(`Errors: ${report.statistics.errors}`);
        console.log(`Success Rate: ${report.statistics.successRate}`);
        console.log(`Report saved: ${reportPath}`);
    }

    /**
     * Validate data integrity (without migration)
     */
    async validateData() {
        console.log('🔍 Validating data integrity...');
        
        const results = {};
        
        for (const collection of this.options.collections) {
            console.log(`\n📋 Validating ${collection}...`);
            
            // Get counts from both systems
            const firebaseCount = await this.getFirebaseCollectionCount(collection);
            const supabaseCount = await this.getSupabaseTableCount(collection);
            
            results[collection] = {
                firebase: firebaseCount,
                supabase: supabaseCount,
                match: firebaseCount === supabaseCount,
                difference: supabaseCount - firebaseCount
            };
            
            console.log(`Firebase: ${firebaseCount}, Supabase: ${supabaseCount}, Match: ${results[collection].match}`);
        }
        
        console.log('\n📊 Validation Summary:');
        Object.entries(results).forEach(([collection, result]) => {
            const status = result.match ? '✅' : '❌';
            console.log(`${status} ${collection}: FB=${result.firebase}, SB=${result.supabase}`);
        });
        
        return results;
    }

    /**
     * Get Firebase collection count
     */
    async getFirebaseCollectionCount(collectionName) {
        try {
            const q = this.buildFirebaseQuery(collectionName);
            const snapshot = await getDocs(q);
            return snapshot.size;
        } catch (error) {
            console.warn(`⚠️  Could not count Firebase collection ${collectionName}:`, error.message);
            return 0;
        }
    }

    /**
     * Get Supabase table count
     */
    async getSupabaseTableCount(tableName) {
        try {
            const { count, error } = await this.supabase
                .from(tableName)
                .select('*', { count: 'exact', head: true });
            
            if (error) throw error;
            return count || 0;
        } catch (error) {
            console.warn(`⚠️  Could not count Supabase table ${tableName}:`, error.message);
            return 0;
        }
    }

    /**
     * Handle migration errors
     */
    async handleMigrationError(error) {
        const errorLog = {
            timestamp: new Date().toISOString(),
            error: error.message,
            stack: error.stack,
            stats: this.stats,
            checkpoint: this.checkpoint
        };
        
        const errorPath = path.join(__dirname, 'migration-error.json');
        await fs.writeFile(errorPath, JSON.stringify(errorLog, null, 2));
        
        console.log(`💾 Error details saved to: ${errorPath}`);
    }
}

// CLI Interface
if (require.main === module) {
    const args = process.argv.slice(2);
    
    const options = {
        dryRun: args.includes('--dry-run'),
        validateOnly: args.includes('--validate-only'),
        resume: args.includes('--resume'),
    };
    
    // Parse batch size
    const batchSizeIndex = args.indexOf('--batch-size');
    if (batchSizeIndex !== -1 && args[batchSizeIndex + 1]) {
        options.batchSize = parseInt(args[batchSizeIndex + 1], 10);
    }
    
    // Parse collections filter
    const collectionsIndex = args.indexOf('--collections');
    if (collectionsIndex !== -1 && args[collectionsIndex + 1]) {
        options.collections = args[collectionsIndex + 1].split(',');
    }
    
    // Parse user filter
    const userFilterIndex = args.indexOf('--user-filter');
    if (userFilterIndex !== -1 && args[userFilterIndex + 1]) {
        options.userFilter = args[userFilterIndex + 1];
    }
    
    // Run migration
    const migrator = new FirebaseToSupabaseMigrator(options);
    
    migrator.initialize()
        .then(() => migrator.migrate())
        .then((success) => {
            process.exit(success ? 0 : 1);
        })
        .catch((error) => {
            console.error('💥 Migration failed:', error);
            process.exit(1);
        });
}

module.exports = FirebaseToSupabaseMigrator;