# Output values for MindStream Glass AWS Infrastructure

# Networking Outputs
output "vpc_id" {
  description = "ID of the VPC"
  value       = module.networking.vpc_id
}

output "vpc_cidr_block" {
  description = "CIDR block of the VPC"
  value       = module.networking.vpc_cidr_block
}

output "public_subnet_ids" {
  description = "IDs of the public subnets"
  value       = module.networking.public_subnet_ids
}

output "private_subnet_ids" {
  description = "IDs of the private subnets"
  value       = module.networking.private_subnet_ids
}

output "database_subnet_ids" {
  description = "IDs of the database subnets"
  value       = module.networking.database_subnet_ids
}

# API Gateway Outputs
output "rest_api_url" {
  description = "REST API Gateway URL"
  value       = module.api_gateway.rest_api_url
}

output "websocket_api_url" {
  description = "WebSocket API Gateway URL"
  value       = module.api_gateway.websocket_api_url
}

output "api_key" {
  description = "API Key for external integrations"
  value       = module.api_gateway.api_key
  sensitive   = true
}

# Lambda Outputs
output "lambda_function_names" {
  description = "Names of all Lambda functions"
  value = {
    for k, v in module.lambda_functions.functions : k => v.function_name
  }
}

output "lambda_function_arns" {
  description = "ARNs of all Lambda functions"
  value = {
    for k, v in module.lambda_functions.functions : k => v.function_arn
  }
}

# Storage Outputs
output "cloudfront_domain_name" {
  description = "CloudFront distribution domain name"
  value       = module.storage.cloudfront_domain_name
}

output "cloudfront_distribution_id" {
  description = "CloudFront distribution ID"
  value       = module.storage.cloudfront_distribution_id
}

output "assets_bucket_name" {
  description = "Name of the assets S3 bucket"
  value       = module.storage.assets_bucket_name
}

output "uploads_bucket_name" {
  description = "Name of the uploads S3 bucket"
  value       = module.storage.uploads_bucket_name
}

# Caching Outputs
output "redis_endpoint" {
  description = "Redis cluster endpoint"
  value       = module.caching.redis_endpoint
  sensitive   = true
}

output "redis_port" {
  description = "Redis cluster port"
  value       = module.caching.redis_port
}

output "redis_auth_secret_arn" {
  description = "ARN of the Redis authentication secret"
  value       = module.caching.redis_auth_secret_arn
}

# ECS Outputs
output "ecs_cluster_name" {
  description = "ECS cluster name"
  value       = module.ecs.cluster_name
}

output "ecs_service_name" {
  description = "ECS service name"
  value       = module.ecs.service_name
}

output "durable_flow_queue_url" {
  description = "SQS queue URL for durable-flow tasks"
  value       = module.ecs.durable_flow_queue_url
}

# Load Balancer Outputs
output "load_balancer_dns_name" {
  description = "DNS name of the Application Load Balancer"
  value       = module.load_balancer.load_balancer_dns_name
}

output "load_balancer_zone_id" {
  description = "Zone ID of the Application Load Balancer"
  value       = module.load_balancer.load_balancer_zone_id
}

# DynamoDB Outputs
output "dynamodb_tables" {
  description = "DynamoDB table names and ARNs"
  value = {
    realtime_messages = {
      name = aws_dynamodb_table.realtime_messages.name
      arn  = aws_dynamodb_table.realtime_messages.arn
    }
    websocket_connections = {
      name = aws_dynamodb_table.websocket_connections.name
      arn  = aws_dynamodb_table.websocket_connections.arn
    }
    workflow_state = {
      name = aws_dynamodb_table.workflow_state.name
      arn  = aws_dynamodb_table.workflow_state.arn
    }
  }
}

# EventBridge Outputs
output "event_bus_name" {
  description = "EventBridge event bus name"
  value       = aws_cloudwatch_event_bus.main.name
}

output "event_bus_arn" {
  description = "EventBridge event bus ARN"
  value       = aws_cloudwatch_event_bus.main.arn
}

