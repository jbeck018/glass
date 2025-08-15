/**
 * Team Conversation Service
 * Manages team-aware conversation history, context sharing, and collaborative annotations
 */

const { teamRepository } = require('../repositories/teamRepository');
const encryptionService = require('../../common/services/encryptionService');
const authService = require('../../common/services/authService');

class TeamConversationService {
    constructor() {
        this.conversationCache = new Map();
        this.contextCache = new Map();
        this.cacheTimeout = 10 * 60 * 1000; // 10 minutes
    }

    /**
     * Add team context to conversation
     * @param {string} sessionId - Session ID
     * @param {string} teamId - Team ID
     * @param {Object} conversationData - Conversation data
     * @returns {Promise<Object>} Enhanced conversation with team context
     */
    async addTeamContextToConversation(sessionId, teamId, conversationData) {
        try {
            const user = await authService.getCurrentUser();
            if (!user) throw new Error('User not authenticated');

            // Get team context
            const teamContext = await this.getTeamConversationContext(teamId, conversationData.question);
            
            // Enhanced conversation with team knowledge
            const enhancedConversation = {
                ...conversationData,
                teamContext: {
                    teamId,
                    relevantKnowledge: teamContext.knowledge,
                    relatedConversations: teamContext.conversations,
                    teamSuggestions: teamContext.suggestions,
                    collaborativeNotes: teamContext.notes
                },
                metadata: {
                    ...conversationData.metadata,
                    hasTeamContext: true,
                    teamMembers: await this.getActiveTeamMembers(teamId),
                    sharedAt: new Date().toISOString(),
                    sharedBy: user.uid
                }
            };

            // Store in team conversation history
            await this.storeTeamConversation(sessionId, teamId, enhancedConversation);

            return enhancedConversation;
        } catch (error) {
            console.error('Failed to add team context to conversation:', error);
            return conversationData; // Return original on error
        }
    }

    /**
     * Get team conversation context for a question
     * @param {string} teamId - Team ID
     * @param {string} question - Question to find context for
     * @returns {Promise<Object>} Team context
     */
    async getTeamConversationContext(teamId, question) {
        const cacheKey = `context:${teamId}:${this.hashQuestion(question)}`;
        
        if (this.contextCache.has(cacheKey)) {
            const cached = this.contextCache.get(cacheKey);
            if (Date.now() - cached.timestamp < this.cacheTimeout) {
                return cached.data;
            }
            this.contextCache.delete(cacheKey);
        }

        try {
            const [knowledge, conversations, suggestions, notes] = await Promise.all([
                this.searchTeamKnowledge(teamId, question),
                this.getRelatedConversations(teamId, question),
                this.generateTeamSuggestions(teamId, question),
                this.getTeamNotes(teamId, question)
            ]);

            const context = {
                knowledge: knowledge.slice(0, 5),
                conversations: conversations.slice(0, 3),
                suggestions: suggestions.slice(0, 3),
                notes: notes.slice(0, 3)
            };

            // Cache the result
            this.contextCache.set(cacheKey, {
                data: context,
                timestamp: Date.now()
            });

            return context;
        } catch (error) {
            console.error('Failed to get team conversation context:', error);
            return {
                knowledge: [],
                conversations: [],
                suggestions: [],
                notes: []
            };
        }
    }

    /**
     * Search team knowledge base for relevant information
     * @param {string} teamId - Team ID
     * @param {string} query - Search query
     * @returns {Promise<Array>} Relevant knowledge items
     */
    async searchTeamKnowledge(teamId, query) {
        try {
            // Extract keywords from query
            const keywords = this.extractKeywords(query);
            
            // Search team knowledge entries
            const results = await teamRepository.client.query(`
                SELECT 
                    id,
                    title,
                    content,
                    tags,
                    created_by,
                    created_at,
                    entry_type,
                    (
                        CASE 
                            WHEN LOWER(title) LIKE ANY($3) THEN 100
                            WHEN LOWER(content) LIKE ANY($3) THEN 75
                            WHEN tags && $4 THEN 50
                            ELSE 25
                        END
                    ) as relevance_score
                FROM team_knowledge_entries 
                WHERE team_id = $1 
                AND (
                    LOWER(title) LIKE ANY($3) OR 
                    LOWER(content) LIKE ANY($3) OR
                    tags && $4
                )
                ORDER BY relevance_score DESC, created_at DESC
                LIMIT $2
            `, [
                teamId,
                10,
                keywords.map(k => `%${k.toLowerCase()}%`),
                keywords
            ]);

            return results.rows.map(row => ({
                id: row.id,
                title: row.title,
                summary: this.createSummary(row.content, 150),
                relevanceScore: row.relevance_score,
                tags: row.tags || [],
                type: row.entry_type,
                createdAt: row.created_at,
                source: 'team_knowledge'
            }));
        } catch (error) {
            console.error('Failed to search team knowledge:', error);
            return [];
        }
    }

