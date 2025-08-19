#!/usr/bin/env node

/**
 * Release Management Script for MindStream Glass
 * Handles version bumping, changelog generation, and release preparation
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const semver = require('semver');

class ReleaseManager {
  constructor() {
    this.rootDir = process.cwd();
    this.packagePaths = [
      'package.json',
      'mindstream_web/package.json',
      'apps/electron-main/package.json',
      'apps/electron-renderer/package.json'
    ];
  }

  /**
   * Execute shell command and return output
   */
  exec(command, options = {}) {
    try {
      return execSync(command, { 
        encoding: 'utf-8', 
        cwd: this.rootDir,
        ...options 
      }).trim();
    } catch (error) {
      console.error(`Failed to execute: ${command}`);
      console.error(error.message);
      process.exit(1);
    }
  }

  /**
   * Get current version from package.json
   */
  getCurrentVersion() {
    const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf-8'));
    return packageJson.version;
  }

  /**
   * Get next version based on bump type
   */
  getNextVersion(currentVersion, bumpType) {
    return semver.inc(currentVersion, bumpType);
  }

  /**
   * Update version in all package.json files
   */
  updateVersions(newVersion) {
    console.log(`📦 Updating version to ${newVersion} in all packages...`);
    
    this.packagePaths.forEach(packagePath => {
      if (fs.existsSync(packagePath)) {
        const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf-8'));
        packageJson.version = newVersion;
        fs.writeFileSync(packagePath, JSON.stringify(packageJson, null, 2) + '\n');
        console.log(`   ✅ Updated ${packagePath}`);
      }
    });
  }

  /**
   * Generate changelog using conventional commits
   */
  generateChangelog() {
    console.log('📝 Generating changelog...');
    
    try {
      // Install conventional-changelog-cli if not available
      try {
        this.exec('npx conventional-changelog --version');
      } catch {
        console.log('Installing conventional-changelog-cli...');
        this.exec('npm install -g conventional-changelog-cli');
      }

      // Generate changelog
      const changelog = this.exec('npx conventional-changelog -p angular -i CHANGELOG.md -s');
      console.log('   ✅ Changelog generated');
      return true;
    } catch (error) {
      console.warn('⚠️ Failed to generate changelog automatically');
      console.warn('You may want to update CHANGELOG.md manually');
      return false;
    }
  }

  /**
   * Get commits since last tag for manual changelog
   */
  getCommitsSinceLastTag() {
    try {
      const lastTag = this.exec('git describe --tags --abbrev=0');
      const commits = this.exec(`git log ${lastTag}..HEAD --oneline --pretty=format:"%h %s"`);
      return commits.split('\n').filter(line => line.trim());
    } catch {
      // No previous tags, get all commits
      const commits = this.exec('git log --oneline --pretty=format:"%h %s"');
      return commits.split('\n').filter(line => line.trim());
    }
  }

  /**
   * Create manual changelog entry
   */
  createManualChangelog(version) {
    const commits = this.getCommitsSinceLastTag();
    const date = new Date().toISOString().split('T')[0];
    
    const changelogEntry = `
## [${version}] - ${date}

### Changes
${commits.map(commit => `- ${commit}`).join('\n')}

`;

    // Prepend to existing changelog or create new one
    const changelogPath = 'CHANGELOG.md';
    let existingChangelog = '';
    
    if (fs.existsSync(changelogPath)) {
      existingChangelog = fs.readFileSync(changelogPath, 'utf-8');
    } else {
      existingChangelog = '# Changelog\n\nAll notable changes to this project will be documented in this file.\n';
    }

    const newChangelog = existingChangelog.replace(
      /# Changelog\n/,
      `# Changelog\n${changelogEntry}`
    );

    fs.writeFileSync(changelogPath, newChangelog);
    console.log('   ✅ Manual changelog entry created');
  }

  /**
   * Validate repository state
   */
  validateRepoState() {
    console.log('🔍 Validating repository state...');
    
    // Check if working directory is clean
    try {
      const status = this.exec('git status --porcelain');
      if (status) {
        console.error('❌ Working directory is not clean. Please commit or stash changes.');
        console.log(status);
        process.exit(1);
      }
    } catch {
      console.error('❌ Not a git repository');
      process.exit(1);
    }

    // Check if on main/master branch
    try {
      const branch = this.exec('git rev-parse --abbrev-ref HEAD');
      if (branch !== 'main' && branch !== 'master') {
        console.warn(`⚠️ Currently on branch '${branch}', not 'main' or 'master'`);
        const proceed = this.promptYesNo('Continue anyway?');
        if (!proceed) process.exit(1);
      }
    } catch {
      console.warn('⚠️ Could not determine current branch');
    }

    console.log('   ✅ Repository state is valid');
  }

  /**
   * Run tests before release
   */
  runTests() {
    console.log('🧪 Running tests...');
    
    try {
      this.exec('npm run lint');
      console.log('   ✅ Linting passed');
      
      this.exec('npm test');
      console.log('   ✅ Tests passed');
      
      this.exec('npm run build:all');
      console.log('   ✅ Build successful');
    } catch (error) {
      console.error('❌ Tests or build failed');
      process.exit(1);
    }
  }

  /**
   * Create git tag and commit
   */
  createGitTag(version) {
    console.log(`🏷️ Creating git tag v${version}...`);
    
    // Stage changes
    this.exec('git add .');
    
    // Commit version bump
    this.exec(`git commit -m "chore: bump version to ${version}"`);
    
    // Create tag
    this.exec(`git tag -a v${version} -m "Release v${version}"`);
    
    console.log('   ✅ Git tag created');
  }

  /**
   * Push changes and tags
   */
  pushChanges(version) {
    console.log('🚀 Pushing changes and tags...');
    
    try {
      this.exec('git push origin main');
      this.exec(`git push origin v${version}`);
      console.log('   ✅ Changes and tags pushed');
    } catch (error) {
      console.error('❌ Failed to push changes');
      console.error('You may need to push manually:');
      console.error(`  git push origin main`);
      console.error(`  git push origin v${version}`);
      process.exit(1);
    }
  }

  /**
   * Simple Y/N prompt
   */
  promptYesNo(question) {
    const readline = require('readline');
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    return new Promise(resolve => {
      rl.question(`${question} (y/N): `, answer => {
        rl.close();
        resolve(answer.toLowerCase().startsWith('y'));
      });
    });
  }

  /**
   * Main release workflow
   */
  async release(bumpType = 'patch', options = {}) {
    const { 
      skipTests = false, 
      skipPush = false, 
      dryRun = false 
    } = options;

    console.log('🚀 Starting MindStream Glass release process...\n');

    // Validate inputs
    if (!['patch', 'minor', 'major', 'prerelease'].includes(bumpType)) {
      console.error('❌ Invalid bump type. Use: patch, minor, major, or prerelease');
      process.exit(1);
    }

    const currentVersion = this.getCurrentVersion();
    const nextVersion = this.getNextVersion(currentVersion, bumpType);

    console.log(`Current version: ${currentVersion}`);
    console.log(`Next version: ${nextVersion}`);
    console.log(`Bump type: ${bumpType}\n`);

    if (dryRun) {
      console.log('🏃 DRY RUN MODE - No changes will be made\n');
    }

    // Confirm release
    const confirmed = await this.promptYesNo(`Proceed with ${bumpType} release to v${nextVersion}?`);
    if (!confirmed) {
      console.log('❌ Release cancelled');
      process.exit(0);
    }

    if (!dryRun) {
      // Validate repository state
      this.validateRepoState();

      // Run tests
      if (!skipTests) {
        this.runTests();
      }

      // Update versions
      this.updateVersions(nextVersion);

      // Generate changelog
      const changelogGenerated = this.generateChangelog();
      if (!changelogGenerated) {
        this.createManualChangelog(nextVersion);
      }

      // Create git tag
      this.createGitTag(nextVersion);

      // Push changes
      if (!skipPush) {
        this.pushChanges(nextVersion);
      }

      console.log('\n🎉 Release process completed successfully!');
      console.log(`✅ Version ${nextVersion} released`);
      console.log(`🔗 GitHub Actions will build and publish the release automatically`);
      console.log(`📦 Release URL: https://github.com/mindstream-ai/glass/releases/tag/v${nextVersion}`);
    } else {
      console.log('\n🏃 Dry run completed - no changes made');
    }
  }

  /**
   * Show current status
   */
  status() {
    const currentVersion = this.getCurrentVersion();
    const branch = this.exec('git rev-parse --abbrev-ref HEAD');
    const lastTag = this.exec('git describe --tags --abbrev=0 2>/dev/null || echo "none"');
    const commitsSinceTag = this.getCommitsSinceLastTag().length;

    console.log('📊 Release Status');
    console.log('================');
    console.log(`Current version: ${currentVersion}`);
    console.log(`Current branch: ${branch}`);
    console.log(`Last tag: ${lastTag}`);
    console.log(`Commits since last tag: ${commitsSinceTag}`);
    
    // Show next versions
    console.log('\nNext versions:');
    console.log(`  patch: ${this.getNextVersion(currentVersion, 'patch')}`);
    console.log(`  minor: ${this.getNextVersion(currentVersion, 'minor')}`);
    console.log(`  major: ${this.getNextVersion(currentVersion, 'major')}`);
  }
}

// CLI interface
if (require.main === module) {
  const args = process.argv.slice(2);
  const command = args[0];
  const bumpType = args[1] || 'patch';
  
  const releaseManager = new ReleaseManager();
  
  switch (command) {
    case 'status':
      releaseManager.status();
      break;
      
    case 'release':
      const options = {
        skipTests: args.includes('--skip-tests'),
        skipPush: args.includes('--skip-push'),
        dryRun: args.includes('--dry-run')
      };
      releaseManager.release(bumpType, options);
      break;
      
    default:
      console.log('MindStream Glass Release Manager');
      console.log('Usage:');
      console.log('  node scripts/release.js status                    # Show current status');
      console.log('  node scripts/release.js release [type] [options] # Create release');
      console.log('');
      console.log('Release types: patch, minor, major, prerelease');
      console.log('Options:');
      console.log('  --dry-run      # Show what would happen without making changes');
      console.log('  --skip-tests   # Skip running tests');
      console.log('  --skip-push    # Skip pushing to remote');
      console.log('');
      console.log('Examples:');
      console.log('  node scripts/release.js release patch');
      console.log('  node scripts/release.js release minor --dry-run');
      console.log('  node scripts/release.js release major --skip-tests');
  }
}

module.exports = ReleaseManager;