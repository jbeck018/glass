import { html, css, LitElement } from '../assets/lit-core-2.7.4.min.js';
import './stt/SttView.js';
import './summary/SummaryView.js';

export class ListenView extends LitElement {
    static styles = css`
        :host {
            display: block;
            width: 400px;
            transform: translate3d(0, 0, 0);
            backface-visibility: hidden;
            transition: transform 0.2s cubic-bezier(0.23, 1, 0.32, 1), opacity 0.2s ease-out;
            will-change: transform, opacity;
        }

        :host(.hiding) {
            animation: slideUp 0.3s cubic-bezier(0.4, 0, 0.6, 1) forwards;
        }

        :host(.showing) {
            animation: slideDown 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
        }

        :host(.hidden) {
            opacity: 0;
            transform: translateY(-150%) scale(0.85);
            pointer-events: none;
        }


        * {
            font-family: 'Helvetica Neue', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            cursor: default;
            user-select: none;
        }

/* Allow text selection in insights responses */
.insights-container, .insights-container *, .markdown-content {
    user-select: text !important;
    cursor: text !important;
}

/* highlight.js 스타일 추가 */
.insights-container pre {
    background: rgba(0, 0, 0, 0.4) !important;
    border-radius: 8px !important;
    padding: 12px !important;
    margin: 8px 0 !important;
    overflow-x: auto !important;
    border: 1px solid rgba(255, 255, 255, 0.1) !important;
    white-space: pre !important;
    word-wrap: normal !important;
    word-break: normal !important;
}

.insights-container code {
    font-family: 'Monaco', 'Menlo', 'Consolas', monospace !important;
    font-size: 11px !important;
    background: transparent !important;
    white-space: pre !important;
    word-wrap: normal !important;
    word-break: normal !important;
}

.insights-container pre code {
    white-space: pre !important;
    word-wrap: normal !important;
    word-break: normal !important;
    display: block !important;
}

.insights-container p code {
    background: rgba(255, 255, 255, 0.1) !important;
    padding: 2px 4px !important;
    border-radius: 3px !important;
    color: #ffd700 !important;
}

.hljs-keyword {
    color: #ff79c6 !important;
}

.hljs-string {
    color: #f1fa8c !important;
}

.hljs-comment {
    color: #6272a4 !important;
}

.hljs-number {
    color: #bd93f9 !important;
}

.hljs-function {
    color: #50fa7b !important;
}

.hljs-title {
    color: #50fa7b !important;
}

.hljs-variable {
    color: #8be9fd !important;
}

.hljs-built_in {
    color: #ffb86c !important;
}

.hljs-attr {
    color: #50fa7b !important;
}

.hljs-tag {
    color: #ff79c6 !important;
}
        .assistant-container {
            display: flex;
            flex-direction: column;
            color: #ffffff;
            box-sizing: border-box;
            position: relative;
            background: rgba(0, 0, 0, 0.6);
            overflow: hidden;
            border-radius: 12px;
            width: 100%;
            height: 100%;
        }

        .assistant-container::after {
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            border-radius: 12px;
            padding: 1px;
            background: linear-gradient(169deg, rgba(255, 255, 255, 0.17) 0%, rgba(255, 255, 255, 0.08) 50%, rgba(255, 255, 255, 0.17) 100%);
            -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
            -webkit-mask-composite: destination-out;
            mask-composite: exclude;
            pointer-events: none;
        }

        .assistant-container::before {
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            width: 100%;
            height: 100%;
            background: rgba(0, 0, 0, 0.15);
            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
            border-radius: 12px;
            z-index: -1;
        }

        .top-bar {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 6px 16px;
            min-height: 32px;
            position: relative;
            z-index: 1;
            width: 100%;
            box-sizing: border-box;
            flex-shrink: 0;
            border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        }

        .bar-left-text {
            color: white;
            font-size: 13px;
            font-family: 'Helvetica Neue', sans-serif;
            font-weight: 500;
            position: relative;
            overflow: hidden;
            white-space: nowrap;
            flex: 1;
            min-width: 0;
            max-width: 200px;
        }

        .bar-left-text-content {
            display: inline-block;
            transition: transform 0.3s ease;
        }

        .bar-left-text-content.slide-in {
            animation: slideIn 0.3s ease forwards;
        }

        .bar-controls {
            display: flex;
            gap: 4px;
            align-items: center;
            flex-shrink: 0;
            width: 120px;
            justify-content: flex-end;
            box-sizing: border-box;
            padding: 4px;
        }

        .toggle-button {
            display: flex;
            align-items: center;
            gap: 5px;
            background: transparent;
            color: rgba(255, 255, 255, 0.9);
            border: none;
            outline: none;
            box-shadow: none;
            padding: 4px 8px;
            border-radius: 5px;
            font-size: 11px;
            font-weight: 500;
            cursor: pointer;
            height: 24px;
            white-space: nowrap;
            transition: background-color 0.15s ease;
            justify-content: center;
        }

        .toggle-button:hover {
            background: rgba(255, 255, 255, 0.1);
        }

        .toggle-button svg {
            flex-shrink: 0;
            width: 12px;
            height: 12px;
        }

        .copy-button {
            background: transparent;
            color: rgba(255, 255, 255, 0.9);
            border: none;
            outline: none;
            box-shadow: none;
            padding: 4px;
            border-radius: 3px;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            min-width: 24px;
            height: 24px;
            flex-shrink: 0;
            transition: background-color 0.15s ease;
            position: relative;
            overflow: hidden;
        }

        .copy-button:hover {
            background: rgba(255, 255, 255, 0.15);
        }

        .copy-button svg {
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            transition: opacity 0.2s ease-in-out, transform 0.2s ease-in-out;
        }

        .copy-button .check-icon {
            opacity: 0;
            transform: translate(-50%, -50%) scale(0.5);
        }

        .copy-button.copied .copy-icon {
            opacity: 0;
            transform: translate(-50%, -50%) scale(0.5);
        }

        .copy-button.copied .check-icon {
            opacity: 1;
            transform: translate(-50%, -50%) scale(1);
        }

        .timer {
            font-family: 'Monaco', 'Menlo', monospace;
            font-size: 10px;
            color: rgba(255, 255, 255, 0.7);
        }
        
        /* ────────────────[ GLASS BYPASS ]─────────────── */
        :host-context(body.has-glass) .assistant-container,
        :host-context(body.has-glass) .top-bar,
        :host-context(body.has-glass) .toggle-button,
        :host-context(body.has-glass) .copy-button,
        :host-context(body.has-glass) .transcription-container,
        :host-context(body.has-glass) .insights-container,
        :host-context(body.has-glass) .stt-message,
        :host-context(body.has-glass) .outline-item,
        :host-context(body.has-glass) .request-item,
        :host-context(body.has-glass) .markdown-content,
        :host-context(body.has-glass) .insights-container pre,
        :host-context(body.has-glass) .insights-container p code,
        :host-context(body.has-glass) .insights-container pre code {
            background: transparent !important;
            border: none !important;
            outline: none !important;
            box-shadow: none !important;
            filter: none !important;
            backdrop-filter: none !important;
        }

        :host-context(body.has-glass) .assistant-container::before,
        :host-context(body.has-glass) .assistant-container::after {
            display: none !important;
        }

        :host-context(body.has-glass) .toggle-button:hover,
        :host-context(body.has-glass) .copy-button:hover,
        :host-context(body.has-glass) .outline-item:hover,
        :host-context(body.has-glass) .request-item.clickable:hover,
        :host-context(body.has-glass) .markdown-content:hover {
            background: transparent !important;
            transform: none !important;
        }

        :host-context(body.has-glass) .transcription-container::-webkit-scrollbar-track,
        :host-context(body.has-glass) .transcription-container::-webkit-scrollbar-thumb,
        :host-context(body.has-glass) .insights-container::-webkit-scrollbar-track,
        :host-context(body.has-glass) .insights-container::-webkit-scrollbar-thumb {
            background: transparent !important;
        }
        :host-context(body.has-glass) * {
            animation: none !important;
            transition: none !important;
            transform: none !important;
            filter: none !important;
            backdrop-filter: none !important;
            box-shadow: none !important;
        }

        :host-context(body.has-glass) .assistant-container,
        :host-context(body.has-glass) .stt-message,
        :host-context(body.has-glass) .toggle-button,
        :host-context(body.has-glass) .copy-button {
            border-radius: 0 !important;
        }

        :host-context(body.has-glass) ::-webkit-scrollbar,
        :host-context(body.has-glass) ::-webkit-scrollbar-track,
        :host-context(body.has-glass) ::-webkit-scrollbar-thumb {
            background: transparent !important;
            width: 0 !important;      /* 스크롤바 자체 숨기기 */
        }
        :host-context(body.has-glass) .assistant-container,
        :host-context(body.has-glass) .top-bar,
        :host-context(body.has-glass) .toggle-button,
        :host-context(body.has-glass) .copy-button,
        :host-context(body.has-glass) .transcription-container,
        :host-context(body.has-glass) .insights-container,
        :host-context(body.has-glass) .stt-message,
        :host-context(body.has-glass) .outline-item,
        :host-context(body.has-glass) .request-item,
        :host-context(body.has-glass) .markdown-content,
        :host-context(body.has-glass) .insights-container pre,
        :host-context(body.has-glass) .insights-container p code,
        :host-context(body.has-glass) .insights-container pre code {
            background: transparent !important;
            border: none !important;
            outline: none !important;
            box-shadow: none !important;
            filter: none !important;
            backdrop-filter: none !important;
        }

        :host-context(body.has-glass) .assistant-container::before,
        :host-context(body.has-glass) .assistant-container::after {
            display: none !important;
        }

        :host-context(body.has-glass) .toggle-button:hover,
        :host-context(body.has-glass) .copy-button:hover,
        :host-context(body.has-glass) .outline-item:hover,
        :host-context(body.has-glass) .request-item.clickable:hover,
        :host-context(body.has-glass) .markdown-content:hover {
            background: transparent !important;
            transform: none !important;
        }

        :host-context(body.has-glass) .transcription-container::-webkit-scrollbar-track,
        :host-context(body.has-glass) .transcription-container::-webkit-scrollbar-thumb,
        :host-context(body.has-glass) .insights-container::-webkit-scrollbar-track,
        :host-context(body.has-glass) .insights-container::-webkit-scrollbar-thumb {
            background: transparent !important;
        }
        :host-context(body.has-glass) * {
            animation: none !important;
            transition: none !important;
            transform: none !important;
            filter: none !important;
            backdrop-filter: none !important;
            box-shadow: none !important;
        }

        :host-context(body.has-glass) .assistant-container,
        :host-context(body.has-glass) .stt-message,
        :host-context(body.has-glass) .toggle-button,
        :host-context(body.has-glass) .copy-button {
            border-radius: 0 !important;
        }

        :host-context(body.has-glass) ::-webkit-scrollbar,
        :host-context(body.has-glass) ::-webkit-scrollbar-track,
        :host-context(body.has-glass) ::-webkit-scrollbar-thumb {
            background: transparent !important;
            width: 0 !important;
        }
        
        /* Team collaboration styles */
        .team-indicator {
            display: flex;
            align-items: center;
            gap: 4px;
            margin-left: 8px;
            padding: 2px 6px;
            background: rgba(0, 122, 255, 0.1);
            border-radius: 3px;
            border: 1px solid rgba(0, 122, 255, 0.2);
        }
        
        .team-icon {
            width: 14px;
            height: 14px;
            background: rgba(0, 122, 255, 0.6);
            border-radius: 2px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 8px;
            font-weight: 600;
            color: white;
        }
        
        .team-name {
            font-size: 9px;
            color: rgba(0, 122, 255, 0.9);
            font-weight: 500;
        }
        
        .team-button {
            background: rgba(0, 122, 255, 0.1);
            border: 1px solid rgba(0, 122, 255, 0.3);
            border-radius: 3px;
            padding: 3px 6px;
            color: rgba(0, 122, 255, 0.9);
            font-size: 9px;
            cursor: pointer;
            transition: all 0.15s ease;
            margin-left: 4px;
            display: flex;
            align-items: center;
            gap: 2px;
        }
        
        .team-button:hover {
            background: rgba(0, 122, 255, 0.2);
            border-color: rgba(0, 122, 255, 0.5);
        }
        
        .team-button svg {
            width: 10px;
            height: 10px;
        }
        
        .note-button {
            background: rgba(255, 193, 7, 0.1) !important;
            border-color: rgba(255, 193, 7, 0.3) !important;
            color: rgba(255, 193, 7, 0.9) !important;
        }
        
        .note-button:hover {
            background: rgba(255, 193, 7, 0.2) !important;
            border-color: rgba(255, 193, 7, 0.5) !important;
        }
        
        .invite-button {
            background: rgba(40, 167, 69, 0.1) !important;
            border-color: rgba(40, 167, 69, 0.3) !important;
            color: rgba(40, 167, 69, 0.9) !important;
        }
        
        .invite-button:hover {
            background: rgba(40, 167, 69, 0.2) !important;
            border-color: rgba(40, 167, 69, 0.5) !important;
        }
        
        /* Collaboration bar */
        .collaboration-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 4px 16px;
            background: rgba(0, 122, 255, 0.05);
            border-bottom: 1px solid rgba(0, 122, 255, 0.1);
            font-size: 10px;
        }
        
        .collaboration-status {
            display: flex;
            align-items: center;
            gap: 4px;
            color: rgba(0, 122, 255, 0.8);
        }
        
        .live-indicator {
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: rgba(0, 122, 255, 0.6);
            animation: pulse 2s infinite;
        }
        
        .participants-list {
            display: flex;
            gap: 3px;
            align-items: center;
        }
        
        .participant-avatar {
            width: 18px;
            height: 18px;
            border-radius: 50%;
            background: rgba(255, 255, 255, 0.2);
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 7px;
            color: white;
            font-weight: 600;
        }
        
        /* Team notes panel */
        .team-notes-panel {
            background: rgba(255, 193, 7, 0.05);
            border-bottom: 1px solid rgba(255, 193, 7, 0.1);
            font-size: 10px;
        }
        
        .notes-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 6px 16px;
            color: rgba(255, 193, 7, 0.9);
            font-weight: 500;
        }
        
        .notes-toggle {
            background: transparent;
            border: none;
            color: rgba(255, 193, 7, 0.7);
            cursor: pointer;
            font-size: 12px;
            padding: 0;
            width: 16px;
            height: 16px;
        }
        
        .notes-list {
            padding: 0 16px 8px;
        }
        
        .note-item {
            padding: 4px 8px;
            background: rgba(255, 193, 7, 0.1);
            border-radius: 3px;
            margin-bottom: 4px;
            border-left: 2px solid rgba(255, 193, 7, 0.3);
        }
        
        .note-author {
            font-weight: 500;
            color: rgba(255, 193, 7, 0.9);
            font-size: 9px;
            margin-bottom: 2px;
        }
        
        .note-content {
            color: rgba(255, 255, 255, 0.8);
            font-size: 9px;
            line-height: 1.3;
            margin-bottom: 2px;
        }
        
        .note-time {
            color: rgba(255, 255, 255, 0.5);
            font-size: 8px;
        }
    `;

