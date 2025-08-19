# Auto-Updates System Documentation

The MindStream Glass application includes a comprehensive auto-update system built with `electron-updater`. This document covers the architecture, configuration, and usage of the update system.

## Architecture Overview

The auto-update system consists of several components:

### Core Components

1. **UpdateService** (`src/features/common/services/updateService.ts`)
   - Main service that manages update logic
   - Handles update checking, downloading, and installation
   - Manages update channels and configuration
   - Implements rollback functionality

2. **UpdateBridge** (`src/bridge/updateBridge.ts`)
   - IPC communication layer between main and renderer processes
   - Provides type-safe channels for update operations
   - Handles event broadcasting to UI components

3. **UI Components** (`src/ui/components/`)
   - `UpdateNotification.tsx` - Shows update availability and progress
   - `UpdateSettings.tsx` - Allows users to configure update preferences
   - `RollbackManager.tsx` - Manages version rollbacks

### Data Flow

```
Main Process (UpdateService) <-> UpdateBridge <-> Renderer Process (UI Components)
                 ^
                 |
        electron-updater <-> GitHub Releases
```

## Update Channels

The system supports three update channels:

- **Stable** (`stable`): Production releases, most stable
- **Beta** (`beta`): Pre-release versions with new features
- **Alpha** (`alpha`): Development versions, experimental

### Channel Configuration

```typescript
interface UpdateConfiguration {
    channel: UpdateChannel;           // 'stable' | 'beta' | 'alpha'
    autoCheck: boolean;              // Auto-check for updates
    autoDownload: boolean;           // Auto-download updates
    autoInstall: boolean;            // Auto-install on app quit
    checkInterval: number;           // Check interval in hours
    allowPrerelease: boolean;        // Include pre-release versions
    rollbackEnabled: boolean;        // Enable rollback capability
}
```

## Features

### 1. Automatic Update Checking
- Configurable check intervals (1 hour to 1 week)
- Manual check capability
- Respects user preferences

### 2. Progressive Download
- Shows download progress with percentage and speed
- Non-blocking downloads
- Differential updates for efficiency

### 3. Smart Installation
- Option to install immediately or on next startup
- Graceful application restart
- Preserves user data and settings

### 4. Rollback Support
- Automatic backup creation before updates
- One-click rollback to previous version
- Safety confirmations to prevent accidental rollbacks

### 5. User Interface
- Native notifications for update availability
- In-app progress indicators
- Comprehensive settings panel
- Error handling with user-friendly messages

## Configuration

### Environment Variables

For production builds and code signing:

```bash
# macOS Code Signing
CSC_LINK=path/to/certificate.p12
CSC_KEY_PASSWORD=certificate_password
APPLE_ID=your@apple.id
APPLE_APP_SPECIFIC_PASSWORD=app_specific_password

# GitHub Releases
GH_TOKEN=github_personal_access_token
```

### Electron Builder Configuration

The `electron-builder.yml` file includes:

```yaml
publish:
    provider: github
    owner: mindstream-ai
    repo: glass
    releaseType: draft
    publishAutoUpdate: true

updater:
    differentialDownloads: true
    checkIntervalHours: 6
    allowDowngrade: false
```

## Usage

### For Users

1. **Checking for Updates**
   - Manual check via "Check for Updates" button
   - Automatic checks based on configured interval

2. **Installing Updates**
   - Choose "Download Now" when update is available
   - Monitor progress in the notification area
   - Choose "Restart & Install" when ready

3. **Configuring Updates**
   - Access update settings in the application preferences
   - Change update channel (Stable/Beta/Alpha)
   - Configure automatic behaviors
   - Enable/disable rollback functionality

4. **Rolling Back**
   - Access rollback manager if issues occur after update
   - Confirm rollback operation
   - Application automatically restarts with previous version

### For Developers

#### Publishing Updates

1. **Stable Release**
   ```bash
   npm run publish
   ```

2. **Beta Release**
   ```bash
   npm run publish:beta
   ```

3. **Alpha Release**
   ```bash
   npm run publish:alpha
   ```

#### Testing Updates

1. **Local Testing**
   ```bash
   # Start the app with update checking disabled
   NODE_ENV=development npm start
   ```

