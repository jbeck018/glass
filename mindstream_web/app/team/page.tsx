'use client'

import { useState, useEffect } from 'react'
import { 
  Users, 
  Plus, 
  Search, 
  Crown, 
  Shield, 
  UserCheck, 
  MoreVertical, 
  Settings,
  Mail,
  Calendar,
  Activity,
  Trash2,
  Edit,
  Copy,
  ExternalLink,
  UserPlus,
  Building,
  Globe,
  Lock
} from 'lucide-react'
import { useAuth } from '@/utils/auth'
import GradientBackground from '@/components/ui/GradientBackground'
import GlassCard from '@/components/ui/GlassCard'
import StatCard from '@/components/ui/StatCard'

interface TeamMember {
  id: string
  name: string
  email: string
  role: 'admin' | 'member' | 'viewer'
  avatar?: string
  joinedAt: string
  lastActive: string
  status: 'active' | 'invited' | 'inactive'
}

interface Team {
  id: string
  name: string
  description?: string
  memberCount: number
  createdAt: string
  plan: 'free' | 'pro' | 'enterprise'
}

export default function TeamPage() {
  const { user, isLoading: authLoading } = useAuth()
  const [activeTab, setActiveTab] = useState<'members' | 'settings' | 'billing'>('members')
  const [searchTerm, setSearchTerm] = useState('')
  const [showInviteModal, setShowInviteModal] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'admin' | 'member' | 'viewer'>('member')
  const [isInviting, setIsInviting] = useState(false)

  // Mock data - replace with actual API calls
  const [team, setTeam] = useState<Team>({
    id: '1',
    name: 'MindStream Team',
    description: 'Our collaborative AI workspace',
    memberCount: 5,
    createdAt: '2024-01-15',
    plan: 'pro'
  })

  const [members, setMembers] = useState<TeamMember[]>([
    {
      id: '1',
      name: 'John Doe',
      email: 'john@example.com',
      role: 'admin',
      joinedAt: '2024-01-15',
      lastActive: '2024-01-20',
      status: 'active'
    },
    {
      id: '2',
      name: 'Jane Smith',
      email: 'jane@example.com',
      role: 'member',
      joinedAt: '2024-01-16',
      lastActive: '2024-01-19',
      status: 'active'
    },
    {
      id: '3',
      name: 'Bob Wilson',
      email: 'bob@example.com',
      role: 'member',
      joinedAt: '2024-01-18',
      lastActive: '2024-01-18',
      status: 'invited'
    },
    {
      id: '4',
      name: 'Alice Brown',
      email: 'alice@example.com',
      role: 'viewer',
      joinedAt: '2024-01-20',
      lastActive: '2024-01-20',
      status: 'active'
    }
  ])

  const filteredMembers = members.filter(member =>
    member.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    member.email.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const handleInviteMember = async () => {
    if (!inviteEmail) return
    
    setIsInviting(true)
    try {
      // Mock API call - replace with actual implementation
      await new Promise(resolve => setTimeout(resolve, 1000))
      
      const newMember: TeamMember = {
        id: Date.now().toString(),
        name: inviteEmail.split('@')[0],
        email: inviteEmail,
        role: inviteRole,
        joinedAt: new Date().toISOString(),
        lastActive: new Date().toISOString(),
        status: 'invited'
      }
      
      setMembers(prev => [...prev, newMember])
      setInviteEmail('')
      setInviteRole('member')
      setShowInviteModal(false)
    } catch (error) {
      console.error('Failed to invite member:', error)
      alert('Failed to send invitation')
    } finally {
      setIsInviting(false)
    }
  }

  const handleRemoveMember = (memberId: string) => {
    if (!window.confirm('Are you sure you want to remove this member?')) return
    setMembers(prev => prev.filter(m => m.id !== memberId))
  }

  const getRoleIcon = (role: string) => {
    switch (role) {
      case 'admin': return Crown
      case 'member': return UserCheck
      case 'viewer': return Shield
      default: return UserCheck
    }
  }

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'admin': return 'text-yellow-600 bg-yellow-100'
      case 'member': return 'text-blue-600 bg-blue-100'
      case 'viewer': return 'text-gray-600 bg-gray-100'
      default: return 'text-blue-600 bg-blue-100'
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'text-green-600 bg-green-100'
      case 'invited': return 'text-yellow-600 bg-yellow-100'
      case 'inactive': return 'text-gray-600 bg-gray-100'
      default: return 'text-gray-600 bg-gray-100'
    }
  }

  if (authLoading) {
    return (
      <GradientBackground>
        <div className="flex items-center justify-center h-screen">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading team...</p>
          </div>
        </div>
      </GradientBackground>
    )
  }

  if (!user) {
    return null
  }

  return (
    <GradientBackground>
      <div className="px-8 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Team Collaboration</h1>
            <p className="text-gray-600">Manage your team members and workspace settings</p>
          </div>
          <button
            onClick={() => setShowInviteModal(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center space-x-2"
          >
            <UserPlus className="h-4 w-4" />
            <span>Invite Member</span>
          </button>
        </div>

        {/* Team Overview */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <StatCard
            title="Team Members"
            value={members.length}
            icon={Users}
            description="Active team size"
          />
          <StatCard
            title="Active Users"
            value={members.filter(m => m.status === 'active').length}
            icon={Activity}
            description="Currently active"
            trend={{ value: 10, label: 'this month' }}
          />
          <StatCard
            title="Pending Invites"
            value={members.filter(m => m.status === 'invited').length}
            icon={Mail}
            description="Waiting for response"
          />
          <StatCard
            title="Plan"
            value={team.plan.toUpperCase()}
            icon={Building}
            description={`${team.memberCount} seats used`}
          />
        </div>

        {/* Navigation Tabs */}
        <div className="mb-8">
          <div className="flex space-x-1 bg-white/20 backdrop-blur-sm rounded-lg p-1">
            {[
              { id: 'members', label: 'Members', icon: Users },
              { id: 'settings', label: 'Settings', icon: Settings },
              { id: 'billing', label: 'Billing', icon: Building }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center space-x-2 px-4 py-2 rounded-md transition-all ${
                  activeTab === tab.id
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <tab.icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Tab Content */}
        {activeTab === 'members' && (
          <div className="space-y-6">
            {/* Search */}
            <GlassCard variant="elevated" className="p-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search team members..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg bg-white/80 backdrop-blur-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </GlassCard>

            {/* Members List */}
            <GlassCard variant="elevated" className="overflow-hidden">
              <div className="px-6 py-4 border-b border-white/20 bg-white/20">
                <h3 className="text-lg font-semibold text-gray-900">Team Members</h3>
              </div>
              <div className="divide-y divide-white/10">
                {filteredMembers.map((member) => {
                  const RoleIcon = getRoleIcon(member.role)
                  return (
                    <div key={member.id} className="px-6 py-4 hover:bg-white/10 transition-colors">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-4">
                          <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white font-semibold">
                            {member.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <h4 className="text-lg font-medium text-gray-900">{member.name}</h4>
                            <p className="text-sm text-gray-600">{member.email}</p>
                            <div className="flex items-center space-x-2 mt-1">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getRoleColor(member.role)}`}>
                                <RoleIcon className="h-3 w-3 mr-1" />
                                {member.role}
                              </span>
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(member.status)}`}>
                                {member.status}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <div className="text-right text-sm text-gray-500">
                            <p>Joined {new Date(member.joinedAt).toLocaleDateString()}</p>
                            <p>Last active {new Date(member.lastActive).toLocaleDateString()}</p>
                          </div>
                          <div className="relative">
                            <button className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-white/20">
                              <MoreVertical className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </GlassCard>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="space-y-6">
            {/* Team Settings */}
            <GlassCard variant="elevated" className="p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Team Settings</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Team Name</label>
                  <input
                    type="text"
                    value={team.name}
                    onChange={(e) => setTeam(prev => ({ ...prev, name: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white/80 backdrop-blur-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
                  <textarea
                    value={team.description || ''}
                    onChange={(e) => setTeam(prev => ({ ...prev, description: e.target.value }))}
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white/80 backdrop-blur-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Describe your team workspace..."
                  />
                </div>
              </div>
            </GlassCard>

            {/* Privacy Settings */}
            <GlassCard variant="elevated" className="p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Privacy & Permissions</h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-white/30 rounded-lg">
                  <div className="flex items-center space-x-3">
                    <Globe className="h-5 w-5 text-blue-600" />
                    <div>
                      <p className="font-medium text-gray-900">Public Team</p>
                      <p className="text-sm text-gray-600">Anyone with the link can join</p>
                    </div>
                  </div>
                  <button className="px-3 py-1 text-sm border border-gray-300 rounded-lg hover:bg-white/20">
                    Configure
                  </button>
                </div>
                <div className="flex items-center justify-between p-4 bg-white/30 rounded-lg">
                  <div className="flex items-center space-x-3">
                    <Lock className="h-5 w-5 text-green-600" />
                    <div>
                      <p className="font-medium text-gray-900">Data Encryption</p>
                      <p className="text-sm text-gray-600">End-to-end encryption enabled</p>
                    </div>
                  </div>
                  <div className="w-4 h-4 bg-green-500 rounded-full"></div>
                </div>
              </div>
            </GlassCard>
          </div>
        )}

        {activeTab === 'billing' && (
          <div className="space-y-6">
            {/* Current Plan */}
            <GlassCard variant="elevated" className="p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Current Plan</h3>
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xl font-bold text-blue-600">Pro Plan</h4>
                  <p className="text-gray-600">$29/month per user</p>
                  <p className="text-sm text-gray-500 mt-1">Next billing date: January 30, 2024</p>
                </div>
                <div className="text-right">
                  <button className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
                    Manage Subscription
                  </button>
                </div>
              </div>
            </GlassCard>

            {/* Usage Stats */}
            <GlassCard variant="elevated" className="p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Usage This Month</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="text-center p-4 bg-white/30 rounded-lg">
                  <div className="text-2xl font-bold text-gray-900">245</div>
                  <div className="text-sm text-gray-600">Sessions</div>
                </div>
                <div className="text-center p-4 bg-white/30 rounded-lg">
                  <div className="text-2xl font-bold text-gray-900">1.2K</div>
                  <div className="text-sm text-gray-600">AI Messages</div>
                </div>
                <div className="text-center p-4 bg-white/30 rounded-lg">
                  <div className="text-2xl font-bold text-gray-900">12.5GB</div>
                  <div className="text-sm text-gray-600">Storage Used</div>
                </div>
              </div>
            </GlassCard>
          </div>
        )}

        {/* Invite Member Modal */}
        {showInviteModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 backdrop-blur-sm flex items-center justify-center z-50">
            <GlassCard variant="elevated" className="p-6 max-w-md w-full mx-4">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Invite Team Member</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Email Address</label>
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white/80 backdrop-blur-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="member@example.com"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Role</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as any)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white/80 backdrop-blur-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="viewer">Viewer - Can view shared content</option>
                    <option value="member">Member - Can create and share content</option>
                    <option value="admin">Admin - Full team management access</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-end space-x-3 mt-6">
                <button
                  onClick={() => setShowInviteModal(false)}
                  className="px-4 py-2 text-gray-700 hover:text-gray-900 transition-colors"
                  disabled={isInviting}
                >
                  Cancel
                </button>
                <button
                  onClick={handleInviteMember}
                  disabled={!inviteEmail || isInviting}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
                >
                  {isInviting ? (
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  ) : (
                    <Mail className="h-4 w-4" />
                  )}
                  <span>{isInviting ? 'Sending...' : 'Send Invite'}</span>
                </button>
              </div>
            </GlassCard>
          </div>
        )}
      </div>
    </GradientBackground>
  )
}