# Variables for MindStream Glass AWS Infrastructure

variable "aws_region" {
  description = "AWS region for deployment"
  type        = string
  default     = "us-east-1"
  
  validation {
    condition = contains([
      "us-east-1", "us-west-2", "eu-west-1", 
      "ap-southeast-1", "ap-northeast-1"
    ], var.aws_region)
    error_message = "AWS region must be one of the supported regions for optimal performance."
  }
}

variable "environment" {
  description = "Deployment environment"
  type        = string
  default     = "dev"
  
  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "Environment must be dev, staging, or prod."
  }
}

variable "vpc_cidr" {
  description = "CIDR block for VPC"
  type        = string
  default     = "10.0.0.0/16"
  
  validation {
    condition     = can(cidrhost(var.vpc_cidr, 0))
    error_message = "VPC CIDR must be a valid IPv4 CIDR block."
  }
}

# Supabase Configuration
variable "supabase_url" {
  description = "Supabase project URL"
  type        = string
  sensitive   = true
}

variable "supabase_anon_key" {
  description = "Supabase anonymous key for client-side access"
  type        = string
  sensitive   = true
}

variable "supabase_service_key" {
  description = "Supabase service role key for server-side access"
  type        = string
  sensitive   = true
}

# durable-flow Configuration
variable "durable_flow_image" {
  description = "Docker image for durable-flow workers"
  type        = string
  default     = "durableflow/worker:latest"
}

variable "durable_flow_queue_name" {
  description = "Name of the SQS queue for durable-flow tasks"
  type        = string
  default     = "durable-flow-tasks"
}

# Application Configuration
variable "allowed_origins" {
  description = "Allowed CORS origins for API Gateway"
  type        = list(string)
  default = [
    "http://localhost:3000",
    "http://localhost:8080", 
    "https://mindstream.glass",
    "https://app.mindstream.glass"
  ]
}

variable "ssl_certificate_arn" {
  description = "ARN of SSL certificate for load balancer"
  type        = string
  default     = ""
}

# Performance Configuration
variable "lambda_provisioned_concurrency" {
  description = "Provisioned concurrency settings per Lambda function"
  type = object({
    auth_service      = number
    websocket_handler = number
    ai_proxy         = number
    realtime_processor = number
    workflow_trigger  = number
  })
  default = {
    auth_service      = 10
    websocket_handler = 20
    ai_proxy         = 5
    realtime_processor = 10
    workflow_trigger  = 5
  }
}

variable "redis_node_type" {
  description = "ElastiCache Redis node type"
  type        = string
  default     = "cache.r6g.large"
  
  validation {
    condition = contains([
      "cache.r6g.large", "cache.r6g.xlarge", "cache.r6g.2xlarge",
      "cache.r6g.4xlarge", "cache.r7g.large", "cache.r7g.xlarge"
    ], var.redis_node_type)
    error_message = "Redis node type must be a valid memory-optimized instance type."
  }
}

variable "ecs_cpu_units" {
  description = "CPU units for ECS tasks (1024 = 1 vCPU)"
  type        = number
  default     = 512
  
  validation {
    condition = contains([
      256, 512, 1024, 2048, 4096
    ], var.ecs_cpu_units)
    error_message = "CPU units must be a valid Fargate CPU configuration."
  }
}

variable "ecs_memory_units" {
  description = "Memory units for ECS tasks (in MB)"
  type        = number
  default     = 1024
  
  validation {
    condition     = var.ecs_memory_units >= 512 && var.ecs_memory_units <= 30720
    error_message = "Memory units must be between 512 MB and 30 GB."
  }
}

# Security Configuration
variable "enable_waf" {
  description = "Enable AWS WAF for API Gateway and Load Balancer"
  type        = bool
  default     = true
}

variable "enable_x_ray_tracing" {
  description = "Enable AWS X-Ray tracing for performance monitoring"
  type        = bool
  default     = true
}

variable "lambda_log_retention_days" {
  description = "CloudWatch log retention period for Lambda functions"
  type        = number
  default     = 14
  
  validation {
    condition = contains([
      1, 3, 5, 7, 14, 30, 60, 90, 120, 150, 180, 365, 400, 545, 731, 1827, 3653
    ], var.lambda_log_retention_days)
    error_message = "Log retention days must be a valid CloudWatch retention period."
  }
}

# Cost Optimization
variable "enable_spot_instances" {
  description = "Use spot instances where applicable for cost savings"
  type        = bool
  default     = false
}

variable "cloudfront_price_class" {
  description = "CloudFront price class for edge location coverage"
  type        = string
  default     = "PriceClass_100"
  
  validation {
    condition = contains([
      "PriceClass_All", "PriceClass_200", "PriceClass_100"
    ], var.cloudfront_price_class)
    error_message = "CloudFront price class must be PriceClass_All, PriceClass_200, or PriceClass_100."
  }
}

variable "single_nat_gateway" {
  description = "Use single NAT gateway for cost optimization (not recommended for prod)"
  type        = bool
  default     = true
}

# Monitoring and Alerting
variable "alert_email" {
  description = "Email address for critical alerts"
  type        = string
  default     = "alerts@mindstream.glass"
  
  validation {
    condition     = can(regex("^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$", var.alert_email))
    error_message = "Alert email must be a valid email address."
  }
}

variable "slack_webhook_url" {
  description = "Slack webhook URL for alerts (optional)"
  type        = string
  default     = ""
  sensitive   = true
}

