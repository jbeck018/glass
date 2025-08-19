/**
 * Edge Case Test Data Generators for MindStream Glass
 * 
 * Comprehensive generators for boundary conditions, invalid data, error scenarios,
 * Unicode handling, security edge cases, and other challenging test scenarios.
 */

import { randomUUID } from 'crypto';
import { performance } from 'perf_hooks';
import type { 
  NewUser, NewTeam, NewSession, NewAIMessage, NewTranscript, 
  NewSummary, NewTeamMember, NewIntegration, TeamRole, UserStatus, 
  SessionType, AIMessageRole, SyncState 
} from '@mindstream/types';

/**
 * Edge case categories for systematic testing
 */
export type EdgeCaseCategory = 
  | 'boundary_values'
  | 'unicode_handling' 
  | 'null_values'
  | 'malformed_data'
  | 'security_injection'
  | 'timing_edge_cases'
  | 'resource_limits'
  | 'encoding_issues'
  | 'concurrent_conflicts'
  | 'data_corruption';

/**
 * Edge case configuration options
 */
export interface EdgeCaseConfig {
  categories: EdgeCaseCategory[];
  severity: 'low' | 'medium' | 'high' | 'critical';
  includeRecoverable: boolean;
  includeUnrecoverable: boolean;
  recordCount: number;
  randomSeed?: number;
}

/**
 * Edge case test result metadata
 */
export interface EdgeCaseTestResult {
  category: EdgeCaseCategory;
  description: string;
  expectedBehavior: 'reject' | 'sanitize' | 'accept' | 'error';
  testData: any;
  validationRules: string[];
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

/**
 * Comprehensive edge case generator
 */
export class EdgeCaseGenerator {
  private config: EdgeCaseConfig;
  private testResults: EdgeCaseTestResult[] = [];

  constructor(config: EdgeCaseConfig) {
    this.config = {
      categories: ['boundary_values', 'unicode_handling', 'null_values'],
      severity: 'medium',
      includeRecoverable: true,
      includeUnrecoverable: false,
      recordCount: 100,
      ...config
    };
  }

  /**
   * Generate comprehensive edge case test suite
   */
  async generateEdgeCaseTestSuite(): Promise<{
    testData: any;
    testResults: EdgeCaseTestResult[];
    summary: {
      totalTests: number;
      categoryCounts: Record<EdgeCaseCategory, number>;
      riskDistribution: Record<string, number>;
    };
  }> {
    console.log(`🧪 Generating edge case test suite with ${this.config.categories.length} categories`);

    const testData = {
      users: [] as any[],
      teams: [] as any[],
      sessions: [] as any[],
      messages: [] as any[],
      transcripts: [] as any[],
      summaries: [] as any[],
      teamMembers: [] as any[],
      integrations: [] as any[]
    };

    this.testResults = [];

    // Generate edge cases for each category
    for (const category of this.config.categories) {
      const categoryData = await this.generateCategoryEdgeCases(category);
      
      // Merge category data into main test data
      Object.keys(categoryData).forEach(key => {
        if (testData[key]) {
          testData[key].push(...categoryData[key]);
        }
      });
    }

    // Generate summary statistics
    const summary = this.generateTestSummary();

    console.log(`✅ Edge case test suite generated:
      - Total tests: ${summary.totalTests}
      - Categories: ${Object.keys(summary.categoryCounts).join(', ')}
      - High risk tests: ${summary.riskDistribution.high || 0}`);

    return { testData, testResults: this.testResults, summary };
  }

  /**
   * Generate edge cases for a specific category
   */
  private async generateCategoryEdgeCases(category: EdgeCaseCategory): Promise<any> {
    switch (category) {
      case 'boundary_values':
        return this.generateBoundaryValueTests();
      case 'unicode_handling':
        return this.generateUnicodeTests();
      case 'null_values':
        return this.generateNullValueTests();
      case 'malformed_data':
        return this.generateMalformedDataTests();
      case 'security_injection':
        return this.generateSecurityInjectionTests();
      case 'timing_edge_cases':
        return this.generateTimingEdgeCaseTests();
      case 'resource_limits':
        return this.generateResourceLimitTests();
      case 'encoding_issues':
        return this.generateEncodingTests();
      case 'concurrent_conflicts':
        return this.generateConcurrentConflictTests();
      case 'data_corruption':
        return this.generateDataCorruptionTests();
      default:
        return {};
    }
  }

