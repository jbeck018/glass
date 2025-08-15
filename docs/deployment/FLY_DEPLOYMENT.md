# Fly.io Deployment Guide for MindStream Glass

## Overview

This guide covers deploying MindStream Glass with TrailBase to Fly.io for optimal performance in the US market. Fly.io provides SQLite-optimized infrastructure with global edge deployment capabilities.

## Why Fly.io for MindStream Glass?

### Performance Advantages
- **SQLite Optimization**: Native LiteFS support for distributed SQLite
- **Edge Network**: 30+ global regions with automatic replication
- **Low Latency**: Sub-10ms response times across US regions
- **Direct SSD Access**: No network overhead for database operations

### Cost Benefits
- **Generous Free Tier**: 3 VMs, 3GB storage, 160GB transfer
- **Pay-as-you-go**: No minimum fees, scale with usage
- **Efficient Resource Usage**: TrailBase's lightweight footprint maximizes value

### Technical Alignment
- **Firecracker MicroVMs**: Fast cold starts for real-time sales calls
- **Built-in Persistence**: Volumes for SQLite data durability
- **Automatic SSL**: Zero-configuration HTTPS
- **Health Checks**: Built-in monitoring and auto-restart

## Prerequisites

1. **Fly CLI Installation**
```bash
# macOS
brew install flyctl

# Linux/WSL
curl -L https://fly.io/install.sh | sh

# Windows
powershell -Command "iwr https://fly.io/install.ps1 -useb | iex"
```

2. **Fly Account Setup**
```bash
fly auth signup  # For new users
# OR
fly auth login   # For existing users
```

## Deployment Architecture

```
┌─────────────────────────────────────────┐
│          Fly.io Edge Network            │
├─────────────────────────────────────────┤
│                                         │
│  ┌──────────────┐  ┌──────────────┐   │
│  │   Primary    │  │   Replica    │   │
│  │  (ord - IL)  │  │  (sea - WA)  │   │
│  │              │  │              │   │
│  │  TrailBase   │  │  TrailBase   │   │
│  │      +       │  │      +       │   │
│  │   SQLite     │  │   SQLite     │   │
│  │              │  │   (LiteFS)   │   │
│  └──────────────┘  └──────────────┘   │
│                                         │
│  ┌──────────────┐  ┌──────────────┐   │
│  │   Replica    │  │   Replica    │   │
│  │  (lax - CA)  │  │  (ewr - NJ)  │   │
│  │              │  │              │   │
│  │  TrailBase   │  │  TrailBase   │   │
│  │      +       │  │      +       │   │
│  │   SQLite     │  │   SQLite     │   │
│  │   (LiteFS)   │  │   (LiteFS)   │   │
│  └──────────────┘  └──────────────┘   │
│                                         │
└─────────────────────────────────────────┘
```

## Step-by-Step Deployment

### 1. Initialize Fly Application

```bash
cd /path/to/glass
fly launch --no-deploy --name mindstream-trailbase
```

This creates the initial `fly.toml` configuration.

### 2. Configure Persistent Storage

```bash
# Create volume for SQLite database (10GB recommended)
fly volumes create data --size 10 --region ord

# For multi-region setup (optional)
fly volumes create data --size 10 --region sea
fly volumes create data --size 10 --region lax
fly volumes create data --size 10 --region ewr
```

### 3. Set Environment Variables

```bash
# TrailBase configuration
fly secrets set TRAILBASE_URL="https://mindstream-trailbase.fly.dev"
fly secrets set TRAILBASE_API_KEY="$(openssl rand -hex 32)"
fly secrets set TRAILBASE_ADMIN_EMAIL="admin@mindstream.ai"
fly secrets set TRAILBASE_ADMIN_PASSWORD="$(openssl rand -base64 32)"

# Application configuration
fly secrets set NODE_ENV="production"
fly secrets set JWT_SECRET="$(openssl rand -hex 64)"
fly secrets set ENCRYPTION_KEY="$(openssl rand -hex 32)"

# Optional: External services
fly secrets set OPENAI_API_KEY="your-key-here"
fly secrets set ANTHROPIC_API_KEY="your-key-here"
```

### 4. Deploy Application

```bash
# Initial deployment
fly deploy

# Monitor deployment
fly logs

# Check application status
fly status
```

### 5. Configure Custom Domain

```bash
# Add your domain
fly certs add app.mindstream.ai

# View DNS instructions
fly certs show app.mindstream.ai
```

