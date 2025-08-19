/**
 * Performance Test Data Generators for MindStream Glass
 * 
 * Specialized generators for creating large datasets to test database performance,
 * concurrent operations, memory usage, and scalability limits.
 */

import { randomUUID } from 'crypto';
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import { performance } from 'perf_hooks';
import { AdvancedTestDataGenerator, PerformanceTestConfig } from './database-fixtures';
import type { 
  NewUser, NewTeam, NewSession, NewAIMessage, NewTranscript, 
  NewSummary, NewTeamMember, TeamRole, SessionType, AIMessageRole 
} from '@mindstream/types';

/**
 * Performance test configuration with detailed parameters
 */
export interface ExtendedPerformanceConfig extends PerformanceTestConfig {
  // Data generation options
  batchSize?: number;
  concurrentWorkers?: number;
  useWorkerThreads?: boolean;
  
  // Memory constraints
  maxMemoryUsage?: number; // MB
  memoryGrowthLimit?: number; // MB/second
  
  // Time constraints
  maxGenerationTime?: number; // seconds
  progressReporting?: boolean;
  
  // Data distribution
  userDistribution?: {
    adminPercent: number;
    memberPercent: number;
    viewerPercent: number;
  };
  
  sessionDistribution?: {
    askPercent: number;
    listenPercent: number;
    summaryPercent: number;
  };
  
  // Complexity factors
  messagesPerSession?: { min: number; max: number };
  transcriptsPerSession?: { min: number; max: number };
  sessionLengthVariance?: number; // 0-1, how much variance in session length
  
  // Stress testing options
  includeCorruption?: boolean;
  includeDuplicates?: boolean;
  includeInconsistentData?: boolean;
  
  // Performance targets
  targetThroughput?: number; // records/second
  maxLatency?: number; // milliseconds
}

/**
 * Performance metrics tracking
 */
export interface PerformanceMetrics {
  generation: {
    totalTime: number;
    recordsGenerated: number;
    recordsPerSecond: number;
    memoryUsed: number;
    peakMemory: number;
    batchTimes: number[];
    avgBatchTime: number;
  };
  
  database: {
    insertionTime: number;
    insertsPerSecond: number;
    transactionOverhead: number;
    indexingTime: number;
    queryPerformance: {
      simpleSelect: number;
      complexJoin: number;
      aggregation: number;
      fullTextSearch: number;
    };
  };
  
  memory: {
    baseline: number;
    peak: number;
    growth: number;
    gcCollections: number;
    gcTime: number;
  };
  
  concurrency: {
    maxConcurrentOps: number;
    avgResponseTime: number;
    errorRate: number;
    deadlocks: number;
    contentionTime: number;
  };
}

/**
 * Large dataset generator for stress testing
 */
export class LargeDatasetGenerator {
  private config: ExtendedPerformanceConfig;
  private metrics: PerformanceMetrics;
  private startTime: number = 0;
  private baselineMemory: number = 0;
  private workers: Worker[] = [];

  constructor(config: ExtendedPerformanceConfig) {
    this.config = {
      batchSize: 1000,
      concurrentWorkers: 4,
      useWorkerThreads: true,
      maxMemoryUsage: 2048, // 2GB
      memoryGrowthLimit: 100, // 100MB/sec
      maxGenerationTime: 300, // 5 minutes
      progressReporting: true,
      userDistribution: {
        adminPercent: 5,
        memberPercent: 80,
        viewerPercent: 15
      },
      sessionDistribution: {
        askPercent: 60,
        listenPercent: 30,
        summaryPercent: 10
      },
      messagesPerSession: { min: 3, max: 50 },
      transcriptsPerSession: { min: 2, max: 20 },
      sessionLengthVariance: 0.3,
      includeCorruption: false,
      includeDuplicates: false,
      includeInconsistentData: false,
      targetThroughput: 1000,
      maxLatency: 100,
      ...config
    };

    this.initializeMetrics();
  }

