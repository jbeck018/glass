import type {
  BaseRepository,
  TeamContextRepository,
  QueryOptions,
  PaginatedResult,
  RepositoryHealth
} from '@mindstream/types';
import {
  createRepositoryError,
  createNotFoundError,
  createValidationError,
  createConnectionError,
  createPermissionError,
  withErrorHandling,
  convertDatabaseError
} from '@mindstream/types';
import type { Database } from '@mindstream/types';
import type { Insertable, Selectable, Updateable } from 'kysely';
import { randomUUID } from 'crypto';

const TrailBaseClient = require('./trailbaseClient');

/**
 * TrailBase repository options
 */
interface TrailBaseRepositoryOptions {
  /** Whether this repository manages team-scoped data */
  teamScoped?: boolean;
  /** Enable automatic timestamps */
  autoTimestamps?: boolean;
  /** Enable audit logging */
  auditLog?: boolean;
}

/**
 * Query options for TrailBase operations
 */
interface TrailBaseQueryOptions {
  where?: Record<string, unknown>;
  orderBy?: string;
  limit?: number;
  offset?: number;
  teamId?: string;
}

/**
 * Pagination options
 */
interface PaginationOptions extends TrailBaseQueryOptions {
  page?: number;
  pageSize?: number;
}

/**
 * Paginated result structure
 */
