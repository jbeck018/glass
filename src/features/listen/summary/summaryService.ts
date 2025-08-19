/**
 * Summary Service
 * Handles conversation analysis and summary generation using AI
 * Tracks conversation history and provides structured insights
 */

// TypeScript errors suppressed during migration
import { BrowserWindow } from 'electron';
import { getSystemPrompt } from '../../common/prompts/promptBuilder';
import { createLLM } from '../../common/ai/factory';
import sessionRepository from '../../common/repositories/session';
import summaryRepository from './repositories';
import modelStateService from '../../common/services/modelStateService';

// =============================================================================
// Interface Definitions
// =============================================================================

interface SummaryCallbacks {
  onAnalysisComplete?: (data: StructuredAnalysisData) => void;
  onStatusUpdate?: (status: string) => void;
}

interface ModelInfo {
  provider: string;
  model: string;
  apiKey: string;
}

interface TopicData {
  header: string;
  bullets: string[];
}

interface StructuredAnalysisData {
  summary: string[];
  topic: TopicData;
  actions: string[];
  followUps: string[];
}

interface AnalysisHistoryEntry {
  timestamp: number;
  data: StructuredAnalysisData;
  conversationLength: number;
}

interface SaveSummaryParams {
  sessionId: string;
  text: string;
  tldr: string;
  bullet_json: string;
  action_json: string;
  model: string;
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface LLMOptions {
  apiKey: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
  usePortkey?: boolean;
  portkeyVirtualKey?: string;
}

interface LLMCompletion {
  content: string;
}

interface LLM {
  chat(messages: ChatMessage[]): Promise<LLMCompletion>;
}

interface WindowPool {
  get(name: string): BrowserWindow | undefined;
}

interface WindowManager {
  windowPool?: WindowPool;
}

interface CurrentAnalysisData {
  previousResult: StructuredAnalysisData | null;
  history: AnalysisHistoryEntry[];
  conversationLength: number;
}

// =============================================================================
// Service Implementation
// =============================================================================

export class SummaryService {
  private previousAnalysisResult: StructuredAnalysisData | null = null;
  private analysisHistory: AnalysisHistoryEntry[] = [];
  private conversationHistory: string[] = [];
  private currentSessionId: string | null = null;

  // Callbacks
  private onAnalysisComplete: ((data: StructuredAnalysisData) => void) | null = null;
  private onStatusUpdate: ((status: string) => void) | null = null;

  /**
   * Set callback functions for analysis events
   */
  public setCallbacks({ onAnalysisComplete, onStatusUpdate }: SummaryCallbacks): void {
    this.onAnalysisComplete = onAnalysisComplete || null;
    this.onStatusUpdate = onStatusUpdate || null;
  }

  /**
   * Set current session ID for summary operations
   */
  public setSessionId(sessionId: string): void {
    this.currentSessionId = sessionId;
  }

  /**
   * Send data to renderer process (Listen window only)
   */
  private sendToRenderer(channel: string, data: any): void {
    const { windowPool }: WindowManager = require('../../../window/windowManager');
    const listenWindow = windowPool?.get('listen');

    if (listenWindow && !listenWindow.isDestroyed()) {
      listenWindow.webContents.send(channel, data);
    }
  }

  /**
   * Add a conversation turn to the history
   */
  public addConversationTurn(speaker: string, text: string): void {
    const conversationText = `${speaker.toLowerCase()}: ${text.trim()}`;
    this.conversationHistory.push(conversationText);
    console.log(`💬 Added conversation text: ${conversationText}`);
    console.log(`📈 Total conversation history: ${this.conversationHistory.length} texts`);

    // Trigger analysis if needed
    this.triggerAnalysisIfNeeded();
  }

  /**
   * Get current conversation history
   */
  public getConversationHistory(): string[] {
    return this.conversationHistory;
  }

  /**
   * Reset conversation history and analysis state
   */
  public resetConversationHistory(): void {
    this.conversationHistory = [];
    this.previousAnalysisResult = null;
    this.analysisHistory = [];
    console.log('🔄 Conversation history and analysis state reset');
  }

  /**
   * Converts conversation history into text to include in the prompt.
   * @param conversationTexts - Array of conversation texts ["me: ~~~", "them: ~~~", ...]
   * @param maxTurns - Maximum number of recent turns to include
   * @returns Formatted conversation string for the prompt
   */
  private formatConversationForPrompt(conversationTexts: string[], maxTurns: number = 30): string {
    if (conversationTexts.length === 0) return '';
    return conversationTexts.slice(-maxTurns).join('\n');
  }

