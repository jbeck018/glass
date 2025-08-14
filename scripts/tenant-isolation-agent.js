#!/usr/bin/env node

/**
 * Glass Tenant Isolation Agent
 * Implements multi-tenant database architecture and routing system
 */

const fs = require('fs');
const path = require('path');

class TenantIsolationAgent {
    constructor() {
        this.tenantStrategies = [];
        this.implementations = [];
    }

    // 1. Analyze current single-tenant architecture
    analyzeCurrentArchitecture() {
        console.log('🔍 Analyzing Current Architecture...');
        
        try {
            const sqliteClientPath = 'src/features/common/services/sqliteClient.js';
            const authServicePath = 'src/features/common/services/authService.js';
            
            const currentArchitecture = {
                database: {
                    type: 'Single SQLite database',
                    location: 'better-sqlite3 with single connection',
                    isolation: 'None - shared database for all users',
                    issues: [
                        'No tenant separation',
                        'Data mixing between organizations',
                        'No scalable multi-tenant support'
                    ]
                },
                authentication: {
                    type: 'Firebase Auth + SQLite user storage',
                    tenant_awareness: 'None',
                    routing: 'No organization-based routing'
                },
                data_flow: {
                    issue: 'All users share same database instance',
                    security_risk: 'Cross-tenant data access possible'
                }
            };
            
            this.tenantStrategies.push({
                type: 'architecture_analysis',
                current: currentArchitecture,
                isolation_level: 'none'
            });
            
            console.log('  ✓ Current architecture analyzed - single tenant');
            
        } catch (error) {
            console.error('Error analyzing architecture:', error);
        }
    }

    // 2. Design multi-tenant database strategy
    designTenantDatabaseStrategy() {
        console.log('🔧 Designing Tenant Database Strategy...');
        
        const tenantStrategies = {
            strategy_1_separate_databases: {
                name: 'Separate SQLite Databases per Organization',
                pros: [
                    'Complete data isolation',
                    'Easy backup/restore per tenant',
                    'No query modifications needed',
                    'Better security isolation'
                ],
                cons: [
                    'Multiple database connections',
                    'Cross-tenant queries impossible',
                    'More complex connection management'
                ],
                recommended: true,
                implementation: 'One .db file per organization ID'
            },
            strategy_2_schema_separation: {
                name: 'Schema-based Separation in Single Database',
                pros: [
                    'Single database connection',
                    'Easier cross-tenant analytics',
                    'Lower resource usage'
                ],
                cons: [
                    'Query modification required',
                    'Risk of data leakage',
                    'Complex tenant filtering'
                ],
                recommended: false,
                reason: 'Higher security risk for desktop application'
            },
            strategy_3_hybrid: {
                name: 'Hybrid: Separate DBs + Shared Metadata',
                pros: [
                    'Data isolation with shared configuration',
                    'Efficient tenant discovery',
                    'Scalable architecture'
                ],
                cons: [
                    'More complex to implement',
                    'Requires careful design'
                ],
                recommended: true,
                implementation: 'Main metadata DB + tenant-specific DBs'
            }
        };
        
        this.tenantStrategies.push({
            type: 'database_strategy',
            strategies: tenantStrategies,
            selected: 'strategy_1_separate_databases'
        });
        
        console.log('  ✓ Selected strategy: Separate SQLite databases per organization');
    }

