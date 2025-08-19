"use strict";
/**
 * Repository Types Export Index
 *
 * Central export point for all repository-related types and interfaces.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.withRetry = exports.convertDatabaseError = exports.withErrorHandling = exports.isPermissionError = exports.isConnectionError = exports.isConstraintError = exports.isValidationError = exports.isNotFoundError = exports.isErrorOfType = exports.isRepositoryError = exports.createConcurrentModificationError = exports.createPermissionError = exports.createConnectionError = exports.createConstraintError = exports.createValidationError = exports.createNotFoundError = exports.createRepositoryError = void 0;
// Error utilities
const errors_js_1 = require("./errors.js");
Object.defineProperty(exports, "createRepositoryError", { enumerable: true, get: function () { return errors_js_1.createRepositoryError; } });
Object.defineProperty(exports, "createNotFoundError", { enumerable: true, get: function () { return errors_js_1.createNotFoundError; } });
Object.defineProperty(exports, "createValidationError", { enumerable: true, get: function () { return errors_js_1.createValidationError; } });
Object.defineProperty(exports, "createConstraintError", { enumerable: true, get: function () { return errors_js_1.createConstraintError; } });
Object.defineProperty(exports, "createConnectionError", { enumerable: true, get: function () { return errors_js_1.createConnectionError; } });
Object.defineProperty(exports, "createPermissionError", { enumerable: true, get: function () { return errors_js_1.createPermissionError; } });
Object.defineProperty(exports, "createConcurrentModificationError", { enumerable: true, get: function () { return errors_js_1.createConcurrentModificationError; } });
Object.defineProperty(exports, "isRepositoryError", { enumerable: true, get: function () { return errors_js_1.isRepositoryError; } });
Object.defineProperty(exports, "isErrorOfType", { enumerable: true, get: function () { return errors_js_1.isErrorOfType; } });
Object.defineProperty(exports, "isNotFoundError", { enumerable: true, get: function () { return errors_js_1.isNotFoundError; } });
Object.defineProperty(exports, "isValidationError", { enumerable: true, get: function () { return errors_js_1.isValidationError; } });
Object.defineProperty(exports, "isConstraintError", { enumerable: true, get: function () { return errors_js_1.isConstraintError; } });
Object.defineProperty(exports, "isConnectionError", { enumerable: true, get: function () { return errors_js_1.isConnectionError; } });
Object.defineProperty(exports, "isPermissionError", { enumerable: true, get: function () { return errors_js_1.isPermissionError; } });
Object.defineProperty(exports, "withErrorHandling", { enumerable: true, get: function () { return errors_js_1.withErrorHandling; } });
Object.defineProperty(exports, "convertDatabaseError", { enumerable: true, get: function () { return errors_js_1.convertDatabaseError; } });
Object.defineProperty(exports, "withRetry", { enumerable: true, get: function () { return errors_js_1.withRetry; } });
//# sourceMappingURL=index.js.map