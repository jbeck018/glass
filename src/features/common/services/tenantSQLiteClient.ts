/**
 * Tenant-Aware SQLite Client
 * Manages separate database connections per organization
 * Provides isolated database access for multi-tenant applications
 */

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
const LATEST_SCHEMA = require('../config/schema').default;

// =============================================================================
// Interface Definitions
// =============================================================================

interface TableDefinition {
  name: string;
  createStatement: string;
}

interface SchemaProvider {
  getAllTables(): TableDefinition[];
}

interface TableCount {
  name: string;
}

interface CountResult {
  count: number;
}

interface TenantStats {
  organizationId: string;
  size: number;
  lastModified: Date;
  tables: Record<string, number | string>;
}

// =============================================================================
// Service Implementation
// =============================================================================

/**
 * Tenant-Aware SQLite Client
 * Manages separate database connections per organization
 */
export class TenantSQLiteClient {
  private connections: Map<string, Database.Database>;
  private readonly defaultUserId: string;
  private readonly dataDirectory: string;

  constructor() {
    this.connections = new Map(); // organizationId -> database connection
    this.defaultUserId = 'default_user';
    this.dataDirectory = path.join(process.cwd(), 'data');
    this.ensureDataDirectory();
  }

  /**
   * Ensure data directory exists
   */
  private ensureDataDirectory(): void {
    if (!fs.existsSync(this.dataDirectory)) {
      fs.mkdirSync(this.dataDirectory, { recursive: true });
    }
  }

  /**
   * Get database path for organization
   * @param organizationId - Organization identifier
   * @returns Database file path
   */
  public getDatabasePath(organizationId: string): string {
    const safeOrgId = this.sanitizeOrganizationId(organizationId);
    return path.join(this.dataDirectory, `glass_org_${safeOrgId}.db`);
  }

  /**
   * Sanitize organization ID for filename safety
   * @param organizationId - Raw organization ID
   * @returns Safe filename
   */
  private sanitizeOrganizationId(organizationId: string): string {
    return organizationId
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .substring(0, 50); // Limit length
  }

  /**
   * Connect to organization-specific database
   * @param organizationId - Organization identifier
   * @returns SQLite database connection
   */
  public connectToTenant(organizationId: string): Database.Database {
    if (!organizationId) {
      organizationId = 'default';
    }

    // Return existing connection if available
    if (this.connections.has(organizationId)) {
      return this.connections.get(organizationId)!;
    }

    try {
      const dbPath = this.getDatabasePath(organizationId);
      const db = new Database(dbPath);
      
      // Configure database
      db.pragma('journal_mode = WAL');
      db.pragma('foreign_keys = ON');
      
      // Store connection
      this.connections.set(organizationId, db);
      
      console.log(`[TenantSQLiteClient] Connected to tenant database: ${organizationId}`);
      
      // Initialize schema if needed
      this.initializeSchema(db, organizationId);
      
      return db;
      
    } catch (err: any) {
      console.error(`[TenantSQLiteClient] Could not connect to tenant database ${organizationId}`, err);
      throw err;
    }
  }

  /**
   * Get database connection for current tenant
   * @param organizationId - Organization identifier
   * @returns SQLite database connection
   */
  public getDb(organizationId: string): Database.Database {
    if (!organizationId) {
      throw new Error("Organization ID is required for tenant database access");
    }
    
    return this.connectToTenant(organizationId);
  }

  /**
   * Initialize database schema for tenant
   * @param db - Database connection
   * @param organizationId - Organization identifier
   */
  private initializeSchema(db: Database.Database, organizationId: string): void {
    try {
      // Apply schema migrations for tenant database
      const schema: SchemaProvider = LATEST_SCHEMA;
      const tables = schema.getAllTables();
      
      for (const table of tables) {
        if (!this.tableExists(db, table.name)) {
          db.exec(table.createStatement);
        }
      }
      
      console.log(`[TenantSQLiteClient] Schema initialized for tenant: ${organizationId}`);
      
    } catch (error: any) {
      console.error(`[TenantSQLiteClient] Schema initialization failed for ${organizationId}`, error);
    }
  }

  /**
   * Check if table exists in database
   * @param db - Database connection
   * @param tableName - Table name to check
   * @returns True if table exists
   */
  private tableExists(db: Database.Database, tableName: string): boolean {
    const result = db.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name=?"
    ).get(tableName);
    return !!result;
  }

  /**
   * Close connection for specific tenant
   * @param organizationId - Organization identifier
   */
  public closeTenantConnection(organizationId: string): void {
    if (this.connections.has(organizationId)) {
      const db = this.connections.get(organizationId)!;
      db.close();
      this.connections.delete(organizationId);
      console.log(`[TenantSQLiteClient] Closed connection for tenant: ${organizationId}`);
    }
  }

  /**
   * Close all tenant connections
   */
  public closeAllConnections(): void {
    for (const [organizationId, db] of this.connections) {
      try {
        db.close();
        console.log(`[TenantSQLiteClient] Closed connection for tenant: ${organizationId}`);
      } catch (error: any) {
        console.error(`[TenantSQLiteClient] Error closing connection for ${organizationId}`, error);
      }
    }
    this.connections.clear();
  }

  /**
   * List all tenant databases
   * @returns Array of organization IDs with databases
   */
  public listTenants(): string[] {
    const tenants: string[] = [];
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
   * @param organizationId - Organization identifier
   * @returns Database statistics
   */
  public getTenantStats(organizationId: string): TenantStats | null {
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
      
    } catch (error: any) {
      console.error(`Error getting stats for tenant ${organizationId}`, error);
      return null;
    }
  }

  /**
   * Get table row counts for database
   * @param db - Database connection
   * @returns Table name -> row count mapping
   */
  private getTableCounts(db: Database.Database): Record<string, number | string> {
    const tables: Record<string, number | string> = {};
    const tableNames = db.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    ).all() as TableCount[];
    
    for (const table of tableNames) {
      try {
        const count = db.prepare(`SELECT COUNT(*) as count FROM ${table.name}`).get() as CountResult;
        tables[table.name] = count.count;
      } catch (error: any) {
        tables[table.name] = 'error';
      }
    }
    
    return tables;
  }
}

export default TenantSQLiteClient;