/**
 * Tenant Context Service
 * Manages current tenant context and routing with comprehensive type safety
 */

import type { User } from '../config/schema';

// Tenant information interface
export interface TenantInfo {
  organizationId: string;
  organizationName: string;
  user: User;
  connectedAt?: string;
}

// Tenant context interface
export interface TenantContext {
  organizationId: string;
  organizationName: string;
  user: User;
  connectedAt: string;
}

// Tenant change listener type
export type TenantChangeListener = (previousTenant: TenantContext | null, currentTenant: TenantContext | null) => void;

// Isolation status interface
export interface IsolationStatus {
  isolated: boolean;
  organizationId: string | null;
  connectedAt?: string;
  isolationLevel: 'database_separation' | 'schema_separation' | 'row_level_security';
}

// User with organization access interface
export interface UserWithOrganizations extends User {
  organizations?: string[];
  organizationId?: string;
}

// Organization metadata interface
export interface OrganizationMetadata {
  id: string;
  name: string;
  displayName?: string;
  tier?: 'free' | 'professional' | 'enterprise';
  features?: string[];
  limits?: {
    maxUsers?: number;
    maxSessions?: number;
    storageLimit?: number;
  };
}

// Tenant access validation result
export interface TenantAccessValidation {
  hasAccess: boolean;
  reason?: string;
  organization?: OrganizationMetadata;
}

/**
 * Tenant Context Service Class
 * Manages multi-tenant isolation and context switching
 */
export class TenantContextService {
  private currentTenant: TenantContext | null = null;
  private readonly listeners: Set<TenantChangeListener> = new Set();
  private organizationCache: Map<string, OrganizationMetadata> = new Map();

  /**
   * Set current tenant context
   */
  setCurrentTenant(tenantInfo: TenantInfo): void {
    const previousTenant = this.currentTenant;
    this.currentTenant = {
      organizationId: tenantInfo.organizationId,
      organizationName: tenantInfo.organizationName,
      user: tenantInfo.user,
      connectedAt: tenantInfo.connectedAt || new Date().toISOString()
    };

    console.log(`[TenantContext] Switched to tenant: ${tenantInfo.organizationId}`);
    
    // Notify listeners of tenant change
    this.notifyTenantChange(previousTenant, this.currentTenant);
  }

  /**
   * Get current tenant context
   */
  getCurrentTenant(): TenantContext | null {
    return this.currentTenant;
  }

  /**
   * Get current organization ID
   */
  getCurrentOrganizationId(): string | null {
    return this.currentTenant?.organizationId || null;
  }

  /**
   * Get current user in tenant context
   */
  getCurrentUser(): User | null {
    return this.currentTenant?.user || null;
  }

  /**
   * Check if user has access to organization
   */
  hasAccessToOrganization(organizationId: string, user: UserWithOrganizations): boolean {
    // Always allow access to default/personal organization
    if (organizationId === 'default' || organizationId === 'personal') {
      return true;
    }

    // Check if user belongs to the organization
    const hasDirectAccess = user.organizationId === organizationId;
    const hasMultiOrgAccess = user.organizations?.includes(organizationId);
    
    return hasDirectAccess || hasMultiOrgAccess || false;
  }

  /**
   * Validate tenant access with detailed information
   */
  async validateTenantAccess(organizationId: string, user: UserWithOrganizations): Promise<TenantAccessValidation> {
    try {
      // Check basic access
      const hasAccess = this.hasAccessToOrganization(organizationId, user);
      
      if (!hasAccess) {
        return {
          hasAccess: false,
          reason: `User ${user.uid} does not have access to organization ${organizationId}`
        };
      }

      // Get organization metadata
      const organization = await this.getOrganizationMetadata(organizationId);
      
      return {
        hasAccess: true,
        organization
      };
    } catch (error) {
      return {
        hasAccess: false,
        reason: `Failed to validate access: ${(error as Error).message}`
      };
    }
  }

  /**
   * Switch to different tenant with validation
   */
  async switchTenant(organizationId: string, user: UserWithOrganizations): Promise<boolean> {
    try {
      // Validate access first
      const validation = await this.validateTenantAccess(organizationId, user);
      
      if (!validation.hasAccess) {
        console.warn(`[TenantContext] Access denied: ${validation.reason}`);
        return false;
      }

      // Get organization name
      const organizationName = await this.getOrganizationName(organizationId);

      // Set tenant context
      this.setCurrentTenant({
        organizationId,
        organizationName,
        user
      });

      console.log(`[TenantContext] Successfully switched to tenant ${organizationId}`);
      return true;
      
    } catch (error) {
      console.error('[TenantContext] Failed to switch tenant:', error);
      return false;
    }
  }

  /**
   * Get organization name by ID with caching
   */
  async getOrganizationName(organizationId: string): Promise<string> {
    // Check cache first
    const cached = this.organizationCache.get(organizationId);
    if (cached) {
      return cached.name;
    }

    // Handle special cases
    if (organizationId === 'default' || organizationId === 'personal') {
      return 'Personal';
    }

    // This could fetch from a metadata database or API
    // For now, return formatted ID as name
    const displayName = this.formatOrganizationName(organizationId);
    
    // Cache the result
    this.organizationCache.set(organizationId, {
      id: organizationId,
      name: displayName
    });

    return displayName;
  }

