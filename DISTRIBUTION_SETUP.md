# MindStream Glass Distribution Setup

This document describes the complete distribution setup for MindStream Glass, including packaging, code signing, auto-updates, and release automation.

## Overview

The distribution pipeline supports:
- **Cross-platform builds**: macOS (Intel + Apple Silicon), Windows (x64), Linux (x64)
- **Code signing**: macOS notarization, Windows Authenticode
- **Auto-updates**: GitHub Releases with differential downloads
- **Automated releases**: GitHub Actions with semantic versioning
- **Multiple installers**: DMG, PKG, NSIS, MSI, AppImage, DEB, RPM

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Setup Code Signing (Optional)

For production releases with code signing:

```bash
npm run codesign:setup
```

This creates certificate directories and environment templates.

### 3. Build for Current Platform

```bash
# Build without packaging
npm run build:all

# Package for current platform
npm run package

# Create distribution files
npm run dist
```

### 4. Create a Release

```bash
# Check current status
npm run release:status

# Create patch release (0.0.1 -> 0.0.2)
npm run release:patch

# Create minor release (0.1.0 -> 0.2.0)  
npm run release:minor

# Create major release (1.0.0 -> 2.0.0)
npm run release:major

# Dry run (see what would happen)
npm run release:dry
```

## Configuration Files

### Electron Builder Configuration

**File**: `electron-builder.config.js`

Main configuration for packaging and distribution:

- **Platform targets**: DMG, ZIP (macOS), NSIS, MSI (Windows), AppImage, DEB, RPM (Linux)
- **Code signing**: Automatic certificate handling
- **Auto-updater**: GitHub Releases integration
- **File inclusion**: Optimized file patterns for smaller builds
- **Compression**: Maximum compression for smaller downloads

### GitHub Actions Workflows

**Release Pipeline**: `.github/workflows/release.yml`
- Triggered by git tags or manual dispatch
- Cross-platform matrix builds
- Automatic code signing and notarization
- GitHub Releases creation with assets

**CI Pipeline**: `.github/workflows/ci.yml`
- Pull request validation
- Cross-platform testing
- Build verification without signing

**Changelog**: `.github/workflows/changelog.yml` 
- Automatic changelog generation
- Commit message validation
- Version bump suggestions

### Code Signing Configuration

**Setup Script**: `scripts/codesign-setup.js`

Handles certificate management and validation:

```bash
# Initialize certificate directories
node scripts/codesign-setup.js init

# Check current configuration
node scripts/codesign-setup.js check

# Validate certificates
node scripts/codesign-setup.js validate

# Generate GitHub secrets commands
node scripts/codesign-setup.js github
```

## Code Signing Setup

### macOS Code Signing

1. **Get Developer ID Certificate**:
   - Log into Apple Developer Account
   - Go to Certificates, Identifiers & Profiles
   - Create "Developer ID Application" certificate
   - Download and export as .p12 file

2. **Set Environment Variables**:
   ```bash
   export APPLE_ID="your-apple-id@example.com"
   export APPLE_APP_SPECIFIC_PASSWORD="your-app-specific-password"
   export APPLE_TEAM_ID="YOUR10DIGITTEAMID"
   export CSC_LINK="./certificates/macos-certificate.p12"
   export CSC_KEY_PASSWORD="your-certificate-password"
   ```

3. **For GitHub Actions**, encode certificate as base64:
   ```bash
   cat certificates/macos-certificate.p12 | base64 | gh secret set CSC_LINK --body-file -
   ```

### Windows Code Signing

1. **Get Code Signing Certificate**:
   - Purchase from trusted CA (DigiCert, Sectigo, etc.)
   - Download as .p12 or .pfx file with private key

2. **Set Environment Variables**:
   ```bash
   export WIN_CSC_LINK="./certificates/windows-certificate.p12"
   export WIN_CSC_KEY_PASSWORD="your-certificate-password"
   ```

3. **For GitHub Actions**:
   ```bash
   cat certificates/windows-certificate.p12 | base64 | gh secret set WIN_CSC_LINK --body-file -
   ```

### GitHub Secrets

Set these repository secrets for automated builds:

```bash
gh secret set APPLE_ID --body "your-apple-id@example.com"
gh secret set APPLE_APP_SPECIFIC_PASSWORD --body "your-app-specific-password"
gh secret set APPLE_TEAM_ID --body "YOUR10DIGITTEAMID"
gh secret set CSC_LINK --body "base64-encoded-macos-certificate"
gh secret set CSC_KEY_PASSWORD --body "macos-certificate-password"
gh secret set WIN_CSC_LINK --body "base64-encoded-windows-certificate"
gh secret set WIN_CSC_KEY_PASSWORD --body "windows-certificate-password"
```

