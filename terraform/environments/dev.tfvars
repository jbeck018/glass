# Development Environment Configuration for MindStream Glass

# Environment
environment = "dev"
aws_region  = "us-east-1"

# Networking
vpc_cidr           = "10.0.0.0/16"
single_nat_gateway = true

# Supabase Configuration (replace with actual values)
supabase_url         = "https://your-project.supabase.co"
supabase_anon_key    = "your-anon-key-here"
supabase_service_key = "your-service-role-key-here"

# durable-flow Configuration
durable_flow_image = "durableflow/worker:latest"

# Application Configuration
allowed_origins = [
  "http://localhost:3000",
  "http://localhost:8080",
  "https://dev.mindstream.glass"
]

# Performance Configuration (minimal for dev)
lambda_provisioned_concurrency = {
  auth_service      = 2
  websocket_handler = 3
  ai_proxy         = 1
  realtime_processor = 2
  workflow_trigger  = 1
}

redis_node_type = "cache.r6g.large"

ecs_cpu_units    = 256
ecs_memory_units = 512
ecs_min_capacity = 1
ecs_max_capacity = 3

# Security Configuration (relaxed for dev)
enable_waf                = false
enable_x_ray_tracing      = false
lambda_log_retention_days = 7

# Cost Optimization (maximize savings for dev)
enable_spot_instances    = true
cloudfront_price_class   = "PriceClass_100"
enable_api_caching      = false
enable_enhanced_monitoring = false
enable_deletion_protection = false

# Rate Limiting (lower for dev)
api_throttle_rate_limit  = 100
api_throttle_burst_limit = 200

# Backup Configuration (minimal for dev)
backup_retention_days = 1

# Monitoring and Alerting
alert_email = "dev-alerts@mindstream.glass"
slack_webhook_url = "" # Optional

# Auto-scaling Configuration
ecs_target_cpu_utilization    = 80
ecs_target_memory_utilization = 85

# External AI Provider Endpoints (default values)
ai_provider_endpoints = {
  openai_base_url    = "https://api.openai.com"
  anthropic_base_url = "https://api.anthropic.com"
  gemini_base_url    = "https://generativelanguage.googleapis.com"
}

# SSL Certificate (empty for dev - will use CloudFront default)
ssl_certificate_arn = ""

# Feature Flags for Development
enable_enhanced_monitoring = false
enable_deletion_protection = false