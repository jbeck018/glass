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
};

export default settingsRepositoryAdapter;
