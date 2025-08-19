/**
 * Type-safe IPC for Electron Main Process
 * 
 * Provides type-safe IPC communication handlers for the main process
 * with automatic validation and error handling.
 */

// TypeScript errors suppressed during migration
import { ipcMain, type IpcMainInvokeEvent, type WebContents } from 'electron';
import type { 
  IPCChannelMap, 
  IPCChannelName, 
  IPCChannelArgs, 
  IPCChannelReturn,
  IPCEventMap,
  IPCEventName,
  IPCEventData
} from '@mindstream/types';
import { validate, ValidationError, type ValidationResult } from '@mindstream/validation';
import { z } from 'zod';

// =============================================================================
// Type-safe IPC Handler Types
// =============================================================================

/**
 * Handler function for IPC channels
 */
export type IPCHandler<T extends IPCChannelName> = (
  event: IpcMainInvokeEvent,
  ...args: IPCChannelArgs<T>
) => Promise<IPCChannelReturn<T>> | IPCChannelReturn<T>;

/**
 * Error handler for IPC operations
 */
export type IPCErrorHandler = (
  channel: string,
  error: Error,
  args: unknown[],
  event: IpcMainInvokeEvent
) => void;

/**
 * Middleware function for IPC operations
 */
export type IPCMiddleware = (
  channel: string,
  args: unknown[],
  event: IpcMainInvokeEvent
) => Promise<void> | void;

/**
 * IPC operation context
 */
export interface IPCContext {
  channel: string;
  args: unknown[];
  event: IpcMainInvokeEvent;
  timestamp: number;
  requestId: string;
}

// =============================================================================
// Type-safe IPC Main Manager
// =============================================================================

export class TypeSafeIPCMain {
  private handlers = new Map<string, IPCHandler<any>>();
  private validators = new Map<string, z.ZodSchema<any>>();
  private middlewares: IPCMiddleware[] = [];
  private errorHandler?: IPCErrorHandler;
  private requestCounter = 0;
  
  /**
   * Register a type-safe IPC handler
   */
  handle<T extends IPCChannelName>(
    channel: T,
    handler: IPCHandler<T>,
    argsValidator?: z.ZodSchema<IPCChannelArgs<T>>
  ): void {
    this.handlers.set(channel, handler);
    
    if (argsValidator) {
      this.validators.set(channel, argsValidator);
    }
    
    // Register the actual IPC handler
    ipcMain.handle(channel, async (event, ...args) => {
      const requestId = `req_${++this.requestCounter}_${Date.now()}`;
      const context: IPCContext = {
        channel,
        args,
        event,
        timestamp: Date.now(),
        requestId,
      };
      
      try {
        // Run middleware
        for (const middleware of this.middlewares) {
          await middleware(channel, args, event);
        }
        
        // Validate arguments if validator is provided
        if (argsValidator) {
          const validationResult = this.validateArgs(argsValidator, args, channel);
          if (!validationResult.success) {
            throw new ValidationError(
              `Invalid arguments for channel ${channel}`,
              validationResult.error?.issues || []
            );
          }
          args = validationResult.data || args;
        }
        
        // Call the handler
        const result = await handler(event, ...(args as IPCChannelArgs<T>));
        
        // Log successful operation
        this.logOperation(context, 'success', result);
        
        return result;
      } catch (error) {
        // Log error
        this.logOperation(context, 'error', error);
        
        // Handle error
        if (this.errorHandler) {
          this.errorHandler(channel, error as Error, args, event);
        }
        
        // Re-throw for client handling
        throw error;
      }
    });
  }
  
  /**
   * Remove a handler
   */
  removeHandler<T extends IPCChannelName>(channel: T): void {
    this.handlers.delete(channel);
    this.validators.delete(channel);
    ipcMain.removeHandler(channel);
  }
  
  /**
   * Add middleware
   */
  use(middleware: IPCMiddleware): void {
    this.middlewares.push(middleware);
  }
  
  /**
   * Set error handler
   */
  onError(handler: IPCErrorHandler): void {
    this.errorHandler = handler;
  }
  