  /**
   * Generate boundary value test cases
   */
  private generateBoundaryValueTests(): any {
    const testData = {
      users: [] as any[],
      sessions: [] as any[],
      messages: [] as any[],
      teams: [] as any[]
    };

    // Email length boundaries
    testData.users.push(...[
      this.createTestUser({
        email: '',  // Empty email
        description: 'Empty email address',
        expectedBehavior: 'reject',
        riskLevel: 'medium'
      }),
      this.createTestUser({
        email: 'a@b.c', // Minimum valid email
        description: 'Minimum length valid email',
        expectedBehavior: 'accept',
        riskLevel: 'low'
      }),
      this.createTestUser({
        email: 'a'.repeat(250) + '@' + 'b'.repeat(250) + '.com', // Very long email
        description: 'Maximum length email address',
        expectedBehavior: 'reject',
        riskLevel: 'low'
      }),
      this.createTestUser({
        email: 'user@' + 'a'.repeat(64) + '.com', // 64 char domain (boundary)
        description: 'Domain length boundary test',
        expectedBehavior: 'accept',
        riskLevel: 'low'
      })
    ]);

    // Display name boundaries
    testData.users.push(...[
      this.createTestUser({
        display_name: '', // Empty display name
        description: 'Empty display name',
        expectedBehavior: 'sanitize',
        riskLevel: 'low'
      }),
      this.createTestUser({
        display_name: 'A'.repeat(1000), // Very long display name
        description: 'Extremely long display name',
        expectedBehavior: 'sanitize',
        riskLevel: 'medium'
      }),
      this.createTestUser({
        display_name: null, // Null display name
        description: 'Null display name',
        expectedBehavior: 'accept',
        riskLevel: 'low'
      })
    ]);

    // Timestamp boundaries
    testData.sessions.push(...[
      this.createTestSession({
        started_at: 0, // Unix epoch
        description: 'Unix epoch timestamp',
        expectedBehavior: 'accept',
        riskLevel: 'low'
      }),
      this.createTestSession({
        started_at: -1, // Before epoch
        description: 'Negative timestamp',
        expectedBehavior: 'reject',
        riskLevel: 'medium'
      }),
      this.createTestSession({
        started_at: Date.now() + (365 * 24 * 60 * 60 * 1000), // Future date
        description: 'Future timestamp',
        expectedBehavior: 'accept',
        riskLevel: 'low'
      }),
      this.createTestSession({
        started_at: 2147483647000, // Near 32-bit int limit
        description: 'Large timestamp value',
        expectedBehavior: 'accept',
        riskLevel: 'low'
      })
    ]);

    // Session duration boundaries
    testData.sessions.push(...[
      this.createTestSession({
        started_at: Date.now(),
        ended_at: Date.now() - 1000, // End before start
        description: 'Negative session duration',
        expectedBehavior: 'reject',
        riskLevel: 'high'
      }),
      this.createTestSession({
        started_at: Date.now() - 1000,
        ended_at: Date.now() - 1000, // Zero duration
        description: 'Zero duration session',
        expectedBehavior: 'accept',
        riskLevel: 'low'
      }),
      this.createTestSession({
        started_at: Date.now() - (365 * 24 * 60 * 60 * 1000),
        ended_at: Date.now(), // Year-long session
        description: 'Extremely long session duration',
        expectedBehavior: 'accept',
        riskLevel: 'medium'
      })
    ]);

    // Token count boundaries
    testData.messages.push(...[
      this.createTestMessage({
        tokens: -1, // Negative tokens
        description: 'Negative token count',
        expectedBehavior: 'reject',
        riskLevel: 'medium'
      }),
      this.createTestMessage({
        tokens: 0, // Zero tokens
        description: 'Zero token count',
        expectedBehavior: 'accept',
        riskLevel: 'low'
      }),
      this.createTestMessage({
        tokens: 1000000, // Million tokens
        description: 'Extremely high token count',
        expectedBehavior: 'accept',
        riskLevel: 'medium'
      })
    ]);

    return testData;
  }

