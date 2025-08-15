# API Gateway Module for MindStream Glass
# Creates REST and WebSocket APIs with rate limiting and performance optimization

variable "name_prefix" {
  description = "Prefix for resource names"
  type        = string
}

variable "environment" {
  description = "Environment name"
  type        = string
}

variable "allowed_origins" {
  description = "Allowed CORS origins"
  type        = list(string)
}

variable "lambda_functions" {
  description = "Map of Lambda functions to integrate"
  type = map(object({
    function_name = string
    function_arn  = string
    invoke_arn    = string
  }))
}

variable "throttle_rate_limit" {
  description = "Request rate limit per second"
  type        = number
  default     = 1000
}

variable "throttle_burst_limit" {
  description = "Burst limit for requests"
  type        = number
  default     = 2000
}

variable "enable_caching" {
  description = "Enable API Gateway caching"
  type        = bool
  default     = true
}

variable "enable_tracing" {
  description = "Enable X-Ray tracing"
  type        = bool
  default     = true
}

# Data sources
data "aws_region" "current" {}
data "aws_caller_identity" "current" {}

# REST API Gateway
resource "aws_api_gateway_rest_api" "main" {
  name        = "${var.name_prefix}-api"
  description = "MindStream Glass REST API"
  
  endpoint_configuration {
    types = ["REGIONAL"]
  }
  
  # Binary media types for file uploads
  binary_media_types = [
    "application/octet-stream",
    "image/*",
    "audio/*",
    "video/*"
  ]
  
  tags = {
    Name        = "${var.name_prefix}-rest-api"
    Environment = var.environment
    Application = "api-gateway"
  }
}

# API Gateway Deployment
resource "aws_api_gateway_deployment" "main" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  
  # Force redeployment when resources change
  triggers = {
    redeployment = sha1(jsonencode([
      aws_api_gateway_resource.auth.id,
      aws_api_gateway_resource.ai.id,
      aws_api_gateway_resource.realtime.id,
      aws_api_gateway_method.auth_post.id,
      aws_api_gateway_method.ai_post.id,
      aws_api_gateway_method.realtime_post.id,
    ]))
  }
  
  lifecycle {
    create_before_destroy = true
  }
}

# API Gateway Stage
resource "aws_api_gateway_stage" "main" {
  deployment_id = aws_api_gateway_deployment.main.id
  rest_api_id   = aws_api_gateway_rest_api.main.id
  stage_name    = var.environment
  
  # Performance and monitoring
  xray_tracing_enabled = var.enable_tracing
  
  # Caching configuration
  cache_cluster_enabled = var.enable_caching
  cache_cluster_size    = var.enable_caching ? (var.environment == "prod" ? "1.6" : "0.5") : null
  
  # Throttling
  throttle_settings {
    rate_limit  = var.throttle_rate_limit
    burst_limit = var.throttle_burst_limit
  }
  
  tags = {
    Name        = "${var.name_prefix}-api-stage-${var.environment}"
    Environment = var.environment
    Application = "api-gateway"
  }
}

# Method Settings for performance optimization
resource "aws_api_gateway_method_settings" "main" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  stage_name  = aws_api_gateway_stage.main.stage_name
  method_path = "*/*"
  
  settings {
    # Metrics and logging
    metrics_enabled    = true
    logging_level      = var.environment == "prod" ? "INFO" : "ERROR"
    data_trace_enabled = var.environment != "prod"
    
    # Throttling
    throttling_rate_limit   = var.throttle_rate_limit
    throttling_burst_limit  = var.throttle_burst_limit
    
    # Caching
    caching_enabled      = var.enable_caching
    cache_ttl_in_seconds = var.enable_caching ? 300 : 0
    cache_data_encrypted = var.enable_caching
  }
}

# CORS Configuration
resource "aws_api_gateway_gateway_response" "cors" {
  for_each = {
    "DEFAULT_4XX" = {
      status_code = "400"
      type        = "DEFAULT_4XX"
    }
    "DEFAULT_5XX" = {
      status_code = "500"
      type        = "DEFAULT_5XX"
    }
  }
  
  rest_api_id   = aws_api_gateway_rest_api.main.id
  response_type = each.value.type
  
  response_parameters = {
    "gatewayresponse.header.Access-Control-Allow-Origin"  = "'*'"
    "gatewayresponse.header.Access-Control-Allow-Headers" = "'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token'"
    "gatewayresponse.header.Access-Control-Allow-Methods" = "'DELETE,GET,HEAD,OPTIONS,PATCH,POST,PUT'"
  }
}

