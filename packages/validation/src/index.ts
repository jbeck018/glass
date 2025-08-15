/**
 * @mindstream/validation - Runtime validation for MindStream Glass
 * 
 * Provides Zod schemas and validation utilities for runtime type checking
 * across the entire MindStream Glass application.
 */

// Re-export all validation schemas
export * from './schemas/database';

// Re-export zod for convenience
export { z } from 'zod';

// =============================================================================
// Common Validation Utilities
// =============================================================================

import { z } from 'zod';

/**
 * Validation result wrapper
 */
export interface ValidationResult<T> {
  success: boolean;
  data?: T;
  error?: {
    message: string;
    issues: Array<{
      path: (string | number)[];
      message: string;
      code: string;
    }>;
  };
}

/**
 * Safe validation function that returns a result object
 */
export function validateSafe<T>(
  schema: z.ZodSchema<T>,
  data: unknown
): ValidationResult<T> {
  const result = schema.safeParse(data);
  
  if (result.success) {
    return {
      success: true,
      data: result.data,
    };
  }
  
  return {
    success: false,
    error: {
      message: result.error.message,
      issues: result.error.issues.map((issue) => ({
        path: issue.path,
        message: issue.message,
        code: issue.code,
      })),
    },
  };
}

/**
 * Validation function that throws on error
 */
export function validate<T>(
  schema: z.ZodSchema<T>,
  data: unknown,
  context?: string
): T {
  const result = validateSafe(schema, data);
  
  if (!result.success) {
    const contextMsg = context ? ` in ${context}` : '';
    throw new ValidationError(
      `Validation failed${contextMsg}: ${result.error!.message}`,
      result.error!.issues
    );
  }
  
  return result.data!;
}

/**
 * Custom validation error class
 */
export class ValidationError extends Error {
  public readonly issues: Array<{
    path: (string | number)[];
    message: string;
    code: string;
  }>;
  
  constructor(
    message: string,
    issues: Array<{
      path: (string | number)[];
      message: string;
      code: string;
    }>
  ) {
    super(message);
    this.name = 'ValidationError';
    this.issues = issues;
  }
  
  /**
   * Get validation errors grouped by field path
   */
  getFieldErrors(): Record<string, string[]> {
    const fieldErrors: Record<string, string[]> = {};
    
    for (const issue of this.issues) {
      const path = issue.path.join('.');
      if (!fieldErrors[path]) {
        fieldErrors[path] = [];
      }
      fieldErrors[path].push(issue.message);
    }
    
    return fieldErrors;
  }
  
  /**
   * Get first error for a specific field path
   */
  getFieldError(path: string): string | undefined {
    const issue = this.issues.find((issue) => issue.path.join('.') === path);
    return issue?.message;
  }
}

// =============================================================================
// Async Validation Utilities
// =============================================================================

/**
 * Async validation function
 */
export async function validateAsync<T>(
  schema: z.ZodSchema<T>,
  data: unknown,
  context?: string
): Promise<T> {
  try {
    return await schema.parseAsync(data);
  } catch (error) {
    const contextMsg = context ? ` in ${context}` : '';
    if (error instanceof z.ZodError) {
      throw new ValidationError(
        `Async validation failed${contextMsg}: ${error.message}`,
        error.issues.map((issue) => ({
          path: issue.path,
          message: issue.message,
          code: issue.code,
        }))
      );
    }
    throw error;
  }
}

/**
 * Safe async validation function
 */
export async function validateAsyncSafe<T>(
  schema: z.ZodSchema<T>,
  data: unknown
): Promise<ValidationResult<T>> {
  try {
    const result = await schema.safeParseAsync(data);
    
    if (result.success) {
      return {
        success: true,
        data: result.data,
      };
    }
    
    return {
      success: false,
      error: {
        message: result.error.message,
        issues: result.error.issues.map((issue) => ({
          path: issue.path,
          message: issue.message,
          code: issue.code,
        })),
      },
    };
  } catch (error) {
    return {
      success: false,
      error: {
        message: error instanceof Error ? error.message : 'Unknown validation error',
        issues: [],
      },
    };
  }
}

// =============================================================================
// Schema Transformation Utilities
// =============================================================================

/**
 * Transform and validate data
 */
export function transformAndValidate<T, U>(
  inputSchema: z.ZodSchema<T>,
  outputSchema: z.ZodSchema<U>,
  transform: (data: T) => U,
  data: unknown,
  context?: string
): U {
  // First validate input
  const validatedInput = validate(inputSchema, data, `${context} input`);
  
  // Transform the data
  const transformed = transform(validatedInput);
  
  // Validate the output
  return validate(outputSchema, transformed, `${context} output`);
}

