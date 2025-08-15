import { html, css, LitElement } from '../../ui/assets/lit-core-2.7.4.min.js';
import { parser, parser_write, parser_end, default_renderer } from '../../ui/assets/smd.js';

export class AskView extends LitElement {
    static properties = {
        currentResponse: { type: String },
        currentQuestion: { type: String },
        isLoading: { type: Boolean },
        copyState: { type: String },
        isHovering: { type: Boolean },
        hoveredLineIndex: { type: Number },
        lineCopyState: { type: Object },
        showTextInput: { type: Boolean },
        headerText: { type: String },
        headerAnimating: { type: Boolean },
        isStreaming: { type: Boolean },
        teamMode: { type: Boolean },
        currentTeam: { type: Object },
        teamKnowledgeBase: { type: Array },
        collaborators: { type: Array },
        teamSuggestions: { type: Array },
        isTeamSearching: { type: Boolean },
        hasTeamContext: { type: Boolean },
        sessionSharing: { type: Boolean },
        knowledgeSearchResults: { type: Array },
    };

    static styles = css`
        :host {
            display: block;
            width: 100%;
            height: 100%;
            color: white;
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

        @keyframes slideUp {
            0% {
                opacity: 1;
                transform: translateY(0) scale(1);
                filter: blur(0px);
            }
            30% {
                opacity: 0.7;
                transform: translateY(-20%) scale(0.98);
                filter: blur(0.5px);
            }
            70% {
                opacity: 0.3;
                transform: translateY(-80%) scale(0.92);
                filter: blur(1.5px);
            }
            100% {
                opacity: 0;
                transform: translateY(-150%) scale(0.85);
                filter: blur(2px);
            }
        }

        @keyframes slideDown {
            0% {
                opacity: 0;
                transform: translateY(-150%) scale(0.85);
                filter: blur(2px);
            }
            30% {
                opacity: 0.5;
                transform: translateY(-50%) scale(0.92);
                filter: blur(1px);
            }
            65% {
                opacity: 0.9;
                transform: translateY(-5%) scale(0.99);
                filter: blur(0.2px);
            }
            85% {
                opacity: 0.98;
                transform: translateY(2%) scale(1.005);
                filter: blur(0px);
            }
            100% {
                opacity: 1;
                transform: translateY(0) scale(1);
                filter: blur(0px);
            }
        }

        * {
            font-family: 'Helvetica Neue', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            cursor: default;
            user-select: none;
        }

        /* Allow text selection in assistant responses */
        .response-container, .response-container * {
            user-select: text !important;
            cursor: text !important;
        }

        .response-container pre {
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

        .response-container code {
            font-family: 'Monaco', 'Menlo', 'Consolas', monospace !important;
            font-size: 11px !important;
            background: transparent !important;
            white-space: pre !important;
            word-wrap: normal !important;
            word-break: normal !important;
        }

        .response-container pre code {
            white-space: pre !important;
            word-wrap: normal !important;
            word-break: normal !important;
            display: block !important;
        }

        .response-container p code {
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
        .hljs-variable {
            color: #8be9fd !important;
        }
        .hljs-built_in {
            color: #ffb86c !important;
        }
        .hljs-title {
            color: #50fa7b !important;
        }
        .hljs-attr {
            color: #50fa7b !important;
        }
        .hljs-tag {
            color: #ff79c6 !important;
        }

        .ask-container {
            display: flex;
            flex-direction: column;
            height: 100%;
            width: 100%;
            background: rgba(0, 0, 0, 0.6);
            border-radius: 12px;
            outline: 0.5px rgba(255, 255, 255, 0.3) solid;
            outline-offset: -1px;
            backdrop-filter: blur(1px);
            box-sizing: border-box;
            position: relative;
            overflow: hidden;
        }

        .ask-container::before {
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
            filter: blur(10px);
            z-index: -1;
        }

        .response-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 12px 16px;
            background: transparent;
            border-bottom: 1px solid rgba(255, 255, 255, 0.1);
            flex-shrink: 0;
        }

        .response-header.hidden {
            display: none;
        }

        .header-left {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-shrink: 0;
        }

        .response-icon {
            width: 20px;
            height: 20px;
            background: rgba(255, 255, 255, 0.2);
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
        }

        .response-icon svg {
            width: 12px;
            height: 12px;
            stroke: rgba(255, 255, 255, 0.9);
        }

        .response-label {
            font-size: 13px;
            font-weight: 500;
            color: rgba(255, 255, 255, 0.9);
            white-space: nowrap;
            position: relative;
            overflow: hidden;
        }

        .response-label.animating {
            animation: fadeInOut 0.3s ease-in-out;
        }

        @keyframes fadeInOut {
            0% {
                opacity: 1;
                transform: translateY(0);
            }
            50% {
                opacity: 0;
                transform: translateY(-10px);
            }
            100% {
                opacity: 1;
                transform: translateY(0);
            }
        }

        .header-right {
            display: flex;
            align-items: center;
            gap: 8px;
            flex: 1;
            justify-content: flex-end;
        }

        .question-text {
            font-size: 13px;
            color: rgba(255, 255, 255, 0.7);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            max-width: 300px;
            margin-right: 8px;
        }

        .header-controls {
            display: flex;
            gap: 8px;
            align-items: center;
            flex-shrink: 0;
        }

        .copy-button {
            background: transparent;
            color: rgba(255, 255, 255, 0.9);
            border: 1px solid rgba(255, 255, 255, 0.2);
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

        .close-button {
            background: rgba(255, 255, 255, 0.07);
            color: white;
            border: none;
            padding: 4px;
            border-radius: 20px;
            outline: 1px rgba(255, 255, 255, 0.3) solid;
            outline-offset: -1px;
            backdrop-filter: blur(0.5px);
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 20px;
            height: 20px;
        }

        .close-button:hover {
            background: rgba(255, 255, 255, 0.1);
            color: rgba(255, 255, 255, 1);
        }

        .response-container {
            flex: 1;
            padding: 16px;
            padding-left: 48px;
            overflow-y: auto;
            font-size: 14px;
            line-height: 1.6;
            background: transparent;
            min-height: 0;
            max-height: 400px;
            position: relative;
        }

        .response-container.hidden {
            display: none;
        }

        .response-container::-webkit-scrollbar {
            width: 6px;
        }

        .response-container::-webkit-scrollbar-track {
            background: rgba(255, 255, 255, 0.05);
            border-radius: 3px;
        }

        .response-container::-webkit-scrollbar-thumb {
            background: rgba(255, 255, 255, 0.2);
            border-radius: 3px;
        }

        .response-container::-webkit-scrollbar-thumb:hover {
            background: rgba(255, 255, 255, 0.3);
        }

        .loading-dots {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            padding: 40px;
        }

        .loading-dot {
            width: 8px;
            height: 8px;
            background: rgba(255, 255, 255, 0.6);
            border-radius: 50%;
            animation: pulse 1.5s ease-in-out infinite;
        }

        .loading-dot:nth-child(1) {
            animation-delay: 0s;
        }

        .loading-dot:nth-child(2) {
            animation-delay: 0.2s;
        }

        .loading-dot:nth-child(3) {
            animation-delay: 0.4s;
        }

        @keyframes pulse {
            0%,
            80%,
            100% {
                opacity: 0.3;
                transform: scale(0.8);
            }
            40% {
                opacity: 1;
                transform: scale(1.2);
            }
        }

        .response-line {
            position: relative;
            padding: 2px 0;
            margin: 0;
            transition: background-color 0.15s ease;
        }

        .response-line:hover {
            background: rgba(255, 255, 255, 0.05);
            border-radius: 4px;
        }

        .line-copy-button {
            position: absolute;
            left: -32px;
            top: 50%;
            transform: translateY(-50%);
            background: rgba(255, 255, 255, 0.1);
            border: 1px solid rgba(255, 255, 255, 0.2);
            border-radius: 3px;
            padding: 2px;
            cursor: pointer;
            opacity: 0;
            transition: opacity 0.15s ease, background-color 0.15s ease;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 20px;
            height: 20px;
        }

        .response-line:hover .line-copy-button {
            opacity: 1;
        }

        .line-copy-button:hover {
            background: rgba(255, 255, 255, 0.2);
        }

        .line-copy-button.copied {
            background: rgba(40, 167, 69, 0.3);
        }

        .line-copy-button svg {
            width: 12px;
            height: 12px;
            stroke: rgba(255, 255, 255, 0.9);
        }

        .text-input-container {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 12px 16px;
            background: rgba(0, 0, 0, 0.1);
            border-top: 1px solid rgba(255, 255, 255, 0.1);
            flex-shrink: 0;
            transition: opacity 0.1s ease-in-out, transform 0.1s ease-in-out;
            transform-origin: bottom;
        }

        .text-input-container.hidden {
            opacity: 0;
            transform: scaleY(0);
            padding: 0;
            height: 0;
            overflow: hidden;
            border-top: none;
        }

        .text-input-container.no-response {
            border-top: none;
        }

        #textInput {
            flex: 1;
            padding: 10px 14px;
            background: rgba(0, 0, 0, 0.2);
            border-radius: 20px;
            outline: none;
            border: none;
            color: white;
            font-size: 14px;
            font-family: 'Helvetica Neue', sans-serif;
            font-weight: 400;
        }

        #textInput::placeholder {
            color: rgba(255, 255, 255, 0.5);
        }

        #textInput:focus {
            outline: none;
        }

        .response-line h1,
        .response-line h2,
        .response-line h3,
        .response-line h4,
        .response-line h5,
        .response-line h6 {
            color: rgba(255, 255, 255, 0.95);
            margin: 16px 0 8px 0;
            font-weight: 600;
        }

        .response-line p {
            margin: 8px 0;
            color: rgba(255, 255, 255, 0.9);
        }

        .response-line ul,
        .response-line ol {
            margin: 8px 0;
            padding-left: 20px;
        }

        .response-line li {
            margin: 4px 0;
            color: rgba(255, 255, 255, 0.9);
        }

        .response-line code {
            background: rgba(255, 255, 255, 0.1);
            color: rgba(255, 255, 255, 0.95);
            padding: 2px 6px;
            border-radius: 4px;
            font-family: 'Monaco', 'Menlo', monospace;
            font-size: 13px;
        }

        .response-line pre {
            background: rgba(255, 255, 255, 0.05);
            color: rgba(255, 255, 255, 0.95);
            padding: 12px;
            border-radius: 6px;
            overflow-x: auto;
            margin: 12px 0;
            border: 1px solid rgba(255, 255, 255, 0.1);
        }

        .response-line pre code {
            background: none;
            padding: 0;
        }

        .response-line blockquote {
            border-left: 3px solid rgba(255, 255, 255, 0.3);
            margin: 12px 0;
            padding: 8px 16px;
            background: rgba(255, 255, 255, 0.05);
            color: rgba(255, 255, 255, 0.8);
        }

        .empty-state {
            display: flex;
            align-items: center;
            justify-content: center;
            height: 100%;
            color: rgba(255, 255, 255, 0.5);
            font-size: 14px;
        }

        .btn-gap {
            display: flex;
            align-items: center;
            justify-content: center;
            height: 100%;
            gap: 4px;
        }

        /* ────────────────[ GLASS BYPASS ]─────────────── */
        :host-context(body.has-glass) .ask-container,
        :host-context(body.has-glass) .response-header,
        :host-context(body.has-glass) .response-icon,
        :host-context(body.has-glass) .copy-button,
        :host-context(body.has-glass) .close-button,
        :host-context(body.has-glass) .line-copy-button,
        :host-context(body.has-glass) .text-input-container,
        :host-context(body.has-glass) .response-container pre,
        :host-context(body.has-glass) .response-container p code,
        :host-context(body.has-glass) .response-container pre code {
            background: transparent !important;
            border: none !important;
            outline: none !important;
            box-shadow: none !important;
            filter: none !important;
            backdrop-filter: none !important;
        }

        :host-context(body.has-glass) .ask-container::before {
            display: none !important;
        }

        :host-context(body.has-glass) .copy-button:hover,
        :host-context(body.has-glass) .close-button:hover,
        :host-context(body.has-glass) .line-copy-button,
        :host-context(body.has-glass) .line-copy-button:hover,
        :host-context(body.has-glass) .response-line:hover {
            background: transparent !important;
        }

        :host-context(body.has-glass) .response-container::-webkit-scrollbar-track,
        :host-context(body.has-glass) .response-container::-webkit-scrollbar-thumb {
            background: transparent !important;
        }

        .submit-btn, .clear-btn {
            display: flex;
            align-items: center;
            background: transparent;
            color: white;
            border: none;
            border-radius: 6px;
            margin-left: 8px;
            font-size: 13px;
            font-family: 'Helvetica Neue', sans-serif;
            font-weight: 500;
            overflow: hidden;
            cursor: pointer;
            transition: background 0.15s;
            height: 32px;
            padding: 0 10px;
            box-shadow: none;
        }
        .submit-btn:hover, .clear-btn:hover {
            background: rgba(255,255,255,0.1);
        }
        .btn-label {
            margin-right: 8px;
            display: flex;
            align-items: center;
            height: 100%;
        }
        .btn-icon {
            background: rgba(255,255,255,0.1);
            border-radius: 13%;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 18px;
            height: 18px;
        }
        .btn-icon img, .btn-icon svg {
            width: 13px;
            height: 13px;
            display: block;
        }
        .header-clear-btn {
            background: transparent;
            border: none;
            display: flex;
            align-items: center;
            gap: 2px;
            cursor: pointer;
            padding: 0 2px;
        }
        .header-clear-btn .icon-box {
            color: white;
            font-size: 12px;
            font-family: 'Helvetica Neue', sans-serif;
            font-weight: 500;
            background-color: rgba(255, 255, 255, 0.1);
            border-radius: 13%;
            width: 18px;
            height: 18px;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        .header-clear-btn:hover .icon-box {
            background-color: rgba(255,255,255,0.18);
        }

        /* Team context indicator */
        .team-context {
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 4px 8px;
            background: rgba(0, 122, 255, 0.1);
            border: 1px solid rgba(0, 122, 255, 0.2);
            border-radius: 4px;
            font-size: 10px;
            color: rgba(255, 255, 255, 0.8);
            margin-right: 8px;
        }

        .team-icon-small {
            width: 12px;
            height: 12px;
            border-radius: 2px;
            background: rgba(0, 122, 255, 0.6);
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 7px;
            font-weight: 600;
            color: white;
        }

        .team-share-button, .team-note-button, .team-insight-button {
            background: rgba(0, 122, 255, 0.1);
            border: 1px solid rgba(0, 122, 255, 0.3);
            border-radius: 3px;
            padding: 4px 8px;
            color: rgba(0, 122, 255, 0.9);
            font-size: 10px;
            cursor: pointer;
            transition: all 0.15s ease;
            margin-left: 4px;
        }

        .team-share-button:hover, .team-note-button:hover, .team-insight-button:hover {
            background: rgba(0, 122, 255, 0.2);
            border-color: rgba(0, 122, 255, 0.5);
        }

        .team-note-button {
            background: rgba(255, 193, 7, 0.1);
            border-color: rgba(255, 193, 7, 0.3);
            color: rgba(255, 193, 7, 0.9);
        }

        .team-note-button:hover {
            background: rgba(255, 193, 7, 0.2);
            border-color: rgba(255, 193, 7, 0.5);
        }

        .team-insight-button {
            background: rgba(138, 43, 226, 0.1);
            border-color: rgba(138, 43, 226, 0.3);
            color: rgba(138, 43, 226, 0.9);
        }

        .team-insight-button:hover {
            background: rgba(138, 43, 226, 0.2);
            border-color: rgba(138, 43, 226, 0.5);
        }

        /* Team knowledge base integration */
        .team-knowledge-panel {
            background: rgba(0, 0, 0, 0.1);
            border-top: 1px solid rgba(255, 255, 255, 0.1);
            padding: 12px 16px;
            font-size: 12px;
            color: rgba(255, 255, 255, 0.8);
            max-height: 120px;
            overflow-y: auto;
        }

        .knowledge-search-input {
            width: 100%;
            padding: 6px 10px;
            background: rgba(255, 255, 255, 0.1);
            border: 1px solid rgba(255, 255, 255, 0.2);
            border-radius: 4px;
            color: white;
            font-size: 11px;
            margin-bottom: 8px;
        }

        .knowledge-search-input::placeholder {
            color: rgba(255, 255, 255, 0.5);
        }

        .knowledge-results {
            display: flex;
            flex-direction: column;
            gap: 4px;
        }

        .knowledge-item {
            padding: 6px 8px;
            background: rgba(255, 255, 255, 0.05);
            border-radius: 3px;
            cursor: pointer;
            transition: background 0.15s ease;
            border-left: 2px solid rgba(0, 122, 255, 0.3);
        }

        .knowledge-item:hover {
            background: rgba(255, 255, 255, 0.1);
        }

        .knowledge-item-title {
            font-weight: 500;
            color: rgba(255, 255, 255, 0.9);
            font-size: 11px;
            margin-bottom: 2px;
        }

        .knowledge-item-summary {
            color: rgba(255, 255, 255, 0.6);
            font-size: 10px;
            line-height: 1.3;
        }

        .team-suggestions {
            background: rgba(0, 122, 255, 0.05);
            border: 1px solid rgba(0, 122, 255, 0.2);
            border-radius: 6px;
            padding: 8px 12px;
            margin-bottom: 8px;
            font-size: 11px;
        }

        .suggestion-header {
            color: rgba(0, 122, 255, 0.9);
            font-weight: 500;
            margin-bottom: 6px;
            display: flex;
            align-items: center;
            gap: 4px;
        }

        .suggestion-list {
            display: flex;
            flex-wrap: wrap;
            gap: 4px;
        }

        .suggestion-tag {
            background: rgba(0, 122, 255, 0.2);
            color: rgba(0, 122, 255, 0.9);
            padding: 2px 6px;
            border-radius: 3px;
            font-size: 10px;
            cursor: pointer;
            transition: all 0.15s ease;
        }

        .suggestion-tag:hover {
            background: rgba(0, 122, 255, 0.3);
            transform: translateY(-1px);
        }

        /* Collaboration indicators */
        .collaboration-bar {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 6px 16px;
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

        .collaboration-indicator {
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: rgba(0, 122, 255, 0.6);
            animation: pulse 2s infinite;
        }

        .collaborators-list {
            display: flex;
            gap: 4px;
            align-items: center;
        }

        .collaborator-avatar {
            width: 20px;
            height: 20px;
            border-radius: 50%;
            background: rgba(255, 255, 255, 0.2);
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 8px;
            color: white;
            font-weight: 600;
        }

        .typing-indicator {
            color: rgba(255, 255, 255, 0.6);
            font-style: italic;
            animation: fade 1.5s infinite;
        }

        @keyframes fade {
            0%, 100% { opacity: 0.5; }
            50% { opacity: 1; }
        }

        /* Team context enhancement */
        .team-context-enhanced {
            background: linear-gradient(45deg, rgba(0, 122, 255, 0.1), rgba(0, 122, 255, 0.05));
            border: 1px solid rgba(0, 122, 255, 0.3);
            border-radius: 4px;
            padding: 4px 8px;
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 10px;
            color: rgba(255, 255, 255, 0.9);
            margin-right: 8px;
        }

        .team-context-enhanced .team-icon-small {
            background: rgba(0, 122, 255, 0.8);
        }

        .team-knowledge-count {
            background: rgba(0, 122, 255, 0.3);
            color: white;
            padding: 1px 4px;
            border-radius: 2px;
            font-size: 8px;
            font-weight: 600;
        }

        /* Loading states */
        .team-searching {
            display: flex;
            align-items: center;
            gap: 6px;
            color: rgba(255, 255, 255, 0.6);
            font-size: 10px;
            padding: 8px 12px;
        }

        .search-spinner {
            width: 12px;
            height: 12px;
            border: 1px solid rgba(255, 255, 255, 0.2);
            border-top: 1px solid rgba(0, 122, 255, 0.6);
            border-radius: 50%;
            animation: spin 1s linear infinite;
        }

        @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
        }

        /* Team tabs */
        .team-nav-tabs {
            display: flex;
            border-bottom: 1px solid rgba(255, 255, 255, 0.1);
            margin-bottom: 8px;
        }

        .tab-button {
            background: transparent;
            border: none;
            color: rgba(255, 255, 255, 0.6);
            padding: 6px 12px;
            font-size: 10px;
            cursor: pointer;
            transition: all 0.15s ease;
            border-bottom: 2px solid transparent;
        }

        .tab-button.active {
            color: rgba(0, 122, 255, 0.9);
            border-bottom-color: rgba(0, 122, 255, 0.6);
        }

        .tab-button:hover {
            color: rgba(255, 255, 255, 0.8);
        }

        .tab-content {
            min-height: 100px;
            max-height: 150px;
            overflow-y: auto;
        }

        .tab-content.hidden {
            display: none;
        }

        /* Team notes */
        .team-note-item {
            padding: 8px;
            background: rgba(255, 193, 7, 0.05);
            border-radius: 4px;
            margin-bottom: 6px;
            border-left: 3px solid rgba(255, 193, 7, 0.3);
        }

        .note-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 4px;
        }

        .note-author {
            font-weight: 500;
            color: rgba(255, 193, 7, 0.9);
            font-size: 10px;
        }

        .note-time {
            color: rgba(255, 255, 255, 0.5);
            font-size: 9px;
        }

        .note-content {
            color: rgba(255, 255, 255, 0.8);
            font-size: 11px;
            line-height: 1.4;
        }

        .note-context {
            margin-top: 4px;
            color: rgba(255, 255, 255, 0.5);
            font-size: 9px;
            font-style: italic;
        }

        /* Shared sessions */
        .session-item {
            padding: 8px;
            background: rgba(40, 167, 69, 0.05);
            border-radius: 4px;
            margin-bottom: 6px;
            border-left: 3px solid rgba(40, 167, 69, 0.3);
            cursor: pointer;
            transition: background 0.15s ease;
        }

        .session-item:hover {
            background: rgba(40, 167, 69, 0.1);
        }

        .session-title {
            font-weight: 500;
            color: rgba(40, 167, 69, 0.9);
            font-size: 11px;
            margin-bottom: 2px;
        }

        .session-meta {
            display: flex;
            justify-content: space-between;
            margin-bottom: 4px;
        }

        .session-author {
            color: rgba(255, 255, 255, 0.7);
            font-size: 9px;
        }

        .session-time {
            color: rgba(255, 255, 255, 0.5);
            font-size: 9px;
        }

        .session-preview {
            color: rgba(255, 255, 255, 0.6);
            font-size: 10px;
            line-height: 1.3;
        }

        /* Team insights */
        .insight-item {
            padding: 8px;
            background: rgba(138, 43, 226, 0.05);
            border-radius: 4px;
            margin-bottom: 6px;
            border-left: 3px solid rgba(138, 43, 226, 0.3);
        }

        .insight-type {
            font-weight: 500;
            color: rgba(138, 43, 226, 0.9);
            font-size: 10px;
            margin-bottom: 4px;
        }

        .insight-content {
            color: rgba(255, 255, 255, 0.8);
            font-size: 11px;
            line-height: 1.4;
            margin-bottom: 4px;
        }

        .insight-confidence {
            color: rgba(255, 255, 255, 0.5);
            font-size: 9px;
        }

        /* Enhanced knowledge items */
        .knowledge-item-tags {
            display: flex;
            gap: 4px;
            margin-top: 4px;
        }

        .tag {
            background: rgba(0, 122, 255, 0.2);
            color: rgba(0, 122, 255, 0.9);
            padding: 1px 4px;
            border-radius: 2px;
            font-size: 8px;
        }

        .relevance-score {
            color: rgba(255, 255, 255, 0.5);
            font-size: 9px;
            margin-top: 2px;
        }

        .empty-state button {
            background: rgba(0, 122, 255, 0.1);
            border: 1px solid rgba(0, 122, 255, 0.3);
            color: rgba(0, 122, 255, 0.9);
            padding: 4px 8px;
            border-radius: 3px;
            font-size: 10px;
            cursor: pointer;
            margin-top: 4px;
        }

        .empty-state button:hover {
            background: rgba(0, 122, 255, 0.2);
        }
    `;

