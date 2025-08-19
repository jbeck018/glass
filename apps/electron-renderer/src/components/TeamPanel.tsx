import React, { useState, useMemo } from 'react';
import { useSnapshot } from 'valtio';
import { collaborationState } from '../store/collaborationState';
// Removed unused import: collaborationActions
import { 
  useUserTeams, 
  // Removed unused import: useCurrentTeam
  useTeamMembers, 
  useActiveSessions 
} from '../hooks/useIPC';
import { 
  useSwitchTeam
  // Removed unused imports: useCreateTeam, useShareSession 
} from '../hooks/useIPCMutation';
import { Button } from './ui/Button';
import { GlassCard, GlassCardHeader, GlassCardContent } from './ui/Card';
import { cn } from '../lib/utils';
import { 
  Users, 
  Settings, 
  MessageSquare, 
  Share, 
  ChevronLeft, 
  ChevronRight,
  Plus,
  Activity
} from 'lucide-react';

interface TeamPanelProps {
  currentTeam: { id: string; name: string } | null;
  currentView: string;
  onToggleSidebar: () => void;
  collapsed: boolean;
  className?: string;
}

export function TeamPanel({
  currentTeam,
  _currentView,
  onToggleSidebar,
  collapsed,
  className,
}: TeamPanelProps) {
  const _collaborationSnap = useSnapshot(collaborationState);
  const [activeTab, setActiveTab] = useState<'overview' | 'members' | 'sessions' | 'notes'>('overview');
  
  // IPC hooks
  const { data: _userTeams } = useUserTeams();
  const { data: teamMembers } = useTeamMembers(currentTeam?.id);
  const { data: activeSessions } = useActiveSessions(currentTeam?.id);
  const _switchTeam = useSwitchTeam();

  const panelClasses = useMemo(() => {
    return cn(
      "team-panel h-full flex flex-col",
      "glass-bg glass-border glass-scrollbar",
      className
    );
  }, [className]);

  if (collapsed) {
    return (
      <div className={cn(panelClasses, "w-12 items-center py-4")}>
        <Button
          variant="glass-ghost"
          size="icon"
          onClick={onToggleSidebar}
          className="mb-4"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
        
        <div className="flex flex-col gap-2">
          <Button variant="glass-ghost" size="icon" title="Team Overview">
            <Users className="h-4 w-4" />
          </Button>
          <Button variant="glass-ghost" size="icon" title="Active Sessions">
            <Activity className="h-4 w-4" />
          </Button>
          <Button variant="glass-ghost" size="icon" title="Messages">
            <MessageSquare className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={panelClasses}>
      {/* Header with team info and collapse button */}
      <div className="flex items-center justify-between p-4 border-b border-white/10">
        <div className="flex-1 min-w-0">
          <h2 className="font-semibold glass-text truncate">
            {currentTeam?.name || 'Team'}
          </h2>
          {teamMembers && (
            <p className="text-sm glass-text-muted">
              {teamMembers.length} member{teamMembers.length !== 1 ? 's' : ''}
            </p>
          )}
        </div>
        <Button
          variant="glass-ghost"
          size="icon"
          onClick={onToggleSidebar}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
      </div>

      {/* Navigation tabs */}
      <div className="flex border-b border-white/10">
        {[
          { id: 'overview', label: 'Overview', icon: Users },
          { id: 'members', label: 'Members', icon: Users },
          { id: 'sessions', label: 'Sessions', icon: Activity },
          { id: 'notes', label: 'Notes', icon: MessageSquare },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id as 'overview' | 'members' | 'sessions' | 'notes')}
            className={cn(
              "flex-1 flex items-center justify-center gap-1 py-2 px-2 text-xs transition-colors",
              activeTab === id
                ? "glass-text border-b-2 border-white/30"
                : "glass-text-muted hover:glass-text"
            )}
          >
            <Icon className="h-3 w-3" />
            <span className="hidden lg:inline">{label}</span>
          </button>
        ))}
      </div>

      {/* Content area */}
      <div className="flex-1 overflow-auto glass-scrollbar">
        {activeTab === 'overview' && (
          <TeamOverview
            currentTeam={currentTeam}
            activeSessions={activeSessions}
            teamMembers={teamMembers}
          />
        )}
        
        {activeTab === 'members' && (
          <TeamMembers
            teamMembers={teamMembers}
            currentTeam={currentTeam}
          />
        )}
        
        {activeTab === 'sessions' && (
          <ActiveSessions
            sessions={activeSessions}
            currentTeam={currentTeam}
          />
        )}
        
        {activeTab === 'notes' && (
          <CollaborativeNotes
            currentTeam={currentTeam}
          />
        )}
      </div>

      {/* Footer with quick actions */}
      <div className="p-4 border-t border-white/10">
        <div className="flex gap-2">
          <Button variant="glass" size="sm" className="flex-1">
            <Share className="h-3 w-3 mr-1" />
            Share
          </Button>
          <Button variant="glass-outline" size="sm" className="flex-1">
            <Settings className="h-3 w-3 mr-1" />
            Settings
          </Button>
        </div>
      </div>
    </div>
  );
}

