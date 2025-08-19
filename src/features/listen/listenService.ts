// TypeScript errors suppressed during migration
import { BrowserWindow } from 'electron';
import SttService from './stt/sttService';
import SummaryService from './summary/summaryService';
import authService from '../common/services/authService';
import sessionRepository from '../common/repositories/session';
import sttRepository from './stt/repositories';
import internalBridge from '../../bridge/internalBridge';
import { User, SessionType } from '@mindstream/types';

// ============================================================================
// Types and Interfaces
// ============================================================================

/**
 * Listen button state values
 */
type ListenButtonState = 'Listen' | 'Stop' | 'Done';

/**
 * Service response structure
 */
interface ServiceResponse {
  success: boolean;
  error?: string;
}

/**
 * STT service callbacks interface
 */
interface SttServiceCallbacks {
  onTranscriptionComplete: (speaker: string, text: string) => void;
  onStatusUpdate: (status: string) => void;
}

/**
 * Summary service callbacks interface
 */
interface SummaryServiceCallbacks {
  onAnalysisComplete: (data: any) => void;
  onStatusUpdate: (status: string) => void;
}

/**
 * Session data structure
 */
interface SessionData {
  sessionId: string | null;
  conversationHistory: ConversationTurn[];
  totalTexts: number;
  analysisData: any;
}

/**
 * Conversation turn structure
 */
interface ConversationTurn {
  speaker: string;
  text: string;
  timestamp: number;
}

/**
 * Window pool interface
 */
interface WindowPool {
  get(windowName: string): BrowserWindow | undefined;
}

/**
 * Window manager interface
 */
interface WindowManager {
  windowPool: WindowPool;
}

/**
 * Handler function type for creating error-handled functions
 */
type AsyncHandler<T extends any[], R> = (...args: T) => Promise<ServiceResponse | R>;

// ============================================================================
// Listen Service Class
// ============================================================================

/**
 * Listen Service
 * 
 * Manages audio listening, transcription, and analysis functionality.
 * Features:
 * - Speech-to-text processing
 * - Real-time transcription
 * - Conversation summarization
 * - macOS audio capture
 * - Session management
 * - Database persistence
 */
export class ListenService {
  private sttService: SttService;
  private summaryService: SummaryService;
  private currentSessionId: string | null = null;
  private isInitializingSession: boolean = false;

  constructor() {
    this.sttService = new SttService();
    this.summaryService = new SummaryService();

    this.setupServiceCallbacks();
    console.log('[ListenService] Service instance created.');
  }

  /**
   * Setup callbacks for STT and Summary services
   */
  private setupServiceCallbacks(): void {
    // STT service callbacks
    this.sttService.setCallbacks({
      onTranscriptionComplete: (speaker: string, text: string) => {
        this.handleTranscriptionComplete(speaker, text);
      },
      onStatusUpdate: (status: string) => {
        this.sendToRenderer('update-status', status);
      }
    });

    // Summary service callbacks
    this.summaryService.setCallbacks({
      onAnalysisComplete: (data: any) => {
        console.log('📊 Analysis completed:', data);
      },
      onStatusUpdate: (status: string) => {
        this.sendToRenderer('update-status', status);
      }
    });
  }

  /**
   * Send message to renderer process
   * @param channel IPC channel name
   * @param data Data to send
   */
  private sendToRenderer(channel: string, data: any): void {
    const { windowPool } = require('../../window/windowManager') as { windowPool: WindowPool };
    const listenWindow = windowPool?.get('listen');
    
    if (listenWindow && !listenWindow.isDestroyed()) {
      listenWindow.webContents.send(channel, data);
    }
  }

  /**
   * Initialize the listen service
   */
  public initialize(): void {
    console.log('[ListenService] Initialized and ready.');
  }

  /**
   * Handle listen button state changes
   * @param listenButtonText Current button state
   */
  public async handleListenRequest(listenButtonText: ListenButtonState): Promise<void> {
    const { windowPool } = require('../../window/windowManager') as { windowPool: WindowPool };
    const listenWindow = windowPool.get('listen');
    const header = windowPool.get('header');

    try {
      switch (listenButtonText) {
        case 'Listen':
          console.log('[ListenService] changeSession to "Listen"');
          internalBridge.emit('window:requestVisibility', { name: 'listen', visible: true });
          await this.initializeSession();
          if (listenWindow && !listenWindow.isDestroyed()) {
            listenWindow.webContents.send('session-state-changed', { isActive: true });
          }
          break;
    
        case 'Stop':
          console.log('[ListenService] changeSession to "Stop"');
          await this.closeSession();
          if (listenWindow && !listenWindow.isDestroyed()) {
            listenWindow.webContents.send('session-state-changed', { isActive: false });
          }
          break;
    
        case 'Done':
          console.log('[ListenService] changeSession to "Done"');
          internalBridge.emit('window:requestVisibility', { name: 'listen', visible: false });
          if (listenWindow && !listenWindow.isDestroyed()) {
            listenWindow.webContents.send('session-state-changed', { isActive: false });
          }
          break;
    
        default:
          throw new Error(`[ListenService] unknown listenButtonText: ${listenButtonText}`);
      }
      
      if (header && !header.isDestroyed()) {
        header.webContents.send('listen:changeSessionResult', { success: true });
      }

    } catch (error: any) {
      console.error('[ListenService] error in handleListenRequest:', error);
      if (header && !header.isDestroyed()) {
        header.webContents.send('listen:changeSessionResult', { success: false });
      }
      throw error; 
    }
  }