    static properties = {
        viewMode: { type: String },
        isHovering: { type: Boolean },
        isAnimating: { type: Boolean },
        copyState: { type: String },
        elapsedTime: { type: String },
        captureStartTime: { type: Number },
        isSessionActive: { type: Boolean },
        hasCompletedRecording: { type: Boolean },
        teamMode: { type: Boolean },
        currentTeam: { type: Object },
        collaborators: { type: Array },
        isSharedSession: { type: Boolean },
        sessionSharing: { type: Boolean },
        teamNotes: { type: Array },
        realTimeParticipants: { type: Array },
        sessionId: { type: String },
    };

    constructor() {
        super();
        this.isSessionActive = false;
        this.hasCompletedRecording = false;
        this.viewMode = 'insights';
        this.isHovering = false;
        this.isAnimating = false;
        this.elapsedTime = '00:00';
        this.captureStartTime = null;
        this.timerInterval = null;
        this.adjustHeightThrottle = null;
        this.isThrottled = false;
        this.copyState = 'idle';
        this.copyTimeout = null;
        this.teamMode = false;
        this.currentTeam = null;
        this.collaborators = [];
        this.isSharedSession = false;
        this.sessionSharing = false;
        this.teamNotes = [];
        this.realTimeParticipants = [];
        this.sessionId = null;

        this.adjustWindowHeight = this.adjustWindowHeight.bind(this);
        this.handleShareSession = this.handleShareSession.bind(this);
        this.handleJoinSharedSession = this.handleJoinSharedSession.bind(this);
        this.handleAddTeamNote = this.handleAddTeamNote.bind(this);
        this.handleInviteCollaborator = this.handleInviteCollaborator.bind(this);
    }