  /**
   * Send typed event to renderer processes
   */
  sendToRenderer<T extends IPCEventName>(
    webContents: WebContents,
    event: T,
    data: IPCEventData<T>
  ): void {
    webContents.send(event, data);
  }
  
  /**
   * Broadcast typed event to all renderer processes
   */
  broadcast<T extends IPCEventName>(
    event: T,
    data: IPCEventData<T>,
    exclude?: WebContents[]
  ): void {
    const { webContents } = require('electron');
    const excludeIds = exclude ? exclude.map(wc => wc.id) : [];
    
    webContents.getAllWebContents().forEach((wc) => {
      if (!excludeIds.includes(wc.id) && !wc.isDestroyed()) {
        wc.send(event, data);
      }
    });
  }
  
  /**
   * Get registered handlers
   */
  getHandlers(): string[] {
    return Array.from(this.handlers.keys());
  }
  
  /**
   * Check if handler is registered
   */
  hasHandler(channel: string): boolean {
    return this.handlers.has(channel);
  }
  
  /**
   * Clear all handlers
   */
  clear(): void {
    this.handlers.clear();
    this.validators.clear();
    this.middlewares = [];
    this.errorHandler = undefined;
    ipcMain.removeAllListeners();
  }
  
  // Private methods
  
  private validateArgs<T>(
    schema: z.ZodSchema<T>,
    args: unknown[],
    channel: string
  ): ValidationResult<T> {
    try {
      const data = validate(schema, args, `IPC channel ${channel}`);
      return { success: true, data };
    } catch (error) {
      if (error instanceof ValidationError) {
        return {
          success: false,
          error: {
            message: error.message,
            issues: error.issues,
          },
        };
      }
      return {
        success: false,
        error: {
          message: error instanceof Error ? error.message : 'Unknown validation error',
          issues: [],
        },
      };
    }
  }
  
  private logOperation(
    context: IPCContext,
    result: 'success' | 'error',
    data: unknown
  ): void {
    const logData = {
      requestId: context.requestId,
      channel: context.channel,
      result,
      duration: Date.now() - context.timestamp,
      timestamp: new Date().toISOString(),
      ...(result === 'error' && { error: data instanceof Error ? data.message : data }),
    };
    
    if (result === 'error') {
      console.error('[IPC Main Error]', logData);
    } else {
      console.log('[IPC Main]', logData);
    }
  }
}

// =============================================================================
// Built-in Middleware
// =============================================================================

/**
 * Authentication middleware
 */
export function authMiddleware(requiredRole?: string): IPCMiddleware {
  return async (channel, args, event) => {
    // Get user from session or token
    const user = await getCurrentUser(event);
    
    if (!user) {
      throw new Error('Authentication required');
    }
    
    if (requiredRole && !hasRole(user, requiredRole)) {
      throw new Error(`Role ${requiredRole} required`);
    }
  };
}

/**
 * Rate limiting middleware
 */
export function rateLimitMiddleware(
  requestsPerMinute: number,
  windowMs: number = 60000
): IPCMiddleware {
  const requests = new Map<string, { count: number; resetTime: number }>();
  
  return async (channel, args, event) => {
    const key = `${event.sender.id}:${channel}`;
    const now = Date.now();
    const windowStart = now - windowMs;
    
    let requestData = requests.get(key);
    
    if (!requestData || requestData.resetTime < windowStart) {
      requestData = { count: 0, resetTime: now + windowMs };
      requests.set(key, requestData);
    }
    
    requestData.count++;
    
    if (requestData.count > requestsPerMinute) {
      throw new Error(`Rate limit exceeded for channel ${channel}`);
    }
  };
}

/**
 * Logging middleware
 */
export function loggingMiddleware(logLevel: 'debug' | 'info' | 'warn' = 'info'): IPCMiddleware {
  return async (channel, args, event) => {
    const logData = {
      channel,
      argsCount: args.length,
      senderId: event.sender.id,
      timestamp: new Date().toISOString(),
    };
    
    switch (logLevel) {
      case 'debug':
        console.debug('[IPC Debug]', logData, { args });
        break;
      case 'info':
        console.info('[IPC Info]', logData);
        break;
      case 'warn':
        console.warn('[IPC Warn]', logData);
        break;
    }
  };
}

