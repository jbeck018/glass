# MindStream Glass AWS Infrastructure

This Terraform configuration deploys a comprehensive, production-ready AWS infrastructure for MindStream Glass with sub-100ms response times and support for 10,000+ concurrent users.

## Architecture Overview

### Core Components

- **Lambda Functions**: 5 optimized functions with provisioned concurrency
  - `auth_service`: Authentication and authorization
  - `websocket_handler`: WebSocket connection management
  - `ai_proxy`: AI service proxy and processing
  - `realtime_processor`: Real-time message processing
  - `workflow_trigger`: durable-flow workflow orchestration

- **API Gateway**: REST and WebSocket APIs with rate limiting
  - WebSocket API for real-time communication
  - REST API for standard HTTP operations
  - CORS configuration for web applications
  - Rate limiting and throttling

- **ECS Fargate**: Auto-scaling durable-flow workers
  - Containerized workflow orchestration
  - Auto-scaling based on CPU/memory utilization
  - Spot instance support for cost optimization

- **ElastiCache Redis**: High-performance session caching
  - Multi-AZ cluster for high availability
  - Encryption at rest and in transit
  - Performance monitoring and alerting

- **DynamoDB**: High-velocity data storage
  - Real-time messages with TTL
  - WebSocket connection tracking
  - Workflow state management for durable-flow

- **S3 + CloudFront**: Global content delivery
  - Static asset hosting with CDN
  - User upload management
  - Global edge locations for sub-100ms response

- **VPC**: Secure networking foundation
  - Multi-AZ deployment across 3 availability zones
  - Public, private, and database subnets
  - VPC endpoints for AWS service access
  - NAT gateways for outbound connectivity

### External Integrations

- **Supabase**: Primary database and authentication
- **durable-flow**: Workflow orchestration engine

## Cost Optimization Features

### Development Environment
- Single NAT gateway
- Spot instances for ECS
- Minimal provisioned concurrency
- Basic monitoring and logging
- **Estimated Monthly Cost**: $150-300

### Production Environment
- Multi-AZ deployment with high availability
- Optimized instance types and auto-scaling
- Global CloudFront distribution
- Comprehensive monitoring and alerting
- **Estimated Monthly Cost**: $800-1,500

### Cost Savings Strategies
1. **Spot Instances**: Up to 70% savings on ECS workloads
2. **Provisioned Concurrency**: Only where needed for performance
3. **S3 Lifecycle Policies**: Automatic archival of old data
4. **CloudFront Caching**: Reduced origin requests
5. **Auto-scaling**: Pay only for what you use

## Performance Optimizations

### Sub-100ms Response Times
- **Lambda Provisioned Concurrency**: Eliminates cold starts
- **ElastiCache Redis**: In-memory caching for session data
- **CloudFront CDN**: Global edge cache with 400+ locations
- **VPC Endpoints**: Private AWS service access
- **DynamoDB On-Demand**: Automatic scaling for high throughput

### 10,000+ Concurrent Users
- **API Gateway Throttling**: 10,000 RPS with burst capacity
- **WebSocket Connections**: Tracked in DynamoDB with auto-cleanup
- **ECS Auto-scaling**: Scale to 20+ containers under load
- **Redis Clustering**: Multi-node setup for high availability
- **Load Balancer**: Application Load Balancer with health checks

## Security Features

### Data Protection
- **Encryption at Rest**: All storage encrypted (S3, DynamoDB, ElastiCache)
- **Encryption in Transit**: TLS 1.2+ for all communications
- **VPC Isolation**: Private subnets for compute resources
- **Security Groups**: Least-privilege network access

### Access Control
- **IAM Roles**: Least-privilege permissions for all resources
- **Secrets Manager**: Secure credential storage
- **WAF Integration**: Web Application Firewall (production)
- **VPC Flow Logs**: Network traffic monitoring (production)

## Monitoring and Alerting

### CloudWatch Metrics
- Lambda duration and error rates
- API Gateway response times and error codes
- ECS CPU and memory utilization
- Redis performance metrics
- DynamoDB throttling and capacity

### Alarms and Notifications
- SNS notifications for critical alerts
- Email alerts for production issues
- Slack integration (optional)
- Dashboard for operational visibility

## Deployment Guide

### Prerequisites

1. **AWS CLI** configured with appropriate credentials
2. **Terraform** >= 1.5 installed
3. **Supabase project** created and configured
4. **Domain and SSL certificate** (for production)

