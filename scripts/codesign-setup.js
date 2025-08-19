#!/usr/bin/env node

/**
 * Code Signing Setup Script for MindStream Glass
 * Handles both macOS and Windows code signing configuration
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class CodeSignSetup {
  constructor() {
    this.requiredEnvVars = {
      mac: [
        'APPLE_ID',
        'APPLE_APP_SPECIFIC_PASSWORD',
        'APPLE_TEAM_ID',
        'CSC_LINK', // Certificate file path or base64
        'CSC_KEY_PASSWORD'
      ],
      win: [
        'WIN_CSC_LINK', // Certificate file path or base64
        'WIN_CSC_KEY_PASSWORD'
      ]
    };
  }

  /**
   * Check if code signing is properly configured
   */
  checkConfiguration(platform = 'all') {
    console.log(`🔍 Checking code signing configuration for ${platform}...`);
    
    const results = {};
    
    if (platform === 'all' || platform === 'mac') {
      results.mac = this.checkMacConfiguration();
    }
    
    if (platform === 'all' || platform === 'win') {
      results.win = this.checkWindowsConfiguration();
    }
    
    return results;
  }

  checkMacConfiguration() {
    const missing = [];
    const present = [];
    
    this.requiredEnvVars.mac.forEach(envVar => {
      if (process.env[envVar]) {
        present.push(envVar);
      } else {
        missing.push(envVar);
      }
    });
    
    return {
      configured: missing.length === 0,
      missing,
      present,
      certificates: this.checkMacCertificates()
    };
  }

  checkWindowsConfiguration() {
    const missing = [];
    const present = [];
    
    this.requiredEnvVars.win.forEach(envVar => {
      if (process.env[envVar]) {
        present.push(envVar);
      } else {
        missing.push(envVar);
      }
    });
    
    return {
      configured: missing.length === 0,
      missing,
      present,
      certificates: this.checkWindowsCertificates()
    };
  }

  checkMacCertificates() {
    const cscLink = process.env.CSC_LINK;
    if (!cscLink) return { valid: false, reason: 'CSC_LINK not set' };
    
    // Check if it's a file path or base64 content
    if (cscLink.startsWith('/') || cscLink.startsWith('./')) {
      // File path
      if (fs.existsSync(cscLink)) {
        return { valid: true, type: 'file', path: cscLink };
      } else {
        return { valid: false, reason: `Certificate file not found: ${cscLink}` };
      }
    } else {
      // Assume base64 content
      try {
        const buffer = Buffer.from(cscLink, 'base64');
        return { valid: true, type: 'base64', size: buffer.length };
      } catch (error) {
        return { valid: false, reason: 'Invalid base64 certificate content' };
      }
    }
  }

  checkWindowsCertificates() {
    const cscLink = process.env.WIN_CSC_LINK;
    if (!cscLink) return { valid: false, reason: 'WIN_CSC_LINK not set' };
    
    if (cscLink.startsWith('/') || cscLink.startsWith('./')) {
      if (fs.existsSync(cscLink)) {
        return { valid: true, type: 'file', path: cscLink };
      } else {
        return { valid: false, reason: `Certificate file not found: ${cscLink}` };
      }
    } else {
      try {
        const buffer = Buffer.from(cscLink, 'base64');
        return { valid: true, type: 'base64', size: buffer.length };
      } catch (error) {
        return { valid: false, reason: 'Invalid base64 certificate content' };
      }
    }
  }

  /**
   * Generate environment template for CI/CD
   */
  generateEnvTemplate() {
    const template = `# Code Signing Environment Variables for MindStream Glass
# Copy this file to .env and fill in your actual values

# =====================================
# macOS Code Signing & Notarization
# =====================================

# Apple Developer Account
APPLE_ID=your-apple-id@example.com
APPLE_APP_SPECIFIC_PASSWORD=your-app-specific-password
APPLE_TEAM_ID=YOUR10DIGITTEAMID

# macOS Certificate (Developer ID Application)
# Option 1: File path to .p12 certificate
CSC_LINK=./certificates/macos-certificate.p12
# Option 2: Base64 encoded certificate content
# CSC_LINK=MIIB...base64content...==

# Certificate password
CSC_KEY_PASSWORD=your-certificate-password

# =====================================
# Windows Code Signing
# =====================================

# Windows Certificate
# Option 1: File path to .p12/.pfx certificate
WIN_CSC_LINK=./certificates/windows-certificate.p12
# Option 2: Base64 encoded certificate content
# WIN_CSC_LINK=MIIB...base64content...==

# Certificate password
WIN_CSC_KEY_PASSWORD=your-windows-certificate-password

# =====================================
# GitHub Actions Secrets
# =====================================
# When setting up GitHub Actions, add these as repository secrets:
# - APPLE_ID
# - APPLE_APP_SPECIFIC_PASSWORD
# - APPLE_TEAM_ID
# - CSC_LINK (base64 encoded certificate)
# - CSC_KEY_PASSWORD
# - WIN_CSC_LINK (base64 encoded certificate)
# - WIN_CSC_KEY_PASSWORD

# =====================================
# Optional: Advanced Configuration
# =====================================

# Skip notarization (for testing)
# SKIP_NOTARIZATION=true

# Skip code signing entirely (for testing)
# SKIP_CODE_SIGNING=true

# Custom keychain name (macOS)
# CSC_KEYCHAIN=login

# Timestamp server URL (Windows)
# WIN_CSC_TIMESTAMP_URL=http://timestamp.digicert.com
`;

    fs.writeFileSync('.env.template', template);
    console.log('✅ Environment template created: .env.template');
  }

  /**
   * Setup certificates directory
   */
  setupCertificatesDirectory() {
    const certDir = path.join(process.cwd(), 'certificates');
    
    if (!fs.existsSync(certDir)) {
      fs.mkdirSync(certDir, { recursive: true });
    }
    
    // Create .gitignore for certificates directory
    const gitignoreContent = `# Certificate files - DO NOT COMMIT TO VERSION CONTROL
*.p12
*.pfx
*.cer
*.crt
*.key
*.pem

# Keep this file to track the directory structure
!.gitkeep
`;
    
    fs.writeFileSync(path.join(certDir, '.gitignore'), gitignoreContent);
    fs.writeFileSync(path.join(certDir, '.gitkeep'), '');
    
    // Create README for certificates
    const readmeContent = `# Certificates Directory

This directory should contain your code signing certificates:

## macOS Certificates
- \`macos-certificate.p12\` - Developer ID Application certificate from Apple Developer Account

## Windows Certificates
- \`windows-certificate.p12\` or \`windows-certificate.pfx\` - Code signing certificate from CA

## Security Notes
- **NEVER** commit certificate files to version control
- Use environment variables or secure storage for CI/CD
- Certificate files are automatically ignored by Git
- For GitHub Actions, encode certificates as base64 and store as secrets

## Getting Certificates

### macOS
1. Log into Apple Developer Account
2. Go to Certificates, Identifiers & Profiles
3. Create/download "Developer ID Application" certificate
4. Export as .p12 file with password

### Windows
1. Purchase code signing certificate from trusted CA (DigiCert, Sectigo, etc.)
2. Download certificate as .p12 or .pfx file
3. Ensure it includes the private key
`;

    fs.writeFileSync(path.join(certDir, 'README.md'), readmeContent);
    
    console.log(`✅ Certificates directory setup complete: ${certDir}`);
  }

  /**
   * Validate certificate files
   */
  async validateCertificates() {
    console.log('🔍 Validating certificate files...');
    
    const macCert = this.checkMacCertificates();
    const winCert = this.checkWindowsCertificates();
    
    console.log('macOS Certificate:', macCert);
    console.log('Windows Certificate:', winCert);
    
    return {
      mac: macCert.valid,
      win: winCert.valid
    };
  }

  /**
   * Generate GitHub Actions secrets commands
   */
  generateGitHubSecretsCommands() {
    console.log('\n📋 GitHub Actions Secrets Setup Commands:');
    console.log('Run these commands to set up secrets for automated builds:\n');
    
    const secrets = [
      'APPLE_ID',
      'APPLE_APP_SPECIFIC_PASSWORD', 
      'APPLE_TEAM_ID',
      'CSC_LINK',
      'CSC_KEY_PASSWORD',
      'WIN_CSC_LINK',
      'WIN_CSC_KEY_PASSWORD'
    ];
    
    secrets.forEach(secret => {
      console.log(`gh secret set ${secret} --body "YOUR_${secret}_VALUE"`);
    });
    
    console.log('\n💡 For certificate files, encode them as base64:');
    console.log('cat certificates/macos-certificate.p12 | base64 | gh secret set CSC_LINK --body-file -');
    console.log('cat certificates/windows-certificate.p12 | base64 | gh secret set WIN_CSC_LINK --body-file -');
  }

  /**
   * Run the setup process
   */
  async run(command = 'check') {
    console.log('🚀 MindStream Glass Code Signing Setup\n');
    
    switch (command) {
      case 'check':
        const results = this.checkConfiguration();
        console.log('\n📊 Configuration Results:');
        console.log(JSON.stringify(results, null, 2));
        break;
        
      case 'init':
        this.setupCertificatesDirectory();
        this.generateEnvTemplate();
        break;
        
      case 'validate':
        await this.validateCertificates();
        break;
        
      case 'github':
        this.generateGitHubSecretsCommands();
        break;
        
      default:
        console.log('Available commands: check, init, validate, github');
    }
  }
}

// CLI execution
if (require.main === module) {
  const command = process.argv[2] || 'check';
  const setup = new CodeSignSetup();
  setup.run(command).catch(console.error);
}

module.exports = CodeSignSetup;