  /**
   * Initialize performance metrics tracking
   */
  private initializeMetrics(): void {
    this.metrics = {
      generation: {
        totalTime: 0,
        recordsGenerated: 0,
        recordsPerSecond: 0,
        memoryUsed: 0,
        peakMemory: 0,
        batchTimes: [],
        avgBatchTime: 0
      },
      database: {
        insertionTime: 0,
        insertsPerSecond: 0,
        transactionOverhead: 0,
        indexingTime: 0,
        queryPerformance: {
          simpleSelect: 0,
          complexJoin: 0,
          aggregation: 0,
          fullTextSearch: 0
        }
      },
      memory: {
        baseline: 0,
        peak: 0,
        growth: 0,
        gcCollections: 0,
        gcTime: 0
      },
      concurrency: {
        maxConcurrentOps: 0,
        avgResponseTime: 0,
        errorRate: 0,
        deadlocks: 0,
        contentionTime: 0
      }
    };
  }

  /**
   * Generate large performance test dataset
   */
  async generateLargeDataset(): Promise<{
    data: any;
    metrics: PerformanceMetrics;
    warnings: string[];
  }> {
    console.log(`🚀 Starting large dataset generation: ${this.config.recordCount} records`);
    
    this.startTime = performance.now();
    this.baselineMemory = this.getMemoryUsage();
    this.metrics.memory.baseline = this.baselineMemory;

    const warnings: string[] = [];
    let data: any = {
      users: [],
      teams: [],
      sessions: [],
      messages: [],
      transcripts: [],
      summaries: []
    };

    try {
      // Memory check
      if (this.estimateMemoryRequirement() > this.config.maxMemoryUsage!) {
        warnings.push(`Estimated memory requirement (${this.estimateMemoryRequirement()}MB) exceeds limit (${this.config.maxMemoryUsage}MB)`);
      }

      // Generate data based on configuration
      if (this.config.useWorkerThreads && this.config.recordCount > 10000) {
        data = await this.generateDataWithWorkers();
      } else {
        data = await this.generateDataSequentially();
      }

      // Apply stress testing modifications
      if (this.config.includeCorruption) {
        this.introduceDataCorruption(data);
        warnings.push('Data corruption introduced for stress testing');
      }

      if (this.config.includeDuplicates) {
        this.introduceDuplicates(data);
        warnings.push('Duplicate records introduced for stress testing');
      }

      if (this.config.includeInconsistentData) {
        this.introduceInconsistencies(data);
        warnings.push('Data inconsistencies introduced for stress testing');
      }

      // Finalize metrics
      this.finalizeGenerationMetrics();

      console.log(`✅ Large dataset generation completed:
        - Records: ${this.metrics.generation.recordsGenerated}
        - Time: ${this.metrics.generation.totalTime}ms
        - Rate: ${this.metrics.generation.recordsPerSecond} records/sec
        - Memory: ${this.metrics.generation.memoryUsed}MB`);

    } catch (error) {
      console.error('❌ Large dataset generation failed:', error);
      warnings.push(`Generation failed: ${error.message}`);
      throw error;
    }

    return { data, metrics: this.metrics, warnings };
  }

  /**
   * Estimate memory requirement for dataset
   */
  private estimateMemoryRequirement(): number {
    const { recordCount } = this.config;
    
    // Rough estimates based on object sizes (in bytes)
    const estimates = {
      user: 500,      // User object with all fields
      team: 300,      // Team object with settings
      session: 200,   // Session object
      message: 1000,  // AI message with content
      transcript: 800, // Transcript with text
      summary: 1500   // Summary with all fields
    };

    // Distribution estimates
    const userCount = Math.floor(recordCount * 0.1);
    const teamCount = Math.floor(recordCount * 0.02);
    const sessionCount = Math.floor(recordCount * 0.15);
    const messageCount = Math.floor(recordCount * 0.4);
    const transcriptCount = Math.floor(recordCount * 0.25);
    const summaryCount = Math.floor(recordCount * 0.08);

    const totalBytes = 
      (userCount * estimates.user) +
      (teamCount * estimates.team) +
      (sessionCount * estimates.session) +
      (messageCount * estimates.message) +
      (transcriptCount * estimates.transcript) +
      (summaryCount * estimates.summary);

    // Add 50% overhead for object references, V8 overhead, etc.
    return Math.ceil((totalBytes * 1.5) / 1024 / 1024); // Convert to MB
  }

