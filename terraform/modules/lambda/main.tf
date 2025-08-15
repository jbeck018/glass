# Lambda Module for MindStream Glass
# Creates Lambda functions with provisioned concurrency and optimal performance configuration

variable "name_prefix" {
  description = "Prefix for resource names"
  type        = string
}

variable "environment" {
  description = "Environment name"
  type        = string
}

variable "functions" {
  description = "Map of function configurations"
  type = map(object({
    memory                   = number
    timeout                 = number
    provisioned_concurrency = number
    reserved_concurrency    = number
    runtime                 = string
  }))
}

variable "vpc_id" {
  description = "VPC ID"
  type        = string
}

variable "subnet_ids" {
  description = "List of subnet IDs for Lambda functions"
  type        = list(string)
}

variable "common_environment_variables" {
  description = "Common environment variables for all functions"
  type        = map(string)
  default     = {}
}

variable "dynamodb_table_arns" {
  description = "List of DynamoDB table ARNs to grant access to"
  type        = list(string)
  default     = []
}

variable "s3_bucket_arns" {
  description = "List of S3 bucket ARNs to grant access to"
  type        = list(string)
  default     = []
}

variable "redis_security_group_id" {
  description = "Redis security group ID for access"
  type        = string
}

variable "event_bus_arn" {
  description = "EventBridge event bus ARN"
  type        = string
}

variable "enable_tracing" {
  description = "Enable X-Ray tracing"
  type        = bool
  default     = true
}

# Data sources
data "aws_region" "current" {}
data "aws_caller_identity" "current" {}

# Security Group for Lambda functions
resource "aws_security_group" "lambda" {
  name_prefix = "${var.name_prefix}-lambda-"
  vpc_id      = var.vpc_id
  description = "Security group for Lambda functions"
  
  # Outbound internet access for API calls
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
  
  tags = {
    Name        = "${var.name_prefix}-lambda-sg"
    Environment = var.environment
    Application = "lambda"
  }
}

# IAM Role for Lambda functions
resource "aws_iam_role" "lambda" {
  name = "${var.name_prefix}-lambda-role"
  
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "lambda.amazonaws.com"
        }
      }
    ]
  })
  
  tags = {
    Name        = "${var.name_prefix}-lambda-role"
    Environment = var.environment
    Application = "lambda"
  }
}

# Lambda VPC execution policy
resource "aws_iam_role_policy_attachment" "lambda_vpc_execution" {
  role       = aws_iam_role.lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole"
}

# Lambda basic execution policy
resource "aws_iam_role_policy_attachment" "lambda_basic_execution" {
  role       = aws_iam_role.lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

# X-Ray tracing policy
resource "aws_iam_role_policy_attachment" "lambda_xray_write_only" {
  count      = var.enable_tracing ? 1 : 0
  role       = aws_iam_role.lambda.name
  policy_arn = "arn:aws:iam::aws:policy/AWSXRayDaemonWriteAccess"
}

# Custom policy for AWS services access
resource "aws_iam_role_policy" "lambda_custom" {
  name = "${var.name_prefix}-lambda-policy"
  role = aws_iam_role.lambda.id
  
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = concat(
      # DynamoDB permissions
      length(var.dynamodb_table_arns) > 0 ? [
        {
          Effect = "Allow"
          Action = [
            "dynamodb:PutItem",
            "dynamodb:GetItem",
            "dynamodb:UpdateItem",
            "dynamodb:DeleteItem",
            "dynamodb:Query",
            "dynamodb:Scan",
            "dynamodb:BatchGetItem",
            "dynamodb:BatchWriteItem"
          ]
          Resource = concat(
            var.dynamodb_table_arns,
            [for arn in var.dynamodb_table_arns : "${arn}/*"]
          )
        }
      ] : [],
      # S3 permissions
      length(var.s3_bucket_arns) > 0 ? [
        {
          Effect = "Allow"
          Action = [
            "s3:GetObject",
            "s3:PutObject",
            "s3:DeleteObject",
            "s3:ListBucket"
          ]
          Resource = concat(
            var.s3_bucket_arns,
            [for arn in var.s3_bucket_arns : "${arn}/*"]
          )
        }
      ] : [],
      # EventBridge permissions
      [
        {
          Effect = "Allow"
          Action = [
            "events:PutEvents"
          ]
          Resource = [var.event_bus_arn]
        }
      ],
      # API Gateway management for WebSocket connections
      [
        {
          Effect = "Allow"
          Action = [
            "execute-api:ManageConnections"
          ]
          Resource = "arn:aws:execute-api:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:*"
        }
      ],
      # SQS permissions for durable-flow integration
      [
        {
          Effect = "Allow"
          Action = [
            "sqs:SendMessage",
            "sqs:ReceiveMessage",
            "sqs:DeleteMessage",
            "sqs:GetQueueAttributes"
          ]
          Resource = "arn:aws:sqs:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:${var.name_prefix}-*"
        }
      ],
      # Secrets Manager for Supabase credentials
      [
        {
          Effect = "Allow"
          Action = [
            "secretsmanager:GetSecretValue"
          ]
          Resource = "arn:aws:secretsmanager:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:secret:${var.name_prefix}-*"
        }
      ]
    )
  })
}

