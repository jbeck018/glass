# MindStream Glass AWS Infrastructure
# Optimized for sub-100ms performance and 10k+ concurrent users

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
    }
  }
}

# Data sources
data "aws_availability_zones" "available" {
  state = "available"
}

data "aws_caller_identity" "current" {}

# Local values for consistent naming
locals {
  name_prefix = "mindstream-${var.environment}"
  
  # Performance-optimized settings
  lambda_configs = {
    auth_service = {
      memory                     = 512
      timeout                   = 10
      provisioned_concurrency   = var.environment == "prod" ? 50 : 5
      reserved_concurrency      = var.environment == "prod" ? 100 : 10
    }
    websocket_handler = {
      memory                     = 1024
      timeout                   = 30
      provisioned_concurrency   = var.environment == "prod" ? 100 : 10
      reserved_concurrency      = var.environment == "prod" ? 200 : 20
    }
    ai_proxy = {
      memory                     = 2048
      timeout                   = 300
      provisioned_concurrency   = var.environment == "prod" ? 25 : 5
      reserved_concurrency      = var.environment == "prod" ? 50 : 10
    }
  }
}

# VPC for secure networking
module "vpc" {
  source = "./modules/vpc"
  
  name               = "${local.name_prefix}-vpc"
  cidr               = var.vpc_cidr
  availability_zones = slice(data.aws_availability_zones.available.names, 0, 3)
  
  # Enable VPC endpoints for performance
  enable_nat_gateway     = true
  enable_vpn_gateway     = false
  enable_vpc_endpoints   = true
  single_nat_gateway     = var.environment != "prod"
  
  tags = {
    Name = "${local.name_prefix}-vpc"
  }
}

# Aurora PostgreSQL Serverless v2 cluster
module "database" {
  source = "./modules/database"
  
  cluster_identifier = "${local.name_prefix}-aurora"
  engine             = "aurora-postgresql"
  engine_version     = "15.4"
  
  # Serverless v2 configuration for auto-scaling
  serverlessv2_scaling_configuration = {
    max_capacity = var.environment == "prod" ? 128 : 8
    min_capacity = 0.5
  }
  
  # Multi-AZ for production
  availability_zones = var.environment == "prod" ? slice(data.aws_availability_zones.available.names, 0, 3) : [data.aws_availability_zones.available.names[0]]
  
  # Performance optimizations
  backup_retention_period = var.environment == "prod" ? 7 : 1
  preferred_backup_window = "03:00-04:00"
  preferred_maintenance_window = "sun:04:00-sun:05:00"
  
  # Security
  vpc_id             = module.vpc.vpc_id
  subnet_ids         = module.vpc.private_subnet_ids
  allowed_cidr_blocks = [module.vpc.vpc_cidr_block]
  
  # Database configuration
  database_name = "mindstream"
  master_username = "mindstream_admin"
  
  # Performance monitoring
  performance_insights_enabled = true
  monitoring_interval = 15
  
  tags = {
    Name = "${local.name_prefix}-aurora-cluster"
  }
}

# DynamoDB tables for high-velocity data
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
  
  # Point-in-time recovery
  point_in_time_recovery {
    enabled = var.environment == "prod"
  }
  
  tags = {
    Name = "${local.name_prefix}-realtime-messages"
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
    Name = "${local.name_prefix}-websocket-connections"
  }
}

# ElastiCache Redis cluster for session state
resource "aws_elasticache_subnet_group" "main" {
  name       = "${local.name_prefix}-cache-subnet"
  subnet_ids = module.vpc.private_subnet_ids
  
  tags = {
    Name = "${local.name_prefix}-cache-subnet-group"
  }
}

resource "aws_elasticache_replication_group" "session_cache" {
  replication_group_id       = "${local.name_prefix}-sessions"
  description                = "Redis cluster for session management"
  
  # Performance optimized configuration
  node_type                  = var.environment == "prod" ? "cache.r6g.xlarge" : "cache.r6g.large"
  port                       = 6379
  parameter_group_name       = "default.redis7"
  engine_version            = "7.0"
  
  # Clustering for high availability
  num_cache_clusters         = var.environment == "prod" ? 3 : 2
  automatic_failover_enabled = true
  multi_az_enabled          = var.environment == "prod"
  
  # Security
  subnet_group_name = aws_elasticache_subnet_group.main.name
  security_group_ids = [aws_security_group.redis.id]
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
  
  # Backup
  snapshot_retention_limit = var.environment == "prod" ? 7 : 1
  snapshot_window         = "03:00-05:00"
  
  tags = {
    Name = "${local.name_prefix}-redis-cluster"
  }
}