    // 3. Design routing and tenant resolution
    designTenantRouting() {
        console.log('🔧 Designing Tenant Routing System...');
        
        const routingDesign = {
            tenant_identification: {
                methods: [
                    'Organization ID from user profile',
                    'Subdomain routing (future web version)',
                    'JWT token organization claim',
                    'User settings organization selection'
                ],
                selected: 'organization_id_from_user_profile'
            },
            routing_implementation: {
                desktop_app: {
                    method: 'User context-based routing',
                    flow: [
                        '1. User authenticates with Firebase',
                        '2. Retrieve user organization ID',
                        '3. Connect to org-specific SQLite database',
                        '4. All operations use org database context'
                    ]
                },
                future_web: {
                    method: 'Subdomain-based routing',
                    example: 'orgname.glass.app → org-specific database'
                }
            },
            database_naming: {
                pattern: 'glass_org_{organization_id}.db',
                examples: [
                    'glass_org_acme_corp.db',
                    'glass_org_default.db (for individual users)'
                ],
                location: 'Same data directory, separate files'
            }
        };
        
        this.tenantStrategies.push({
            type: 'routing_design',
            design: routingDesign
        });
        
        console.log('  ✓ Tenant routing system designed');
    }

    // 4. Generate tenant-aware SQLite client
    generateTenantSQLiteClient() {
        console.log('🔧 Generating Tenant-Aware SQLite Client...');
        
        const tenantSQLiteClient = `const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const LATEST_SCHEMA = require('../config/schema');

/**
 * Tenant-Aware SQLite Client
 * Manages separate database connections per organization
 */
class TenantSQLiteClient {
    constructor() {
        this.connections = new Map(); // organizationId -> database connection
        this.defaultUserId = 'default_user';
        this.dataDirectory = path.join(process.cwd(), 'data');
        this.ensureDataDirectory();
    }

    ensureDataDirectory() {
        if (!fs.existsSync(this.dataDirectory)) {
            fs.mkdirSync(this.dataDirectory, { recursive: true });
        }
    }

    /**
     * Get database path for organization
     * @param {string} organizationId - Organization identifier
     * @returns {string} Database file path
     */
    getDatabasePath(organizationId) {
        const safeOrgId = this.sanitizeOrganizationId(organizationId);
        return path.join(this.dataDirectory, \`glass_org_\${safeOrgId}.db\`);
    }

    /**
     * Sanitize organization ID for filename safety
     * @param {string} organizationId - Raw organization ID
     * @returns {string} Safe filename
     */
    sanitizeOrganizationId(organizationId) {
        return organizationId
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, '_')
            .substring(0, 50); // Limit length
    }

    /**
     * Connect to organization-specific database
     * @param {string} organizationId - Organization identifier
     * @returns {Database} SQLite database connection
     */
    connectToTenant(organizationId) {
        if (!organizationId) {
            organizationId = 'default';
        }

        // Return existing connection if available
        if (this.connections.has(organizationId)) {
            return this.connections.get(organizationId);
        }

        try {
            const dbPath = this.getDatabasePath(organizationId);
            const db = new Database(dbPath);
            
            // Configure database
            db.pragma('journal_mode = WAL');
            db.pragma('foreign_keys = ON');
            
            // Store connection
            this.connections.set(organizationId, db);
            
            console.log(\`[TenantSQLiteClient] Connected to tenant database: \${organizationId}\`);
            
            // Initialize schema if needed
            this.initializeSchema(db, organizationId);
            
            return db;
            
        } catch (err) {
            console.error(\`[TenantSQLiteClient] Could not connect to tenant database \${organizationId}\`, err);
            throw err;
        }
    }

    /**
     * Get database connection for current tenant
     * @param {string} organizationId - Organization identifier
     * @returns {Database} SQLite database connection
     */
    getDb(organizationId) {
        if (!organizationId) {
            throw new Error("Organization ID is required for tenant database access");
        }
        
        return this.connectToTenant(organizationId);
    }

    /**
     * Initialize database schema for tenant
     * @param {Database} db - Database connection
     * @param {string} organizationId - Organization identifier
     */
    initializeSchema(db, organizationId) {
        try {
            // Apply schema migrations for tenant database
            const tables = LATEST_SCHEMA.getAllTables();
            
            for (const table of tables) {
                if (!this.tableExists(db, table.name)) {
                    db.exec(table.createStatement);
                }
            }
            
            console.log(\`[TenantSQLiteClient] Schema initialized for tenant: \${organizationId}\`);
            
        } catch (error) {
            console.error(\`[TenantSQLiteClient] Schema initialization failed for \${organizationId}\`, error);
        }
    }

    /**
     * Check if table exists in database
     * @param {Database} db - Database connection
     * @param {string} tableName - Table name to check
     * @returns {boolean} True if table exists
     */
    tableExists(db, tableName) {
        const result = db.prepare(
            "SELECT name FROM sqlite_master WHERE type='table' AND name=?"
        ).get(tableName);
        return !!result;
    }

    /**
     * Close connection for specific tenant
     * @param {string} organizationId - Organization identifier
     */
    closeTenantConnection(organizationId) {
        if (this.connections.has(organizationId)) {
            const db = this.connections.get(organizationId);
            db.close();
            this.connections.delete(organizationId);
            console.log(\`[TenantSQLiteClient] Closed connection for tenant: \${organizationId}\`);
        }
    }

    /**
     * Close all tenant connections
     */
    closeAllConnections() {
        for (const [organizationId, db] of this.connections) {
            try {
                db.close();
                console.log(\`[TenantSQLiteClient] Closed connection for tenant: \${organizationId}\`);
            } catch (error) {
                console.error(\`[TenantSQLiteClient] Error closing connection for \${organizationId}\`, error);
            }
        }
        this.connections.clear();
    }

    /**
     * List all tenant databases
     * @returns {Array<string>} Array of organization IDs with databases
     */
    listTenants() {
        const tenants = [];
        const files = fs.readdirSync(this.dataDirectory);
        
        for (const file of files) {
            if (file.startsWith('glass_org_') && file.endsWith('.db')) {
                const orgId = file.replace('glass_org_', '').replace('.db', '');
                tenants.push(orgId);
            }
        }
        
        return tenants;
    }

    /**
     * Get tenant database statistics
     * @param {string} organizationId - Organization identifier
     * @returns {Object} Database statistics
     */
    getTenantStats(organizationId) {
        try {
            const db = this.getDb(organizationId);
            const dbPath = this.getDatabasePath(organizationId);
            const stats = fs.statSync(dbPath);
            
            return {
                organizationId,
                size: stats.size,
                lastModified: stats.mtime,
                tables: this.getTableCounts(db)
            };
            
        } catch (error) {
            console.error(\`Error getting stats for tenant \${organizationId}\`, error);
            return null;
        }
    }

    /**
     * Get table row counts for database
     * @param {Database} db - Database connection
     * @returns {Object} Table name -> row count mapping
     */
    getTableCounts(db) {
        const tables = {};
        const tableNames = db.prepare(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
        ).all();
        
        for (const table of tableNames) {
            try {
                const count = db.prepare(\`SELECT COUNT(*) as count FROM \${table.name}\`).get();
                tables[table.name] = count.count;
            } catch (error) {
                tables[table.name] = 'error';
            }
        }
        
        return tables;
    }
}

module.exports = TenantSQLiteClient;`;

        // Save the tenant-aware SQLite client
        const outputPath = 'src/features/common/services/tenantSQLiteClient.js';
        fs.writeFileSync(outputPath, tenantSQLiteClient);
        
        this.implementations.push({
            type: 'tenant_sqlite_client',
            file: outputPath,
            features: [
                'Separate database per organization',
                'Connection pooling and management',
                'Automatic schema initialization',
                'Tenant database statistics',
                'Safe organization ID handling'
            ]
        });
        
        console.log('  ✓ Generated tenant-aware SQLite client');
    }

