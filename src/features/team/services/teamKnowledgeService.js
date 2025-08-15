/**
 * Team Knowledge Base Service
 * Manages team knowledge base, search, indexing, and smart recommendations
 */

const { teamRepository } = require('../repositories/teamRepository');
const encryptionService = require('../../common/services/encryptionService');
const authService = require('../../common/services/authService');

class TeamKnowledgeService {
    constructor() {
        this.searchCache = new Map();
        this.recommendationCache = new Map();
        this.cacheTimeout = 5 * 60 * 1000; // 5 minutes
        this.indexingQueue = [];
        this.isIndexing = false;
    }

    /**
     * Add knowledge entry to team knowledge base
     * @param {string} teamId - Team ID
     * @param {Object} entryData - Knowledge entry data
     * @returns {Promise<Object>} Created knowledge entry
     */
    async addKnowledgeEntry(teamId, entryData) {
        try {
            const user = await authService.getCurrentUser();
            if (!user) throw new Error('User not authenticated');

            // Validate entry data
            if (!entryData.title || !entryData.content) {
                throw new Error('Title and content are required');
            }

            const entryId = crypto.randomUUID?.() || `knowledge_${Date.now()}`;
            const tags = entryData.tags || this.extractTags(entryData.title + ' ' + entryData.content);
            const searchKeywords = this.extractSearchKeywords(entryData.title, entryData.content);

            const knowledgeEntry = {
                id: entryId,
                team_id: teamId,
                title: entryData.title,
                content: entryData.content,
                summary: entryData.summary || this.generateSummary(entryData.content),
                entry_type: entryData.type || 'general',
                tags: tags,
                search_keywords: searchKeywords,
                visibility: entryData.visibility || 'team',
                source_type: entryData.sourceType || 'manual',
                source_id: entryData.sourceId || null,
                metadata: JSON.stringify(entryData.metadata || {}),
                created_by: user.uid,
                created_at: new Date(),
                updated_at: new Date()
            };

            await teamRepository.client.query(`
                INSERT INTO team_knowledge_entries (
                    id, team_id, title, content, summary, entry_type, tags, 
                    search_keywords, visibility, source_type, source_id, 
                    metadata, created_by, created_at, updated_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
            `, [
                knowledgeEntry.id,
                knowledgeEntry.team_id,
                knowledgeEntry.title,
                knowledgeEntry.content,
                knowledgeEntry.summary,
                knowledgeEntry.entry_type,
                knowledgeEntry.tags,
                knowledgeEntry.search_keywords,
                knowledgeEntry.visibility,
                knowledgeEntry.source_type,
                knowledgeEntry.source_id,
                knowledgeEntry.metadata,
                knowledgeEntry.created_by,
                knowledgeEntry.created_at,
                knowledgeEntry.updated_at
            ]);

            // Queue for indexing
            this.queueForIndexing(entryId, teamId);

            // Clear related caches
            this.clearKnowledgeCache(teamId);

            return knowledgeEntry;
        } catch (error) {
            console.error('Failed to add knowledge entry:', error);
            throw error;
        }
    }

