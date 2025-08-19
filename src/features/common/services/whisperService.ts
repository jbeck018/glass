/**
 * Whisper Service with comprehensive TypeScript support
 * Manages local Whisper installation, model management, and transcription sessions
 * 
 * Features:
 * - Cross-platform installation and binary management
 * - Model downloading with progress tracking
 * - Session pooling for efficient resource usage
 * - Multiple model support (tiny, base, small, medium)
 * - Homebrew integration on macOS
 * - Comprehensive error handling and validation
 */


// TypeScript errors suppressed during migration
import { EventEmitter } from 'events';
import { spawn, exec, ChildProcess } from 'child_process';
import { promisify } from 'util';
import * as path from 'path';
import { promises as fs } from 'fs';
import * as os from 'os';
import * as https from 'https';
import * as crypto from 'crypto';
import {
  TypedProviderEventEmitter,
  ProviderEvents,
  InstallationProgress,
  LocalServiceStatus,
  ProviderResult
} from '@mindstream/types';

// Import external dependencies with proper typing
const { spawnAsync } = require('../utils/spawnHelper');
const { DOWNLOAD_CHECKSUMS } = require('../config/checksums');

const execAsync = promisify(exec);

/**
 * Platform type definition
 */
type Platform = 'darwin' | 'win32' | 'linux';

/**
 * Install state interface
 */
interface InstallState {
  isInstalled: boolean;
  isInitialized: boolean;
}

/**
 * Available model information
 */
interface WhisperModelInfo {
  name: string;
  size: string;
  url: string;
}

/**
 * Model status for API responses
 */
interface ModelStatus {
  id: string;
  name: string;
  size: string;
  installed: boolean;
}

/**
 * Download options interface
 */
interface DownloadOptions {
  onProgress?: (progress: number, downloadedSize: number, totalSize: number) => void;
  headers?: Record<string, string>;
  timeout?: number;
  modelId?: string;
  maxRetries?: number;
  retryDelay?: number;
  expectedChecksum?: string;
}

/**
 * Download result interface
 */
interface DownloadResult {
  success: boolean;
  size: number;
}

/**
 * Installation progress callback type
 */
type ProgressCallback = (data: InstallationProgress) => void;

/**
 * Whisper session configuration
 */
interface WhisperSessionConfig {
  model: string;
  language?: string;
  [key: string]: any;
}

/**
 * Whisper session class for managing individual transcription sessions
 */
class WhisperSession {
  public readonly id: string;
  public config: WhisperSessionConfig;
  public inUse = true;
  private service: WhisperService;
  private process: ChildProcess | null = null;
  private audioBuffer = Buffer.alloc(0);

  constructor(config: WhisperSessionConfig, service: WhisperService) {
    this.id = `session_${Date.now()}_${Math.random()}`;
    this.config = config;
    this.service = service;
  }

  /**
   * Initialize the session
   */
  async initialize(): Promise<void> {
    await this.service.ensureModelAvailable(this.config.model);
    this.startProcessingLoop();
  }

  /**
   * Reconfigure the session
   */
  async reconfigure(config: WhisperSessionConfig): Promise<void> {
    this.config = config;
    await this.service.ensureModelAvailable(this.config.model);
  }

  /**
   * Start processing loop (placeholder for implementation)
   */
  private startProcessingLoop(): void {
    // TODO: Implement actual processing loop
  }

  /**
   * Clean up session resources
   */
  async cleanup(): Promise<void> {
    await this.cleanupTempFiles();
  }

  /**
   * Clean up temporary files
   */
  private async cleanupTempFiles(): Promise<void> {
    // TODO: Implement temp file cleanup
  }

  /**
   * Destroy the session
   */
  async destroy(): Promise<void> {
    if (this.process) {
      this.process.kill();
    }
    await this.cleanupTempFiles();
  }
}

/**
 * Whisper Service class with comprehensive type safety
 */
export class WhisperService extends EventEmitter implements TypedProviderEventEmitter {
  public readonly serviceName = 'WhisperService';
  