Add the following DNS records to your domain:
- A record: `app` → Fly.io IPv4 address
- AAAA record: `app` → Fly.io IPv6 address

### 6. Enable Auto-scaling

```bash
# Set minimum and maximum instances
fly autoscale set min=2 max=10

# Configure scaling triggers
fly autoscale show
```

## Multi-Region Deployment

### Enable LiteFS for SQLite Replication

1. Update `fly.toml` with LiteFS configuration (see fly.toml file)
2. Deploy to multiple regions:

```bash
# Add regions
fly regions add sea lax ewr

# Deploy
fly deploy

# Check regional status
fly status
```

### Regional Routing

Fly.io automatically routes users to the nearest region. For explicit control:

```bash
# Set primary region
fly regions set ord --primary

# View current regions
fly regions list
```

## Monitoring and Maintenance

### Health Monitoring

```bash
# View application logs
fly logs

# SSH into container
fly ssh console

# Check TrailBase status
fly ssh console -C "curl http://localhost:8080/_/health"
```

### Database Backups

```bash
# Manual backup
fly ssh console -C "sqlite3 /data/main.db '.backup /data/backup.db'"

# Download backup
fly ssh sftp get /data/backup.db ./backup.db
```

### Automated Backups

Configure in `fly.toml`:
```toml
[processes]
app = "trail run"
backup = "backup.sh"

[experimental]
  [[vm]]
    memory = "512"
    cpus = 1
```

## Performance Optimization

### 1. Connection Pooling
- TrailBase handles this automatically
- No additional configuration needed

### 2. Caching Strategy
- Enable HTTP caching headers
- Use Fly's built-in edge caching

### 3. Resource Allocation
```bash
# Scale VM size for production
fly scale vm shared-cpu-2x --memory 1024
```

## Cost Optimization

### Estimated Monthly Costs

| Component | Free Tier | Production | Scale |
|-----------|-----------|------------|-------|
| VMs (3x shared) | $0 | $5.70/mo each | $17.10 |
| Storage (10GB) | $0 | $1.50/mo | $1.50 |
| Bandwidth (160GB) | $0 | Included | $0 |
| **Total** | **$0** | **~$7.20** | **~$18.60** |

### Tips for Cost Reduction
1. Use shared VMs for development/staging
2. Enable auto-stop for inactive periods
3. Optimize database queries to reduce CPU usage
4. Use regional deployments strategically

## Troubleshooting

### Common Issues

1. **Database Lock Errors**
   - Solution: Ensure WAL mode is enabled
   - Check: `fly ssh console -C "sqlite3 /data/main.db 'PRAGMA journal_mode;'"`

2. **High Memory Usage**
   - Solution: Scale VM memory
   - Command: `fly scale memory 1024`

3. **Slow Response Times**
   - Check region placement: `fly regions list`
   - Add regions closer to users: `fly regions add <region>`

### Debug Commands

```bash
# Check application metrics
fly dashboard metrics

# View recent deployments
fly releases

# Rollback to previous version
fly deploy --image <previous-image>

# Check secrets (names only)
fly secrets list
```

## Security Best Practices

1. **Regular Updates**
```bash
# Update TrailBase
fly deploy --build-arg TRAILBASE_VERSION=latest
```

2. **Access Control**
- Use Fly's built-in authentication for admin access
- Implement application-level auth for users

3. **Monitoring**
- Set up alerts for unusual activity
- Monitor database size and growth

4. **Backup Strategy**
- Daily automated backups
- Test restore procedures regularly

## Production Checklist

- [ ] Configure custom domain with SSL
- [ ] Set up automated backups
- [ ] Configure monitoring alerts
- [ ] Enable auto-scaling
- [ ] Set up multi-region deployment
- [ ] Configure rate limiting
- [ ] Test disaster recovery
- [ ] Document runbooks
- [ ] Set up error tracking (Sentry)
- [ ] Configure log aggregation

## Support and Resources

- **Fly.io Documentation**: https://fly.io/docs
- **TrailBase Documentation**: https://trailbase.io/docs
- **MindStream Glass Issues**: https://github.com/mindstream-ai/glass/issues
- **Fly.io Status**: https://status.fly.io
- **Community Forum**: https://community.fly.io

## Next Steps

1. Complete local testing
2. Deploy to staging environment
3. Run performance benchmarks
4. Deploy to production
5. Monitor and optimize

For questions or issues, please refer to the troubleshooting section or open an issue in the GitHub repository.