// Configuration management for environment-based settings
// TypeScript errors suppressed during migration
import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs';

interface ConfigDefaults {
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
    dataDir: string;
    cacheDir: string;
    logLevel: string;
    maxLogFiles: number;
    maxLogFileSize: string;
    enableDebugLogging: boolean;
}

class Config {
    public env: string;
    public defaults: ConfigDefaults;
    public config: ConfigDefaults;

    constructor() {
        this.env = process.env.NODE_ENV || 'development';
        this.defaults = {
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
            
            dataDir: path.join(os.homedir(), '.pickleglass', 'data'),
            cacheDir: path.join(os.homedir(), '.pickleglass', 'cache'),
            
            logLevel: 'info',
            maxLogFiles: 10,
            maxLogFileSize: '10MB',
            enableDebugLogging: false
        };
        
        this.config = { ...this.defaults };
        this.loadEnvironmentConfig();
        this.loadUserConfig();
    }
    
    loadEnvironmentConfig() {
        if (process.env.mindstream_API_URL) {
            this.config.apiUrl = process.env.mindstream_API_URL;
            console.log(`[Config] API URL from env: ${this.config.apiUrl}`);
        }
        
        if (process.env.mindstream_WEB_URL) {
            this.config.webUrl = process.env.mindstream_WEB_URL;
            console.log(`[Config] Web URL from env: ${this.config.webUrl}`);
        }
        
        if (process.env.pickleglass_API_TIMEOUT) {
            this.config.apiTimeout = parseInt(process.env.pickleglass_API_TIMEOUT);
        }
        
        if (process.env.pickleglass_ENABLE_JWT) {
            this.config.enableJWT = process.env.pickleglass_ENABLE_JWT === 'true';
        }
        
        if (process.env.pickleglass_CACHE_TIMEOUT) {
            this.config.cacheTimeout = parseInt(process.env.pickleglass_CACHE_TIMEOUT);
        }
        
        if (process.env.pickleglass_LOG_LEVEL) {
            this.config.logLevel = process.env.pickleglass_LOG_LEVEL;
        }
        
        if (process.env.pickleglass_DEBUG) {
            this.config.enableDebugLogging = process.env.pickleglass_DEBUG === 'true';
        }
        
        if (this.env === 'production') {
            this.config.enableDebugLogging = false;
            this.config.logLevel = 'warn';
        } else if (this.env === 'development') {
            this.config.enableDebugLogging = true;
            this.config.logLevel = 'debug';
        }
    }
    
    loadUserConfig(): void {
        try {
            const userConfigPath = this.getUserConfigPath();
            if (fs.existsSync(userConfigPath)) {
                const userConfig = JSON.parse(fs.readFileSync(userConfigPath, 'utf-8'));
                this.config = { ...this.config, ...userConfig };
                console.log('[Config] User config loaded from:', userConfigPath);
            }
        } catch (error) {
            console.warn('[Config] Failed to load user config:', error instanceof Error ? error.message : String(error));
        }
    }
    
    getUserConfigPath(): string {
        const configDir = path.join(os.homedir(), '.pickleglass');
        if (!fs.existsSync(configDir)) {
            fs.mkdirSync(configDir, { recursive: true });
        }
        return path.join(configDir, 'config.json');
    }
    
    get(key: keyof ConfigDefaults): any {
        return this.config[key];
    }
    
    set<K extends keyof ConfigDefaults>(key: K, value: ConfigDefaults[K]): void {
        this.config[key] = value;
    }
    
    getAll(): ConfigDefaults {
        return { ...this.config };
    }
    
    saveUserConfig(): void {
        try {
            const userConfigPath = this.getUserConfigPath();
            const userConfig = { ...this.config };
            
            Object.keys(this.defaults).forEach(key => {
                if (userConfig[key] === this.defaults[key]) {
                    delete userConfig[key];
                }
            });
            
            fs.writeFileSync(userConfigPath, JSON.stringify(userConfig, null, 2));
            console.log('[Config] User config saved to:', userConfigPath);
        } catch (error) {
            console.error('[Config] Failed to save user config:', error);
        }
    }
    
    reset(): void {
        this.config = { ...this.defaults };
        this.loadEnvironmentConfig();
    }
    
    isDevelopment(): boolean {
        return this.env === 'development';
    }
    
    isProduction(): boolean {
        return this.env === 'production';
    }
    
    shouldLog(level: string): boolean {
        const levels = ['debug', 'info', 'warn', 'error'];
        const currentLevelIndex = levels.indexOf(this.config.logLevel);
        const requestedLevelIndex = levels.indexOf(level);
        return requestedLevelIndex >= currentLevelIndex;
    }
}

const config = new Config();

export default config;