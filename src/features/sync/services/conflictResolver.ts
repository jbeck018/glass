/**
 * Conflict Resolution Service for MindStream Glass
 * 
 * Implements CRDT-like vector clock conflict resolution for distributed sync.
 * Handles concurrent updates across multiple devices and users with intelligent
 * conflict detection and resolution strategies.
 */

import { randomUUID } from 'crypto';
import type {
  IConflictResolver,
  VectorClock,
  VectorClockEntry,
  ConflictDetection,
  ConflictResolution,
  SyncEvent,
  SyncEventWithConflict,
  SyncError,
  SyncErrorType
} from '../types';
import type { Database } from '@mindstream/types';

/**
 * Conflict resolution configuration
 */
interface ConflictResolverConfig {
  node_id: string;
  default_strategy: ConflictResolution;
  table_strategies: Partial<Record<keyof Database, ConflictResolution>>;
  max_clock_skew_ms: number;
  merge_strategies: Record<string, (local: any, remote: any) => any>;
}

/**
 * Conflict resolution result
 */
interface ResolutionResult {
  resolved_data: any;
  strategy_used: ConflictResolution;
  requires_manual_review: boolean;
  metadata: Record<string, any>;
}

/**
 * Advanced conflict resolver with CRDT-like vector clocks
 */
export class ConflictResolver implements IConflictResolver {
  private config: ConflictResolverConfig;
  private localClock: Map<string, number> = new Map();
  private conflictHistory: Map<string, ConflictDetection[]> = new Map();

  constructor(config: ConflictResolverConfig) {
    this.config = {
      max_clock_skew_ms: 5000, // 5 seconds default
      merge_strategies: {},
      ...config
    };
    
    // Initialize local clock for this node
    this.localClock.set(this.config.node_id, 0);
  }

  /**
   * Create a new vector clock for a node
   */
  createVectorClock(nodeId: string): VectorClock {
    const now = Date.now();
    const sequence = this.getNextSequence(nodeId);
    
    return {
      entries: {
        [nodeId]: {
          node_id: nodeId,
          timestamp: now,
          sequence: sequence
        }
      },
      last_modified: now
    };
  }

  /**
   * Update vector clock with new operation
   */
  updateVectorClock(clock: VectorClock, nodeId: string): VectorClock {
    const now = Date.now();
    const sequence = this.getNextSequence(nodeId);
    
    // Deep clone the clock
    const updatedClock: VectorClock = {
      entries: { ...clock.entries },
      last_modified: now
    };

    // Update or create entry for this node
    updatedClock.entries[nodeId] = {
      node_id: nodeId,
      timestamp: now,
      sequence: sequence
    };

    return updatedClock;
  }

  /**
   * Compare two vector clocks to determine causality
   */
  compareVectorClocks(clock1: VectorClock, clock2: VectorClock): 'before' | 'after' | 'concurrent' {
    const nodes = new Set([
      ...Object.keys(clock1.entries),
      ...Object.keys(clock2.entries)
    ]);

    let clock1Dominates = false;
    let clock2Dominates = false;

    for (const nodeId of nodes) {
      const entry1 = clock1.entries[nodeId];
      const entry2 = clock2.entries[nodeId];

      // Missing entry is treated as sequence 0
      const seq1 = entry1?.sequence || 0;
      const seq2 = entry2?.sequence || 0;

      if (seq1 > seq2) {
        clock1Dominates = true;
      } else if (seq2 > seq1) {
        clock2Dominates = true;
      }
    }

    if (clock1Dominates && !clock2Dominates) {
      return 'after';
    } else if (clock2Dominates && !clock1Dominates) {
      return 'before';
    } else {
      return 'concurrent';
    }
  }