## Auto-Updater

### Configuration

**Service**: `src/features/common/services/autoUpdaterService.js`

Features:
- Automatic update checking (6-hour interval)
- User-controlled download and installation
- Progress notifications
- Differential downloads for smaller updates
- Rollback support

### Usage in Main Process

```javascript
const AutoUpdaterService = require('./src/features/common/services/autoUpdaterService');

app.whenReady().then(() => {
  const autoUpdater = new AutoUpdaterService();
  autoUpdater.handleIPC(ipcMain);
  autoUpdater.startAutoCheck();
});
```

### Usage in Renderer

```javascript
// Check for updates manually
const hasUpdate = await window.electronAPI.invoke('auto-updater:check-for-updates');

// Download available update
await window.electronAPI.invoke('auto-updater:download-update');

// Install and restart
await window.electronAPI.invoke('auto-updater:quit-and-install');

// Get current status
const status = await window.electronAPI.invoke('auto-updater:get-status');
```

## Release Process

### Automated Release (Recommended)

1. **Commit changes** using conventional commit format:
   ```bash
   git commit -m "feat: add new feature"
   git commit -m "fix: resolve bug"
   git commit -m "docs: update documentation"
   ```

2. **Create release**:
   ```bash
   npm run release:patch  # or minor/major
   ```

3. **GitHub Actions** automatically:
   - Builds for all platforms
   - Signs and notarizes applications
   - Creates GitHub release
   - Uploads distribution files

### Manual Release

1. **Update version** in package.json files
2. **Generate changelog**:
   ```bash
   npx conventional-changelog -p angular -i CHANGELOG.md -s
   ```
3. **Create git tag**:
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
4. **GitHub Actions** will trigger automatically

### Release Types

- **patch**: Bug fixes (1.0.0 -> 1.0.1)
- **minor**: New features (1.0.0 -> 1.1.0)
- **major**: Breaking changes (1.0.0 -> 2.0.0)
- **prerelease**: Pre-release versions (1.0.0 -> 1.0.1-alpha.0)

## Platform-Specific Notes

### macOS

- **Universal builds**: Supports both Intel and Apple Silicon
- **Notarization**: Required for Gatekeeper compatibility
- **DMG**: Customized with background image and layout
- **App Store**: Not currently configured (enterprise distribution)

### Windows

- **NSIS installer**: Full-featured installer with custom branding
- **MSI package**: Alternative enterprise-friendly format
- **Portable**: ZIP package for no-install usage
- **Auto-updater**: Supports background downloads

### Linux

- **AppImage**: Universal portable format
- **DEB**: Debian/Ubuntu package manager
- **RPM**: RedHat/SUSE package manager
- **TAR.GZ**: Generic archive format

## Troubleshooting

### Build Issues

1. **Native dependencies**: Ensure all platforms have required build tools
2. **Memory**: Increase Node.js memory for large builds: `--max-old-space-size=8192`
3. **Clean build**: Remove `dist/` and `node_modules/` directories

### Code Signing Issues

1. **Certificate validation**: Run `npm run codesign:check`
2. **Keychain access**: Ensure certificates are in correct keychain
3. **Permissions**: Check certificate has correct code signing permissions

### Auto-Updater Issues

1. **GitHub token**: Ensure `GITHUB_TOKEN` has release permissions
2. **Release format**: Verify release follows expected naming convention
3. **Network**: Check firewall/proxy settings for update server access

## Advanced Configuration

### Custom Update Server

Set environment variable to use custom update server:

```bash
export AUTO_UPDATE_SERVER="https://your-update-server.com"
```

### Build Optimization

Modify `electron-builder.config.js` for custom optimization:

- **File exclusions**: Add patterns to reduce bundle size
- **Compression**: Adjust compression level vs build time
- **Target architectures**: Enable/disable specific architectures

### CI/CD Integration

The setup supports integration with other CI/CD systems:

- **GitLab CI**: Adapt GitHub Actions workflows
- **Jenkins**: Use provided scripts in Jenkins pipelines
- **Custom**: Use release scripts directly

## Security

### Certificate Security

- **Never commit certificates** to version control
- **Use environment variables** for sensitive data
- **Rotate certificates** before expiration
- **Secure storage** for production certificates

### Build Security

- **Dependency scanning**: Run `npm audit` regularly
- **Code signing verification**: Verify signatures after build
- **Release validation**: Test releases before public distribution

## Support

- **Documentation**: Check README.md and inline code comments
- **Issues**: GitHub Issues for bug reports and feature requests
- **Discussions**: GitHub Discussions for questions and help
- **Security**: Contact maintainers for security issues