    connectedCallback() {
        super.connectedCallback();
        // Only start timer if session is active
        if (this.isSessionActive) {
            this.startTimer();
        }
        if (window.api) {
            window.api.listenView.onSessionStateChanged((event, { isActive, sessionData }) => {
                const wasActive = this.isSessionActive;
                this.isSessionActive = isActive;
                
                if (sessionData) {
                    this.sessionId = sessionData.id;
                    this.teamMode = sessionData.teamMode || false;
                    this.currentTeam = sessionData.currentTeam || null;
                    this.isSharedSession = sessionData.isShared || false;
                    this.sessionSharing = sessionData.sharingEnabled || false;
                }

                if (!wasActive && isActive) {
                    this.hasCompletedRecording = false;
                    this.startTimer();
                    // Reset child components
                    this.updateComplete.then(() => {
                        const sttView = this.shadowRoot.querySelector('stt-view');
                        const summaryView = this.shadowRoot.querySelector('summary-view');
                        if (sttView) sttView.resetTranscript();
                        if (summaryView) summaryView.resetAnalysis();
                    });
                    
                    // Load team context if in team mode
                    if (this.teamMode && this.currentTeam) {
                        this.loadTeamContext();
                    }
                    
                    this.requestUpdate();
                }
                if (wasActive && !isActive) {
                    this.hasCompletedRecording = true;
                    this.stopTimer();
                    
                    // Auto-share completed session if team sharing is enabled
                    if (this.teamMode && this.sessionSharing && this.sessionId) {
                        this.autoShareCompletedSession();
                    }
                    
                    this.requestUpdate();
                }
            });
            
            // Team collaboration events
            window.api.teamView?.onCollaboratorJoined?.((event, data) => {
                if (data.sessionId === this.sessionId) {
                    this.realTimeParticipants = data.participants;
                    this.requestUpdate();
                }
            });
            
            window.api.teamView?.onCollaboratorLeft?.((event, data) => {
                if (data.sessionId === this.sessionId) {
                    this.realTimeParticipants = data.participants;
                    this.requestUpdate();
                }
            });
            
            window.api.teamView?.onTeamNotesUpdated?.((event, data) => {
                if (data.sessionId === this.sessionId) {
                    this.teamNotes = data.notes;
                    this.requestUpdate();
                }
            });
        }
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.stopTimer();

        if (this.adjustHeightThrottle) {
            clearTimeout(this.adjustHeightThrottle);
            this.adjustHeightThrottle = null;
        }
        if (this.copyTimeout) {
            clearTimeout(this.copyTimeout);
        }
    }