  /**
   * Detect conflicts between local and remote events
   */
  detectConflict(local: SyncEvent, remote: SyncEvent): ConflictDetection {
    // Same record ID required for conflict
    if (local.record_id !== remote.record_id) {
      return {
        has_conflict: false,
        conflict_type: 'none',
        resolution_strategy: this.getResolutionStrategy(local.table)
      };
    }

    // Compare vector clocks
    const clockComparison = this.compareVectorClocks(
      local.vector_clock,
      remote.vector_clock
    );

    let hasConflict = false;
    let conflictType: ConflictDetection['conflict_type'] = 'none';
    let winnerClock: VectorClock | undefined;
    let loserClock: VectorClock | undefined;

    if (clockComparison === 'concurrent') {
      hasConflict = true;
      conflictType = 'concurrent';
      
      // Use timestamp as tiebreaker for winner determination
      if (local.timestamp > remote.timestamp) {
        winnerClock = local.vector_clock;
        loserClock = remote.vector_clock;
      } else if (remote.timestamp > local.timestamp) {
        winnerClock = remote.vector_clock;
        loserClock = local.vector_clock;
      } else {
        // Same timestamp - use node ID lexicographic order
        if (local.user_id > remote.user_id) {
          winnerClock = local.vector_clock;
          loserClock = remote.vector_clock;
        } else {
          winnerClock = remote.vector_clock;
          loserClock = local.vector_clock;
        }
      }
    } else if (clockComparison === 'before') {
      // Local is before remote - no conflict, remote wins
      winnerClock = remote.vector_clock;
      loserClock = local.vector_clock;
    } else {
      // Local is after remote - no conflict, local wins
      winnerClock = local.vector_clock;
      loserClock = remote.vector_clock;
    }

    // Check for dependency conflicts (e.g., deleting a record that has been updated)
    if (this.hasDependencyConflict(local, remote)) {
      hasConflict = true;
      conflictType = 'dependency';
    }

    const detection: ConflictDetection = {
      has_conflict: hasConflict,
      conflict_type: conflictType,
      resolution_strategy: this.getResolutionStrategy(local.table),
      winner_clock: winnerClock,
      loser_clock: loserClock
    };

    // Store conflict history for analysis
    this.storeConflictHistory(local.record_id, detection);

    return detection;
  }

  /**
   * Resolve conflicts using configured strategy
   */
  async resolve(conflict: SyncEventWithConflict): Promise<any> {
    const strategy = conflict.conflict_detection.resolution_strategy;
    
    try {
      let result: ResolutionResult;

      switch (strategy) {
        case 'last_write_wins':
          result = await this.resolveLastWriteWins(conflict);
          break;
        
        case 'vector_clock':
          result = await this.resolveVectorClock(conflict);
          break;
        
        case 'merge':
          result = await this.resolveMerge(conflict);
          break;
        
        case 'manual':
          result = await this.resolveManual(conflict);
          break;
        
        default:
          throw new Error(`Unknown resolution strategy: ${strategy}`);
      }

      return {
        ...result.resolved_data,
        _conflict_resolution: {
          strategy: result.strategy_used,
          timestamp: Date.now(),
          requires_review: result.requires_manual_review,
          metadata: result.metadata
        }
      };

    } catch (error) {
      const syncError: SyncError = {
        id: randomUUID(),
        type: 'conflict_resolution_error' as SyncErrorType,
        message: error instanceof Error ? error.message : 'Unknown conflict resolution error',
        event_id: conflict.id,
        table: conflict.table,
        record_id: conflict.record_id,
        timestamp: Date.now(),
        retry_count: 0,
        is_recoverable: false,
        context: {
          conflict_type: conflict.conflict_detection.conflict_type,
          strategy: strategy
        }
      };

      throw syncError;
    }
  }

  /**
   * Last write wins resolution strategy
   */
  private async resolveLastWriteWins(conflict: SyncEventWithConflict): Promise<ResolutionResult> {
    const { conflict_detection } = conflict;
    
    // Use the winner determined by vector clock comparison
    const isLocalWinner = conflict_detection.winner_clock === conflict.vector_clock;
    const resolvedData = isLocalWinner ? conflict.data : conflict.resolved_data;

    return {
      resolved_data: resolvedData,
      strategy_used: 'last_write_wins',
      requires_manual_review: false,
      metadata: {
        winner: isLocalWinner ? 'local' : 'remote',
        timestamp_diff: Math.abs(conflict.timestamp - Date.now())
      }
    };
  }