  /**
   * Handle completed transcription
   * @param speaker Speaker identifier
   * @param text Transcribed text
   */
  public async handleTranscriptionComplete(speaker: string, text: string): Promise<void> {
    console.log(`[ListenService] Transcription complete: ${speaker} - ${text}`);
    
    // Save to database
    await this.saveConversationTurn(speaker, text);
    
    // Add to summary service for analysis
    this.summaryService.addConversationTurn(speaker, text);
  }

  /**
   * Save conversation turn to database
   * @param speaker Speaker identifier
   * @param transcription Transcribed text
   */
  public async saveConversationTurn(speaker: string, transcription: string): Promise<void> {
    if (!this.currentSessionId) {
      console.error('[DB] Cannot save turn, no active session ID.');
      return;
    }
    if (transcription.trim() === '') return;

    try {
      await sessionRepository.touch(this.currentSessionId);
      const uid = authService.getCurrentUserId();
      if (!uid) {
        console.error('[ListenService] Cannot save transcript: no authenticated user');
        return;
      }
      
      await sttRepository.addTranscript({
        uid: uid,
        sessionId: this.currentSessionId,
        speaker: speaker,
        text: transcription.trim(),
      });
      console.log(`[DB] Saved transcript for session ${this.currentSessionId}: (${speaker})`);
    } catch (error: any) {
      console.error('Failed to save transcript to DB:', error);
    }
  }

  /**
   * Initialize a new database session
   * @returns True if successful, false otherwise
   */
  public async initializeNewSession(): Promise<boolean> {
    try {
      // The UID is no longer passed to the repository method directly.
      // The adapter layer handles UID injection. We just ensure a user is available.
      const user = authService.getCurrentUser();
      if (!user) {
        // This case should ideally not happen as authService initializes a default user.
        throw new Error("Cannot initialize session: auth service not ready.");
      }
      
      this.currentSessionId = await sessionRepository.getOrCreateActive('listen' as SessionType);
      console.log(`[DB] New listen session ensured: ${this.currentSessionId}`);

      // Set session ID for summary service
      this.summaryService.setSessionId(this.currentSessionId);
      
      // Reset conversation history
      this.summaryService.resetConversationHistory();

      console.log('New conversation session started:', this.currentSessionId);
      return true;
    } catch (error: any) {
      console.error('Failed to initialize new session in DB:', error);
      this.currentSessionId = null;
      return false;
    }
  }

  /**
   * Initialize listening session with STT setup
   * @param language Language code for transcription
   * @returns True if successful, false otherwise
   */
  public async initializeSession(language: string = 'en'): Promise<boolean> {
    if (this.isInitializingSession) {
      console.log('Session initialization already in progress.');
      return false;
    }

    this.isInitializingSession = true;
    this.sendToRenderer('session-initializing', true);
    this.sendToRenderer('update-status', 'Initializing sessions...');

    try {
      // Initialize database session
      const sessionInitialized = await this.initializeNewSession();
      if (!sessionInitialized) {
        throw new Error('Failed to initialize database session');
      }

      /* ---------- STT Initialization Retry Logic ---------- */
      const MAX_RETRY = 10;
      const RETRY_DELAY_MS = 300;   // 0.3 seconds

      let sttReady = false;
      for (let attempt = 1; attempt <= MAX_RETRY; attempt++) {
        try {
          await this.sttService.initializeSttSessions(language);
          sttReady = true;
          break;                         // Exit on success
        } catch (err: any) {
          console.warn(
            `[ListenService] STT init attempt ${attempt} failed: ${err.message}`
          );
          if (attempt < MAX_RETRY) {
            await new Promise(r => setTimeout(r, RETRY_DELAY_MS));
          }
        }
      }
      if (!sttReady) throw new Error('STT init failed after retries');
      /* ------------------------------------------- */

      console.log('✅ Listen service initialized successfully.');
      
      this.sendToRenderer('update-status', 'Connected. Ready to listen.');
      
      return true;
    } catch (error: any) {
      console.error('❌ Failed to initialize listen service:', error);
      this.sendToRenderer('update-status', 'Initialization failed.');
      return false;
    } finally {
      this.isInitializingSession = false;
      this.sendToRenderer('session-initializing', false);
      this.sendToRenderer('change-listen-capture-state', { status: "start" });
    }
  }

  /**
   * Send microphone audio content to STT service
   * @param data Audio data
   * @param mimeType MIME type of audio data
   * @returns Service response
   */
  public async sendMicAudioContent(data: any, mimeType: string): Promise<any> {
    return await this.sttService.sendMicAudioContent(data, mimeType);
  }