    startTimer() {
        this.captureStartTime = Date.now();
        this.timerInterval = setInterval(() => {
            const elapsed = Math.floor((Date.now() - this.captureStartTime) / 1000);
            const minutes = Math.floor(elapsed / 60)
                .toString()
                .padStart(2, '0');
            const seconds = (elapsed % 60).toString().padStart(2, '0');
            this.elapsedTime = `${minutes}:${seconds}`;
            this.requestUpdate();
        }, 1000);
    }

    stopTimer() {
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
    }

    adjustWindowHeight() {
        if (!window.api) return;

        this.updateComplete
            .then(() => {
                const topBar = this.shadowRoot.querySelector('.top-bar');
                const activeContent = this.viewMode === 'transcript'
                    ? this.shadowRoot.querySelector('stt-view')
                    : this.shadowRoot.querySelector('summary-view');

                if (!topBar || !activeContent) return;

                const topBarHeight = topBar.offsetHeight;

                const contentHeight = activeContent.scrollHeight;

                const idealHeight = topBarHeight + contentHeight;

                const targetHeight = Math.min(700, idealHeight);

                console.log(
                    `[Height Adjusted] Mode: ${this.viewMode}, TopBar: ${topBarHeight}px, Content: ${contentHeight}px, Ideal: ${idealHeight}px, Target: ${targetHeight}px`
                );

                window.api.listenView.adjustWindowHeight('listen', targetHeight);
            })
            .catch(error => {
                console.error('Error in adjustWindowHeight:', error);
            });
    }