  /**
   * Generate Unicode and internationalization test cases
   */
  private generateUnicodeTests(): any {
    const testData = {
      users: [] as any[],
      messages: [] as any[],
      transcripts: [] as any[],
      teams: [] as any[]
    };

    // Unicode characters in names and emails
    const unicodeTestCases = [
      {
        text: '测试用户名字', // Chinese characters
        description: 'Chinese characters in display name',
        expectedBehavior: 'accept' as const,
        riskLevel: 'low' as const
      },
      {
        text: 'José María García', // Spanish accents
        description: 'Spanish accented characters',
        expectedBehavior: 'accept' as const,
        riskLevel: 'low' as const
      },
      {
        text: 'محمد الأحمد', // Arabic text
        description: 'Arabic characters',
        expectedBehavior: 'accept' as const,
        riskLevel: 'low' as const
      },
      {
        text: 'Владимир Петров', // Cyrillic
        description: 'Cyrillic characters',
        expectedBehavior: 'accept' as const,
        riskLevel: 'low' as const
      },
      {
        text: 'नमस्ते उपयोगकर्ता', // Hindi/Devanagari
        description: 'Devanagari script',
        expectedBehavior: 'accept' as const,
        riskLevel: 'low' as const
      },
      {
        text: '🚀💻🎯', // Emoji only
        description: 'Emoji-only display name',
        expectedBehavior: 'accept' as const,
        riskLevel: 'low' as const
      },
      {
        text: 'User 🚀 Name', // Mixed emoji and text
        description: 'Mixed emoji and text',
        expectedBehavior: 'accept' as const,
        riskLevel: 'low' as const
      }
    ];

    unicodeTestCases.forEach((testCase, index) => {
      testData.users.push(this.createTestUser({
        display_name: testCase.text,
        email: `unicode${index}@test.com`,
        description: testCase.description,
        expectedBehavior: testCase.expectedBehavior,
        riskLevel: testCase.riskLevel
      }));

      testData.teams.push(this.createTestTeam({
        name: `Team ${testCase.text}`,
        description: `Team with ${testCase.description.toLowerCase()}`,
        expectedBehavior: testCase.expectedBehavior,
        riskLevel: testCase.riskLevel
      }));
    });

    // Unicode in message content
    const unicodeMessages = [
      '这是一条中文消息，包含复杂的Unicode字符。',
      'هذه رسالة باللغة العربية تحتوي على أحرف يونيكود معقدة.',
      'Это сообщение на русском языке с символами Unicode.',
      'यह एक हिंदी संदेश है जिसमें यूनिकोड वर्ण हैं।',
      '🎉 Mixed content: Hello 世界! 🌍 Welcome to Unicode testing 测试 🧪',
      '\u200B\u200C\u200D', // Zero-width characters
      '\uFEFF', // Byte order mark
      'Text with \r\n\t various \x00 control characters'
    ];

    unicodeMessages.forEach((content, index) => {
      testData.messages.push(this.createTestMessage({
        content,
        description: `Unicode message test ${index + 1}`,
        expectedBehavior: 'accept',
        riskLevel: 'low'
      }));
    });

    // Right-to-left text and bidirectional text
    testData.transcripts.push(...[
      this.createTestTranscript({
        text: 'English text مع النص العربي mixed together',
        description: 'Bidirectional text (LTR and RTL)',
        expectedBehavior: 'accept',
        riskLevel: 'medium'
      }),
      this.createTestTranscript({
        text: 'Text with \u202E override \u202C characters',
        description: 'Text with directional override characters',
        expectedBehavior: 'sanitize',
        riskLevel: 'high'
      })
    ]);

    return testData;
  }

  /**
   * Generate null value and undefined test cases
   */
  private generateNullValueTests(): any {
    const testData = {
      users: [] as any[],
      sessions: [] as any[],
      messages: [] as any[],
      transcripts: [] as any[]
    };

    // Null values in required fields
    testData.users.push(...[
      this.createTestUser({
        uid: null,
        description: 'Null user ID',
        expectedBehavior: 'reject',
        riskLevel: 'critical'
      }),
      this.createTestUser({
        email: null,
        description: 'Null email address',
        expectedBehavior: 'reject',
        riskLevel: 'high'
      }),
      this.createTestUser({
        display_name: null,
        description: 'Null display name (should be allowed)',
        expectedBehavior: 'accept',
        riskLevel: 'low'
      })
    ]);

    // Undefined values
    const undefinedUser = this.createTestUser({
      description: 'User with undefined fields',
      expectedBehavior: 'sanitize',
      riskLevel: 'medium'
    });
    delete undefinedUser.testData.display_name;
    delete undefinedUser.testData.team_id;
    testData.users.push(undefinedUser);

    // Null in optional vs required fields
    testData.sessions.push(...[
      this.createTestSession({
        title: null,
        description: 'Null session title (optional field)',
        expectedBehavior: 'accept',
        riskLevel: 'low'
      }),
      this.createTestSession({
        session_type: null,
        description: 'Null session type (required field)',
        expectedBehavior: 'reject',
        riskLevel: 'high'
      })
    ]);

    // Mixed null and valid values
    testData.messages.push(this.createTestMessage({
      content: null,
      role: 'user',
      description: 'Message with null content',
      expectedBehavior: 'reject',
      riskLevel: 'high'
    }));

    return testData;
  }