  /**
   * Start macOS audio capture
   * @returns Audio capture result
   */
  public async startMacOSAudioCapture(): Promise<any> {
    if (process.platform !== 'darwin') {
      throw new Error('macOS audio capture only available on macOS');
    }
    return await this.sttService.startMacOSAudioCapture();
  }

  /**
   * Stop macOS audio capture
   */
  public async stopMacOSAudioCapture(): Promise<void> {
    this.sttService.stopMacOSAudioCapture();
  }

  /**
   * Check if session is currently active
   * @returns True if session is active
   */
  public isSessionActive(): boolean {
    return this.sttService.isSessionActive();
  }

  /**
   * Close current listening session
   * @returns Service response
   */
  public async closeSession(): Promise<ServiceResponse> {
    try {
      this.sendToRenderer('change-listen-capture-state', { status: "stop" });
      // Close STT sessions
      await this.sttService.closeSessions();

      await this.stopMacOSAudioCapture();

      // End database session
      if (this.currentSessionId) {
        await sessionRepository.end(this.currentSessionId);
        console.log(`[DB] Session ${this.currentSessionId} ended.`);
      }

      // Reset state
      this.currentSessionId = null;
      this.summaryService.resetConversationHistory();

      console.log('Listen service session closed.');
      return { success: true };
    } catch (error: any) {
      console.error('Error closing listen service session:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get current session data including conversation history and analysis
   * @returns Session data
   */
  public getCurrentSessionData(): SessionData {
    const conversationHistory = this.getConversationHistory();
    return {
      sessionId: this.currentSessionId,
      conversationHistory: conversationHistory,
      totalTexts: conversationHistory.length,
      analysisData: this.summaryService.getCurrentAnalysisData(),
    };
  }

  /**
   * Get conversation history
   * @returns Array of conversation turns
   */
  public getConversationHistory(): ConversationTurn[] {
    const historyStrings = this.summaryService.getConversationHistory();
    return historyStrings.map((historyString, index) => {
      // Parse the format: "speaker: text"
      const colonIndex = historyString.indexOf(': ');
      if (colonIndex === -1) {
        return {
          speaker: 'unknown',
          text: historyString,
          timestamp: Date.now() - (historyStrings.length - index) * 1000
        };
      }
      
      const speaker = historyString.substring(0, colonIndex);
      const text = historyString.substring(colonIndex + 2);
      
      return {
        speaker,
        text,
        timestamp: Date.now() - (historyStrings.length - index) * 1000
      };
    });
  }

  /**
   * Create error-handled async function wrapper
   * @param asyncFn Async function to wrap
   * @param successMessage Optional success message
   * @param errorMessage Error message prefix
   * @returns Wrapped function with error handling
   */
  private createHandler<T extends any[], R>(
    asyncFn: (...args: T) => Promise<R>,
    successMessage: string | null,
    errorMessage: string
  ): AsyncHandler<T, ServiceResponse | R> {
    return async (...args: T) => {
      try {
        const result = await asyncFn.apply(this, args);
        if (successMessage) console.log(successMessage);
        // `startMacOSAudioCapture` doesn't return a success object, so
        // the handler returns a consistent success object here.
        // Other functions already return success objects.
        return result && typeof (result as any).success !== 'undefined' ? result : { success: true };
      } catch (e: any) {
        console.error(errorMessage, e);
        return { success: false, error: e.message };
      }
    };
  }

  // Handler functions using createHandler for consistent error handling
  public handleSendMicAudioContent = this.createHandler(
    this.sendMicAudioContent,
    null,
    'Error sending user audio:'
  );

  public handleStartMacosAudio = this.createHandler(
    async () => {
      if (process.platform !== 'darwin') {
        return { success: false, error: 'macOS audio capture only available on macOS' };
      }
      if ((this.sttService as any).isMacOSAudioRunning?.()) {
        return { success: false, error: 'already_running' };
      }
      await this.startMacOSAudioCapture();
      return { success: true, error: null };
    },
    'macOS audio capture started.',
    'Error starting macOS audio capture:'
  );
  
  public handleStopMacosAudio = this.createHandler(
    this.stopMacOSAudioCapture,
    'macOS audio capture stopped.',
    'Error stopping macOS audio capture:'
  );

  public handleUpdateGoogleSearchSetting = this.createHandler(
    async (enabled: boolean) => {
      console.log('Google Search setting updated to:', enabled);
      return { success: true };
    },
    null,
    'Error updating Google Search setting:'
  );

  /**
   * Get current session ID
   * @returns Current session ID or null
   */
  public getCurrentSessionId(): string | null {
    return this.currentSessionId;
  }

  /**
   * Check if session is currently being initialized
   * @returns True if initialization is in progress
   */
  public getIsInitializingSession(): boolean {
    return this.isInitializingSession;
  }

  /**
   * Get STT service instance
   * @returns STT service instance
   */
  public getSttService(): SttService {
    return this.sttService;
  }

  /**
   * Get summary service instance
   * @returns Summary service instance
   */
  public getSummaryService(): SummaryService {
    return this.summaryService;
  }
}

// Export singleton instance
const listenService = new ListenService();
export default listenService;