# CloudWatch Log Groups for each function
resource "aws_cloudwatch_log_group" "lambda" {
  for_each = var.functions
  
  name              = "/aws/lambda/${var.name_prefix}-${each.key}"
  retention_in_days = var.environment == "prod" ? 14 : 7
  
  tags = {
    Name        = "${var.name_prefix}-${each.key}-logs"
    Environment = var.environment
    Application = "lambda"
    Function    = each.key
  }
}

# Lambda Functions
resource "aws_lambda_function" "functions" {
  for_each = var.functions
  
  function_name = "${var.name_prefix}-${each.key}"
  role          = aws_iam_role.lambda.arn
  
  # Performance configuration
  memory_size = each.value.memory
  timeout     = each.value.timeout
  runtime     = each.value.runtime
  
  # Placeholder code - replace with actual deployment package
  filename         = "${path.module}/placeholder.zip"
  source_code_hash = data.archive_file.placeholder.output_base64sha256
  
  # VPC configuration for database and cache access
  vpc_config {
    subnet_ids         = var.subnet_ids
    security_group_ids = [aws_security_group.lambda.id]
  }
  
  # Environment variables
  environment {
    variables = merge(
      var.common_environment_variables,
      {
        FUNCTION_NAME = each.key
      }
    )
  }
  
  # Reserved concurrency to prevent one function from consuming all resources
  reserved_concurrent_executions = each.value.reserved_concurrency
  
  # X-Ray tracing
  tracing_config {
    mode = var.enable_tracing ? "Active" : "PassThrough"
  }
  
  # Ensure log group exists before function
  depends_on = [aws_cloudwatch_log_group.lambda]
  
  tags = {
    Name        = "${var.name_prefix}-${each.key}"
    Environment = var.environment
    Application = "lambda"
    Function    = each.key
  }
}

# Provisioned concurrency for consistent performance
resource "aws_lambda_provisioned_concurrency_config" "functions" {
  for_each = {
    for k, v in var.functions : k => v
    if v.provisioned_concurrency > 0
  }
  
  function_name                     = aws_lambda_function.functions[each.key].function_name
  provisioned_concurrent_executions = each.value.provisioned_concurrency
  qualifier                        = "$LATEST"
  
  tags = {
    Name        = "${var.name_prefix}-${each.key}-provisioned"
    Environment = var.environment
    Application = "lambda"
    Function    = each.key
  }
}

# Create placeholder ZIP file for Lambda deployment
data "archive_file" "placeholder" {
  type        = "zip"
  output_path = "${path.module}/placeholder.zip"
  
  source {
    content = templatefile("${path.module}/placeholder.js", {
      function_name = "placeholder"
    })
    filename = "index.js"
  }
}

# Lambda permission for API Gateway to invoke functions
resource "aws_lambda_permission" "api_gateway" {
  for_each = var.functions
  
  statement_id  = "AllowExecutionFromAPIGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.functions[each.key].function_name
  principal     = "apigateway.amazonaws.com"
  
  # More specific source ARN can be added here for tighter security
  source_arn = "arn:aws:execute-api:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:*/*/*"
}

# Lambda permission for EventBridge to invoke workflow trigger
resource "aws_lambda_permission" "eventbridge" {
  count = contains(keys(var.functions), "workflow_trigger") ? 1 : 0
  
  statement_id  = "AllowExecutionFromEventBridge"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.functions["workflow_trigger"].function_name
  principal     = "events.amazonaws.com"
  source_arn    = var.event_bus_arn
}

# CloudWatch Metric Alarms for monitoring
resource "aws_cloudwatch_metric_alarm" "lambda_errors" {
  for_each = var.functions
  
  alarm_name          = "${var.name_prefix}-${each.key}-errors"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = "2"
  metric_name         = "Errors"
  namespace           = "AWS/Lambda"
  period              = "300"
  statistic           = "Sum"
  threshold           = "10"
  alarm_description   = "Lambda function ${each.key} error rate"
  
  dimensions = {
    FunctionName = aws_lambda_function.functions[each.key].function_name
  }
  
  tags = {
    Name        = "${var.name_prefix}-${each.key}-errors"
    Environment = var.environment
    Application = "lambda"
    Function    = each.key
  }
}

resource "aws_cloudwatch_metric_alarm" "lambda_duration" {
  for_each = var.functions
  
  alarm_name          = "${var.name_prefix}-${each.key}-duration"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = "2"
  metric_name         = "Duration"
  namespace           = "AWS/Lambda"
  period              = "300"
  statistic           = "Average"
  threshold           = each.value.timeout * 0.8 * 1000 # 80% of timeout in milliseconds
  alarm_description   = "Lambda function ${each.key} duration"
  
  dimensions = {
    FunctionName = aws_lambda_function.functions[each.key].function_name
  }
  
  tags = {
    Name        = "${var.name_prefix}-${each.key}-duration"
    Environment = var.environment
    Application = "lambda"
    Function    = each.key
  }
}

# Outputs
output "functions" {
  description = "Map of Lambda functions"
  value = {
    for k, v in aws_lambda_function.functions : k => {
      function_name = v.function_name
      function_arn  = v.arn
      invoke_arn    = v.invoke_arn
    }
  }
}

output "security_group_id" {
  description = "Security group ID for Lambda functions"
  value       = aws_security_group.lambda.id
}

output "role_arn" {
  description = "IAM role ARN for Lambda functions"
  value       = aws_iam_role.lambda.arn
}

output "log_group_names" {
  description = "CloudWatch log group names for Lambda functions"
  value = {
    for k, v in aws_cloudwatch_log_group.lambda : k => v.name
  }
}