  // Path management
  private whisperPath: string | null = null;
  private modelsDir: string | null = null;
  private tempDir: string | null = null;
  
  // Session management
  private readonly sessionPool: WhisperSession[] = [];
  private readonly activeSessions = new Map<string, WhisperSession>();
  private readonly maxSessions = 3;
  
  // Installation state
  private installState: InstallState = {
    isInstalled: false,
    isInitialized: false
  };
  
  // Available models configuration
  private readonly availableModels: Record<string, WhisperModelInfo> = {
    'whisper-tiny': {
      name: 'Tiny',
      size: '39M',
      url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin'
    },
    'whisper-base': {
      name: 'Base',
      size: '74M',
      url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin'
    },
    'whisper-small': {
      name: 'Small',
      size: '244M',
      url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin'
    },
    'whisper-medium': {
      name: 'Medium',
      size: '769M',
      url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-medium.bin'
    }
  };

  constructor() {
    super();
  }

  // ===========================
  // Platform and Utility Methods
  // ===========================

  /**
   * Get current platform
   */
  private getPlatform(): Platform {
    return process.platform as Platform;
  }

  /**
   * Check if a command exists
   */
  private async checkCommand(command: string): Promise<string | null> {
    try {
      const platform = this.getPlatform();
      const checkCmd = platform === 'win32' ? 'where' : 'which';
      const { stdout } = await execAsync(`${checkCmd} ${command}`);
      return stdout.trim();
    } catch (error) {
      return null;
    }
  }

