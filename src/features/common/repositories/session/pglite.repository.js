/**
 * Session Repository - PGLite Implementation
 * Handles session data operations using PostgreSQL WASM (PGLite)
 */

const SimplePGLiteClient = require('../../services/pgliteClientSimple');

// Create a shared PGLite client instance
const pgliteClient = new SimplePGLiteClient();

// Get the organization ID (for now use default, can be made configurable later)
const getOrgId = () => process.env.MINDSTREAM_ORG_ID || 'default';

/**
 * Get session by ID
 * @param {string} id - Session ID
 * @returns {Promise<Object|null>} Session data or null
 */
async function getById(id) {
    try {
        const result = await pgliteClient.runQuery(getOrgId(), 'SELECT * FROM sessions WHERE id = $1', [id]);
        return result.rows && result.rows.length > 0 ? result.rows[0] : null;
    } catch (error) {
        console.error('PGLite: Failed to get session by ID:', error);
        throw error;
    }
}

/**
 * Create a new session
 * @param {string} uid - User ID
 * @param {string} type - Session type ('ask', 'listen', 'summary')
 * @returns {Promise<string>} Created session ID
 */
async function create(uid, type = 'ask') {
    const sessionId = require('crypto').randomUUID();
    const now = Math.floor(Date.now() / 1000);
    const query = `INSERT INTO sessions (id, uid, title, session_type, started_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6)`;
    
    try {
        await pgliteClient.runQuery(getOrgId(), query, [
            sessionId, 
            uid, 
            `Session @ ${new Date().toLocaleTimeString()}`, 
            type, 
            now, 
            now
        ]);
        console.log(`PGLite: Created session ${sessionId} for user ${uid} (type: ${type})`);
        return sessionId;
    } catch (err) {
        console.error('PGLite: Failed to create session:', err);
        throw err;
    }
}

/**
 * Get all sessions for a user
 * @param {string} uid - User ID
 * @returns {Promise<Array>} Array of session objects
 */
async function getAllByUserId(uid) {
    const query = "SELECT id, uid, title, session_type, started_at, ended_at, sync_state, updated_at FROM sessions WHERE uid = $1 ORDER BY started_at DESC";
    try {
        const result = await pgliteClient.runQuery(getOrgId(), query, [uid]);
        return result.rows || [];
    } catch (error) {
        console.error('PGLite: Failed to get sessions by user ID:', error);
        throw error;
    }
}

/**
 * Update session title
 * @param {string} id - Session ID
 * @param {string} title - New title
 * @returns {Promise<Object>} Update result
 */
async function updateTitle(id, title) {
    try {
        const result = await pgliteClient.runQuery(getOrgId(), 'UPDATE sessions SET title = $1 WHERE id = $2', [title, id]);
        return { changes: result.affectedRows || 0 };
    } catch (error) {
        console.error('PGLite: Failed to update session title:', error);
        throw error;
    }
}

/**
 * Delete session and all related data
 * @param {string} id - Session ID
 * @returns {Promise<Object>} Deletion result
 */
async function deleteWithRelatedData(id) {
    try {
        await pgliteClient.transaction(getOrgId(), async (pglite) => {
            await pglite.query("DELETE FROM transcripts WHERE session_id = $1", [id]);
            await pglite.query("DELETE FROM ai_messages WHERE session_id = $1", [id]);
            await pglite.query("DELETE FROM summaries WHERE session_id = $1", [id]);
            await pglite.query("DELETE FROM sessions WHERE id = $1", [id]);
        });
        
        return { success: true };
    } catch (err) {
        console.error('PGLite: Failed to delete session with related data:', err);
        throw err;
    }
}

/**
 * End a session
 * @param {string} id - Session ID
 * @returns {Promise<Object>} Update result
 */
async function end(id) {
    const now = Math.floor(Date.now() / 1000);
    const query = `UPDATE sessions SET ended_at = $1, updated_at = $2 WHERE id = $3`;
    
    try {
        const result = await pgliteClient.runQuery(getOrgId(), query, [now, now, id]);
        return { changes: result.affectedRows || 0 };
    } catch (error) {
        console.error('PGLite: Failed to end session:', error);
        throw error;
    }
}

