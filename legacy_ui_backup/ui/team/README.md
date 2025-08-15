# Glass Team Collaboration Components

A comprehensive UI component library for team collaboration features in Glass, built with Lit Elements and following Glass UI design patterns.

## Overview

This library provides real-time team collaboration capabilities including:

- **Team Management** - Team switching, member management, permissions
- **Session Collaboration** - Multi-user session sharing, live participation indicators  
- **Real-time Notes** - Collaborative note-taking with WebSocket integration
- **Knowledge Base** - Full-text search and knowledge sharing
- **Provider Sharing** - Team-wide AI provider configuration and usage

## Architecture

### Core Components

```
/team/
├── shared/                 # Shared utilities and services
│   ├── glassStyles.js     # Glass UI styling system
│   ├── websocketService.js # Real-time WebSocket service
│   └── teamContext.js     # Team state management
├── components/            # UI components
│   ├── TeamSwitcher.js    # Team selection dropdown
│   ├── TeamMemberManagement.js # Member invite/remove/roles
│   ├── SessionCollaboration.js # Session participant UI
│   ├── CollaborativeNotes.js   # Real-time note-taking
│   └── KnowledgeSearch.js      # Knowledge base search
└── index.js              # Main exports and initialization
```

### Design Principles

1. **Glass UI Compatibility** - All components support Glass's transparent window mode
2. **Real-time Updates** - WebSocket integration for live collaboration
3. **Permission-Aware** - Components respect user roles and team permissions
4. **Responsive Design** - Works within Glass's window management system
5. **Performance Optimized** - Efficient rendering and data management

## Quick Start

### 1. Initialize Team Collaboration

```javascript
import { initializeTeamCollaboration } from './team/index.js';

// Initialize with current user
await initializeTeamCollaboration(userId, teamId);
```

### 2. Use Components in Your UI

```html
<!-- Team switcher in header -->
<team-switcher compact></team-switcher>

<!-- Session collaboration panel -->
<session-collaboration 
  session-id="session-123"
  show-participants="true">
</session-collaboration>

<!-- Knowledge search interface -->
<knowledge-search></knowledge-search>

<!-- Collaborative notes -->
<collaborative-notes 
  session-id="session-123"
  show-timestamps="true">
</collaborative-notes>
```

### 3. Handle Events

```javascript
// Listen for team events
document.addEventListener('team-switched', (event) => {
  console.log('Switched to team:', event.detail.team);
});

// Listen for collaboration events  
document.addEventListener('share-session', (event) => {
  console.log('Share session:', event.detail.sessionId);
});
```

## Component Reference

### TeamSwitcher

Dropdown component for switching between user's teams.

**Properties:**
- `compact` - Render in compact mode
- `disabled` - Disable team switching

**Events:**
- `team-switched` - Fired when team is changed
- `create-team` - Fired when create team is clicked

**Example:**
```html
<team-switcher compact @team-switched="${this.handleTeamSwitch}">
</team-switcher>
```

### TeamMemberManagement

Complete interface for managing team members.

**Properties:**
- None (automatically loads current team)

**Events:**
- `member-invited` - Member invitation sent
- `member-removed` - Member removed from team  
- `member-role-changed` - Member role updated

**Features:**
- Email-based member invitations
- Role management (Admin, Member, Viewer)
- Real-time member status
- Permission-based UI

### SessionCollaboration

Shows real-time session participants and collaboration status.

**Properties:**
- `sessionId` - Current session ID
- `showParticipants` - Show/hide participant list

**Events:**
- `share-session` - Request to share session

**Features:**
- Live participant indicators
- Presence status (online, viewing, typing)
- Session owner identification
- Real-time join/leave notifications

### CollaborativeNotes

Real-time note-taking with team collaboration.

**Properties:**
- `sessionId` - Associated session ID
- `showTimestamps` - Display session timestamps

**Features:**
- Real-time note synchronization
- Typing indicators
- Session timestamp linking
- User attribution
- Permission-based editing

### KnowledgeSearch

Full-text search interface for team knowledge base.

**Properties:**
- None (automatically loads team knowledge)

**Events:**
- `knowledge-selected` - Knowledge entry selected

**Features:**
- Debounced full-text search
- Entry type filtering
- Search highlighting
- Recent searches
- Popular entries
- Usage analytics

