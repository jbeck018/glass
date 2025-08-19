import React, { useState, useEffect } from 'react';
import { UpdateConfiguration, UpdateChannel } from '../../features/common/services/updateService';
import { UPDATE_IPC_CHANNELS } from '../../bridge/updateBridge';
import { EnhancedCard } from './EnhancedCard';
import { EnhancedButton } from './EnhancedButton';

interface ChannelOption {
    label: string;
    value: UpdateChannel;
    description: string;
}

interface UpdateSettingsProps {
    className?: string;
}

/**
 * Update Settings Component
 * Allows users to configure auto-update preferences
 */
export const UpdateSettings: React.FC<UpdateSettingsProps> = ({ className = '' }) => {
    const [config, setConfig] = useState<UpdateConfiguration | null>(null);
    const [channels, setChannels] = useState<ChannelOption[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [hasChanges, setHasChanges] = useState(false);
    const [tempConfig, setTempConfig] = useState<UpdateConfiguration | null>(null);

    useEffect(() => {
        loadConfiguration();
        loadAvailableChannels();
    }, []);

    const loadConfiguration = async () => {
        try {
            const configuration = await window.electronAPI.invoke(UPDATE_IPC_CHANNELS.GET_UPDATE_CONFIG);
            setConfig(configuration);
            setTempConfig({ ...configuration });
        } catch (error) {
            console.error('Failed to load update configuration:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const loadAvailableChannels = async () => {
        try {
            const availableChannels = await window.electronAPI.invoke(UPDATE_IPC_CHANNELS.GET_AVAILABLE_CHANNELS);
            setChannels(availableChannels);
        } catch (error) {
            console.error('Failed to load available channels:', error);
        }
    };

    const handleConfigChange = (key: keyof UpdateConfiguration, value: any) => {
        if (!tempConfig) return;

        const newConfig = { ...tempConfig, [key]: value };
        setTempConfig(newConfig);
        
        // Check if there are changes compared to the original config
        setHasChanges(JSON.stringify(newConfig) !== JSON.stringify(config));
    };

    const handleSave = async () => {
        if (!tempConfig || !hasChanges) return;

        setIsSaving(true);
        try {
            const result = await window.electronAPI.invoke(UPDATE_IPC_CHANNELS.UPDATE_CONFIG, tempConfig);
            
            if (result.success) {
                setConfig(result.config);
                setTempConfig({ ...result.config });
                setHasChanges(false);
            } else {
                console.error('Failed to save configuration:', result.error);
            }
        } catch (error) {
            console.error('Failed to save update configuration:', error);
        } finally {
            setIsSaving(false);
        }
    };

    const handleReset = () => {
        if (!config) return;
        
        setTempConfig({ ...config });
        setHasChanges(false);
    };

    const handleOpenReleaseNotes = async () => {
        try {
            await window.electronAPI.invoke(UPDATE_IPC_CHANNELS.OPEN_RELEASE_NOTES);
        } catch (error) {
            console.error('Failed to open release notes:', error);
        }
    };

    const formatInterval = (hours: number): string => {
        if (hours < 1) return 'Never';
        if (hours === 1) return '1 hour';
        if (hours < 24) return `${hours} hours`;
        const days = Math.floor(hours / 24);
        if (days === 1) return '1 day';
        return `${days} days`;
    };

    if (isLoading || !config || !tempConfig) {
        return (
            <div className={`${className} flex items-center justify-center p-8`}>
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
            </div>
        );
    }

    return (
        <div className={`${className} space-y-6`}>
            {/* Update Channel Settings */}
            <EnhancedCard className="p-6">
                <h3 className="text-lg font-semibold text-white mb-4">Update Channel</h3>
                
                <div className="space-y-3">
                    {channels.map((channel) => (
                        <label
                            key={channel.value}
                            className="flex items-start space-x-3 cursor-pointer group"
                        >
                            <input
                                type="radio"
                                name="updateChannel"
                                value={channel.value}
                                checked={tempConfig.channel === channel.value}
                                onChange={(e) => handleConfigChange('channel', e.target.value as UpdateChannel)}
                                className="mt-1 w-4 h-4 text-blue-500 bg-gray-700 border-gray-600 focus:ring-blue-500 focus:ring-2"
                            />
                            <div className="flex-1">
                                <div className="text-white font-medium group-hover:text-blue-300 transition-colors">
                                    {channel.label}
                                </div>
                                <div className="text-sm text-gray-400 mt-1">
                                    {channel.description}
                                </div>
                            </div>
                        </label>
                    ))}
                </div>

                <div className="mt-4 flex items-center">
                    <input
                        id="allowPrerelease"
                        type="checkbox"
                        checked={tempConfig.allowPrerelease}
                        onChange={(e) => handleConfigChange('allowPrerelease', e.target.checked)}
                        className="w-4 h-4 text-blue-500 bg-gray-700 border-gray-600 rounded focus:ring-blue-500 focus:ring-2"
                    />
                    <label htmlFor="allowPrerelease" className="ml-2 text-white cursor-pointer">
                        Include pre-release versions
                    </label>
                </div>
            </EnhancedCard>

            {/* Automatic Update Settings */}
            <EnhancedCard className="p-6">
                <h3 className="text-lg font-semibold text-white mb-4">Automatic Updates</h3>
                
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <label htmlFor="autoCheck" className="text-white">
                            Automatically check for updates
                        </label>
                        <input
                            id="autoCheck"
                            type="checkbox"
                            checked={tempConfig.autoCheck}
                            onChange={(e) => handleConfigChange('autoCheck', e.target.checked)}
                            className="w-4 h-4 text-blue-500 bg-gray-700 border-gray-600 rounded focus:ring-blue-500 focus:ring-2"
                        />
                    </div>

                    {tempConfig.autoCheck && (
                        <div className="ml-4 space-y-3">
                            <div>
                                <label className="block text-sm text-gray-300 mb-2">
                                    Check interval: {formatInterval(tempConfig.checkInterval)}
                                </label>
                                <input
                                    type="range"
                                    min="1"
                                    max="168"
                                    step="1"
                                    value={tempConfig.checkInterval}
                                    onChange={(e) => handleConfigChange('checkInterval', parseInt(e.target.value))}
                                    className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer slider"
                                />
                                <div className="flex justify-between text-xs text-gray-400 mt-1">
                                    <span>1 hour</span>
                                    <span>1 week</span>
                                </div>
                            </div>

                            <div className="flex items-center justify-between">
                                <label htmlFor="autoDownload" className="text-sm text-gray-300">
                                    Automatically download updates
                                </label>
                                <input
                                    id="autoDownload"
                                    type="checkbox"
                                    checked={tempConfig.autoDownload}
                                    onChange={(e) => handleConfigChange('autoDownload', e.target.checked)}
                                    className="w-4 h-4 text-blue-500 bg-gray-700 border-gray-600 rounded focus:ring-blue-500 focus:ring-2"
                                />
                            </div>

                            <div className="flex items-center justify-between">
                                <label htmlFor="autoInstall" className="text-sm text-gray-300">
                                    Automatically install updates on quit
                                </label>
                                <input
                                    id="autoInstall"
                                    type="checkbox"
                                    checked={tempConfig.autoInstall}
                                    onChange={(e) => handleConfigChange('autoInstall', e.target.checked)}
                                    className="w-4 h-4 text-blue-500 bg-gray-700 border-gray-600 rounded focus:ring-blue-500 focus:ring-2"
                                />
                            </div>
                        </div>
                    )}
                </div>
            </EnhancedCard>

            {/* Rollback Settings */}
            <EnhancedCard className="p-6">
                <h3 className="text-lg font-semibold text-white mb-4">Rollback Options</h3>
                
                <div className="flex items-center justify-between">
                    <div>
                        <label htmlFor="rollbackEnabled" className="text-white">
                            Enable rollback capability
                        </label>
                        <p className="text-sm text-gray-400 mt-1">
                            Create backups before installing updates to allow rollback if issues occur
                        </p>
                    </div>
                    <input
                        id="rollbackEnabled"
                        type="checkbox"
                        checked={tempConfig.rollbackEnabled}
                        onChange={(e) => handleConfigChange('rollbackEnabled', e.target.checked)}
                        className="w-4 h-4 text-blue-500 bg-gray-700 border-gray-600 rounded focus:ring-blue-500 focus:ring-2"
                    />
                </div>
            </EnhancedCard>

            {/* Action Buttons */}
            <div className="flex space-x-3">
                <EnhancedButton
                    onClick={handleSave}
                    variant="primary"
                    disabled={!hasChanges || isSaving}
                    className="flex-1"
                >
                    {isSaving ? 'Saving...' : 'Save Changes'}
                </EnhancedButton>
                
                <EnhancedButton
                    onClick={handleReset}
                    variant="secondary"
                    disabled={!hasChanges || isSaving}
                    className="flex-1"
                >
                    Reset
                </EnhancedButton>
            </div>

            {/* Additional Actions */}
            <div className="pt-4 border-t border-gray-700">
                <EnhancedButton
                    onClick={handleOpenReleaseNotes}
                    variant="secondary"
                    size="sm"
                >
                    View Release Notes
                </EnhancedButton>
            </div>

            <style jsx>{`
                .slider::-webkit-slider-thumb {
                    appearance: none;
                    height: 16px;
                    width: 16px;
                    border-radius: 50%;
                    background: #3b82f6;
                    cursor: pointer;
                }
                
                .slider::-moz-range-thumb {
                    height: 16px;
                    width: 16px;
                    border-radius: 50%;
                    background: #3b82f6;
                    cursor: pointer;
                    border: none;
                }
            `}</style>
        </div>
    );
};

export default UpdateSettings;