# Cognito User Pool for authentication
resource "aws_cognito_user_pool" "main" {
  name = "${local.name_prefix}-users"
  
  # Password policy
  password_policy {
    minimum_length    = 8
    require_lowercase = true
    require_numbers   = true
    require_symbols   = false
    require_uppercase = true
  }
  
  # User attributes
  username_attributes = ["email"]
  
  # Email configuration
  email_configuration {
    email_sending_account = "COGNITO_DEFAULT"
  }
  
  # User pool add-ons
  user_pool_add_ons {
    advanced_security_mode = var.environment == "prod" ? "ENFORCED" : "OFF"
  }
  
  tags = {
    Name = "${local.name_prefix}-user-pool"
  }
}

resource "aws_cognito_user_pool_client" "main" {
  name         = "${local.name_prefix}-app-client"
  user_pool_id = aws_cognito_user_pool.main.id
  
  # Token validity
  access_token_validity  = 1  # 1 hour
  id_token_validity     = 1  # 1 hour  
  refresh_token_validity = 30 # 30 days
  
  token_validity_units {
    access_token  = "hours"
    id_token      = "hours"
    refresh_token = "days"
  }
  
  # OAuth configuration
  explicit_auth_flows = [
    "ADMIN_NO_SRP_AUTH",
    "USER_SRP_AUTH",
    "ALLOW_REFRESH_TOKEN_AUTH"
  ]
  
  # Prevent user existence errors
  prevent_user_existence_errors = "ENABLED"
}

# API Gateway for REST and WebSocket APIs
resource "aws_apigatewayv2_api" "websocket" {
  name                       = "${local.name_prefix}-websocket"
  protocol_type             = "WEBSOCKET"
  route_selection_expression = "$request.body.action"
  
  cors_configuration {
    allow_origins     = var.allowed_origins
    allow_methods     = ["*"]
    allow_headers     = ["*"]
    expose_headers    = ["*"]
    allow_credentials = true
    max_age          = 300
  }
  
  tags = {
    Name = "${local.name_prefix}-websocket-api"
  }
}

# Lambda functions for core services
module "lambda_functions" {
  source = "./modules/lambda"
  
  for_each = local.lambda_configs
  
  function_name = "${local.name_prefix}-${each.key}"
  
  # Performance configuration
  memory_size       = each.value.memory
  timeout          = each.value.timeout
  reserved_concurrent_executions = each.value.reserved_concurrency
  
  # Provisioned concurrency for consistent performance
  provisioned_concurrency_config = {
    provisioned_concurrent_executions = each.value.provisioned_concurrency
  }
  
  # Runtime and code
  runtime = "nodejs20.x"
  filename = "${path.module}/../src/lambda/${each.key}.zip"
  
  # Environment variables
  environment = {
    AURORA_CLUSTER_ARN     = module.database.cluster_arn
    AURORA_SECRET_ARN      = module.database.master_user_secret_arn
    DYNAMODB_MESSAGES_TABLE = aws_dynamodb_table.realtime_messages.name
    DYNAMODB_CONNECTIONS_TABLE = aws_dynamodb_table.websocket_connections.name
    REDIS_ENDPOINT         = aws_elasticache_replication_group.session_cache.configuration_endpoint_address
    COGNITO_USER_POOL_ID   = aws_cognito_user_pool.main.id
    ENVIRONMENT            = var.environment
    LOG_LEVEL             = var.environment == "prod" ? "INFO" : "DEBUG"
  }
  
  # VPC configuration for database access
  vpc_config = {
    subnet_ids         = module.vpc.private_subnet_ids
    security_group_ids = [aws_security_group.lambda.id]
  }
  