### Initial Setup

```bash
# Clone the repository
cd terraform

# Initialize Terraform
terraform init

# Create workspace for environment
terraform workspace new dev
terraform workspace select dev
```

### Development Deployment

```bash
# Copy and customize the dev configuration
cp environments/dev.tfvars.example environments/dev.tfvars

# Edit dev.tfvars with your Supabase credentials and settings
vim environments/dev.tfvars

# Plan the deployment
terraform plan -var-file="environments/dev.tfvars"

# Apply the configuration
terraform apply -var-file="environments/dev.tfvars"
```

### Production Deployment

```bash
# Create production workspace
terraform workspace new prod
terraform workspace select prod

# Copy and customize the prod configuration
cp environments/prod.tfvars.example environments/prod.tfvars

# Edit prod.tfvars with production values
vim environments/prod.tfvars

# Plan the deployment
terraform plan -var-file="environments/prod.tfvars"

# Apply the configuration
terraform apply -var-file="environments/prod.tfvars"
```

## Configuration

### Required Variables

```hcl
# Supabase Integration
supabase_url         = "https://your-project.supabase.co"
supabase_anon_key    = "your-anon-key"
supabase_service_key = "your-service-key"

# durable-flow Configuration
durable_flow_image = "durableflow/worker:latest"
```

### Environment-Specific Customization

Edit the appropriate `.tfvars` file:

- `environments/dev.tfvars` - Development settings
- `environments/prod.tfvars` - Production settings

Key configuration areas:
- **Performance**: Provisioned concurrency, instance types, auto-scaling
- **Cost**: Spot instances, NAT gateway configuration, monitoring level
- **Security**: WAF, enhanced monitoring, deletion protection

## Post-Deployment Steps

### 1. Deploy Lambda Code

The infrastructure creates placeholder Lambda functions. Deploy your actual code:

```bash
# Package and deploy each function
aws lambda update-function-code \
  --function-name mindstream-dev-auth-service \
  --zip-file fileb://auth-service.zip

# Repeat for other functions
```

### 2. Configure DNS

Point your domain to the CloudFront distribution:

```bash
# Get CloudFront domain from Terraform output
terraform output cloudfront_domain_name

# Create CNAME record: app.yourdomain.com -> d123xyz.cloudfront.net
```

### 3. Update Supabase Configuration

Configure Supabase with the new AWS endpoints:

- REST API endpoint for server-side calls
- WebSocket endpoint for real-time features
- S3 bucket URLs for file uploads

### 4. Deploy durable-flow Workers

Build and deploy your durable-flow worker container:

```bash
# Build and push to ECR or Docker Hub
docker build -t durableflow/worker:v1.0.0 .
docker push durableflow/worker:v1.0.0

# Update ECS service with new image
aws ecs update-service \
  --cluster mindstream-dev-cluster \
  --service mindstream-dev-durable-flow-service \
  --force-new-deployment
```

### 5. Test and Monitor

- Verify API endpoints are responding
- Test WebSocket connections
- Monitor CloudWatch dashboards
- Validate auto-scaling behavior

## Troubleshooting

### Common Issues

1. **Lambda Cold Starts**: Increase provisioned concurrency
2. **Redis Connection Issues**: Check security group rules
3. **High Costs**: Review auto-scaling policies and spot instance usage
4. **API Gateway Throttling**: Adjust rate limits in variables

### Debugging Tools

```bash
# Check Lambda logs
aws logs tail /aws/lambda/mindstream-dev-auth-service --follow

# Monitor ECS service health
aws ecs describe-services --cluster mindstream-dev-cluster

# View API Gateway metrics
aws cloudwatch get-metric-statistics \
  --namespace AWS/ApiGateway \
  --metric-name Count \
  --start-time 2023-01-01T00:00:00Z \
  --end-time 2023-01-01T23:59:59Z \
  --period 3600 \
  --statistics Sum
```

## Cleanup

To destroy the infrastructure:

```bash
# Development
terraform workspace select dev
terraform destroy -var-file="environments/dev.tfvars"

# Production (be very careful!)
terraform workspace select prod
terraform destroy -var-file="environments/prod.tfvars"
```

## Support

For issues or questions:

1. Check the [troubleshooting section](#troubleshooting)
2. Review CloudWatch logs and metrics
3. Consult AWS documentation for service-specific issues
4. Open an issue in the project repository

## License

This infrastructure code is part of the MindStream Glass project. See the main project LICENSE file for details.