# Feature Flags
variable "enable_api_caching" {
  description = "Enable API Gateway caching"
  type        = bool
  default     = true
}

variable "enable_enhanced_monitoring" {
  description = "Enable enhanced monitoring for all services"
  type        = bool
  default     = true
}

variable "enable_deletion_protection" {
  description = "Enable deletion protection for critical resources"
  type        = bool
  default     = true
}

# External AI Provider Configuration
variable "ai_provider_endpoints" {
  description = "External AI provider endpoints configuration"
  type = object({
    openai_base_url    = string
    anthropic_base_url = string
    gemini_base_url    = string
  })
  default = {
    openai_base_url    = "https://api.openai.com"
    anthropic_base_url = "https://api.anthropic.com"
    gemini_base_url    = "https://generativelanguage.googleapis.com"
  }
}

# Rate Limiting Configuration
variable "api_throttle_rate_limit" {
  description = "API Gateway throttle rate limit (requests per second)"
  type        = number
  default     = 1000
}

variable "api_throttle_burst_limit" {
  description = "API Gateway throttle burst limit"
  type        = number
  default     = 2000
}

# Backup Configuration
variable "backup_retention_days" {
  description = "Number of days to retain backups"
  type        = number
  default     = 7
  
  validation {
    condition     = var.backup_retention_days >= 1 && var.backup_retention_days <= 35
    error_message = "Backup retention must be between 1 and 35 days."
  }
}

# Auto-scaling Configuration
variable "ecs_min_capacity" {
  description = "Minimum number of ECS tasks"
  type        = number
  default     = 1
}

variable "ecs_max_capacity" {
  description = "Maximum number of ECS tasks"
  type        = number
  default     = 10
}

variable "ecs_target_cpu_utilization" {
  description = "Target CPU utilization for ECS auto-scaling"
  type        = number
  default     = 70
  
  validation {
    condition     = var.ecs_target_cpu_utilization >= 10 && var.ecs_target_cpu_utilization <= 90
    error_message = "Target CPU utilization must be between 10% and 90%."
  }
}

variable "ecs_target_memory_utilization" {
  description = "Target memory utilization for ECS auto-scaling"
  type        = number
  default     = 80
  
  validation {
    condition     = var.ecs_target_memory_utilization >= 10 && var.ecs_target_memory_utilization <= 90
    error_message = "Target memory utilization must be between 10% and 90%."
  }
}

# Local values for computed configurations
locals {
  # Environment-specific configurations with cost optimization
  environment_configs = {
    dev = {
      # Minimal resources for development
      lambda_provisioned_concurrency = {
        auth_service      = 2
        websocket_handler = 5
        ai_proxy         = 2
        realtime_processor = 2
        workflow_trigger  = 1
      }
      redis_node_type           = "cache.r6g.large"
      redis_num_cache_clusters  = 1
      ecs_desired_count         = 1
      ecs_max_capacity          = 2
      enable_multi_az          = false
      backup_retention_period   = 1
      monitoring_interval       = 0
      cloudfront_price_class    = "PriceClass_100"
      single_nat_gateway       = true
    }
    staging = {
      # Balanced resources for staging
      lambda_provisioned_concurrency = {
        auth_service      = 10
        websocket_handler = 15
        ai_proxy         = 5
        realtime_processor = 8
        workflow_trigger  = 3
      }
      redis_node_type           = "cache.r6g.xlarge"
      redis_num_cache_clusters  = 2
      ecs_desired_count         = 2
      ecs_max_capacity          = 6
      enable_multi_az          = true
      backup_retention_period   = 3
      monitoring_interval       = 15
      cloudfront_price_class    = "PriceClass_200"
      single_nat_gateway       = false
    }
    prod = {
      # High-performance production resources
      lambda_provisioned_concurrency = {
        auth_service      = 50
        websocket_handler = 100
        ai_proxy         = 25
        realtime_processor = 30
        workflow_trigger  = 10
      }
      redis_node_type           = "cache.r6g.2xlarge"
      redis_num_cache_clusters  = 3
      ecs_desired_count         = 3
      ecs_max_capacity          = 20
      enable_multi_az          = true
      backup_retention_period   = 7
      monitoring_interval       = 15
      cloudfront_price_class    = "PriceClass_All"
      single_nat_gateway       = false
    }
  }
  
  # Current environment configuration
  current_config = local.environment_configs[var.environment]
  
  # Common tags applied to all resources
  common_tags = {
    Project         = "MindStream Glass"
    Environment     = var.environment
    ManagedBy      = "Terraform"
    CostCenter     = "Engineering"
    Owner          = "Platform Team"
    BackupRequired = var.environment == "prod" ? "true" : "false"
    Application    = "mindstream-glass"
  }
  
  # Performance monitoring thresholds
  performance_thresholds = {
    api_response_time_ms      = 100
    lambda_duration_ms        = 5000
    lambda_error_rate_percent = 1
    redis_cpu_percent         = 80
    ecs_cpu_percent          = 70
    ecs_memory_percent       = 80
  }
  
  # Cost optimization flags
  cost_optimizations = {
    use_spot_instances = var.enable_spot_instances && var.environment != "prod"
    single_az_dev     = var.environment == "dev"
    minimal_backups   = var.environment == "dev"
    reduced_monitoring = var.environment == "dev"
  }
}