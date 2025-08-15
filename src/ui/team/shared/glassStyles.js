import { css } from '../../assets/lit-core-2.7.4.min.js';

/**
 * Shared Glass UI styling system for team collaboration components
 * Maintains consistency with existing Glass design patterns and supports glass-bypass mode
 */

export const glassBaseStyles = css`
  * {
    font-family: 'Helvetica Neue', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    cursor: default;
    user-select: none;
    box-sizing: border-box;
  }

  :host {
    display: block;
    color: white;
  }

  /* Base Container */
  .glass-container {
    display: flex;
    flex-direction: column;
    width: 100%;
    background: rgba(20, 20, 20, 0.8);
    border-radius: 12px;
    outline: 0.5px rgba(255, 255, 255, 0.2) solid;
    outline-offset: -1px;
    position: relative;
    overflow: hidden;
    backdrop-filter: blur(1px);
  }

  .glass-container::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.15);
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
    border-radius: 12px;
    filter: blur(10px);
    z-index: -1;
  }

  /* Headers */
  .glass-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    background: transparent;
    flex-shrink: 0;
  }

  .glass-title {
    font-size: 13px;
    font-weight: 500;
    color: white;
    margin: 0;
  }

  .glass-subtitle {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.7);
    margin: 0;
  }

  /* Buttons */
  .glass-button {
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 4px;
    color: white;
    padding: 6px 12px;
    font-size: 11px;
    font-weight: 400;
    cursor: pointer;
    transition: all 0.15s ease;
    display: flex;
    align-items: center;
    justify-content: center;
    white-space: nowrap;
    outline: none;
  }

  .glass-button:hover {
    background: rgba(255, 255, 255, 0.15);
    border-color: rgba(255, 255, 255, 0.3);
  }

  .glass-button:active {
    transform: translateY(1px);
  }

  .glass-button:disabled {
    opacity: 0.4;
    cursor: not-allowed;
    pointer-events: none;
  }

  .glass-button.primary {
    background: rgba(0, 122, 255, 0.3);
    border-color: rgba(0, 122, 255, 0.6);
    color: rgba(255, 255, 255, 0.95);
  }

  .glass-button.primary:hover {
    background: rgba(0, 122, 255, 0.4);
    border-color: rgba(0, 122, 255, 0.8);
  }

  .glass-button.danger {
    background: rgba(255, 59, 48, 0.1);
    border-color: rgba(255, 59, 48, 0.3);
    color: rgba(255, 59, 48, 0.9);
  }

  .glass-button.danger:hover {
    background: rgba(255, 59, 48, 0.15);
    border-color: rgba(255, 59, 48, 0.4);
  }

  .glass-button.small {
    padding: 4px 8px;
    font-size: 10px;
  }

  /* Input Fields */
  .glass-input {
    width: 100%;
    background: rgba(0, 0, 0, 0.2);
    border: 1px solid rgba(255, 255, 255, 0.2);
    color: white;
    border-radius: 4px;
    padding: 6px 10px;
    font-size: 11px;
    outline: none;
    transition: border-color 0.15s ease;
  }

  .glass-input::placeholder {
    color: rgba(255, 255, 255, 0.4);
  }

  .glass-input:focus {
    border-color: rgba(0, 122, 255, 0.6);
    box-shadow: 0 0 0 2px rgba(0, 122, 255, 0.2);
  }

  /* Dropdown */
  .glass-dropdown {
    position: relative;
    display: inline-block;
  }

  .glass-dropdown-button {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 4px;
    color: white;
    font-size: 11px;
    cursor: pointer;
    transition: all 0.15s ease;
    outline: none;
    white-space: nowrap;
  }

  .glass-dropdown-button:hover {
    background: rgba(255, 255, 255, 0.15);
  }

  .glass-dropdown-menu {
    position: absolute;
    top: 100%;
    left: 0;
    z-index: 1000;
    min-width: 180px;
    background: rgba(20, 20, 20, 0.95);
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 6px;
    backdrop-filter: blur(20px);
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
    overflow: hidden;
    margin-top: 4px;
  }

  .glass-dropdown-item {
    display: flex;
    align-items: center;
    padding: 8px 12px;
    color: white;
    font-size: 11px;
    cursor: pointer;
    transition: background-color 0.15s ease;
    border: none;
    background: transparent;
    width: 100%;
    text-align: left;
  }

  .glass-dropdown-item:hover {
    background: rgba(255, 255, 255, 0.1);
  }

  .glass-dropdown-item.selected {
    background: rgba(0, 122, 255, 0.25);
    color: rgba(255, 255, 255, 0.95);
  }

  .glass-dropdown-separator {
    height: 1px;
    background: rgba(255, 255, 255, 0.1);
    margin: 4px 0;
  }

  /* List Items */
  .glass-list {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .glass-list-item {
    display: flex;
    align-items: center;
    padding: 8px 12px;
    border-radius: 4px;
    transition: background-color 0.15s ease;
    cursor: pointer;
  }

  .glass-list-item:hover {
    background: rgba(255, 255, 255, 0.05);
  }

  .glass-list-item.selected {
    background: rgba(0, 122, 255, 0.25);
    border: 1px solid rgba(0, 122, 255, 0.4);
  }

  /* Avatar */
  .glass-avatar {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.2);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    font-weight: 500;
    margin-right: 8px;
    flex-shrink: 0;
  }

  .glass-avatar.small {
    width: 20px;
    height: 20px;
    font-size: 9px;
  }

  .glass-avatar.large {
    width: 32px;
    height: 32px;
    font-size: 12px;
  }

  /* Status Indicators */
  .glass-status {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 10px;
    padding: 2px 6px;
    border-radius: 10px;
    font-weight: 500;
  }

  .glass-status.online {
    background: rgba(40, 167, 69, 0.2);
    color: rgba(40, 167, 69, 0.9);
  }

  .glass-status.offline {
    background: rgba(108, 117, 125, 0.2);
    color: rgba(108, 117, 125, 0.9);
  }

  .glass-status.busy {
    background: rgba(255, 193, 7, 0.2);
    color: rgba(255, 193, 7, 0.9);
  }

  .glass-status.error {
    background: rgba(220, 53, 69, 0.2);
    color: rgba(220, 53, 69, 0.9);
  }

  /* Content Areas */
  .glass-content {
    padding: 16px;
    flex: 1;
    overflow-y: auto;
  }

  .glass-content::-webkit-scrollbar {
    width: 6px;
  }

  .glass-content::-webkit-scrollbar-track {
    background: rgba(255, 255, 255, 0.05);
    border-radius: 3px;
  }

  .glass-content::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.2);
    border-radius: 3px;
  }

  .glass-content::-webkit-scrollbar-thumb:hover {
    background: rgba(255, 255, 255, 0.3);
  }

  /* Loading States */
  .glass-loading {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    color: rgba(255, 255, 255, 0.7);
    font-size: 11px;
  }

  .glass-spinner {
    width: 12px;
    height: 12px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-top: 1px solid rgba(255, 255, 255, 0.8);
    border-radius: 50%;
    animation: spin 1s linear infinite;
    margin-right: 8px;
  }

  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }

  /* Utility Classes */
  .hidden {
    display: none !important;
  }

  .flex-1 {
    flex: 1;
  }

  .text-center {
    text-align: center;
  }

  .text-xs {
    font-size: 10px;
  }

  .text-sm {
    font-size: 11px;
  }

  .text-base {
    font-size: 12px;
  }

  .opacity-50 {
    opacity: 0.5;
  }

  .opacity-70 {
    opacity: 0.7;
  }

  .gap-2 {
    gap: 8px;
  }

  .gap-3 {
    gap: 12px;
  }

  /* Glass Bypass Mode */
  :host-context(body.has-glass) .glass-container,
  :host-context(body.has-glass) .glass-container::before,
  :host-context(body.has-glass) .glass-header,
  :host-context(body.has-glass) .glass-button,
  :host-context(body.has-glass) .glass-input,
  :host-context(body.has-glass) .glass-dropdown-button,
  :host-context(body.has-glass) .glass-dropdown-menu,
  :host-context(body.has-glass) .glass-list-item,
  :host-context(body.has-glass) .glass-avatar,
  :host-context(body.has-glass) .glass-status {
    background: transparent !important;
    border: none !important;
    outline: none !important;
    box-shadow: none !important;
    filter: none !important;
    backdrop-filter: none !important;
    transition: none !important;
    animation: none !important;
  }

  :host-context(body.has-glass) .glass-button:hover,
  :host-context(body.has-glass) .glass-input:focus,
  :host-context(body.has-glass) .glass-dropdown-button:hover,
  :host-context(body.has-glass) .glass-dropdown-item:hover,
  :host-context(body.has-glass) .glass-list-item:hover {
    background: transparent !important;
    border: none !important;
    box-shadow: none !important;
  }
`;