  /**
   * Generate data using worker threads for better performance
   */
  private async generateDataWithWorkers(): Promise<any> {
    const workerCount = this.config.concurrentWorkers!;
    const recordsPerWorker = Math.ceil(this.config.recordCount / workerCount);
    
    console.log(`🧵 Using ${workerCount} worker threads, ${recordsPerWorker} records each`);

    const promises = Array.from({ length: workerCount }, (_, index) => {
      return this.createWorker({
        recordCount: recordsPerWorker,
        workerId: index,
        seed: Date.now() + index
      });
    });

    const results = await Promise.all(promises);
    
    // Merge results from all workers
    const mergedData = {
      users: [],
      teams: [],
      sessions: [],
      messages: [],
      transcripts: [],
      summaries: []
    };

    results.forEach(result => {
      Object.keys(mergedData).forEach(key => {
        mergedData[key].push(...result[key]);
      });
    });

    return mergedData;
  }

  /**
   * Create worker thread for data generation
   */
  private async createWorker(workerConfig: any): Promise<any> {
    return new Promise((resolve, reject) => {
      const worker = new Worker(__filename, {
        workerData: { ...this.config, ...workerConfig, isWorker: true }
      });

      worker.on('message', resolve);
      worker.on('error', reject);
      worker.on('exit', (code) => {
        if (code !== 0) {
          reject(new Error(`Worker stopped with exit code ${code}`));
        }
      });

      this.workers.push(worker);
    });
  }

  /**
   * Generate data sequentially (single-threaded)
   */
  private async generateDataSequentially(): Promise<any> {
    const data = {
      users: [] as NewUser[],
      teams: [] as NewTeam[],
      sessions: [] as NewSession[],
      messages: [] as NewAIMessage[],
      transcripts: [] as NewTranscript[],
      summaries: [] as NewSummary[]
    };

    const batchSize = this.config.batchSize!;
    const totalBatches = Math.ceil(this.config.recordCount / batchSize);

    console.log(`📦 Processing ${totalBatches} batches of ${batchSize} records`);

    for (let batch = 0; batch < totalBatches; batch++) {
      const batchStart = performance.now();
      
      // Check memory constraints
      this.checkMemoryConstraints();
      
      // Check time constraints
      this.checkTimeConstraints();
      
      // Generate batch data
      const batchData = await this.generateBatch(batch, batchSize);
      
      // Merge with main dataset
      Object.keys(data).forEach(key => {
        data[key].push(...batchData[key]);
      });

      const batchTime = performance.now() - batchStart;
      this.metrics.generation.batchTimes.push(batchTime);

      if (this.config.progressReporting && batch % 10 === 0) {
        console.log(`📊 Progress: ${batch}/${totalBatches} batches (${Math.round(batch/totalBatches*100)}%)`);
      }
    }

    return data;
  }