  /**
   * Generate malformed data test cases
   */
  private generateMalformedDataTests(): any {
    const testData = {
      users: [] as any[],
      sessions: [] as any[],
      messages: [] as any[],
      teams: [] as any[]
    };

    // Malformed email addresses
    const malformedEmails = [
      'invalid-email',
      '@domain.com',
      'user@',
      'user@domain',
      'user space@domain.com',
      'user..double.dot@domain.com',
      'user@domain..com',
      '.user@domain.com',
      'user.@domain.com',
      'user@.domain.com',
      'user@domain.com.',
      'user@domain@domain.com'
    ];

    malformedEmails.forEach((email, index) => {
      testData.users.push(this.createTestUser({
        email,
        description: `Malformed email test ${index + 1}: ${email}`,
        expectedBehavior: 'reject',
        riskLevel: 'medium'
      }));
    });

    // Invalid JSON in settings/permissions fields
    testData.teams.push(...[
      this.createTestTeam({
        settings: '{invalid json}',
        description: 'Team with invalid JSON settings',
        expectedBehavior: 'reject',
        riskLevel: 'high'
      }),
      this.createTestTeam({
        settings: '{"unclosed": "json"',
        description: 'Team with unclosed JSON',
        expectedBehavior: 'reject',
        riskLevel: 'high'
      }),
      this.createTestTeam({
        settings: 'not json at all',
        description: 'Team with non-JSON settings',
        expectedBehavior: 'reject',
        riskLevel: 'high'
      })
    ]);

    // Invalid enumeration values
    testData.users.push(...[
      this.createTestUser({
        role: 'invalid_role' as any,
        description: 'User with invalid role',
        expectedBehavior: 'reject',
        riskLevel: 'high'
      }),
      this.createTestUser({
        status: 'unknown_status' as any,
        description: 'User with invalid status',
        expectedBehavior: 'reject',
        riskLevel: 'medium'
      })
    ]);

    testData.sessions.push(this.createTestSession({
      session_type: 'invalid_type' as any,
      description: 'Session with invalid type',
      expectedBehavior: 'reject',
      riskLevel: 'high'
    }));

    // Circular references in JSON
    const circularObject = { a: 1 };
    circularObject.b = circularObject;
    testData.teams.push(this.createTestTeam({
      settings: circularObject as any,
      description: 'Team with circular reference in settings',
      expectedBehavior: 'reject',
      riskLevel: 'high'
    }));

    return testData;
  }

  /**
   * Generate security injection test cases
   */
  private generateSecurityInjectionTests(): any {
    const testData = {
      users: [] as any[],
      messages: [] as any[],
      transcripts: [] as any[],
      teams: [] as any[]
    };

    // SQL injection attempts
    const sqlInjectionPayloads = [
      "'; DROP TABLE users; --",
      "' OR 1=1 --",
      "' UNION SELECT * FROM users --",
      "admin'--",
      "' OR 'x'='x",
      "1'; INSERT INTO users VALUES ('hacker'); --"
    ];

    sqlInjectionPayloads.forEach((payload, index) => {
      testData.users.push(this.createTestUser({
        email: `test${index}@domain.com`,
        display_name: payload,
        description: `SQL injection test ${index + 1}`,
        expectedBehavior: 'sanitize',
        riskLevel: 'critical'
      }));
    });

    // XSS attempts
    const xssPayloads = [
      '<script>alert("XSS")</script>',
      '<img src="x" onerror="alert(1)">',
      'javascript:alert("XSS")',
      '<svg onload="alert(1)">',
      '"><script>alert("XSS")</script>',
      "';alert('XSS');//"
    ];

    xssPayloads.forEach((payload, index) => {
      testData.messages.push(this.createTestMessage({
        content: payload,
        description: `XSS injection test ${index + 1}`,
        expectedBehavior: 'sanitize',
        riskLevel: 'critical'
      }));
    });

    // NoSQL injection attempts
    const noSqlPayloads = [
      '{"$ne": null}',
      '{"$gt": ""}',
      '{"$where": "function() { return true; }"}',
      '{"$regex": ".*"}',
      '{"__proto__": {"admin": true}}'
    ];

    noSqlPayloads.forEach((payload, index) => {
      testData.teams.push(this.createTestTeam({
        settings: payload,
        description: `NoSQL injection test ${index + 1}`,
        expectedBehavior: 'sanitize',
        riskLevel: 'critical'
      }));
    });

    // Command injection attempts
    const commandInjectionPayloads = [
      '; cat /etc/passwd',
      '| whoami',
      '`rm -rf /`',
      '$(cat /etc/passwd)',
      '&& ping google.com'
    ];

    commandInjectionPayloads.forEach((payload, index) => {
      testData.transcripts.push(this.createTestTranscript({
        text: `Normal text ${payload}`,
        description: `Command injection test ${index + 1}`,
        expectedBehavior: 'sanitize',
        riskLevel: 'critical'
      }));
    });

    return testData;
  }