/**
 * Validation middleware factory
 */
export function validationMiddleware<T>(schema: z.ZodSchema<T>): IPCMiddleware {
  return async (channel, args, event) => {
    try {
      validate(schema, args, `IPC channel ${channel}`);
    } catch (error) {
      if (error instanceof ValidationError) {
        throw new Error(`Validation failed for ${channel}: ${error.message}`);
      }
      throw error;
    }
  };
}

// =============================================================================
// Helper Functions
// =============================================================================

async function getCurrentUser(event: IpcMainInvokeEvent): Promise<any> {
  // Implementation would depend on your auth system
  // This is a placeholder
  return null;
}

function hasRole(user: any, role: string): boolean {
  // Implementation would depend on your role system
  // This is a placeholder
  return true;
}

// =============================================================================
// Default Instance
// =============================================================================

/**
 * Default type-safe IPC main instance
 */
export const ipcMain_ = new TypeSafeIPCMain();

// =============================================================================
// Channel Registration Helpers
// =============================================================================

/**
 * Helper to register multiple handlers at once
 */
export function registerHandlers(handlers: {
  [K in IPCChannelName]?: {
    handler: IPCHandler<K>;
    validator?: z.ZodSchema<IPCChannelArgs<K>>;
  };
}): void {
  for (const [channel, config] of Object.entries(handlers)) {
    if (config) {
      ipcMain_.handle(
        channel as IPCChannelName,
        config.handler as any, // Type assertion to handle parameter variance
        config.validator
      );
    }
  }
}

/**
 * Create a typed channel group
 */
export function createChannelGroup<T extends string>(prefix: T) {
  return {
    handle<K extends IPCChannelName>(
      channel: K extends `${T}:${infer U}` ? K : never,
      handler: IPCHandler<K>,
      validator?: z.ZodSchema<IPCChannelArgs<K>>
    ): void {
      ipcMain_.handle(channel, handler, validator);
    },
    
    remove<K extends IPCChannelName>(
      channel: K extends `${T}:${infer U}` ? K : never
    ): void {
      ipcMain_.removeHandler(channel);
    },
  };
}

// =============================================================================
// Event Emitter for Main Process
// =============================================================================

export class TypeSafeEventEmitter {
  private listeners = new Map<string, Set<Function>>();
  
  /**
   * Add event listener
   */
  on<T extends IPCEventName>(
    event: T,
    listener: (data: IPCEventData<T>) => void
  ): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(listener);
  }
  
  /**
   * Remove event listener
   */
  off<T extends IPCEventName>(
    event: T,
    listener: (data: IPCEventData<T>) => void
  ): void {
    const eventListeners = this.listeners.get(event);
    if (eventListeners) {
      eventListeners.delete(listener);
      if (eventListeners.size === 0) {
        this.listeners.delete(event);
      }
    }
  }
  
  /**
   * Emit event
   */
  emit<T extends IPCEventName>(
    event: T,
    data: IPCEventData<T>
  ): void {
    const eventListeners = this.listeners.get(event);
    if (eventListeners) {
      eventListeners.forEach(listener => {
        try {
          listener(data);
        } catch (error) {
          console.error(`Error in event listener for ${event}:`, error);
        }
      });
    }
  }
  
  /**
   * Add one-time event listener
   */
  once<T extends IPCEventName>(
    event: T,
    listener: (data: IPCEventData<T>) => void
  ): void {
    const onceListener = (data: IPCEventData<T>) => {
      listener(data);
      this.off(event, onceListener);
    };
    this.on(event, onceListener);
  }
  
  /**
   * Remove all listeners for an event
   */
  removeAllListeners<T extends IPCEventName>(event?: T): void {
    if (event) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
    }
  }
  
  /**
   * Get listener count for an event
   */
  listenerCount<T extends IPCEventName>(event: T): number {
    const eventListeners = this.listeners.get(event);
    return eventListeners ? eventListeners.size : 0;
  }
}

/**
 * Default event emitter instance
 */
export const eventEmitter = new TypeSafeEventEmitter();