  /**
   * Generate a single batch of data
   */
  private async generateBatch(batchIndex: number, batchSize: number): Promise<any> {
    const batchData = {
      users: [] as NewUser[],
      teams: [] as NewTeam[],
      sessions: [] as NewSession[],
      messages: [] as NewAIMessage[],
      transcripts: [] as NewTranscript[],
      summaries: [] as NewSummary[]
    };

    // Calculate batch-specific record counts based on distribution
    const remainingRecords = Math.min(batchSize, this.config.recordCount - (batchIndex * batchSize));
    const userCount = Math.floor(remainingRecords * 0.1);
    const teamCount = Math.floor(remainingRecords * 0.02);
    const sessionCount = Math.floor(remainingRecords * 0.15);
    const messageCount = Math.floor(remainingRecords * 0.4);
    const transcriptCount = Math.floor(remainingRecords * 0.25);
    const summaryCount = Math.floor(remainingRecords * 0.08);

    // Generate users with role distribution
    for (let i = 0; i < userCount; i++) {
      const role = this.selectRoleByDistribution();
      const user = this.generatePerformanceUser(role, batchIndex, i);
      batchData.users.push(user);
    }

    // Generate teams
    for (let i = 0; i < teamCount; i++) {
      const owner = batchData.users[i % batchData.users.length] || batchData.users[0];
      if (owner) {
        const team = this.generatePerformanceTeam(owner.uid, batchIndex, i);
        batchData.teams.push(team);
      }
    }

    // Generate sessions with type distribution
    for (let i = 0; i < sessionCount; i++) {
      const user = batchData.users[i % batchData.users.length] || batchData.users[0];
      if (user) {
        const sessionType = this.selectSessionTypeByDistribution();
        const session = this.generatePerformanceSession(user.uid, sessionType, batchIndex, i);
        batchData.sessions.push(session);
      }
    }

    // Generate messages
    for (let i = 0; i < messageCount; i++) {
      const session = batchData.sessions[i % batchData.sessions.length] || batchData.sessions[0];
      if (session) {
        const message = this.generatePerformanceMessage(session.id, batchIndex, i);
        batchData.messages.push(message);
      }
    }

    // Generate transcripts for listen sessions
    const listenSessions = batchData.sessions.filter(s => s.session_type === 'listen');
    for (let i = 0; i < Math.min(transcriptCount, listenSessions.length * 10); i++) {
      const session = listenSessions[i % listenSessions.length];
      if (session) {
        const transcript = this.generatePerformanceTranscript(session.id, batchIndex, i);
        batchData.transcripts.push(transcript);
      }
    }

    // Generate summaries
    for (let i = 0; i < summaryCount; i++) {
      const session = batchData.sessions[i % batchData.sessions.length] || batchData.sessions[0];
      if (session) {
        const summary = this.generatePerformanceSummary(session.id, batchIndex, i);
        batchData.summaries.push(summary);
      }
    }

    return batchData;
  }

  /**
   * Select user role based on distribution
   */
  private selectRoleByDistribution(): TeamRole {
    const { userDistribution } = this.config;
    const random = Math.random() * 100;
    
    if (random < userDistribution!.adminPercent) return 'admin';
    if (random < userDistribution!.adminPercent + userDistribution!.memberPercent) return 'member';
    return 'viewer';
  }

  /**
   * Select session type based on distribution
   */
  private selectSessionTypeByDistribution(): SessionType {
    const { sessionDistribution } = this.config;
    const random = Math.random() * 100;
    
    if (random < sessionDistribution!.askPercent) return 'ask';
    if (random < sessionDistribution!.askPercent + sessionDistribution!.listenPercent) return 'listen';
    return 'summary';
  }

  /**
   * Generate performance-optimized user
   */
  private generatePerformanceUser(role: TeamRole, batchIndex: number, userIndex: number): NewUser {
    return {
      uid: `user_${batchIndex}_${userIndex}_${randomUUID()}`,
      email: `perfuser${batchIndex}_${userIndex}@perftest.local`,
      display_name: `Perf User ${batchIndex}-${userIndex}`,
      created_at: Date.now() - Math.floor(Math.random() * 365 * 24 * 60 * 60 * 1000),
      auto_update_enabled: 1,
      has_migrated_to_firebase: 1,
      team_id: null,
      role,
      permissions: JSON.stringify(['read', 'write']),
      last_active_at: Date.now() - Math.floor(Math.random() * 7 * 24 * 60 * 60 * 1000),
      status: 'active'
    };
  }

  /**
   * Generate performance-optimized team
   */
  private generatePerformanceTeam(ownerId: string, batchIndex: number, teamIndex: number): NewTeam {
    return {
      id: `team_${batchIndex}_${teamIndex}_${randomUUID()}`,
      name: `Performance Team ${batchIndex}-${teamIndex}`,
      description: `Performance testing team for batch ${batchIndex}`,
      owner_id: ownerId,
      settings: JSON.stringify({ theme: 'dark', notifications: true }),
      created_at: Date.now() - Math.floor(Math.random() * 180 * 24 * 60 * 60 * 1000),
      updated_at: Date.now() - Math.floor(Math.random() * 30 * 24 * 60 * 60 * 1000),
      status: 'active'
    };
  }

