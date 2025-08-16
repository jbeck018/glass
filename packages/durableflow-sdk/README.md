# @durableflow/sdk

A TypeScript-first workflow orchestration SDK that replaces Temporal for the MindStream platform. Provides robust workflow and activity execution with enterprise-grade reliability, retry policies, and monitoring.

## Features

- **Type-safe workflow and activity definitions**
- **Built-in retry policies and error handling**
- **Client connection pooling and management**
- **Workflow lifecycle management (start, signal, query, cancel, terminate)**
- **Activity execution with heartbeat support**
- **Production-ready monitoring and metrics**
- **Comprehensive error handling with typed exceptions**

## Installation

```bash
npm install @durableflow/sdk
```

## Quick Start

### Creating a Client

```typescript
import { createClient, DurationUtils } from '@durableflow/sdk';

const client = createClient({
  hostPort: 'localhost:7233',
  namespace: 'mindstream-dev',
  retryPolicy: {
    maxAttempts: 3,
    initialInterval: DurationUtils.fromSeconds(1),
    maxInterval: DurationUtils.fromMinutes(1),
    backoffCoefficient: 2.0,
    nonRetryableErrorTypes: ['ValidationError']
  }
});
```

### Starting a Workflow

```typescript
const result = await client.workflow.startWorkflowExecution(
  'MyWorkflowType',
  { input: 'data' },
  {
    workflowExecutionId: { value: 'unique-workflow-id' },
    timeoutConfig: {
      scheduleToCloseTimeout: DurationUtils.fromMinutes(10)
    }
  }
);

console.log('Workflow started:', result.workflowExecutionId.value);
```

### Registering Activities

```typescript
import { ActivityRegistry } from '@durableflow/sdk';

const registry = ActivityRegistry.getInstance();

registry.getClient().registerActivity(
  'MyActivityType',
  async (input: any, context) => {
    // Send heartbeat
    context.heartbeat({ progress: 50 });
    
    // Check for cancellation
    if (context.isCancelled()) {
      throw new Error('Activity cancelled');
    }
    
    return { result: 'success' };
  },
  {
    scheduleToCloseTimeout: DurationUtils.fromMinutes(5),
    heartbeatTimeout: DurationUtils.fromSeconds(30)
  }
);
```

### Querying Workflows

```typescript
const result = await client.workflow.queryWorkflowExecution(
  { value: 'workflow-id' },
  'getStatus'
);
```

### Sending Signals

```typescript
await client.workflow.signalWorkflowExecution(
  { value: 'workflow-id' },
  'updateConfiguration',
  { newConfig: 'value' }
);
```

## API Reference

### Client

- `createClient(config)` - Create a new client instance
- `createDefaultClient(overrides?)` - Create client with default configuration
- `getSharedClient(config, poolKey?)` - Get pooled client instance

### Workflow Operations

- `startWorkflowExecution(type, input, options?)` - Start new workflow
- `signalWorkflowExecution(id, signal, input?)` - Send signal to workflow
- `queryWorkflowExecution(id, query, input?)` - Query workflow state
- `cancelWorkflowExecution(id, reason?)` - Cancel workflow
- `terminateWorkflowExecution(id, reason?)` - Terminate workflow
- `describeWorkflowExecution(id)` - Get workflow details
- `getWorkflowResult(id, timeout?)` - Wait for workflow completion

### Activity Operations

- `registerActivity(type, implementation, options?)` - Register activity
- `executeActivity(type, input, options?)` - Execute activity
- `heartbeat(details?)` - Send activity heartbeat
- `isCancelled()` - Check if activity is cancelled

### Utilities

- `DurationUtils` - Duration creation and manipulation
- `IdUtils` - ID generation and validation
- `RetryUtils` - Retry policy helpers
- `ValidationUtils` - Configuration validation

## Error Handling

The SDK provides comprehensive error types:

```typescript
import { 
  WorkflowError, 
  WorkflowNotFoundError,
  ActivityError,
  ActivityTimeoutError,
  ValidationError,
  ConnectionError 
} from '@durableflow/sdk';

try {
  await client.workflow.startWorkflowExecution('MyWorkflow', {});
} catch (error) {
  if (error instanceof WorkflowAlreadyExistsError) {
    console.log('Workflow already running');
  } else if (error instanceof ValidationError) {
    console.log('Invalid configuration:', error.message);
  } else {
    console.log('Unexpected error:', error);
  }
}
```

## Configuration

### Client Configuration

```typescript
interface ClientConfig {
  hostPort: string;           // Server address
  namespace: string;          // Workflow namespace
  credentials?: {             // Authentication
    type: 'none' | 'tls' | 'mtls';
    cert?: string;
    key?: string;
    ca?: string;
  };
  retryPolicy?: RetryPolicy;  // Connection retry policy
  timeout?: Duration;         // Connection timeout
}
```

### Workflow Options

```typescript
interface WorkflowOptions {
  workflowExecutionId?: WorkflowExecutionId;
  timeoutConfig?: {
    scheduleToCloseTimeout?: Duration;
    scheduleToStartTimeout?: Duration;
    startToCloseTimeout?: Duration;
  };
  retryPolicy?: RetryPolicy;
  memo?: Record<string, any>;
  searchAttributes?: Record<string, any>;
}
```

### Activity Options

```typescript
interface ActivityOptions {
  scheduleToCloseTimeout?: Duration;
  scheduleToStartTimeout?: Duration;
  startToCloseTimeout?: Duration;
  heartbeatTimeout?: Duration;
  retryPolicy?: RetryPolicy;
}
```

## Development

This package is part of the MindStream Glass monorepo and serves as a replacement for Temporal in the MindStream architecture.

### Building

```bash
npm run build
```

### Development Mode

```bash
npm run dev
```

## License

GPL-3.0