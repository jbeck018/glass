# ElastiCache Redis Module for MindStream Glass
# High-performance Redis cluster for session caching and real-time data

variable "name_prefix" {
  description = "Prefix for resource names"
  type        = string
}

variable "environment" {
  description = "Environment name"
  type        = string
}

variable "vpc_id" {
  description = "VPC ID"
  type        = string
}

variable "subnet_ids" {
  description = "List of subnet IDs for Redis cluster"
  type        = list(string)
}

variable "node_type" {
  description = "Redis node type"
  type        = string
  default     = "cache.r6g.large"
}

variable "num_cache_clusters" {
  description = "Number of cache clusters"
  type        = number
  default     = 2
}

variable "multi_az_enabled" {
  description = "Enable Multi-AZ for high availability"
  type        = bool
  default     = true
}

variable "allowed_security_groups" {
  description = "Security group IDs allowed to access Redis"
  type        = list(string)
  default     = []
}

# Data sources
data "aws_region" "current" {}

# ElastiCache Subnet Group
resource "aws_elasticache_subnet_group" "main" {
  name       = "${var.name_prefix}-cache-subnet"
  subnet_ids = var.subnet_ids
  
  tags = {
    Name        = "${var.name_prefix}-cache-subnet-group"
    Environment = var.environment
    Application = "redis"
  }
}

# ElastiCache Parameter Group for performance optimization
resource "aws_elasticache_parameter_group" "redis" {
  family = "redis7.x"
  name   = "${var.name_prefix}-redis-params"
  
  # Performance optimizations
  parameter {
    name  = "maxmemory-policy"
    value = "allkeys-lru"
  }
  
  parameter {
    name  = "timeout"
    value = "300"
  }
  
  parameter {
    name  = "tcp-keepalive"
    value = "60"
  }
  
  parameter {
    name  = "maxclients"
    value = "10000"
  }
  
  # Enable notifications for keyspace events (useful for real-time features)
  parameter {
    name  = "notify-keyspace-events"
    value = "Ex"
  }
  
  tags = {
    Name        = "${var.name_prefix}-redis-parameters"
    Environment = var.environment
    Application = "redis"
  }
}

# Security Group for Redis
resource "aws_security_group" "redis" {
  name_prefix = "${var.name_prefix}-redis-"
  vpc_id      = var.vpc_id
  description = "Security group for Redis cluster"
  
  # Inbound Redis traffic from allowed security groups
  dynamic "ingress" {
    for_each = var.allowed_security_groups
    content {
      from_port       = 6379
      to_port         = 6379
      protocol        = "tcp"
      security_groups = [ingress.value]
      description     = "Redis access from ${ingress.value}"
    }
  }
  
  # Inbound Redis traffic from within VPC (for development/debugging)
  ingress {
    from_port   = 6379
    to_port     = 6379
    protocol    = "tcp"
    cidr_blocks = [data.aws_vpc.main.cidr_block]
    description = "Redis access from VPC"
  }
  
  # No outbound rules needed for Redis
  
  tags = {
    Name        = "${var.name_prefix}-redis-sg"
    Environment = var.environment
    Application = "redis"
  }
}

# Get VPC information for security group
data "aws_vpc" "main" {
  id = var.vpc_id
}

# ElastiCache Replication Group (Redis Cluster)
resource "aws_elasticache_replication_group" "main" {
  replication_group_id       = "${var.name_prefix}-redis"
  description                = "Redis cluster for MindStream Glass session management and caching"
  
  # Node configuration
  node_type               = var.node_type
  port                   = 6379
  parameter_group_name   = aws_elasticache_parameter_group.redis.name
  engine_version        = "7.0"
  
  # Cluster configuration
  num_cache_clusters         = var.num_cache_clusters
  automatic_failover_enabled = var.num_cache_clusters > 1
  multi_az_enabled          = var.multi_az_enabled && var.num_cache_clusters > 1
  
  # Network and security
  subnet_group_name  = aws_elasticache_subnet_group.main.name
  security_group_ids = [aws_security_group.redis.id]
  
  # Encryption
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
  
  # Authentication
  auth_token                 = random_password.redis_auth.result
  auth_token_update_strategy = "ROTATE"
  
  # Backup and maintenance
  snapshot_retention_limit = var.environment == "prod" ? 5 : 1
  snapshot_window         = "03:00-05:00"
  maintenance_window      = "sun:05:00-sun:07:00"
  
  # Automatic backup
  final_snapshot_identifier = "${var.name_prefix}-redis-final-snapshot-${formatdate("YYYY-MM-DD-hhmm", timestamp())}"
  
  # Logging
  log_delivery_configuration {
    destination      = aws_cloudwatch_log_group.redis_slow.name
    destination_type = "cloudwatch-logs"
    log_format       = "text"
    log_type         = "slow-log"
  }
  
  tags = {
    Name        = "${var.name_prefix}-redis-cluster"
    Environment = var.environment
    Application = "redis"
  }
}

# Random password for Redis authentication
resource "random_password" "redis_auth" {
  length  = 32
  special = true
  
  lifecycle {
    ignore_changes = [length, special]
  }
}

# Store Redis auth token in AWS Secrets Manager
resource "aws_secretsmanager_secret" "redis_auth" {
  name                    = "${var.name_prefix}-redis-auth-token"
  description            = "Authentication token for Redis cluster"
  recovery_window_in_days = var.environment == "prod" ? 7 : 0
  
  tags = {
    Name        = "${var.name_prefix}-redis-auth-secret"
    Environment = var.environment
    Application = "redis"
  }
}

resource "aws_secretsmanager_secret_version" "redis_auth" {
  secret_id     = aws_secretsmanager_secret.redis_auth.id
  secret_string = jsonencode({
    auth_token = random_password.redis_auth.result
    endpoint   = aws_elasticache_replication_group.main.configuration_endpoint_address
    port       = 6379
  })
}