interface TrailBasePaginatedResult<T> {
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

/**
 * Repository statistics
 */
interface RepositoryStats {
  totalCount: number;
  recentCount: number;
  tableName: string;
  teamScoped: boolean;
}

/**
 * Base TrailBase Repository with comprehensive TypeScript typing
 * Provides common CRUD operations and team-scoped data access
 */
class TrailBaseRepository<
  TTable extends keyof Database,
  TSelect = Selectable<Database[TTable]>,
  TInsert = Insertable<Database[TTable]>,
  TUpdate = Updateable<Database[TTable]>
> implements BaseRepository<TSelect, TInsert, TUpdate>, TeamContextRepository<TSelect, TInsert, TUpdate> {
  protected readonly tableName: TTable;
  protected readonly client: any;
  protected readonly teamScoped: boolean;
  protected readonly options: Required<TrailBaseRepositoryOptions>;

  constructor(
    tableName: TTable,
    trailbaseClient: any = null,
    options: TrailBaseRepositoryOptions = {}
  ) {
    this.tableName = tableName;
    this.client = trailbaseClient || new TrailBaseClient();
    this.options = {
      teamScoped: true,
      autoTimestamps: true,
      auditLog: false,
      ...options
    };
    this.teamScoped = this.options.teamScoped;
  }

  /**
   * Ensure database connection
   */
  protected async ensureConnection(): Promise<void> {
    if (!this.client.isConnected) {
      await this.client.connect();
    }
  }

  /**
   * Add automatic fields to record data
   */
  protected addAutoFields(
    data: Partial<TInsert>,
    isUpdate = false,
    userId?: string | null
  ): Partial<TInsert> {
    const enhanced = { ...data };

    if (this.options.autoTimestamps) {
      const now = new Date();
      if (!isUpdate) {
        (enhanced as any).created_at = (enhanced as any).created_at || now;
      }
      (enhanced as any).updated_at = now;
    }

    if (userId) {
      if (!isUpdate) {
        (enhanced as any).created_by = userId;
      } else {
        (enhanced as any).updated_by = userId;
      }
    }

    return enhanced;
  }

  /**
   * Validate team access for team-scoped operations
   */
  protected validateTeamAccess(teamId?: string | null, operation = 'access'): void {
    if (this.teamScoped && !teamId) {
      throw createValidationError(`Team ID required for ${this.tableName as string} ${operation}`);
    }
  }

  // =====================================
  // Standard CRUD Operations
  // =====================================

  /**
   * Create a new record
   */
  async create(data: TInsert): Promise<TSelect> {
    return withErrorHandling(async () => {
      await this.ensureConnection();

      const recordData = {
        id: (data as any).id || randomUUID(),
        ...this.addAutoFields(data),
      };

      const result = await this.client.insert(this.tableName, recordData);
      if (!result) {
        throw createValidationError('Failed to create record');
      }

      return result as TSelect;
    }, `${this.constructor.name}.create`);
  }

  /**
   * Find record by ID
   */
  async findById(id: string): Promise<TSelect | null> {
    return withErrorHandling(async () => {
      await this.ensureConnection();
      
      const result = await this.client.findById(this.tableName, id, null);
      return result as TSelect | null;
    }, `${this.constructor.name}.findById`);
  }

  /**
   * Find multiple records with optional query options
   */
  async findMany(options: QueryOptions = {}): Promise<PaginatedResult<TSelect>> {
    return withErrorHandling(async () => {
      await this.ensureConnection();

      const trailbaseOptions: TrailBaseQueryOptions = {
        where: options.where,
        limit: options.limit || 20,
        offset: options.offset || 0,
        orderBy: options.orderBy ? `${options.orderBy} ${options.orderDirection || 'ASC'}` : undefined
      };

      const records = await this.client.find(this.tableName, trailbaseOptions);
      const total = await this.client.count(this.tableName, options.where || {}, null);

      const limit = options.limit || 20;
      const offset = options.offset || 0;
      const hasMore = offset + limit < total;

      return {
        data: records as TSelect[],
        meta: {
          total,
          offset,
          limit,
          hasMore
        }
      };
    }, `${this.constructor.name}.findMany`);
  }

  /**
   * Update an existing record
   */
  async update(id: string, data: TUpdate): Promise<TSelect | null> {
    return withErrorHandling(async () => {
      await this.ensureConnection();

      const updateData = this.addAutoFields(data as Partial<TInsert>, true);
      const result = await this.client.update(this.tableName, id, updateData, null);
      
      return result as TSelect | null;
    }, `${this.constructor.name}.update`);
  }

  /**
   * Delete a record by ID
   */
  async delete(id: string): Promise<boolean> {
    return withErrorHandling(async () => {
      await this.ensureConnection();
      
      const success = await this.client.delete(this.tableName, id, null);
      return Boolean(success);
    }, `${this.constructor.name}.delete`);
  }

  /**
   * Check if a record exists
   */
  async exists(id: string): Promise<boolean> {
    const record = await this.findById(id);
    return record !== null;
  }

  /**
   * Get total count of records matching optional criteria
   */
  async count(where: Record<string, unknown> = {}): Promise<number> {
    return withErrorHandling(async () => {
      await this.ensureConnection();
      
      const count = await this.client.count(this.tableName, where, null);
      return count || 0;
    }, `${this.constructor.name}.count`);
  }

  // =====================================
  // Team Context Operations
  // =====================================

  /**
   * Find records for a specific team
   */
  async findByTeamId(teamId: string, options: QueryOptions = {}): Promise<PaginatedResult<TSelect>> {
    return withErrorHandling(async () => {
      this.validateTeamAccess(teamId, 'findByTeamId');

      const trailbaseOptions: TrailBaseQueryOptions = {
        ...options,
        teamId,
        where: { ...(options.where || {}), team_id: teamId }
      };

      return this.findMany({ ...options, where: trailbaseOptions.where });
    }, `${this.constructor.name}.findByTeamId`);
  }

  /**
   * Create a record for a specific team
   */
  async createForTeam(teamId: string, data: Omit<TInsert, 'team_id'>): Promise<TSelect> {
    return withErrorHandling(async () => {
      this.validateTeamAccess(teamId, 'createForTeam');

      const teamData = {
        ...data,
        team_id: teamId
      } as TInsert;

      return this.create(teamData);
    }, `${this.constructor.name}.createForTeam`);
  }

  /**
   * Update a team's record
   */
  async updateForTeam(teamId: string, id: string, data: TUpdate): Promise<TSelect | null> {
    return withErrorHandling(async () => {
      this.validateTeamAccess(teamId, 'updateForTeam');

      // Verify record belongs to team
      const existing = await this.findTeamRecord(id, teamId);
      if (!existing) {
        throw createNotFoundError('Record', id);
      }

      return this.update(id, data);
    }, `${this.constructor.name}.updateForTeam`);
  }

  /**
   * Delete a team's record
   */
  async deleteForTeam(teamId: string, id: string): Promise<boolean> {
    return withErrorHandling(async () => {
      this.validateTeamAccess(teamId, 'deleteForTeam');

      // Verify record belongs to team
      const existing = await this.findTeamRecord(id, teamId);
      if (!existing) {
        throw createNotFoundError('Record', id);
      }

      return this.delete(id);
    }, `${this.constructor.name}.deleteForTeam`);
  }

  // =====================================
  // Legacy and Extended Operations
  // =====================================

  /**
   * Legacy find method for backward compatibility
   */
  async find(options: TrailBaseQueryOptions = {}): Promise<TSelect[]> {
    const result = await this.findMany({
      where: options.where,
      limit: options.limit,
      offset: options.offset,
      orderBy: options.orderBy ? options.orderBy.split(' ')[0] : undefined,
      orderDirection: options.orderBy?.includes('DESC') ? 'DESC' : 'ASC'
    });
    
    return result.data;
  }

  /**
   * Find all records for a team (legacy method)
   */
  async findByTeam(teamId: string, options: TrailBaseQueryOptions = {}): Promise<TSelect[]> {
    if (!this.teamScoped) {
      throw createValidationError(`${this.tableName as string} is not team-scoped`);
    }

    const result = await this.findByTeamId(teamId, {
      where: options.where,
      limit: options.limit,
      offset: options.offset
    });

    return result.data;
  }

  /**
   * Find records by user ID
   */
  async findByUser(
    userId: string,
    teamId?: string | null,
    options: TrailBaseQueryOptions = {}
  ): Promise<TSelect[]> {
    const where = { 
      created_by: userId,
      ...(options.where || {})
    };

    if (this.teamScoped && teamId) {
      (where as any).team_id = teamId;
    }

    const result = await this.findMany({
      where,
      limit: options.limit,
      offset: options.offset
    });

    return result.data;
  }

  /**
   * Find a team record with validation
   */
  async findTeamRecord(id: string, teamId: string): Promise<TSelect | null> {
    if (!this.teamScoped) {
      return this.findById(id);
    }

    const record = await this.findById(id);
    if (!record) {
      return null;
    }

    // Verify record belongs to team
    if ((record as any).team_id !== teamId) {
      throw createPermissionError('record', 'access', `team:${teamId}`);
    }

    return record;
  }

  // =====================================
  // Advanced Operations
  // =====================================

  /**
   * Validate user permissions for record access
   */
  async validatePermissions(
    recordId: string,
    userId: string,
    teamId: string,
    permission: 'read' | 'write' | 'delete' = 'read'
  ): Promise<boolean> {
    return withErrorHandling(async () => {
      const record = await this.findTeamRecord(recordId, teamId);
      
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
    }, `${this.constructor.name}.validatePermissions`);
  }

  /**
   * Paginate results
   */
  async paginate(options: PaginationOptions = {}): Promise<TrailBasePaginatedResult<TSelect>> {
    return withErrorHandling(async () => {
      const {
        page = 1,
        pageSize = 20,
        teamId,
        where = {},
        orderBy = 'created_at DESC'
      } = options;

      const offset = (page - 1) * pageSize;
      
      const findOptions: TrailBaseQueryOptions = {
        teamId,
        where,
        orderBy,
        limit: pageSize,
        offset
      };

      const [records, totalCount] = await Promise.all([
        this.find(findOptions),
        this.count(where)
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
    }, `${this.constructor.name}.paginate`);
  }

  /**
   * Bulk insert records
   */
  async bulkCreate(
    records: TInsert[],
    teamId?: string | null,
    userId?: string | null
  ): Promise<TSelect[]> {
    return withErrorHandling(async () => {
      await this.ensureConnection();

      return await this.client.transaction(async (query: any) => {
        const results: TSelect[] = [];
        
        for (const data of records) {
          const recordData = {
            id: (data as any).id || randomUUID(),
            ...this.addAutoFields(data, false, userId)
          };

          if (this.teamScoped && teamId) {
            (recordData as any).team_id = teamId;
          }

          const keys = Object.keys(recordData);
          const values = Object.values(recordData);
          const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');

          const result = await query(
            `INSERT INTO ${this.tableName as string} (${keys.join(', ')}) 
             VALUES (${placeholders}) 
             RETURNING *`,
            values
          );

          results.push(result.rows[0] as TSelect);
        }

        return results;
      });
    }, `${this.constructor.name}.bulkCreate`);
  }

  /**
   * Soft delete (mark as deleted instead of removing)
   */
  async softDelete(
    id: string,
    teamId?: string | null,
    userId?: string | null
  ): Promise<TSelect | null> {
    const updateData = {
      is_deleted: true,
      deleted_at: new Date(),
      deleted_by: userId
    } as TUpdate;

    if (this.teamScoped && teamId) {
      return this.updateForTeam(teamId, id, updateData);
    } else {
      return this.update(id, updateData);
    }
  }

  /**
   * Restore soft deleted record
   */
  async restore(
    id: string,
    teamId?: string | null,
    userId?: string | null
  ): Promise<TSelect | null> {
    const updateData = {
      is_deleted: false,
      deleted_at: null,
      deleted_by: null,
      restored_by: userId,
      restored_at: new Date()
    } as TUpdate;

    if (this.teamScoped && teamId) {
      return this.updateForTeam(teamId, id, updateData);
    } else {
      return this.update(id, updateData);
    }
  }

  /**
   * Get repository statistics
   */
  async getStats(teamId?: string | null): Promise<RepositoryStats> {
    return withErrorHandling(async () => {
      await this.ensureConnection();

      const totalCount = await this.count({});
      
      // Get records created in last 24 hours
      const recentQuery = `
        SELECT COUNT(*) as count FROM ${this.tableName as string} 
        WHERE created_at >= NOW() - INTERVAL '24 hours'
        ${this.teamScoped && teamId ? 'AND team_id = $1' : ''}
      `;
      
      const recentResult = await this.client.query(
        recentQuery,
        this.teamScoped && teamId ? [teamId] : []
      );

      return {
        totalCount,
        recentCount: parseInt(recentResult.rows[0].count),
        tableName: this.tableName as string,
        teamScoped: this.teamScoped
      };
    }, `${this.constructor.name}.getStats`);
  }

  /**
   * Get repository health status
   */
  async getHealth(): Promise<RepositoryHealth> {
    const startTime = Date.now();
    try {
      await this.ensureConnection();
      await this.count();
      const latency = Date.now() - startTime;
      
      return {
        status: 'healthy',
        lastCheck: Date.now(),
        latency
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        lastCheck: Date.now(),
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
}

export default TrailBaseRepository;
export type {
  TrailBaseRepositoryOptions,
  TrailBaseQueryOptions,
  PaginationOptions,
  TrailBasePaginatedResult,
  RepositoryStats
};