  /**
   * Generate timing edge case test cases
   */
  private generateTimingEdgeCaseTests(): any {
    const testData = {
      sessions: [] as any[],
      messages: [] as any[],
      transcripts: [] as any[]
    };

    const now = Date.now();

    // Time-related edge cases
    testData.sessions.push(...[
      this.createTestSession({
        started_at: now,
        ended_at: now - 1, // End before start
        description: 'Session ending before it starts',
        expectedBehavior: 'reject',
        riskLevel: 'high'
      }),
      this.createTestSession({
        started_at: now + 1000000000, // Far future
        description: 'Session starting in far future',
        expectedBehavior: 'accept',
        riskLevel: 'medium'
      }),
      this.createTestSession({
        started_at: 0, // Unix epoch
        ended_at: now,
        description: 'Session starting at Unix epoch',
        expectedBehavior: 'accept',
        riskLevel: 'low'
      })
    ]);

    // Microsecond precision timing
    testData.messages.push(...[
      this.createTestMessage({
        sent_at: now + 0.1, // Fractional millisecond
        description: 'Message with fractional timestamp',
        expectedBehavior: 'accept',
        riskLevel: 'low'
      }),
      this.createTestMessage({
        sent_at: now,
        created_at: now - 1000, // Created before sent
        description: 'Message created before being sent',
        expectedBehavior: 'reject',
        riskLevel: 'medium'
      })
    ]);

    // Transcript timing overlaps
    testData.transcripts.push(...[
      this.createTestTranscript({
        start_at: now,
        end_at: now + 1000,
        description: 'First transcript segment',
        expectedBehavior: 'accept',
        riskLevel: 'low'
      }),
      this.createTestTranscript({
        start_at: now + 500, // Overlaps with previous
        end_at: now + 1500,
        description: 'Overlapping transcript segment',
        expectedBehavior: 'accept',
        riskLevel: 'medium'
      })
    ]);

    return testData;
  }

  /**
   * Generate resource limit test cases
   */
  private generateResourceLimitTests(): any {
    const testData = {
      users: [] as any[],
      messages: [] as any[],
      teams: [] as any[]
    };

    // Very large data fields
    testData.users.push(...[
      this.createTestUser({
        display_name: 'A'.repeat(10000), // 10KB name
        description: 'User with extremely long name',
        expectedBehavior: 'sanitize',
        riskLevel: 'medium'
      }),
      this.createTestUser({
        permissions: JSON.stringify(Array(1000).fill('permission')), // Large JSON
        description: 'User with very large permissions array',
        expectedBehavior: 'accept',
        riskLevel: 'medium'
      })
    ]);

    // Very large message content
    testData.messages.push(...[
      this.createTestMessage({
        content: 'A'.repeat(100000), // 100KB message
        description: 'Extremely large message content',
        expectedBehavior: 'accept',
        riskLevel: 'medium'
      }),
      this.createTestMessage({
        content: 'A'.repeat(1000000), // 1MB message
        description: 'Massive message content',
        expectedBehavior: 'reject',
        riskLevel: 'high'
      })
    ]);

    // Large team configurations
    const largeSettings = {
      feature_flags: Array(1000).fill(0).map((_, i) => `feature_${i}`),
      permissions: Array(100).fill(0).reduce((acc, _, i) => {
        acc[`permission_${i}`] = true;
        return acc;
      }, {}),
      metadata: 'X'.repeat(50000)
    };

    testData.teams.push(this.createTestTeam({
      settings: JSON.stringify(largeSettings),
      description: 'Team with extremely large settings',
      expectedBehavior: 'accept',
      riskLevel: 'medium'
    }));

    return testData;
  }