    toggleViewMode() {
        this.viewMode = this.viewMode === 'insights' ? 'transcript' : 'insights';
        this.requestUpdate();
    }

    handleCopyHover(isHovering) {
        this.isHovering = isHovering;
        if (isHovering) {
            this.isAnimating = true;
        } else {
            this.isAnimating = false;
        }
        this.requestUpdate();
    }

    async handleCopy() {
        if (this.copyState === 'copied') return;

        let textToCopy = '';

        if (this.viewMode === 'transcript') {
            const sttView = this.shadowRoot.querySelector('stt-view');
            textToCopy = sttView ? sttView.getTranscriptText() : '';
        } else {
            const summaryView = this.shadowRoot.querySelector('summary-view');
            textToCopy = summaryView ? summaryView.getSummaryText() : '';
        }

        try {
            await navigator.clipboard.writeText(textToCopy);
            console.log('Content copied to clipboard');

            this.copyState = 'copied';
            this.requestUpdate();

            if (this.copyTimeout) {
                clearTimeout(this.copyTimeout);
            }

            this.copyTimeout = setTimeout(() => {
                this.copyState = 'idle';
                this.requestUpdate();
            }, 1500);
        } catch (err) {
            console.error('Failed to copy:', err);
        }
    }

    adjustWindowHeightThrottled() {
        if (this.isThrottled) {
            return;
        }

        this.adjustWindowHeight();

        this.isThrottled = true;

        this.adjustHeightThrottle = setTimeout(() => {
            this.isThrottled = false;
        }, 16);
    }