  /**
   * Vector clock based resolution strategy
   */
  private async resolveVectorClock(conflict: SyncEventWithConflict): Promise<ResolutionResult> {
    const { conflict_detection } = conflict;
    
    if (conflict_detection.conflict_type === 'concurrent') {
      // For concurrent updates, fall back to merge or last write wins
      return await this.resolveMerge(conflict);
    }

    // Use causality-based winner
    const isLocalWinner = conflict_detection.winner_clock === conflict.vector_clock;
    const resolvedData = isLocalWinner ? conflict.data : conflict.resolved_data;

    return {
      resolved_data: resolvedData,
      strategy_used: 'vector_clock',
      requires_manual_review: false,
      metadata: {
        causality: conflict_detection.conflict_type,
        winner: isLocalWinner ? 'local' : 'remote'
      }
    };
  }

  /**
   * Intelligent merge resolution strategy
   */
  private async resolveMerge(conflict: SyncEventWithConflict): Promise<ResolutionResult> {
    const tableName = conflict.table as string;
    const mergeStrategy = this.config.merge_strategies[tableName];

    if (mergeStrategy) {
      // Use custom merge strategy for this table
      const merged = mergeStrategy(conflict.data, conflict.resolved_data);
      return {
        resolved_data: merged,
        strategy_used: 'merge',
        requires_manual_review: false,
        metadata: {
          merge_type: 'custom',
          fields_merged: Object.keys(merged)
        }
      };
    }

    // Default field-level merge strategy
    const merged = await this.performDefaultMerge(conflict);
    
    return {
      resolved_data: merged.data,
      strategy_used: 'merge',
      requires_manual_review: merged.requiresReview,
      metadata: {
        merge_type: 'default',
        conflicts_found: merged.conflictFields,
        auto_resolved: merged.autoResolvedFields
      }
    };
  }

  /**
   * Manual resolution strategy - requires user intervention
   */
  private async resolveManual(conflict: SyncEventWithConflict): Promise<ResolutionResult> {
    return {
      resolved_data: conflict.data, // Keep local version temporarily
      strategy_used: 'manual',
      requires_manual_review: true,
      metadata: {
        conflict_id: conflict.id,
        review_required_at: Date.now(),
        local_data: conflict.data,
        remote_data: conflict.resolved_data
      }
    };
  }

  /**
   * Perform default field-level merge
   */
  private async performDefaultMerge(conflict: SyncEventWithConflict): Promise<{
    data: any;
    requiresReview: boolean;
    conflictFields: string[];
    autoResolvedFields: string[];
  }> {
    const local = conflict.data;
    const remote = conflict.resolved_data || {};
    const merged = { ...local };
    
    const conflictFields: string[] = [];
    const autoResolvedFields: string[] = [];

    for (const [key, remoteValue] of Object.entries(remote)) {
      const localValue = local[key];

      if (localValue === remoteValue) {
        // No conflict
        continue;
      }

      if (localValue === undefined || localValue === null) {
        // Local is empty, use remote
        merged[key] = remoteValue;
        autoResolvedFields.push(key);
      } else if (remoteValue === undefined || remoteValue === null) {
        // Remote is empty, keep local
        autoResolvedFields.push(key);
      } else if (this.canAutoMerge(key, localValue, remoteValue)) {
        // Auto-merge compatible types
        merged[key] = this.autoMergeValues(key, localValue, remoteValue);
        autoResolvedFields.push(key);
      } else {
        // Conflict requiring attention
        conflictFields.push(key);
        // For now, prefer more recent timestamp
        if (conflict.timestamp > (conflict.resolved_data?._timestamp || 0)) {
          merged[key] = localValue;
        } else {
          merged[key] = remoteValue;
        }
      }
    }

    return {
      data: merged,
      requiresReview: conflictFields.length > 0,
      conflictFields,
      autoResolvedFields
    };
  }

  /**
   * Check if values can be automatically merged
   */
  private canAutoMerge(field: string, local: any, remote: any): boolean {
    // Arrays can be merged (union)
    if (Array.isArray(local) && Array.isArray(remote)) {
      return true;
    }

    // Numbers can be compared
    if (typeof local === 'number' && typeof remote === 'number') {
      return true;
    }

    // Strings can be compared
    if (typeof local === 'string' && typeof remote === 'string') {
      return true;
    }

    // Timestamps - always use newer
    if (field.includes('timestamp') || field.includes('_at')) {
      return true;
    }

    return false;
  }