  /**
   * Generate encoding test cases
   */
  private generateEncodingTests(): any {
    const testData = {
      users: [] as any[],
      messages: [] as any[],
      transcripts: [] as any[]
    };

    // Different text encodings
    const encodingTests = [
      {
        text: 'Café naïve résumé', // Latin characters with diacritics
        description: 'Latin characters with accents',
        encoding: 'UTF-8'
      },
      {
        text: Buffer.from('Invalid UTF-8: \xFF\xFE').toString(), // Invalid UTF-8
        description: 'Invalid UTF-8 byte sequence',
        encoding: 'Invalid'
      },
      {
        text: '\uD800\uDC00', // Valid surrogate pair
        description: 'Unicode surrogate pair',
        encoding: 'UTF-16'
      },
      {
        text: '\uD800', // Lone high surrogate
        description: 'Lone Unicode surrogate',
        encoding: 'Invalid'
      }
    ];

    encodingTests.forEach((test, index) => {
      testData.users.push(this.createTestUser({
        display_name: test.text,
        email: `encoding${index}@test.com`,
        description: `${test.description} (${test.encoding})`,
        expectedBehavior: test.encoding === 'Invalid' ? 'sanitize' : 'accept',
        riskLevel: test.encoding === 'Invalid' ? 'medium' : 'low'
      }));
    });

    // Binary data in text fields
    testData.messages.push(...[
      this.createTestMessage({
        content: Buffer.from([0x00, 0x01, 0x02, 0xFF]).toString('latin1'),
        description: 'Binary data in message content',
        expectedBehavior: 'sanitize',
        riskLevel: 'medium'
      }),
      this.createTestMessage({
        content: '\x00\x01\x02\x03', // Null bytes and control characters
        description: 'Control characters in message',
        expectedBehavior: 'sanitize',
        riskLevel: 'medium'
      })
    ]);

    return testData;
  }

  /**
   * Generate concurrent conflict test cases
   */
  private generateConcurrentConflictTests(): any {
    const testData = {
      users: [] as any[],
      sessions: [] as any[],
      teams: [] as any[]
    };

    const baseUserId = randomUUID();
    const baseSessionId = randomUUID();
    const baseTeamId = randomUUID();

    // Duplicate primary keys (concurrent insert conflicts)
    testData.users.push(...[
      this.createTestUser({
        uid: baseUserId,
        email: 'user1@test.com',
        description: 'First user with shared ID',
        expectedBehavior: 'accept',
        riskLevel: 'low'
      }),
      this.createTestUser({
        uid: baseUserId, // Same ID
        email: 'user2@test.com',
        description: 'Second user with duplicate ID',
        expectedBehavior: 'reject',
        riskLevel: 'high'
      })
    ]);

    // Email uniqueness conflicts
    testData.users.push(...[
      this.createTestUser({
        email: 'duplicate@test.com',
        description: 'First user with shared email',
        expectedBehavior: 'accept',
        riskLevel: 'low'
      }),
      this.createTestUser({
        email: 'duplicate@test.com', // Same email
        description: 'Second user with duplicate email',
        expectedBehavior: 'reject',
        riskLevel: 'high'
      })
    ]);

    // Concurrent session modifications
    testData.sessions.push(...[
      this.createTestSession({
        id: baseSessionId,
        title: 'Original Session',
        description: 'Original session data',
        expectedBehavior: 'accept',
        riskLevel: 'low'
      }),
      this.createTestSession({
        id: baseSessionId, // Same ID, different data
        title: 'Modified Session',
        description: 'Concurrently modified session',
        expectedBehavior: 'reject',
        riskLevel: 'high'
      })
    ]);

    return testData;
  }

  /**
   * Generate data corruption test cases
   */
  private generateDataCorruptionTests(): any {
    const testData = {
      users: [] as any[],
      sessions: [] as any[],
      messages: [] as any[],
      transcripts: [] as any[]
    };

    // Partially corrupted JSON
    testData.users.push(...[
      this.createTestUser({
        permissions: '{"read": true, "write": tr', // Truncated JSON
        description: 'User with truncated JSON permissions',
        expectedBehavior: 'reject',
        riskLevel: 'high'
      }),
      this.createTestUser({
        permissions: '{"read": true, "write": true,}', // Trailing comma
        description: 'User with malformed JSON (trailing comma)',
        expectedBehavior: 'reject',
        riskLevel: 'medium'
      })
    ]);

    // Foreign key violations
    testData.sessions.push(this.createTestSession({
      uid: 'non_existent_user_id',
      description: 'Session referencing non-existent user',
      expectedBehavior: 'reject',
      riskLevel: 'high'
    }));

    // Inconsistent data states
    testData.messages.push(this.createTestMessage({
      session_id: 'non_existent_session_id',
      description: 'Message referencing non-existent session',
      expectedBehavior: 'reject',
      riskLevel: 'high'
    }));

    // Data type mismatches
    testData.transcripts.push(...[
      this.createTestTranscript({
        start_at: 'not_a_number' as any,
        description: 'Transcript with string timestamp',
        expectedBehavior: 'reject',
        riskLevel: 'high'
      }),
      this.createTestTranscript({
        start_at: true as any, // Boolean instead of number
        description: 'Transcript with boolean timestamp',
        expectedBehavior: 'reject',
        riskLevel: 'high'
      })
    ]);

    return testData;
  }