    /**
     * Search team knowledge base
     * @param {string} teamId - Team ID
     * @param {string} query - Search query
     * @param {Object} options - Search options
     * @returns {Promise<Array>} Search results
     */
    async searchKnowledgeBase(teamId, query, options = {}) {
        const cacheKey = `search:${teamId}:${query}:${JSON.stringify(options)}`;
        
        if (this.searchCache.has(cacheKey)) {
            const cached = this.searchCache.get(cacheKey);
            if (Date.now() - cached.timestamp < this.cacheTimeout) {
                return cached.data;
            }
            this.searchCache.delete(cacheKey);
        }

        try {
            const {
                limit = 10,
                offset = 0,
                type = null,
                tags = [],
                sortBy = 'relevance',
                includeArchived = false
            } = options;

            const searchTerms = this.processSearchQuery(query);
            const searchConditions = this.buildSearchConditions(searchTerms, type, tags, includeArchived);
            
            let params = [teamId];
            let paramCount = 1;

            // Build dynamic query
            let querySQL = `
                SELECT 
                    ke.*,
                    u.display_name as author_name,
                    (
                        ${this.buildRelevanceScore(searchTerms, paramCount)}
                    ) as relevance_score
                FROM team_knowledge_entries ke
                JOIN users u ON ke.created_by = u.uid
                WHERE ke.team_id = $1
            `;

            // Add search conditions
            if (searchConditions.length > 0) {
                querySQL += ` AND (${searchConditions.join(' OR ')})`;
            }

            // Add type filter
            if (type) {
                querySQL += ` AND ke.entry_type = $${++paramCount}`;
                params.push(type);
            }

            // Add tags filter
            if (tags.length > 0) {
                querySQL += ` AND ke.tags && $${++paramCount}`;
                params.push(tags);
            }

            // Add visibility filter
            querySQL += ` AND ke.visibility IN ('team', 'public')`;

            // Add archived filter
            if (!includeArchived) {
                querySQL += ` AND (ke.archived_at IS NULL OR ke.archived_at = '')`;
            }

            // Add ordering
            if (sortBy === 'relevance') {
                querySQL += ` ORDER BY relevance_score DESC, ke.updated_at DESC`;
            } else if (sortBy === 'recent') {
                querySQL += ` ORDER BY ke.updated_at DESC`;
            } else if (sortBy === 'popular') {
                querySQL += ` ORDER BY ke.view_count DESC, ke.updated_at DESC`;
            }

            querySQL += ` LIMIT $${++paramCount} OFFSET $${++paramCount}`;
            params.push(limit, offset);

            const results = await teamRepository.client.query(querySQL, params);

            const searchResults = results.rows.map(row => ({
                id: row.id,
                title: row.title,
                summary: row.summary,
                content: row.content,
                type: row.entry_type,
                tags: row.tags || [],
                author: row.author_name,
                relevanceScore: Math.round(row.relevance_score || 0),
                viewCount: row.view_count || 0,
                createdAt: row.created_at,
                updatedAt: row.updated_at,
                sourceType: row.source_type,
                metadata: JSON.parse(row.metadata || '{}')
            }));

            // Update view counts for clicked results
            await this.updateViewCounts(searchResults.slice(0, 3).map(r => r.id));

            // Cache results
            this.searchCache.set(cacheKey, {
                data: searchResults,
                timestamp: Date.now()
            });

            return searchResults;
        } catch (error) {
            console.error('Failed to search knowledge base:', error);
            return [];
        }
    }

    /**
     * Get knowledge recommendations for a context
     * @param {string} teamId - Team ID
     * @param {string} context - Context string
     * @param {Object} options - Recommendation options
     * @returns {Promise<Array>} Knowledge recommendations
     */
    async getKnowledgeRecommendations(teamId, context, options = {}) {
        const cacheKey = `recommendations:${teamId}:${this.hashString(context)}`;
        
        if (this.recommendationCache.has(cacheKey)) {
            const cached = this.recommendationCache.get(cacheKey);
            if (Date.now() - cached.timestamp < this.cacheTimeout) {
                return cached.data;
            }
            this.recommendationCache.delete(cacheKey);
        }

        try {
            const { limit = 5, excludeIds = [] } = options;
            
            // Extract key concepts from context
            const concepts = this.extractConcepts(context);
            
            // Get recommendations based on multiple factors
            const [
                conceptBased,
                tagBased,
                popularContent,
                recentContent
            ] = await Promise.all([
                this.getConceptBasedRecommendations(teamId, concepts, limit),
                this.getTagBasedRecommendations(teamId, concepts, limit),
                this.getPopularContent(teamId, limit),
                this.getRecentContent(teamId, limit)
            ]);

            // Combine and score recommendations
            const allRecommendations = this.combineRecommendations([
                { items: conceptBased, weight: 0.4, type: 'concept' },
                { items: tagBased, weight: 0.3, type: 'tag' },
                { items: popularContent, weight: 0.2, type: 'popular' },
                { items: recentContent, weight: 0.1, type: 'recent' }
            ]);

            // Filter out excluded items and duplicates
            const filteredRecommendations = allRecommendations
                .filter(item => !excludeIds.includes(item.id))
                .slice(0, limit);

            // Cache results
            this.recommendationCache.set(cacheKey, {
                data: filteredRecommendations,
                timestamp: Date.now()
            });

            return filteredRecommendations;
        } catch (error) {
            console.error('Failed to get knowledge recommendations:', error);
            return [];
        }
    }