/**
 * Create a validated transformer function
 */
export function createValidator<T, U>(
  inputSchema: z.ZodSchema<T>,
  outputSchema: z.ZodSchema<U>,
  transform: (data: T) => U
) {
  return (data: unknown, context?: string): U => {
    return transformAndValidate(inputSchema, outputSchema, transform, data, context);
  };
}

// =============================================================================
// Array Validation Utilities
// =============================================================================

/**
 * Validate an array of items
 */
export function validateArray<T>(
  itemSchema: z.ZodSchema<T>,
  data: unknown[],
  context?: string
): T[] {
  return data.map((item, index) => {
    try {
      return validate(itemSchema, item, `${context}[${index}]`);
    } catch (error) {
      if (error instanceof ValidationError) {
        // Re-throw with updated context
        throw new ValidationError(
          `Validation failed at index ${index}: ${error.message}`,
          error.issues.map((issue) => ({
            ...issue,
            path: [index, ...issue.path],
          }))
        );
      }
      throw error;
    }
  });
}

/**
 * Validate an array safely
 */
export function validateArraySafe<T>(
  itemSchema: z.ZodSchema<T>,
  data: unknown[]
): ValidationResult<T[]> {
  try {
    const validatedArray = validateArray(itemSchema, data);
    return {
      success: true,
      data: validatedArray,
    };
  } catch (error) {
    if (error instanceof ValidationError) {
      return {
        success: false,
        error: {
          message: error.message,
          issues: error.issues,
        },
      };
    }
    
    return {
      success: false,
      error: {
        message: error instanceof Error ? error.message : 'Unknown error',
        issues: [],
      },
    };
  }
}

// =============================================================================
// Object Validation Utilities
// =============================================================================

/**
 * Validate object properties separately
 */
export function validateObjectProperties<T extends Record<string, unknown>>(
  propertySchemas: { [K in keyof T]: z.ZodSchema<T[K]> },
  data: Record<string, unknown>,
  context?: string
): T {
  const validated: Partial<T> = {};
  const errors: Array<{
    path: (string | number)[];
    message: string;
    code: string;
  }> = [];
  
  for (const [key, schema] of Object.entries(propertySchemas)) {
    const result = validateSafe(schema, data[key]);
    if (result.success) {
      (validated as any)[key] = result.data;
    } else {
      errors.push(
        ...result.error!.issues.map((issue) => ({
          ...issue,
          path: [key, ...issue.path],
        }))
      );
    }
  }
  
  if (errors.length > 0) {
    const contextMsg = context ? ` in ${context}` : '';
    throw new ValidationError(
      `Object validation failed${contextMsg}`,
      errors
    );
  }
  
  return validated as T;
}

// =============================================================================
// Conditional Validation
// =============================================================================

/**
 * Validate data conditionally based on a predicate
 */
export function validateConditional<T, U>(
  condition: (data: unknown) => boolean,
  trueSchema: z.ZodSchema<T>,
  falseSchema: z.ZodSchema<U>,
  data: unknown,
  context?: string
): T | U {
  if (condition(data)) {
    return validate(trueSchema, data, context);
  } else {
    return validate(falseSchema, data, context);
  }
}

/**
 * Create a conditional validator
 */
export function createConditionalValidator<T, U>(
  condition: (data: unknown) => boolean,
  trueSchema: z.ZodSchema<T>,
  falseSchema: z.ZodSchema<U>
) {
  return (data: unknown, context?: string): T | U => {
    return validateConditional(condition, trueSchema, falseSchema, data, context);
  };
}

// =============================================================================
// Performance Optimization
// =============================================================================

/**
 * Cache for compiled schemas to improve performance
 */
const schemaCache = new Map<string, z.ZodSchema<any>>();

/**
 * Get or create a cached schema
 */
export function getCachedSchema<T>(
  key: string,
  schemaFactory: () => z.ZodSchema<T>
): z.ZodSchema<T> {
  if (schemaCache.has(key)) {
    return schemaCache.get(key)!;
  }
  
  const schema = schemaFactory();
  schemaCache.set(key, schema);
  return schema;
}

/**
 * Clear the schema cache
 */
export function clearSchemaCache(): void {
  schemaCache.clear();
}

/**
 * Get cache statistics
 */
export function getCacheStats(): {
  size: number;
  keys: string[];
} {
  return {
    size: schemaCache.size,
    keys: Array.from(schemaCache.keys()),
  };
}