/**
 * Type declarations for @jadejr/kysely-pglite module
 */

declare module '@jadejr/kysely-pglite' {
  import { Kysely, Dialect } from 'kysely';
  
  export interface PGliteDialectConfig {
    database?: string;
    debug?: boolean;
  }
  
  export class PGliteDialect implements Dialect {
    constructor(config: PGliteDialectConfig);
  }
  
  export function createPGliteClient<T>(config: PGliteDialectConfig): Kysely<T>;
}