    // Team collaboration methods
    getTeamInitials(teamName) {
        if (!teamName) return 'T';
        const words = teamName.trim().split(/\s+/);
        if (words.length >= 2) {
            return (words[0][0] + words[1][0]).toUpperCase();
        }
        return teamName.substring(0, 2).toUpperCase();
    }

    getInitials(name) {
        if (!name) return '?';
        const words = name.trim().split(/\s+/);
        if (words.length >= 2) {
            return (words[0][0] + words[1][0]).toUpperCase();
        }
        return name.substring(0, 1).toUpperCase();
    }

    async loadTeamContext() {
        if (!this.teamMode || !this.currentTeam) return;

        try {
            if (window.api && window.api.teamView) {
                const teamNotes = await window.api.teamView.getSessionNotes({
                    sessionId: this.sessionId,
                    teamId: this.currentTeam.id
                });
                this.teamNotes = teamNotes.items || [];
                this.requestUpdate();
            }
        } catch (error) {
            console.error('Failed to load team context:', error);
        }
    }

    async handleShareSession() {
        if (!this.teamMode || !this.currentTeam || !this.sessionId) return;

        try {
            if (window.api && window.api.teamView) {
                await window.api.teamView.shareSession({
                    sessionId: this.sessionId,
                    teamId: this.currentTeam.id,
                    sessionType: 'listen',
                    permissions: {
                        canView: true,
                        canComment: true,
                        canEdit: false
                    }
                });
                
                this.isSharedSession = true;
                this.requestUpdate();
                
                console.log('Session shared with team successfully');
            }
        } catch (error) {
            console.error('Failed to share session:', error);
        }
    }

