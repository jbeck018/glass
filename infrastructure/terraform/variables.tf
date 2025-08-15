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

variable "database_backup_retention_days" {
  description = "Number of days to retain database backups"
  type        = number
  default     = 7
  
  validation {
    condition     = var.database_backup_retention_days >= 1 && var.database_backup_retention_days <= 35
    error_message = "Backup retention must be between 1 and 35 days."
  }
}

variable "enable_deletion_protection" {
  description = "Enable deletion protection for critical resources"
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

# Performance tuning variables
variable "aurora_min_capacity" {
  description = "Minimum Aurora Serverless v2 capacity units"
  type        = number
  default     = 0.5
  
  validation {
    condition     = var.aurora_min_capacity >= 0.5 && var.aurora_min_capacity <= 128
    error_message = "Aurora min capacity must be between 0.5 and 128 ACUs."
  }
}

variable "aurora_max_capacity" {
  description = "Maximum Aurora Serverless v2 capacity units"
  type        = number
  default     = 16
  
  validation {
    condition     = var.aurora_max_capacity >= 0.5 && var.aurora_max_capacity <= 128
    error_message = "Aurora max capacity must be between 0.5 and 128 ACUs."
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

variable "lambda_provisioned_concurrency" {
  description = "Provisioned concurrency settings per Lambda function"
  type = object({
    auth_service      = number
    websocket_handler = number
    ai_proxy         = number
  })
  default = {
    auth_service      = 10
    websocket_handler = 20
    ai_proxy         = 5
  }
}

# Security variables
variable "enable_waf" {
  description = "Enable AWS WAF for API Gateway"
  type        = bool
  default     = true
}

variable "enable_enhanced_monitoring" {
  description = "Enable enhanced monitoring for RDS"
  type        = bool
  default     = true
}

variable "cognito_mfa_configuration" {
  description = "MFA configuration for Cognito User Pool"
  type        = string
  default     = "OPTIONAL"
  
  validation {
    condition     = contains(["OFF", "ON", "OPTIONAL"], var.cognito_mfa_configuration)
    error_message = "MFA configuration must be OFF, ON, or OPTIONAL."
  }
}

# Cost optimization variables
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

# Monitoring and alerting
variable "slack_webhook_url" {
  description = "Slack webhook URL for alerts (optional)"
  type        = string
  default     = ""
  sensitive   = true
}

variable "alert_email" {
  description = "Email address for critical alerts"
  type        = string
  default     = "alerts@mindstream.glass"
  
  validation {
    condition     = can(regex("^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$", var.alert_email))
    error_message = "Alert email must be a valid email address."
  }
}

# Feature flags
variable "enable_ai_bedrock" {
  description = "Enable Amazon Bedrock for AI services"
  type        = bool
  default     = true
}

variable "enable_api_caching" {
  description = "Enable API Gateway caching"
  type        = bool
  default     = true
}

variable "enable_x_ray_tracing" {
  description = "Enable AWS X-Ray tracing for performance monitoring"
  type        = bool
  default     = true
}

# External service endpoints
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

# Local values for computed configurations
locals {
  # Environment-specific configurations
  environment_configs = {
    dev = {
      aurora_min_capacity        = 0.5
      aurora_max_capacity        = 4
      redis_num_cache_clusters   = 1
      lambda_reserved_concurrency = 10
      enable_multi_az           = false
      backup_retention_period   = 1
      monitoring_interval       = 0
    }
    staging = {
      aurora_min_capacity        = 0.5
      aurora_max_capacity        = 8
      redis_num_cache_clusters   = 2
      lambda_reserved_concurrency = 50
      enable_multi_az           = true
      backup_retention_period   = 3
      monitoring_interval       = 15
    }
    prod = {
      aurora_min_capacity        = 2
      aurora_max_capacity        = 64
      redis_num_cache_clusters   = 3
      lambda_reserved_concurrency = 200
      enable_multi_az           = true
      backup_retention_period   = 7
      monitoring_interval       = 15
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
  }
  
  # Performance monitoring thresholds
  performance_thresholds = {
    api_response_time_ms      = 100
    lambda_duration_ms        = 5000
    lambda_error_rate_percent = 1
    database_cpu_percent      = 80
    redis_cpu_percent         = 80
  }
}