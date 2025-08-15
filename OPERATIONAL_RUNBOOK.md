# MindStream Glass Operational Runbook

## 🎯 Overview

This runbook provides operational procedures for managing MindStream Glass in production, including monitoring, maintenance, troubleshooting, and scaling operations.

## 📊 Daily Operations

### Morning Health Check

```bash
#!/bin/bash
# daily-health-check.sh

echo "🌅 MindStream Glass Daily Health Check"
echo "====================================="

# 1. Check application status
echo "📱 Application Status:"
fly status --app mindstream-trailbase

# 2. Verify health endpoint
echo "🏥 Health Endpoint Check:"
curl -f https://mindstream-trailbase.fly.dev/_/health || echo "❌ Health check failed"

# 3. Check database integrity
echo "🗄️ Database Integrity:"
fly ssh console --app mindstream-trailbase -C "sqlite3 /data/main.db 'PRAGMA integrity_check;'"

# 4. Monitor resource usage
echo "💾 Resource Usage:"
fly metrics --app mindstream-trailbase

# 5. Check recent errors
echo "🚨 Recent Errors (last 1 hour):"
fly logs --app mindstream-trailbase --select error | head -10

echo "✅ Daily health check completed"
```

### Key Metrics Dashboard

**Real-time Monitoring:**
- Response Time: Target < 500ms (95th percentile)
- Error Rate: Target < 1%
- Database Connections: Monitor < 80 active
- Memory Usage: Alert if > 80%
- WebSocket Connections: Track team collaboration usage

**Access Metrics:**
```bash
# View current metrics
curl https://mindstream-trailbase.fly.dev:9090/metrics

# Application status
fly status --app mindstream-trailbase

# Resource metrics
fly metrics --app mindstream-trailbase
```

## 🔧 Maintenance Procedures

### Weekly Maintenance

```bash
#!/bin/bash
# weekly-maintenance.sh

echo "🔧 Weekly Maintenance Routine"
echo "============================"

# 1. Database optimization
echo "🗄️ Database Optimization:"
fly ssh console --app mindstream-trailbase -C "
  sqlite3 /data/main.db 'PRAGMA optimize;'
  sqlite3 /data/main.db 'PRAGMA wal_checkpoint;'
"

# 2. Log rotation
echo "📝 Log Rotation:"
fly ssh console --app mindstream-trailbase -C "
  find /data/logs -name '*.log' -mtime +7 -delete
  journalctl --vacuum-time=7d
"

# 3. Backup verification
echo "💾 Backup Verification:"
./scripts/deploy/backup.sh --verify

# 4. Security scan
echo "🔒 Security Scan:"
fly ssh console --app mindstream-trailbase -C "
  # Check for unauthorized access attempts
  grep 'failed.*authentication' /data/logs/trailbase.log | tail -10
"

# 5. Team isolation validation
echo "👥 Team Isolation Check:"
fly ssh console --app mindstream-trailbase -C "
  cd /app && node scripts/test-team-isolation.js
"

echo "✅ Weekly maintenance completed"
```

### Monthly Maintenance

```bash
#!/bin/bash
# monthly-maintenance.sh

# 1. Database statistics update
sqlite3 /data/main.db "ANALYZE;"

# 2. Performance baseline update
node scripts/performance-baseline.js --update

# 3. Security audit
npm audit
npm audit fix

# 4. Dependency updates (careful with breaking changes)
npm outdated
# npm update (review first)

# 5. Backup retention cleanup
find /data/backups -name "*.db" -mtime +30 -delete
```

## 🚨 Incident Response

### Severity Levels

**P0 - Critical (< 15 minutes response)**
- Application completely down
- Data corruption detected
- Security breach

**P1 - High (< 1 hour response)**
- Performance degradation > 5 seconds response time
- Team collaboration features failing
- Database connection issues

**P2 - Medium (< 4 hours response)**
- Non-critical feature issues
- Minor performance degradation
- WebSocket connection problems

**P3 - Low (< 24 hours response)**
- UI glitches
- Documentation updates
- Enhancement requests

### Emergency Response Procedures

#### P0: Application Down