    /**
     * Auto-generate knowledge entries from conversations
     * @param {string} teamId - Team ID
     * @param {Array} conversations - Conversations to process
     * @returns {Promise<Array>} Generated knowledge entries
     */
    async autoGenerateKnowledgeEntries(teamId, conversations) {
        try {
            const knowledgeEntries = [];
            
            for (const conversation of conversations) {
                // Skip if conversation is too short or low quality
                if (!this.isKnowledgeWorthy(conversation)) {
                    continue;
                }

                // Extract knowledge from conversation
                const extractedKnowledge = this.extractKnowledgeFromConversation(conversation);
                
                if (extractedKnowledge) {
                    const entryData = {
                        title: extractedKnowledge.title,
                        content: extractedKnowledge.content,
                        summary: extractedKnowledge.summary,
                        type: 'conversation',
                        tags: extractedKnowledge.tags,
                        sourceType: 'auto_generated',
                        sourceId: conversation.id,
                        metadata: {
                            originalQuestion: conversation.question,
                            confidence: extractedKnowledge.confidence,
                            generatedAt: new Date().toISOString()
                        }
                    };

                    const entry = await this.addKnowledgeEntry(teamId, entryData);
                    knowledgeEntries.push(entry);
                }
            }

            return knowledgeEntries;
        } catch (error) {
            console.error('Failed to auto-generate knowledge entries:', error);
            return [];
        }
    }

    /**
     * Update knowledge entry
     * @param {string} teamId - Team ID
     * @param {string} entryId - Entry ID
     * @param {Object} updateData - Update data
     * @returns {Promise<Object>} Updated entry
     */
    async updateKnowledgeEntry(teamId, entryId, updateData) {
        try {
            const user = await authService.getCurrentUser();
            if (!user) throw new Error('User not authenticated');

            // Verify user has permission to update
            const canUpdate = await this.canUserUpdateEntry(teamId, entryId, user.uid);
            if (!canUpdate) {
                throw new Error('Insufficient permissions to update knowledge entry');
            }

            const updateFields = [];
            const params = [entryId, teamId];
            let paramCount = 2;

            // Build dynamic update query
            if (updateData.title) {
                updateFields.push(`title = $${++paramCount}`);
                params.push(updateData.title);
            }

            if (updateData.content) {
                updateFields.push(`content = $${++paramCount}`);
                params.push(updateData.content);
                
                // Regenerate summary and keywords
                updateFields.push(`summary = $${++paramCount}`);
                params.push(this.generateSummary(updateData.content));
                
                updateFields.push(`search_keywords = $${++paramCount}`);
                params.push(this.extractSearchKeywords(updateData.title || '', updateData.content));
            }

            if (updateData.tags) {
                updateFields.push(`tags = $${++paramCount}`);
                params.push(updateData.tags);
            }

            if (updateData.type) {
                updateFields.push(`entry_type = $${++paramCount}`);
                params.push(updateData.type);
            }

            if (updateData.visibility) {
                updateFields.push(`visibility = $${++paramCount}`);
                params.push(updateData.visibility);
            }

            updateFields.push(`updated_at = NOW()`);
            updateFields.push(`updated_by = $${++paramCount}`);
            params.push(user.uid);

            const updateQuery = `
                UPDATE team_knowledge_entries 
                SET ${updateFields.join(', ')}
                WHERE id = $1 AND team_id = $2
                RETURNING *
            `;

            const result = await teamRepository.client.query(updateQuery, params);
            
            if (result.rows.length === 0) {
                throw new Error('Knowledge entry not found or not updated');
            }

            // Queue for re-indexing
            this.queueForIndexing(entryId, teamId);

            // Clear caches
            this.clearKnowledgeCache(teamId);

            return result.rows[0];
        } catch (error) {
            console.error('Failed to update knowledge entry:', error);
            throw error;
        }
    }

