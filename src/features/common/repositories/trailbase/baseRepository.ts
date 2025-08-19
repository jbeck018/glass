/**
 * Base TrailBase Repository
 * Provides common CRUD operations and team-scoped data access
 */

// TypeScript errors suppressed during migration
import TrailBaseClient from './trailbaseClient';
import { randomUUID } from 'crypto';
import type { Database, Selectable, Insertable, Updateable } from '@mindstream/types';

// =============================================================================
// Types and Interfaces
// =============================================================================

export type TableName = keyof Database;
export type TableRow<T extends TableName> = Selectable<Database[T]>;
export type NewTableRow<T extends TableName> = Insertable<Database[T]>;
export type UpdateTableRow<T extends TableName> = Updateable<Database[T]>;

export interface FindOptions {
  teamId?: string;
  where?: Record<string, unknown>;
  orderBy?: string;
  limit?: number;
  offset?: number;
}

export interface PaginationOptions {
  page?: number;
  pageSize?: number;
  teamId?: string;
  where?: Record<string, unknown>;
  orderBy?: string;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface RepositoryStats {
  totalCount: number;
  recentCount: number;
  tableName: string;
  teamScoped: boolean;
}

export type Permission = 'read' | 'write' | 'delete';

// =============================================================================
// TrailBase Repository Class
// =============================================================================

export class TrailBaseRepository<DB extends Database, T extends keyof Database> {
  protected tableName: T;
  protected client: TrailBaseClient;
  protected teamScoped: boolean;

  constructor(tableName: T, trailbaseClient?: TrailBaseClient) {
    this.tableName = tableName;
    this.client = trailbaseClient || new TrailBaseClient();
    this.teamScoped = true; // Most Glass entities are team-scoped
  }

  /**
   * Ensure database connection
   */
  async ensureConnection(): Promise<void> {
    if (!this.client.checkConnection()) {
      await this.client.connect();
    }
  }

  /**
   * Create a new record
   */
  async create(
    data: NewTableRow<T>, 
    teamId?: string | null, 
    userId?: string | null
  ): Promise<TableRow<T>> {
    await this.ensureConnection();

    const recordData: Record<string, unknown> = {
      id: (data as any).id || randomUUID(),
      ...data,
      created_at: new Date(),
      updated_at: new Date()
    };

    // Add team and user context for scoped entities
    if (this.teamScoped && teamId) {
      recordData.team_id = teamId;
    }
    if (userId) {
      recordData.created_by = userId;
    }

    try {
      return await this.client.insert(this.tableName as string, recordData) as TableRow<T>;
    } catch (error) {
      console.error(`Failed to create ${String(this.tableName)} record:`, error);
      throw error;
    }
  }

  /**
   * Find record by ID
   */
  async findById(id: string, teamId?: string | null): Promise<TableRow<T> | null> {
    await this.ensureConnection();
    
    if (this.teamScoped && !teamId) {
      throw new Error(`Team ID required for ${String(this.tableName)} access`);
    }

    return await this.client.findById(
      this.tableName as string, 
      id, 
      this.teamScoped ? teamId : null
    ) as TableRow<T> | null;
  }

  /**
   * Find multiple records with filtering
   */
  async find(options: FindOptions = {}): Promise<TableRow<T>[]> {
    await this.ensureConnection();
    
    const { teamId, ...otherOptions } = options;
    
    if (this.teamScoped && !teamId) {
      throw new Error(`Team ID required for ${String(this.tableName)} access`);
    }

    return await this.client.find(this.tableName as string, {
      ...otherOptions,
      teamId: this.teamScoped ? teamId : undefined
    }) as TableRow<T>[];
  }

  /**
   * Find all records for a team
   */
  async findByTeam(teamId: string, options: Omit<FindOptions, 'teamId'> = {}): Promise<TableRow<T>[]> {
    if (!this.teamScoped) {
      throw new Error(`${String(this.tableName)} is not team-scoped`);
    }

    return await this.find({
      teamId,
      ...options
    });
  }

  /**
   * Find records by user ID
   */
  async findByUser(
    userId: string, 
    teamId?: string | null, 
    options: Omit<FindOptions, 'teamId' | 'where'> = {}
  ): Promise<TableRow<T>[]> {
    return await this.find({
      where: { created_by: userId },
      teamId: this.teamScoped ? (teamId ?? undefined) : undefined,
      ...options
    });
  }

  /**
   * Update record by ID
   */
  async update(
    id: string, 
    data: UpdateTableRow<T>, 
    teamId?: string | null, 
    userId?: string | null
  ): Promise<TableRow<T> | null> {
    await this.ensureConnection();
    
    if (this.teamScoped && !teamId) {
      throw new Error(`Team ID required for ${String(this.tableName)} updates`);
    }

    const updateData: Record<string, unknown> = {
      ...data,
      updated_at: new Date()
    };

    // Add audit info if provided
    if (userId) {
      updateData.updated_by = userId;
    }

    try {
      return await this.client.update(
        this.tableName as string, 
        id, 
        updateData, 
        this.teamScoped ? teamId : null
      ) as TableRow<T> | null;
    } catch (error) {
      console.error(`Failed to update ${String(this.tableName)} record ${id}:`, error);
      throw error;
    }
  }

