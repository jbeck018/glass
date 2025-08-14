/**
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

        console.log(`[TenantContext] Switched to tenant: ${tenantInfo.organizationId}`);
        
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
                throw new Error(`User does not have access to organization: ${organizationId}`);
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

module.exports = tenantContextService;