export const glassAnimations = css`
  /* Fade In Animation */
  .glass-fade-in {
    animation: fadeIn 0.2s ease-out;
  }

  @keyframes fadeIn {
    from {
      opacity: 0;
      transform: translateY(-8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  /* Slide Up Animation */
  .glass-slide-up {
    animation: slideUp 0.15s ease-out;
  }

  @keyframes slideUp {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  /* Scale Animation for modals */
  .glass-scale-in {
    animation: scaleIn 0.2s ease-out;
  }

  @keyframes scaleIn {
    from {
      opacity: 0;
      transform: scale(0.95);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }

  /* Pulse animation for loading states */
  .glass-pulse {
    animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
  }

  @keyframes pulse {
    0%, 100% {
      opacity: 1;
    }
    50% {
      opacity: 0.5;
    }
  }

  /* Disable animations in glass bypass mode */
  :host-context(body.has-glass) .glass-fade-in,
  :host-context(body.has-glass) .glass-slide-up,
  :host-context(body.has-glass) .glass-scale-in,
  :host-context(body.has-glass) .glass-pulse {
    animation: none !important;
  }
`;

/**
 * Responsive design utilities for team features
 * Ensures all team components work well on different screen sizes
 */
export const glassResponsiveStyles = css`
  /* Mobile-first responsive design */
  @media (max-width: 480px) {
    .glass-container {
      border-radius: 8px;
      margin: 8px;
    }

    .glass-header {
      padding: 12px;
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
    }

    .glass-button {
      padding: 8px 12px;
      font-size: 10px;
      min-width: 60px;
    }

    /* Team-specific mobile styles */
    .team-sidebar {
      width: 100% !important;
      height: auto !important;
      position: relative !important;
      border-radius: 8px 8px 0 0;
    }

    .team-indicator {
      padding: 3px 6px;
      font-size: 9px;
    }

    .team-icon {
      width: 10px;
      height: 10px;
      font-size: 6px;
    }

    .notification-center {
      width: 280px;
      left: 50%;
      transform: translateX(-50%);
      right: auto;
    }

    .feature-item {
      padding: 10px 12px;
    }

    .feature-icon {
      width: 28px;
      height: 28px;
    }
  }

  /* Tablet styles */
  @media (min-width: 481px) and (max-width: 768px) {
    .team-sidebar {
      width: 240px !important;
    }

    .notification-center {
      width: 300px;
    }
  }

  /* Desktop styles */
  @media (min-width: 769px) {
    .team-sidebar {
      width: 280px;
    }

    .notification-center {
      width: 320px;
    }

    /* Large screen optimizations */
    @media (min-width: 1200px) {
      .team-sidebar {
        width: 320px;
      }

      .notification-center {
        width: 360px;
      }
    }
  }

  /* High contrast mode support */
  @media (prefers-contrast: high) {
    .glass-container {
      background: rgba(0, 0, 0, 0.9);
      border: 2px solid rgba(255, 255, 255, 0.8);
    }

    .team-indicator {
      border: 1px solid rgba(255, 255, 255, 0.8);
    }
  }

  /* Reduce motion for accessibility */
  @media (prefers-reduced-motion: reduce) {
    * {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
    }
  }
`;