    async handleJoinSharedSession(sessionId) {
        if (!this.teamMode || !this.currentTeam) return;

        try {
            if (window.api && window.api.teamView) {
                await window.api.teamView.joinSharedSession({
                    sessionId,
                    teamId: this.currentTeam.id,
                    userId: this.currentUser?.id
                });
                
                console.log('Joined shared session successfully');
            }
        } catch (error) {
            console.error('Failed to join shared session:', error);
        }
    }

    async handleAddTeamNote() {
        if (!this.teamMode || !this.currentTeam || !this.sessionId) return;

        const noteContent = prompt('Add a note about this listening session:');
        if (!noteContent) return;

        try {
            if (window.api && window.api.teamView) {
                await window.api.teamView.addSessionNote({
                    sessionId: this.sessionId,
                    teamId: this.currentTeam.id,
                    content: noteContent,
                    timestamp: Date.now(),
                    type: 'listen_session'
                });
                
                // Refresh team notes
                await this.loadTeamContext();
            }
        } catch (error) {
            console.error('Failed to add team note:', error);
        }
    }

    async handleInviteCollaborator() {
        if (!this.teamMode || !this.currentTeam || !this.sessionId) return;

        const email = prompt('Enter email of collaborator to invite:');
        if (!email) return;

        try {
            if (window.api && window.api.teamView) {
                await window.api.teamView.inviteToSession({
                    sessionId: this.sessionId,
                    teamId: this.currentTeam.id,
                    email,
                    permissions: {
                        canView: true,
                        canComment: true,
                        canEdit: false
                    }
                });
                
                console.log('Invitation sent successfully');
            }
        } catch (error) {
            console.error('Failed to invite collaborator:', error);
        }
    }

    async autoShareCompletedSession() {
        if (!this.teamMode || !this.currentTeam || !this.sessionId) return;

        try {
            if (window.api && window.api.teamView) {
                await window.api.teamView.shareCompletedSession({
                    sessionId: this.sessionId,
                    teamId: this.currentTeam.id,
                    autoShared: true,
                    sessionType: 'listen'
                });
                
                console.log('Session auto-shared with team');
            }
        } catch (error) {
            console.error('Failed to auto-share session:', error);
        }
    }

    toggleNotesPanel() {
        const notesPanel = this.shadowRoot.querySelector('.team-notes-panel');
        const notesList = this.shadowRoot.querySelector('.notes-list');
        const toggle = this.shadowRoot.querySelector('.notes-toggle');
        
        if (notesList.style.display === 'none') {
            notesList.style.display = 'block';
            toggle.textContent = '−';
        } else {
            notesList.style.display = 'none';
            toggle.textContent = '+';
        }
    }

    updated(changedProperties) {
        super.updated(changedProperties);

        if (changedProperties.has('viewMode')) {
            this.adjustWindowHeight();
        }
    }

    handleSttMessagesUpdated(event) {
        // Handle messages update from SttView if needed
        this.adjustWindowHeightThrottled();
    }

    firstUpdated() {
        super.firstUpdated();
        setTimeout(() => this.adjustWindowHeight(), 200);
    }

