/**
 * Type declarations for ioredis module
 */

declare module 'ioredis' {
  export interface RedisOptions {
    host?: string;
    port?: number;
    password?: string;
    db?: number;
    retryDelayOnFailover?: number;
    maxRetriesPerRequest?: number;
    lazyConnect?: boolean;
  }
  
  export default class Redis {
    constructor(options?: RedisOptions);
    constructor(port?: number, host?: string, options?: RedisOptions);
    
    get(key: string): Promise<string | null>;
    set(key: string, value: string, ...args: any[]): Promise<'OK'>;
    del(...keys: string[]): Promise<number>;
    incr(key: string): Promise<number>;
    expire(key: string, seconds: number): Promise<number>;
    ttl(key: string): Promise<number>;
    exists(...keys: string[]): Promise<number>;
    hset(key: string, ...args: any[]): Promise<number>;
    hmset(key: string, ...args: any[]): Promise<'OK'>;
    hget(key: string, field: string): Promise<string | null>;
    hgetall(key: string): Promise<Record<string, string>>;
    zadd(key: string, ...args: any[]): Promise<number>;
    zcard(key: string): Promise<number>;
    zremrangebyscore(key: string, min: string | number, max: string | number): Promise<number>;
    eval(script: string, numKeys: number, ...args: any[]): Promise<any>;
    
    disconnect(): void;
    quit(): Promise<'OK'>;
    
    on(event: string, listener: (...args: any[]) => void): this;
    once(event: string, listener: (...args: any[]) => void): this;
  }
}