    /**
     * Delete knowledge entry
     * @param {string} teamId - Team ID
     * @param {string} entryId - Entry ID
     * @returns {Promise<boolean>} Success status
     */
    async deleteKnowledgeEntry(teamId, entryId) {
        try {
            const user = await authService.getCurrentUser();
            if (!user) throw new Error('User not authenticated');

            // Verify user has permission to delete
            const canDelete = await this.canUserDeleteEntry(teamId, entryId, user.uid);
            if (!canDelete) {
                throw new Error('Insufficient permissions to delete knowledge entry');
            }

            // Soft delete
            await teamRepository.client.query(`
                UPDATE team_knowledge_entries 
                SET archived_at = NOW(), archived_by = $3
                WHERE id = $1 AND team_id = $2
            `, [entryId, teamId, user.uid]);

            // Clear caches
            this.clearKnowledgeCache(teamId);

            return true;
        } catch (error) {
            console.error('Failed to delete knowledge entry:', error);
            return false;
        }
    }

    // Private Methods

    processSearchQuery(query) {
        return query.toLowerCase()
            .replace(/[^\w\s]/g, ' ')
            .split(/\s+/)
            .filter(term => term.length > 2)
            .slice(0, 10);
    }

    buildSearchConditions(searchTerms, type, tags, includeArchived) {
        const conditions = [];
        
        if (searchTerms.length > 0) {
            const termConditions = searchTerms.map((_, index) => 
                `(LOWER(ke.title) LIKE $${index + 2} OR LOWER(ke.content) LIKE $${index + 2} OR LOWER(ke.summary) LIKE $${index + 2})`
            );
            conditions.push(`(${termConditions.join(' OR ')})`);
        }

        return conditions;
    }

    buildRelevanceScore(searchTerms, startParamIndex) {
        if (searchTerms.length === 0) {
            return '1';
        }

        const relevanceConditions = searchTerms.map((_, index) => {
            const paramIndex = startParamIndex + index + 1;
            return `
                CASE 
                    WHEN LOWER(ke.title) LIKE $${paramIndex} THEN 100
                    WHEN LOWER(ke.summary) LIKE $${paramIndex} THEN 75
                    WHEN LOWER(ke.content) LIKE $${paramIndex} THEN 50
                    ELSE 0
                END
            `;
        });

        return relevanceConditions.join(' + ');
    }

    extractTags(text) {
        const commonTags = [
            'api', 'ui', 'database', 'authentication', 'security', 'performance',
            'integration', 'bug', 'feature', 'tutorial', 'troubleshooting',
            'configuration', 'deployment', 'testing', 'documentation'
        ];
        
        const textLower = text.toLowerCase();
        return commonTags.filter(tag => textLower.includes(tag));
    }

    extractSearchKeywords(title, content) {
        const stopWords = new Set([
            'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 
            'of', 'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'have', 
            'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should'
        ]);

        const allText = (title + ' ' + content).toLowerCase();
        const words = allText.replace(/[^\w\s]/g, ' ').split(/\s+/);
        
        return words
            .filter(word => word.length > 2 && !stopWords.has(word))
            .slice(0, 50);
    }

    generateSummary(content, maxLength = 200) {
        // Extract first few sentences or truncate to max length
        const sentences = content.match(/[^\.!?]+[\.!?]+/g) || [content];
        
        let summary = '';
        for (const sentence of sentences) {
            if ((summary + sentence).length <= maxLength) {
                summary += sentence;
            } else {
                break;
            }
        }
        
        if (summary.length === 0) {
            summary = content.substring(0, maxLength - 3) + '...';
        }
        
        return summary.trim();
    }

    extractConcepts(context) {
        // Simple concept extraction - could be enhanced with NLP
        const conceptPatterns = {
            'error_handling': ['error', 'exception', 'try', 'catch', 'throw'],
            'authentication': ['auth', 'login', 'user', 'session', 'token'],
            'database': ['db', 'query', 'sql', 'table', 'record'],
            'api': ['api', 'endpoint', 'request', 'response', 'http'],
            'ui': ['ui', 'interface', 'component', 'render', 'display']
        };

        const contextLower = context.toLowerCase();
        const concepts = [];

        for (const [concept, keywords] of Object.entries(conceptPatterns)) {
            if (keywords.some(keyword => contextLower.includes(keyword))) {
                concepts.push(concept);
            }
        }

        return concepts;
    }

