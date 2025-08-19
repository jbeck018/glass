// Integration Architecture Configuration
// Centralized configuration for the integration system

// TypeScript errors suppressed during migration
const ArchitectureConfig = {
    // AWS Service Configuration
    aws: {
        region: process.env.AWS_REGION || 'us-east-1',
        eventBridge: {
            busName: process.env.EVENTBRIDGE_BUS_NAME || 'mindstream-integrations',
            maxBatchSize: 10,
            maxRetries: 3
        },
        apiGateway: {
            stage: process.env.API_GATEWAY_STAGE || 'prod',
            throttling: {
                burstLimit: 5000,
                rateLimit: 2000
            }
        },
        ecs: {
            cluster: process.env.ECS_CLUSTER_NAME || 'mindstream-integrations',
            taskDefinition: 'integration-worker',
            minCapacity: 2,
            maxCapacity: 100,
            targetCpuUtilization: 70
        },
        dynamodb: {
            integrationStateTable: 'mindstream-integration-state',
            webhookDeliveryTable: 'mindstream-webhook-delivery',
            readCapacity: 5,
            writeCapacity: 5,
            billingMode: 'PAY_PER_REQUEST'
        },
        rds: {
            engine: 'aurora-mysql',
            instanceClass: 'db.r5.large',
            multiAz: true,
            backupRetention: 7
        },
        elasticache: {
            nodeType: 'cache.r6g.large',
            numCacheNodes: 3,
            engine: 'redis',
            engineVersion: '6.2'
        }
    },

    // Temporal Configuration
    temporal: {
        namespace: process.env.TEMPORAL_NAMESPACE || 'mindstream-integrations',
        taskQueue: 'integration-processing',
        workflowTimeout: '2h',
        activityTimeout: '10m',
        retryPolicy: {
            initialInterval: '1s',
            maximumInterval: '60s',
            backoffCoefficient: 2,
            maximumAttempts: 5
        }
    },

    // Rate Limiting Configuration
    rateLimiting: {
        defaultLimits: {
            api_calls_per_minute: 100,
            webhooks_per_minute: 1000,
            bulk_operations_per_hour: 10,
            concurrent_connections: 50
        },
        algorithms: {
            default: 'sliding_window',
            webhook: 'token_bucket',
            bulk: 'fixed_window'
        },
        redis: {
            keyPrefix: 'rate_limit:',
            ttl: 3600 // 1 hour
        }
    },

    // Caching Configuration
    caching: {
        levels: {
            l1: { // Application cache
                type: 'memory',
                maxSize: 1000,
                ttl: 300000 // 5 minutes
            },
            l2: { // Redis cache
                type: 'redis',
                ttl: 3600000, // 1 hour
                keyPrefix: 'cache:'
            },
            l3: { // CDN cache
                type: 'cloudfront',
                ttl: 86400000 // 24 hours
            }
        },
        strategies: {
            integration_config: 'l1+l2',
            webhook_data: 'l2',
            static_data: 'l1+l2+l3'
        }
    },

    // Performance Targets
    performance: {
        targets: {
            webhook_response_time: 100, // milliseconds
            api_response_time: 200, // milliseconds
            sync_throughput: 10000, // records per minute
            concurrent_users: 10000,
            uptime: 99.9 // percentage
        },
        monitoring: {
            metrics_retention: 90, // days
            log_retention: 30, // days
            alert_thresholds: {
                error_rate: 1, // percentage
                response_time_p95: 500, // milliseconds
                queue_depth: 1000 // messages
            }
        }
    },

    // Security Configuration
    security: {
        encryption: {
            algorithm: 'aes-256-gcm',
            keyRotation: 30 // days
        },
        authentication: {
            jwt: {
                issuer: 'mindstream.glass',
                audience: 'integration-api',
                expiresIn: '1h'
            },
            oauth: {
                timeout: 300000, // 5 minutes
                maxRetries: 3
            }
        },
        webhook: {
            signature_algorithms: ['sha256', 'sha1'],
            timestamp_tolerance: 300 // 5 minutes
        }
    },

    // Integration Provider Defaults
    providers: {
        defaults: {
            timeout: 30000, // 30 seconds
            retries: 3,
            backoff: 'exponential',
            circuit_breaker: {
                failure_threshold: 5,
                timeout: 60000,
                monitor_period: 10000
            }
        },
        categories: {
            crm: {
                sync_frequency: 900, // 15 minutes
                batch_size: 500,
                rate_limit: 200 // requests per minute
            },
            communication: {
                sync_frequency: 300, // 5 minutes
                batch_size: 1000,
                rate_limit: 1000 // requests per minute
            },
            productivity: {
                sync_frequency: 1800, // 30 minutes
                batch_size: 200,
                rate_limit: 100 // requests per minute
            }
        }
    },

    // Scaling Configuration
    scaling: {
        horizontal: {
            webhook_workers: {
                min: 2,
                max: 50,
                scale_up_threshold: 70, // CPU percentage
                scale_down_threshold: 30,
                scale_up_cooldown: 300, // seconds
                scale_down_cooldown: 600
            },
            sync_workers: {
                min: 1,
                max: 20,
                scale_up_threshold: 80,
                scale_down_threshold: 20,
                scale_up_cooldown: 600,
                scale_down_cooldown: 900
            }
        },
        vertical: {
            cpu_threshold: 80,
            memory_threshold: 85,
            auto_scaling: true
        }
    },

    // Cost Optimization
    costOptimization: {
        compute: {
            use_spot_instances: true,
            spot_instance_percentage: 70,
            reserved_instance_percentage: 20
        },
        storage: {
            lifecycle_policies: {
                hot_to_ia: 30, // days
                ia_to_glacier: 90,
                glacier_to_deep_archive: 365
            },
            compression: true,
            deduplication: true
        },
        network: {
            use_cloudfront: true,
            enable_compression: true,
            optimize_api_calls: true
        }
    },

    // Observability Configuration
    observability: {
        logging: {
            level: process.env.LOG_LEVEL || 'info',
            structured: true,
            format: 'json',
            destinations: ['console', 'cloudwatch']
        },
        metrics: {
            namespace: 'MindStream/Integrations',
            dimensions: ['integration_id', 'provider', 'environment'],
            custom_metrics: [
                'webhook_processing_time',
                'sync_success_rate',
                'api_call_latency',
                'queue_depth',
                'error_rate'
            ]
        },
        tracing: {
            enabled: true,
            sampling_rate: 0.1, // 10% sampling
            service_name: 'mindstream-integrations'
        },
        health_checks: {
            interval: 30, // seconds
            timeout: 5,
            endpoints: [
                '/health',
                '/ready',
                '/metrics'
            ]
        }
    },

    // Development and Testing
    development: {
        mock_providers: process.env.NODE_ENV === 'development',
        webhook_ngrok: process.env.NODE_ENV === 'development',
        debug_mode: process.env.DEBUG === 'true',
        test_data: {
            generate_sample_data: true,
            sample_size: 1000
        }
    }
};

