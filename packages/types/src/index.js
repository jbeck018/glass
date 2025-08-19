"use strict";
/**
 * @mindstream/types - Shared TypeScript types for MindStream Glass
 *
 * This package provides comprehensive type definitions for the entire
 * MindStream Glass application, including database schemas, IPC channels,
 * AI providers, and team collaboration features.
 */
const __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    let desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
const __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (const p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RATE_LIMITS = exports.PAGINATION_DEFAULTS = exports.SUPPORTED_FILE_TYPES = exports.SCHEMA_VERSION = void 0;
// Database types
__exportStar(require("./database/schema"), exports);
// Repository types
__exportStar(require("./repository/index"), exports);
// IPC communication types
__exportStar(require("./ipc/channels"), exports);
// AI provider types
__exportStar(require("./ai/providers"), exports);
// =============================================================================
// Export Common Constants
// =============================================================================
/**
 * Current schema version for migrations
 */
exports.SCHEMA_VERSION = 2;
/**
 * Supported file types for uploads
 */
exports.SUPPORTED_FILE_TYPES = {
    audio: ['mp3', 'wav', 'flac', 'ogg', 'm4a'],
    video: ['mp4', 'webm', 'mov', 'avi'],
    document: ['pdf', 'doc', 'docx', 'txt', 'md'],
    image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'],
};
/**
 * Default pagination limits
 */
exports.PAGINATION_DEFAULTS = {
    limit: 20,
    maxLimit: 100,
    page: 1,
};
/**
 * Rate limiting defaults
 */
exports.RATE_LIMITS = {
    api: 100, // requests per minute
    uploads: 10, // uploads per minute
    ai: 50, // AI requests per minute
    websocket: 200, // messages per minute
};
//# sourceMappingURL=index.js.map