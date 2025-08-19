// TypeScript errors suppressed during migration
import * as sqliteRepository from './sqlite.repository';
import authService from '../../common/services/authService';

function getBaseRepository() {
    return sqliteRepository;
}

interface PresetOptions {
    title?: string;
    prompt?: string;
    temperature?: number;
    [key: string]: any;
}

interface SettingsRepositoryAdapter {
    getPresets(): Promise<any[]>;
    getPresetTemplates(): Promise<any[]>;
    createPreset(options: PresetOptions): Promise<any>;
    updatePreset(id: string, options: PresetOptions): Promise<any>;
    deletePreset(id: string): Promise<boolean>;
    getAutoUpdate(): Promise<boolean>;
    setAutoUpdate(isEnabled: boolean): Promise<boolean>;
    
    // Team-related methods (temporary stubs)
    getTeamProviders(uid: string): Promise<Record<string, any>>;
    shareProviderWithTeam(providerId: string, teamId: string): Promise<boolean>;
    unshareProviderFromTeam(providerId: string, teamId: string): Promise<boolean>;
    getTeamMembers(teamId: string): Promise<any[]>;
}

const settingsRepositoryAdapter: SettingsRepositoryAdapter = {
    getPresets: () => {
        const uid = authService.getCurrentUserId();
        return getBaseRepository().getPresets(uid);
    },

    getPresetTemplates: () => {
        return getBaseRepository().getPresetTemplates();
    },

    createPreset: (options: PresetOptions) => {
        const uid = authService.getCurrentUserId();
        return getBaseRepository().createPreset({ uid, ...options });
    },

    updatePreset: (id: string, options: PresetOptions) => {
        const uid = authService.getCurrentUserId();
        return getBaseRepository().updatePreset(id, options, uid);
    },

    deletePreset: (id: string) => {
        const uid = authService.getCurrentUserId();
        return getBaseRepository().deletePreset(id, uid);
    },

    getAutoUpdate: () => {
        const uid = authService.getCurrentUserId();
        return getBaseRepository().getAutoUpdate(uid);
    },

    setAutoUpdate: (isEnabled: boolean) => {
        const uid = authService.getCurrentUserId();
        return getBaseRepository().setAutoUpdate(uid, isEnabled);
    },
    
    // Team-related method implementations
    getTeamProviders: async (uid: string) => {
        try {
            if (!uid) {
                console.warn('[SettingsRepository] getTeamProviders called without uid');
                return {};
            }
            
            const baseRepo = getBaseRepository();
            const kysely = baseRepo.sqliteClient?.getKysely?.();
            
            if (!kysely) {
                console.warn('[SettingsRepository] Kysely not available for team provider retrieval');
                return {};
            }
            
            // Get user's team membership
            const userTeam = await kysely
                .selectFrom('users')
                .select('team_id')
                .where('uid', '=', uid)
                .executeTakeFirst();
            
            if (!userTeam?.team_id) {
                console.log('[SettingsRepository] User has no team association');
                return {};
            }
            
            // Get shared AI providers for the team
            const teamProviders = await kysely
                .selectFrom('ai_providers')
                .selectAll()
                .where('team_id', '=', userTeam.team_id)
                .where('is_shared', '=', 1)
                .where('is_active', '=', 1)
                .execute();
            
            // Transform to expected format
            const providersMap: Record<string, any> = {};
            
            for (const provider of teamProviders) {
                providersMap[provider.id] = {
                    id: provider.id,
                    name: provider.name,
                    provider_type: provider.provider_type,
                    base_url: provider.base_url,
                    model_config: provider.model_config ? JSON.parse(provider.model_config) : {},
                    is_shared: true,
                    shared_by: provider.created_by,
                    last_health_check: provider.last_health_check,
                    health_status: provider.health_status,
                    usage_stats: provider.usage_stats ? JSON.parse(provider.usage_stats) : {},
                    created_at: provider.created_at,
                    updated_at: provider.updated_at
                };
            }
            
            return providersMap;
        } catch (error: any) {
            console.error('[SettingsRepository] Error getting team providers:', error);
            return {};
        }
    },
    
    shareProviderWithTeam: async (providerId: string, teamId: string) => {
        try {
            if (!providerId || !teamId) {
                console.warn('[SettingsRepository] shareProviderWithTeam called with missing parameters');
                return false;
            }
            
            const baseRepo = getBaseRepository();
            const kysely = baseRepo.sqliteClient?.getKysely?.();
            
            if (!kysely) {
                console.warn('[SettingsRepository] Kysely not available for provider sharing');
                return false;
            }
            
            const uid = authService.getCurrentUserId();
            
            // Verify team exists and user has admin permissions
            const teamMember = await kysely
                .selectFrom('team_members')
                .select(['role'])
                .where('team_id', '=', teamId)
                .where('user_id', '=', uid)
                .executeTakeFirst();
            
            if (!teamMember || (teamMember.role !== 'admin' && teamMember.role !== 'owner')) {
                console.warn('[SettingsRepository] User lacks permission to share providers with team');
                return false;
            }
            
            // Check if provider already shared with this team
            const existingProvider = await kysely
                .selectFrom('ai_providers')
                .select('id')
                .where('id', '=', providerId)
                .where('team_id', '=', teamId)
                .executeTakeFirst();
            
            if (existingProvider) {
                console.log('[SettingsRepository] Provider already shared with team');
                return true;
            }
            
            // Get the original provider configuration (from user's custom providers)
            // For now, we'll create a placeholder entry since custom providers are stored differently
            const now = Date.now();
            
            await kysely
                .insertInto('ai_providers')
                .values({
                    id: `shared_${providerId}_${teamId}`,
                    team_id: teamId,
                    created_by: uid,
                    name: `Shared Provider ${providerId}`,
                    provider_type: 'custom',
                    base_url: null,
                    api_key_encrypted: null, // API keys should not be shared
                    model_config: JSON.stringify({}),
                    is_active: 1,
                    is_shared: 1,
                    last_health_check: null,
                    health_status: 'unknown',
                    health_details: null,
                    usage_stats: JSON.stringify({}),
                    created_at: now,
                    updated_at: now
                })
                .execute();
            
            console.log(`[SettingsRepository] Successfully shared provider ${providerId} with team ${teamId}`);
            return true;
        } catch (error: any) {
            console.error('[SettingsRepository] Error sharing provider with team:', error);
            return false;
        }
    },
    
    unshareProviderFromTeam: async (providerId: string, teamId: string) => {
        try {
            if (!providerId || !teamId) {
                console.warn('[SettingsRepository] unshareProviderFromTeam called with missing parameters');
                return false;
            }
            
            const baseRepo = getBaseRepository();
            const kysely = baseRepo.sqliteClient?.getKysely?.();
            
            if (!kysely) {
                console.warn('[SettingsRepository] Kysely not available for provider unsharing');
                return false;
            }
            
            const uid = authService.getCurrentUserId();
            
            // Verify user has permission to unshare (admin or original sharer)
            const provider = await kysely
                .selectFrom('ai_providers')
                .select(['created_by'])
                .where('id', 'like', `%${providerId}%`)
                .where('team_id', '=', teamId)
                .executeTakeFirst();
            
            if (!provider) {
                console.warn('[SettingsRepository] Provider not found in team');
                return false;
            }
            
            // Check if user is admin or original sharer
            const teamMember = await kysely
                .selectFrom('team_members')
                .select(['role'])
                .where('team_id', '=', teamId)
                .where('user_id', '=', uid)
                .executeTakeFirst();
            
            const canUnshare = (teamMember && (teamMember.role === 'admin' || teamMember.role === 'owner')) ||
                             provider.created_by === uid;
            
            if (!canUnshare) {
                console.warn('[SettingsRepository] User lacks permission to unshare provider');
                return false;
            }
            
            // Remove the shared provider
            const result = await kysely
                .deleteFrom('ai_providers')
                .where('id', 'like', `%${providerId}%`)
                .where('team_id', '=', teamId)
                .execute();
            
            const success = result.length > 0;
            if (success) {
                console.log(`[SettingsRepository] Successfully unshared provider ${providerId} from team ${teamId}`);
            }
            
            return success;
        } catch (error: any) {
            console.error('[SettingsRepository] Error unsharing provider from team:', error);
            return false;
        }
    },
    
    getTeamMembers: async (teamId: string) => {
        try {
            if (!teamId) {
                console.warn('[SettingsRepository] getTeamMembers called without teamId');
                return [];
            }
            
            const baseRepo = getBaseRepository();
            const kysely = baseRepo.sqliteClient?.getKysely?.();
            
            if (!kysely) {
                console.warn('[SettingsRepository] Kysely not available for team member retrieval');
                return [];
            }
            
            const uid = authService.getCurrentUserId();
            
            // Verify user is member of the team
            const userMembership = await kysely
                .selectFrom('team_members')
                .select('role')
                .where('team_id', '=', teamId)
                .where('user_id', '=', uid)
                .executeTakeFirst();
            
            if (!userMembership) {
                console.warn('[SettingsRepository] User is not a member of the requested team');
                return [];
            }
            
            // Get team members with user details
            const members = await kysely
                .selectFrom('team_members')
                .innerJoin('users', 'team_members.user_id', 'users.uid')
                .select([
                    'team_members.id',
                    'team_members.user_id',
                    'team_members.role',
                    'team_members.permissions',
                    'team_members.invited_by',
                    'team_members.joined_at',
                    'team_members.last_active_at',
                    'team_members.status as member_status',
                    'users.display_name',
                    'users.email',
                    'users.created_at as user_created_at'
                ])
                .where('team_members.team_id', '=', teamId)
                .where('team_members.status', '=', 'active')
                .orderBy('team_members.joined_at', 'asc')
                .execute();
            
            // Transform to expected format
            return members.map(member => ({
                id: member.id,
                userId: member.user_id,
                role: member.role,
                permissions: member.permissions ? JSON.parse(member.permissions) : {},
                invitedBy: member.invited_by,
                joinedAt: member.joined_at,
                lastActiveAt: member.last_active_at,
                status: member.member_status,
                user: {
                    uid: member.user_id,
                    displayName: member.display_name,
                    email: member.email,
                    createdAt: member.user_created_at
                }
            }));
        } catch (error: any) {
            console.error('[SettingsRepository] Error getting team members:', error);
            return [];
        }
    },
};

export default settingsRepositoryAdapter;