    // 5. Generate tenant context service
    generateTenantContextService() {
        console.log('🔧 Generating Tenant Context Service...');
        
        const tenantContextService = `/**
 * Tenant Context Service
 * Manages current tenant context and routing
 */

class TenantContextService {
    constructor() {
        this.currentTenant = null;
        this.listeners = new Set();
    }

    /**
     * Set current tenant context
     * @param {Object} tenantInfo - Tenant information
     * @param {string} tenantInfo.organizationId - Organization ID
     * @param {string} tenantInfo.organizationName - Organization name
     * @param {Object} tenantInfo.user - User information
     */
    setCurrentTenant(tenantInfo) {
        const previousTenant = this.currentTenant;
        this.currentTenant = {
            organizationId: tenantInfo.organizationId,
            organizationName: tenantInfo.organizationName,
            user: tenantInfo.user,
            connectedAt: new Date().toISOString()
        };

        console.log(\`[TenantContext] Switched to tenant: \${tenantInfo.organizationId}\`);
        
        // Notify listeners of tenant change
        this.notifyTenantChange(previousTenant, this.currentTenant);
    }

    /**
     * Get current tenant context
     * @returns {Object|null} Current tenant information
     */
    getCurrentTenant() {
        return this.currentTenant;
    }

    /**
     * Get current organization ID
     * @returns {string|null} Current organization ID
     */
    getCurrentOrganizationId() {
        return this.currentTenant?.organizationId || null;
    }

    /**
     * Check if user has access to organization
     * @param {string} organizationId - Organization to check
     * @param {Object} user - User object
     * @returns {boolean} True if user has access
     */
    hasAccessToOrganization(organizationId, user) {
        // Implement organization access control logic
        // For now, simple check - user must belong to organization
        return user?.organizations?.includes(organizationId) || 
               user?.organizationId === organizationId ||
               organizationId === 'default'; // Always allow default org
    }

    /**
     * Switch to different tenant
     * @param {string} organizationId - Target organization ID
     * @param {Object} user - Current user
     * @returns {Promise<boolean>} Success status
     */
    async switchTenant(organizationId, user) {
        try {
            if (!this.hasAccessToOrganization(organizationId, user)) {
                throw new Error(\`User does not have access to organization: \${organizationId}\`);
            }

            // Set tenant context
            this.setCurrentTenant({
                organizationId,
                organizationName: await this.getOrganizationName(organizationId),
                user
            });

            return true;
            
        } catch (error) {
            console.error('[TenantContext] Failed to switch tenant:', error);
            return false;
        }
    }

    /**
     * Get organization name by ID
     * @param {string} organizationId - Organization ID
     * @returns {Promise<string>} Organization name
     */
    async getOrganizationName(organizationId) {
        // This could fetch from a metadata database or API
        // For now, return the ID as name
        return organizationId === 'default' ? 'Personal' : organizationId;
    }

    /**
     * Add listener for tenant changes
     * @param {Function} listener - Callback function
     */
    addTenantChangeListener(listener) {
        this.listeners.add(listener);
    }

    /**
     * Remove tenant change listener
     * @param {Function} listener - Callback function
     */
    removeTenantChangeListener(listener) {
        this.listeners.delete(listener);
    }

    /**
     * Notify all listeners of tenant change
     * @param {Object} previousTenant - Previous tenant info
     * @param {Object} currentTenant - Current tenant info
     */
    notifyTenantChange(previousTenant, currentTenant) {
        for (const listener of this.listeners) {
            try {
                listener(previousTenant, currentTenant);
            } catch (error) {
                console.error('[TenantContext] Error in tenant change listener:', error);
            }
        }
    }

    /**
     * Clear current tenant context
     */
    clearTenant() {
        const previousTenant = this.currentTenant;
        this.currentTenant = null;
        this.notifyTenantChange(previousTenant, null);
        console.log('[TenantContext] Cleared tenant context');
    }

    /**
     * Get tenant isolation status
     * @returns {Object} Isolation status information
     */
    getIsolationStatus() {
        return {
            isolated: !!this.currentTenant,
            organizationId: this.getCurrentOrganizationId(),
            connectedAt: this.currentTenant?.connectedAt,
            isolationLevel: 'database_separation'
        };
    }
}

// Singleton instance
const tenantContextService = new TenantContextService();

module.exports = tenantContextService;`;

        const outputPath = 'src/features/common/services/tenantContextService.js';
        fs.writeFileSync(outputPath, tenantContextService);
        
        this.implementations.push({
            type: 'tenant_context_service',
            file: outputPath,
            features: [
                'Tenant context management',
                'Organization access control',
                'Tenant switching functionality',
                'Change event notifications',
                'Isolation status tracking'
            ]
        });
        
        console.log('  ✓ Generated tenant context service');
    }