  # Permissions
  attach_policy_statements = [
    {
      effect = "Allow"
      actions = [
        "rds-data:BatchExecuteStatement",
        "rds-data:BeginTransaction",
        "rds-data:CommitTransaction",
        "rds-data:ExecuteStatement",
        "rds-data:RollbackTransaction"
      ]
      resources = [module.database.cluster_arn]
    },
    {
      effect = "Allow"
      actions = [
        "dynamodb:PutItem",
        "dynamodb:GetItem",
        "dynamodb:UpdateItem", 
        "dynamodb:DeleteItem",
        "dynamodb:Query",
        "dynamodb:Scan"
      ]
      resources = [
        aws_dynamodb_table.realtime_messages.arn,
        "${aws_dynamodb_table.realtime_messages.arn}/*",
        aws_dynamodb_table.websocket_connections.arn,
        "${aws_dynamodb_table.websocket_connections.arn}/*"
      ]
    },
    {
      effect = "Allow"
      actions = [
        "secretsmanager:GetSecretValue"
      ]
      resources = [module.database.master_user_secret_arn]
    }
  ]
  
  tags = {
    Name = "${local.name_prefix}-${each.key}"
  }
}

# Security groups
resource "aws_security_group" "lambda" {
  name_prefix = "${local.name_prefix}-lambda-"
  vpc_id      = module.vpc.vpc_id
  
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
  
  tags = {
    Name = "${local.name_prefix}-lambda-sg"
  }
}

resource "aws_security_group" "redis" {
  name_prefix = "${local.name_prefix}-redis-"
  vpc_id      = module.vpc.vpc_id
  
  ingress {
    from_port       = 6379
    to_port         = 6379
    protocol        = "tcp"
    security_groups = [aws_security_group.lambda.id]
  }
  
  tags = {
    Name = "${local.name_prefix}-redis-sg"
  }
}

# CloudFront distribution for global content delivery
resource "aws_cloudfront_distribution" "main" {
  origin {
    domain_name = "${aws_apigatewayv2_api.websocket.id}.execute-api.${var.aws_region}.amazonaws.com"
    origin_id   = "ApiGateway"
    
    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }
  
  enabled = true
  
  # Global edge locations
  price_class = var.environment == "prod" ? "PriceClass_All" : "PriceClass_100"
  
  default_cache_behavior {
    allowed_methods  = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
    cached_methods   = ["GET", "HEAD"]
    target_origin_id = "ApiGateway"
    
    forwarded_values {
      query_string = true
      headers      = ["Authorization", "CloudFront-Forwarded-Proto"]
      
      cookies {
        forward = "none"
      }
    }
    
    viewer_protocol_policy = "redirect-to-https"
    min_ttl                = 0
    default_ttl            = 300
    max_ttl                = 3600
    compress               = true
  }
  
  # Geographic restrictions
  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }
  
  viewer_certificate {
    cloudfront_default_certificate = true
  }
  
  tags = {
    Name = "${local.name_prefix}-cdn"
  }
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
  threshold           = "5000" # 5 seconds
  alarm_description   = "This metric monitors lambda duration"
  
  dimensions = {
    FunctionName = "${local.name_prefix}-${each.key}"
  }
  
  tags = {
    Name = "${local.name_prefix}-${each.key}-duration-alarm"
  }
}

# Outputs
output "api_gateway_websocket_url" {
  description = "WebSocket API Gateway URL"
  value       = "wss://${aws_apigatewayv2_api.websocket.id}.execute-api.${var.aws_region}.amazonaws.com/${var.environment}"
}

output "aurora_cluster_endpoint" {
  description = "Aurora cluster endpoint"
  value       = module.database.cluster_endpoint
  sensitive   = true
}

output "cognito_user_pool_id" {
  description = "Cognito User Pool ID"
  value       = aws_cognito_user_pool.main.id
}

output "cognito_client_id" {
  description = "Cognito Client ID"
  value       = aws_cognito_user_pool_client.main.id
}

output "cloudfront_domain_name" {
  description = "CloudFront distribution domain name"
  value       = aws_cloudfront_distribution.main.domain_name
}

output "redis_endpoint" {
  description = "Redis cluster endpoint"
  value       = aws_elasticache_replication_group.session_cache.configuration_endpoint_address
  sensitive   = true
}