# ECS Module for MindStream Glass durable-flow Workers
# Creates ECS Fargate cluster with auto-scaling for workflow orchestration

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
  description = "List of subnet IDs for ECS tasks"
  type        = list(string)
}

variable "desired_count" {
  description = "Desired number of ECS tasks"
  type        = number
  default     = 2
}

variable "max_capacity" {
  description = "Maximum number of ECS tasks for auto-scaling"
  type        = number
  default     = 10
}

variable "durable_flow_image" {
  description = "Docker image for durable-flow workers"
  type        = string
}

variable "cpu_units" {
  description = "CPU units for ECS tasks (1024 = 1 vCPU)"
  type        = number
  default     = 512
}

variable "memory_units" {
  description = "Memory units for ECS tasks (in MB)"
  type        = number
  default     = 1024
}

variable "environment_variables" {
  description = "Environment variables for ECS tasks"
  type        = map(string)
  default     = {}
}

variable "enable_execute_command" {
  description = "Enable ECS Exec for debugging"
  type        = bool
  default     = false
}

variable "redis_security_group_id" {
  description = "Security group ID for Redis access"
  type        = string
}

variable "lambda_security_group_id" {
  description = "Security group ID for Lambda functions"
  type        = string
}

variable "enable_spot_instances" {
  description = "Use Spot instances for cost optimization"
  type        = bool
  default     = false
}

# Data sources
data "aws_region" "current" {}
data "aws_caller_identity" "current" {}

# ECS Cluster
resource "aws_ecs_cluster" "main" {
  name = "${var.name_prefix}-cluster"
  
  configuration {
    execute_command_configuration {
      kms_key_id = aws_kms_key.ecs.arn
      logging    = "OVERRIDE"
      
      log_configuration {
        cloud_watch_encryption_enabled = true
        cloud_watch_log_group_name     = aws_cloudwatch_log_group.ecs_exec.name
      }
    }
  }
  
  # Container insights for monitoring
  setting {
    name  = "containerInsights"
    value = var.environment == "prod" ? "enabled" : "disabled"
  }
  
  tags = {
    Name        = "${var.name_prefix}-ecs-cluster"
    Environment = var.environment
    Application = "durable-flow"
  }
}

# KMS Key for ECS Exec
resource "aws_kms_key" "ecs" {
  description             = "KMS key for ECS Exec encryption"
  deletion_window_in_days = 7
  
  tags = {
    Name        = "${var.name_prefix}-ecs-kms-key"
    Environment = var.environment
    Application = "ecs"
  }
}

resource "aws_kms_alias" "ecs" {
  name          = "alias/${var.name_prefix}-ecs"
  target_key_id = aws_kms_key.ecs.key_id
}

# CloudWatch Log Group for ECS tasks
resource "aws_cloudwatch_log_group" "durable_flow" {
  name              = "/ecs/${var.name_prefix}/durable-flow"
  retention_in_days = var.environment == "prod" ? 30 : 7
  
  tags = {
    Name        = "${var.name_prefix}-durable-flow-logs"
    Environment = var.environment
    Application = "durable-flow"
  }
}

# CloudWatch Log Group for ECS Exec
resource "aws_cloudwatch_log_group" "ecs_exec" {
  name              = "/ecs/${var.name_prefix}/exec"
  retention_in_days = 7
  
  tags = {
    Name        = "${var.name_prefix}-ecs-exec-logs"
    Environment = var.environment
    Application = "ecs"
  }
}

# Security Group for ECS tasks
resource "aws_security_group" "ecs" {
  name_prefix = "${var.name_prefix}-ecs-"
  vpc_id      = var.vpc_id
  description = "Security group for durable-flow ECS tasks"
  
  # Outbound internet access for API calls and image pulls
  egress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
    description = "HTTPS outbound"
  }
  
  egress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
    description = "HTTP outbound"
  }
  
  # Redis access
  egress {
    from_port       = 6379
    to_port         = 6379
    protocol        = "tcp"
    security_groups = [var.redis_security_group_id]
    description     = "Redis access"
  }
  
  # Communication with Lambda functions (if needed)
  egress {
    from_port       = 443
    to_port         = 443
    protocol        = "tcp"
    security_groups = [var.lambda_security_group_id]
    description     = "Lambda communication"
  }
  
  # Inbound from ALB
  ingress {
    from_port       = 8080
    to_port         = 8080
    protocol        = "tcp"
    security_groups = [aws_security_group.alb.id]
    description     = "HTTP from ALB"
  }
  
  # Health check port
  ingress {
    from_port       = 8081
    to_port         = 8081
    protocol        = "tcp"
    security_groups = [aws_security_group.alb.id]
    description     = "Health check from ALB"
  }
  
  tags = {
    Name        = "${var.name_prefix}-ecs-sg"
    Environment = var.environment
    Application = "ecs"
  }
}

