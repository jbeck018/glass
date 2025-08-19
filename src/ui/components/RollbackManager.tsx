import React, { useState, useEffect } from 'react';
import { UpdateStatus } from '../../features/common/services/updateService';
import { UPDATE_IPC_CHANNELS } from '../../bridge/updateBridge';
import { EnhancedCard } from './EnhancedCard';
import { EnhancedButton } from './EnhancedButton';
import { EnhancedModal } from './EnhancedModal';

interface RollbackInfo {
    version: string;
    installDate: Date;
    backupPath: string;
}

interface RollbackManagerProps {
    className?: string;
}

/**
 * Rollback Manager Component
 * Handles version rollback functionality with safety checks
 */
export const RollbackManager: React.FC<RollbackManagerProps> = ({ className = '' }) => {
    const [rollbackInfo, setRollbackInfo] = useState<RollbackInfo | null>(null);
    const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({ state: 'idle' });
    const [showConfirmModal, setShowConfirmModal] = useState(false);
    const [isRollingBack, setIsRollingBack] = useState(false);
    const [currentVersion, setCurrentVersion] = useState<string>('');

    useEffect(() => {
        loadRollbackInfo();
        loadCurrentStatus();
        getCurrentVersion();
    }, []);

    const loadRollbackInfo = async () => {
        try {
            // This would need to be implemented in the update service
            // For now, we'll simulate the data structure
            const info = await window.electronAPI.invoke('get-rollback-info');
            setRollbackInfo(info);
        } catch (error) {
            console.error('Failed to load rollback info:', error);
        }
    };

    const loadCurrentStatus = async () => {
        try {
            const status = await window.electronAPI.invoke(UPDATE_IPC_CHANNELS.GET_UPDATE_STATUS);
            setUpdateStatus(status);
        } catch (error) {
            console.error('Failed to load update status:', error);
        }
    };

    const getCurrentVersion = () => {
        // This would typically come from the main process
        // For now, we'll use a placeholder
        setCurrentVersion('0.2.4');
    };

    const handleRollbackRequest = () => {
        setShowConfirmModal(true);
    };

    const handleConfirmRollback = async () => {
        setIsRollingBack(true);
        setShowConfirmModal(false);

        try {
            const result = await window.electronAPI.invoke(UPDATE_IPC_CHANNELS.ROLLBACK_UPDATE);
            
            if (!result.success) {
                console.error('Rollback failed:', result.error);
                // Show error notification
            }
        } catch (error) {
            console.error('Failed to initiate rollback:', error);
        } finally {
            setIsRollingBack(false);
        }
    };

    const handleCancelRollback = () => {
        setShowConfirmModal(false);
    };

    const formatDate = (date: string | Date): string => {
        const d = typeof date === 'string' ? new Date(date) : date;
        return d.toLocaleDateString() + ' at ' + d.toLocaleTimeString();
    };

    const canRollback = (): boolean => {
        return updateStatus.canRollback && rollbackInfo !== null && !isRollingBack;
    };

    const renderRollbackAvailable = () => (
        <EnhancedCard className="p-6 border-yellow-500/20 bg-yellow-500/5">
            <div className="flex items-start space-x-4">
                <div className="flex-shrink-0">
                    <div className="w-8 h-8 bg-yellow-500/20 rounded-lg flex items-center justify-center">
                        <svg className="w-5 h-5 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                        </svg>
                    </div>
                </div>
                
                <div className="flex-1">
                    <h3 className="text-lg font-semibold text-white mb-2">
                        Rollback Available
                    </h3>
                    
                    <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                            <span className="text-gray-300">Current version:</span>
                            <span className="text-white font-mono">{currentVersion}</span>
                        </div>
                        
                        {rollbackInfo && (
                            <>
                                <div className="flex justify-between">
                                    <span className="text-gray-300">Previous version:</span>
                                    <span className="text-white font-mono">{rollbackInfo.version}</span>
                                </div>
                                
                                <div className="flex justify-between">
                                    <span className="text-gray-300">Backup created:</span>
                                    <span className="text-white">{formatDate(rollbackInfo.installDate)}</span>
                                </div>
                            </>
                        )}
                    </div>
                    
                    <p className="text-gray-400 mt-3 text-sm">
                        If you're experiencing issues with the current version, you can rollback to the previous version.
                        This will restart the application and restore the previous version.
                    </p>
                </div>
            </div>
            
            <div className="mt-6 flex space-x-3">
                <EnhancedButton
                    onClick={handleRollbackRequest}
                    variant="primary"
                    disabled={!canRollback()}
                >
                    {isRollingBack ? 'Rolling back...' : 'Rollback to Previous Version'}
                </EnhancedButton>
            </div>
        </EnhancedCard>
    );

    const renderNoRollbackAvailable = () => (
        <EnhancedCard className="p-6 border-gray-600/20">
            <div className="flex items-center space-x-4">
                <div className="flex-shrink-0">
                    <div className="w-8 h-8 bg-gray-600/20 rounded-lg flex items-center justify-center">
                        <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                    </div>
                </div>
                
                <div className="flex-1">
                    <h3 className="text-lg font-semibold text-white mb-2">
                        No Rollback Available
                    </h3>
                    
                    <p className="text-gray-400 text-sm">
                        No previous version backup is available for rollback. Rollback functionality will be available after your next update.
                    </p>
                </div>
            </div>
        </EnhancedCard>
    );

    const renderConfirmationModal = () => (
        <EnhancedModal
            isOpen={showConfirmModal}
            onClose={handleCancelRollback}
            title="Confirm Rollback"
            size="md"
        >
            <div className="space-y-4">
                <div className="flex items-start space-x-3">
                    <div className="flex-shrink-0 mt-1">
                        <svg className="w-6 h-6 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                        </svg>
                    </div>
                    
                    <div className="flex-1">
                        <h3 className="text-lg font-semibold text-white mb-2">
                            Are you sure you want to rollback?
                        </h3>
                        
                        <div className="space-y-3 text-sm">
                            <div className="bg-gray-800 rounded-lg p-3 space-y-2">
                                <div className="flex justify-between">
                                    <span className="text-gray-300">From:</span>
                                    <span className="text-white font-mono">{currentVersion}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-gray-300">To:</span>
                                    <span className="text-white font-mono">{rollbackInfo?.version || 'Unknown'}</span>
                                </div>
                            </div>
                            
                            <div className="text-yellow-200 bg-yellow-500/10 rounded-lg p-3">
                                <p className="font-medium mb-1">Important:</p>
                                <ul className="list-disc list-inside space-y-1 text-sm">
                                    <li>The application will restart automatically</li>
                                    <li>Any data created with the current version may be incompatible</li>
                                    <li>You may lose access to newer features</li>
                                    <li>This action cannot be undone easily</li>
                                </ul>
                            </div>
                        </div>
                    </div>
                </div>
                
                <div className="flex space-x-3 mt-6">
                    <EnhancedButton
                        onClick={handleConfirmRollback}
                        variant="primary"
                        className="flex-1 bg-yellow-600 hover:bg-yellow-700"
                    >
                        Yes, Rollback Now
                    </EnhancedButton>
                    <EnhancedButton
                        onClick={handleCancelRollback}
                        variant="secondary"
                        className="flex-1"
                    >
                        Cancel
                    </EnhancedButton>
                </div>
            </div>
        </EnhancedModal>
    );

    return (
        <div className={`${className} space-y-6`}>
            <div>
                <h2 className="text-xl font-semibold text-white mb-2">Version Rollback</h2>
                <p className="text-gray-400 text-sm">
                    Manage version rollbacks to recover from problematic updates.
                </p>
            </div>

            {canRollback() ? renderRollbackAvailable() : renderNoRollbackAvailable()}

            {/* Additional Information */}
            <EnhancedCard className="p-6 bg-blue-500/5 border-blue-500/20">
                <h3 className="text-lg font-semibold text-white mb-3">How Rollback Works</h3>
                
                <div className="space-y-3 text-sm text-gray-300">
                    <div className="flex items-start space-x-3">
                        <div className="flex-shrink-0 w-6 h-6 bg-blue-500/20 rounded-full flex items-center justify-center mt-0.5">
                            <span className="text-blue-400 text-xs font-bold">1</span>
                        </div>
                        <p>Before each update, a backup of the current version is automatically created</p>
                    </div>
                    
                    <div className="flex items-start space-x-3">
                        <div className="flex-shrink-0 w-6 h-6 bg-blue-500/20 rounded-full flex items-center justify-center mt-0.5">
                            <span className="text-blue-400 text-xs font-bold">2</span>
                        </div>
                        <p>If you experience issues, you can rollback to restore the previous working version</p>
                    </div>
                    
                    <div className="flex items-start space-x-3">
                        <div className="flex-shrink-0 w-6 h-6 bg-blue-500/20 rounded-full flex items-center justify-center mt-0.5">
                            <span className="text-blue-400 text-xs font-bold">3</span>
                        </div>
                        <p>The rollback process restarts the application with the previous version</p>
                    </div>
                </div>
            </EnhancedCard>

            {renderConfirmationModal()}
        </div>
    );
};

export default RollbackManager;