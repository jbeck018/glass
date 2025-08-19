# Workflow Status Badges

Add these badges to your main README.md to show the current status of your CI/CD pipelines:

## Badge Examples

### Basic Status Badges
```markdown
![CI](https://github.com/mindstream-team/glass/workflows/Continuous%20Integration/badge.svg)
![Security](https://github.com/mindstream-team/glass/workflows/Security%20Scanning/badge.svg)
![Release](https://github.com/mindstream-team/glass/workflows/Release%20Pipeline/badge.svg)
```

### Branch-Specific Badges
```markdown
![CI - Main](https://github.com/mindstream-team/glass/workflows/Continuous%20Integration/badge.svg?branch=main)
![CI - Develop](https://github.com/mindstream-team/glass/workflows/Continuous%20Integration/badge.svg?branch=develop)
```

### Code Coverage Badge
```markdown
[![codecov](https://codecov.io/gh/mindstream-team/glass/branch/main/graph/badge.svg)](https://codecov.io/gh/mindstream-team/glass)
```

### Custom Badge with Event
```markdown
![Security Scan](https://github.com/mindstream-team/glass/workflows/Security%20Scanning/badge.svg?event=schedule)
```

## Complete Badge Section for README

```markdown
## 🚦 Project Status

[![CI](https://github.com/mindstream-team/glass/workflows/Continuous%20Integration/badge.svg)](https://github.com/mindstream-team/glass/actions/workflows/ci.yml)
[![Security](https://github.com/mindstream-team/glass/workflows/Security%20Scanning/badge.svg)](https://github.com/mindstream-team/glass/actions/workflows/security.yml)
[![Release](https://github.com/mindstream-team/glass/workflows/Release%20Pipeline/badge.svg)](https://github.com/mindstream-team/glass/actions/workflows/release.yml)
[![codecov](https://codecov.io/gh/mindstream-team/glass/branch/main/graph/badge.svg)](https://codecov.io/gh/mindstream-team/glass)

| Branch | Status | Coverage |
|--------|--------|----------|
| `main` | [![CI - Main](https://github.com/mindstream-team/glass/workflows/Continuous%20Integration/badge.svg?branch=main)](https://github.com/mindstream-team/glass/actions/workflows/ci.yml) | [![codecov](https://codecov.io/gh/mindstream-team/glass/branch/main/graph/badge.svg)](https://codecov.io/gh/mindstream-team/glass) |
| `develop` | [![CI - Develop](https://github.com/mindstream-team/glass/workflows/Continuous%20Integration/badge.svg?branch=develop)](https://github.com/mindstream-team/glass/actions/workflows/ci.yml) | [![codecov](https://codecov.io/gh/mindstream-team/glass/branch/develop/graph/badge.svg)](https://codecov.io/gh/mindstream-team/glass) |
```

## Custom Status Page

For a more comprehensive status display, consider creating a status page section:

```markdown
## 📊 Development Status

### 🔄 Continuous Integration
- **Quality Checks**: TypeScript compilation, linting, and code formatting
- **Testing**: Unit tests, integration tests, and end-to-end testing
- **Build Verification**: Multi-platform build validation
- **Performance**: Bundle size analysis and performance benchmarks

### 🛡️ Security & Compliance
- **Dependency Scanning**: Automated vulnerability detection
- **Secret Detection**: Prevents credential exposure
- **License Compliance**: Open source license validation
- **Code Analysis**: Static security analysis with CodeQL

### 🚀 Release Management
- **Automated Releases**: Semantic versioning and automated changelogs
- **Multi-Platform Builds**: Windows, macOS (Intel/Apple Silicon), and Linux
- **Code Signing**: Signed releases for enhanced security
- **Distribution**: Automated publishing to GitHub Releases
```

## GitHub Repository Topics

Add these topics to your repository for better discoverability:

```
electron
typescript
react
nextjs
ai
desktop-app
mindstream
ci-cd
github-actions
security-scanning
automated-testing
multi-platform
```

## Repository Settings

### Branch Protection Rules
Configure these settings for `main` and `develop` branches:

1. **Require status checks to pass before merging**
   - `CI Success`
   - `PR Validation Summary`
   - `Security Summary`

2. **Require branches to be up to date before merging**

3. **Require review from code owners**

4. **Dismiss stale reviews when new commits are pushed**

5. **Restrict pushes that create files matching .gitignore**

### Required Reviewers
Set up code owners in `.github/CODEOWNERS`:

```
# Global owners
* @mindstream-team/maintainers

# CI/CD workflows
/.github/ @mindstream-team/devops

# Security-sensitive files
/src/features/common/services/authService.* @mindstream-team/security
/src/features/common/services/encryptionService.* @mindstream-team/security

# Build and deployment
/electron-builder.yml @mindstream-team/devops
/package.json @mindstream-team/maintainers
```