  /**
   * Generate performance-optimized session
   */
  private generatePerformanceSession(userId: string, sessionType: SessionType, batchIndex: number, sessionIndex: number): NewSession {
    const variance = this.config.sessionLengthVariance!;
    const baseLength = 30 * 60 * 1000; // 30 minutes
    const sessionLength = baseLength * (1 + (Math.random() - 0.5) * variance);
    
    const startedAt = Date.now() - Math.floor(Math.random() * 30 * 24 * 60 * 60 * 1000);
    const endedAt = Math.random() > 0.2 ? startedAt + sessionLength : null;

    return {
      id: `session_${batchIndex}_${sessionIndex}_${randomUUID()}`,
      uid: userId,
      title: `Perf Session ${batchIndex}-${sessionIndex}`,
      session_type: sessionType,
      started_at: startedAt,
      ended_at: endedAt,
      sync_state: 'clean',
      updated_at: endedAt || Date.now()
    };
  }

  /**
   * Generate performance-optimized AI message
   */
  private generatePerformanceMessage(sessionId: string, batchIndex: number, messageIndex: number): NewAIMessage {
    const roles: AIMessageRole[] = ['user', 'assistant'];
    const role = roles[messageIndex % 2];
    
    const content = role === 'user' 
      ? `Performance test user message ${batchIndex}-${messageIndex}`
      : `Performance test assistant response ${batchIndex}-${messageIndex}. This is a longer response to test performance with various content lengths.`;

    return {
      id: `message_${batchIndex}_${messageIndex}_${randomUUID()}`,
      session_id: sessionId,
      sent_at: Date.now() - Math.floor(Math.random() * 60 * 60 * 1000),
      role,
      content,
      tokens: role === 'assistant' ? Math.floor(Math.random() * 200) + 50 : Math.floor(Math.random() * 50) + 10,
      model: role === 'assistant' ? 'gpt-4' : null,
      created_at: Date.now(),
      sync_state: 'clean'
    };
  }

  /**
   * Generate performance-optimized transcript
   */
  private generatePerformanceTranscript(sessionId: string, batchIndex: number, transcriptIndex: number): NewTranscript {
    const startAt = Date.now() - Math.floor(Math.random() * 60 * 60 * 1000);
    const duration = Math.floor(Math.random() * 30000) + 5000;

    return {
      id: `transcript_${batchIndex}_${transcriptIndex}_${randomUUID()}`,
      session_id: sessionId,
      start_at: startAt,
      end_at: startAt + duration,
      speaker: `Speaker ${transcriptIndex % 3 + 1}`,
      text: `Performance test transcript content ${batchIndex}-${transcriptIndex}. This is sample transcript text for performance testing.`,
      lang: 'en-US',
      created_at: Date.now(),
      sync_state: 'clean'
    };
  }

  /**
   * Generate performance-optimized summary
   */
  private generatePerformanceSummary(sessionId: string, batchIndex: number, summaryIndex: number): NewSummary {
    return {
      session_id: sessionId,
      generated_at: Date.now(),
      model: 'gpt-4',
      text: `Performance test summary ${batchIndex}-${summaryIndex}. This summary contains key points and insights from the performance testing session.`,
      tldr: `Perf summary ${batchIndex}-${summaryIndex}: key insights identified.`,
      bullet_json: JSON.stringify([
        `Point 1 from batch ${batchIndex}`,
        `Point 2 from summary ${summaryIndex}`,
        'Performance testing validation point'
      ]),
      action_json: JSON.stringify([
        `Action 1 for batch ${batchIndex}`,
        `Action 2 for summary ${summaryIndex}`
      ]),
      tokens_used: Math.floor(Math.random() * 500) + 100,
      updated_at: Date.now(),
      sync_state: 'clean'
    };
  }

