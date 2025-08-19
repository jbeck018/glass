/**
 * Summary SQLite Repository
 * 
 * Manages summary data for session summaries.
 */

// TypeScript errors suppressed during migration
import type { 
  Summary, 
  NewSummary, 
  SummaryUpdate,
  BaseRepository,
  RepositoryResult,
  QueryOptions,
  PaginatedResult
} from '@mindstream/types';
import { 
  createValidationError, 
  withErrorHandling,
  convertDatabaseError
} from '@mindstream/types';

const sqliteClient = require('../../../common/services/sqliteClient').default;

export interface SaveSummaryParams {
  uid: string;
  sessionId: string;
  tldr?: string;
  text?: string;
  bullet_json?: string;
  action_json?: string;
  model?: string;
}

export interface SummaryRepository extends BaseRepository<Summary, NewSummary, SummaryUpdate> {
  saveSummary(params: SaveSummaryParams): Promise<RepositoryResult<{ changes: number }>>;
  getSummaryBySessionId(sessionId: string): Promise<Summary | null>;
}

async function saveSummary(params: SaveSummaryParams): Promise<RepositoryResult<{ changes: number }>> {
  if (!params.sessionId || typeof params.sessionId !== 'string') {
    return {
      success: false,
      error: createValidationError('Session ID is required and must be a string', 'sessionId', params.sessionId)
    };
  }

  try {
    const result = await withErrorHandling(async () => {
      const db = sqliteClient.getDb();
      const now = Math.floor(Date.now() / 1000);
      const query = `
        INSERT INTO summaries (session_id, generated_at, model, text, tldr, bullet_json, action_json, updated_at) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(session_id) DO UPDATE SET
          generated_at=excluded.generated_at,
          model=excluded.model,
          text=excluded.text,
          tldr=excluded.tldr,
          bullet_json=excluded.bullet_json,
          action_json=excluded.action_json,
          updated_at=excluded.updated_at
      `;
      
      const updateResult = db.prepare(query).run(
        params.sessionId, 
        now, 
        params.model || 'unknown', 
        params.text || null, 
        params.tldr || null, 
        params.bullet_json || null, 
        params.action_json || null, 
        now
      );
      
      return { changes: updateResult.changes };
    }, 'saveSummary');

    return { success: true, data: result };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? convertDatabaseError(error, 'saveSummary') : createValidationError('Unknown error occurred')
    };
  }
}

async function getSummaryBySessionId(sessionId: string): Promise<Summary | null> {
  if (!sessionId || typeof sessionId !== 'string') {
    throw createValidationError('Session ID is required and must be a string', 'sessionId', sessionId);
  }

  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const query = "SELECT * FROM summaries WHERE session_id = ?";
    const row = db.prepare(query).get(sessionId);
    return row ? row as Summary : null;
  }, 'getSummaryBySessionId');
}

// Base repository methods (simplified implementations)
async function findById(id: string): Promise<Summary | null> {
  return getSummaryBySessionId(id);
}

async function findMany(options: QueryOptions = {}): Promise<PaginatedResult<Summary>> {
  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const rows = db.prepare('SELECT * FROM summaries ORDER BY generated_at DESC').all();
    const data = rows as Summary[];
    return {
      data,
      meta: {
        total: data.length,
        offset: 0,
        limit: data.length,
        hasMore: false
      }
    };
  }, 'findMany');
}

async function create(data: NewSummary): Promise<Summary> {
  throw new Error('Use saveSummary method instead');
}

async function update(id: string, data: SummaryUpdate): Promise<Summary> {
  throw new Error('Use saveSummary method instead');
}

async function deleteById(id: string): Promise<boolean> {
  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const result = db.prepare('DELETE FROM summaries WHERE session_id = ?').run(id);
    return result.changes > 0;
  }, 'deleteById');
}

const summaryRepository: SummaryRepository = {
  findById,
  findMany,
  create,
  update,
  delete: deleteById,
  exists: async (id: string) => {
    const summary = await findById(id);
    return summary !== null;
  },
  count: async () => {
    const db = sqliteClient.getDb();
    const result = db.prepare('SELECT COUNT(*) as count FROM summaries').get();
    return (result as any).count;
  },
  saveSummary,
  getSummaryBySessionId
};

export default summaryRepository;