    /**
     * Get related conversations from team history
     * @param {string} teamId - Team ID
     * @param {string} question - Question to find related conversations for
     * @returns {Promise<Array>} Related conversations
     */
    async getRelatedConversations(teamId, question) {
        try {
            const keywords = this.extractKeywords(question);
            
            const results = await teamRepository.client.query(`
                SELECT DISTINCT
                    tc.session_id,
                    tc.question,
                    tc.response_preview,
                    tc.created_at,
                    tc.created_by,
                    u.display_name as author_name,
                    s.title as session_title,
                    (
                        CASE 
                            WHEN LOWER(tc.question) LIKE ANY($3) THEN 100
                            WHEN LOWER(tc.response_preview) LIKE ANY($3) THEN 75
                            WHEN tc.tags && $4 THEN 50
                            ELSE 25
                        END
                    ) as relevance_score
                FROM team_conversations tc
                JOIN users u ON tc.created_by = u.uid
                LEFT JOIN sessions s ON tc.session_id = s.id
                WHERE tc.team_id = $1 
                AND tc.created_at > NOW() - INTERVAL '30 days'
                AND (
                    LOWER(tc.question) LIKE ANY($3) OR
                    LOWER(tc.response_preview) LIKE ANY($3) OR
                    tc.tags && $4
                )
                ORDER BY relevance_score DESC, tc.created_at DESC
                LIMIT $2
            `, [
                teamId,
                5,
                keywords.map(k => `%${k.toLowerCase()}%`),
                keywords
            ]);

            return results.rows.map(row => ({
                sessionId: row.session_id,
                question: row.question,
                preview: row.response_preview,
                author: row.author_name,
                sessionTitle: row.session_title || 'Untitled Session',
                relevanceScore: row.relevance_score,
                createdAt: row.created_at,
                timeAgo: this.getTimeAgo(new Date(row.created_at))
            }));
        } catch (error) {
            console.error('Failed to get related conversations:', error);
            return [];
        }
    }

    /**
     * Generate team suggestions based on question and team history
     * @param {string} teamId - Team ID
     * @param {string} question - Question to generate suggestions for
     * @returns {Promise<Array>} Team suggestions
     */
    async generateTeamSuggestions(teamId, question) {
        try {
            // Get common patterns from team conversations
            const patterns = await teamRepository.client.query(`
                SELECT 
                    LOWER(SUBSTRING(question FROM 1 FOR 30)) as question_pattern,
                    COUNT(*) as frequency,
                    ARRAY_AGG(DISTINCT tags) FILTER (WHERE tags IS NOT NULL) as common_tags
                FROM team_conversations 
                WHERE team_id = $1 
                AND created_at > NOW() - INTERVAL '7 days'
                GROUP BY question_pattern
                HAVING COUNT(*) > 1
                ORDER BY frequency DESC
                LIMIT 5
            `, [teamId]);

            // Extract question topics
            const questionTopics = this.extractTopics(question);
            
            // Generate contextual suggestions
            const suggestions = patterns.rows.map(pattern => {
                return this.generateSuggestionFromPattern(pattern, questionTopics);
            }).filter(Boolean);

            // Add common team queries if not enough suggestions
            if (suggestions.length < 3) {
                const commonQueries = await this.getCommonTeamQueries(teamId);
                suggestions.push(...commonQueries.slice(0, 3 - suggestions.length));
            }

            return suggestions;
        } catch (error) {
            console.error('Failed to generate team suggestions:', error);
            return [];
        }
    }