  /**
   * Introduce data corruption for stress testing
   */
  private introduceDataCorruption(data: any): void {
    const corruptionRate = 0.01; // 1% corruption
    
    // Corrupt some user emails
    const usersToCorrupt = Math.floor(data.users.length * corruptionRate);
    for (let i = 0; i < usersToCorrupt; i++) {
      const user = data.users[Math.floor(Math.random() * data.users.length)];
      user.email = 'CORRUPTED_EMAIL_' + Math.random();
    }

    // Corrupt some session data
    const sessionsToCorrupt = Math.floor(data.sessions.length * corruptionRate);
    for (let i = 0; i < sessionsToCorrupt; i++) {
      const session = data.sessions[Math.floor(Math.random() * data.sessions.length)];
      session.ended_at = session.started_at - 1000; // Invalid: end before start
    }
  }

  /**
   * Introduce duplicate records
   */
  private introduceDuplicates(data: any): void {
    const duplicateRate = 0.005; // 0.5% duplicates
    
    // Duplicate some users
    const usersToDuplicate = Math.floor(data.users.length * duplicateRate);
    for (let i = 0; i < usersToDuplicate; i++) {
      const originalUser = data.users[Math.floor(Math.random() * data.users.length)];
      const duplicateUser = { ...originalUser, uid: randomUUID() }; // Same data, different ID
      data.users.push(duplicateUser);
    }

    // Duplicate some messages
    const messagesToDuplicate = Math.floor(data.messages.length * duplicateRate);
    for (let i = 0; i < messagesToDuplicate; i++) {
      const originalMessage = data.messages[Math.floor(Math.random() * data.messages.length)];
      const duplicateMessage = { ...originalMessage, id: randomUUID() }; // Same data, different ID
      data.messages.push(duplicateMessage);
    }
  }

  /**
   * Introduce data inconsistencies
   */
  private introduceInconsistencies(data: any): void {
    const inconsistencyRate = 0.02; // 2% inconsistencies
    
    // Create orphaned sessions (users that don't exist)
    const sessionsToOrphan = Math.floor(data.sessions.length * inconsistencyRate);
    for (let i = 0; i < sessionsToOrphan; i++) {
      const session = data.sessions[Math.floor(Math.random() * data.sessions.length)];
      session.uid = 'non_existent_user_' + randomUUID();
    }

    // Create messages for non-existent sessions
    const messagesToOrphan = Math.floor(data.messages.length * inconsistencyRate);
    for (let i = 0; i < messagesToOrphan; i++) {
      const message = data.messages[Math.floor(Math.random() * data.messages.length)];
      message.session_id = 'non_existent_session_' + randomUUID();
    }
  }

  /**
   * Check memory constraints during generation
   */
  private checkMemoryConstraints(): void {
    const currentMemory = this.getMemoryUsage();
    const memoryGrowth = currentMemory - this.baselineMemory;
    const elapsedTime = (performance.now() - this.startTime) / 1000; // seconds
    const growthRate = memoryGrowth / elapsedTime; // MB/second

    this.metrics.memory.peak = Math.max(this.metrics.memory.peak, currentMemory);
    this.metrics.memory.growth = memoryGrowth;

    if (currentMemory > this.config.maxMemoryUsage!) {
      throw new Error(`Memory usage (${currentMemory}MB) exceeded limit (${this.config.maxMemoryUsage}MB)`);
    }

    if (growthRate > this.config.memoryGrowthLimit!) {
      console.warn(`⚠️ Memory growth rate (${growthRate.toFixed(2)}MB/s) exceeds limit (${this.config.memoryGrowthLimit}MB/s)`);
    }
  }

  /**
   * Check time constraints during generation
   */
  private checkTimeConstraints(): void {
    const elapsedTime = (performance.now() - this.startTime) / 1000; // seconds
    
    if (elapsedTime > this.config.maxGenerationTime!) {
      throw new Error(`Generation time (${elapsedTime}s) exceeded limit (${this.config.maxGenerationTime}s)`);
    }
  }

