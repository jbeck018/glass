# MindStream Glass AWS Infrastructure
# Optimized for sub-100ms performance and 10k+ concurrent users
# Integrates with Supabase and uses durable-flow for workflow orchestration

terraform {
  required_version = ">= 1.5"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.4"
    }
  }
  
  backend "s3" {
    bucket         = "mindstream-terraform-state"
    key            = "infrastructure/terraform.tfstate"
    region         = "us-east-1"
    encrypt        = true
    dynamodb_table = "mindstream-terraform-locks"
  }
}

provider "aws" {
  region = var.aws_region
  
  default_tags {
    tags = {
      Project     = "MindStream Glass"
      Environment = var.environment
      ManagedBy   = "Terraform"
      CostCenter  = "Engineering"
      Owner       = "Platform Team"
      Application = "mindstream-glass"
    }
  }
}

# Data sources
data "aws_availability_zones" "available" {
  state = "available"
}

data "aws_caller_identity" "current" {}

data "aws_region" "current" {}

# Local values for consistent naming and configuration
locals {
  name_prefix = "mindstream-${var.environment}"
  
  # Performance-optimized Lambda configurations
  lambda_configs = {
    auth_service = {
      memory                     = 512
      timeout                   = 10
      provisioned_concurrency   = var.environment == "prod" ? 50 : 5
      reserved_concurrency      = var.environment == "prod" ? 100 : 10
      runtime                   = "nodejs20.x"
    }
    websocket_handler = {
      memory                     = 1024
      timeout                   = 30
      provisioned_concurrency   = var.environment == "prod" ? 100 : 10
      reserved_concurrency      = var.environment == "prod" ? 200 : 20
      runtime                   = "nodejs20.x"
    }
    ai_proxy = {
      memory                     = 2048
      timeout                   = 300
      provisioned_concurrency   = var.environment == "prod" ? 25 : 5
      reserved_concurrency      = var.environment == "prod" ? 50 : 10
      runtime                   = "nodejs20.x"
    }
    realtime_processor = {
      memory                     = 1024
      timeout                   = 60
      provisioned_concurrency   = var.environment == "prod" ? 20 : 5
      reserved_concurrency      = var.environment == "prod" ? 40 : 10
      runtime                   = "nodejs20.x"
    }
    workflow_trigger = {
      memory                     = 512
      timeout                   = 30
      provisioned_concurrency   = var.environment == "prod" ? 10 : 2
      reserved_concurrency      = var.environment == "prod" ? 20 : 5
      runtime                   = "nodejs20.x"
    }
  }
  
  # Environment-specific configurations
  environment_config = {
    dev = {
      redis_node_type           = "cache.r6g.large"
      redis_num_cache_clusters  = 1
      ecs_desired_count         = 1
      ecs_max_capacity          = 3
      enable_multi_az          = false
    }
    staging = {
      redis_node_type           = "cache.r6g.xlarge"
      redis_num_cache_clusters  = 2
      ecs_desired_count         = 2
      ecs_max_capacity          = 6
      enable_multi_az          = true
    }
    prod = {
      redis_node_type           = "cache.r6g.2xlarge"
      redis_num_cache_clusters  = 3
      ecs_desired_count         = 3
      ecs_max_capacity          = 20
      enable_multi_az          = true
    }
  }
}

# Networking infrastructure
module "networking" {
  source = "./modules/networking"
  
  name_prefix        = local.name_prefix
  vpc_cidr          = var.vpc_cidr
  availability_zones = slice(data.aws_availability_zones.available.names, 0, 3)
  
  # Performance and cost optimization
  enable_nat_gateway   = true
  enable_vpc_endpoints = true
  single_nat_gateway   = var.environment != "prod"
  
  # Security
  enable_flow_logs = var.environment == "prod"
  
  environment = var.environment
}

# Note: Database is handled by external Supabase instance
# Connection details provided via environment variables

