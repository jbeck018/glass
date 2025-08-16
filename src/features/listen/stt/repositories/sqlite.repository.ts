/**
 * STT (Speech-to-Text) SQLite Repository
 * 
 * Manages transcript data for speech-to-text operations.
 */

import type { 
  Transcript, 
  NewTranscript, 
  TranscriptUpdate,
  BaseRepository,
  RepositoryResult 
} from '@mindstream/types';
import { 
  createValidationError, 
  withErrorHandling,
  convertDatabaseError
} from '@mindstream/types/repository';
import { randomUUID } from 'crypto';

const sqliteClient = require('../../../common/services/sqliteClient');

export interface AddTranscriptParams {
  uid: string;
  sessionId: string;
  speaker?: string;
  text: string;
}

export interface STTRepository extends BaseRepository<Transcript, NewTranscript, TranscriptUpdate> {
  addTranscript(params: AddTranscriptParams): Promise<RepositoryResult<{ id: string }>>;
  getAllTranscriptsBySessionId(sessionId: string): Promise<Transcript[]>;
}

async function addTranscript(params: AddTranscriptParams): Promise<RepositoryResult<{ id: string }>> {
  if (!params.sessionId || typeof params.sessionId !== 'string') {
    return {
      success: false,
      error: createValidationError('Session ID is required and must be a string', 'sessionId', params.sessionId)
    };
  }

  if (!params.text || typeof params.text !== 'string') {
    return {
      success: false,
      error: createValidationError('Text is required and must be a string', 'text', params.text)
    };
  }

  try {
    const transcriptId = await withErrorHandling(async () => {
      const db = sqliteClient.getDb();
      const id = randomUUID();
      const now = Math.floor(Date.now() / 1000);
      const query = `INSERT INTO transcripts (id, session_id, start_at, speaker, text, created_at) VALUES (?, ?, ?, ?, ?, ?)`;
      
      db.prepare(query).run(id, params.sessionId, now, params.speaker || null, params.text, now);
      return id;
    }, 'addTranscript');

    return { success: true, data: { id: transcriptId } };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? convertDatabaseError(error, 'addTranscript') : createValidationError('Unknown error occurred')
    };
  }
}

async function getAllTranscriptsBySessionId(sessionId: string): Promise<Transcript[]> {
  if (!sessionId || typeof sessionId !== 'string') {
    throw createValidationError('Session ID is required and must be a string', 'sessionId', sessionId);
  }

  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const query = "SELECT * FROM transcripts WHERE session_id = ? ORDER BY start_at ASC";
    const rows = db.prepare(query).all(sessionId);
    return rows.map((row: any) => ({
      id: row.id,
      session_id: row.session_id,
      start_at: row.start_at,
      end_at: row.end_at,
      speaker: row.speaker,
      text: row.text,
      lang: row.lang,
      created_at: row.created_at,
      sync_state: row.sync_state
    }));
  }, 'getAllTranscriptsBySessionId');
}

// Base repository methods (simplified implementations)
async function findById(id: string): Promise<Transcript | null> {
  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const row = db.prepare('SELECT * FROM transcripts WHERE id = ?').get(id);
    return row ? row as Transcript : null;
  }, 'findById');
}

async function findMany(): Promise<Transcript[]> {
  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const rows = db.prepare('SELECT * FROM transcripts ORDER BY created_at DESC').all();
    return rows as Transcript[];
  }, 'findMany');
}

async function create(data: NewTranscript): Promise<Transcript> {
  throw new Error('Use addTranscript method instead');
}

async function update(id: string, data: TranscriptUpdate): Promise<Transcript> {
  throw new Error('Transcript updates not supported');
}

async function remove(id: string): Promise<void> {
  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    db.prepare('DELETE FROM transcripts WHERE id = ?').run(id);
  }, 'remove');
}

const sttRepository: STTRepository = {
  findById,
  findMany,
  create,
  update,
  remove,
  addTranscript,
  getAllTranscriptsBySessionId
};

export default sttRepository;