# Security Group for Application Load Balancer
resource "aws_security_group" "alb" {
  name_prefix = "${var.name_prefix}-alb-"
  vpc_id      = var.vpc_id
  description = "Security group for durable-flow ALB"
  
  # Inbound HTTP
  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
    description = "HTTP"
  }
  
  # Inbound HTTPS
  ingress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
    description = "HTTPS"
  }
  
  # Outbound to ECS tasks
  egress {
    from_port       = 8080
    to_port         = 8081
    protocol        = "tcp"
    security_groups = [aws_security_group.ecs.id]
    description     = "HTTP to ECS"
  }
  
  tags = {
    Name        = "${var.name_prefix}-alb-sg"
    Environment = var.environment
    Application = "load-balancer"
  }
}

# IAM Role for ECS Task Execution
resource "aws_iam_role" "ecs_execution" {
  name = "${var.name_prefix}-ecs-execution-role"
  
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "ecs-tasks.amazonaws.com"
        }
      }
    ]
  })
  
  tags = {
    Name        = "${var.name_prefix}-ecs-execution-role"
    Environment = var.environment
    Application = "ecs"
  }
}

resource "aws_iam_role_policy_attachment" "ecs_execution" {
  role       = aws_iam_role.ecs_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

# IAM Role for ECS Tasks
resource "aws_iam_role" "ecs_task" {
  name = "${var.name_prefix}-ecs-task-role"
  
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "ecs-tasks.amazonaws.com"
        }
      }
    ]
  })
  
  tags = {
    Name        = "${var.name_prefix}-ecs-task-role"
    Environment = var.environment
    Application = "ecs"
  }
}

# Task role policy for durable-flow operations
resource "aws_iam_role_policy" "ecs_task" {
  name = "${var.name_prefix}-ecs-task-policy"
  role = aws_iam_role.ecs_task.id
  
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "dynamodb:PutItem",
          "dynamodb:GetItem",
          "dynamodb:UpdateItem",
          "dynamodb:DeleteItem",
          "dynamodb:Query",
          "dynamodb:Scan"
        ]
        Resource = "arn:aws:dynamodb:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:table/${var.name_prefix}-workflow-state*"
      },
      {
        Effect = "Allow"
        Action = [
          "sqs:SendMessage",
          "sqs:ReceiveMessage",
          "sqs:DeleteMessage",
          "sqs:GetQueueAttributes"
        ]
        Resource = "arn:aws:sqs:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:${var.name_prefix}-*"
      },
      {
        Effect = "Allow"
        Action = [
          "events:PutEvents"
        ]
        Resource = "arn:aws:events:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:event-bus/${var.name_prefix}-*"
      },
      {
        Effect = "Allow"
        Action = [
          "secretsmanager:GetSecretValue"
        ]
        Resource = "arn:aws:secretsmanager:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:secret:${var.name_prefix}-*"
      }
    ]
  })
}

# ECS Exec policy (if enabled)
resource "aws_iam_role_policy" "ecs_exec" {
  count = var.enable_execute_command ? 1 : 0
  
  name = "${var.name_prefix}-ecs-exec-policy"
  role = aws_iam_role.ecs_task.id
  
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "ssmmessages:CreateControlChannel",
          "ssmmessages:CreateDataChannel",
          "ssmmessages:OpenControlChannel",
          "ssmmessages:OpenDataChannel"
        ]
        Resource = "*"
      },
      {
        Effect = "Allow"
        Action = [
          "logs:DescribeLogGroups",
          "logs:CreateLogStream",
          "logs:DescribeLogStreams",
          "logs:PutLogEvents"
        ]
        Resource = aws_cloudwatch_log_group.ecs_exec.arn
      },
      {
        Effect = "Allow"
        Action = [
          "kms:Decrypt",
          "kms:DescribeKey"
        ]
        Resource = aws_kms_key.ecs.arn
      }
    ]
  })
}

# SQS Queue for durable-flow tasks
resource "aws_sqs_queue" "durable_flow" {
  name = "${var.name_prefix}-durable-flow-tasks"
  
  # Performance optimization
  visibility_timeout_seconds = 300
  message_retention_seconds  = 1209600 # 14 days
  max_message_size          = 262144  # 256 KB
  
  # Dead letter queue configuration
  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.durable_flow_dlq.arn
    maxReceiveCount     = 3
  })
  
  tags = {
    Name        = "${var.name_prefix}-durable-flow-queue"
    Environment = var.environment
    Application = "durable-flow"
  }
}