  /**
   * Get current memory usage in MB
   */
  private getMemoryUsage(): number {
    const usage = process.memoryUsage();
    return Math.round(usage.heapUsed / 1024 / 1024 * 100) / 100;
  }

  /**
   * Finalize generation metrics
   */
  private finalizeGenerationMetrics(): void {
    this.metrics.generation.totalTime = performance.now() - this.startTime;
    this.metrics.generation.memoryUsed = this.getMemoryUsage() - this.baselineMemory;
    this.metrics.generation.recordsPerSecond = Math.round(
      (this.metrics.generation.recordsGenerated / this.metrics.generation.totalTime) * 1000
    );
    this.metrics.generation.avgBatchTime = 
      this.metrics.generation.batchTimes.reduce((a, b) => a + b, 0) / 
      this.metrics.generation.batchTimes.length;
  }

  /**
   * Generate concurrent operation test data
   */
  async generateConcurrentTestData(): Promise<{
    operations: Array<() => Promise<void>>;
    expectedResults: any;
    metrics: PerformanceMetrics;
  }> {
    const operations: Array<() => Promise<void>> = [];
    const expectedResults = {
      successfulOps: 0,
      failedOps: 0,
      averageLatency: 0,
      maxLatency: 0
    };

    // Create concurrent read operations
    for (let i = 0; i < this.config.concurrentOperations; i++) {
      operations.push(async () => {
        const start = performance.now();
        await this.simulateReadOperation();
        const latency = performance.now() - start;
        this.updateConcurrencyMetrics(latency, true);
      });
    }

    // Create concurrent write operations
    for (let i = 0; i < this.config.concurrentOperations; i++) {
      operations.push(async () => {
        const start = performance.now();
        await this.simulateWriteOperation();
        const latency = performance.now() - start;
        this.updateConcurrencyMetrics(latency, true);
      });
    }

    return { operations, expectedResults, metrics: this.metrics };
  }

  /**
   * Simulate read operation for concurrency testing
   */
  private async simulateReadOperation(): Promise<void> {
    // Simulate database read with realistic delay
    await new Promise(resolve => 
      setTimeout(resolve, Math.random() * 10 + 1) // 1-11ms
    );
  }

  /**
   * Simulate write operation for concurrency testing
   */
  private async simulateWriteOperation(): Promise<void> {
    // Simulate database write with realistic delay
    await new Promise(resolve => 
      setTimeout(resolve, Math.random() * 20 + 5) // 5-25ms
    );
  }

  /**
   * Update concurrency metrics
   */
  private updateConcurrencyMetrics(latency: number, success: boolean): void {
    if (success) {
      this.metrics.concurrency.avgResponseTime = 
        (this.metrics.concurrency.avgResponseTime + latency) / 2;
    } else {
      this.metrics.concurrency.errorRate++;
    }
  }

  /**
   * Clean up resources
   */
  async cleanup(): Promise<void> {
    // Terminate all worker threads
    await Promise.all(this.workers.map(worker => 
      new Promise<void>((resolve) => {
        worker.terminate().then(() => resolve());
      })
    ));
    
    this.workers = [];
    
    // Force garbage collection if available
    if (global.gc) {
      global.gc();
    }
  }

  /**
   * Get performance metrics
   */
  getMetrics(): PerformanceMetrics {
    return this.metrics;
  }

  /**
   * Export metrics for analysis
   */
  exportMetrics(): string {
    return JSON.stringify(this.metrics, null, 2);
  }
}

// Worker thread code
if (!isMainThread && workerData?.isWorker) {
  (async () => {
    try {
      const { recordCount, workerId, seed } = workerData;
      
      // Set seed for reproducible data in worker
      AdvancedTestDataGenerator.setSeed(seed);
      
      // Generate data using AdvancedTestDataGenerator
      const data = AdvancedTestDataGenerator.generatePerformanceData({
        recordCount,
        concurrentOperations: 1,
        operationType: 'write'
      });
      
      // Send result back to main thread
      parentPort?.postMessage(data);
    } catch (error) {
      parentPort?.postMessage({ error: error.message });
    }
  })();
}