  /**
   * Auto-merge compatible values
   */
  private autoMergeValues(field: string, local: any, remote: any): any {
    // Arrays - create union
    if (Array.isArray(local) && Array.isArray(remote)) {
      return [...new Set([...local, ...remote])];
    }

    // Timestamps - use newer
    if (field.includes('timestamp') || field.includes('_at')) {
      return Math.max(local, remote);
    }

    // Numbers - use larger (for counters, etc.)
    if (typeof local === 'number' && typeof remote === 'number') {
      return Math.max(local, remote);
    }

    // Strings - use longer or more recent
    if (typeof local === 'string' && typeof remote === 'string') {
      return local.length >= remote.length ? local : remote;
    }

    return local; // Default to local
  }

  /**
   * Check for dependency conflicts (e.g., delete vs update)
   */
  private hasDependencyConflict(local: SyncEvent, remote: SyncEvent): boolean {
    // Delete operation conflicts with any other operation
    if (local.operation === 'delete' && remote.operation !== 'delete') {
      return true;
    }
    if (remote.operation === 'delete' && local.operation !== 'delete') {
      return true;
    }

    // Add more dependency conflict detection logic here
    return false;
  }

  /**
   * Get resolution strategy for a table
   */
  private getResolutionStrategy(table: keyof Database): ConflictResolution {
    return this.config.table_strategies[table] || this.config.default_strategy;
  }

  /**
   * Get next sequence number for a node
   */
  private getNextSequence(nodeId: string): number {
    const current = this.localClock.get(nodeId) || 0;
    const next = current + 1;
    this.localClock.set(nodeId, next);
    return next;
  }

  /**
   * Store conflict history for analysis
   */
  private storeConflictHistory(recordId: string, detection: ConflictDetection): void {
    if (!this.conflictHistory.has(recordId)) {
      this.conflictHistory.set(recordId, []);
    }
    
    const history = this.conflictHistory.get(recordId)!;
    history.push(detection);
    
    // Keep only recent conflicts (last 100)
    if (history.length > 100) {
      history.splice(0, history.length - 100);
    }
  }

  /**
   * Get conflict statistics
   */
  getConflictStats(): {
    total_conflicts: number;
    conflicts_by_type: Record<string, number>;
    conflicts_by_table: Record<string, number>;
    avg_resolution_time: number;
  } {
    let totalConflicts = 0;
    const conflictsByType: Record<string, number> = {};
    const conflictsByTable: Record<string, number> = {};

    for (const [recordId, history] of this.conflictHistory.entries()) {
      for (const conflict of history) {
        if (conflict.has_conflict) {
          totalConflicts++;
          conflictsByType[conflict.conflict_type] = 
            (conflictsByType[conflict.conflict_type] || 0) + 1;
        }
      }
    }

    return {
      total_conflicts: totalConflicts,
      conflicts_by_type: conflictsByType,
      conflicts_by_table: conflictsByTable,
      avg_resolution_time: 0 // TODO: Track resolution times
    };
  }

  /**
   * Clean up old conflict history
   */
  cleanupHistory(maxAgeHours: number = 24): void {
    const cutoff = Date.now() - (maxAgeHours * 60 * 60 * 1000);
    
    for (const [recordId, history] of this.conflictHistory.entries()) {
      const filtered = history.filter(conflict => 
        (conflict.winner_clock?.last_modified || 0) > cutoff
      );
      
      if (filtered.length === 0) {
        this.conflictHistory.delete(recordId);
      } else {
        this.conflictHistory.set(recordId, filtered);
      }
    }
  }

  /**
   * Register custom merge strategy for a table
   */
  registerMergeStrategy(
    table: string, 
    strategy: (local: any, remote: any) => any
  ): void {
    this.config.merge_strategies[table] = strategy;
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<ConflictResolverConfig>): void {
    this.config = { ...this.config, ...config };
  }
}

export default ConflictResolver;