    async getConceptBasedRecommendations(teamId, concepts, limit) {
        if (concepts.length === 0) return [];

        try {
            const results = await teamRepository.client.query(`
                SELECT ke.*, u.display_name as author_name,
                       (
                           SELECT COUNT(*) 
                           FROM unnest(ke.tags) as tag 
                           WHERE tag = ANY($2)
                       ) as concept_matches
                FROM team_knowledge_entries ke
                JOIN users u ON ke.created_by = u.uid
                WHERE ke.team_id = $1 
                AND ke.tags && $2
                AND (ke.archived_at IS NULL OR ke.archived_at = '')
                ORDER BY concept_matches DESC, ke.view_count DESC
                LIMIT $3
            `, [teamId, concepts, limit]);

            return results.rows.map(row => ({
                id: row.id,
                title: row.title,
                summary: row.summary,
                tags: row.tags || [],
                author: row.author_name,
                score: row.concept_matches * 25,
                reason: 'concept_match'
            }));
        } catch (error) {
            console.error('Failed to get concept-based recommendations:', error);
            return [];
        }
    }

    async getTagBasedRecommendations(teamId, concepts, limit) {
        // Similar implementation to concept-based but with different scoring
        return [];
    }

    async getPopularContent(teamId, limit) {
        try {
            const results = await teamRepository.client.query(`
                SELECT ke.*, u.display_name as author_name
                FROM team_knowledge_entries ke
                JOIN users u ON ke.created_by = u.uid
                WHERE ke.team_id = $1 
                AND (ke.archived_at IS NULL OR ke.archived_at = '')
                ORDER BY ke.view_count DESC, ke.updated_at DESC
                LIMIT $2
            `, [teamId, limit]);

            return results.rows.map(row => ({
                id: row.id,
                title: row.title,
                summary: row.summary,
                tags: row.tags || [],
                author: row.author_name,
                score: Math.min(row.view_count * 5, 100),
                reason: 'popular'
            }));
        } catch (error) {
            console.error('Failed to get popular content:', error);
            return [];
        }
    }

    async getRecentContent(teamId, limit) {
        try {
            const results = await teamRepository.client.query(`
                SELECT ke.*, u.display_name as author_name
                FROM team_knowledge_entries ke
                JOIN users u ON ke.created_by = u.uid
                WHERE ke.team_id = $1 
                AND ke.created_at > NOW() - INTERVAL '7 days'
                AND (ke.archived_at IS NULL OR ke.archived_at = '')
                ORDER BY ke.created_at DESC
                LIMIT $2
            `, [teamId, limit]);

            return results.rows.map(row => ({
                id: row.id,
                title: row.title,
                summary: row.summary,
                tags: row.tags || [],
                author: row.author_name,
                score: 30,
                reason: 'recent'
            }));
        } catch (error) {
            console.error('Failed to get recent content:', error);
            return [];
        }
    }

    combineRecommendations(recommendationSets) {
        const scoreMap = new Map();
        const itemMap = new Map();

        // Combine scores from different recommendation types
        recommendationSets.forEach(({ items, weight, type }) => {
            items.forEach(item => {
                const currentScore = scoreMap.get(item.id) || 0;
                const weightedScore = item.score * weight;
                
                scoreMap.set(item.id, currentScore + weightedScore);
                
                if (!itemMap.has(item.id)) {
                    itemMap.set(item.id, { ...item, reasons: [type] });
                } else {
                    itemMap.get(item.id).reasons.push(type);
                }
            });
        });

        // Convert to array and sort by combined score
        return Array.from(itemMap.values())
            .map(item => ({
                ...item,
                combinedScore: scoreMap.get(item.id)
            }))
            .sort((a, b) => b.combinedScore - a.combinedScore);
    }

    isKnowledgeWorthy(conversation) {
        // Determine if a conversation is worth extracting as knowledge
        const minQuestionLength = 10;
        const minResponseLength = 50;
        
        return conversation.question.length >= minQuestionLength &&
               conversation.response.length >= minResponseLength &&
               !conversation.question.toLowerCase().includes('hello') &&
               !conversation.question.toLowerCase().includes('thanks');
    }

    extractKnowledgeFromConversation(conversation) {
        // Extract structured knowledge from conversation
        try {
            const title = this.generateTitleFromQuestion(conversation.question);
            const content = this.formatConversationAsKnowledge(conversation);
            const summary = this.generateSummary(content);
            const tags = this.extractTags(conversation.question + ' ' + conversation.response);
            const confidence = this.calculateExtractionConfidence(conversation);

            if (confidence < 0.6) {
                return null; // Skip low-confidence extractions
            }

            return {
                title,
                content,
                summary,
                tags,
                confidence
            };
        } catch (error) {
            console.error('Failed to extract knowledge from conversation:', error);
            return null;
        }
    }

