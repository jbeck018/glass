import { html, css, LitElement } from '../../assets/lit-core-2.7.4.min.js';
import { glassBaseStyles, glassAnimations } from '../shared/glassStyles.js';
import { teamContext } from '../shared/teamContext.js';
import { websocketService } from '../shared/websocketService.js';

/**
 * Collaborative Notes Component
 * Real-time note-taking with team collaboration features
 * Supports timestamps, annotations, and live editing indicators
 */
export class CollaborativeNotes extends LitElement {
  static properties = {
    sessionId: { type: String },
    notes: { type: Array, state: true },
    currentNote: { type: String, state: true },
    isConnected: { type: Boolean, state: true },
    currentUser: { type: Object, state: true },
    sessionOffset: { type: Number, state: true },
    isTyping: { type: Boolean, state: true },
    typingUsers: { type: Array, state: true },
    selectedNoteId: { type: String, state: true },
    showTimestamps: { type: Boolean, state: true },
    canEdit: { type: Boolean, state: true }
  };

  static styles = [
    glassBaseStyles,
    glassAnimations,
    css`
      :host {
        display: block;
        width: 100%;
      }

      .notes-container {
        display: flex;
        flex-direction: column;
        height: 100%;
        gap: 8px;
      }

      .notes-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 12px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      }

      .notes-title {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 12px;
        font-weight: 500;
        color: white;
      }

      .notes-count {
        background: rgba(0, 122, 255, 0.2);
        color: rgba(0, 122, 255, 0.9);
        padding: 1px 6px;
        border-radius: 8px;
        font-size: 9px;
        font-weight: 500;
      }

      .notes-options {
        display: flex;
        align-items: center;
        gap: 6px;
      }

      .option-button {
        width: 24px;
        height: 24px;
        border: none;
        background: rgba(255, 255, 255, 0.1);
        border-radius: 4px;
        color: rgba(255, 255, 255, 0.7);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.15s ease;
      }

      .option-button:hover {
        background: rgba(255, 255, 255, 0.2);
        color: white;
      }

      .option-button.active {
        background: rgba(0, 122, 255, 0.3);
        color: rgba(0, 122, 255, 0.9);
      }

      .notes-input-section {
        padding: 8px 12px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      }

      .input-container {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }

      .note-input {
        min-height: 60px;
        max-height: 120px;
        resize: vertical;
        background: rgba(0, 0, 0, 0.2);
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 6px;
        color: white;
        padding: 8px;
        font-size: 11px;
        line-height: 1.4;
        outline: none;
        transition: border-color 0.15s ease;
        font-family: inherit;
      }

      .note-input:focus {
        border-color: rgba(0, 122, 255, 0.6);
      }

      .note-input::placeholder {
        color: rgba(255, 255, 255, 0.4);
      }

      .input-actions {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }

      .timestamp-info {
        font-size: 9px;
        color: rgba(255, 255, 255, 0.5);
        display: flex;
        align-items: center;
        gap: 4px;
      }

      .timestamp-icon {
        width: 12px;
        height: 12px;
        opacity: 0.7;
      }

      .add-note-button {
        padding: 4px 12px;
        font-size: 10px;
        border-radius: 4px;
      }

      .notes-list {
        flex: 1;
        overflow-y: auto;
        padding: 8px 12px;
        min-height: 200px;
        max-height: 400px;
      }

      .notes-list::-webkit-scrollbar {
        width: 6px;
      }

      .notes-list::-webkit-scrollbar-track {
        background: rgba(255, 255, 255, 0.05);
        border-radius: 3px;
      }

      .notes-list::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.2);
        border-radius: 3px;
      }

      .note-item {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 10px;
        margin-bottom: 8px;
        background: rgba(255, 255, 255, 0.05);
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        transition: all 0.15s ease;
        position: relative;
      }

      .note-item:hover {
        background: rgba(255, 255, 255, 0.08);
        border-color: rgba(255, 255, 255, 0.2);
      }

      .note-item.selected {
        border-color: rgba(0, 122, 255, 0.4);
        background: rgba(0, 122, 255, 0.05);
      }

      .note-item.own-note {
        border-left: 3px solid rgba(0, 122, 255, 0.6);
      }

      .note-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
      }

      .note-author {
        display: flex;
        align-items: center;
        gap: 6px;
        flex: 1;
      }

      .author-avatar {
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 8px;
        font-weight: 600;
        color: white;
        flex-shrink: 0;
      }

      .author-info {
        display: flex;
        flex-direction: column;
        gap: 1px;
        flex: 1;
      }

      .author-name {
        font-size: 10px;
        font-weight: 500;
        color: white;
      }

      .note-timestamp {
        font-size: 8px;
        color: rgba(255, 255, 255, 0.5);
        display: flex;
        align-items: center;
        gap: 3px;
      }

      .note-actions {
        display: flex;
        align-items: center;
        gap: 4px;
        opacity: 0;
        transition: opacity 0.15s ease;
      }

      .note-item:hover .note-actions {
        opacity: 1;
      }

      .note-action {
        width: 20px;
        height: 20px;
        border: none;
        background: rgba(255, 255, 255, 0.1);
        border-radius: 3px;
        color: rgba(255, 255, 255, 0.7);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.15s ease;
      }

      .note-action:hover {
        background: rgba(255, 255, 255, 0.2);
        color: white;
      }

      .note-action.danger:hover {
        background: rgba(255, 59, 48, 0.2);
        color: rgba(255, 59, 48, 0.9);
      }

      .note-content {
        font-size: 11px;
        line-height: 1.4;
        color: rgba(255, 255, 255, 0.9);
        white-space: pre-wrap;
        word-break: break-word;
        margin-left: 22px;
      }

      .note-meta {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-left: 22px;
        margin-top: 4px;
      }

      .session-timestamp {
        font-size: 8px;
        color: rgba(255, 255, 255, 0.4);
        background: rgba(255, 255, 255, 0.05);
        padding: 2px 6px;
        border-radius: 8px;
      }

      .note-reactions {
        display: flex;
        align-items: center;
        gap: 4px;
      }

      .reaction-button {
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 10px;
        padding: 2px 6px;
        font-size: 8px;
        color: rgba(255, 255, 255, 0.6);
        cursor: pointer;
        transition: all 0.15s ease;
      }

      .reaction-button:hover {
        background: rgba(255, 255, 255, 0.1);
        border-color: rgba(255, 255, 255, 0.2);
      }

      .typing-indicator {
        padding: 4px 12px;
        font-size: 9px;
        color: rgba(255, 255, 255, 0.6);
        font-style: italic;
        border-top: 1px solid rgba(255, 255, 255, 0.05);
        min-height: 20px;
        display: flex;
        align-items: center;
      }

      .no-notes {
        text-align: center;
        padding: 32px 16px;
        color: rgba(255, 255, 255, 0.5);
        font-size: 11px;
        line-height: 1.4;
      }

      .offline-message {
        text-align: center;
        padding: 16px 12px;
        background: rgba(255, 193, 7, 0.1);
        border: 1px solid rgba(255, 193, 7, 0.2);
        border-radius: 4px;
        color: rgba(255, 193, 7, 0.9);
        font-size: 10px;
        line-height: 1.4;
        margin: 8px 12px;
      }

      .permission-message {
        text-align: center;
        padding: 16px 12px;
        background: rgba(108, 117, 125, 0.1);
        border: 1px solid rgba(108, 117, 125, 0.2);
        border-radius: 4px;
        color: rgba(108, 117, 125, 0.9);
        font-size: 10px;
        line-height: 1.4;
        margin: 8px 12px;
      }

      /* New note animation */
      .note-item.new-note {
        animation: slideInNote 0.3s ease-out;
      }

      @keyframes slideInNote {
        from {
          opacity: 0;
          transform: translateY(-20px) scale(0.95);
        }
        to {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
      }

      /* Typing dots animation */
      .typing-dots {
        display: inline-flex;
        align-items: center;
        gap: 2px;
      }

      .typing-dot {
        width: 4px;
        height: 4px;
        background: rgba(255, 255, 255, 0.5);
        border-radius: 50%;
        animation: typingPulse 1.4s infinite;
      }

      .typing-dot:nth-child(2) {
        animation-delay: 0.2s;
      }

      .typing-dot:nth-child(3) {
        animation-delay: 0.4s;
      }

      @keyframes typingPulse {
        0%, 60%, 100% {
          opacity: 0.3;
          transform: scale(0.8);
        }
        30% {
          opacity: 1;
          transform: scale(1);
        }
      }
    `
  ];