resource "aws_sqs_queue" "durable_flow_dlq" {
  name = "${var.name_prefix}-durable-flow-dlq"
  
  message_retention_seconds = 1209600 # 14 days
  
  tags = {
    Name        = "${var.name_prefix}-durable-flow-dlq"
    Environment = var.environment
    Application = "durable-flow"
  }
}

# ECS Task Definition
resource "aws_ecs_task_definition" "durable_flow" {
  family                   = "${var.name_prefix}-durable-flow"
  requires_compatibilities = ["FARGATE"]
  network_mode            = "awsvpc"
  cpu                     = var.cpu_units
  memory                  = var.memory_units
  execution_role_arn      = aws_iam_role.ecs_execution.arn
  task_role_arn           = aws_iam_role.ecs_task.arn
  
  container_definitions = jsonencode([
    {
      name  = "durable-flow-worker"
      image = var.durable_flow_image
      
      # Resource limits
      cpu    = var.cpu_units
      memory = var.memory_units
      
      # Port mappings
      portMappings = [
        {
          containerPort = 8080
          protocol      = "tcp"
        },
        {
          containerPort = 8081
          protocol      = "tcp"
        }
      ]
      
      # Environment variables
      environment = [
        for k, v in var.environment_variables : {
          name  = k
          value = v
        }
      ]
      
      # Secrets from AWS Secrets Manager
      secrets = [
        {
          name      = "REDIS_AUTH_TOKEN"
          valueFrom = "arn:aws:secretsmanager:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:secret:${var.name_prefix}-redis-auth-token"
        }
      ]
      
      # Logging
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.durable_flow.name
          awslogs-region        = data.aws_region.current.name
          awslogs-stream-prefix = "durable-flow"
        }
      }
      
      # Health check
      healthCheck = {
        command     = ["CMD-SHELL", "curl -f http://localhost:8081/health || exit 1"]
        interval    = 30
        timeout     = 5
        retries     = 3
        startPeriod = 60
      }
      
      essential = true
    }
  ])
  
  tags = {
    Name        = "${var.name_prefix}-durable-flow-task"
    Environment = var.environment
    Application = "durable-flow"
  }
}

# ECS Service
resource "aws_ecs_service" "durable_flow" {
  name            = "${var.name_prefix}-durable-flow-service"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.durable_flow.arn
  desired_count   = var.desired_count
  
  # Fargate platform
  launch_type = var.enable_spot_instances ? null : "FARGATE"
  
  # Spot instances configuration
  dynamic "capacity_provider_strategy" {
    for_each = var.enable_spot_instances ? [1] : []
    content {
      capacity_provider = "FARGATE_SPOT"
      weight           = 100
      base             = 0
    }
  }
  
  # Network configuration
  network_configuration {
    subnets          = var.subnet_ids
    security_groups  = [aws_security_group.ecs.id]
    assign_public_ip = false
  }
  
  # Load balancer configuration
  load_balancer {
    target_group_arn = aws_lb_target_group.durable_flow.arn
    container_name   = "durable-flow-worker"
    container_port   = 8080
  }
  
  # Service discovery
  service_registries {
    registry_arn = aws_service_discovery_service.durable_flow.arn
  }
  
  # Enable execute command if specified
  enable_execute_command = var.enable_execute_command
  
  # Deployment configuration
  deployment_configuration {
    maximum_percent         = 200
    minimum_healthy_percent = 50
    
    deployment_circuit_breaker {
      enable   = true
      rollback = true
    }
  }
  
  # Wait for load balancer to be ready
  depends_on = [aws_lb_listener.durable_flow]
  
  tags = {
    Name        = "${var.name_prefix}-durable-flow-service"
    Environment = var.environment
    Application = "durable-flow"
  }
}

# Auto Scaling Target
resource "aws_appautoscaling_target" "ecs" {
  max_capacity       = var.max_capacity
  min_capacity       = 1
  resource_id        = "service/${aws_ecs_cluster.main.name}/${aws_ecs_service.durable_flow.name}"
  scalable_dimension = "ecs:service:DesiredCount"
  service_namespace  = "ecs"
}

# Auto Scaling Policies
resource "aws_appautoscaling_policy" "ecs_cpu" {
  name               = "${var.name_prefix}-ecs-cpu-scaling"
  policy_type        = "TargetTrackingScaling"
  resource_id        = aws_appautoscaling_target.ecs.resource_id
  scalable_dimension = aws_appautoscaling_target.ecs.scalable_dimension
  service_namespace  = aws_appautoscaling_target.ecs.service_namespace
  
  target_tracking_scaling_policy_configuration {
    predefined_metric_specification {
      predefined_metric_type = "ECSServiceAverageCPUUtilization"
    }
    target_value = 70.0
    scale_in_cooldown  = 300
    scale_out_cooldown = 60
  }
}