    /**
     * Get team notes related to a question
     * @param {string} teamId - Team ID
     * @param {string} question - Question to find notes for
     * @returns {Promise<Array>} Related team notes
     */
    async getTeamNotes(teamId, question) {
        try {
            const keywords = this.extractKeywords(question);
            
            const results = await teamRepository.client.query(`
                SELECT 
                    tn.id,
                    tn.content,
                    tn.context,
                    tn.created_by,
                    tn.created_at,
                    u.display_name as author_name,
                    (
                        CASE 
                            WHEN LOWER(tn.content) LIKE ANY($3) THEN 100
                            WHEN LOWER(tn.context->>'question') LIKE ANY($3) THEN 75
                            ELSE 25
                        END
                    ) as relevance_score
                FROM team_notes tn
                JOIN users u ON tn.created_by = u.uid
                WHERE tn.team_id = $1 
                AND tn.created_at > NOW() - INTERVAL '14 days'
                AND (
                    LOWER(tn.content) LIKE ANY($3) OR
                    LOWER(tn.context->>'question') LIKE ANY($3)
                )
                ORDER BY relevance_score DESC, tn.created_at DESC
                LIMIT $2
            `, [
                teamId,
                5,
                keywords.map(k => `%${k.toLowerCase()}%`)
            ]);

            return results.rows.map(row => ({
                id: row.id,
                content: row.content,
                context: row.context,
                author: row.author_name,
                relevanceScore: row.relevance_score,
                createdAt: row.created_at,
                timeAgo: this.getTimeAgo(new Date(row.created_at))
            }));
        } catch (error) {
            console.error('Failed to get team notes:', error);
            return [];
        }
    }

    /**
     * Store team conversation in history
     * @param {string} sessionId - Session ID
     * @param {string} teamId - Team ID
     * @param {Object} conversationData - Conversation data
     * @returns {Promise<string>} Conversation ID
     */
    async storeTeamConversation(sessionId, teamId, conversationData) {
        try {
            const user = await authService.getCurrentUser();
            if (!user) throw new Error('User not authenticated');

            const conversationId = crypto.randomUUID?.() || `conv_${Date.now()}`;
            const tags = this.extractTags(conversationData.question, conversationData.response);

            await teamRepository.client.query(`
                INSERT INTO team_conversations (
                    id, team_id, session_id, question, response_preview, 
                    full_response, tags, metadata, created_by, created_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
            `, [
                conversationId,
                teamId,
                sessionId,
                conversationData.question,
                this.createSummary(conversationData.response, 300),
                conversationData.response,
                tags,
                JSON.stringify(conversationData.metadata || {}),
                user.uid
            ]);

            return conversationId;
        } catch (error) {
            console.error('Failed to store team conversation:', error);
            throw error;
        }
    }

    /**
     * Get active team members
     * @param {string} teamId - Team ID
     * @returns {Promise<Array>} Active team members
     */
    async getActiveTeamMembers(teamId) {
        try {
            const results = await teamRepository.client.query(`
                SELECT 
                    tm.user_id,
                    u.display_name,
                    u.email,
                    tm.role,
                    tm.last_active_at
                FROM team_members tm
                JOIN users u ON tm.user_id = u.uid
                WHERE tm.team_id = $1 
                AND tm.status = 'active'
                AND tm.last_active_at > NOW() - INTERVAL '24 hours'
                ORDER BY tm.last_active_at DESC
            `, [teamId]);

            return results.rows.map(row => ({
                id: row.user_id,
                name: row.display_name,
                email: row.email,
                role: row.role,
                lastActive: row.last_active_at
            }));
        } catch (error) {
            console.error('Failed to get active team members:', error);
            return [];
        }
    }

    /**
     * Add collaborative annotation to conversation
     * @param {string} conversationId - Conversation ID
     * @param {string} teamId - Team ID
     * @param {Object} annotation - Annotation data
     * @returns {Promise<string>} Annotation ID
     */
    async addCollaborativeAnnotation(conversationId, teamId, annotation) {
        try {
            const user = await authService.getCurrentUser();
            if (!user) throw new Error('User not authenticated');

            const annotationId = crypto.randomUUID?.() || `annotation_${Date.now()}`;

            await teamRepository.client.query(`
                INSERT INTO conversation_annotations (
                    id, conversation_id, team_id, annotation_type, 
                    content, position, metadata, created_by, created_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
            `, [
                annotationId,
                conversationId,
                teamId,
                annotation.type || 'comment',
                annotation.content,
                JSON.stringify(annotation.position || {}),
                JSON.stringify(annotation.metadata || {}),
                user.uid
            ]);

            return annotationId;
        } catch (error) {
            console.error('Failed to add collaborative annotation:', error);
            throw error;
        }
    }