  constructor() {
    super();
    this.sessionId = null;
    this.notes = [];
    this.currentNote = '';
    this.isConnected = false;
    this.currentUser = null;
    this.sessionOffset = 0;
    this.isTyping = false;
    this.typingUsers = [];
    this.selectedNoteId = null;
    this.showTimestamps = true;
    this.canEdit = false;

    // Debounce typing indicators
    this.typingTimeout = null;

    // Bind methods
    this.handleWebSocketMessage = this.handleWebSocketMessage.bind(this);
    this.handleTeamContextUpdate = this.handleTeamContextUpdate.bind(this);
    this.handleNoteInput = this.handleNoteInput.bind(this);
  }

  connectedCallback() {
    super.connectedCallback();
    
    // Initialize from team context
    this.currentUser = teamContext.currentUser;
    this.canEdit = teamContext.canAccessKnowledge();
    
    // Set up event listeners
    teamContext.on('contextInitialized', this.handleTeamContextUpdate);
    teamContext.on('teamSwitched', this.handleTeamContextUpdate);
    
    // Set up WebSocket listeners
    this.setupWebSocketListeners();
    this.isConnected = websocketService.isConnected;
    
    // Load existing notes
    if (this.sessionId) {
      this.loadSessionNotes();
      websocketService.joinSessionRoom(this.sessionId);
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    
    // Clean up event listeners
    teamContext.off('contextInitialized', this.handleTeamContextUpdate);
    teamContext.off('teamSwitched', this.handleTeamContextUpdate);
    this.cleanupWebSocketListeners();
    
    // Clear typing timeout
    if (this.typingTimeout) {
      clearTimeout(this.typingTimeout);
    }
    
    // Leave session room
    if (this.sessionId) {
      websocketService.leaveSessionRoom(this.sessionId);
    }
  }

  /**
   * Set up WebSocket event listeners
   */
  setupWebSocketListeners() {
    websocketService.on('connected', () => {
      this.isConnected = true;
      if (this.sessionId) {
        websocketService.joinSessionRoom(this.sessionId);
      }
    });
    
    websocketService.on('disconnected', () => {
      this.isConnected = false;
    });
    
    websocketService.on('noteAdded', this.handleWebSocketMessage);
    websocketService.on('noteUpdated', this.handleWebSocketMessage);
    websocketService.on('typingIndicator', this.handleWebSocketMessage);
  }

  /**
   * Clean up WebSocket event listeners
   */
  cleanupWebSocketListeners() {
    websocketService.off('noteAdded', this.handleWebSocketMessage);
    websocketService.off('noteUpdated', this.handleWebSocketMessage);
    websocketService.off('typingIndicator', this.handleWebSocketMessage);
  }

  /**
   * Handle WebSocket messages
   */
  handleWebSocketMessage(data) {
    if (data.sessionId !== this.sessionId) {
      return;
    }

    switch (data.type) {
      case 'note_added':
        this.addNote(data.note, true);
        break;
      
      case 'note_updated':
        this.updateNote(data.note);
        break;
      
      case 'typing_indicator':
        this.updateTypingIndicator(data.userId, data.isTyping);
        break;
    }
  }

  /**
   * Handle team context updates
   */
  handleTeamContextUpdate(data) {
    this.currentUser = data.user;
    this.canEdit = teamContext.canAccessKnowledge();
  }

  /**
   * Load session notes
   */
  async loadSessionNotes() {
    if (!this.sessionId) {
      return;
    }

    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getSessionNotes(this.sessionId);
        if (result.success) {
          this.notes = result.notes || [];
          this.sessionOffset = result.sessionOffset || 0;
        }
      }
    } catch (error) {
      console.error('[CollaborativeNotes] Failed to load notes:', error);
    }
  }

  /**
   * Handle note input changes
   */
  handleNoteInput(event) {
    this.currentNote = event.target.value;
    
    // Send typing indicator
    if (!this.isTyping && this.currentNote.trim()) {
      this.isTyping = true;
      websocketService.sendTypingIndicator(this.sessionId, true);
    }
    
    // Clear previous timeout
    if (this.typingTimeout) {
      clearTimeout(this.typingTimeout);
    }
    
    // Set timeout to stop typing indicator
    this.typingTimeout = setTimeout(() => {
      if (this.isTyping) {
        this.isTyping = false;
        websocketService.sendTypingIndicator(this.sessionId, false);
      }
    }, 1500);
  }

  /**
   * Add new note
   */
  async addNote(noteData = null, fromWebSocket = false) {
    let noteToAdd;
    
    if (noteData) {
      // Note from WebSocket
      noteToAdd = noteData;
    } else {
      // New note from user input
      if (!this.currentNote.trim()) {
        return;
      }
      
      noteToAdd = {
        id: crypto.randomUUID(),
        content: this.currentNote.trim(),
        created_by: this.currentUser?.id,
        created_by_name: this.currentUser?.display_name || this.currentUser?.email,
        session_offset: this.getCurrentSessionOffset(),
        timestamp: Date.now(),
        created_at: new Date().toISOString()
      };
    }

    // Add note to local state
    if (!fromWebSocket) {
      this.notes = [...this.notes, { ...noteToAdd, newNote: true }];
      
      // Clear new note animation after delay
      setTimeout(() => {
        this.notes = this.notes.map(note => 
          note.id === noteToAdd.id ? { ...note, newNote: false } : note
        );
      }, 300);
      
      // Clear input and stop typing indicator
      this.currentNote = '';
      this.isTyping = false;
      websocketService.sendTypingIndicator(this.sessionId, false);
    } else {
      // Add note from other user
      this.notes = [...this.notes, { ...noteToAdd, newNote: true }];
      setTimeout(() => {
        this.notes = this.notes.map(note => 
          note.id === noteToAdd.id ? { ...note, newNote: false } : note
        );
      }, 300);
    }

    // Send to server and WebSocket (if local note)
    if (!fromWebSocket) {
      try {
        if (window.api && window.api.teamView) {
          await window.api.teamView.addSessionNote({
            sessionId: this.sessionId,
            note: noteToAdd
          });
        }
        
        // Send via WebSocket
        websocketService.addNote(this.sessionId, noteToAdd);
      } catch (error) {
        console.error('[CollaborativeNotes] Failed to save note:', error);
      }
    }

    // Scroll to bottom
    this.scrollToBottom();
  }

  /**
   * Update existing note
   */
  updateNote(updatedNote) {
    this.notes = this.notes.map(note => 
      note.id === updatedNote.id ? { ...note, ...updatedNote } : note
    );
  }

  /**
   * Delete note
   */
  async deleteNote(noteId) {
    const note = this.notes.find(n => n.id === noteId);
    if (!note || (note.created_by !== this.currentUser?.id && !teamContext.canWriteKnowledge())) {
      return;
    }

    if (!confirm('Delete this note?')) {
      return;
    }

    try {
      if (window.api && window.api.teamView) {
        await window.api.teamView.deleteSessionNote({
          sessionId: this.sessionId,
          noteId
        });
      }
      
      this.notes = this.notes.filter(note => note.id !== noteId);
    } catch (error) {
      console.error('[CollaborativeNotes] Failed to delete note:', error);
    }
  }

  /**
   * Update typing indicator
   */
  updateTypingIndicator(userId, isTyping) {
    if (userId === this.currentUser?.id) {
      return; // Ignore own typing
    }

    if (isTyping) {
      if (!this.typingUsers.includes(userId)) {
        this.typingUsers = [...this.typingUsers, userId];
      }
    } else {
      this.typingUsers = this.typingUsers.filter(id => id !== userId);
    }
  }

  /**
   * Toggle timestamps display
   */
  toggleTimestamps() {
    this.showTimestamps = !this.showTimestamps;
  }

  /**
   * Get current session offset (time since session started)
   */
  getCurrentSessionOffset() {
    // This would typically be calculated based on session start time
    return Math.floor(Date.now() / 1000) - this.sessionOffset;
  }

  /**
   * Format session timestamp
   */
  formatSessionTime(offsetSeconds) {
    const minutes = Math.floor(offsetSeconds / 60);
    const seconds = offsetSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }

  /**
   * Format regular timestamp
   */
  formatTimestamp(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / (1000 * 60));
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    
    return date.toLocaleDateString();
  }

  /**
   * Get user initials
   */
  getUserInitials(userId, userName) {
    if (userId === this.currentUser?.id) {
      const name = this.currentUser?.display_name || this.currentUser?.email;
      const parts = name?.split(' ') || ['User'];
      return parts.length >= 2 
        ? (parts[0][0] + parts[1][0]).toUpperCase()
        : (name?.substring(0, 2) || 'U').toUpperCase();
    }
    
    const parts = userName?.split(' ') || ['User'];
    return parts.length >= 2 
      ? (parts[0][0] + parts[1][0]).toUpperCase()
      : (userName?.substring(0, 2) || 'U').toUpperCase();
  }

  /**
   * Get typing indicator text
   */
  getTypingText() {
    if (this.typingUsers.length === 0) {
      return '';
    }
    
    const userNames = this.typingUsers.map(userId => {
      const member = teamContext.getTeamMember(userId);
      return member?.display_name || member?.email || 'Someone';
    });
    
    if (userNames.length === 1) {
      return `${userNames[0]} is typing`;
    } else if (userNames.length === 2) {
      return `${userNames[0]} and ${userNames[1]} are typing`;
    } else {
      return `${userNames[0]} and ${userNames.length - 1} others are typing`;
    }
  }

  /**
   * Scroll to bottom of notes list
   */
  scrollToBottom() {
    requestAnimationFrame(() => {
      const notesList = this.shadowRoot.querySelector('.notes-list');
      if (notesList) {
        notesList.scrollTop = notesList.scrollHeight;
      }
    });
  }

  /**
   * Handle Enter key in textarea
   */
  handleKeydown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.addNote();
    }
  }

  updated(changedProperties) {
    super.updated(changedProperties);
    
    if (changedProperties.has('sessionId') && this.sessionId) {
      this.loadSessionNotes();
      if (this.isConnected) {
        websocketService.joinSessionRoom(this.sessionId);
      }
    }
  }

  render() {
    if (!this.sessionId) {
      return html`
        <div class="permission-message">
          No active session for collaborative notes
        </div>
      `;
    }

    if (!this.canEdit) {
      return html`
        <div class="permission-message">
          You don't have permission to access collaborative notes
        </div>
      `;
    }

    const typingText = this.getTypingText();

    return html`
      <div class="notes-container">
        <!-- Notes Header -->
        <div class="notes-header">
          <div class="notes-title">
            Collaborative Notes
            <span class="notes-count">${this.notes.length}</span>
          </div>
          <div class="notes-options">
            <button 
              class="option-button ${this.showTimestamps ? 'active' : ''}"
              title="Toggle timestamps"
              @click=${this.toggleTimestamps}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"></circle>
                <polyline points="12,6 12,12 16,14"></polyline>
              </svg>
            </button>
          </div>
        </div>

        ${!this.isConnected ? html`
          <div class="offline-message">
            Disconnected • Notes are view-only until connection is restored
          </div>
        ` : ''}

        <!-- Notes Input -->
        <div class="notes-input-section">
          <div class="input-container">
            <textarea
              class="note-input"
              placeholder="Add a note to share with your team..."
              .value=${this.currentNote}
              @input=${this.handleNoteInput}
              @keydown=${this.handleKeydown}
              ?disabled=${!this.isConnected}
            ></textarea>
            <div class="input-actions">
              <div class="timestamp-info">
                ${this.showTimestamps ? html`
                  <svg class="timestamp-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="10"></circle>
                    <polyline points="12,6 12,12 16,14"></polyline>
                  </svg>
                  ${this.formatSessionTime(this.getCurrentSessionOffset())}
                ` : ''}
              </div>
              <button 
                class="glass-button primary add-note-button"
                @click=${() => this.addNote()}
                ?disabled=${!this.currentNote.trim() || !this.isConnected}
              >
                Add Note
              </button>
            </div>
          </div>
        </div>

        <!-- Notes List -->
        <div class="notes-list">
          ${this.notes.length === 0 ? html`
            <div class="no-notes">
              No notes yet. Add the first note to start collaborating!
            </div>
          ` : this.notes.map(note => html`
            <div 
              class="note-item ${note.created_by === this.currentUser?.id ? 'own-note' : ''} 
                     ${note.id === this.selectedNoteId ? 'selected' : ''}
                     ${note.newNote ? 'new-note' : ''}"
            >
              <div class="note-header">
                <div class="note-author">
                  <div class="author-avatar">
                    ${this.getUserInitials(note.created_by, note.created_by_name)}
                  </div>
                  <div class="author-info">
                    <div class="author-name">
                      ${note.created_by_name}
                      ${note.created_by === this.currentUser?.id ? ' (You)' : ''}
                    </div>
                    <div class="note-timestamp">
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="12" cy="12" r="10"></circle>
                        <polyline points="12,6 12,12 16,14"></polyline>
                      </svg>
                      ${this.formatTimestamp(note.timestamp)}
                    </div>
                  </div>
                </div>
                <div class="note-actions">
                  ${(note.created_by === this.currentUser?.id || teamContext.canWriteKnowledge()) ? html`
                    <button 
                      class="note-action danger"
                      title="Delete note"
                      @click=${() => this.deleteNote(note.id)}
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M3 6h18"></path>
                        <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path>
                        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path>
                        <line x1="10" y1="11" x2="10" y2="17"></line>
                        <line x1="14" y1="11" x2="14" y2="17"></line>
                      </svg>
                    </button>
                  ` : ''}
                </div>
              </div>
              
              <div class="note-content">${note.content}</div>
              
              ${this.showTimestamps ? html`
                <div class="note-meta">
                  <div class="session-timestamp">
                    ${this.formatSessionTime(note.session_offset)}
                  </div>
                </div>
              ` : ''}
            </div>
          `)}
        </div>

        <!-- Typing Indicator -->
        <div class="typing-indicator">
          ${typingText ? html`
            ${typingText}
            <div class="typing-dots">
              <div class="typing-dot"></div>
              <div class="typing-dot"></div>
              <div class="typing-dot"></div>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }
}

customElements.define('collaborative-notes', CollaborativeNotes);