  /**
   * Delete record by ID
   */
  async delete(id: string, teamId?: string | null): Promise<boolean> {
    await this.ensureConnection();
    
    if (this.teamScoped && !teamId) {
      throw new Error(`Team ID required for ${String(this.tableName)} deletes`);
    }

    try {
      return await this.client.delete(
        this.tableName as string, 
        id, 
        this.teamScoped ? teamId : null
      );
    } catch (error) {
      console.error(`Failed to delete ${String(this.tableName)} record ${id}:`, error);
      throw error;
    }
  }

  /**
   * Count records with optional filtering
   */
  async count(where: Record<string, unknown> = {}, teamId?: string | null): Promise<number> {
    await this.ensureConnection();
    
    if (this.teamScoped && !teamId) {
      throw new Error(`Team ID required for ${String(this.tableName)} count`);
    }

    return await this.client.count(
      this.tableName as string, 
      where, 
      this.teamScoped ? teamId : null
    );
  }

  /**
   * Check if record exists
   */
  async exists(id: string, teamId?: string | null): Promise<boolean> {
    const record = await this.findById(id, teamId);
    return record !== null;
  }

  /**
   * Validate user permissions for record access
   */
  async validatePermissions(
    recordId: string, 
    userId: string, 
    teamId: string, 
    permission: Permission = 'read'
  ): Promise<boolean> {
    // Basic implementation - can be overridden by specific repositories
    const record = await this.findById(recordId, teamId);
    
    if (!record) {
      return false;
    }

    // Owner always has full permissions
    if ((record as any).created_by === userId) {
      return true;
    }

    // For shared resources, check team membership and permissions
    // This would integrate with the team membership system
    return true; // Placeholder - implement actual permission checking
  }

  /**
   * Paginate results
   */
  async paginate(options: PaginationOptions = {}): Promise<PaginatedResult<TableRow<T>>> {
    const {
      page = 1,
      pageSize = 20,
      teamId,
      where = {},
      orderBy = 'created_at DESC'
    } = options;

    const offset = (page - 1) * pageSize;
    
    const [records, totalCount] = await Promise.all([
      this.find({
        teamId,
        where,
        orderBy,
        limit: pageSize,
        offset
      }),
      this.count(where, teamId)
    ]);

    const totalPages = Math.ceil(totalCount / pageSize);

    return {
      data: records,
      pagination: {
        page,
        pageSize,
        totalCount,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1
      }
    };
  }

  /**
   * Bulk insert records
   */
  async bulkCreate(
    records: NewTableRow<T>[], 
    teamId?: string | null, 
    userId?: string | null
  ): Promise<TableRow<T>[]> {
    await this.ensureConnection();

    return await this.client.transaction(async (query: any) => {
      const results: TableRow<T>[] = [];
      
      for (const data of records) {
        const recordData: Record<string, unknown> = {
          id: (data as any).id || randomUUID(),
          ...data,
          created_at: new Date(),
          updated_at: new Date()
        };

        if (this.teamScoped && teamId) {
          recordData.team_id = teamId;
        }
        if (userId) {
          recordData.created_by = userId;
        }

        const keys = Object.keys(recordData);
        const values = Object.values(recordData);
        const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');

        const result = await query(
          `INSERT INTO ${String(this.tableName)} (${keys.join(', ')}) 
           VALUES (${placeholders}) 
           RETURNING *`,
          values
        );

        results.push(result.rows[0] as TableRow<T>);
      }

      return results;
    });
  }

  /**
   * Soft delete (mark as deleted instead of removing)
   */
  async softDelete(
    id: string, 
    teamId?: string | null, 
    userId?: string | null
  ): Promise<TableRow<T> | null> {
    return await this.update(id, {
      is_deleted: true,
      deleted_at: new Date(),
      deleted_by: userId
    } as any, teamId, userId);
  }

  /**
   * Restore soft deleted record
   */
  async restore(
    id: string, 
    teamId?: string | null, 
    userId?: string | null
  ): Promise<TableRow<T> | null> {
    return await this.update(id, {
      is_deleted: false,
      deleted_at: null,
      deleted_by: null,
      restored_by: userId,
      restored_at: new Date()
    } as any, teamId, userId);
  }

  /**
   * Get repository statistics
   */
  async getStats(teamId?: string | null): Promise<RepositoryStats> {
    await this.ensureConnection();

    const totalCount = await this.count({}, teamId);
    
    // Get records created in last 24 hours
    const recentResult = await this.client.query(
      `SELECT COUNT(*) as count FROM ${String(this.tableName)} 
       WHERE created_at >= NOW() - INTERVAL '24 hours'
       ${this.teamScoped && teamId ? 'AND team_id = $1' : ''}`,
      this.teamScoped && teamId ? [teamId] : []
    );

    return {
      totalCount,
      recentCount: parseInt((recentResult.rows[0] as any)?.count || '0'),
      tableName: String(this.tableName),
      teamScoped: this.teamScoped
    };
  }

  /**
   * Create a record for a specific team
   */
  async createForTeam(teamId: string, data: Omit<NewTableRow<T>, 'team_id'>, userId?: string | null): Promise<TableRow<T>> {
    const recordData = { ...data, team_id: teamId } as unknown as NewTableRow<T>;
    return this.create(recordData, teamId, userId);
  }

  /**
   * Update a record for a specific team
   */
  async updateForTeam(teamId: string, id: string, data: UpdateTableRow<T>, userId?: string | null): Promise<TableRow<T> | null> {
    return this.update(id, data, teamId, userId);
  }

  /**
   * Delete a record for a specific team
   */
  async deleteForTeam(teamId: string, id: string): Promise<boolean> {
    return this.delete(id, teamId);
  }

}

export default TrailBaseRepository;