```bash
# 1. Immediate assessment
fly status --app mindstream-trailbase
fly logs --app mindstream-trailbase --select error

# 2. Check recent deployments
fly releases --app mindstream-trailbase

# 3. Rollback if recent deployment caused issue
fly rollback v[PREVIOUS_VERSION] --app mindstream-trailbase

# 4. If rollback doesn't work, restart instances
fly restart --app mindstream-trailbase

# 5. Scale up instances if needed
fly scale count 4 --app mindstream-trailbase

# 6. Monitor recovery
watch fly status --app mindstream-trailbase
```

#### P1: Performance Issues

```bash
# 1. Check resource usage
fly metrics --app mindstream-trailbase

# 2. Scale up memory if needed
fly scale memory 2048 --app mindstream-trailbase

# 3. Scale up instances
fly scale count 5 --app mindstream-trailbase

# 4. Check database performance
fly ssh console --app mindstream-trailbase -C "
  sqlite3 /data/main.db '.stats'
  sqlite3 /data/main.db 'PRAGMA compile_options;'
"

# 5. Analyze slow queries
grep 'slow query' /data/logs/trailbase.log
```

#### P2: Team Collaboration Issues

```bash
# 1. Check WebSocket connections
fly logs --app mindstream-trailbase | grep -i websocket

# 2. Test team isolation
node scripts/test-team-isolation.js

# 3. Restart WebSocket service (if separate)
# Or restart entire application
fly restart --app mindstream-trailbase

# 4. Monitor team features
curl -i -N \
  -H "Connection: Upgrade" \
  -H "Upgrade: websocket" \
  -H "Sec-WebSocket-Key: test" \
  -H "Sec-WebSocket-Version: 13" \
  https://mindstream-trailbase.fly.dev/ws
```

## 📈 Scaling Operations

### Auto-Scaling Configuration

Current configuration:
- Min instances: 2
- Max instances: 10
- Target requests per instance: 100
- Scale up when: CPU > 70% for 2 minutes
- Scale down when: CPU < 30% for 5 minutes

### Manual Scaling

```bash
# Scale instances based on load
fly scale count 5 --app mindstream-trailbase

# Scale memory for performance
fly scale memory 2048 --app mindstream-trailbase

# Add regions for global users
fly scale count 1 --region sea --app mindstream-trailbase  # Seattle
fly scale count 1 --region lax --app mindstream-trailbase  # Los Angeles
fly scale count 1 --region ewr --app mindstream-trailbase  # Newark
```

### Load Testing

```bash
# Before scaling events
npm run test:performance

# Stress test with curl
for i in {1..100}; do
  curl -s https://mindstream-trailbase.fly.dev/_/health &
done
wait

# Monitor during load test
fly metrics --app mindstream-trailbase
```

## 🔄 Deployment Operations

### Standard Deployment

```bash
# 1. Pre-deployment checks
npm run lint
npm run test:unit
npm run build:all

# 2. Deploy with canary strategy
fly deploy --app mindstream-trailbase --strategy canary

# 3. Monitor deployment
fly logs --app mindstream-trailbase

# 4. Validate deployment
curl https://mindstream-trailbase.fly.dev/_/health
node scripts/test-team-isolation.js --remote
```

### Emergency Rollback

```bash
# 1. List recent releases
fly releases --app mindstream-trailbase

# 2. Rollback to last known good version
fly rollback v[LAST_GOOD_VERSION] --app mindstream-trailbase

# 3. Verify rollback
fly status --app mindstream-trailbase
curl https://mindstream-trailbase.fly.dev/_/health

# 4. Scale up if needed during recovery
fly scale count 4 --app mindstream-trailbase
```

### Database Migration Deployment

```bash
# 1. Backup before migration
./scripts/deploy/backup.sh

# 2. Test migration on backup
cp /data/main.db /tmp/test.db
sqlite3 /tmp/test.db < new_migration.sql

# 3. Apply migration
./scripts/deploy/migrate.sh

# 4. Validate migration
node scripts/run-migrations.js --validate
```

## 🔒 Security Operations

### Access Management

```bash
# Rotate secrets periodically
fly secrets set JWT_SECRET=$(openssl rand -hex 64) --app mindstream-trailbase
fly secrets set ENCRYPTION_KEY=$(openssl rand -hex 32) --app mindstream-trailbase

# Monitor access logs
grep "authentication" /data/logs/trailbase.log | tail -50

# Check for suspicious activity
grep -E "(failed|unauthorized|blocked)" /data/logs/trailbase.log
```