# DynamoDB tables for high-velocity data and workflow state
resource "aws_dynamodb_table" "realtime_messages" {
  name           = "${local.name_prefix}-realtime-messages"
  billing_mode   = "ON_DEMAND"
  hash_key       = "room_id"
  range_key      = "timestamp"
  
  # Stream for real-time processing
  stream_enabled   = true
  stream_view_type = "NEW_AND_OLD_IMAGES"
  
  attribute {
    name = "room_id"
    type = "S"
  }
  
  attribute {
    name = "timestamp"
    type = "N"
  }
  
  attribute {
    name = "user_id"
    type = "S"
  }
  
  # GSI for user-based queries
  global_secondary_index {
    name            = "user-timestamp-index"
    hash_key        = "user_id"
    range_key       = "timestamp"
    projection_type = "ALL"
  }
  
  # TTL for automatic cleanup
  ttl {
    attribute_name = "expires_at"
    enabled        = true
  }
  
  # Point-in-time recovery for production
  point_in_time_recovery {
    enabled = var.environment == "prod"
  }
  
  tags = {
    Name        = "${local.name_prefix}-realtime-messages"
    Application = "real-time-messaging"
  }
}

resource "aws_dynamodb_table" "websocket_connections" {
  name         = "${local.name_prefix}-websocket-connections"
  billing_mode = "ON_DEMAND"
  hash_key     = "connection_id"
  
  attribute {
    name = "connection_id"
    type = "S"
  }
  
  attribute {
    name = "user_id"
    type = "S"
  }
  
  attribute {
    name = "team_id"
    type = "S"
  }
  
  # GSI for user-based lookups
  global_secondary_index {
    name            = "user-id-index"
    hash_key        = "user_id"
    projection_type = "ALL"
  }
  
  # GSI for team-based lookups
  global_secondary_index {
    name            = "team-id-index"
    hash_key        = "team_id"
    projection_type = "ALL"
  }
  
  # TTL for connection cleanup
  ttl {
    attribute_name = "expires_at"
    enabled        = true
  }
  
  tags = {
    Name        = "${local.name_prefix}-websocket-connections"
    Application = "websocket-management"
  }
}

# DynamoDB table for durable-flow workflow state
resource "aws_dynamodb_table" "workflow_state" {
  name         = "${local.name_prefix}-workflow-state"
  billing_mode = "ON_DEMAND"
  hash_key     = "workflow_id"
  range_key    = "step_id"
  
  attribute {
    name = "workflow_id"
    type = "S"
  }
  
  attribute {
    name = "step_id"
    type = "S"
  }
  
  attribute {
    name = "status"
    type = "S"
  }
  
  attribute {
    name = "created_at"
    type = "N"
  }
  
  # GSI for status-based queries
  global_secondary_index {
    name            = "status-created-index"
    hash_key        = "status"
    range_key       = "created_at"
    projection_type = "ALL"
  }
  
  # TTL for workflow cleanup (30 days)
  ttl {
    attribute_name = "expires_at"
    enabled        = true
  }
  
  # Point-in-time recovery for production
  point_in_time_recovery {
    enabled = var.environment == "prod"
  }
  
  tags = {
    Name        = "${local.name_prefix}-workflow-state"
    Application = "durable-flow"
  }
}

# ElastiCache Redis cluster for high-performance caching
module "caching" {
  source = "./modules/caching"
  
  name_prefix   = local.name_prefix
  environment   = var.environment
  vpc_id        = module.networking.vpc_id
  subnet_ids    = module.networking.private_subnet_ids
  
  # Performance configuration
  node_type           = local.environment_config[var.environment].redis_node_type
  num_cache_clusters  = local.environment_config[var.environment].redis_num_cache_clusters
  
  # High availability
  multi_az_enabled = local.environment_config[var.environment].enable_multi_az
  
  # Security
  allowed_security_groups = [module.lambda_functions.security_group_id, module.ecs.security_group_id]
}

# Note: Authentication handled by Supabase Auth
# AWS Cognito not used in this architecture

# API Gateway with WebSocket support and rate limiting
module "api_gateway" {
  source = "./modules/api-gateway"
  
  name_prefix       = local.name_prefix
  environment       = var.environment
  allowed_origins   = var.allowed_origins
  
  # Lambda function integrations
  lambda_functions = {
    auth_service      = module.lambda_functions.functions["auth_service"]
    websocket_handler = module.lambda_functions.functions["websocket_handler"]
    ai_proxy         = module.lambda_functions.functions["ai_proxy"]
    realtime_processor = module.lambda_functions.functions["realtime_processor"]
  }
  
