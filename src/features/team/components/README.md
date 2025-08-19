# Team Collaboration UI Components

This directory contains comprehensive React components for team collaboration features in MindStream Glass, built with beautiful glassmorphism design.

## Components Overview

### 1. TeamDashboard
**File**: `TeamDashboard.js`

The main team overview component that provides a comprehensive dashboard with:
- Team information and member count
- Real-time online status indicators
- Team statistics and metrics
- Recent activity feed
- Quick action buttons for team management

**Props**:
- `teamId` (string): Team identifier
- `currentUserId` (string): Current user identifier

**Features**:
- Auto-refreshing data every 30 seconds
- Responsive glassmorphism design
- Error handling and loading states
- Integrated team stats and member grid

### 2. TeamMemberGrid
**File**: `TeamMemberGrid.js`

Displays team members in a grid layout with management capabilities:
- Member avatars and online status
- Role management and permissions
- Member invitation functionality
- Remove/leave team options

**Props**:
- `members` (array): Array of team member objects
- `teamId` (string): Team identifier
- `currentUserId` (string): Current user identifier
- `permissions` (object): User permissions for team management
- `onMemberUpdate` (function): Callback for member updates

**Features**:
- Interactive member cards with hover effects
- Role selection dropdown for admins
- Member invitation modal with email validation
- Real-time status indicators
- Responsive grid layout

### 3. TeamSettings
**File**: `TeamSettings.js`

Comprehensive team settings panel with tabbed interface:
- General settings (privacy, basic configuration)
- Feature toggles (collaboration, sharing, AI assistant)
- Usage limits and quotas
- Security settings (2FA, SSO, session timeout)
- Notification preferences
- Data retention policies

**Props**:
- `teamId` (string): Team identifier
- `currentUserId` (string): Current user identifier
- `onClose` (function): Callback to close settings modal

**Features**:
- Tabbed interface for organized settings
- Real-time setting validation
- Unsaved changes detection
- Glassmorphism modal design
- Responsive layout for mobile

### 4. OnlineIndicator
**File**: `OnlineIndicator.js`

Real-time presence indicator for team members:
- Online/offline/away/busy status
- Animated pulse for online users
- Tooltip with last seen information
- Team online count display

**Props**:
- `userId` (string): User identifier (optional for team count)
- `teamId` (string): Team identifier
- `size` (string): 'small', 'medium', 'large'
- `showCount` (boolean): Show team online count instead of individual status
- `showTooltip` (boolean): Show hover tooltip with details

**Features**:
- WebSocket-based real-time updates
- Animated presence indicators
- Configurable sizes and display modes
- Accessibility support

### 5. TeamStats
**File**: `TeamStats.js`

Interactive statistics dashboard with animated metrics:
- Member count and activity rates
- Session statistics and collaboration metrics
- Storage usage and performance data
- Animated number counters and progress bars

**Props**:
- `stats` (object): Team statistics data
- `teamId` (string): Team identifier
- `className` (string): Additional CSS classes

**Features**:
- Animated statistics with easing transitions
- Responsive grid layout
- Performance summary with progress bars
- Glassmorphism card design
- Hover effects and visual feedback

### 6. ActivityFeed
**File**: `ActivityFeed.js`

Timeline-based activity feed for team actions:
- Recent team activities and events
- Member actions and session updates
- Collaborative events and notifications
- Load more functionality with pagination

**Props**:
- `activities` (array): Activity data (optional)
- `teamId` (string): Team identifier for loading activities
- `showTeamInfo` (boolean): Show team context in activities
- `limit` (number): Number of activities to load
- `autoRefresh` (boolean): Enable automatic refresh

**Features**:
- Timeline design with activity icons
- Automatic activity loading from service
- Real-time updates every 30 seconds
- Infinite scroll with load more
- Activity type categorization and formatting

### 7. SharedSessionsView
**File**: `SharedSessionsView.js`

Grid/list view for team's shared AI sessions:
- Session cards with metadata and participants
- Search and filtering capabilities
- Collaboration status and real-time indicators
- Session management actions

**Props**:
- `teamId` (string): Team identifier
- `currentUserId` (string): Current user identifier
- `viewMode` (string): 'grid' or 'list' display mode

**Features**:
- Search by title, description, tags, participants
- Filter by status, ownership, collaboration type
- Sort by date, duration, activity, title
- Grid and list view modes
- Session collaboration indicators
- Action menu for session management

## Design System

### Glassmorphism Theme
All components use a consistent glassmorphism design with:
- Semi-transparent backgrounds with backdrop blur
- Subtle borders and shadows
- Gradient accents for interactive elements
- Smooth animations and transitions

### Color Palette
- Primary gradient: `#667eea` to `#764ba2`
- Success: `#10b981` (online status, positive actions)
- Warning: `#f59e0b` (away status, warnings)
- Error: `#ef4444` (busy status, errors)
- Neutral: `#64748b` (offline status, secondary text)

### Responsive Design
- Mobile-first approach with breakpoints at 768px and 480px
- Flexible grid layouts that adapt to screen size
- Touch-friendly interface elements
- Optimized for both desktop and mobile experiences

## Integration

### Service Dependencies
Components integrate with the following services:
- `teamService`: Main team management operations
- `teamWebSocketService`: Real-time presence and collaboration
- `teamAnalyticsService`: Team statistics and metrics

### Event System
Components use custom events for navigation and actions:
- `navigate-to-team-settings`: Open team settings
- `open-invite-modal`: Show member invitation modal
- `navigate-to-shared-sessions`: Navigate to sessions view
- `navigate-to-team-analytics`: Show analytics dashboard

### Usage Example

```javascript
import { 
  TeamDashboard, 
  TeamSettings, 
  SharedSessionsView 
} from '../features/team/components';

// Main team dashboard
<TeamDashboard 
  teamId="team-123" 
  currentUserId="user-456" 
/>

// Team settings modal
<TeamSettings 
  teamId="team-123" 
  currentUserId="user-456" 
  onClose={() => setShowSettings(false)} 
/>

// Shared sessions view
<SharedSessionsView 
  teamId="team-123" 
  currentUserId="user-456" 
  viewMode="grid" 
/>
```

## Performance Considerations

- Components use React hooks for state management
- Memoization with `useCallback` for expensive operations
- Debounced search and filtering
- Lazy loading for large datasets
- Optimized re-renders with proper dependency arrays

## Accessibility

- Semantic HTML structure
- ARIA labels and descriptions
- Keyboard navigation support
- Screen reader compatibility
- Color contrast compliance
- Reduced motion support for animations

## Browser Support

- Modern browsers with ES6+ support
- CSS backdrop-filter support required for glassmorphism
- WebSocket support for real-time features
- Graceful degradation for unsupported features