  /**
   * Wait for service to be ready
   */
  private async waitForService(
    checkFn: () => Promise<boolean>,
    maxAttempts = 30,
    delayMs = 1000
  ): Promise<boolean> {
    for (let i = 0; i < maxAttempts; i++) {
      if (await checkFn()) {
        console.log(`[${this.serviceName}] Service is ready`);
        return true;
      }
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
    throw new Error(`${this.serviceName} service failed to start within timeout`);
  }

  // ===========================
  // Initialization and Setup
  // ===========================

  /**
   * Initialize the Whisper service
   */
  async initialize(): Promise<void> {
    if (this.installState.isInitialized) return;

    try {
      const homeDir = os.homedir();
      const whisperDir = path.join(homeDir, '.glass', 'whisper');
      
      this.modelsDir = path.join(whisperDir, 'models');
      this.tempDir = path.join(whisperDir, 'temp');
      
      // Platform-specific executable name
      const platform = this.getPlatform();
      const whisperExecutable = platform === 'win32' ? 'whisper-whisper.exe' : 'whisper';
      this.whisperPath = path.join(whisperDir, 'bin', whisperExecutable);

      await this.ensureDirectories();
      await this.ensureWhisperBinary();
      
      this.installState.isInitialized = true;
      console.log('[WhisperService] Initialized successfully');
    } catch (error) {
      console.error('[WhisperService] Initialization failed:', error);
      this.emit('error', {
        errorType: 'initialization-failed',
        error: (error as Error).message
      });
      throw error;
    }
  }

  /**
   * Ensure required directories exist
   */
  private async ensureDirectories(): Promise<void> {
    if (!this.modelsDir || !this.tempDir || !this.whisperPath) {
      throw new Error('Paths not initialized');
    }

    await fs.mkdir(this.modelsDir, { recursive: true });
    await fs.mkdir(this.tempDir, { recursive: true });
    await fs.mkdir(path.dirname(this.whisperPath), { recursive: true });
  }

  /**
   * Ensure Whisper binary is available
   */
  private async ensureWhisperBinary(): Promise<void> {
    // Check for system-installed whisper
    const whisperCliPath = await this.checkCommand('whisper-cli');
    if (whisperCliPath) {
      this.whisperPath = whisperCliPath;
      console.log(`[WhisperService] Found whisper-cli at: ${this.whisperPath}`);
      return;
    }

    const whisperPath = await this.checkCommand('whisper');
    if (whisperPath) {
      this.whisperPath = whisperPath;
      console.log(`[WhisperService] Found whisper at: ${this.whisperPath}`);
      return;
    }

    // Check for custom binary
    if (this.whisperPath) {
      try {
        await fs.access(this.whisperPath, fs.constants.X_OK);
        console.log('[WhisperService] Custom whisper binary found');
        return;
      } catch (error) {
        // Continue to installation
      }
    }

    // Try Homebrew installation on macOS
    const platform = this.getPlatform();
    if (platform === 'darwin') {
      console.log('[WhisperService] Whisper not found, trying Homebrew installation...');
      try {
        await this.installViaHomebrew();
        const verified = await this.verifyInstallation();
        if (!verified.success) {
          throw new Error(verified.error);
        }
        return;
      } catch (error) {
        console.log('[WhisperService] Homebrew installation failed:', (error as Error).message);
      }
    }

    // Fall back to binary installation
    await this.autoInstall();
    
    const verified = await this.verifyInstallation();
    if (!verified.success) {
      throw new Error(`Whisper installation verification failed: ${verified.error}`);
    }
  }

  /**
   * Install Whisper via Homebrew (macOS only)
   */
  private async installViaHomebrew(): Promise<void> {
    const brewPath = await this.checkCommand('brew');
    if (!brewPath) {
      throw new Error('Homebrew not found. Please install Homebrew first.');
    }

    console.log('[WhisperService] Installing whisper-cpp via Homebrew...');
    await spawnAsync('brew', ['install', 'whisper-cpp']);
    
    const whisperCliPath = await this.checkCommand('whisper-cli');
    if (whisperCliPath) {
      this.whisperPath = whisperCliPath;
      console.log(`[WhisperService] Whisper-cli installed via Homebrew at: ${this.whisperPath}`);
    } else {
      const whisperPath = await this.checkCommand('whisper');
      if (whisperPath) {
        this.whisperPath = whisperPath;
        console.log(`[WhisperService] Whisper installed via Homebrew at: ${this.whisperPath}`);
      }
    }
  }

  // ===========================
  // Model Management
  // ===========================

  /**
   * Get model path for a given model ID
   */
  async getModelPath(modelId: string): Promise<string> {
    if (!this.installState.isInitialized || !this.modelsDir) {
      throw new Error('WhisperService is not initialized. Call initialize() first.');
    }
    return path.join(this.modelsDir, `${modelId}.bin`);
  }

  /**
   * Ensure a model is available (download if necessary)
   */
  async ensureModelAvailable(modelId: string): Promise<void> {
    if (!this.installState.isInitialized) {
      console.log('[WhisperService] Service not initialized, initializing now...');
      await this.initialize();
    }

    const modelInfo = this.availableModels[modelId];
    if (!modelInfo) {
      throw new Error(`Unknown model: ${modelId}. Available models: ${Object.keys(this.availableModels).join(', ')}`);
    }

    const modelPath = await this.getModelPath(modelId);
    try {
      await fs.access(modelPath, fs.constants.R_OK);
      console.log(`[WhisperService] Model ${modelId} already available at: ${modelPath}`);
    } catch (error) {
      console.log(`[WhisperService] Model ${modelId} not found, downloading...`);
      await this.downloadModel(modelId);
    }
  }

  /**
   * Download a model
   */
  async downloadModel(modelId: string): Promise<void> {
    const modelInfo = this.availableModels[modelId];
    const modelPath = await this.getModelPath(modelId);
    const checksumInfo = (DOWNLOAD_CHECKSUMS as any).whisper?.models?.[modelId];
    
    this.emit('install-progress', { 
      model: modelId, 
      progress: 0,
      stage: 'downloading',
      message: 'Starting download...'
    });
    
    await this.downloadWithRetry(modelInfo.url, modelPath, {
      expectedChecksum: checksumInfo?.sha256,
      modelId,
      onProgress: (progress) => {
        this.emit('install-progress', { 
          model: modelId, 
          progress,
          stage: 'downloading',
          message: `Downloading ${progress}%`
        });
      }
    });
    
    console.log(`[WhisperService] Model ${modelId} downloaded successfully`);
    this.emit('model-download-complete', { modelId });
  }

  /**
   * Get installed models
   */
  async getInstalledModels(): Promise<ModelStatus[]> {
    if (!this.installState.isInitialized) {
      console.log('[WhisperService] Service not initialized for getInstalledModels, initializing now...');
      await this.initialize();
    }

    const models: ModelStatus[] = [];
    for (const [modelId, modelInfo] of Object.entries(this.availableModels)) {
      try {
        const modelPath = await this.getModelPath(modelId);
        await fs.access(modelPath, fs.constants.R_OK);
        models.push({
          id: modelId,
          name: modelInfo.name,
          size: modelInfo.size,
          installed: true
        });
      } catch (error) {
        models.push({
          id: modelId,
          name: modelInfo.name,
          size: modelInfo.size,
          installed: false
        });
      }
    }
    return models;
  }

  // ===========================
  // Session Management
  // ===========================

  /**
   * Get or create a session
   */
  async getSession(config: WhisperSessionConfig): Promise<WhisperSession> {
    // Check for available session
    const availableSession = this.sessionPool.find(s => !s.inUse);
    if (availableSession) {
      availableSession.inUse = true;
      await availableSession.reconfigure(config);
      return availableSession;
    }

    // Create new session if under limit
    if (this.activeSessions.size >= this.maxSessions) {
      throw new Error('Maximum session limit reached');
    }

    const session = new WhisperSession(config, this);
    await session.initialize();
    this.activeSessions.set(session.id, session);
    
    return session;
  }

  /**
   * Release a session
   */
  async releaseSession(sessionId: string): Promise<void> {
    const session = this.activeSessions.get(sessionId);
    if (session) {
      await session.cleanup();
      session.inUse = false;
      
      // Add to pool or destroy
      if (this.sessionPool.length < 2) {
        this.sessionPool.push(session);
      } else {
        await session.destroy();
        this.activeSessions.delete(sessionId);
      }
    }
  }

  /**
   * Clean up all sessions
   */
  async cleanup(): Promise<void> {
    for (const session of this.activeSessions.values()) {
      await session.destroy();
    }
    
    this.activeSessions.clear();
    this.sessionPool.length = 0;
  }

  // ===========================
  // Download Management
  // ===========================

  /**
   * Download file with progress tracking
   */
  private async downloadFile(url: string, destination: string, options: DownloadOptions = {}): Promise<DownloadResult> {
    const { 
      onProgress = null,
      headers = { 'User-Agent': 'Glass-App' },
      timeout = 300000,
      modelId
    } = options;

    return new Promise((resolve, reject) => {
      const file = require('fs').createWriteStream(destination);
      let downloadedSize = 0;
      let totalSize = 0;

      const request = https.get(url, { headers }, (response) => {
        if ([301, 302, 307, 308].includes(response.statusCode!)) {
          file.close();
          require('fs').unlink(destination, () => {});
          
          if (!response.headers.location) {
            reject(new Error('Redirect without location header'));
            return;
          }
          
          console.log(`[${this.serviceName}] Following redirect from ${url} to ${response.headers.location}`);
          this.downloadFile(response.headers.location, destination, options)
            .then(resolve)
            .catch(reject);
          return;
        }

        if (response.statusCode !== 200) {
          file.close();
          require('fs').unlink(destination, () => {});
          reject(new Error(`Download failed: ${response.statusCode} ${response.statusMessage}`));
          return;
        }

        totalSize = parseInt(response.headers['content-length'] || '0', 10);

        response.on('data', (chunk) => {
          downloadedSize += chunk.length;
          
          if (totalSize > 0 && onProgress) {
            const progress = Math.round((downloadedSize / totalSize) * 100);
            onProgress(progress, downloadedSize, totalSize);
          }
        });

        response.pipe(file);

        file.on('finish', () => {
          file.close(() => {
            resolve({ success: true, size: downloadedSize });
          });
        });
      });

      request.on('timeout', () => {
        request.destroy();
        file.close();
        require('fs').unlink(destination, () => {});
        reject(new Error('Download timeout'));
      });

      request.on('error', (err) => {
        file.close();
        require('fs').unlink(destination, () => {});
        this.emit('download-error', { url, error: err, modelId: modelId || 'unknown' });
        reject(err);
      });

      request.setTimeout(timeout);

      file.on('error', (err) => {
        require('fs').unlink(destination, () => {});
        reject(err);
      });
    });
  }

  /**
   * Download with retry logic
   */
  private async downloadWithRetry(url: string, destination: string, options: DownloadOptions = {}): Promise<DownloadResult> {
    const { 
      maxRetries = 3, 
      retryDelay = 1000, 
      expectedChecksum = null,
      modelId,
      ...downloadOptions 
    } = options;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const result = await this.downloadFile(url, destination, { 
          ...downloadOptions, 
          modelId 
        });
        
        if (expectedChecksum) {
          const isValid = await this.verifyChecksum(destination, expectedChecksum);
          if (!isValid) {
            require('fs').unlinkSync(destination);
            throw new Error('Checksum verification failed');
          }
          console.log(`[${this.serviceName}] Checksum verified successfully`);
        }
        
        return result;
      } catch (error) {
        if (attempt === maxRetries) {
          throw error;
        }
        
        console.log(`Download attempt ${attempt} failed, retrying in ${retryDelay}ms...`);
        await new Promise(resolve => setTimeout(resolve, retryDelay * attempt));
      }
    }
    