/**
 * Memory stress test generator
 */
export class MemoryStressTestGenerator {
  /**
   * Generate data to test memory limits
   */
  static async generateMemoryStressData(targetMemoryMB: number): Promise<{
    data: any[];
    actualMemoryMB: number;
    objectCount: number;
  }> {
    const data: any[] = [];
    const startMemory = process.memoryUsage().heapUsed;
    let currentMemory = startMemory;
    let objectCount = 0;

    while ((currentMemory - startMemory) / 1024 / 1024 < targetMemoryMB) {
      // Generate large objects to consume memory
      const largeObject = {
        id: randomUUID(),
        data: 'X'.repeat(1024 * 10), // 10KB string
        timestamp: Date.now(),
        metadata: {
          batch: Math.floor(objectCount / 100),
          index: objectCount,
          random: Math.random().toString(36).repeat(100)
        }
      };
      
      data.push(largeObject);
      objectCount++;
      
      if (objectCount % 1000 === 0) {
        currentMemory = process.memoryUsage().heapUsed;
        console.log(`Memory stress: ${Math.round((currentMemory - startMemory) / 1024 / 1024)}MB, ${objectCount} objects`);
      }
    }

    const finalMemory = process.memoryUsage().heapUsed;
    const actualMemoryMB = (finalMemory - startMemory) / 1024 / 1024;

    return {
      data,
      actualMemoryMB,
      objectCount
    };
  }
}

/**
 * Query performance test generator
 */
export class QueryPerformanceTestGenerator {
  /**
   * Generate test data for various query patterns
   */
  static generateQueryTestData(): {
    simpleSelects: string[];
    complexJoins: string[];
    aggregations: string[];
    fullTextSearches: string[];
  } {
    return {
      simpleSelects: [
        'SELECT * FROM users WHERE status = "active"',
        'SELECT * FROM sessions WHERE session_type = "ask"',
        'SELECT * FROM teams WHERE created_at > ?',
        'SELECT uid, email FROM users WHERE team_id = ?'
      ],
      complexJoins: [
        `SELECT u.email, t.name, COUNT(s.id) as session_count 
         FROM users u 
         JOIN teams t ON u.team_id = t.id 
         LEFT JOIN sessions s ON u.uid = s.uid 
         GROUP BY u.uid, t.id`,
        `SELECT s.title, COUNT(m.id) as message_count, AVG(m.tokens) as avg_tokens
         FROM sessions s
         LEFT JOIN ai_messages m ON s.id = m.session_id
         WHERE s.started_at > ?
         GROUP BY s.id`,
        `SELECT t.name, COUNT(DISTINCT tm.user_id) as members, 
                COUNT(DISTINCT s.id) as sessions
         FROM teams t
         LEFT JOIN team_members tm ON t.id = tm.team_id
         LEFT JOIN sessions s ON tm.user_id = s.uid
         WHERE t.status = 'active'
         GROUP BY t.id`
      ],
      aggregations: [
        'SELECT COUNT(*) as total_users, AVG(created_at) as avg_creation FROM users',
        'SELECT session_type, COUNT(*) as count, AVG(ended_at - started_at) as avg_duration FROM sessions GROUP BY session_type',
        'SELECT DATE(created_at/1000, "unixepoch") as date, COUNT(*) as daily_sessions FROM sessions GROUP BY date',
        'SELECT role, COUNT(*) as count FROM users GROUP BY role ORDER BY count DESC'
      ],
      fullTextSearches: [
        'SELECT * FROM ai_messages WHERE content LIKE "%strategy%"',
        'SELECT * FROM transcripts WHERE text LIKE "%meeting%"',
        'SELECT * FROM summaries WHERE text LIKE "%action%" OR bullet_json LIKE "%action%"',
        'SELECT * FROM teams WHERE name LIKE "%engineering%" OR description LIKE "%engineering%"'
      ]
    };
  }
}

export { LargeDatasetGenerator, ExtendedPerformanceConfig, PerformanceMetrics };