## Styling and Theming

### Glass UI Integration

All components use the `glassBaseStyles` system which provides:

- Consistent Glass typography and spacing
- Automatic glass-bypass mode support  
- Responsive design patterns
- Dark theme optimized colors
- Smooth animations and transitions

### Glass Bypass Mode

Components automatically detect and adapt to Glass's transparent window mode:

```css
:host-context(body.has-glass) .component {
  background: transparent !important;
  border: none !important;
  backdrop-filter: none !important;
}
```

### Custom Styling

Components can be styled using CSS custom properties:

```css
team-switcher {
  --glass-primary-color: rgba(0, 122, 255, 0.3);
  --glass-text-color: white;
  --glass-border-color: rgba(255, 255, 255, 0.2);
}
```

## Real-time Features

### WebSocket Integration

The `websocketService` provides:

- Automatic reconnection with exponential backoff
- Heartbeat mechanism for connection health
- Room-based message routing
- Event-based message handling
- Connection status monitoring

### Supported Events

```javascript
// Session collaboration
websocketService.on('collaboratorJoined', handleJoin);
websocketService.on('collaboratorLeft', handleLeave);
websocketService.on('typingIndicator', handleTyping);

// Notes synchronization  
websocketService.on('noteAdded', handleNoteAdded);
websocketService.on('noteUpdated', handleNoteUpdated);

// Team management
websocketService.on('teamMemberAdded', handleMemberAdded);
websocketService.on('teamMemberRemoved', handleMemberRemoved);
```

## Permission System

### Team Context

The `teamContext` service manages:

- Current team and user information
- User permissions and roles
- Team member data
- Permission checking utilities

### Permission Checks

```javascript
// Check specific permissions
teamContext.hasPermission('sessions', 'share');
teamContext.hasPermission('knowledge', 'write');

// Check roles
teamContext.isTeamAdmin();
teamContext.canManageMembers();
teamContext.canShareSessions();
```

### Role-based UI

Components automatically show/hide features based on permissions:

```javascript
// Only show invite button to admins
${teamContext.canManageMembers() ? html`
  <button class="invite-button">Invite Member</button>
` : ''}
```

## Performance Considerations

### Efficient Rendering

- Debounced search queries (300ms default)
- Virtual scrolling for large lists
- Lazy loading of non-critical data
- Optimized WebSocket message handling

### Memory Management

- Automatic cleanup of event listeners
- WebSocket connection management
- Local storage optimization
- Component lifecycle management

### Network Optimization  

- Request batching for team operations
- Cached team and user data
- Optimistic UI updates
- Retry mechanisms for failed requests

## Browser Support

- **Chrome/Edge**: Full support
- **Firefox**: Full support  
- **Safari**: Full support (14+)

### Required Features

- Web Components (Custom Elements, Shadow DOM)
- WebSocket API
- ES2020+ features
- CSS Grid and Flexbox

## Troubleshooting

### Common Issues

**WebSocket Connection Failed**
```javascript
// Check connection status
console.log(websocketService.getStatus());

// Manually reconnect
websocketService.connect(userId, teamId);
```

**Component Not Rendering**
```javascript  
// Verify component registration
console.log(customElements.get('team-switcher'));

// Check for import errors
import { TeamSwitcher } from './team/components/TeamSwitcher.js';
```

**Permission Errors**
```javascript
// Verify team context initialization
console.log(teamContext.getState());

// Check user permissions
console.log(teamContext.canAccessKnowledge());
```

### Debug Mode

Enable debug logging:

```javascript
window.glassTeamDebug = true;
```

## Contributing

### Adding New Components

1. Create component file in `/components/`
2. Follow Glass UI styling patterns
3. Implement permission checks
4. Add WebSocket integration if needed
5. Update exports in `index.js`
6. Add documentation and examples

### Styling Guidelines

- Use `glassBaseStyles` as base
- Support glass-bypass mode
- Follow existing color scheme
- Maintain accessibility standards
- Test responsive behavior

### Testing

- Unit tests for component logic
- Integration tests for WebSocket features
- Visual regression tests for UI
- Accessibility audits
- Performance benchmarks

## License

This component library is part of the Glass application and follows the same licensing terms.