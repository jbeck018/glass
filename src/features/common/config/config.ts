// Configuration management for environment-based settings
import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs';

// Environment type for strict typing
export type Environment = 'development' | 'production' | 'test';

// Log level type for strict typing
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

// Configuration interface for type safety
export interface ConfigOptions {
  apiUrl: string;
  apiTimeout: number;
  webUrl: string;
  enableJWT: boolean;
  fallbackToHeaderAuth: boolean;
  cacheTimeout: number;
  enableCaching: boolean;
  syncInterval: number;
  healthCheckInterval: number;
  defaultWindowWidth: number;
  defaultWindowHeight: number;
  enableOfflineMode: boolean;
  enableFileBasedCommunication: boolean;
  enableSQLiteStorage: boolean;
  logLevel: LogLevel;
  enableDebugLogging: boolean;
}

// Default configuration values
const DEFAULT_CONFIG: ConfigOptions = {
  apiUrl: process.env.mindstream_API_URL || 'http://localhost:9001',
  apiTimeout: 10000,
  webUrl: process.env.mindstream_WEB_URL || 'http://localhost:3000',
  enableJWT: false,
  fallbackToHeaderAuth: false,
  cacheTimeout: 5 * 60 * 1000,
  enableCaching: true,
  syncInterval: 0,
  healthCheckInterval: 30 * 1000,
  defaultWindowWidth: 400,
  defaultWindowHeight: 60,
  enableOfflineMode: true,
  enableFileBasedCommunication: false,
  enableSQLiteStorage: true,
  logLevel: 'info',
  enableDebugLogging: false
};

// Environment variable mappings with proper typing
interface EnvironmentVariableMapping {
  [key: string]: {
    configKey: keyof ConfigOptions;
    parser: (value: string) => any;
  };
}

const ENV_MAPPINGS: EnvironmentVariableMapping = {
  mindstream_API_URL: {
    configKey: 'apiUrl',
    parser: (value: string) => value
  },
  mindstream_WEB_URL: {
    configKey: 'webUrl',
    parser: (value: string) => value
  },
  pickleglass_API_TIMEOUT: {
    configKey: 'apiTimeout',
    parser: (value: string) => parseInt(value, 10)
  },
  pickleglass_ENABLE_JWT: {
    configKey: 'enableJWT',
    parser: (value: string) => value === 'true'
  },
  pickleglass_CACHE_TIMEOUT: {
    configKey: 'cacheTimeout',
    parser: (value: string) => parseInt(value, 10)
  },
  pickleglass_LOG_LEVEL: {
    configKey: 'logLevel',
    parser: (value: string) => value as LogLevel
  },
  pickleglass_DEBUG: {
    configKey: 'enableDebugLogging',
    parser: (value: string) => value === 'true'
  }
};

/**
 * Configuration management class with TypeScript support
 * Handles environment-based settings with type safety
 */
export class Config {
  private readonly env: Environment;
  private readonly defaults: ConfigOptions;
  private config: ConfigOptions;

  constructor() {
    this.env = this.getEnvironment();
    this.defaults = { ...DEFAULT_CONFIG };
    this.config = { ...this.defaults };
    
    this.loadEnvironmentConfig();
    this.loadUserConfig();
    this.applyEnvironmentDefaults();
  }

  /**
   * Get the current environment with proper typing
   */
  private getEnvironment(): Environment {
    const nodeEnv = process.env.NODE_ENV;
    if (nodeEnv === 'production' || nodeEnv === 'test') {
      return nodeEnv;
    }
    return 'development';
  }

  /**
   * Load configuration from environment variables
   */
  private loadEnvironmentConfig(): void {
    Object.entries(ENV_MAPPINGS).forEach(([envVar, mapping]) => {
      const value = process.env[envVar];
      if (value !== undefined) {
        try {
          (this.config as any)[mapping.configKey] = mapping.parser(value);
          console.log(`[Config] ${mapping.configKey} from env: ${value}`);
        } catch (error) {
          console.warn(`[Config] Failed to parse env var ${envVar}:`, error);
        }
      }
    });
  }

  /**
   * Apply environment-specific defaults
   */
  private applyEnvironmentDefaults(): void {
    if (this.env === 'production') {
      this.config.enableDebugLogging = false;
      this.config.logLevel = 'warn';
    } else if (this.env === 'development') {
      this.config.enableDebugLogging = true;
      this.config.logLevel = 'debug';
    }
  }