  /**
   * Generate analysis and structured data from conversation
   */
  public async makeOutlineAndRequests(
    conversationTexts: string[],
    maxTurns: number = 30
  ): Promise<StructuredAnalysisData | null> {
    console.log(`🔍 makeOutlineAndRequests called - conversationTexts: ${conversationTexts.length}`);

    if (conversationTexts.length === 0) {
      console.log('⚠️ No conversation texts available for analysis');
      return null;
    }

    const recentConversation = this.formatConversationForPrompt(conversationTexts, maxTurns);

    // Include previous analysis results in prompt
    let contextualPrompt = '';
    if (this.previousAnalysisResult) {
      contextualPrompt = `
Previous Analysis Context:
- Main Topic: ${this.previousAnalysisResult.topic.header}
- Key Points: ${this.previousAnalysisResult.summary.slice(0, 3).join(', ')}
- Last Actions: ${this.previousAnalysisResult.actions.slice(0, 2).join(', ')}

Please build upon this context while analyzing the new conversation segments.
`;
    }

    const basePrompt = getSystemPrompt('pickle_glass_analysis', '', false);
    const systemPrompt = basePrompt.replace('{{CONVERSATION_HISTORY}}', recentConversation);

    try {
      if (this.currentSessionId) {
        await sessionRepository.touch(this.currentSessionId);
      }

      const modelInfo = await modelStateService.getCurrentModelInfo('llm');
      if (!modelInfo || !modelInfo.apiKey) {
        throw new Error('AI model or API key is not configured.');
      }
      console.log(`🤖 Sending analysis request to ${modelInfo.provider} using model ${modelInfo.model}`);

      const messages: ChatMessage[] = [
        {
          role: 'system',
          content: systemPrompt,
        },
        {
          role: 'user',
          content: `${contextualPrompt}

Analyze the conversation and provide a structured summary. Format your response as follows:

**Summary Overview**
- Main discussion point with context

**Key Topic: [Topic Name]**
- First key insight
- Second key insight
- Third key insight

**Extended Explanation**
Provide 2-3 sentences explaining the context and implications.

**Suggested Questions**
1. First follow-up question?
2. Second follow-up question?
3. Third follow-up question?

Keep all points concise and build upon previous analysis if provided.`,
        },
      ];

      console.log('🤖 Sending analysis request to AI...');

      const llmOptions: LLMOptions = {
        apiKey: modelInfo.apiKey,
        model: modelInfo.model,
        temperature: 0.7,
        maxTokens: 1024,
        usePortkey: modelInfo.provider === 'openai-glass',
        portkeyVirtualKey: modelInfo.provider === 'openai-glass' ? modelInfo.apiKey : undefined,
      };

      const llm: LLM = createLLM(modelInfo.provider, llmOptions);
      const completion = await llm.chat(messages);

      const responseText = completion.content;
      console.log(`✅ Analysis response received: ${responseText}`);
      const structuredData = this.parseResponseText(responseText, this.previousAnalysisResult);

      if (this.currentSessionId) {
        try {
          // Get session to extract uid
          const session = await sessionRepository.getById(this.currentSessionId);
          if (session) {
            const saveParams = {
              uid: session.uid,
              sessionId: this.currentSessionId,
              text: responseText,
              tldr: structuredData.summary.join('\n'),
              bullet_json: JSON.stringify(structuredData.topic.bullets),
              action_json: JSON.stringify(structuredData.actions),
              model: modelInfo.model
            };
            await summaryRepository.saveSummary(saveParams);
          }
        } catch (err: any) {
          console.error('[DB] Failed to save summary:', err);
        }
      }

      // Store analysis results
      this.previousAnalysisResult = structuredData;
      this.analysisHistory.push({
        timestamp: Date.now(),
        data: structuredData,
        conversationLength: conversationTexts.length,
      });

      if (this.analysisHistory.length > 10) {
        this.analysisHistory.shift();
      }

      return structuredData;
    } catch (error: any) {
      console.error('❌ Error during analysis generation:', error.message);
      return this.previousAnalysisResult; // Return previous result on error
    }
  }