    constructor() {
        super();
        this.currentResponse = '';
        this.currentQuestion = '';
        this.isLoading = false;
        this.copyState = 'idle';
        this.showTextInput = true;
        this.headerText = 'AI Response';
        this.headerAnimating = false;
        this.isStreaming = false;
        this.teamMode = false;
        this.currentTeam = null;
        this.teamKnowledgeBase = [];
        this.collaborators = [];
        this.teamSuggestions = [];
        this.isTeamSearching = false;
        this.hasTeamContext = false;
        this.sessionSharing = false;
        this.knowledgeSearchResults = [];
        this.teamNotes = [];
        this.sharedSessions = [];
        this.teamInsights = [];
        this.collaborativeAnnotations = [];

        this.marked = null;
        this.hljs = null;
        this.DOMPurify = null;
        this.isLibrariesLoaded = false;

        // SMD.js streaming markdown parser
        this.smdParser = null;
        this.smdContainer = null;
        this.lastProcessedLength = 0;

        this.handleSendText = this.handleSendText.bind(this);
        this.handleTextKeydown = this.handleTextKeydown.bind(this);
        this.handleCopy = this.handleCopy.bind(this);
        this.clearResponseContent = this.clearResponseContent.bind(this);
        this.handleEscKey = this.handleEscKey.bind(this);
        this.handleScroll = this.handleScroll.bind(this);
        this.handleCloseAskWindow = this.handleCloseAskWindow.bind(this);
        this.handleCloseIfNoContent = this.handleCloseIfNoContent.bind(this);
        this.handleTeamKnowledgeSearch = this.handleTeamKnowledgeSearch.bind(this);
        this.handleSuggestionClick = this.handleSuggestionClick.bind(this);
        this.handleKnowledgeItemClick = this.handleKnowledgeItemClick.bind(this);
        this.loadTeamContext = this.loadTeamContext.bind(this);
        this.handleAddTeamNote = this.handleAddTeamNote.bind(this);
        this.handleViewSharedSessions = this.handleViewSharedSessions.bind(this);
        this.handleTeamInsightRequest = this.handleTeamInsightRequest.bind(this);

        this.loadLibraries();

        // --- Resize helpers ---
        this.isThrottled = false;
    }