# CloudWatch Log Groups for Redis monitoring
resource "aws_cloudwatch_log_group" "redis_slow" {
  name              = "/aws/elasticache/redis/${var.name_prefix}/slow-log"
  retention_in_days = var.environment == "prod" ? 7 : 3
  
  tags = {
    Name        = "${var.name_prefix}-redis-slow-log"
    Environment = var.environment
    Application = "redis"
  }
}

# CloudWatch Alarms for Redis monitoring
resource "aws_cloudwatch_metric_alarm" "redis_cpu" {
  alarm_name          = "${var.name_prefix}-redis-cpu-utilization"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = "2"
  metric_name         = "CPUUtilization"
  namespace           = "AWS/ElastiCache"
  period              = "300"
  statistic           = "Average"
  threshold           = "80"
  alarm_description   = "This metric monitors Redis CPU utilization"
  
  dimensions = {
    CacheClusterId = aws_elasticache_replication_group.main.id
  }
  
  tags = {
    Name        = "${var.name_prefix}-redis-cpu-alarm"
    Environment = var.environment
    Application = "redis"
  }
}

resource "aws_cloudwatch_metric_alarm" "redis_memory" {
  alarm_name          = "${var.name_prefix}-redis-memory-utilization"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = "2"
  metric_name         = "DatabaseMemoryUsagePercentage"
  namespace           = "AWS/ElastiCache"
  period              = "300"
  statistic           = "Average"
  threshold           = "85"
  alarm_description   = "This metric monitors Redis memory utilization"
  
  dimensions = {
    CacheClusterId = aws_elasticache_replication_group.main.id
  }
  
  tags = {
    Name        = "${var.name_prefix}-redis-memory-alarm"
    Environment = var.environment
    Application = "redis"
  }
}

resource "aws_cloudwatch_metric_alarm" "redis_connections" {
  alarm_name          = "${var.name_prefix}-redis-current-connections"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = "2"
  metric_name         = "CurrConnections"
  namespace           = "AWS/ElastiCache"
  period              = "300"
  statistic           = "Average"
  threshold           = "1000"
  alarm_description   = "This metric monitors Redis connection count"
  
  dimensions = {
    CacheClusterId = aws_elasticache_replication_group.main.id
  }
  
  tags = {
    Name        = "${var.name_prefix}-redis-connections-alarm"
    Environment = var.environment
    Application = "redis"
  }
}

resource "aws_cloudwatch_metric_alarm" "redis_evictions" {
  alarm_name          = "${var.name_prefix}-redis-evictions"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = "2"
  metric_name         = "Evictions"
  namespace           = "AWS/ElastiCache"
  period              = "300"
  statistic           = "Sum"
  threshold           = "100"
  alarm_description   = "This metric monitors Redis key evictions"
  
  dimensions = {
    CacheClusterId = aws_elasticache_replication_group.main.id
  }
  
  tags = {
    Name        = "${var.name_prefix}-redis-evictions-alarm"
    Environment = var.environment
    Application = "redis"
  }
}

# CloudWatch Dashboard for Redis monitoring
resource "aws_cloudwatch_dashboard" "redis" {
  dashboard_name = "${var.name_prefix}-redis-dashboard"
  
  dashboard_body = jsonencode({
    widgets = [
      {
        type   = "metric"
        x      = 0
        y      = 0
        width  = 12
        height = 6
        
        properties = {
          metrics = [
            ["AWS/ElastiCache", "CPUUtilization", "CacheClusterId", aws_elasticache_replication_group.main.id],
            [".", "DatabaseMemoryUsagePercentage", ".", "."],
            [".", "CurrConnections", ".", "."],
            [".", "CacheHits", ".", "."],
            [".", "CacheMisses", ".", "."]
          ]
          period = 300
          stat   = "Average"
          region = data.aws_region.current.name
          title  = "Redis Cluster Metrics"
          view   = "timeSeries"
        }
      },
      {
        type   = "metric"
        x      = 0
        y      = 6
        width  = 12
        height = 6
        
        properties = {
          metrics = [
            ["AWS/ElastiCache", "NetworkBytesIn", "CacheClusterId", aws_elasticache_replication_group.main.id],
            [".", "NetworkBytesOut", ".", "."],
            [".", "NetworkPacketsIn", ".", "."],
            [".", "NetworkPacketsOut", ".", "."]
          ]
          period = 300
          stat   = "Average"
          region = data.aws_region.current.name
          title  = "Redis Network Metrics"
          view   = "timeSeries"
        }
      }
    ]
  })
  
  tags = {
    Name        = "${var.name_prefix}-redis-dashboard"
    Environment = var.environment
    Application = "redis"
  }
}

# Outputs
output "redis_endpoint" {
  description = "Redis cluster endpoint"
  value       = aws_elasticache_replication_group.main.configuration_endpoint_address
}

output "redis_port" {
  description = "Redis cluster port"
  value       = aws_elasticache_replication_group.main.port
}

output "redis_auth_secret_arn" {
  description = "ARN of the Redis authentication secret"
  value       = aws_secretsmanager_secret.redis_auth.arn
}

output "security_group_id" {
  description = "Security group ID for Redis cluster"
  value       = aws_security_group.redis.id
}

output "parameter_group_name" {
  description = "Redis parameter group name"
  value       = aws_elasticache_parameter_group.redis.name
}

output "subnet_group_name" {
  description = "Redis subnet group name"
  value       = aws_elasticache_subnet_group.main.name
}

output "replication_group_id" {
  description = "Redis replication group ID"
  value       = aws_elasticache_replication_group.main.id
}