  /**
   * Parse AI response text into structured data
   */
  private parseResponseText(
    responseText: string,
    previousResult: StructuredAnalysisData | null
  ): StructuredAnalysisData {
    const structuredData: StructuredAnalysisData = {
      summary: [],
      topic: { header: '', bullets: [] },
      actions: [],
      followUps: ['✉️ Draft a follow-up email', '✅ Generate action items', '📝 Show summary'],
    };

    // Use previous result as default if available
    if (previousResult) {
      structuredData.topic.header = previousResult.topic.header;
      structuredData.summary = [...previousResult.summary];
    }

    try {
      const lines = responseText.split('\n');
      let currentSection = '';
      let isCapturingTopic = false;
      let topicName = '';

      for (const line of lines) {
        const trimmedLine = line.trim();

        // Detect section headers
        if (trimmedLine.startsWith('**Summary Overview**')) {
          currentSection = 'summary-overview';
          continue;
        } else if (trimmedLine.startsWith('**Key Topic:')) {
          currentSection = 'topic';
          isCapturingTopic = true;
          topicName = trimmedLine.match(/\*\*Key Topic: (.+?)\*\*/)?.[1] || '';
          if (topicName) {
            structuredData.topic.header = topicName + ':';
          }
          continue;
        } else if (trimmedLine.startsWith('**Extended Explanation**')) {
          currentSection = 'explanation';
          continue;
        } else if (trimmedLine.startsWith('**Suggested Questions**')) {
          currentSection = 'questions';
          continue;
        }

        // Parse content
        if (trimmedLine.startsWith('-') && currentSection === 'summary-overview') {
          const summaryPoint = trimmedLine.substring(1).trim();
          if (summaryPoint && !structuredData.summary.includes(summaryPoint)) {
            // Update existing summary (maintain max 5 items)
            structuredData.summary.unshift(summaryPoint);
            if (structuredData.summary.length > 5) {
              structuredData.summary.pop();
            }
          }
        } else if (trimmedLine.startsWith('-') && currentSection === 'topic') {
          const bullet = trimmedLine.substring(1).trim();
          if (bullet && structuredData.topic.bullets.length < 3) {
            structuredData.topic.bullets.push(bullet);
          }
        } else if (currentSection === 'explanation' && trimmedLine) {
          // Add explanation to topic bullets (sentence by sentence)
          const sentences = trimmedLine
            .split(/\.\s+/)
            .filter(s => s.trim().length > 0)
            .map(s => s.trim() + (s.endsWith('.') ? '' : '.'));

          sentences.forEach(sentence => {
            if (structuredData.topic.bullets.length < 3 && !structuredData.topic.bullets.includes(sentence)) {
              structuredData.topic.bullets.push(sentence);
            }
          });
        } else if (trimmedLine.match(/^\d+\./) && currentSection === 'questions') {
          const question = trimmedLine.replace(/^\d+\.\s*/, '').trim();
          if (question && question.includes('?')) {
            structuredData.actions.push(`❓ ${question}`);
          }
        }
      }

      // Add default actions
      const defaultActions = ['✨ What should I say next?', '💬 Suggest follow-up questions'];
      defaultActions.forEach(action => {
        if (!structuredData.actions.includes(action)) {
          structuredData.actions.push(action);
        }
      });

      // Limit action count
      structuredData.actions = structuredData.actions.slice(0, 5);

      // Validation and merge with previous data
      if (structuredData.summary.length === 0 && previousResult) {
        structuredData.summary = previousResult.summary;
      }
      if (structuredData.topic.bullets.length === 0 && previousResult) {
        structuredData.topic.bullets = previousResult.topic.bullets;
      }
    } catch (error: any) {
      console.error('❌ Error parsing response text:', error);
      // Return previous result on error
      return (
        previousResult || {
          summary: [],
          topic: { header: 'Analysis in progress', bullets: [] },
          actions: ['✨ What should I say next?', '💬 Suggest follow-up questions'],
          followUps: ['✉️ Draft a follow-up email', '✅ Generate action items', '📝 Show summary'],
        }
      );
    }

    console.log('📊 Final structured data:', JSON.stringify(structuredData, null, 2));
    return structuredData;
  }

  /**
   * Triggers analysis when conversation history reaches 5 texts.
   */
  private async triggerAnalysisIfNeeded(): Promise<void> {
    if (this.conversationHistory.length >= 5 && this.conversationHistory.length % 5 === 0) {
      console.log(`Triggering analysis - ${this.conversationHistory.length} conversation texts accumulated`);

      const data = await this.makeOutlineAndRequests(this.conversationHistory);
      if (data) {
        console.log('Sending structured data to renderer');
        this.sendToRenderer('summary-update', data);

        // Notify callback
        if (this.onAnalysisComplete) {
          this.onAnalysisComplete(data);
        }
      } else {
        console.log('No analysis data returned');
      }
    }
  }

  /**
   * Get current analysis data state
   */
  public getCurrentAnalysisData(): CurrentAnalysisData {
    return {
      previousResult: this.previousAnalysisResult,
      history: this.analysisHistory,
      conversationLength: this.conversationHistory.length,
    };
  }
}

export default SummaryService;