# Monitoring Outputs
output "sns_alerts_topic_arn" {
  description = "SNS topic ARN for alerts"
  value       = aws_sns_topic.alerts.arn
}

# Security Outputs
output "security_groups" {
  description = "Security group IDs for different components"
  value = {
    lambda = module.lambda_functions.security_group_id
    redis  = module.caching.security_group_id
    ecs    = module.ecs.security_group_id
    alb    = module.load_balancer.security_group_id
  }
}

# Cost Optimization Information
output "cost_optimization_summary" {
  description = "Summary of cost optimization features enabled"
  value = {
    environment                = var.environment
    spot_instances_enabled     = var.enable_spot_instances
    single_nat_gateway        = var.single_nat_gateway
    cloudfront_price_class     = var.cloudfront_price_class
    provisioned_concurrency    = local.current_config.lambda_provisioned_concurrency
    redis_node_type           = local.current_config.redis_node_type
    ecs_desired_count         = local.current_config.ecs_desired_count
  }
}

# Performance Configuration
output "performance_configuration" {
  description = "Performance-related configuration summary"
  value = {
    lambda_provisioned_concurrency = {
      for k, v in local.lambda_configs : k => v.provisioned_concurrency
    }
    redis_cluster_nodes = local.current_config.redis_num_cache_clusters
    ecs_max_capacity    = local.current_config.ecs_max_capacity
    api_rate_limits = {
      rate_limit  = var.api_throttle_rate_limit
      burst_limit = var.api_throttle_burst_limit
    }
    caching_enabled = var.enable_api_caching
  }
}

# Supabase Integration
output "supabase_integration" {
  description = "Supabase integration endpoints and configuration"
  value = {
    url         = var.supabase_url
    environment = var.environment
    # Note: Keys are not exposed for security
    configured  = var.supabase_url != "" && var.supabase_anon_key != "" && var.supabase_service_key != ""
  }
  sensitive = true
}

# durable-flow Configuration
output "durable_flow_configuration" {
  description = "durable-flow worker configuration"
  value = {
    image_name     = var.durable_flow_image
    queue_url      = module.ecs.durable_flow_queue_url
    cluster_name   = module.ecs.cluster_name
    service_name   = module.ecs.service_name
    desired_count  = local.environment_config[var.environment].ecs_desired_count
    max_capacity   = local.environment_config[var.environment].ecs_max_capacity
  }
}

# Environment-specific URLs for easy access
output "application_urls" {
  description = "Key application URLs for this environment"
  value = {
    rest_api      = module.api_gateway.rest_api_url
    websocket_api = module.api_gateway.websocket_api_url
    cdn           = "https://${module.storage.cloudfront_domain_name}"
    load_balancer = "http://${module.load_balancer.load_balancer_dns_name}"
  }
}

# Resource Summary
output "resource_summary" {
  description = "Summary of created resources"
  value = {
    vpc_id                    = module.networking.vpc_id
    lambda_functions_count    = length(local.lambda_configs)
    dynamodb_tables_count     = 3
    s3_buckets_count         = 3
    ecs_cluster_name         = module.ecs.cluster_name
    redis_cluster_id         = module.caching.replication_group_id
    cloudfront_distribution  = module.storage.cloudfront_distribution_id
    load_balancer_arn        = module.load_balancer.load_balancer_arn
  }
}

# Deployment Information
output "deployment_info" {
  description = "Deployment information and next steps"
  value = {
    environment    = var.environment
    region        = var.aws_region
    deployed_at   = timestamp()
    terraform_version = terraform.version
    next_steps = [
      "Deploy Lambda function code to the created functions",
      "Configure DNS records to point to CloudFront distribution: ${module.storage.cloudfront_domain_name}",
      "Update Supabase project with AWS resource endpoints",
      "Deploy durable-flow worker container image: ${var.durable_flow_image}",
      "Configure monitoring alerts and dashboards",
      "Test WebSocket connections at: ${module.api_gateway.websocket_api_url}",
      "Verify auto-scaling policies are working correctly"
    ]
  }
}