  # Rate limiting configuration
  throttle_rate_limit   = var.environment == "prod" ? 10000 : 1000
  throttle_burst_limit  = var.environment == "prod" ? 5000 : 500
  
  # Enable caching for performance
  enable_caching = var.environment != "dev"
  
  # X-Ray tracing
  enable_tracing = var.enable_x_ray_tracing
}

# Lambda functions for core services
module "lambda_functions" {
  source = "./modules/lambda"
  
  name_prefix   = local.name_prefix
  environment   = var.environment
  functions     = local.lambda_configs
  
  # VPC configuration
  vpc_id     = module.networking.vpc_id
  subnet_ids = module.networking.private_subnet_ids
  
  # Environment variables for all functions
  common_environment_variables = {
    # Supabase configuration
    SUPABASE_URL          = var.supabase_url
    SUPABASE_ANON_KEY     = var.supabase_anon_key
    SUPABASE_SERVICE_KEY  = var.supabase_service_key
    
    # AWS resources
    DYNAMODB_MESSAGES_TABLE    = aws_dynamodb_table.realtime_messages.name
    DYNAMODB_CONNECTIONS_TABLE = aws_dynamodb_table.websocket_connections.name
    DYNAMODB_WORKFLOW_TABLE    = aws_dynamodb_table.workflow_state.name
    REDIS_ENDPOINT            = module.caching.redis_endpoint
    
    # S3 buckets
    ASSETS_BUCKET    = module.storage.assets_bucket_name
    UPLOADS_BUCKET   = module.storage.uploads_bucket_name
    
    # EventBridge
    EVENT_BUS_NAME = aws_cloudwatch_event_bus.main.name
    
    # Configuration
    ENVIRONMENT = var.environment
    LOG_LEVEL   = var.environment == "prod" ? "INFO" : "DEBUG"
    AWS_REGION  = data.aws_region.current.name
    
    # durable-flow configuration
    DURABLE_FLOW_QUEUE_URL = module.ecs.durable_flow_queue_url
  }
  
  # DynamoDB permissions
  dynamodb_table_arns = [
    aws_dynamodb_table.realtime_messages.arn,
    aws_dynamodb_table.websocket_connections.arn,
    aws_dynamodb_table.workflow_state.arn
  ]
  
  # S3 permissions
  s3_bucket_arns = [
    module.storage.assets_bucket_arn,
    module.storage.uploads_bucket_arn
  ]
  
  # ElastiCache security group access
  redis_security_group_id = module.caching.security_group_id
  
  # EventBridge permissions
  event_bus_arn = aws_cloudwatch_event_bus.main.arn
  
  # X-Ray tracing
  enable_tracing = var.enable_x_ray_tracing
}

# S3 buckets and CloudFront distribution
module "storage" {
  source = "./modules/storage"
  
  name_prefix = local.name_prefix
  environment = var.environment
  
  # CloudFront configuration
  cloudfront_price_class = var.environment == "prod" ? "PriceClass_All" : "PriceClass_100"
  
  # Origin configuration for API Gateway
  api_gateway_domain = module.api_gateway.api_domain_name
  
  # Security
  enable_waf = var.environment == "prod"
}

# ECS Fargate for durable-flow workers
module "ecs" {
  source = "./modules/ecs"
  
  name_prefix = local.name_prefix
  environment = var.environment
  
  # VPC configuration
  vpc_id     = module.networking.vpc_id
  subnet_ids = module.networking.private_subnet_ids
  
  # Auto-scaling configuration
  desired_count = local.environment_config[var.environment].ecs_desired_count
  max_capacity  = local.environment_config[var.environment].ecs_max_capacity
  
  # Container configuration
  durable_flow_image = var.durable_flow_image
  cpu_units         = var.environment == "prod" ? 1024 : 512
  memory_units      = var.environment == "prod" ? 2048 : 1024
  
