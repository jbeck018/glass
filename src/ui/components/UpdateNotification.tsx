import React, { useState, useEffect } from 'react';
import { UpdateStatus, UpdateConfiguration } from '../../features/common/services/updateService';
import { UPDATE_IPC_CHANNELS } from '../../bridge/updateBridge';
import { EnhancedModal } from './EnhancedModal';
import { EnhancedButton } from './EnhancedButton';
import { EnhancedCard } from './EnhancedCard';

// Types
interface UpdateInfo {
    version: string;
    releaseNotes?: string;
    releaseDate?: string;
}

interface UpdateProgressInfo {
    percent: number;
    bytesPerSecond: number;
    total: number;
    transferred: number;
}

interface UpdateNotificationProps {
    className?: string;
}

/**
 * Update Notification Component
 * Shows update availability, progress, and installation options
 */
export const UpdateNotification: React.FC<UpdateNotificationProps> = ({ className = '' }) => {
    const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({ state: 'idle' });
    const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
    const [downloadProgress, setDownloadProgress] = useState<UpdateProgressInfo | null>(null);
    const [showModal, setShowModal] = useState(false);
    const [isChecking, setIsChecking] = useState(false);

    useEffect(() => {
        // Get initial status
        window.electronAPI.invoke(UPDATE_IPC_CHANNELS.GET_UPDATE_STATUS).then(setUpdateStatus);

        // Listen for update events
        const handleStatusChange = (status: UpdateStatus) => {
            setUpdateStatus(status);
        };

        const handleUpdateAvailable = (info: UpdateInfo) => {
            setUpdateInfo(info);
            setShowModal(true);
        };

        const handleUpdateDownloaded = (info: { version: string; canRollback: boolean }) => {
            setShowModal(true);
        };

        const handleDownloadProgress = (progress: UpdateProgressInfo) => {
            setDownloadProgress(progress);
        };

        const handleError = (error: { message: string }) => {
            console.error('Update error:', error.message);
        };

        // Register event listeners
        window.electronAPI.on(UPDATE_IPC_CHANNELS.UPDATE_STATUS_CHANGED, handleStatusChange);
        window.electronAPI.on(UPDATE_IPC_CHANNELS.UPDATE_AVAILABLE, handleUpdateAvailable);
        window.electronAPI.on(UPDATE_IPC_CHANNELS.UPDATE_DOWNLOADED, handleUpdateDownloaded);
        window.electronAPI.on(UPDATE_IPC_CHANNELS.DOWNLOAD_PROGRESS, handleDownloadProgress);
        window.electronAPI.on(UPDATE_IPC_CHANNELS.UPDATE_ERROR, handleError);

        return () => {
            // Cleanup listeners
            window.electronAPI.removeAllListeners(UPDATE_IPC_CHANNELS.UPDATE_STATUS_CHANGED);
            window.electronAPI.removeAllListeners(UPDATE_IPC_CHANNELS.UPDATE_AVAILABLE);
            window.electronAPI.removeAllListeners(UPDATE_IPC_CHANNELS.UPDATE_DOWNLOADED);
            window.electronAPI.removeAllListeners(UPDATE_IPC_CHANNELS.DOWNLOAD_PROGRESS);
            window.electronAPI.removeAllListeners(UPDATE_IPC_CHANNELS.UPDATE_ERROR);
        };
    }, []);

    const handleCheckForUpdates = async () => {
        setIsChecking(true);
        try {
            const result = await window.electronAPI.invoke(UPDATE_IPC_CHANNELS.CHECK_FOR_UPDATES, true);
            if (!result.success) {
                console.error('Update check failed:', result.error);
            }
        } catch (error) {
            console.error('Failed to check for updates:', error);
        } finally {
            setIsChecking(false);
        }
    };

    const handleDownloadUpdate = async () => {
        try {
            const result = await window.electronAPI.invoke(UPDATE_IPC_CHANNELS.DOWNLOAD_UPDATE);
            if (!result.success) {
                console.error('Download failed:', result.error);
            }
        } catch (error) {
            console.error('Failed to download update:', error);
        }
    };

    const handleInstallUpdate = async () => {
        try {
            const result = await window.electronAPI.invoke(UPDATE_IPC_CHANNELS.INSTALL_UPDATE);
            if (!result.success) {
                console.error('Installation failed:', result.error);
            }
        } catch (error) {
            console.error('Failed to install update:', error);
        }
    };

    const handleDismiss = () => {
        setShowModal(false);
        window.electronAPI.invoke(UPDATE_IPC_CHANNELS.DISMISS_UPDATE);
    };

    const formatBytes = (bytes: number): string => {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    const formatSpeed = (bytesPerSecond: number): string => {
        return `${formatBytes(bytesPerSecond)}/s`;
    };

    // Render update available modal
    const renderUpdateAvailableModal = () => (
        <EnhancedModal
            isOpen={showModal && updateStatus.state === 'available'}
            onClose={handleDismiss}
            title="Update Available"
            size="md"
        >
            <div className="space-y-4">
                <div>
                    <h3 className="text-lg font-semibold text-white">
                        MindStream Glass {updateInfo?.version}
                    </h3>
                    {updateInfo?.releaseDate && (
                        <p className="text-sm text-gray-300">
                            Released: {new Date(updateInfo.releaseDate).toLocaleDateString()}
                        </p>
                    )}
                </div>

                {updateInfo?.releaseNotes && (
                    <div className="max-h-32 overflow-y-auto">
                        <h4 className="font-medium text-white mb-2">Release Notes:</h4>
                        <div className="text-sm text-gray-300 whitespace-pre-wrap">
                            {updateInfo.releaseNotes}
                        </div>
                    </div>
                )}

                <div className="flex space-x-3">
                    <EnhancedButton
                        onClick={handleDownloadUpdate}
                        variant="primary"
                        className="flex-1"
                    >
                        Download Update
                    </EnhancedButton>
                    <EnhancedButton
                        onClick={handleDismiss}
                        variant="secondary"
                        className="flex-1"
                    >
                        Later
                    </EnhancedButton>
                </div>
            </div>
        </EnhancedModal>
    );

    // Render download progress modal
    const renderDownloadProgressModal = () => (
        <EnhancedModal
            isOpen={showModal && updateStatus.state === 'downloading'}
            onClose={() => {}} // Can't close during download
            title="Downloading Update"
            size="md"
        >
            <div className="space-y-4">
                <div>
                    <h3 className="text-lg font-semibold text-white">
                        Downloading MindStream Glass {updateStatus.version}
                    </h3>
                </div>

                {downloadProgress && (
                    <div className="space-y-2">
                        <div className="flex justify-between text-sm text-gray-300">
                            <span>Progress: {Math.round(downloadProgress.percent)}%</span>
                            <span>{formatSpeed(downloadProgress.bytesPerSecond)}</span>
                        </div>
                        
                        <div className="w-full bg-gray-700 rounded-full h-2">
                            <div 
                                className="bg-blue-500 h-2 rounded-full transition-all duration-300"
                                style={{ width: `${downloadProgress.percent}%` }}
                            />
                        </div>
                        
                        <div className="flex justify-between text-xs text-gray-400">
                            <span>{formatBytes(downloadProgress.transferred)}</span>
                            <span>{formatBytes(downloadProgress.total)}</span>
                        </div>
                    </div>
                )}

                <p className="text-sm text-gray-300">
                    Please wait while the update is being downloaded...
                </p>
            </div>
        </EnhancedModal>
    );

    // Render install ready modal
    const renderInstallReadyModal = () => (
        <EnhancedModal
            isOpen={showModal && updateStatus.state === 'downloaded'}
            onClose={handleDismiss}
            title="Update Ready"
            size="md"
        >
            <div className="space-y-4">
                <div>
                    <h3 className="text-lg font-semibold text-white">
                        MindStream Glass {updateStatus.version} is ready to install
                    </h3>
                    <p className="text-sm text-gray-300 mt-1">
                        The application will restart to complete the installation.
                    </p>
                </div>

                <div className="flex space-x-3">
                    <EnhancedButton
                        onClick={handleInstallUpdate}
                        variant="primary"
                        className="flex-1"
                    >
                        Restart & Install
                    </EnhancedButton>
                    <EnhancedButton
                        onClick={handleDismiss}
                        variant="secondary"
                        className="flex-1"
                    >
                        Install Later
                    </EnhancedButton>
                </div>
            </div>
        </EnhancedModal>
    );

    // Render status indicator
    const renderStatusIndicator = () => {
        if (updateStatus.state === 'idle' || updateStatus.state === 'checking') {
            return null;
        }

        let statusText = '';
        let statusColor = '';

        switch (updateStatus.state) {
            case 'available':
                statusText = 'Update available';
                statusColor = 'text-blue-400';
                break;
            case 'downloading':
                statusText = downloadProgress ? 
                    `Downloading... ${Math.round(downloadProgress.percent)}%` : 
                    'Downloading...';
                statusColor = 'text-yellow-400';
                break;
            case 'downloaded':
                statusText = 'Update ready to install';
                statusColor = 'text-green-400';
                break;
            case 'error':
                statusText = 'Update error';
                statusColor = 'text-red-400';
                break;
        }

        return (
            <EnhancedCard className={`${className} cursor-pointer`} onClick={() => setShowModal(true)}>
                <div className="flex items-center justify-between p-3">
                    <div className="flex items-center space-x-2">
                        <div className={`w-2 h-2 rounded-full ${statusColor.replace('text-', 'bg-')}`} />
                        <span className={`text-sm ${statusColor}`}>{statusText}</span>
                    </div>
                    {updateStatus.version && (
                        <span className="text-xs text-gray-400">v{updateStatus.version}</span>
                    )}
                </div>
            </EnhancedCard>
        );
    };

    return (
        <>
            {/* Status indicator */}
            {renderStatusIndicator()}

            {/* Check for updates button (when idle) */}
            {updateStatus.state === 'idle' && (
                <EnhancedButton
                    onClick={handleCheckForUpdates}
                    variant="secondary"
                    size="sm"
                    disabled={isChecking}
                    className={className}
                >
                    {isChecking ? 'Checking...' : 'Check for Updates'}
                </EnhancedButton>
            )}

            {/* Modals */}
            {renderUpdateAvailableModal()}
            {renderDownloadProgressModal()}
            {renderInstallReadyModal()}
        </>
    );
};

export default UpdateNotification;