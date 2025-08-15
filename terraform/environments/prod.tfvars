# Production Environment Configuration for MindStream Glass

# Environment
environment = "prod"
aws_region  = "us-east-1"

# Networking
vpc_cidr           = "10.0.0.0/16"
single_nat_gateway = false  # Use multiple NAT gateways for HA

# Supabase Configuration (replace with actual values)
supabase_url         = "https://your-prod-project.supabase.co"
supabase_anon_key    = "your-prod-anon-key-here"
supabase_service_key = "your-prod-service-role-key-here"

# durable-flow Configuration
durable_flow_image = "durableflow/worker:v1.2.0"  # Use specific version for prod

# Application Configuration
allowed_origins = [
  "https://mindstream.glass",
  "https://app.mindstream.glass",
  "https://www.mindstream.glass"
]

# Performance Configuration (optimized for production scale)
lambda_provisioned_concurrency = {
  auth_service      = 50
  websocket_handler = 100
  ai_proxy         = 25
  realtime_processor = 30
  workflow_trigger  = 10
}

redis_node_type = "cache.r6g.2xlarge"

ecs_cpu_units    = 1024
ecs_memory_units = 2048
ecs_min_capacity = 3
ecs_max_capacity = 20

# Security Configuration (maximum security for prod)
enable_waf                = true
enable_x_ray_tracing      = true
lambda_log_retention_days = 30

# Cost Optimization (balanced for production)
enable_spot_instances    = false  # Use on-demand for reliability
cloudfront_price_class   = "PriceClass_All"  # Global distribution
enable_api_caching      = true
enable_enhanced_monitoring = true
enable_deletion_protection = true

# Rate Limiting (high capacity for production)
api_throttle_rate_limit  = 10000
api_throttle_burst_limit = 5000

# Backup Configuration (comprehensive for prod)
backup_retention_days = 7

# Monitoring and Alerting
alert_email = "alerts@mindstream.glass"
slack_webhook_url = "https://hooks.slack.com/services/YOUR/SLACK/WEBHOOK"

# Auto-scaling Configuration (responsive for production)
ecs_target_cpu_utilization    = 70
ecs_target_memory_utilization = 80

# External AI Provider Endpoints (production endpoints)
ai_provider_endpoints = {
  openai_base_url    = "https://api.openai.com"
  anthropic_base_url = "https://api.anthropic.com"
  gemini_base_url    = "https://generativelanguage.googleapis.com"
}

# SSL Certificate (replace with actual ACM certificate ARN)
ssl_certificate_arn = "arn:aws:acm:us-east-1:123456789012:certificate/12345678-1234-1234-1234-123456789012"

# Feature Flags for Production
enable_enhanced_monitoring = true
enable_deletion_protection = true