resource "aws_appautoscaling_policy" "ecs_memory" {
  name               = "${var.name_prefix}-ecs-memory-scaling"
  policy_type        = "TargetTrackingScaling"
  resource_id        = aws_appautoscaling_target.ecs.resource_id
  scalable_dimension = aws_appautoscaling_target.ecs.scalable_dimension
  service_namespace  = aws_appautoscaling_target.ecs.service_namespace
  
  target_tracking_scaling_policy_configuration {
    predefined_metric_specification {
      predefined_metric_type = "ECSServiceAverageMemoryUtilization"
    }
    target_value = 80.0
    scale_in_cooldown  = 300
    scale_out_cooldown = 60
  }
}

# Application Load Balancer for ECS service
resource "aws_lb" "durable_flow" {
  name               = "${var.name_prefix}-durable-flow-alb"
  internal           = true
  load_balancer_type = "application"
  security_groups    = [aws_security_group.alb.id]
  subnets            = var.subnet_ids
  
  enable_deletion_protection = var.environment == "prod"
  
  tags = {
    Name        = "${var.name_prefix}-durable-flow-alb"
    Environment = var.environment
    Application = "load-balancer"
  }
}

resource "aws_lb_target_group" "durable_flow" {
  name        = "${var.name_prefix}-durable-flow-tg"
  port        = 8080
  protocol    = "HTTP"
  vpc_id      = var.vpc_id
  target_type = "ip"
  
  health_check {
    enabled             = true
    healthy_threshold   = 2
    interval            = 30
    matcher             = "200"
    path                = "/health"
    port                = "8081"
    protocol            = "HTTP"
    timeout             = 5
    unhealthy_threshold = 3
  }
  
  tags = {
    Name        = "${var.name_prefix}-durable-flow-tg"
    Environment = var.environment
    Application = "load-balancer"
  }
}

resource "aws_lb_listener" "durable_flow" {
  load_balancer_arn = aws_lb.durable_flow.arn
  port              = "80"
  protocol          = "HTTP"
  
  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.durable_flow.arn
  }
}

# Service Discovery
resource "aws_service_discovery_private_dns_namespace" "main" {
  name = "${var.name_prefix}.local"
  vpc  = var.vpc_id
  
  tags = {
    Name        = "${var.name_prefix}-service-discovery"
    Environment = var.environment
    Application = "service-discovery"
  }
}

resource "aws_service_discovery_service" "durable_flow" {
  name = "durable-flow"
  
  dns_config {
    namespace_id = aws_service_discovery_private_dns_namespace.main.id
    
    dns_records {
      ttl  = 10
      type = "A"
    }
    
    routing_policy = "MULTIVALUE"
  }
  
  health_check_grace_period_seconds = 30
  
  tags = {
    Name        = "${var.name_prefix}-durable-flow-discovery"
    Environment = var.environment
    Application = "service-discovery"
  }
}

# Outputs
output "cluster_id" {
  description = "ECS cluster ID"
  value       = aws_ecs_cluster.main.id
}

output "cluster_name" {
  description = "ECS cluster name"
  value       = aws_ecs_cluster.main.name
}

output "service_name" {
  description = "ECS service name"
  value       = aws_ecs_service.durable_flow.name
}

output "service_arn" {
  description = "ECS service ARN"
  value       = aws_ecs_service.durable_flow.id
}

output "security_group_id" {
  description = "ECS tasks security group ID"
  value       = aws_security_group.ecs.id
}

output "load_balancer_dns" {
  description = "Load balancer DNS name"
  value       = aws_lb.durable_flow.dns_name
}

output "load_balancer_arn" {
  description = "Load balancer ARN"
  value       = aws_lb.durable_flow.arn
}

output "durable_flow_queue_url" {
  description = "SQS queue URL for durable-flow tasks"
  value       = aws_sqs_queue.durable_flow.id
}

output "durable_flow_queue_arn" {
  description = "SQS queue ARN for durable-flow tasks"
  value       = aws_sqs_queue.durable_flow.arn
}

output "task_definition_arn" {
  description = "ECS task definition ARN"
  value       = aws_ecs_task_definition.durable_flow.arn
}

output "service_discovery_namespace" {
  description = "Service discovery namespace"
  value       = aws_service_discovery_private_dns_namespace.main.name
}