### Security Monitoring

```bash
# Daily security check
grep -i "attack\|breach\|vulnerability" /data/logs/trailbase.log

# Check SSL certificate status
fly certs list --app mindstream-trailbase

# Validate team isolation
node scripts/test-team-isolation.js
```

## 💾 Backup and Recovery

### Automated Backups

Configured in `trailbase.config`:
- Daily backups at 2 AM UTC
- 7-day retention for local backups
- Optional S3 for long-term storage

### Manual Backup

```bash
# Create immediate backup
./scripts/deploy/backup.sh

# List available backups
ls -la /data/backups/

# Verify backup integrity
sqlite3 /data/backups/latest.db "PRAGMA integrity_check;"
```

### Recovery Procedures

```bash
# 1. Stop application
fly scale count 0 --app mindstream-trailbase

# 2. Restore from backup
fly ssh console --app mindstream-trailbase
cp /data/backups/[BACKUP_FILE].db /data/main.db

# 3. Verify restored database
sqlite3 /data/main.db "PRAGMA integrity_check;"

# 4. Restart application
fly scale count 2 --app mindstream-trailbase

# 5. Validate recovery
curl https://mindstream-trailbase.fly.dev/_/health
```

## 📊 Monitoring and Alerting

### Key Alerts to Configure

1. **Application Health**
   - Health endpoint returning non-200
   - Response time > 1 second
   - Error rate > 2%

2. **Resource Usage**
   - Memory usage > 85%
   - CPU usage > 80% for 5 minutes
   - Disk space > 90%

3. **Database**
   - Connection count > 90
   - Query time > 1 second
   - Backup failure

4. **Team Features**
   - WebSocket connection failures
   - Team isolation test failures
   - Collaboration service errors

### Monitoring Commands

```bash
# Real-time monitoring
watch fly status --app mindstream-trailbase

# Log monitoring
fly logs --app mindstream-trailbase --select error

# Performance monitoring
fly metrics --app mindstream-trailbase

# Database monitoring
fly ssh console --app mindstream-trailbase -C "
  sqlite3 /data/main.db '.stats'
"
```

## 🛠️ Troubleshooting Quick Reference

### Common Issues

| Issue | Symptoms | Quick Fix |
|-------|----------|-----------|
| High memory usage | Memory alerts, slow response | `fly scale memory 2048` |
| Database locks | Query timeouts | Restart application |
| WebSocket issues | Collaboration failures | Check `/ws` endpoint |
| SSL certificate | Browser warnings | `fly certs renew` |
| Team isolation | Cross-team data access | Run isolation tests |

### Diagnostic Commands

```bash
# Application diagnostics
fly status --app mindstream-trailbase
fly logs --app mindstream-trailbase | tail -100
curl -v https://mindstream-trailbase.fly.dev/_/health

# Database diagnostics
sqlite3 /data/main.db ".stats"
sqlite3 /data/main.db "PRAGMA integrity_check;"

# Network diagnostics
ping mindstream-trailbase.fly.dev
nslookup mindstream-trailbase.fly.dev
```

## 📞 Escalation Procedures

### Contact Information

- **On-call Engineer**: [Your on-call system]
- **Development Team**: [Team contact]
- **Infrastructure Team**: [Infrastructure contact]
- **Security Team**: [Security contact]

### Escalation Matrix

| Severity | Initial Response | Escalation Time | Escalation Contact |
|----------|------------------|-----------------|-------------------|
| P0 | On-call engineer | 15 minutes | Development lead |
| P1 | On-call engineer | 1 hour | Development team |
| P2 | Standard support | 4 hours | Team lead |
| P3 | Standard support | 24 hours | Product owner |

## 📚 Additional Resources

- [Production Deployment Guide](./PRODUCTION_DEPLOYMENT_GUIDE.md)
- [API Documentation](./docs/API_DOCUMENTATION.md)
- [Team Features Specification](./docs/migration/team-features-spec.md)
- [Troubleshooting Guide](./docs/TROUBLESHOOTING_GUIDE.md)
- [Fly.io Documentation](https://fly.io/docs/)
- [TrailBase Documentation](https://trailbase.io/docs/)

---

*This runbook should be updated as the system evolves. Last updated: August 15, 2025*