    connectedCallback() {
        super.connectedCallback();

        console.log('📱 AskView connectedCallback - IPC 이벤트 리스너 설정');

        document.addEventListener('keydown', this.handleEscKey);

        this.resizeObserver = new ResizeObserver(entries => {
            for (const entry of entries) {
                const needed = entry.contentRect.height;
                const current = window.innerHeight;

                if (needed > current - 4) {
                    this.requestWindowResize(Math.ceil(needed));
                }
            }
        });

        const container = this.shadowRoot?.querySelector('.ask-container');
        if (container) this.resizeObserver.observe(container);

        this.handleQuestionFromAssistant = (event, question) => {
            console.log('AskView: Received question from ListenView:', question);
            this.handleSendText(null, question);
        };

        if (window.api) {
            window.api.askView.onShowTextInput(() => {
                console.log('Show text input signal received');
                if (!this.showTextInput) {
                    this.showTextInput = true;
                    this.updateComplete.then(() => this.focusTextInput());
                  } else {
                    this.focusTextInput();
                  }
            });

            window.api.askView.onScrollResponseUp(() => this.handleScroll('up'));
            window.api.askView.onScrollResponseDown(() => this.handleScroll('down'));
            window.api.askView.onAskStateUpdate((event, newState) => {
                this.currentResponse = newState.currentResponse;
                this.currentQuestion = newState.currentQuestion;
                this.isLoading       = newState.isLoading;
                this.isStreaming     = newState.isStreaming;
                this.teamMode        = newState.teamMode || false;
                this.currentTeam     = newState.currentTeam || null;
              
                const wasHidden = !this.showTextInput;
                this.showTextInput = newState.showTextInput;

                // Load team context if in team mode
                if (this.teamMode && this.currentTeam && !this.hasTeamContext) {
                    this.loadTeamContext();
                }
              
                if (newState.showTextInput) {
                  if (wasHidden) {
                    this.updateComplete.then(() => this.focusTextInput());
                  } else {
                    this.focusTextInput();
                  }
                }
              });

            // Team collaboration events
            window.api.teamView?.onCollaboratorJoined?.((event, data) => {
                this.collaborators = data.collaborators;
                this.requestUpdate();
            });

            window.api.teamView?.onTeamNotesUpdated?.((event, data) => {
                this.teamNotes = data.notes;
                this.requestUpdate();
            });

            window.api.teamView?.onSharedSessionsUpdated?.((event, data) => {
                this.sharedSessions = data.sessions;
                this.requestUpdate();
            });

            window.api.teamView?.onTeamInsightsUpdated?.((event, data) => {
                this.teamInsights = data.insights;
                this.requestUpdate();
            });

            window.api.teamView?.onKnowledgeUpdated?.((event, data) => {
                this.teamKnowledgeBase = data.knowledgeBase;
                this.requestUpdate();
            });

            window.api.teamView?.onTeamSuggestions?.((event, data) => {
                this.teamSuggestions = data.suggestions;
                this.requestUpdate();
            });
            console.log('AskView: IPC 이벤트 리스너 등록 완료');
        }
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.resizeObserver?.disconnect();

        console.log('📱 AskView disconnectedCallback - IPC 이벤트 리스너 제거');

        document.removeEventListener('keydown', this.handleEscKey);

        if (this.copyTimeout) {
            clearTimeout(this.copyTimeout);
        }

        if (this.headerAnimationTimeout) {
            clearTimeout(this.headerAnimationTimeout);
        }

        if (this.streamingTimeout) {
            clearTimeout(this.streamingTimeout);
        }

        Object.values(this.lineCopyTimeouts).forEach(timeout => clearTimeout(timeout));

        if (window.api) {
            window.api.askView.removeOnAskStateUpdate(this.handleAskStateUpdate);
            window.api.askView.removeOnShowTextInput(this.handleShowTextInput);
            window.api.askView.removeOnScrollResponseUp(this.handleScroll);
            window.api.askView.removeOnScrollResponseDown(this.handleScroll);
            console.log('✅ AskView: IPC 이벤트 리스너 제거 필요');
        }
    }