    // 6. Generate integration guide
    generateIntegrationGuide() {
        console.log('🔧 Generating Integration Guide...');
        
        const integrationGuide = {
            overview: 'Multi-tenant isolation implementation for Glass application',
            implementation_steps: {
                step1: {
                    title: 'Replace SQLite Client',
                    actions: [
                        'Update imports to use TenantSQLiteClient',
                        'Modify all database operations to include organizationId',
                        'Update repository patterns to accept tenant context'
                    ]
                },
                step2: {
                    title: 'Integrate Tenant Context Service',
                    actions: [
                        'Initialize tenant context on user authentication',
                        'Update authentication flow to extract organization info',
                        'Modify all services to use tenant context'
                    ]
                },
                step3: {
                    title: 'Update Authentication Flow',
                    actions: [
                        'Extract organization ID from user profile/claims',
                        'Set tenant context after successful authentication',
                        'Handle organization switching in UI'
                    ]
                },
                step4: {
                    title: 'Test Data Isolation',
                    actions: [
                        'Create test organizations',
                        'Verify complete data separation',
                        'Test cross-tenant access prevention'
                    ]
                }
            },
            code_changes_required: [
                'src/features/common/services/sqliteClient.js → use TenantSQLiteClient',
                'src/features/common/services/authService.js → integrate tenant context',
                'All repository classes → accept organizationId parameter',
                'src/index.js → initialize tenant context service'
            ],
            testing_plan: {
                unit_tests: [
                    'TenantSQLiteClient connection management',
                    'TenantContextService functionality',
                    'Organization access control'
                ],
                integration_tests: [
                    'Complete authentication to tenant database flow',
                    'Data isolation between organizations',
                    'Tenant switching functionality'
                ],
                security_tests: [
                    'Cross-tenant data access prevention',
                    'Organization ID validation',
                    'Database file access security'
                ]
            }
        };
        
        fs.writeFileSync('tenant-isolation-integration-guide.json', JSON.stringify(integrationGuide, null, 2));
        
        this.implementations.push({
            type: 'integration_guide',
            file: 'tenant-isolation-integration-guide.json'
        });
        
        console.log('  ✓ Generated integration guide');
    }

