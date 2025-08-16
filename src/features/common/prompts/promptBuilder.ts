/**
 * Prompt Builder - Constructs system prompts for AI interactions
 * Provides type-safe prompt construction with customizable templates
 */

import { PromptProfile, PromptParts } from './promptTemplates';

/**
 * Configuration for building system prompts
 */
export interface PromptBuilderConfig {
  /** Whether to include Google search capabilities in prompts */
  googleSearchEnabled?: boolean;
  /** Custom user-provided context to inject into prompts */
  customPrompt?: string;
  /** Profile to use for prompt construction */
  profile?: PromptProfile;
}

/**
 * Builds a complete system prompt from individual parts
 * @param promptParts The structured prompt components
 * @param customPrompt Optional custom context to inject
 * @param googleSearchEnabled Whether to include search functionality
 * @returns Assembled system prompt
 */
export function buildSystemPrompt(
  promptParts: PromptParts,
  customPrompt: string = '',
  googleSearchEnabled: boolean = true
): string {
  const sections: string[] = [
    promptParts.intro,
    '\n\n',
    promptParts.formatRequirements
  ];

  // Add search usage section if enabled
  if (googleSearchEnabled && promptParts.searchUsage) {
    sections.push('\n\n', promptParts.searchUsage);
  }

  // Add main content
  sections.push('\n\n', promptParts.content);

  // Add custom context if provided
  if (customPrompt.trim()) {
    sections.push(
      '\n\nUser-provided context\n-----\n',
      customPrompt,
      '\n-----\n\n'
    );
  }

  // Add output instructions
  sections.push(promptParts.outputInstructions);

  return sections.join('');
}

/**
 * Gets a complete system prompt for a specific profile
 * @param profile The prompt profile to use
 * @param customPrompt Optional custom context
 * @param googleSearchEnabled Whether to enable search capabilities
 * @returns Complete system prompt
 */
export function getSystemPrompt(
  profile: PromptProfile = 'interview',
  customPrompt: string = '',
  googleSearchEnabled: boolean = true
): string {
  // Import prompt templates dynamically to avoid circular dependencies
  const { profilePrompts } = require('./promptTemplates');
  
  const promptParts = profilePrompts[profile] || profilePrompts.interview;
  return buildSystemPrompt(promptParts, customPrompt, googleSearchEnabled);
}

/**
 * Creates a prompt builder with preset configuration
 * @param config Default configuration for the builder
 * @returns Configured prompt builder function
 */
export function createPromptBuilder(config: PromptBuilderConfig) {
  return (overrides: Partial<PromptBuilderConfig> = {}) => {
    const finalConfig = { ...config, ...overrides };
    return getSystemPrompt(
      finalConfig.profile,
      finalConfig.customPrompt,
      finalConfig.googleSearchEnabled
    );
  };
}

/**
 * Validates prompt parts for completeness
 * @param promptParts The prompt parts to validate
 * @returns Validation result with missing fields
 */
export function validatePromptParts(promptParts: Partial<PromptParts>): {
  isValid: boolean;
  missingFields: Array<keyof PromptParts>;
} {
  const requiredFields: Array<keyof PromptParts> = [
    'intro',
    'formatRequirements',
    'content',
    'outputInstructions'
  ];

  const missingFields = requiredFields.filter(
    field => !promptParts[field] || promptParts[field]!.trim() === ''
  );

  return {
    isValid: missingFields.length === 0,
    missingFields
  };
}

/**
 * Utility function to sanitize custom prompts
 * @param input Raw user input
 * @returns Sanitized prompt text
 */
export function sanitizeCustomPrompt(input: string): string {
  if (!input || typeof input !== 'string') {
    return '';
  }

  return input
    .trim()
    .replace(/\r\n/g, '\n')  // Normalize line endings
    .replace(/\n{3,}/g, '\n\n')  // Limit consecutive newlines
    .slice(0, 10000);  // Limit length to prevent abuse
}

/**
 * Extracts metadata from prompt content
 * @param prompt The prompt to analyze
 * @returns Metadata about the prompt
 */
export function extractPromptMetadata(prompt: string): {
  wordCount: number;
  characterCount: number;
  hasSearchCapabilities: boolean;
  hasCustomContext: boolean;
  estimatedTokens: number;
} {
  const wordCount = prompt.split(/\s+/).filter(word => word.length > 0).length;
  const characterCount = prompt.length;
  const hasSearchCapabilities = prompt.includes('SEARCH') || prompt.includes('search');
  const hasCustomContext = prompt.includes('User-provided context');
  
  // Rough estimation: ~4 characters per token for English text
  const estimatedTokens = Math.ceil(characterCount / 4);

  return {
    wordCount,
    characterCount,
    hasSearchCapabilities,
    hasCustomContext,
    estimatedTokens
  };
}

// Default exports for backward compatibility
export default {
  getSystemPrompt,
  buildSystemPrompt,
  createPromptBuilder,
  validatePromptParts,
  sanitizeCustomPrompt,
  extractPromptMetadata
};