    async loadLibraries() {
        try {
            if (!window.marked) {
                await this.loadScript('../../assets/marked-4.3.0.min.js');
            }

            if (!window.hljs) {
                await this.loadScript('../../assets/highlight-11.9.0.min.js');
            }

            if (!window.DOMPurify) {
                await this.loadScript('../../assets/dompurify-3.0.7.min.js');
            }

            this.marked = window.marked;
            this.hljs = window.hljs;
            this.DOMPurify = window.DOMPurify;

            if (this.marked && this.hljs) {
                this.marked.setOptions({
                    highlight: (code, lang) => {
                        if (lang && this.hljs.getLanguage(lang)) {
                            try {
                                return this.hljs.highlight(code, { language: lang }).value;
                            } catch (err) {
                                console.warn('Highlight error:', err);
                            }
                        }
                        try {
                            return this.hljs.highlightAuto(code).value;
                        } catch (err) {
                            console.warn('Auto highlight error:', err);
                        }
                        return code;
                    },
                    breaks: true,
                    gfm: true,
                    pedantic: false,
                    smartypants: false,
                    xhtml: false,
                });

                this.isLibrariesLoaded = true;
                this.renderContent();
                console.log('Markdown libraries loaded successfully in AskView');
            }

            if (this.DOMPurify) {
                this.isDOMPurifyLoaded = true;
                console.log('DOMPurify loaded successfully in AskView');
            }
        } catch (error) {
            console.error('Failed to load libraries in AskView:', error);
        }
    }