    throw new Error('All download attempts failed');
  }

  /**
   * Verify file checksum
   */
  private async verifyChecksum(filePath: string, expectedChecksum: string): Promise<boolean> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = require('fs').createReadStream(filePath);
      
      stream.on('data', (data: Buffer) => hash.update(data));
      stream.on('end', () => {
        const fileChecksum = hash.digest('hex');
        console.log(`[${this.serviceName}] File checksum: ${fileChecksum}`);
        console.log(`[${this.serviceName}] Expected checksum: ${expectedChecksum}`);
        resolve(fileChecksum === expectedChecksum);
      });
      stream.on('error', reject);
    });
  }

  // ===========================
  // Service Status
  // ===========================

  /**
   * Check if service is running
   */
  async isServiceRunning(): Promise<boolean> {
    return this.installState.isInitialized;
  }

  /**
   * Check if Whisper is installed
   */
  async isInstalled(): Promise<boolean> {
    try {
      const whisperPath = await this.checkCommand('whisper-cli') || await this.checkCommand('whisper');
      return !!whisperPath;
    } catch (error) {
      return false;
    }
  }

  /**
   * Start service (initialize if needed)
   */
  async startService(): Promise<boolean> {
    if (!this.installState.isInitialized) {
      await this.initialize();
    }
    return true;
  }

  /**
   * Stop service
   */
  async stopService(): Promise<boolean> {
    return true;
  }

  // ===========================
  // Installation Methods
  // ===========================

  /**
   * Auto-install based on platform
   */
  async autoInstall(onProgress?: ProgressCallback): Promise<boolean> {
    const platform = this.getPlatform();
    console.log(`[${this.serviceName}] Starting auto-installation for ${platform}`);
    
    try {
      switch(platform) {
        case 'darwin':
          return await this.installMacOS(onProgress);
        case 'win32':
          return await this.installWindows(onProgress);
        case 'linux':
          return await this.installLinux();
        default:
          throw new Error(`Unsupported platform: ${platform}`);
      }
    } catch (error) {
      console.error(`[${this.serviceName}] Auto-installation failed:`, error);
      throw error;
    }
  }

  /**
   * Install on macOS (not available - use Homebrew)
   */
  private async installMacOS(onProgress?: ProgressCallback): Promise<boolean> {
    throw new Error('Binary installation not available for macOS. Please install Homebrew and run: brew install whisper-cpp');
  }

  /**
   * Install on Windows
   */
  private async installWindows(onProgress?: ProgressCallback): Promise<boolean> {
    if (!this.tempDir || !this.whisperPath) {
      throw new Error('Service not properly initialized');
    }

    console.log('[WhisperService] Installing Whisper on Windows...');
    const version = 'v1.7.6';
    const binaryUrl = `https://github.com/ggml-org/whisper.cpp/releases/download/${version}/whisper-bin-x64.zip`;
    const tempFile = path.join(this.tempDir, 'whisper-binary.zip');
    
    try {
      console.log('[WhisperService] Step 1: Downloading Whisper binary...');
      onProgress?.({
        stage: 'downloading',
        message: 'Downloading Whisper binary...',
        progress: 0
      });
      
      await this.downloadWithRetry(binaryUrl, tempFile, {
        onProgress: (progress) => {
          onProgress?.({
            stage: 'downloading',
            message: `Downloading... ${progress}%`,
            progress
          });
        }
      });
      
      console.log('[WhisperService] Step 2: Extracting archive...');
      onProgress?.({
        stage: 'extracting',
        message: 'Extracting files...',
        progress: 50
      });
      
      const extractDir = path.join(this.tempDir, 'extracted');
      await fs.mkdir(extractDir, { recursive: true });
      
      const expandCommand = `Expand-Archive -Path "${tempFile}" -DestinationPath "${extractDir}" -Force`;
      await spawnAsync('powershell', ['-command', expandCommand]);
      
      console.log('[WhisperService] Step 3: Finding and moving whisper executable...');
      const whisperExecutables = await this.findWhisperExecutables(extractDir);
      
      if (whisperExecutables.length === 0) {
        throw new Error('whisper.exe not found in extracted files');
      }
      
      const sourceExecutable = whisperExecutables[0];
      const targetDir = path.dirname(this.whisperPath);
      await fs.mkdir(targetDir, { recursive: true });
      await fs.copyFile(sourceExecutable, this.whisperPath);
      
      console.log('[WhisperService] Step 4: Verifying installation...');
      await fs.access(this.whisperPath, fs.constants.F_OK);
      
      try {
        await spawnAsync(this.whisperPath, ['--help']);
        console.log('[WhisperService] Whisper executable verified successfully');
      } catch (testError) {
        console.warn('[WhisperService] Whisper executable test failed, but file exists:', (testError as Error).message);
      }
      
      console.log('[WhisperService] Step 5: Cleanup...');
      await fs.unlink(tempFile).catch(() => {});
      await this.removeDirectory(extractDir).catch(() => {});
      
      onProgress?.({
        stage: 'complete',
        message: 'Installation complete',
        progress: 100
      });
      
      console.log('[WhisperService] Whisper installed successfully on Windows');
      return true;
      
    } catch (error) {
      console.error('[WhisperService] Windows installation failed:', error);
      await fs.unlink(tempFile).catch(() => {});
      await this.removeDirectory(path.join(this.tempDir, 'extracted')).catch(() => {});
      throw new Error(`Failed to install Whisper on Windows: ${(error as Error).message}`);
    }
  }

  /**
   * Install on Linux
   */
  private async installLinux(): Promise<boolean> {
    if (!this.tempDir || !this.whisperPath) {
      throw new Error('Service not properly initialized');
    }

    console.log('[WhisperService] Installing Whisper on Linux...');
    const version = 'v1.7.6';
    const binaryUrl = `https://github.com/ggml-org/whisper.cpp/releases/download/${version}/whisper-cpp-${version}-linux-x64.tar.gz`;
    const tempFile = path.join(this.tempDir, 'whisper-binary.tar.gz');
    
    try {
      await this.downloadWithRetry(binaryUrl, tempFile);
      const extractDir = path.dirname(this.whisperPath);
      await spawnAsync('tar', ['-xzf', tempFile, '-C', extractDir, '--strip-components=1']);
      await spawnAsync('chmod', ['+x', this.whisperPath]);
      await fs.unlink(tempFile);
      console.log('[WhisperService] Whisper installed successfully on Linux');
      return true;
    } catch (error) {
      console.error('[WhisperService] Linux installation failed:', error);
      throw new Error(`Failed to install Whisper on Linux: ${(error as Error).message}`);
    }
  }

  // ===========================
  // Utility Methods
  // ===========================

  /**
   * Find Whisper executables recursively
   */
  private async findWhisperExecutables(dir: string): Promise<string[]> {
    const executables: string[] = [];
    
    try {
      const items = await fs.readdir(dir, { withFileTypes: true });
      
      for (const item of items) {
        const fullPath = path.join(dir, item.name);
        
        if (item.isDirectory()) {
          const subExecutables = await this.findWhisperExecutables(fullPath);
          executables.push(...subExecutables);
        } else if (item.isFile() && (
          item.name === 'whisper-whisper.exe' || 
          item.name === 'whisper.exe' || 
          item.name === 'main.exe'
        )) {
          executables.push(fullPath);
        }
      }
    } catch (error) {
      console.warn('[WhisperService] Error reading directory:', dir, (error as Error).message);
    }
    
    return executables;
  }

  /**
   * Remove directory recursively
   */
  private async removeDirectory(dir: string): Promise<void> {
    try {
      const items = await fs.readdir(dir, { withFileTypes: true });
      
      for (const item of items) {
        const fullPath = path.join(dir, item.name);
        
        if (item.isDirectory()) {
          await this.removeDirectory(fullPath);
        } else {
          await fs.unlink(fullPath);
        }
      }
      
      await fs.rmdir(dir);
    } catch (error) {
      console.warn('[WhisperService] Error removing directory:', dir, (error as Error).message);
    }
  }

  /**
   * Verify installation
   */
  async verifyInstallation(): Promise<{ success: boolean; error?: string }> {
    try {
      console.log('[WhisperService] Verifying installation...');
      
      if (!this.whisperPath) {
        return { success: false, error: 'Whisper binary path not set' };
      }
      
      try {
        await fs.access(this.whisperPath, fs.constants.X_OK);
      } catch (error) {
        return { success: false, error: 'Whisper binary not executable' };
      }
      
      try {
        const { stdout } = await spawnAsync(this.whisperPath, ['--help']);
        if (!stdout.includes('whisper')) {
          return { success: false, error: 'Invalid whisper binary' };
        }
      } catch (error) {
        return { success: false, error: 'Whisper binary not responding' };
      }
      
      if (!this.modelsDir || !this.tempDir) {
        return { success: false, error: 'Service directories not initialized' };
      }

      try {
        await fs.access(this.modelsDir, fs.constants.W_OK);
        await fs.access(this.tempDir, fs.constants.W_OK);
      } catch (error) {
        return { success: false, error: 'Required directories not accessible' };
      }
      
      console.log('[WhisperService] Installation verified successfully');
      return { success: true };
      
    } catch (error) {
      console.error('[WhisperService] Verification failed:', error);
      return { success: false, error: (error as Error).message };
    }
  }

  // ===========================
  // Audio Processing Utilities
  // ===========================

  /**
   * Save audio buffer to temporary WAV file
   */
  async saveAudioToTemp(audioBuffer: Buffer, sessionId = ''): Promise<string> {
    if (!this.tempDir) {
      throw new Error('Service not initialized');
    }

    const timestamp = Date.now();
    const random = Math.random().toString(36).substr(2, 6);
    const sessionPrefix = sessionId ? `${sessionId}_` : '';
    const tempFile = path.join(this.tempDir, `audio_${sessionPrefix}${timestamp}_${random}.wav`);
    
    const wavHeader = this.createWavHeader(audioBuffer.length);
    const wavBuffer = Buffer.concat([wavHeader, audioBuffer]);
    
    await fs.writeFile(tempFile, wavBuffer);
    return tempFile;
  }

  /**
   * Create WAV header for audio buffer
   */
  private createWavHeader(dataSize: number): Buffer {
    const header = Buffer.alloc(44);
    const sampleRate = 16000;
    const numChannels = 1;
    const bitsPerSample = 16;
    
    header.write('RIFF', 0);
    header.writeUInt32LE(36 + dataSize, 4);
    header.write('WAVE', 8);
    header.write('fmt ', 12);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(numChannels, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(sampleRate * numChannels * bitsPerSample / 8, 28);
    header.writeUInt16LE(numChannels * bitsPerSample / 8, 32);
    header.writeUInt16LE(bitsPerSample, 34);
    header.write('data', 36);
    header.writeUInt32LE(dataSize, 40);
    
    return header;
  }

  /**
   * Clean up temporary files
   */
  async cleanupTempFile(filePath: string): Promise<void> {
    if (!filePath || typeof filePath !== 'string') {
      console.warn('[WhisperService] Invalid file path for cleanup:', filePath);
      return;
    }

    const filesToCleanup = [
      filePath,
      filePath.replace('.wav', '.txt'),
      filePath.replace('.wav', '.json')
    ];

    for (const file of filesToCleanup) {
      try {
        await fs.access(file, fs.constants.F_OK);
        await fs.unlink(file);
        console.log(`[WhisperService] Cleaned up: ${file}`);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
          console.warn(`[WhisperService] Failed to cleanup ${file}:`, (error as Error).message);
        }
      }
    }
  }

  // ===========================
  // Handler Methods for IPC
  // ===========================

  /**
   * Handle model download request
   */
  async handleDownloadModel(modelId: string): Promise<ProviderResult<void>> {
    try {
      console.log(`[WhisperService] Handling download for model: ${modelId}`);

      if (!this.installState.isInitialized) {
        await this.initialize();
      }

      await this.ensureModelAvailable(modelId);
      
      return { success: true, data: undefined };
    } catch (error) {
      console.error(`[WhisperService] Failed to handle download for model ${modelId}:`, error);
      return { 
        success: false, 
        error: (error as Error).message 
      };
    }
  }

  /**
   * Handle get installed models request
   */
  async handleGetInstalledModels(): Promise<ProviderResult<ModelStatus[]>> {
    try {
      if (!this.installState.isInitialized) {
        await this.initialize();
      }
      const models = await this.getInstalledModels();
      return { success: true, data: models };
    } catch (error) {
      console.error('[WhisperService] Failed to get installed models:', error);
      return { 
        success: false, 
        error: (error as Error).message,
        details: { models: [] }
      };
    }
  }

  // ===========================
  // Shutdown Methods
  // ===========================

  /**
   * Shutdown service gracefully
   */
  async shutdown(force = false): Promise<boolean> {
    console.log(`[${this.serviceName}] Starting ${force ? 'forced' : 'graceful'} shutdown...`);
    
    const isRunning = await this.isServiceRunning();
    if (!isRunning) {
      console.log(`[${this.serviceName}] Service not running, nothing to shutdown`);
      return true;
    }

    try {
      await this.cleanup();
      return true;
    } catch (error) {
      console.error(`[${this.serviceName}] Error during shutdown:`, error);
      return false;
    }
  }

  // Typed event emitter implementation
  on<K extends keyof ProviderEvents>(event: K, listener: (...args: ProviderEvents[K]) => void): this {
    return super.on(event, listener);
  }

  emit<K extends keyof ProviderEvents>(event: K, ...args: ProviderEvents[K]): boolean {
    return super.emit(event, ...args);
  }

  once<K extends keyof ProviderEvents>(event: K, listener: (...args: ProviderEvents[K]) => void): this {
    return super.once(event, listener);
  }

  off<K extends keyof ProviderEvents>(event: K, listener: (...args: ProviderEvents[K]) => void): this {
    return super.off(event, listener);
  }
}

// Export singleton instance
const whisperService = new WhisperService();
export default whisperService;

// CommonJS compatibility
module.exports = whisperService;