    render() {
        const displayText = this.isHovering
            ? this.viewMode === 'transcript'
                ? 'Copy Transcript'
                : 'Copy Glass Analysis'
            : this.viewMode === 'insights'
            ? `Live insights ${this.teamMode ? '(Team)' : ''}`
            : `Glass is Listening ${this.elapsedTime} ${this.isSharedSession ? '(Shared)' : ''}`;

        return html`
            <div class="assistant-container">
                <div class="top-bar">
                    <div class="bar-left-text">
                        <span class="bar-left-text-content ${this.isAnimating ? 'slide-in' : ''}">${displayText}</span>
                        ${this.teamMode && this.currentTeam ? html`
                            <div class="team-indicator">
                                <div class="team-icon">${this.getTeamInitials(this.currentTeam.name)}</div>
                                <span class="team-name">${this.currentTeam.name}</span>
                            </div>
                        ` : ''}
                    </div>
                    <div class="bar-controls">
                        ${this.teamMode && this.currentTeam ? html`
                            <button class="team-button share-button" @click=${this.handleShareSession} title="Share session with team">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M22 2L15 22l-4-9-9-4z"/>
                                </svg>
                                Share
                            </button>
                            <button class="team-button note-button" @click=${this.handleAddTeamNote} title="Add team note">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                                    <polyline points="14,2 14,8 20,8"/>
                                </svg>
                                Note
                            </button>
                            <button class="team-button invite-button" @click=${this.handleInviteCollaborator} title="Invite collaborator">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                                    <circle cx="8.5" cy="7" r="4"/>
                                    <line x1="20" y1="8" x2="20" y2="14"/>
                                    <line x1="23" y1="11" x2="17" y2="11"/>
                                </svg>
                                Invite
                            </button>
                        ` : ''}
                        <button class="toggle-button" @click=${this.toggleViewMode}>
                            ${this.viewMode === 'insights'
                                ? html`
                                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                          <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z" />
                                          <circle cx="12" cy="12" r="3" />
                                      </svg>
                                      <span>Show Transcript</span>
                                  `
                                : html`
                                      <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                          <path d="M9 11l3 3L22 4" />
                                          <path d="M22 12v7a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h11" />
                                      </svg>
                                      <span>Show Insights</span>
                                  `}
                        </button>
                        <button
                            class="copy-button ${this.copyState === 'copied' ? 'copied' : ''}"
                            @click=${this.handleCopy}
                            @mouseenter=${() => this.handleCopyHover(true)}
                            @mouseleave=${() => this.handleCopyHover(false)}
                        >
                            <svg class="copy-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                                <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
                            </svg>
                            <svg class="check-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                                <path d="M20 6L9 17l-5-5" />
                            </svg>
                        </button>
                    </div>
                </div>
                
                <!-- Real-time Collaboration Indicator -->
                ${this.realTimeParticipants.length > 0 ? html`
                    <div class="collaboration-bar">
                        <div class="collaboration-status">
                            <div class="live-indicator"></div>
                            <span>Live collaboration (${this.realTimeParticipants.length})</span>
                        </div>
                        <div class="participants-list">
                            ${this.realTimeParticipants.map(participant => html`
                                <div class="participant-avatar" title="${participant.name}">
                                    ${this.getInitials(participant.name)}
                                </div>
                            `)}
                        </div>
                    </div>
                ` : ''}
                
                <!-- Team Notes Panel -->
                ${this.teamMode && this.teamNotes.length > 0 ? html`
                    <div class="team-notes-panel">
                        <div class="notes-header">
                            <span>Team Notes (${this.teamNotes.length})</span>
                            <button class="notes-toggle" @click=${this.toggleNotesPanel}>−</button>
                        </div>
                        <div class="notes-list">
                            ${this.teamNotes.slice(0, 3).map(note => html`
                                <div class="note-item">
                                    <div class="note-author">${note.author}</div>
                                    <div class="note-content">${note.content}</div>
                                    <div class="note-time">${note.timeAgo}</div>
                                </div>
                            `)}
                        </div>
                    </div>
                ` : ''}

                <stt-view 
                    .isVisible=${this.viewMode === 'transcript'}
                    .teamMode=${this.teamMode}
                    .sessionId=${this.sessionId}
                    @stt-messages-updated=${this.handleSttMessagesUpdated}
                ></stt-view>

                <summary-view 
                    .isVisible=${this.viewMode === 'insights'}
                    .hasCompletedRecording=${this.hasCompletedRecording}
                    .teamMode=${this.teamMode}
                    .teamContext=${this.currentTeam}
                    .sessionId=${this.sessionId}
                ></summary-view>
            </div>
        `;
    }
}

customElements.define('listen-view', ListenView);
