<p align="center">
  <a href="https://mindstream.ai/glass">
   <img src="./public/assets/banner.gif" alt="Logo">
  </a>

  <h1 align="center">MindStream Glass: Team Knowledge Amplifier 🧠</h1>

</p>


<p align="center">
  <a href="https://discord.gg/UCZH5B5Hpd"><img src="./public/assets/button_dc.png" width="80" alt="MindStream Discord"></a>&ensp;<a href="https://mindstream.ai"><img src="./public/assets/button_we.png" width="105" alt="MindStream Website"></a>&ensp;<a href="https://x.com/intent/user?screen_name=mindstream_ai"><img src="./public/assets/button_xe.png" width="109" alt="Follow MindStream"></a>
</p>

> Built with [TrailBase](https://trailbase.io) for blazing-fast team collaboration. Originally forked from [CheatingDaddy](https://github.com/sohzm/cheating-daddy) - thanks to [Soham](https://x.com/soham_btw) and all contributors!

🚀 **40x faster with TrailBase**—Sub-millisecond responses for real-time team collaboration during sales calls and meetings.

🤝 **Team Knowledge Sharing**—Your entire team learns from every interaction. Best practices propagate instantly across your organization.

💬 **Proactive Sales Assistant**—Surfaces winning strategies, customer insights, and answers during live calls when you need them most.

🏢 **Multi-Tenant Architecture**—Enterprise-ready with database-per-tenant isolation for complete data sovereignty.

🫥️ **Privacy-First**—Never shows in recordings, no always-on capture, complete control over your data.

Join our community on [Discord](https://discord.gg/UCZH5B5Hpd) to shape the future of team intelligence!

## 🎯 Key Features

### 🤝 Team Collaboration & Knowledge Sharing
- **Real-Time Collaboration**: Live session sharing with up to 50 participants
- **Shared Team Knowledge**: Centralized knowledge base with instant search
- **Live Assistance**: AI-powered insights from team context during calls
- **Role-Based Permissions**: Granular access control (Admin, Member, Viewer)
- **Multi-Tenant Architecture**: Complete data isolation between organizations
- **Collaborative Notes**: Real-time note-taking with conflict resolution
- **Team Analytics**: Performance insights and usage statistics
- **Smart Notifications**: Context-aware alerts and activity feeds

### 🚀 Performance & Architecture
- **TrailBase Powered**: 40x faster than traditional backends (sub-millisecond latency)
- **SQLite at the Edge**: Distributed database with automatic replication
- **Optimized Electron**: 50% smaller bundle size, faster startup
- **Global Deployment**: Multi-region support with automatic failover
- **WebSocket Real-Time**: Ultra-low latency collaboration
- **Intelligent Caching**: Multi-layer caching for optimal performance
- **Auto-Scaling**: Handles 10,000+ concurrent team members

### 🤖 AI & Integrations
- **Custom AI Providers**: Support for any OpenAI-compatible API endpoint
- **Team AI Models**: Shared model configurations and usage analytics
- **Multiple Providers**: OpenAI, Anthropic Claude, Google Gemini, Local LLMs
- **Real-Time Transcription**: Live meeting notes with speaker identification
- **Smart Summaries**: AI-generated action items and key insights
- **Knowledge Integration**: AI answers enhanced with team context
- **Webhook Support**: Integrate with CRM, Slack, and other tools

## ⚡ Quick Start

### Option 1: Cloud Deployment (Recommended for Teams)

Deploy to Fly.io in minutes for team collaboration:

```bash
# One-command deployment
./scripts/deploy/quick-deploy.sh
```

This sets up:
- Multi-region deployment across the US
- Automatic SSL certificates
- Database replication & backups
- Auto-scaling from 2-10 instances
- Health monitoring

[📖 Full Deployment Guide](docs/deployment/FLY_DEPLOYMENT.md)

### Option 2: Local Development

#### Prerequisites

- [Node.js 20.x.x](https://nodejs.org/en/download)
- [Python](https://www.python.org/downloads/)
- [TrailBase](https://trailbase.io) (auto-installed)
- (Windows) [Build Tools for Visual Studio](https://visualstudio.microsoft.com/downloads/)

#### Installation

```bash
# Install dependencies and TrailBase
npm run setup

# Start TrailBase backend
npm run trailbase:start

# Start the application
npm start
```

## 👥 Team Setup & Collaboration

### Quick Team Setup (3 minutes)

1. **Create Your Team**
   ```bash
   # Start MindStream Glass
   npm start
   
   # Create team via UI or API
   curl -X POST http://localhost:3000/api/teams \
     -H "Content-Type: application/json" \
     -d '{"name": "Sales Team Alpha", "description": "Customer-facing team"}'
   ```

2. **Invite Team Members**
   - Use the team management interface
   - Send email invitations with role assignments
   - Set permissions (Admin, Member, Viewer)

3. **Configure Team Settings**
   - Enable knowledge sharing
   - Set AI provider preferences
   - Configure collaboration defaults

### Team Collaboration Features

| Feature | Description | User Types |
|---------|-------------|------------|
| **Live Session Sharing** | Share meetings in real-time with team members | All |
| **Collaborative Notes** | Real-time note-taking during sessions | Member+ |
| **Knowledge Base** | Searchable team knowledge repository | All |
| **Team Analytics** | Performance metrics and insights | Admin |
| **Permission Management** | Granular access control | Admin |
| **AI Model Sharing** | Shared AI configurations and usage | Member+ |

### Team Permissions Matrix

| Action | Viewer | Member | Admin |
|--------|--------|--------|-------|
| View sessions | ✅ | ✅ | ✅ |
| Share sessions | ❌ | ✅ | ✅ |
| Edit collaborative notes | ❌ | ✅ | ✅ |
| Manage team members | ❌ | ❌ | ✅ |
| Configure AI providers | ❌ | ✅ | ✅ |
| View analytics | ❌ | ✅ | ✅ |
| Manage team settings | ❌ | ❌ | ✅ |

## 📸 Screenshots

### Team Knowledge Dashboard
<img width="100%" alt="team-dashboard" src="./public/assets/00.gif">

### Real-Time Sales Assistance
<img width="100%" alt="sales-assistance" src="./public/assets/01.gif">

### Custom AI Provider Configuration
<img width="100%" alt="ai-providers" src="./public/assets/02.gif">

### Multi-Tenant Admin Panel
<img width="100%" alt="admin-panel" src="./public/assets/03.gif">

## ⌨️ Keyboard Shortcuts

### General Controls
| Shortcut | Action |
|----------|--------|
| `Ctrl/Cmd + \` | Show/hide main window |
| `Ctrl/Cmd + Enter` | Ask AI using team knowledge |
| `Ctrl/Cmd + Arrows` | Move window position |
| `Ctrl/Cmd + Shift + S` | Start/stop session recording |

### Team Collaboration
| Shortcut | Action |
|----------|--------|
| `Ctrl/Cmd + Shift + T` | Switch teams |
| `Ctrl/Cmd + Shift + K` | Open team knowledge base |
| `Ctrl/Cmd + Shift + N` | Create collaborative note |
| `Ctrl/Cmd + Shift + L` | Share current session live |
| `Ctrl/Cmd + Shift + P` | Open team permissions |
| `Ctrl/Cmd + Shift + A` | View team analytics |

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Electron Desktop App                     │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌─────────────┐  ┌──────────────┐  ┌─────────────────────┐ │
│  │   Renderer  │  │     Main     │  │   Team Services     │ │
│  │   Process   │  │   Process    │  │                     │ │
│  │             │  │              │  │ • Collaboration     │ │
│  │  Team UI    │◄─┤ IPC Handlers │◄─┤ • Analytics        │ │
│  │  Components │  │ & Bridges    │  │ • Permissions       │ │
│  └─────────────┘  └──────┬───────┘  │ • WebSocket         │ │
│                           │          └─────────────────────┘ │
└───────────────────────────┼─────────────────────────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        │                   │                   │
┌───────▼──────────┐ ┌──────▼──────┐ ┌─────────▼────────┐
│    TrailBase     │ │  WebSocket   │ │  Team Context    │
│ (SQLite + API)   │ │   Server     │ │    Service       │
├──────────────────┤ ├─────────────┤ ├──────────────────┤
│ • Sub-ms latency │ │ • Real-time  │ │ • Team switching │
│ • Multi-tenant   │ │ • Live collab│ │ • Data isolation │
│ • Auto-replicate │ │ • Presence   │ │ • Context aware  │
│ • Edge deploy    │ │ • Rooms      │ │ • Permission mgmt│
└──────────────────┘ └─────────────┘ └──────────────────┘
```

## 🚀 Deployment Options

### Fly.io (Recommended)
- **Cost**: Free tier available, ~$7-19/month for production
- **Performance**: <10ms latency across US
- **Scale**: Handles thousands of concurrent users
- **[Deploy Now →](docs/deployment/FLY_DEPLOYMENT.md)**

### Other Platforms
- **AWS**: EC2 + RDS Aurora Serverless
- **Railway**: One-click GitHub deploys
- **Self-Hosted**: Docker or bare metal

## 🔧 Configuration

### Environment Variables

```bash
# TrailBase Configuration
TRAILBASE_URL=https://your-instance.fly.dev
TRAILBASE_API_KEY=your-api-key

# AI Providers (optional)
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
CUSTOM_AI_BASE_URL=https://your-ai-endpoint.com
CUSTOM_AI_MODEL=your-model-name

# Features
ENABLE_TEAM_COLLABORATION=true
ENABLE_MULTI_TENANT=true
```

### Custom AI Providers

MindStream Glass supports any OpenAI-compatible API:

```javascript
{
  "provider": "custom",
  "base_url": "https://your-api.com/v1",
  "api_key": "your-key",
  "model": "your-model-name"
}
```

## 📊 Performance Benchmarks

| Metric | Before | After (TrailBase) | Improvement |
|--------|--------|-------------------|-------------|
| API Latency | 40ms | <1ms | 40x faster |
| Bundle Size | 80MB | 40MB | 50% smaller |
| Startup Time | 2s | 500ms | 4x faster |
| Memory Usage | 400MB | 200MB | 50% reduction |
| Concurrent Users | 100 | 10,000+ | 100x scale |

## 🤝 Contributing

We love contributions! See our [Contributing Guide](CONTRIBUTING.md) for details.

### Current Priorities

| Status | Feature | Description |
|--------|---------|-------------|
| 🚧 WIP | Team Analytics | Real-time team performance metrics |
| 📋 Planned | Mobile Apps | iOS/Android companion apps |
| 📋 Planned | Voice Commands | Hands-free operation |
| 📋 Planned | CRM Integration | Salesforce, HubSpot connectors |

### Contributors

<a href="https://github.com/mindstream-ai/glass/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=mindstream-ai/glass" />
</a>

## 📈 Repo Activity

![Alt](https://repobeats.axiom.co/api/embed/a23e342faafa84fa8797fa57762885d82fac1180.svg "Repobeats analytics image")

## 🛡️ Security

- **End-to-end encryption** for all sensitive data
- **Database-per-tenant** isolation
- **SOC 2 Type II** compliance ready
- **GDPR/CCPA** compliant data handling
- Report security issues to security@mindstream.ai

## 📄 License

MIT License - see [LICENSE](LICENSE) for details.

## 🙏 Acknowledgments

- [TrailBase](https://trailbase.io) - Lightning-fast SQLite backend
- [Electron](https://electronjs.org) - Cross-platform desktop apps
- [React](https://reactjs.org) - UI framework
- Original [Glass](https://github.com/sohzm/cheating-daddy) creators

## 🌟 Star History

[![Star History Chart](https://api.star-history.com/svg?repos=mindstream-ai/glass&type=Date)](https://www.star-history.com/#mindstream-ai/glass&Date)

---

<p align="center">
  Built with ❤️ by the MindStream team
  <br>
  <a href="https://mindstream.ai">mindstream.ai</a>
</p>