  /**
   * Create test user with edge case data
   */
  private createTestUser(overrides: any): EdgeCaseTestResult {
    const testData: NewUser = {
      uid: randomUUID(),
      email: `test${Date.now()}@test.com`,
      display_name: 'Test User',
      created_at: Date.now(),
      auto_update_enabled: 1,
      has_migrated_to_firebase: 1,
      team_id: null,
      role: 'member',
      permissions: JSON.stringify(['read']),
      last_active_at: Date.now(),
      status: 'active',
      ...overrides
    };

    const result: EdgeCaseTestResult = {
      category: 'boundary_values', // Will be overridden by caller
      description: overrides.description || 'Test user edge case',
      expectedBehavior: overrides.expectedBehavior || 'accept',
      testData,
      validationRules: [
        'uid must be valid UUID',
        'email must be valid email format',
        'role must be valid enum value',
        'status must be valid enum value'
      ],
      riskLevel: overrides.riskLevel || 'low'
    };

    this.testResults.push(result);
    return result;
  }

  /**
   * Create test session with edge case data
   */
  private createTestSession(overrides: any): EdgeCaseTestResult {
    const testData: NewSession = {
      id: randomUUID(),
      uid: randomUUID(),
      title: 'Test Session',
      session_type: 'ask',
      started_at: Date.now(),
      ended_at: null,
      sync_state: 'clean',
      updated_at: Date.now(),
      ...overrides
    };

    const result: EdgeCaseTestResult = {
      category: 'boundary_values',
      description: overrides.description || 'Test session edge case',
      expectedBehavior: overrides.expectedBehavior || 'accept',
      testData,
      validationRules: [
        'id must be valid UUID',
        'uid must reference existing user',
        'session_type must be valid enum',
        'started_at must be valid timestamp',
        'ended_at must be after started_at if present'
      ],
      riskLevel: overrides.riskLevel || 'low'
    };

    this.testResults.push(result);
    return result;
  }

  /**
   * Create test message with edge case data
   */
  private createTestMessage(overrides: any): EdgeCaseTestResult {
    const testData: NewAIMessage = {
      id: randomUUID(),
      session_id: randomUUID(),
      sent_at: Date.now(),
      role: 'user',
      content: 'Test message content',
      tokens: 10,
      model: null,
      created_at: Date.now(),
      sync_state: 'clean',
      ...overrides
    };

    const result: EdgeCaseTestResult = {
      category: 'boundary_values',
      description: overrides.description || 'Test message edge case',
      expectedBehavior: overrides.expectedBehavior || 'accept',
      testData,
      validationRules: [
        'id must be valid UUID',
        'session_id must reference existing session',
        'role must be valid enum value',
        'content must not be null for user/assistant messages',
        'tokens must be non-negative number'
      ],
      riskLevel: overrides.riskLevel || 'low'
    };

    this.testResults.push(result);
    return result;
  }

  /**
   * Create test transcript with edge case data
   */
  private createTestTranscript(overrides: any): EdgeCaseTestResult {
    const testData: NewTranscript = {
      id: randomUUID(),
      session_id: randomUUID(),
      start_at: Date.now(),
      end_at: Date.now() + 1000,
      speaker: 'Test Speaker',
      text: 'Test transcript text',
      lang: 'en-US',
      created_at: Date.now(),
      sync_state: 'clean',
      ...overrides
    };

    const result: EdgeCaseTestResult = {
      category: 'boundary_values',
      description: overrides.description || 'Test transcript edge case',
      expectedBehavior: overrides.expectedBehavior || 'accept',
      testData,
      validationRules: [
        'id must be valid UUID',
        'session_id must reference existing session',
        'start_at must be valid timestamp',
        'end_at must be after start_at if present',
        'text must not be empty'
      ],
      riskLevel: overrides.riskLevel || 'low'
    };

    this.testResults.push(result);
    return result;
  }

  /**
   * Create test team with edge case data
   */
  private createTestTeam(overrides: any): EdgeCaseTestResult {
    const testData: NewTeam = {
      id: randomUUID(),
      name: 'Test Team',
      description: 'Test team description',
      owner_id: randomUUID(),
      settings: JSON.stringify({ theme: 'dark' }),
      created_at: Date.now(),
      updated_at: Date.now(),
      status: 'active',
      ...overrides
    };

    const result: EdgeCaseTestResult = {
      category: 'boundary_values',
      description: overrides.description || 'Test team edge case',
      expectedBehavior: overrides.expectedBehavior || 'accept',
      testData,
      validationRules: [
        'id must be valid UUID',
        'name must not be empty',
        'owner_id must reference existing user',
        'settings must be valid JSON',
        'status must be valid enum value'
      ],
      riskLevel: overrides.riskLevel || 'low'
    };

    this.testResults.push(result);
    return result;
  }

