# MindStream Glass CI/CD Pipeline

This directory contains the comprehensive CI/CD pipeline configuration for MindStream Glass, designed to ensure code quality, security, and reliable automated releases.

## 📋 Overview

The CI/CD pipeline consists of several workflows that handle different aspects of development and deployment:

- **🔄 Continuous Integration** (`ci.yml`) - Runs on every push and PR
- **🚀 Release Pipeline** (`release.yml`) - Automated versioning and multi-platform builds
- **🛡️ Security Scanning** (`security.yml`) - Comprehensive security audits
- **✅ PR Validation** (`pr-validation.yml`) - Targeted validation for pull requests
- **📦 Dependency Management** (`dependabot.yml`) - Automated dependency updates

## 🔄 Continuous Integration Workflow

**Trigger:** Push to main/develop/feature branches, Pull Requests  
**File:** `.github/workflows/ci.yml`

### Jobs:
1. **Quality Checks** - TypeScript compilation, ESLint
2. **Unit Tests** - Fast feedback on core functionality
3. **Integration Tests** - Database and service integration
4. **Build Verification** - Ensures all components build successfully
5. **Test Coverage** - Generates coverage reports for PRs
6. **Security Scan** - Basic security checks
7. **Node.js Compatibility** - Tests against multiple Node versions

### Key Features:
- ⚡ Parallel job execution for speed
- 📊 Caching for dependencies and build outputs
- 🎯 Smart test execution based on changes
- 📈 Coverage reporting with Codecov integration

## 🚀 Release Pipeline

**Trigger:** Git tags (`v*.*.*`), Manual workflow dispatch  
**File:** `.github/workflows/release.yml`

### Multi-Platform Builds:
- **Windows** - x64 (exe, msi)
- **macOS** - x64 & ARM64 (dmg, pkg)
- **Linux** - x64 (AppImage, deb, rpm, tar.gz)

### Features:
- 🏷️ Automated version bumping
- 🔐 Code signing (macOS/Windows with proper certificates)
- 📝 Automatic release notes generation
- ✨ Checksum generation for all artifacts
- 🚨 Emergency rollback capability

### Required Secrets:
```
# macOS Code Signing
APPLE_ID=your-apple-id@email.com
APPLE_ID_PASSWORD=app-specific-password
APPLE_TEAM_ID=your-team-id
CSC_LINK=base64-encoded-certificate
CSC_KEY_PASSWORD=certificate-password

# Windows Code Signing
WIN_CSC_LINK=base64-encoded-certificate
WIN_CSC_KEY_PASSWORD=certificate-password
```

## 🛡️ Security Scanning

**Trigger:** Push to main/develop, PRs, Weekly schedule, Manual  
**File:** `.github/workflows/security.yml`

### Security Checks:
1. **Dependency Vulnerabilities** - npm audit across all packages
2. **Secret Detection** - TruffleHog & GitLeaks
3. **Code Analysis** - GitHub CodeQL
4. **SAST Scanning** - Semgrep security rules
5. **Container Security** - Trivy (if Docker is used)
6. **License Compliance** - Automated license checking
7. **Electron Security** - Electronegativity audit

### Reports Generated:
- 📊 Vulnerability summaries
- 🔍 Secret detection reports
- 📋 License compliance matrix
- 🛡️ Security recommendations

## ✅ PR Validation

**Trigger:** Pull request events  
**File:** `.github/workflows/pr-validation.yml`

### Smart Validation:
- 🎯 **Targeted Testing** - Only runs tests for changed components
- 🔨 **Targeted Building** - Builds only affected parts
- 🎨 **Visual Regression** - UI component screenshot comparison
- 🔐 **Security Review** - Checks for sensitive files and patterns
- 📦 **Performance Impact** - Bundle size analysis

### Change Detection:
- Frontend changes → UI tests + build verification
- Backend changes → Integration tests + API validation  
- Web dashboard → Next.js build + web-specific tests
- Test changes → Full test suite validation

## 📦 Dependency Management

**File:** `.github/dependabot.yml`

### Automated Updates:
- **Weekly Schedule** - Different days for different packages
- **Grouped Updates** - Related packages updated together
- **Smart Ignoring** - Major version updates held for manual review
- **Multi-Package Support** - Root, apps, web dashboard, packages

### Update Groups:
- 🖥️ Electron ecosystem
- 📘 TypeScript tooling
- ⚛️ React components
- 🧪 Testing frameworks
- 🏗️ Build tools
- 🤖 AI provider SDKs

## 🚦 Workflow Status & Monitoring

### Required Status Checks
For branch protection, enable these status checks:
- `CI Success` (from ci.yml)
- `PR Validation Summary` (from pr-validation.yml)
- `Security Summary` (from security.yml)

### Monitoring
- **Artifacts** - Build outputs retained for 30 days
- **Logs** - Workflow logs available in Actions tab
- **Notifications** - Configure in repository settings
- **Badges** - Add to README for status visibility

## 🔧 Configuration Files

### CodeQL Security Scanning
**File:** `.github/codeql-config.yml`
- Customized for JavaScript/TypeScript
- Focuses on security vulnerabilities
- Excludes test files and build outputs
- Includes additional security query packs

### Environment Variables
Set these in repository settings → Secrets:

#### Required:
- `GITHUB_TOKEN` - Automatic (provided by GitHub)

#### Optional (for enhanced features):
- `CODECOV_TOKEN` - Code coverage reporting
- `SLACK_WEBHOOK` - Team notifications
- Code signing certificates (see Release Pipeline section)

## 🎯 Best Practices

### For Developers:
1. **Commit Messages** - Use conventional commit format
2. **PR Titles** - Follow format: `type(scope): description`
3. **Testing** - Add tests for new features
4. **Documentation** - Update docs for API changes
5. **Security** - Never commit secrets or large files

### For Maintainers:
1. **Branch Protection** - Require status checks
2. **Review Requirements** - At least one approval
3. **Secret Management** - Rotate signing certificates annually
4. **Monitor Security** - Review weekly security scan results
5. **Performance** - Keep build times under 20 minutes

## 🚨 Troubleshooting

### Common Issues:

**Build Failures:**
- Check Node.js version compatibility
- Verify all dependencies are properly cached
- Ensure TypeScript compilation succeeds

**Test Failures:**
- Check for environment-specific dependencies
- Verify mocks are properly configured
- Review test timeout settings

**Security Scan Failures:**
- Update vulnerable dependencies
- Review and remove any exposed secrets
- Check license compliance for new packages

**Release Failures:**
- Verify code signing certificates are valid
- Check version format matches semantic versioning
- Ensure all platforms build successfully

### Getting Help:
1. Check workflow logs in GitHub Actions
2. Review artifact outputs for detailed reports
3. Consult this documentation
4. Contact the DevOps team for infrastructure issues

## 📈 Performance Metrics

Target performance benchmarks:
- **CI Pipeline** - Complete in under 15 minutes
- **PR Validation** - Complete in under 10 minutes  
- **Release Builds** - Complete in under 45 minutes
- **Security Scans** - Complete in under 20 minutes

## 🔄 Maintenance

### Monthly Tasks:
- Review and update workflow configurations
- Check for new security scan tools
- Update Node.js versions as needed
- Review dependency update patterns

### Quarterly Tasks:
- Audit code signing certificates
- Review security scan results trends
- Update performance benchmarks
- Team training on new workflow features

---

*This CI/CD pipeline is designed to scale with the MindStream Glass project while maintaining high code quality and security standards.*