# API Resources and Methods
resource "aws_api_gateway_resource" "auth" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_rest_api.main.root_resource_id
  path_part   = "auth"
}

resource "aws_api_gateway_resource" "ai" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_rest_api.main.root_resource_id
  path_part   = "ai"
}

resource "aws_api_gateway_resource" "realtime" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_rest_api.main.root_resource_id
  path_part   = "realtime"
}

# Auth Methods
resource "aws_api_gateway_method" "auth_post" {
  rest_api_id   = aws_api_gateway_rest_api.main.id
  resource_id   = aws_api_gateway_resource.auth.id
  http_method   = "POST"
  authorization = "NONE"
  
  request_validator_id = aws_api_gateway_request_validator.main.id
}

resource "aws_api_gateway_method" "auth_options" {
  rest_api_id   = aws_api_gateway_rest_api.main.id
  resource_id   = aws_api_gateway_resource.auth.id
  http_method   = "OPTIONS"
  authorization = "NONE"
}

# AI Methods
resource "aws_api_gateway_method" "ai_post" {
  rest_api_id   = aws_api_gateway_rest_api.main.id
  resource_id   = aws_api_gateway_resource.ai.id
  http_method   = "POST"
  authorization = "NONE" # TODO: Add proper authentication
  
  request_validator_id = aws_api_gateway_request_validator.main.id
}

resource "aws_api_gateway_method" "ai_options" {
  rest_api_id   = aws_api_gateway_rest_api.main.id
  resource_id   = aws_api_gateway_resource.ai.id
  http_method   = "OPTIONS"
  authorization = "NONE"
}

# Realtime Methods
resource "aws_api_gateway_method" "realtime_post" {
  rest_api_id   = aws_api_gateway_rest_api.main.id
  resource_id   = aws_api_gateway_resource.realtime.id
  http_method   = "POST"
  authorization = "NONE" # TODO: Add proper authentication
  
  request_validator_id = aws_api_gateway_request_validator.main.id
}

resource "aws_api_gateway_method" "realtime_options" {
  rest_api_id   = aws_api_gateway_rest_api.main.id
  resource_id   = aws_api_gateway_resource.realtime.id
  http_method   = "OPTIONS"
  authorization = "NONE"
}

# Request Validator
resource "aws_api_gateway_request_validator" "main" {
  name                        = "${var.name_prefix}-validator"
  rest_api_id                = aws_api_gateway_rest_api.main.id
  validate_request_body       = true
  validate_request_parameters = true
}

# Lambda Integrations
resource "aws_api_gateway_integration" "auth" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.auth.id
  http_method = aws_api_gateway_method.auth_post.http_method
  
  integration_http_method = "POST"
  type                   = "AWS_PROXY"
  uri                    = var.lambda_functions["auth_service"].invoke_arn
  
  # Performance optimization
  timeout_milliseconds = 29000
}

resource "aws_api_gateway_integration" "ai" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.ai.id
  http_method = aws_api_gateway_method.ai_post.http_method
  
  integration_http_method = "POST"
  type                   = "AWS_PROXY"
  uri                    = var.lambda_functions["ai_proxy"].invoke_arn
  
  # Long timeout for AI processing
  timeout_milliseconds = 29000
}

resource "aws_api_gateway_integration" "realtime" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.realtime.id
  http_method = aws_api_gateway_method.realtime_post.http_method
  
  integration_http_method = "POST"
  type                   = "AWS_PROXY"
  uri                    = var.lambda_functions["realtime_processor"].invoke_arn
  
  timeout_milliseconds = 29000
}

# OPTIONS Method Integrations (for CORS)
resource "aws_api_gateway_integration" "auth_options" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.auth.id
  http_method = aws_api_gateway_method.auth_options.http_method
  
  type = "MOCK"
  
  request_templates = {
    "application/json" = jsonencode({
      statusCode = 200
    })
  }
}