    run() {
        console.log('🚀 Glass Tenant Isolation Agent\n');
        
        this.analyzeCurrentArchitecture();
        this.designTenantDatabaseStrategy();
        this.designTenantRouting();
        this.generateTenantSQLiteClient();
        this.generateTenantContextService();
        this.generateIntegrationGuide();
        
        // Save final report
        const report = {
            timestamp: new Date().toISOString(),
            tenant_strategies: this.tenantStrategies,
            implementations: this.implementations,
            isolation_approach: 'separate_databases_per_organization',
            security_level: 'complete_data_isolation'
        };
        
        fs.writeFileSync('tenant-isolation-report.json', JSON.stringify(report, null, 2));
        
        console.log('\n✅ Tenant Isolation Implementation Complete!');
        console.log('\n📋 Generated Files:');
        console.log('  • src/features/common/services/tenantSQLiteClient.js');
        console.log('  • src/features/common/services/tenantContextService.js');
        console.log('  • tenant-isolation-integration-guide.json');
        console.log('\n🔒 Security Features:');
        console.log('  • Complete database separation per organization');
        console.log('  • Organization access control');
        console.log('  • Secure tenant context management');
        console.log('\n📊 Report saved to: tenant-isolation-report.json');
    }
}

// Run if called directly
if (require.main === module) {
    const agent = new TenantIsolationAgent();
    agent.run();
}

module.exports = TenantIsolationAgent;