    /**
     * Get conversation history with team context
     * @param {string} teamId - Team ID
     * @param {Object} options - Query options
     * @returns {Promise<Array>} Conversation history
     */
    async getTeamConversationHistory(teamId, options = {}) {
        try {
            const { limit = 20, offset = 0, since, searchQuery } = options;
            
            let whereClause = 'WHERE tc.team_id = $1';
            let params = [teamId];
            let paramCount = 1;

            if (since) {
                whereClause += ` AND tc.created_at >= $${++paramCount}`;
                params.push(since);
            }

            if (searchQuery) {
                whereClause += ` AND (
                    LOWER(tc.question) LIKE $${++paramCount} OR 
                    LOWER(tc.response_preview) LIKE $${++paramCount}
                )`;
                params.push(`%${searchQuery.toLowerCase()}%`, `%${searchQuery.toLowerCase()}%`);
                paramCount++;
            }

            const results = await teamRepository.client.query(`
                SELECT 
                    tc.*,
                    u.display_name as author_name,
                    s.title as session_title,
                    COUNT(ca.id) as annotation_count
                FROM team_conversations tc
                JOIN users u ON tc.created_by = u.uid
                LEFT JOIN sessions s ON tc.session_id = s.id
                LEFT JOIN conversation_annotations ca ON tc.id = ca.conversation_id
                ${whereClause}
                GROUP BY tc.id, u.display_name, s.title
                ORDER BY tc.created_at DESC
                LIMIT $${++paramCount} OFFSET $${++paramCount}
            `, [...params, limit, offset]);

            return results.rows.map(row => ({
                id: row.id,
                sessionId: row.session_id,
                question: row.question,
                responsePreview: row.response_preview,
                fullResponse: row.full_response,
                tags: row.tags || [],
                metadata: row.metadata || {},
                author: row.author_name,
                sessionTitle: row.session_title,
                annotationCount: parseInt(row.annotation_count),
                createdAt: row.created_at,
                timeAgo: this.getTimeAgo(new Date(row.created_at))
            }));
        } catch (error) {
            console.error('Failed to get team conversation history:', error);
            return [];
        }
    }

    // Utility Methods

    extractKeywords(text) {
        const stopWords = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by']);
        return text.toLowerCase()
            .replace(/[^\w\s]/g, ' ')
            .split(/\s+/)
            .filter(word => word.length > 2 && !stopWords.has(word))
            .slice(0, 10);
    }

    extractTags(question, response) {
        const commonTags = ['bug', 'feature', 'help', 'tutorial', 'api', 'ui', 'performance', 'security', 'integration'];
        const text = (question + ' ' + response).toLowerCase();
        return commonTags.filter(tag => text.includes(tag));
    }

    extractTopics(text) {
        // Simple topic extraction - could be enhanced with NLP
        const topicKeywords = {
            'technical': ['code', 'api', 'bug', 'error', 'function', 'method', 'class', 'database'],
            'ui': ['interface', 'design', 'layout', 'button', 'form', 'page', 'component'],
            'performance': ['slow', 'fast', 'optimize', 'speed', 'memory', 'cpu', 'performance'],
            'integration': ['connect', 'integrate', 'sync', 'import', 'export', 'webhook']
        };

        const textLower = text.toLowerCase();
        const topics = [];

        for (const [topic, keywords] of Object.entries(topicKeywords)) {
            if (keywords.some(keyword => textLower.includes(keyword))) {
                topics.push(topic);
            }
        }

        return topics;
    }

    hashQuestion(question) {
        // Simple hash for caching
        return question.toLowerCase().replace(/[^\w]/g, '').substring(0, 50);
    }

    createSummary(text, maxLength) {
        if (text.length <= maxLength) return text;
        return text.substring(0, maxLength - 3) + '...';
    }

    getTimeAgo(date) {
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMins / 60);
        const diffDays = Math.floor(diffHours / 24);

        if (diffMins < 1) return 'just now';
        if (diffMins === 1) return '1 minute ago';
        if (diffMins < 60) return `${diffMins} minutes ago`;
        if (diffHours === 1) return '1 hour ago';
        if (diffHours < 24) return `${diffHours} hours ago`;
        if (diffDays === 1) return '1 day ago';
        if (diffDays < 7) return `${diffDays} days ago`;
        
        return date.toLocaleDateString();
    }

    generateSuggestionFromPattern(pattern, questionTopics) {
        // Generate contextual suggestions based on patterns and topics
        const basePattern = pattern.question_pattern;
        const frequency = pattern.frequency;
        const commonTags = pattern.common_tags || [];

        if (questionTopics.some(topic => commonTags.includes(topic))) {
            return `Similar to ${frequency} recent team discussions: ${basePattern}`;
        }

        return null;
    }

    async getCommonTeamQueries(teamId) {
        try {
            const results = await teamRepository.client.query(`
                SELECT question, COUNT(*) as frequency
                FROM team_conversations 
                WHERE team_id = $1 
                AND created_at > NOW() - INTERVAL '30 days'
                GROUP BY question
                ORDER BY frequency DESC
                LIMIT 5
            `, [teamId]);

            return results.rows.map(row => row.question);
        } catch (error) {
            console.error('Failed to get common team queries:', error);
            return [];
        }
    }
}

module.exports = TeamConversationService;