// Team Overview Component
function TeamOverview({ 
  _currentTeam, 
  activeSessions, 
  teamMembers 
}: {
  _currentTeam: { id: string; name: string } | null;
  activeSessions: unknown[];
  teamMembers: unknown[];
}) {
  return (
    <div className="p-4 space-y-4">
      <GlassCard variant="glass" padding="sm">
        <GlassCardHeader className="pb-2">
          <h3 className="font-medium glass-text">Team Stats</h3>
        </GlassCardHeader>
        <GlassCardContent className="pt-0">
          <div className="grid grid-cols-2 gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold glass-text">
                {teamMembers?.length || 0}
              </div>
              <div className="text-xs glass-text-muted">Members</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold glass-text">
                {activeSessions?.length || 0}
              </div>
              <div className="text-xs glass-text-muted">Active Sessions</div>
            </div>
          </div>
        </GlassCardContent>
      </GlassCard>

      <GlassCard variant="glass" padding="sm">
        <GlassCardHeader className="pb-2">
          <h3 className="font-medium glass-text">Recent Activity</h3>
        </GlassCardHeader>
        <GlassCardContent className="pt-0">
          <div className="space-y-2">
            <div className="text-sm glass-text-muted">
              No recent activity
            </div>
          </div>
        </GlassCardContent>
      </GlassCard>
    </div>
  );
}

// Team Members Component
function TeamMembers({ 
  teamMembers, 
  _currentTeam 
}: {
  teamMembers: Array<{ id: string; name: string; role: string; status: string }>;
  _currentTeam: { id: string; name: string } | null;
}) {
  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-medium glass-text">Team Members</h3>
        <Button variant="glass" size="xs">
          <Plus className="h-3 w-3 mr-1" />
          Invite
        </Button>
      </div>
      
      <div className="space-y-2">
        {teamMembers?.map((member: { id: string; name: string; role: string; status: string }) => (
          <div
            key={member.id}
            className="flex items-center gap-3 p-2 rounded glass-hover"
          >
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
              <span className="text-xs glass-text font-medium">
                {member.name?.charAt(0)?.toUpperCase() || '?'}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm glass-text truncate">{member.name}</div>
              <div className="text-xs glass-text-muted truncate">{member.email}</div>
            </div>
            <div className="text-xs glass-text-muted">{member.role}</div>
          </div>
        )) || (
          <div className="text-sm glass-text-muted text-center py-4">
            No team members found
          </div>
        )}
      </div>
    </div>
  );
}

// Active Sessions Component
function ActiveSessions({ 
  sessions, 
  _currentTeam 
}: {
  sessions: Array<{ id: string; name: string; participants: number; status: string }>;
  _currentTeam: { id: string; name: string } | null;
}) {
  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-medium glass-text">Active Sessions</h3>
        <Button variant="glass" size="xs">
          <Plus className="h-3 w-3 mr-1" />
          New
        </Button>
      </div>
      
      <div className="space-y-2">
        {sessions?.map((session: { id: string; name: string; participants: number; status: string }) => (
          <GlassCard key={session.id} variant="glass" padding="sm">
            <div className="flex items-center justify-between">
              <div className="flex-1 min-w-0">
                <div className="text-sm glass-text font-medium truncate">
                  {session.name}
                </div>
                <div className="text-xs glass-text-muted">
                  {session.participants?.length || 0} participants
                </div>
              </div>
              <Button variant="glass-ghost" size="xs">
                Join
              </Button>
            </div>
          </GlassCard>
        )) || (
          <div className="text-sm glass-text-muted text-center py-4">
            No active sessions
          </div>
        )}
      </div>
    </div>
  );
}

// Collaborative Notes Component
function CollaborativeNotes({ _currentTeam }: {
  _currentTeam: { id: string; name: string } | null;
}) {
  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-medium glass-text">Shared Notes</h3>
        <Button variant="glass" size="xs">
          <Plus className="h-3 w-3 mr-1" />
          Create
        </Button>
      </div>
      
      <div className="text-sm glass-text-muted text-center py-4">
        No shared notes yet
      </div>
    </div>
  );
}

export default TeamPanel;