  /**
   * Get organization metadata with caching
   */
  async getOrganizationMetadata(organizationId: string): Promise<OrganizationMetadata> {
    // Check cache first
    const cached = this.organizationCache.get(organizationId);
    if (cached) {
      return cached;
    }

    // Create default metadata
    const metadata: OrganizationMetadata = {
      id: organizationId,
      name: await this.getOrganizationName(organizationId),
      tier: 'free',
      features: ['basic_chat', 'transcription'],
      limits: {
        maxUsers: 5,
        maxSessions: 100,
        storageLimit: 1024 * 1024 * 1024 // 1GB
      }
    };

    // Cache and return
    this.organizationCache.set(organizationId, metadata);
    return metadata;
  }

  /**
   * Format organization ID as display name
   */
  private formatOrganizationName(organizationId: string): string {
    return organizationId
      .split('-')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  /**
   * Add listener for tenant changes
   */
  addTenantChangeListener(listener: TenantChangeListener): void {
    this.listeners.add(listener);
  }

  /**
   * Remove tenant change listener
   */
  removeTenantChangeListener(listener: TenantChangeListener): void {
    this.listeners.delete(listener);
  }

  /**
   * Notify all listeners of tenant change
   */
  private notifyTenantChange(previousTenant: TenantContext | null, currentTenant: TenantContext | null): void {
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
  clearTenant(): void {
    const previousTenant = this.currentTenant;
    this.currentTenant = null;
    this.notifyTenantChange(previousTenant, null);
    console.log('[TenantContext] Cleared tenant context');
  }

  /**
   * Get tenant isolation status
   */
  getIsolationStatus(): IsolationStatus {
    return {
      isolated: !!this.currentTenant,
      organizationId: this.getCurrentOrganizationId(),
      connectedAt: this.currentTenant?.connectedAt,
      isolationLevel: 'database_separation'
    };
  }

  /**
   * Check if currently in isolated tenant context
   */
  isIsolated(): boolean {
    return this.currentTenant !== null && this.currentTenant.organizationId !== 'default';
  }

  /**
   * Apply tenant context to data operations
   */
  applyTenantContext<T extends Record<string, any>>(data: T): T & { organizationId?: string } {
    const organizationId = this.getCurrentOrganizationId();
    
    if (!organizationId || organizationId === 'default') {
      return data;
    }

    return {
      ...data,
      organizationId
    };
  }

  /**
   * Filter data by tenant context
   */
  filterByTenantContext<T extends Record<string, any>>(
    data: T[], 
    orgIdField: keyof T = 'organizationId' as keyof T
  ): T[] {
    const currentOrgId = this.getCurrentOrganizationId();
    
    if (!currentOrgId || currentOrgId === 'default') {
      return data;
    }

    return data.filter(item => 
      item[orgIdField] === currentOrgId || 
      item[orgIdField] === null || 
      item[orgIdField] === undefined
    );
  }

  /**
   * Get tenant-scoped database identifier
   */
  getTenantDatabaseIdentifier(): string {
    const organizationId = this.getCurrentOrganizationId();
    
    if (!organizationId || organizationId === 'default') {
      return 'default';
    }

    // Create safe database identifier from organization ID
    return organizationId.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
  }

  /**
   * Execute operation within tenant context
   */
  async withTenantContext<T>(
    organizationId: string,
    user: UserWithOrganizations,
    operation: () => Promise<T>
  ): Promise<T> {
    const originalTenant = this.currentTenant;
    
    try {
      const switchResult = await this.switchTenant(organizationId, user);
      if (!switchResult) {
        throw new Error(`Failed to switch to tenant: ${organizationId}`);
      }

      return await operation();
    } finally {
      // Restore original context
      if (originalTenant) {
        this.setCurrentTenant(originalTenant);
      } else {
        this.clearTenant();
      }
    }
  }

  /**
   * Clear organization cache
   */
  clearOrganizationCache(): void {
    this.organizationCache.clear();
    console.log('[TenantContext] Organization cache cleared');
  }

  /**
   * Get service statistics
   */
  getStatistics(): {
    currentTenant: TenantContext | null;
    isIsolated: boolean;
    listenerCount: number;
    cachedOrganizations: number;
    timestamp: string;
  } {
    return {
      currentTenant: this.currentTenant,
      isIsolated: this.isIsolated(),
      listenerCount: this.listeners.size,
      cachedOrganizations: this.organizationCache.size,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Reset service state
   */
  reset(): void {
    this.clearTenant();
    this.listeners.clear();
    this.clearOrganizationCache();
    console.log('[TenantContext] Service reset');
  }

  /**
   * Serialize current state for persistence
   */
  serialize(): {
    currentTenant: TenantContext | null;
    timestamp: string;
  } {
    return {
      currentTenant: this.currentTenant,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Restore state from serialized data
   */
  deserialize(data: { currentTenant: TenantContext | null }): void {
    if (data.currentTenant) {
      this.currentTenant = data.currentTenant;
      console.log(`[TenantContext] State restored - tenant: ${data.currentTenant.organizationId}`);
    } else {
      this.currentTenant = null;
      console.log('[TenantContext] State restored - no tenant');
    }
  }
}

// Singleton instance
const tenantContextService = new TenantContextService();

export default tenantContextService;

// Export types for external use
export type {
  TenantInfo,
  TenantContext,
  TenantChangeListener,
  IsolationStatus,
  UserWithOrganizations,
  OrganizationMetadata,
  TenantAccessValidation
};