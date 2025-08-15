# MindStream Glass Troubleshooting Guide

*Comprehensive troubleshooting for team features, common issues, and performance optimization*

---

## Table of Contents

1. [Quick Diagnostic Tools](#quick-diagnostic-tools)
2. [Authentication & Access Issues](#authentication--access-issues)
3. [Team Management Problems](#team-management-problems)
4. [Real-Time Collaboration Issues](#real-time-collaboration-issues)
5. [Performance & Connectivity Problems](#performance--connectivity-problems)
6. [Data Synchronization Issues](#data-synchronization-issues)
7. [Integration Failures](#integration-failures)
8. [UI & Interface Problems](#ui--interface-problems)
9. [Mobile & Cross-Platform Issues](#mobile--cross-platform-issues)
10. [Advanced Troubleshooting](#advanced-troubleshooting)

---

## Quick Diagnostic Tools

### Health Check Dashboard

Access the built-in diagnostic dashboard to quickly identify issues:

```javascript
// In-app console commands for quick diagnostics
window.mindstreamDiagnostics = {
    // Check overall system health
    async checkHealth() {
        const health = await window.api.invoke('get-system-health');
        console.table(health);
        return health;
    },
    
    // Check team service status
    async checkTeamServices() {
        const status = await window.api.invoke('get-team-health');
        console.table(status);
        return status;
    },
    
    // Check network connectivity
    async checkConnectivity() {
        const tests = [
            { name: 'TrailBase API', url: 'https://api.mindstream.ai/health' },
            { name: 'WebSocket', url: 'wss://api.mindstream.ai/ws' },
            { name: 'Firebase Auth', url: 'https://identitytoolkit.googleapis.com' }
        ];
        
        const results = await Promise.all(tests.map(async test => {
            try {
                const start = Date.now();
                const response = await fetch(test.url);
                return {
                    ...test,
                    status: response.ok ? 'OK' : 'Failed',
                    latency: Date.now() - start
                };
            } catch (error) {
                return {
                    ...test,
                    status: 'Error',
                    error: error.message
                };
            }
        }));
        
        console.table(results);
        return results;
    },
    
    // Export diagnostic data
    async exportDiagnostics() {
        const data = {
            timestamp: new Date().toISOString(),
            system: await this.checkHealth(),
            teams: await this.checkTeamServices(),
            connectivity: await this.checkConnectivity(),
            userAgent: navigator.userAgent,
            windowInfo: {
                width: window.innerWidth,
                height: window.innerHeight,
                devicePixelRatio: window.devicePixelRatio
            }
        };
        
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `mindstream-diagnostics-${Date.now()}.json`;
        a.click();
        
        return data;
    }
};
```

### System Information Collection

```javascript
// Collect system information for support
async function collectSystemInfo() {
    const info = {
        app: {
            version: await window.api.invoke('get-app-version'),
            platform: await window.api.invoke('get-platform'),
            arch: await window.api.invoke('get-arch')
        },
        
        team: {
            currentTeam: await window.api.invoke('team:get-current'),
            userTeams: await window.api.invoke('team:get-user-teams'),
            permissions: await window.api.invoke('team:get-user-permissions')
        },
        
        performance: {
            memory: performance.memory ? {
                used: Math.round(performance.memory.usedJSHeapSize / 1024 / 1024),
                total: Math.round(performance.memory.totalJSHeapSize / 1024 / 1024),
                limit: Math.round(performance.memory.jsHeapSizeLimit / 1024 / 1024)
            } : 'Not available',
            
            timing: performance.timing ? {
                loadTime: performance.timing.loadEventEnd - performance.timing.navigationStart,
                domReady: performance.timing.domContentLoadedEventEnd - performance.timing.navigationStart
            } : 'Not available'
        },
        
        network: {
            connection: navigator.connection ? {
                effectiveType: navigator.connection.effectiveType,
                downlink: navigator.connection.downlink,
                rtt: navigator.connection.rtt
            } : 'Not available',
            online: navigator.onLine
        }
    };
    
    console.log('System Information:', info);
    return info;
}
```

---

## Authentication & Access Issues

### Issue: Cannot Log In to Team

**Symptoms:**
- "Authentication failed" error messages
- Login form doesn't respond
- Redirected back to login page

**Troubleshooting Steps:**

1. **Check Firebase Authentication Status**
   ```javascript
   // Check current auth state
   const authStatus = await window.api.invoke('check-auth-status');
   console.log('Auth Status:', authStatus);
   
   // Check if user exists in Firebase
   const userExists = await window.api.invoke('check-user-exists', email);
   console.log('User Exists:', userExists);
   ```

2. **Verify Network Connectivity**
   ```bash
   # Test Firebase connectivity
   curl -I https://identitytoolkit.googleapis.com
   
   # Test MindStream API
   curl -I https://api.mindstream.ai/health
   ```

3. **Clear Authentication Cache**
   ```javascript
   // Clear local auth cache
   await window.api.invoke('clear-auth-cache');
   
   // Force logout and re-login
   await window.api.invoke('logout');
   // Then attempt login again
   ```

**Common Solutions:**

| Issue | Solution |
|-------|----------|
| **Email not verified** | Check email for verification link, resend if needed |
| **Account disabled** | Contact administrator to re-enable account |
| **Invalid credentials** | Reset password through forgot password flow |
| **Network blocking** | Check firewall/proxy settings for Firebase domains |
| **Browser issues** | Clear browser cache, try incognito mode |

### Issue: Permission Denied Errors

**Symptoms:**
- "Insufficient permissions" messages
- Missing UI elements or buttons
- Actions fail with permission errors

**Troubleshooting Steps:**

1. **Check Current Permissions**
   ```javascript
   // Get current user permissions
   const permissions = await window.api.invoke('team:get-user-permissions', teamId);
   console.log('User Permissions:', permissions);
   
   // Check specific permission
   const canShare = await window.api.invoke('team:check-permission', {
       teamId: 'team_123',
       resource: 'sessions',
       action: 'share'
   });
   console.log('Can Share Sessions:', canShare);
   ```

2. **Verify Team Membership**
   ```javascript
   // Check team membership
   const teams = await window.api.invoke('team:get-user-teams');
   console.log('User Teams:', teams);
   
   // Get team details
   const teamDetails = await window.api.invoke('team:get-details', teamId);
   console.log('Team Details:', teamDetails);
   ```

**Solutions:**

| Problem | Solution |
|---------|----------|
| **Role too low** | Contact team admin to upgrade role |
| **Not team member** | Request invitation to join team |
| **Expired permissions** | Re-authenticate or refresh session |
| **Team archived** | Contact admin to restore team |

---

## Team Management Problems

### Issue: Unable to Create Team

**Symptoms:**
- Team creation fails with validation errors
- "Team limit exceeded" messages
- Creation form doesn't submit

**Troubleshooting Steps:**

1. **Check Team Limits**
   ```javascript
   // Check user's team count
   const teams = await window.api.invoke('team:get-user-teams');
   console.log(`Current teams: ${teams.length}`);
   
   // Check account limits
   const limits = await window.api.invoke('get-account-limits');
   console.log('Account Limits:', limits);
   ```

2. **Validate Team Data**
   ```javascript
   // Validate team name
   const teamData = {
       name: 'Team Name',
       description: 'Description'
   };
   
   const validation = await window.api.invoke('validate-team-data', teamData);
   console.log('Validation Result:', validation);
   ```

**Common Issues & Solutions:**

```
Issue: Team name already exists
Solution: Choose a different, unique team name

Issue: Invalid characters in team name
Solution: Use only alphanumeric characters, spaces, and hyphens

Issue: Account limit reached
Solution: Upgrade account or archive unused teams

Issue: Network timeout
Solution: Check internet connection and retry
```

### Issue: Team Invitations Not Working

**Symptoms:**
- Invitation emails not received
- Invitation links are broken
- "Invitation expired" errors

**Troubleshooting Steps:**

1. **Check Invitation Status**
   ```javascript
   // Get pending invitations
   const invitations = await window.api.invoke('team:get-invitations', teamId);
   console.log('Pending Invitations:', invitations);
   
   // Check specific invitation
   const invitation = await window.api.invoke('get-invitation-details', invitationId);
   console.log('Invitation Details:', invitation);
   ```

2. **Verify Email Service**
   ```javascript
   // Test email service
   const emailStatus = await window.api.invoke('check-email-service');
   console.log('Email Service Status:', emailStatus);
   
   // Resend invitation
   const resent = await window.api.invoke('resend-invitation', invitationId);
   console.log('Resend Result:', resent);
   ```

**Solutions:**

| Problem | Solution |
|---------|----------|
| **Email in spam folder** | Check spam/junk folder, whitelist domain |
| **Invalid email address** | Verify email format and domain |
| **Invitation expired** | Create new invitation |
| **Email service down** | Wait and retry, or use alternative contact |
| **Domain blocked** | Contact IT to whitelist mindstream.ai |

---

## Real-Time Collaboration Issues

### Issue: WebSocket Connection Failures

**Symptoms:**
- "Connection lost" messages
- No real-time updates in shared sessions
- Typing indicators not working

**Troubleshooting Steps:**

1. **Check WebSocket Status**
   ```javascript
   // Check WebSocket connection
   const wsStatus = await window.api.invoke('get-websocket-status');
   console.log('WebSocket Status:', wsStatus);
   
   // Test WebSocket connectivity
   const wsTest = new WebSocket('wss://api.mindstream.ai/ws');
   wsTest.onopen = () => console.log('WebSocket connection successful');
   wsTest.onerror = (error) => console.error('WebSocket error:', error);
   ```

2. **Network Diagnostics**
   ```bash
   # Test WebSocket endpoint
   wscat -c wss://api.mindstream.ai/ws
   
   # Check for proxy/firewall issues
   curl -I https://api.mindstream.ai/ws
   ```

**Common Solutions:**

```
Issue: Firewall blocking WebSocket
Solution: Open port 443 for WSS traffic, whitelist domain

Issue: Proxy interfering
Solution: Configure proxy to allow WebSocket upgrade headers

Issue: Network instability
Solution: Switch to more stable network connection

Issue: Too many connections
Solution: Close other tabs/applications using WebSockets
```

### Issue: Session Sharing Not Working

**Symptoms:**
- "Share session" button disabled
- Participants can't join sessions
- Real-time features not syncing

**Troubleshooting Steps:**

1. **Check Session Status**
   ```javascript
   // Get session details
   const session = await window.api.invoke('get-session-details', sessionId);
   console.log('Session Details:', session);
   
   // Check collaboration status
   const collaboration = await window.api.invoke('get-collaboration-status', sessionId);
   console.log('Collaboration Status:', collaboration);
   ```

2. **Verify Sharing Permissions**
   ```javascript
   // Check if user can share sessions
   const canShare = await window.api.invoke('team:check-permission', {
       teamId,
       resource: 'sessions',
       action: 'share'
   });
   console.log('Can Share:', canShare);
   ```

**Solutions:**

| Problem | Solution |
|---------|----------|
| **Insufficient permissions** | Contact admin for session sharing rights |
| **Session already ended** | Cannot share completed sessions |
| **Team not configured** | Enable collaboration in team settings |
| **Network issues** | Check connectivity and retry |

---

## Performance & Connectivity Problems

### Issue: Slow Team Loading

**Symptoms:**
- Team dashboard takes >10 seconds to load
- Timeouts when switching teams
- UI feels sluggish

**Troubleshooting Steps:**

1. **Performance Monitoring**
   ```javascript
   // Monitor API response times
   const start = performance.now();
   const result = await window.api.invoke('team:get-details', teamId);
   const duration = performance.now() - start;
   console.log(`API call took ${duration}ms`);
   
   // Check memory usage
   if (performance.memory) {
       console.log('Memory Usage:', {
           used: Math.round(performance.memory.usedJSHeapSize / 1024 / 1024) + 'MB',
           total: Math.round(performance.memory.totalJSHeapSize / 1024 / 1024) + 'MB'
       });
   }
   ```

2. **Network Analysis**
   ```javascript
   // Check connection quality
   if (navigator.connection) {
       console.log('Connection Info:', {
           effectiveType: navigator.connection.effectiveType,
           downlink: navigator.connection.downlink,
           rtt: navigator.connection.rtt
       });
   }
   ```

**Optimization Solutions:**

| Issue | Solution |
|-------|----------|
| **Large team data** | Implement pagination, reduce data retention |
| **Slow network** | Enable data compression, use mobile mode |
| **Memory leak** | Restart application, update to latest version |
| **Too many teams** | Archive unused teams, optimize team switcher |
| **Database issues** | Contact support for database optimization |

### Issue: High CPU/Memory Usage

**Symptoms:**
- Fan running constantly
- Application becomes unresponsive
- System slowdown

**Troubleshooting Steps:**

1. **Identify Resource Usage**
   ```javascript
   // Monitor resource usage
   setInterval(() => {
       if (performance.memory) {
           const memory = performance.memory;
           if (memory.usedJSHeapSize > 500 * 1024 * 1024) { // 500MB
               console.warn('High memory usage detected:', {
                   used: Math.round(memory.usedJSHeapSize / 1024 / 1024) + 'MB',
                   limit: Math.round(memory.jsHeapSizeLimit / 1024 / 1024) + 'MB'
               });
           }
       }
   }, 30000);
   ```

2. **Cleanup Resources**
   ```javascript
   // Force cleanup
   await window.api.invoke('cleanup-resources');
   
   // Clear caches
   await window.api.invoke('clear-all-caches');
   
   // Restart services
   await window.api.invoke('restart-team-services');
   ```

**Solutions:**

| Cause | Solution |
|-------|----------|
| **Memory leaks** | Restart app, update to latest version |
| **Too many sessions** | Archive old sessions, clear cache |
| **WebSocket connections** | Limit concurrent connections |
| **Large knowledge base** | Optimize content, reduce retention |

---

## Data Synchronization Issues

### Issue: Data Not Syncing Between Devices

**Symptoms:**
- Changes on one device don't appear on another
- "Sync failed" error messages
- Outdated team information

**Troubleshooting Steps:**

1. **Check Sync Status**
   ```javascript
   // Check sync status
   const syncStatus = await window.api.invoke('get-sync-status');
   console.log('Sync Status:', syncStatus);
   
   // Force sync
   const forcSync = await window.api.invoke('force-sync');
   console.log('Force Sync Result:', forcSync);
   ```

2. **Verify Account State**
   ```javascript
   // Check if logged in same account
   const userInfo = await window.api.invoke('get-current-user');
   console.log('Current User:', userInfo);
   
   // Check team membership
   const teams = await window.api.invoke('team:get-user-teams');
   console.log('User Teams:', teams);
   ```

**Solutions:**

| Problem | Solution |
|---------|----------|
| **Different accounts** | Ensure same account on all devices |
| **Network issues** | Check internet connectivity |
| **Sync disabled** | Enable sync in settings |
| **Conflicting changes** | Resolve conflicts manually |
| **Database corruption** | Clear local data and re-sync |

### Issue: Knowledge Base Out of Sync

**Symptoms:**
- Missing knowledge entries
- Duplicate entries appear
- Search results inconsistent

**Troubleshooting Steps:**

1. **Check Knowledge Sync**
   ```javascript
   // Check knowledge sync status
   const kbStatus = await window.api.invoke('get-knowledge-sync-status');
   console.log('Knowledge Base Sync:', kbStatus);
   
   // Get knowledge entries count
   const count = await window.api.invoke('get-knowledge-count', teamId);
   console.log('Knowledge Entries:', count);
   ```

2. **Repair Knowledge Base**
   ```javascript
   // Repair knowledge base
   const repair = await window.api.invoke('repair-knowledge-base', teamId);
   console.log('Repair Result:', repair);
   
   // Re-index knowledge
   const reindex = await window.api.invoke('reindex-knowledge', teamId);
   console.log('Reindex Result:', reindex);
   ```

---

## Integration Failures

### Issue: CRM Integration Not Working

**Symptoms:**
- Data not syncing to CRM
- "Integration error" messages
- CRM fields not updating

**Troubleshooting Steps:**

1. **Check Integration Status**
   ```javascript
   // Check CRM integration status
   const crmStatus = await window.api.invoke('get-crm-integration-status');
   console.log('CRM Status:', crmStatus);
   
   // Test CRM connection
   const crmTest = await window.api.invoke('test-crm-connection');
   console.log('CRM Connection Test:', crmTest);
   ```

2. **Verify API Credentials**
   ```javascript
   // Check API key validity
   const apiCheck = await window.api.invoke('validate-crm-credentials');
   console.log('API Credentials Valid:', apiCheck);
   ```

**Common Issues:**

| Issue | Solution |
|-------|----------|
| **Expired API key** | Refresh OAuth token or generate new API key |
| **Permission changes** | Re-authenticate integration |
| **Rate limiting** | Reduce sync frequency, contact CRM support |
| **Field mapping errors** | Update field mappings in integration settings |
| **Service outage** | Check CRM service status, wait and retry |

### Issue: Slack Integration Problems

**Symptoms:**
- Notifications not appearing in Slack
- Commands not working
- Bot appears offline

**Troubleshooting Steps:**

1. **Check Slack Bot Status**
   ```javascript
   // Check Slack integration
   const slackStatus = await window.api.invoke('get-slack-integration-status');
   console.log('Slack Status:', slackStatus);
   
   // Test Slack webhook
   const webhookTest = await window.api.invoke('test-slack-webhook');
   console.log('Webhook Test:', webhookTest);
   ```

2. **Verify Permissions**
   ```bash
   # Test Slack webhook manually
   curl -X POST https://hooks.slack.com/services/YOUR/WEBHOOK/URL \
     -H 'Content-type: application/json' \
     -d '{"text":"Test message from MindStream Glass"}'
   ```

**Solutions:**

| Problem | Solution |
|---------|----------|
| **Bot not in channel** | Invite bot to required channels |
| **Permissions revoked** | Re-authorize Slack app |
| **Webhook URL changed** | Update webhook URL in settings |
| **Slack workspace changes** | Reconfigure integration |

---

## UI & Interface Problems

### Issue: Team Switcher Not Working

**Symptoms:**
- Dropdown doesn't open
- Teams not listed
- Switching doesn't work

**Troubleshooting Steps:**

1. **Check Component State**
   ```javascript
   // Check team switcher component
   const teamSwitcher = document.querySelector('team-switcher');
   if (teamSwitcher) {
       console.log('Team Switcher State:', {
           teams: teamSwitcher.teams,
           currentTeam: teamSwitcher.currentTeam,
           loading: teamSwitcher.loading,
           error: teamSwitcher.error
       });
   }
   ```

2. **Force Component Refresh**
   ```javascript
   // Force refresh team data
   const teamSwitcher = document.querySelector('team-switcher');
   if (teamSwitcher && teamSwitcher.loadTeams) {
       await teamSwitcher.loadTeams();
   }
   ```

**Solutions:**

| Problem | Solution |
|---------|----------|
| **JavaScript error** | Check browser console, refresh page |
| **Component not loaded** | Wait for full page load |
| **No teams available** | Create or join a team first |
| **Permission issues** | Check team access permissions |

### Issue: Collaborative Notes Not Updating

**Symptoms:**
- Notes don't sync in real-time
- Other users' changes not visible
- Typing indicators missing

**Troubleshooting Steps:**

1. **Check WebSocket Connection**
   ```javascript
   // Check if WebSocket is connected
   const wsConnected = await window.api.invoke('is-websocket-connected');
   console.log('WebSocket Connected:', wsConnected);
   
   // Get active collaboration
   const collaboration = await window.api.invoke('get-active-collaboration', sessionId);
   console.log('Active Collaboration:', collaboration);
   ```

2. **Test Real-Time Updates**
   ```javascript
   // Send test message
   const testMessage = await window.api.invoke('send-test-collaboration-message', {
       sessionId,
       message: 'Test real-time update'
   });
   console.log('Test Message Sent:', testMessage);
   ```

---

## Mobile & Cross-Platform Issues

### Issue: Mobile App Performance Problems

**Symptoms:**
- App crashes on mobile
- Slow loading on mobile devices
- Touch interactions not working

**Troubleshooting Steps:**

1. **Check Mobile Compatibility**
   ```javascript
   // Check if running on mobile
   const isMobile = /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
   console.log('Mobile Device:', isMobile);
   
   // Check screen size
   console.log('Screen Info:', {
       width: window.screen.width,
       height: window.screen.height,
       pixelRatio: window.devicePixelRatio
   });
   ```

2. **Optimize for Mobile**
   ```javascript
   // Enable mobile optimizations
   await window.api.invoke('enable-mobile-mode');
   
   // Reduce data usage
   await window.api.invoke('enable-low-bandwidth-mode');
   ```

**Mobile Solutions:**

| Issue | Solution |
|-------|----------|
| **Memory issues** | Close other apps, restart device |
| **Network problems** | Switch to WiFi, check mobile data |
| **Touch problems** | Update app, restart device |
| **Battery drain** | Enable power saving mode |

### Issue: Cross-Platform Sync Issues

**Symptoms:**
- Different data on different platforms
- Features missing on some platforms
- Platform-specific errors

**Platform Compatibility:**

| Platform | Features | Known Issues |
|----------|----------|--------------|
| **Windows** | Full support | Antivirus interference |
| **macOS** | Full support | Gatekeeper warnings |
| **Linux** | Core features | Audio permissions |
| **Web** | Limited features | Local storage limits |
| **Mobile** | Basic features | Memory constraints |

---

## Advanced Troubleshooting

### Debug Mode

Enable comprehensive logging for detailed troubleshooting:

```javascript
// Enable debug mode
window.mindstreamDebug = true;

// Enable verbose logging
await window.api.invoke('set-log-level', 'debug');

// Enable performance monitoring
await window.api.invoke('enable-performance-monitoring');

// Enable network monitoring
await window.api.invoke('enable-network-monitoring');
```

### Log Analysis

```javascript
// Collect and analyze logs
async function analyzeLogs() {
    const logs = await window.api.invoke('get-recent-logs', { hours: 24 });
    
    const analysis = {
        errors: logs.filter(log => log.level === 'error'),
        warnings: logs.filter(log => log.level === 'warn'),
        teamEvents: logs.filter(log => log.message.includes('team')),
        performanceIssues: logs.filter(log => log.duration > 1000)
    };
    
    console.log('Log Analysis:', analysis);
    return analysis;
}
```

### Network Debugging

```bash
# Network troubleshooting commands

# Test API endpoints
curl -v https://api.mindstream.ai/health
curl -v https://api.mindstream.ai/teams

# Test WebSocket connection
wscat -c wss://api.mindstream.ai/ws

# Check DNS resolution
nslookup api.mindstream.ai
nslookup ws.mindstream.ai

# Test connectivity with timing
curl -w "@curl-format.txt" -o /dev/null -s https://api.mindstream.ai/health
```

### Database Diagnostics

```javascript
// Database health check
async function checkDatabaseHealth() {
    const health = await window.api.invoke('check-database-health');
    
    const issues = [];
    
    if (health.connection_count > 50) {
        issues.push('High connection count');
    }
    
    if (health.query_time_avg > 1000) {
        issues.push('Slow query performance');
    }
    
    if (health.error_rate > 0.01) {
        issues.push('High error rate');
    }
    
    console.log('Database Health:', health);
    console.log('Issues Found:', issues);
    
    return { health, issues };
}
```

### Memory Leak Detection

```javascript
// Monitor for memory leaks
function monitorMemoryLeaks() {
    let lastMemory = 0;
    
    setInterval(() => {
        if (performance.memory) {
            const currentMemory = performance.memory.usedJSHeapSize;
            const growth = currentMemory - lastMemory;
            
            if (growth > 50 * 1024 * 1024) { // 50MB growth
                console.warn('Potential memory leak detected:', {
                    growth: Math.round(growth / 1024 / 1024) + 'MB',
                    total: Math.round(currentMemory / 1024 / 1024) + 'MB'
                });
            }
            
            lastMemory = currentMemory;
        }
    }, 60000); // Check every minute
}
```

### Performance Profiling

```javascript
// Performance profiling
class PerformanceProfiler {
    constructor() {
        this.marks = new Map();
        this.measures = [];
    }
    
    start(label) {
        const markName = `${label}-start`;
        performance.mark(markName);
        this.marks.set(label, markName);
    }
    
    end(label) {
        const startMark = this.marks.get(label);
        if (!startMark) return;
        
        const endMark = `${label}-end`;
        performance.mark(endMark);
        
        const measureName = `${label}-duration`;
        performance.measure(measureName, startMark, endMark);
        
        const measure = performance.getEntriesByName(measureName)[0];
        this.measures.push({
            label,
            duration: measure.duration,
            timestamp: Date.now()
        });
        
        console.log(`${label}: ${measure.duration.toFixed(2)}ms`);
        
        this.marks.delete(label);
    }
    
    getReport() {
        return {
            measures: this.measures,
            summary: {
                total: this.measures.length,
                avgDuration: this.measures.reduce((sum, m) => sum + m.duration, 0) / this.measures.length,
                slowest: this.measures.reduce((slowest, m) => m.duration > slowest.duration ? m : slowest, { duration: 0 })
            }
        };
    }
}

// Usage
const profiler = new PerformanceProfiler();
profiler.start('team-loading');
// ... team loading code ...
profiler.end('team-loading');
```

---

## Getting Support

### Before Contacting Support

1. **Collect Diagnostic Information**
   ```javascript
   // Generate support package
   const supportData = await window.mindstreamDiagnostics.exportDiagnostics();
   console.log('Support data collected');
   ```

2. **Try Basic Solutions**
   - Restart the application
   - Check internet connection
   - Update to latest version
   - Clear cache and temporary files

3. **Document the Issue**
   - Exact error messages
   - Steps to reproduce
   - Screenshots or screen recordings
   - System information

### Support Channels

| Channel | Response Time | Best For |
|---------|---------------|----------|
| **Discord Community** | < 1 hour | Quick questions, community help |
| **Email Support** | < 24 hours | Detailed technical issues |
| **GitHub Issues** | < 48 hours | Bug reports, feature requests |
| **Enterprise Support** | < 4 hours | Critical business issues |

### Support Information Template

```
MindStream Glass Issue Report

**Issue Description:**
[Describe the issue in detail]

**Steps to Reproduce:**
1. [First step]
2. [Second step]
3. [Third step]

**Expected Behavior:**
[What should happen]

**Actual Behavior:**
[What actually happens]

**System Information:**
- App Version: [Version number]
- Operating System: [OS and version]
- Browser: [If applicable]
- Team ID: [If relevant]

**Error Messages:**
[Any error messages or codes]

**Additional Context:**
[Screenshots, logs, or other relevant information]

**Diagnostic Data:**
[Attach diagnostic data from exportDiagnostics()]
```

### Emergency Procedures

For critical issues affecting business operations:

1. **Immediate Actions**
   - Switch to backup communication method
   - Document business impact
   - Notify team members of issues

2. **Contact Emergency Support**
   - Email: emergency@mindstream.ai
   - Subject: "URGENT - [Brief description]"
   - Include business impact assessment

3. **Temporary Workarounds**
   - Use mobile app for essential features
   - Switch to individual sessions temporarily
   - Use external tools for immediate needs

---

*This troubleshooting guide is regularly updated with new solutions and diagnostic tools. Last update: August 15, 2025*  
*For the latest troubleshooting information and community solutions, visit: https://discord.gg/UCZH5B5Hpd*