2. **Update Service Testing**
   ```typescript
   // Test update checking
   const updateInfo = await updateService.checkForUpdates(true);
   
   // Test configuration changes
   await updateService.updateConfiguration({
       channel: 'beta',
       autoDownload: true
   });
   ```

## IPC Channels

### Commands (Renderer → Main)
- `update:check-for-updates` - Check for available updates
- `update:download-update` - Download available update
- `update:install-update` - Install downloaded update
- `update:get-status` - Get current update status
- `update:get-config` - Get update configuration
- `update:update-config` - Update configuration
- `update:rollback` - Rollback to previous version
- `update:get-channels` - Get available update channels
- `update:open-release-notes` - Open release notes
- `update:dismiss-update` - Dismiss update notification

### Events (Main → Renderer)
- `update:status-changed` - Update status changed
- `update:available` - Update is available
- `update:downloaded` - Update download completed
- `update:download-progress` - Download progress
- `update:config-changed` - Configuration changed
- `update:error` - Update error occurred

## Error Handling

The system includes comprehensive error handling:

1. **Network Errors**: Gracefully handles offline scenarios
2. **Download Failures**: Automatic retry mechanisms
3. **Installation Errors**: Rollback capability with user notification
4. **Configuration Errors**: Validation and fallback to defaults

## Security

### Code Signing
- macOS: Developer ID Application certificate required
- Windows: Code signing certificate recommended for trust

### Update Verification
- Signature verification for all downloads
- Checksum validation before installation
- Secure communication with GitHub Releases API

### Permissions
The application requires these permissions for updates:
- Network access for downloading updates
- File system access for installing updates
- Restart capability for applying updates

## Troubleshooting

### Common Issues

1. **Updates Not Checking**
   - Verify network connectivity
   - Check GitHub repository accessibility
   - Ensure proper configuration in electron-builder.yml

2. **Download Failures**
   - Check available disk space
   - Verify file permissions in temp directory
   - Review firewall/antivirus settings

3. **Installation Failures**
   - Ensure application is not running as administrator
   - Check for file locks by other processes
   - Verify code signing certificates

4. **Rollback Issues**
   - Confirm rollback is enabled in settings
   - Check availability of backup files
   - Verify sufficient disk space for restoration

### Debug Mode

Enable debug logging:

```typescript
// In updateService.ts
autoUpdater.logger = console;
```

### Log Files

Update logs are written to:
- macOS: `~/Library/Logs/MindStream Glass/`
- Windows: `%USERPROFILE%/AppData/Roaming/MindStream Glass/logs/`
- Linux: `~/.config/MindStream Glass/logs/`

## Best Practices

### For Users
1. Keep auto-updates enabled for security patches
2. Use stable channel for production work
3. Enable rollback for safety
4. Review release notes before updating

### For Developers
1. Test updates thoroughly before releasing
2. Use semantic versioning (semver)
3. Provide clear release notes
4. Monitor update adoption rates
5. Implement gradual rollouts for major versions

### For DevOps
1. Automate release process with CI/CD
2. Code sign all releases
3. Monitor update server availability
4. Implement rollback strategies for critical issues

## API Reference

### UpdateService Methods

```typescript
class UpdateService {
    // Check for updates
    checkForUpdates(manual?: boolean): Promise<UpdateInfo | null>
    
    // Download update
    downloadUpdate(): Promise<void>
    
    // Install update
    installUpdate(): Promise<void>
    
    // Configuration
    getConfiguration(): UpdateConfiguration
    updateConfiguration(config: Partial<UpdateConfiguration>): Promise<void>
    
    // Status
    getStatus(): UpdateStatus
    
    // Rollback
    rollbackToPreviousVersion(): Promise<void>
    
    // Utility
    getAvailableChannels(): ChannelOption[]
    openCurrentReleaseNotes(): void
}
```

### Update Events

```typescript
// Status change event
updateService.on('status-changed', (status: UpdateStatus) => {
    // Handle status change
});

// Update available event
updateService.on('update-available', (info: UpdateInfo) => {
    // Show notification to user
});

// Download progress event
updateService.on('download-progress', (progress: UpdateProgress) => {
    // Update progress UI
});
```

## Contributing

When contributing to the update system:

1. Follow TypeScript best practices
2. Add comprehensive error handling
3. Write unit tests for new features
4. Update documentation
5. Test across all supported platforms

## License

The auto-update system is part of MindStream Glass and follows the same license terms as the main application.