  /**
   * Load user-specific configuration from file
   */
  private loadUserConfig(): void {
    try {
      const userConfigPath = this.getUserConfigPath();
      if (fs.existsSync(userConfigPath)) {
        const userConfigData = fs.readFileSync(userConfigPath, 'utf-8');
        const userConfig = JSON.parse(userConfigData) as Partial<ConfigOptions>;
        
        // Validate user config keys
        const validKeys = Object.keys(this.defaults) as (keyof ConfigOptions)[];
        const filteredUserConfig: Partial<ConfigOptions> = {};
        
        Object.entries(userConfig).forEach(([key, value]) => {
          if (validKeys.includes(key as keyof ConfigOptions)) {
            (filteredUserConfig as any)[key] = value;
          } else {
            console.warn(`[Config] Ignoring unknown config key: ${key}`);
          }
        });
        
        this.config = { ...this.config, ...filteredUserConfig };
        console.log('[Config] User config loaded from:', userConfigPath);
      }
    } catch (error) {
      console.warn('[Config] Failed to load user config:', (error as Error).message);
    }
  }

  /**
   * Get the path for user configuration file
   */
  private getUserConfigPath(): string {
    const configDir = path.join(os.homedir(), '.pickleglass');
    if (!fs.existsSync(configDir)) {
      fs.mkdirSync(configDir, { recursive: true });
    }
    return path.join(configDir, 'config.json');
  }

  /**
   * Get a configuration value by key with type safety
   */
  get<K extends keyof ConfigOptions>(key: K): ConfigOptions[K] {
    return this.config[key];
  }

  /**
   * Set a configuration value with type safety
   */
  set<K extends keyof ConfigOptions>(key: K, value: ConfigOptions[K]): void {
    this.config[key] = value;
  }

  /**
   * Get all configuration values
   */
  getAll(): Readonly<ConfigOptions> {
    return { ...this.config };
  }

  /**
   * Get the current environment
   */
  getEnvironment(): Environment {
    return this.env;
  }

  /**
   * Save user configuration to file
   */
  saveUserConfig(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        const userConfigPath = this.getUserConfigPath();
        const userConfig: Partial<ConfigOptions> = {};
        
        // Only save values that differ from defaults
        (Object.keys(this.config) as (keyof ConfigOptions)[]).forEach(key => {
          if (this.config[key] !== this.defaults[key]) {
            (userConfig as any)[key] = this.config[key];
          }
        });
        
        fs.writeFileSync(userConfigPath, JSON.stringify(userConfig, null, 2), 'utf-8');
        console.log('[Config] User config saved to:', userConfigPath);
        resolve();
      } catch (error) {
        console.error('[Config] Failed to save user config:', error);
        reject(error);
      }
    });
  }

  /**
   * Reset configuration to defaults and reload from environment
   */
  reset(): void {
    this.config = { ...this.defaults };
    this.loadEnvironmentConfig();
    this.applyEnvironmentDefaults();
  }

  /**
   * Check if running in development environment
   */
  isDevelopment(): boolean {
    return this.env === 'development';
  }

  /**
   * Check if running in production environment
   */
  isProduction(): boolean {
    return this.env === 'production';
  }

  /**
   * Check if running in test environment
   */
  isTest(): boolean {
    return this.env === 'test';
  }

  /**
   * Check if a log level should be logged based on current configuration
   */
  shouldLog(level: LogLevel): boolean {
    const levels: LogLevel[] = ['debug', 'info', 'warn', 'error'];
    const currentLevelIndex = levels.indexOf(this.config.logLevel);
    const requestedLevelIndex = levels.indexOf(level);
    return requestedLevelIndex >= currentLevelIndex;
  }

  /**
   * Validate configuration values
   */
  validate(): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];

    // Validate API URL
    try {
      new URL(this.config.apiUrl);
    } catch {
      errors.push('Invalid API URL format');
    }

    // Validate Web URL
    try {
      new URL(this.config.webUrl);
    } catch {
      errors.push('Invalid Web URL format');
    }

    // Validate timeout values
    if (this.config.apiTimeout <= 0) {
      errors.push('API timeout must be positive');
    }

    if (this.config.cacheTimeout <= 0) {
      errors.push('Cache timeout must be positive');
    }

    // Validate window dimensions
    if (this.config.defaultWindowWidth <= 0 || this.config.defaultWindowHeight <= 0) {
      errors.push('Window dimensions must be positive');
    }

    // Validate log level
    const validLogLevels: LogLevel[] = ['debug', 'info', 'warn', 'error'];
    if (!validLogLevels.includes(this.config.logLevel)) {
      errors.push('Invalid log level');
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  /**
   * Get configuration as a serializable object for debugging
   */
  toJSON(): ConfigOptions {
    return { ...this.config };
  }

  /**
   * Create a new config instance with overrides for testing
   */
  static createForTesting(overrides: Partial<ConfigOptions> = {}): Config {
    const instance = new Config();
    Object.assign(instance.config, overrides);
    return instance;
  }
}

// Create and export singleton instance
const config = new Config();

export default config;

// Export types and classes for external use
export {
  ConfigOptions,
  Environment,
  LogLevel
};