  # Environment variables
  environment_variables = {
    SUPABASE_URL         = var.supabase_url
    SUPABASE_SERVICE_KEY = var.supabase_service_key
    REDIS_ENDPOINT       = module.caching.redis_endpoint
    DYNAMODB_TABLE       = aws_dynamodb_table.workflow_state.name
    EVENT_BUS_NAME       = aws_cloudwatch_event_bus.main.name
    LOG_LEVEL           = var.environment == "prod" ? "INFO" : "DEBUG"
  }
  
  # Security
  enable_execute_command = var.environment != "prod"
  
  # Integration with other services
  redis_security_group_id = module.caching.security_group_id
  lambda_security_group_id = module.lambda_functions.security_group_id
  
  # Cost optimization
  enable_spot_instances = var.enable_spot_instances && var.environment != "prod"
}

# EventBridge for event-driven architecture
resource "aws_cloudwatch_event_bus" "main" {
  name = "${local.name_prefix}-events"
  
  tags = {
    Name        = "${local.name_prefix}-event-bus"
    Application = "event-driven-architecture"
  }
}

# EventBridge rules for workflow triggers
resource "aws_cloudwatch_event_rule" "workflow_trigger" {
  name           = "${local.name_prefix}-workflow-trigger"
  description    = "Trigger durable-flow workflows"
  event_bus_name = aws_cloudwatch_event_bus.main.name
  
  event_pattern = jsonencode({
    source      = ["mindstream.glass"]
    detail-type = ["Workflow Trigger"]
  })
  
  tags = {
    Name        = "${local.name_prefix}-workflow-rule"
    Application = "durable-flow"
  }
}

resource "aws_cloudwatch_event_target" "workflow_lambda" {
  rule           = aws_cloudwatch_event_rule.workflow_trigger.name
  event_bus_name = aws_cloudwatch_event_bus.main.name
  target_id      = "WorkflowTriggerLambda"
  arn            = module.lambda_functions.functions["workflow_trigger"].function_arn
}

# Application Load Balancer for ECS
module "load_balancer" {
  source = "./modules/load-balancer"
  
  name_prefix = local.name_prefix
  environment = var.environment
  
  vpc_id              = module.networking.vpc_id
  public_subnet_ids   = module.networking.public_subnet_ids
  private_subnet_ids  = module.networking.private_subnet_ids
  
  # Target groups for ECS services
  ecs_service_name = module.ecs.service_name
  
  # SSL configuration
  certificate_arn = var.ssl_certificate_arn
  
  # Security
  enable_waf = var.environment == "prod"
}

# CloudWatch monitoring and alarms
resource "aws_cloudwatch_metric_alarm" "lambda_duration" {
  for_each = local.lambda_configs
  
  alarm_name          = "${local.name_prefix}-${each.key}-duration"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = "2"
  metric_name         = "Duration"
  namespace           = "AWS/Lambda"
  period              = "60"
  statistic           = "Average"
  threshold           = each.value.timeout * 0.8 * 1000 # 80% of timeout in ms
  alarm_description   = "Lambda duration exceeding 80% of timeout"
  
  dimensions = {
    FunctionName = "${local.name_prefix}-${each.key}"
  }
  
  alarm_actions = [aws_sns_topic.alerts.arn]
  
  tags = {
    Name        = "${local.name_prefix}-${each.key}-duration-alarm"
    Application = "monitoring"
  }
}

resource "aws_cloudwatch_metric_alarm" "lambda_errors" {
  for_each = local.lambda_configs
  
  alarm_name          = "${local.name_prefix}-${each.key}-errors"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = "2"
  metric_name         = "Errors"
  namespace           = "AWS/Lambda"
  period              = "300"
  statistic           = "Sum"
  threshold           = "10"
  alarm_description   = "Lambda function errors"
  
  dimensions = {
    FunctionName = "${local.name_prefix}-${each.key}"
  }
  
  alarm_actions = [aws_sns_topic.alerts.arn]
  
  tags = {
    Name        = "${local.name_prefix}-${each.key}-errors-alarm"
    Application = "monitoring"
  }
}

# SNS topic for alerts
resource "aws_sns_topic" "alerts" {
  name = "${local.name_prefix}-alerts"
  
  tags = {
    Name        = "${local.name_prefix}-alerts"
    Application = "monitoring"
  }
}

resource "aws_sns_topic_subscription" "email_alerts" {
  count     = var.alert_email != "" ? 1 : 0
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}