resource "aws_api_gateway_integration" "ai_options" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.ai.id
  http_method = aws_api_gateway_method.ai_options.http_method
  
  type = "MOCK"
  
  request_templates = {
    "application/json" = jsonencode({
      statusCode = 200
    })
  }
}

resource "aws_api_gateway_integration" "realtime_options" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.realtime.id
  http_method = aws_api_gateway_method.realtime_options.http_method
  
  type = "MOCK"
  
  request_templates = {
    "application/json" = jsonencode({
      statusCode = 200
    })
  }
}

# OPTIONS Method Responses
resource "aws_api_gateway_method_response" "auth_options" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.auth.id
  http_method = aws_api_gateway_method.auth_options.http_method
  status_code = "200"
  
  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = true
    "method.response.header.Access-Control-Allow-Methods" = true
    "method.response.header.Access-Control-Allow-Origin"  = true
  }
}

resource "aws_api_gateway_integration_response" "auth_options" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.auth.id
  http_method = aws_api_gateway_method.auth_options.http_method
  status_code = aws_api_gateway_method_response.auth_options.status_code
  
  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = "'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token'"
    "method.response.header.Access-Control-Allow-Methods" = "'DELETE,GET,HEAD,OPTIONS,PATCH,POST,PUT'"
    "method.response.header.Access-Control-Allow-Origin"  = "'*'"
  }
}

# Repeat for other OPTIONS methods (ai and realtime)
resource "aws_api_gateway_method_response" "ai_options" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.ai.id
  http_method = aws_api_gateway_method.ai_options.http_method
  status_code = "200"
  
  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = true
    "method.response.header.Access-Control-Allow-Methods" = true
    "method.response.header.Access-Control-Allow-Origin"  = true
  }
}

resource "aws_api_gateway_integration_response" "ai_options" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.ai.id
  http_method = aws_api_gateway_method.ai_options.http_method
  status_code = aws_api_gateway_method_response.ai_options.status_code
  
  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = "'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token'"
    "method.response.header.Access-Control-Allow-Methods" = "'DELETE,GET,HEAD,OPTIONS,PATCH,POST,PUT'"
    "method.response.header.Access-Control-Allow-Origin"  = "'*'"
  }
}

resource "aws_api_gateway_method_response" "realtime_options" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.realtime.id
  http_method = aws_api_gateway_method.realtime_options.http_method
  status_code = "200"
  
  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = true
    "method.response.header.Access-Control-Allow-Methods" = true
    "method.response.header.Access-Control-Allow-Origin"  = true
  }
}

resource "aws_api_gateway_integration_response" "realtime_options" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.realtime.id
  http_method = aws_api_gateway_method.realtime_options.http_method
  status_code = aws_api_gateway_method_response.realtime_options.status_code
  
  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = "'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token'"
    "method.response.header.Access-Control-Allow-Methods" = "'DELETE,GET,HEAD,OPTIONS,PATCH,POST,PUT'"
    "method.response.header.Access-Control-Allow-Origin"  = "'*'"
  }
}

# WebSocket API Gateway
resource "aws_apigatewayv2_api" "websocket" {
  name                       = "${var.name_prefix}-websocket"
  protocol_type             = "WEBSOCKET"
  route_selection_expression = "$request.body.action"
  
  cors_configuration {
    allow_credentials = true
    allow_headers     = ["*"]
    allow_methods     = ["*"]
    allow_origins     = var.allowed_origins
    expose_headers    = ["*"]
    max_age          = 86400
  }
  
  tags = {
    Name        = "${var.name_prefix}-websocket-api"
    Environment = var.environment
    Application = "websocket"
  }
}

# WebSocket Stage
resource "aws_apigatewayv2_stage" "websocket" {
  api_id      = aws_apigatewayv2_api.websocket.id
  name        = var.environment
  auto_deploy = true
  
  # Performance settings
  default_route_settings {
    throttling_rate_limit   = var.throttle_rate_limit
    throttling_burst_limit  = var.throttle_burst_limit
    detailed_metrics_enabled = true
  }
  
  tags = {
    Name        = "${var.name_prefix}-websocket-stage"
    Environment = var.environment
    Application = "websocket"
  }
}