/**
 * Update session type
 * @param {string} id - Session ID
 * @param {string} type - New session type
 * @returns {Promise<Object>} Update result
 */
async function updateType(id, type) {
    const now = Math.floor(Date.now() / 1000);
    const query = 'UPDATE sessions SET session_type = $1, updated_at = $2 WHERE id = $3';
    
    try {
        const result = await pgliteClient.runQuery(getOrgId(), query, [type, now, id]);
        return { changes: result.affectedRows || 0 };
    } catch (error) {
        console.error('PGLite: Failed to update session type:', error);
        throw error;
    }
}

/**
 * Touch session (update last activity)
 * @param {string} id - Session ID
 * @returns {Promise<Object>} Update result
 */
async function touch(id) {
    const now = Math.floor(Date.now() / 1000);
    const query = 'UPDATE sessions SET updated_at = $1 WHERE id = $2';
    
    try {
        const result = await pgliteClient.runQuery(getOrgId(), query, [now, id]);
        return { changes: result.affectedRows || 0 };
    } catch (error) {
        console.error('PGLite: Failed to touch session:', error);
        throw error;
    }
}

/**
 * Get or create active session for user
 * @param {string} uid - User ID
 * @param {string} requestedType - Requested session type
 * @returns {Promise<string>} Session ID
 */
async function getOrCreateActive(uid, requestedType = 'ask') {
    try {
        // 1. Look for ANY active session for the user (ended_at IS NULL).
        //    Prefer 'listen' sessions over 'ask' sessions to ensure continuity.
        const findQuery = `
            SELECT id, session_type FROM sessions 
            WHERE uid = $1 AND ended_at IS NULL
            ORDER BY CASE session_type WHEN 'listen' THEN 1 WHEN 'ask' THEN 2 ELSE 3 END
            LIMIT 1
        `;

        const result = await pgliteClient.runQuery(getOrgId(), findQuery, [uid]);
        const activeSession = result.rows && result.rows.length > 0 ? result.rows[0] : null;

        if (activeSession) {
            // An active session exists.
            console.log(`[Repo] Found active session ${activeSession.id} of type ${activeSession.session_type}`);
            
            // 2. Promotion Logic: If it's an 'ask' session and we need 'listen', promote it.
            if (activeSession.session_type === 'ask' && requestedType === 'listen') {
                await updateType(activeSession.id, 'listen');
                console.log(`[Repo] Promoted session ${activeSession.id} to 'listen' type.`);
            }

            // 3. Touch the session and return its ID.
            await touch(activeSession.id);
            return activeSession.id;
        } else {
            // 4. No active session found, create a new one.
            console.log(`[Repo] No active session for user ${uid}. Creating new '${requestedType}' session.`);
            return await create(uid, requestedType);
        }
    } catch (error) {
        console.error('PGLite: Failed to get or create active session:', error);
        throw error;
    }
}

/**
 * End all active sessions for a user
 * @param {string} uid - User ID
 * @returns {Promise<Object>} Update result
 */
async function endAllActiveSessions(uid) {
    const now = Math.floor(Date.now() / 1000);
    // Filter by uid to match the Firebase repository's behavior.
    const query = `UPDATE sessions SET ended_at = $1, updated_at = $2 WHERE ended_at IS NULL AND uid = $3`;
    
    try {
        const result = await pgliteClient.runQuery(getOrgId(), query, [now, now, uid]);
        console.log(`[Repo] Ended ${result.affectedRows || 0} active PGLite session(s) for user ${uid}.`);
        return { changes: result.affectedRows || 0 };
    } catch (err) {
        console.error('PGLite: Failed to end all active sessions:', err);
        throw err;
    }
}

module.exports = {
    getById,
    create,
    getAllByUserId,
    updateTitle,
    deleteWithRelatedData,
    end,
    updateType,
    touch,
    getOrCreateActive,
    endAllActiveSessions,
};