    handleCloseAskWindow() {
        // this.clearResponseContent();
        window.api.askView.closeAskWindow();
    }

    handleCloseIfNoContent() {
        if (!this.currentResponse && !this.isLoading && !this.isStreaming) {
            this.handleCloseAskWindow();
        }
    }

    handleEscKey(e) {
        if (e.key === 'Escape') {
            e.preventDefault();
            this.handleCloseIfNoContent();
        }
    }

    clearResponseContent() {
        this.currentResponse = '';
        this.currentQuestion = '';
        this.isLoading = false;
        this.isStreaming = false;
        this.headerText = 'AI Response';
        this.showTextInput = true;
        this.lastProcessedLength = 0;
        this.smdParser = null;
        this.smdContainer = null;
    }

    handleInputFocus() {
        this.isInputFocused = true;
    }

    focusTextInput() {
        requestAnimationFrame(() => {
            const textInput = this.shadowRoot?.getElementById('textInput');
            if (textInput) {
                textInput.focus();
            }
        });
    }


    loadScript(src) {
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = src;
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
        });
    }

    parseMarkdown(text) {
        if (!text) return '';

        if (!this.isLibrariesLoaded || !this.marked) {
            return text;
        }

        try {
            return this.marked(text);
        } catch (error) {
            console.error('Markdown parsing error in AskView:', error);
            return text;
        }
    }

    fixIncompleteCodeBlocks(text) {
        if (!text) return text;

        const codeBlockMarkers = text.match(/```/g) || [];
        const markerCount = codeBlockMarkers.length;

        if (markerCount % 2 === 1) {
            return text + '\n```';
        }

        return text;
    }

    handleScroll(direction) {
        const scrollableElement = this.shadowRoot.querySelector('#responseContainer');
        if (scrollableElement) {
            const scrollAmount = 100; // 한 번에 스크롤할 양 (px)
            if (direction === 'up') {
                scrollableElement.scrollTop -= scrollAmount;
            } else {
                scrollableElement.scrollTop += scrollAmount;
            }
        }
    }


    renderContent() {
        const responseContainer = this.shadowRoot.getElementById('responseContainer');
        if (!responseContainer) return;
    
        // Check loading state
        if (this.isLoading) {
            responseContainer.innerHTML = `
              <div class="loading-dots">
                <div class="loading-dot"></div>
                <div class="loading-dot"></div>
                <div class="loading-dot"></div>
              </div>`;
            this.resetStreamingParser();
            return;
        }
        
        // If there is no response, show empty state
        if (!this.currentResponse) {
            responseContainer.innerHTML = `<div class="empty-state">...</div>`;
            this.resetStreamingParser();
            return;
        }
        
        // Set streaming markdown parser
        this.renderStreamingMarkdown(responseContainer);

        // After updating content, recalculate window height
        this.adjustWindowHeightThrottled();
    }

    resetStreamingParser() {
        this.smdParser = null;
        this.smdContainer = null;
        this.lastProcessedLength = 0;
    }

    renderStreamingMarkdown(responseContainer) {
        try {
            // 파서가 없거나 컨테이너가 변경되었으면 새로 생성
            if (!this.smdParser || this.smdContainer !== responseContainer) {
                this.smdContainer = responseContainer;
                this.smdContainer.innerHTML = '';
                
                // smd.js의 default_renderer 사용
                const renderer = default_renderer(this.smdContainer);
                this.smdParser = parser(renderer);
                this.lastProcessedLength = 0;
            }

            // 새로운 텍스트만 처리 (스트리밍 최적화)
            const currentText = this.currentResponse;
            const newText = currentText.slice(this.lastProcessedLength);
            
            if (newText.length > 0) {
                // 새로운 텍스트 청크를 파서에 전달
                parser_write(this.smdParser, newText);
                this.lastProcessedLength = currentText.length;
            }

            // 스트리밍이 완료되면 파서 종료
            if (!this.isStreaming && !this.isLoading) {
                parser_end(this.smdParser);
            }

            // 코드 하이라이팅 적용
            if (this.hljs) {
                responseContainer.querySelectorAll('pre code').forEach(block => {
                    if (!block.hasAttribute('data-highlighted')) {
                        this.hljs.highlightElement(block);
                        block.setAttribute('data-highlighted', 'true');
                    }
                });
            }

            // 스크롤을 맨 아래로
            responseContainer.scrollTop = responseContainer.scrollHeight;
            
        } catch (error) {
            console.error('Error rendering streaming markdown:', error);
            // 에러 발생 시 기본 텍스트 렌더링으로 폴백
            this.renderFallbackContent(responseContainer);
        }
    }

    renderFallbackContent(responseContainer) {
        const textToRender = this.currentResponse || '';
        
        if (this.isLibrariesLoaded && this.marked && this.DOMPurify) {
            try {
                // 마크다운 파싱
                const parsedHtml = this.marked.parse(textToRender);

                // DOMPurify로 정제
                const cleanHtml = this.DOMPurify.sanitize(parsedHtml, {
                    ALLOWED_TAGS: [
                        'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'strong', 'b', 'em', 'i',
                        'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'a', 'img', 'table', 'thead',
                        'tbody', 'tr', 'th', 'td', 'hr', 'sup', 'sub', 'del', 'ins',
                    ],
                    ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'class', 'id', 'target', 'rel'],
                });

                responseContainer.innerHTML = cleanHtml;

                // 코드 하이라이팅 적용
                if (this.hljs) {
                    responseContainer.querySelectorAll('pre code').forEach(block => {
                        this.hljs.highlightElement(block);
                    });
                }
            } catch (error) {
                console.error('Error in fallback rendering:', error);
                responseContainer.textContent = textToRender;
            }
        } else {
            // 라이브러리가 로드되지 않았을 때 기본 렌더링
            const basicHtml = textToRender
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/\n\n/g, '</p><p>')
                .replace(/\n/g, '<br>')
                .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                .replace(/\*(.*?)\*/g, '<em>$1</em>')
                .replace(/`([^`]+)`/g, '<code>$1</code>');

            responseContainer.innerHTML = `<p>${basicHtml}</p>`;
        }
    }


    requestWindowResize(targetHeight) {
        if (window.api) {
            window.api.askView.adjustWindowHeight(targetHeight);
        }
    }

    animateHeaderText(text) {
        this.headerAnimating = true;
        this.requestUpdate();

        setTimeout(() => {
            this.headerText = text;
            this.headerAnimating = false;
            this.requestUpdate();
        }, 150);
    }

    startHeaderAnimation() {
        this.animateHeaderText('analyzing screen...');

        if (this.headerAnimationTimeout) {
            clearTimeout(this.headerAnimationTimeout);
        }

        this.headerAnimationTimeout = setTimeout(() => {
            this.animateHeaderText('thinking...');
        }, 1500);
    }

    renderMarkdown(content) {
        if (!content) return '';

        if (this.isLibrariesLoaded && this.marked) {
            return this.parseMarkdown(content);
        }

        return content
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.*?)\*/g, '<em>$1</em>')
            .replace(/`(.*?)`/g, '<code>$1</code>');
    }

    fixIncompleteMarkdown(text) {
        if (!text) return text;

        // 불완전한 볼드체 처리
        const boldCount = (text.match(/\*\*/g) || []).length;
        if (boldCount % 2 === 1) {
            text += '**';
        }

        // 불완전한 이탤릭체 처리
        const italicCount = (text.match(/(?<!\*)\*(?!\*)/g) || []).length;
        if (italicCount % 2 === 1) {
            text += '*';
        }

        // 불완전한 인라인 코드 처리
        const inlineCodeCount = (text.match(/`/g) || []).length;
        if (inlineCodeCount % 2 === 1) {
            text += '`';
        }

        // 불완전한 링크 처리
        const openBrackets = (text.match(/\[/g) || []).length;
        const closeBrackets = (text.match(/\]/g) || []).length;
        if (openBrackets > closeBrackets) {
            text += ']';
        }

        const openParens = (text.match(/\]\(/g) || []).length;
        const closeParens = (text.match(/\)\s*$/g) || []).length;
        if (openParens > closeParens && text.endsWith('(')) {
            text += ')';
        }

        return text;
    }


    async handleCopy() {
        if (this.copyState === 'copied') return;

        let responseToCopy = this.currentResponse;

        if (this.isDOMPurifyLoaded && this.DOMPurify) {
            const testHtml = this.renderMarkdown(responseToCopy);
            const sanitized = this.DOMPurify.sanitize(testHtml);

            if (this.DOMPurify.removed && this.DOMPurify.removed.length > 0) {
                console.warn('Unsafe content detected, copy blocked');
                return;
            }
        }

        const textToCopy = `Question: ${this.currentQuestion}\n\nAnswer: ${responseToCopy}`;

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

    async handleLineCopy(lineIndex) {
        const originalLines = this.currentResponse.split('\n');
        const lineToCopy = originalLines[lineIndex];

        if (!lineToCopy) return;

        try {
            await navigator.clipboard.writeText(lineToCopy);
            console.log('Line copied to clipboard');

            // '복사됨' 상태로 UI 즉시 업데이트
            this.lineCopyState = { ...this.lineCopyState, [lineIndex]: true };
            this.requestUpdate(); // LitElement에 UI 업데이트 요청

            // 기존 타임아웃이 있다면 초기화
            if (this.lineCopyTimeouts && this.lineCopyTimeouts[lineIndex]) {
                clearTimeout(this.lineCopyTimeouts[lineIndex]);
            }

            // ✨ 수정된 타임아웃: 1.5초 후 '복사됨' 상태 해제
            this.lineCopyTimeouts[lineIndex] = setTimeout(() => {
                const updatedState = { ...this.lineCopyState };
                delete updatedState[lineIndex];
                this.lineCopyState = updatedState;
                this.requestUpdate(); // UI 업데이트 요청
            }, 1500);
        } catch (err) {
            console.error('Failed to copy line:', err);
        }
    }

    async handleSendText(e, overridingText = '') {
        const textInput = this.shadowRoot?.getElementById('textInput');
        const text = (overridingText || textInput?.value || '').trim();
        // if (!text) return;

        textInput.value = '';

        if (window.api) {
            window.api.askView.sendMessage(text).catch(error => {
                console.error('Error sending text:', error);
            });
        }
    }

    handleTextKeydown(e) {
        // Fix for IME composition issue: Ignore Enter key presses while composing.
        if (e.isComposing) {
            return;
        }

        const isPlainEnter = e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey;
        const isModifierEnter = e.key === 'Enter' && (e.metaKey || e.ctrlKey);

        if (isPlainEnter || isModifierEnter) {
            e.preventDefault();
            this.handleSendText();
        }
    }

    updated(changedProperties) {
        super.updated(changedProperties);
    
        // ✨ isLoading 또는 currentResponse가 변경될 때마다 뷰를 다시 그립니다.
        if (changedProperties.has('isLoading') || changedProperties.has('currentResponse')) {
            this.renderContent();
        }
    
        if (changedProperties.has('showTextInput') || changedProperties.has('isLoading') || changedProperties.has('currentResponse')) {
            this.adjustWindowHeightThrottled();
        }
    
        if (changedProperties.has('showTextInput') && this.showTextInput) {
            this.focusTextInput();
        }

        // Initialize team tabs when team mode changes
        if (changedProperties.has('teamMode') && this.teamMode) {
            this.initializeTeamTabs();
        }
    }

    firstUpdated() {
        setTimeout(() => this.adjustWindowHeight(), 200);
    }


    getTruncatedQuestion(question, maxLength = 30) {
        if (!question) return '';
        if (question.length <= maxLength) return question;
        return question.substring(0, maxLength) + '...';
    }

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

    async handleShareWithTeam() {
        if (!this.teamMode || !this.currentTeam || !this.currentResponse) return;

        try {
            if (window.api && window.api.teamView) {
                await window.api.teamView.shareConversation({
                    question: this.currentQuestion,
                    response: this.currentResponse,
                    teamId: this.currentTeam.id,
                    knowledgeContext: this.getRelevantKnowledgeContext()
                });
                
                // Show feedback
                console.log('Conversation shared with team');
                
                // Update team knowledge base with this conversation
                this.updateTeamKnowledge({
                    question: this.currentQuestion,
                    response: this.currentResponse,
                    timestamp: new Date()
                });
            }
        } catch (error) {
            console.error('Failed to share with team:', error);
        }
    }

    async loadTeamContext() {
        if (!this.teamMode || !this.currentTeam) return;

        try {
            this.hasTeamContext = true;
            
            // Load team knowledge base
            if (window.api && window.api.teamView) {
                const [knowledgeData, suggestions, notes, sessions, insights] = await Promise.all([
                    window.api.teamView.getTeamKnowledge({
                        teamId: this.currentTeam.id,
                        limit: 10
                    }),
                    window.api.teamView.getTeamSuggestions({
                        teamId: this.currentTeam.id,
                        context: 'ask'
                    }),
                    window.api.teamView.getTeamNotes({
                        teamId: this.currentTeam.id,
                        context: 'ask',
                        limit: 5
                    }),
                    window.api.teamView.getSharedSessions({
                        teamId: this.currentTeam.id,
                        type: 'ask',
                        limit: 5
                    }),
                    window.api.teamView.getTeamInsights({
                        teamId: this.currentTeam.id,
                        context: 'ask'
                    })
                ]);
                
                this.teamKnowledgeBase = knowledgeData.items || [];
                this.teamSuggestions = suggestions.items || [];
                this.teamNotes = notes.items || [];
                this.sharedSessions = sessions.items || [];
                this.teamInsights = insights.items || [];
                
                this.requestUpdate();
            }
        } catch (error) {
            console.error('Failed to load team context:', error);
        }
    }

    async handleTeamKnowledgeSearch(event) {
        const query = event.target.value.trim();
        if (!query || query.length < 2 || !this.teamMode) {
            this.knowledgeSearchResults = [];
            this.requestUpdate();
            return;
        }

        this.isTeamSearching = true;
        this.requestUpdate();

        try {
            if (window.api && window.api.teamView) {
                const results = await window.api.teamView.searchTeamKnowledge({
                    teamId: this.currentTeam.id,
                    query,
                    limit: 5
                });
                this.knowledgeSearchResults = results.items || [];
            }
        } catch (error) {
            console.error('Failed to search team knowledge:', error);
            this.knowledgeSearchResults = [];
        } finally {
            this.isTeamSearching = false;
            this.requestUpdate();
        }
    }

    handleSuggestionClick(suggestion) {
        const textInput = this.shadowRoot?.getElementById('textInput');
        if (textInput) {
            textInput.value = suggestion;
            textInput.focus();
        }
    }

    handleKnowledgeItemClick(item) {
        const textInput = this.shadowRoot?.getElementById('textInput');
        if (textInput) {
            const currentValue = textInput.value;
            const contextPrompt = `Based on team knowledge "${item.title}": ${item.summary}\n\nMy question: ${currentValue}`;
            textInput.value = contextPrompt;
            textInput.focus();
        }
    }

    handleViewSession(session) {
        if (window.api && window.api.teamView) {
            window.api.teamView.openSession({
                sessionId: session.id,
                teamId: this.currentTeam.id
            });
        }
    }

    initializeTeamTabs() {
        this.updateComplete.then(() => {
            const tabs = this.shadowRoot.querySelectorAll('.tab-button');
            const contents = this.shadowRoot.querySelectorAll('.tab-content');
            
            tabs.forEach(tab => {
                tab.addEventListener('click', () => {
                    const targetTab = tab.dataset.tab;
                    
                    // Update active tab
                    tabs.forEach(t => t.classList.remove('active'));
                    tab.classList.add('active');
                    
                    // Show corresponding content
                    contents.forEach(content => {
                        if (content.dataset.tab === targetTab) {
                            content.classList.remove('hidden');
                        } else {
                            content.classList.add('hidden');
                        }
                    });
                });
            });
        });
    }

    getRelevantKnowledgeContext() {
        // Extract relevant knowledge items that might have influenced the response
        return this.teamKnowledgeBase.slice(0, 3).map(item => ({
            id: item.id,
            title: item.title,
            relevance: 'high' // This would be calculated based on semantic similarity
        }));
    }

    updateTeamKnowledge(conversationData) {
        // Add this conversation to the team knowledge base
        const knowledgeItem = {
            id: crypto.randomUUID?.() || `knowledge_${Date.now()}`,
            title: conversationData.question.substring(0, 50) + '...',
            summary: conversationData.response.substring(0, 150) + '...',
            type: 'conversation',
            timestamp: conversationData.timestamp,
            source: 'ask_session',
            tags: this.extractTags(conversationData.question),
            relevanceScore: this.calculateRelevance(conversationData)
        };
        
        this.teamKnowledgeBase.unshift(knowledgeItem);
        this.requestUpdate();
    }

    extractTags(question) {
        // Simple tag extraction from question content
        const commonTags = ['bug', 'feature', 'help', 'tutorial', 'api', 'ui', 'performance', 'security'];
        const questionLower = question.toLowerCase();
        return commonTags.filter(tag => questionLower.includes(tag));
    }

    calculateRelevance(conversationData) {
        // Simple relevance calculation based on question complexity and response length
        const questionLength = conversationData.question.length;
        const responseLength = conversationData.response.length;
        const hasCodeBlocks = conversationData.response.includes('```');
        
        let score = Math.min(questionLength / 100, 1) * 0.3;
        score += Math.min(responseLength / 1000, 1) * 0.5;
        if (hasCodeBlocks) score += 0.2;
        
        return Math.round(score * 100);
    }

    async handleAddTeamNote() {
        if (!this.teamMode || !this.currentTeam || !this.currentResponse) return;

        const noteContent = prompt('Add a note about this conversation:');
        if (!noteContent) return;

        try {
            if (window.api && window.api.teamView) {
                await window.api.teamView.addTeamNote({
                    teamId: this.currentTeam.id,
                    content: noteContent,
                    context: {
                        question: this.currentQuestion,
                        response: this.currentResponse,
                        sessionId: this.sessionId
                    },
                    type: 'conversation_note'
                });
                
                // Refresh team notes
                await this.loadTeamContext();
            }
        } catch (error) {
            console.error('Failed to add team note:', error);
        }
    }

    async handleViewSharedSessions() {
        if (!this.teamMode || !this.currentTeam) return;

        try {
            if (window.api && window.api.teamView) {
                const sessions = await window.api.teamView.getSharedSessions({
                    teamId: this.currentTeam.id,
                    type: 'ask',
                    limit: 20
                });
                
                // Open shared sessions view
                window.api.teamView.openSharedSessionsView({
                    teamId: this.currentTeam.id,
                    sessions: sessions.items
                });
            }
        } catch (error) {
            console.error('Failed to view shared sessions:', error);
        }
    }

    async handleTeamInsightRequest() {
        if (!this.teamMode || !this.currentTeam) return;

        try {
            if (window.api && window.api.teamView) {
                const insights = await window.api.teamView.generateTeamInsights({
                    teamId: this.currentTeam.id,
                    context: {
                        currentQuestion: this.currentQuestion,
                        currentResponse: this.currentResponse,
                        knowledgeBase: this.teamKnowledgeBase
                    }
                });
                
                this.teamInsights = insights.items || [];
                this.requestUpdate();
            }
        } catch (error) {
            console.error('Failed to generate team insights:', error);
        }
    }



    render() {
        const hasResponse = this.isLoading || this.currentResponse || this.isStreaming;
        const headerText = this.isLoading ? 'Thinking...' : 'AI Response';

        return html`
            <div class="ask-container">
                <!-- Response Header -->
                <div class="response-header ${!hasResponse ? 'hidden' : ''}">
                    <div class="header-left">
                        <div class="response-icon">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z" />
                                <path d="M8 12l2 2 4-4" />
                            </svg>
                        </div>
                        <span class="response-label">${headerText}</span>
                    </div>
                    <div class="header-right">
                        ${this.teamMode && this.currentTeam ? html`
                            <div class="team-context-enhanced" title="Team context: ${this.currentTeam.name}">
                                <div class="team-icon-small">${this.getTeamInitials(this.currentTeam.name)}</div>
                                <span>${this.currentTeam.name}</span>
                                ${this.teamKnowledgeBase.length > 0 ? html`
                                    <div class="team-knowledge-count">${this.teamKnowledgeBase.length}</div>
                                ` : ''}
                            </div>
                        ` : ''}
                        <span class="question-text">${this.getTruncatedQuestion(this.currentQuestion)}</span>
                        <div class="header-controls">
                            ${this.teamMode && this.currentTeam && this.currentResponse ? html`
                                <button class="team-share-button" @click=${this.handleShareWithTeam} title="Share with team">
                                    Share
                                </button>
                                <button class="team-note-button" @click=${this.handleAddTeamNote} title="Add team note">
                                    Note
                                </button>
                                <button class="team-insight-button" @click=${this.handleTeamInsightRequest} title="Get team insights">
                                    Insights
                                </button>
                            ` : ''}
                            <button class="copy-button ${this.copyState === 'copied' ? 'copied' : ''}" @click=${this.handleCopy}>
                                <svg class="copy-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                                    <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
                                </svg>
                                <svg
                                    class="check-icon"
                                    width="16"
                                    height="16"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="2.5"
                                >
                                    <path d="M20 6L9 17l-5-5" />
                                </svg>
                            </button>
                            <button class="close-button" @click=${this.handleCloseAskWindow}>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <line x1="18" y1="6" x2="6" y2="18" />
                                    <line x1="6" y1="6" x2="18" y2="18" />
                                </svg>
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Response Container -->
                <div class="response-container ${!hasResponse ? 'hidden' : ''}" id="responseContainer">
                    <!-- Content is dynamically generated in updateResponseContent() -->
                </div>

                <!-- Team Collaboration Bar -->
                ${this.teamMode && this.collaborators.length > 0 ? html`
                    <div class="collaboration-bar">
                        <div class="collaboration-status">
                            <div class="collaboration-indicator"></div>
                            <span>Live collaboration</span>
                        </div>
                        <div class="collaborators-list">
                            ${this.collaborators.map(collaborator => html`
                                <div class="collaborator-avatar" title="${collaborator.name}">
                                    ${this.getInitials(collaborator.name)}
                                </div>
                            `)}
                        </div>
                        ${this.collaborators.some(c => c.typing) ? html`
                            <div class="typing-indicator">Someone is typing...</div>
                        ` : ''}
                    </div>
                ` : ''}

                <!-- Team Knowledge Panel -->
                ${this.teamMode && this.showTextInput ? html`
                    <div class="team-knowledge-panel">
                        ${this.teamSuggestions.length > 0 ? html`
                            <div class="team-suggestions">
                                <div class="suggestion-header">
                                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                        <circle cx="12" cy="12" r="3"/>
                                        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1 1.51V6a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V12a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                                    </svg>
                                    Team Suggestions
                                </div>
                                <div class="suggestion-list">
                                    ${this.teamSuggestions.map(suggestion => html`
                                        <span class="suggestion-tag" @click=${() => this.handleSuggestionClick(suggestion)}>
                                            ${suggestion}
                                        </span>
                                    `)}
                                </div>
                            </div>
                        ` : ''}
                        
                        <!-- Team Navigation Tabs -->
                        <div class="team-nav-tabs">
                            <button class="tab-button active" data-tab="knowledge">Knowledge</button>
                            <button class="tab-button" data-tab="notes">Notes (${this.teamNotes.length})</button>
                            <button class="tab-button" data-tab="sessions">Sessions (${this.sharedSessions.length})</button>
                            <button class="tab-button" data-tab="insights">Insights</button>
                        </div>
                        
                        <input
                            type="text"
                            class="knowledge-search-input"
                            placeholder="Search team knowledge..."
                            @input=${this.handleTeamKnowledgeSearch}
                        />
                        
                        ${this.isTeamSearching ? html`
                            <div class="team-searching">
                                <div class="search-spinner"></div>
                                <span>Searching team knowledge...</span>
                            </div>
                        ` : ''}
                        
                        <!-- Knowledge Tab Content -->
                        <div class="knowledge-results tab-content" data-tab="knowledge">
                            ${(this.knowledgeSearchResults.length > 0 ? this.knowledgeSearchResults : this.teamKnowledgeBase.slice(0, 3)).map(item => html`
                                <div class="knowledge-item" @click=${() => this.handleKnowledgeItemClick(item)}>
                                    <div class="knowledge-item-title">${item.title}</div>
                                    <div class="knowledge-item-summary">${item.summary}</div>
                                    ${item.tags && item.tags.length > 0 ? html`
                                        <div class="knowledge-item-tags">
                                            ${item.tags.map(tag => html`<span class="tag">${tag}</span>`)}
                                        </div>
                                    ` : ''}
                                    ${item.relevanceScore ? html`
                                        <div class="relevance-score">Relevance: ${item.relevanceScore}%</div>
                                    ` : ''}
                                </div>
                            `)}
                        </div>
                        
                        <!-- Team Notes Tab Content -->
                        <div class="team-notes tab-content hidden" data-tab="notes">
                            ${this.teamNotes.length > 0 ? this.teamNotes.map(note => html`
                                <div class="team-note-item">
                                    <div class="note-header">
                                        <span class="note-author">${note.author}</span>
                                        <span class="note-time">${note.timeAgo}</span>
                                    </div>
                                    <div class="note-content">${note.content}</div>
                                    ${note.context ? html`
                                        <div class="note-context">Re: ${note.context.question?.substring(0, 50)}...</div>
                                    ` : ''}
                                </div>
                            `) : html`
                                <div class="empty-state">No team notes yet. Add one to get started!</div>
                            `}
                        </div>
                        
                        <!-- Shared Sessions Tab Content -->
                        <div class="shared-sessions tab-content hidden" data-tab="sessions">
                            ${this.sharedSessions.length > 0 ? this.sharedSessions.map(session => html`
                                <div class="session-item" @click=${() => this.handleViewSession(session)}>
                                    <div class="session-title">${session.title || 'Untitled Session'}</div>
                                    <div class="session-meta">
                                        <span class="session-author">${session.author}</span>
                                        <span class="session-time">${session.timeAgo}</span>
                                    </div>
                                    <div class="session-preview">${session.preview}</div>
                                </div>
                            `) : html`
                                <div class="empty-state">
                                    No shared sessions yet. 
                                    <button @click=${this.handleViewSharedSessions}>Browse all</button>
                                </div>
                            `}
                        </div>
                        
                        <!-- Team Insights Tab Content -->
                        <div class="team-insights tab-content hidden" data-tab="insights">
                            ${this.teamInsights.length > 0 ? this.teamInsights.map(insight => html`
                                <div class="insight-item">
                                    <div class="insight-type">${insight.type}</div>
                                    <div class="insight-content">${insight.content}</div>
                                    <div class="insight-confidence">Confidence: ${insight.confidence}%</div>
                                </div>
                            `) : html`
                                <div class="empty-state">
                                    No team insights available. 
                                    <button @click=${this.handleTeamInsightRequest}>Generate insights</button>
                                </div>
                            `}
                        </div>
                    </div>
                ` : ''}

                <!-- Text Input Container -->
                <div class="text-input-container ${!hasResponse ? 'no-response' : ''} ${!this.showTextInput ? 'hidden' : ''}">
                    <input
                        type="text"
                        id="textInput"
                        placeholder="${this.teamMode ? 'Ask about your screen or audio (team context enabled)' : 'Ask about your screen or audio'}"
                        @keydown=${this.handleTextKeydown}
                        @focus=${this.handleInputFocus}
                    />
                    <button
                        class="submit-btn"
                        @click=${this.handleSendText}
                    >
                        <span class="btn-label">Submit</span>
                        <span class="btn-icon">
                            ↵
                        </span>
                    </button>
                </div>
            </div>
        `;
    }

    // Dynamically resize the BrowserWindow to fit current content
    adjustWindowHeight() {
        if (!window.api) return;

        this.updateComplete.then(() => {
            const headerEl = this.shadowRoot.querySelector('.response-header');
            const responseEl = this.shadowRoot.querySelector('.response-container');
            const inputEl = this.shadowRoot.querySelector('.text-input-container');

            if (!headerEl || !responseEl) return;

            const headerHeight = headerEl.classList.contains('hidden') ? 0 : headerEl.offsetHeight;
            const responseHeight = responseEl.scrollHeight;
            const inputHeight = (inputEl && !inputEl.classList.contains('hidden')) ? inputEl.offsetHeight : 0;

            const idealHeight = headerHeight + responseHeight + inputHeight;

            const targetHeight = Math.min(700, idealHeight);

            window.api.askView.adjustWindowHeight("ask", targetHeight);

        }).catch(err => console.error('AskView adjustWindowHeight error:', err));
    }

    // Throttled wrapper to avoid excessive IPC spam (executes at most once per animation frame)
    adjustWindowHeightThrottled() {
        if (this.isThrottled) return;

        this.isThrottled = true;
        requestAnimationFrame(() => {
            this.adjustWindowHeight();
            this.isThrottled = false;
        });
    }
}

customElements.define('ask-view', AskView);