# WebSocket Routes
resource "aws_apigatewayv2_route" "connect" {
  api_id    = aws_apigatewayv2_api.websocket.id
  route_key = "$connect"
  target    = "integrations/${aws_apigatewayv2_integration.websocket.id}"
  
  authorization_type = "NONE" # TODO: Add proper authorization
}

resource "aws_apigatewayv2_route" "disconnect" {
  api_id    = aws_apigatewayv2_api.websocket.id
  route_key = "$disconnect"
  target    = "integrations/${aws_apigatewayv2_integration.websocket.id}"
}

resource "aws_apigatewayv2_route" "default" {
  api_id    = aws_apigatewayv2_api.websocket.id
  route_key = "$default"
  target    = "integrations/${aws_apigatewayv2_integration.websocket.id}"
}

# WebSocket Integration
resource "aws_apigatewayv2_integration" "websocket" {
  api_id           = aws_apigatewayv2_api.websocket.id
  integration_type = "AWS_PROXY"
  integration_uri  = var.lambda_functions["websocket_handler"].invoke_arn
  
  # Performance optimization
  timeout_milliseconds = 29000
}

# Usage Plan for rate limiting and monitoring
resource "aws_api_gateway_usage_plan" "main" {
  name = "${var.name_prefix}-usage-plan"
  
  api_stages {
    api_id = aws_api_gateway_rest_api.main.id
    stage  = aws_api_gateway_stage.main.stage_name
  }
  
  quota_settings {
    limit  = var.environment == "prod" ? 1000000 : 100000 # Requests per period
    period = "DAY"
  }
  
  throttle_settings {
    rate_limit  = var.throttle_rate_limit
    burst_limit = var.throttle_burst_limit
  }
  
  tags = {
    Name        = "${var.name_prefix}-usage-plan"
    Environment = var.environment
    Application = "api-gateway"
  }
}

# API Key for external integrations
resource "aws_api_gateway_api_key" "main" {
  name = "${var.name_prefix}-api-key"
  
  tags = {
    Name        = "${var.name_prefix}-api-key"
    Environment = var.environment
    Application = "api-gateway"
  }
}

resource "aws_api_gateway_usage_plan_key" "main" {
  key_id        = aws_api_gateway_api_key.main.id
  key_type      = "API_KEY"
  usage_plan_id = aws_api_gateway_usage_plan.main.id
}

# CloudWatch Log Group for API Gateway
resource "aws_cloudwatch_log_group" "api_gateway" {
  name              = "/aws/apigateway/${var.name_prefix}"
  retention_in_days = var.environment == "prod" ? 14 : 7
  
  tags = {
    Name        = "${var.name_prefix}-api-gateway-logs"
    Environment = var.environment
    Application = "api-gateway"
  }
}

# Outputs
output "rest_api_id" {
  description = "REST API Gateway ID"
  value       = aws_api_gateway_rest_api.main.id
}

output "rest_api_url" {
  description = "REST API Gateway URL"
  value       = "https://${aws_api_gateway_rest_api.main.id}.execute-api.${data.aws_region.current.name}.amazonaws.com/${aws_api_gateway_stage.main.stage_name}"
}

output "websocket_api_id" {
  description = "WebSocket API Gateway ID"
  value       = aws_apigatewayv2_api.websocket.id
}

output "websocket_api_url" {
  description = "WebSocket API Gateway URL"
  value       = "wss://${aws_apigatewayv2_api.websocket.id}.execute-api.${data.aws_region.current.name}.amazonaws.com/${aws_apigatewayv2_stage.websocket.name}"
}

output "api_domain_name" {
  description = "API Gateway domain name for CloudFront origin"
  value       = "${aws_api_gateway_rest_api.main.id}.execute-api.${data.aws_region.current.name}.amazonaws.com"
}

output "api_key" {
  description = "API Key for external integrations"
  value       = aws_api_gateway_api_key.main.value
  sensitive   = true
}

output "usage_plan_id" {
  description = "Usage plan ID"
  value       = aws_api_gateway_usage_plan.main.id
}