// Environment-specific overrides
const EnvironmentConfig = {
    development: {
        aws: {
            dynamodb: {
                billingMode: 'PROVISIONED',
                readCapacity: 1,
                writeCapacity: 1
            }
        },
        performance: {
            targets: {
                concurrent_users: 100
            }
        },
        costOptimization: {
            compute: {
                use_spot_instances: false
            }
        }
    },
    
    staging: {
        aws: {
            ecs: {
                minCapacity: 1,
                maxCapacity: 10
            }
        },
        performance: {
            targets: {
                concurrent_users: 1000
            }
        }
    },
    
    production: {
        aws: {
            ecs: {
                minCapacity: 5,
                maxCapacity: 100
            },
            elasticache: {
                numCacheNodes: 6
            }
        },
        security: {
            encryption: {
                keyRotation: 7 // More frequent rotation in production
            }
        },
        observability: {
            tracing: {
                sampling_rate: 0.05 // Lower sampling in production
            }
        }
    }
};

/**
 * Get configuration for current environment
 * @param {string} environment - Environment name
 * @returns {object} Merged configuration
 */
function getConfig(environment = process.env.NODE_ENV || 'development') {
    const baseConfig = JSON.parse(JSON.stringify(ArchitectureConfig));
    const envConfig = EnvironmentConfig[environment] || {};
    
    return mergeDeep(baseConfig, envConfig);
}

/**
 * Deep merge configuration objects
 * @param {object} target - Target object
 * @param {object} source - Source object
 * @returns {object} Merged object
 */
function mergeDeep(target, source) {
    for (const key in source) {
        if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
            if (!target[key] || typeof target[key] !== 'object') {
                target[key] = {};
            }
            mergeDeep(target[key], source[key]);
        } else {
            target[key] = source[key];
        }
    }
    return target;
}

/**
 * Validate configuration
 * @param {object} config - Configuration to validate
 * @returns {object} Validation result
 */
function validateConfig(config: any): { valid: boolean; errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Required AWS services check
    if (!config.aws.region) {
        errors.push('AWS region is required');
    }

    // Performance targets validation
    if (config.performance.targets.webhook_response_time > 200) {
        warnings.push('Webhook response time target is above recommended 200ms');
    }

    // Cost optimization validation
    if (config.costOptimization.compute.spot_instance_percentage > 80) {
        warnings.push('High spot instance percentage may affect availability');
    }

    return {
        valid: errors.length === 0,
        errors,
        warnings
    };
}

module.exports = {
    ArchitectureConfig,
    EnvironmentConfig,
    getConfig,
    validateConfig,
    mergeDeep
};