    generateTitleFromQuestion(question) {
        // Convert question to a knowledge base title
        const cleanQuestion = question.replace(/^(how|what|why|when|where|can|could|should|would)\s+/i, '');
        const words = cleanQuestion.split(' ').slice(0, 8);
        return words.join(' ').replace(/\?$/, '');
    }

    formatConversationAsKnowledge(conversation) {
        return `**Question:** ${conversation.question}\n\n**Answer:** ${conversation.response}`;
    }

    calculateExtractionConfidence(conversation) {
        let confidence = 0.5; // Base confidence
        
        // Boost for technical terms
        const technicalTerms = ['api', 'function', 'error', 'code', 'database', 'server'];
        if (technicalTerms.some(term => 
            conversation.question.toLowerCase().includes(term) || 
            conversation.response.toLowerCase().includes(term)
        )) {
            confidence += 0.2;
        }
        
        // Boost for code blocks
        if (conversation.response.includes('```') || conversation.response.includes('`')) {
            confidence += 0.2;
        }
        
        // Boost for detailed responses
        if (conversation.response.length > 200) {
            confidence += 0.1;
        }
        
        return Math.min(confidence, 1.0);
    }

    async updateViewCounts(entryIds) {
        if (entryIds.length === 0) return;
        
        try {
            await teamRepository.client.query(`
                UPDATE team_knowledge_entries 
                SET view_count = view_count + 1
                WHERE id = ANY($1)
            `, [entryIds]);
        } catch (error) {
            console.error('Failed to update view counts:', error);
        }
    }

    async canUserUpdateEntry(teamId, entryId, userId) {
        try {
            const result = await teamRepository.client.query(`
                SELECT ke.created_by, tm.role
                FROM team_knowledge_entries ke
                JOIN team_members tm ON tm.team_id = ke.team_id AND tm.user_id = $3
                WHERE ke.id = $1 AND ke.team_id = $2
            `, [entryId, teamId, userId]);

            if (result.rows.length === 0) return false;
            
            const entry = result.rows[0];
            return entry.created_by === userId || entry.role === 'admin';
        } catch (error) {
            console.error('Failed to check update permissions:', error);
            return false;
        }
    }

    async canUserDeleteEntry(teamId, entryId, userId) {
        // Same logic as update for now
        return this.canUserUpdateEntry(teamId, entryId, userId);
    }

    queueForIndexing(entryId, teamId) {
        this.indexingQueue.push({ entryId, teamId, timestamp: Date.now() });
        
        if (!this.isIndexing) {
            this.processIndexingQueue();
        }
    }

    async processIndexingQueue() {
        if (this.isIndexing || this.indexingQueue.length === 0) return;
        
        this.isIndexing = true;
        
        try {
            while (this.indexingQueue.length > 0) {
                const item = this.indexingQueue.shift();
                await this.indexKnowledgeEntry(item.entryId, item.teamId);
                
                // Small delay to avoid overwhelming the database
                await new Promise(resolve => setTimeout(resolve, 100));
            }
        } catch (error) {
            console.error('Error processing indexing queue:', error);
        } finally {
            this.isIndexing = false;
        }
    }

    async indexKnowledgeEntry(entryId, teamId) {
        // Placeholder for advanced indexing logic
        // Could implement full-text search indexing, vector embeddings, etc.
        console.log(`Indexing knowledge entry ${entryId} for team ${teamId}`);
    }

    clearKnowledgeCache(teamId) {
        const keysToDelete = [];
        
        for (const key of this.searchCache.keys()) {
            if (key.includes(teamId)) {
                keysToDelete.push(key);
            }
        }
        
        for (const key of this.recommendationCache.keys()) {
            if (key.includes(teamId)) {
                keysToDelete.push(key);
            }
        }
        
        keysToDelete.forEach(key => {
            this.searchCache.delete(key);
            this.recommendationCache.delete(key);
        });
    }

    hashString(str) {
        // Simple hash for caching
        return str.toLowerCase().replace(/[^\w]/g, '').substring(0, 50);
    }
}

module.exports = TeamKnowledgeService;