  /**
   * Generate test summary
   */
  private generateTestSummary(): {
    totalTests: number;
    categoryCounts: Record<EdgeCaseCategory, number>;
    riskDistribution: Record<string, number>;
  } {
    const categoryCounts = {} as Record<EdgeCaseCategory, number>;
    const riskDistribution = { low: 0, medium: 0, high: 0, critical: 0 };

    this.testResults.forEach(result => {
      categoryCounts[result.category] = (categoryCounts[result.category] || 0) + 1;
      riskDistribution[result.riskLevel]++;
    });

    return {
      totalTests: this.testResults.length,
      categoryCounts,
      riskDistribution
    };
  }

  /**
   * Get test results
   */
  getTestResults(): EdgeCaseTestResult[] {
    return this.testResults;
  }

  /**
   * Export test results for documentation
   */
  exportTestDocumentation(): string {
    const summary = this.generateTestSummary();
    
    let doc = `# Edge Case Test Documentation\n\n`;
    doc += `Generated: ${new Date().toISOString()}\n`;
    doc += `Total Tests: ${summary.totalTests}\n\n`;
    
    doc += `## Risk Distribution\n`;
    Object.entries(summary.riskDistribution).forEach(([risk, count]) => {
      doc += `- ${risk}: ${count} tests\n`;
    });
    
    doc += `\n## Category Breakdown\n`;
    Object.entries(summary.categoryCounts).forEach(([category, count]) => {
      doc += `- ${category}: ${count} tests\n`;
    });
    
    doc += `\n## Test Cases\n\n`;
    this.testResults.forEach((result, index) => {
      doc += `### Test ${index + 1}: ${result.description}\n`;
      doc += `- **Category**: ${result.category}\n`;
      doc += `- **Expected Behavior**: ${result.expectedBehavior}\n`;
      doc += `- **Risk Level**: ${result.riskLevel}\n`;
      doc += `- **Validation Rules**: ${result.validationRules.join(', ')}\n\n`;
    });
    
    return doc;
  }
}

/**
 * Fuzzing test generator for random edge cases
 */
export class FuzzingTestGenerator {
  /**
   * Generate random fuzzing test data
   */
  static generateFuzzingData(iterations: number = 1000): {
    testCases: any[];
    categories: string[];
  } {
    const testCases: any[] = [];
    const categories = ['random_strings', 'random_numbers', 'random_objects'];
    
    for (let i = 0; i < iterations; i++) {
      testCases.push({
        id: i,
        category: categories[i % categories.length],
        data: this.generateRandomData(),
        expectedBehavior: 'error' // Most random data should be rejected
      });
    }
    
    return { testCases, categories };
  }

  /**
   * Generate completely random data
   */
  private static generateRandomData(): any {
    const types = ['string', 'number', 'boolean', 'object', 'array', 'null'];
    const type = types[Math.floor(Math.random() * types.length)];
    
    switch (type) {
      case 'string':
        return this.generateRandomString();
      case 'number':
        return this.generateRandomNumber();
      case 'boolean':
        return Math.random() > 0.5;
      case 'object':
        return this.generateRandomObject();
      case 'array':
        return this.generateRandomArray();
      case 'null':
        return null;
      default:
        return undefined;
    }
  }

  private static generateRandomString(): string {
    const length = Math.floor(Math.random() * 1000);
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+-=[]{}|;:,.<>?';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  private static generateRandomNumber(): number {
    const types = ['integer', 'float', 'negative', 'zero', 'infinity'];
    const type = types[Math.floor(Math.random() * types.length)];
    
    switch (type) {
      case 'integer':
        return Math.floor(Math.random() * 1000000);
      case 'float':
        return Math.random() * 1000000;
      case 'negative':
        return -Math.random() * 1000000;
      case 'zero':
        return 0;
      case 'infinity':
        return Math.random() > 0.5 ? Infinity : -Infinity;
    }
  }

  private static generateRandomObject(): any {
    const obj = {};
    const keyCount = Math.floor(Math.random() * 10);
    
    for (let i = 0; i < keyCount; i++) {
      const key = this.generateRandomString().substring(0, 20);
      obj[key] = this.generateRandomData();
    }
    
    return obj;
  }

  private static generateRandomArray(): any[] {
    const length = Math.floor(Math.random() * 100);
    const arr = [];
    
    for (let i = 0; i < length; i++) {
      arr.push(this.generateRandomData());
    }
    
    return arr;
  }
}

export { EdgeCaseGenerator, FuzzingTestGenerator, EdgeCaseConfig, EdgeCaseTestResult };