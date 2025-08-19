'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { 
  MessageSquare, 
  Activity, 
  Users, 
  Brain, 
  Clock,
  Zap,
  TrendingUp,
  Calendar,
  Settings,
  ArrowRight,
  Mic,
  BarChart3
} from 'lucide-react'
import { useAuth } from '@/utils/auth'
import { getSessions, getStats } from '@/utils/api'
import GradientBackground from '@/components/ui/GradientBackground'
import GlassCard from '@/components/ui/GlassCard'
import StatCard from '@/components/ui/StatCard'

interface DashboardStats {
  totalSessions: number
  totalTranscripts: number
  totalMessages: number
  weeklyActivity: number
  averageSessionLength: number
  recentActivity: Array<{
    id: string
    type: 'session' | 'message' | 'transcript'
    title: string
    timestamp: number
  }>
}

export default function Dashboard() {
  const { user, isLoading: authLoading } = useAuth()
  const router = useRouter()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const fetchDashboardData = async () => {
      if (authLoading) return
      
      if (!user) {
        router.push('/login')
        return
      }

      try {
        // Fetch sessions and compute stats
        const sessions = await getSessions()
        
        const now = Date.now()
        const oneWeekAgo = now - (7 * 24 * 60 * 60 * 1000)
        const weeklyActivity = sessions.filter(s => s.started_at * 1000 > oneWeekAgo).length
        
        const totalMessages = sessions.reduce((sum, session) => sum + (session.message_count || 0), 0)
        const totalTranscripts = sessions.filter(s => s.session_type === 'listen').length
        const avgLength = sessions.length > 0 
          ? sessions.reduce((sum, s) => sum + ((s.ended_at || s.started_at) - s.started_at), 0) / sessions.length / 60
          : 0

        const recentActivity = sessions
          .slice(0, 5)
          .map(s => ({
            id: s.id,
            type: s.session_type === 'listen' ? 'transcript' as const : 'session' as const,
            title: s.title || `${s.session_type === 'listen' ? 'Recording' : 'Chat'} Session`,
            timestamp: s.started_at * 1000
          }))

        setStats({
          totalSessions: sessions.length,
          totalTranscripts,
          totalMessages,
          weeklyActivity,
          averageSessionLength: Math.round(avgLength),
          recentActivity
        })
      } catch (error) {
        console.error('Failed to fetch dashboard data:', error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchDashboardData()
  }, [user, authLoading, router])

  if (authLoading || isLoading) {
    return (
      <GradientBackground>
        <div className="flex items-center justify-center h-screen">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading dashboard...</p>
          </div>
        </div>
      </GradientBackground>
    )
  }

  if (!user) {
    return null // Will redirect to login
  }

  const getGreeting = () => {
    const hour = new Date().getHours()
    if (hour < 12) return 'Good morning'
    if (hour < 18) return 'Good afternoon'
    return 'Good evening'
  }

  const quickActions = [
    {
      title: 'Start Recording',
      description: 'Capture and transcribe audio',
      icon: Mic,
      href: '#',
      gradient: 'from-red-500 to-pink-600'
    },
    {
      title: 'New Chat',
      description: 'Begin AI conversation',
      icon: MessageSquare,
      href: '#',
      gradient: 'from-blue-500 to-indigo-600'
    },
    {
      title: 'View Analytics',
      description: 'Analyze your activity',
      icon: BarChart3,
      href: '/analytics',
      gradient: 'from-emerald-500 to-teal-600'
    },
    {
      title: 'Team Collaboration',
      description: 'Manage team workspace',
      icon: Users,
      href: '/team',
      gradient: 'from-purple-500 to-violet-600'
    }
  ]

  return (
    <GradientBackground>
      <div className="px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            {getGreeting()}, {user.display_name || 'User'}
          </h1>
          <p className="text-gray-600">Here's what's happening with your MindStream workspace today.</p>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <StatCard
            title="Total Sessions"
            value={stats?.totalSessions || 0}
            icon={Activity}
            trend={{
              value: stats?.weeklyActivity || 0,
              label: 'this week'
            }}
            description="All-time conversations"
          />
          <StatCard
            title="Voice Transcripts"
            value={stats?.totalTranscripts || 0}
            icon={Mic}
            description="Audio recordings processed"
          />
          <StatCard
            title="AI Messages"
            value={stats?.totalMessages || 0}
            icon={MessageSquare}
            trend={{
              value: 12,
              label: 'vs last week'
            }}
            description="Total AI interactions"
          />
          <StatCard
            title="Avg Session"
            value={`${stats?.averageSessionLength || 0}m`}
            icon={Clock}
            description="Average session duration"
          />
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
          {/* Quick Actions */}
          <div className="lg:col-span-2">
            <GlassCard variant="elevated" className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-semibold text-gray-900">Quick Actions</h2>
                <Zap className="h-5 w-5 text-yellow-500" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {quickActions.map((action, index) => (
                  <Link
                    key={index}
                    href={action.href}
                    className="group relative p-4 rounded-xl bg-white/50 backdrop-blur-sm border border-white/20 hover:bg-white/70 transition-all duration-200 hover:scale-105"
                  >
                    <div className="flex items-center space-x-3">
                      <div className={`p-2 rounded-lg bg-gradient-to-br ${action.gradient} text-white group-hover:scale-110 transition-transform duration-200`}>
                        <action.icon className="h-5 w-5" />
                      </div>
                      <div className="flex-1">
                        <h3 className="font-medium text-gray-900 group-hover:text-gray-700 transition-colors">
                          {action.title}
                        </h3>
                        <p className="text-sm text-gray-600">{action.description}</p>
                      </div>
                      <ArrowRight className="h-4 w-4 text-gray-400 group-hover:text-gray-600 group-hover:translate-x-1 transition-all duration-200" />
                    </div>
                  </Link>
                ))}
              </div>
            </GlassCard>
          </div>

          {/* Recent Activity */}
          <div>
            <GlassCard variant="elevated" className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-semibold text-gray-900">Recent Activity</h2>
                <TrendingUp className="h-5 w-5 text-green-500" />
              </div>
              <div className="space-y-4">
                {stats?.recentActivity.length ? (
                  stats.recentActivity.map((item, index) => (
                    <div key={item.id} className="flex items-center space-x-3 p-3 rounded-lg bg-white/30 backdrop-blur-sm">
                      <div className="flex-shrink-0">
                        {item.type === 'transcript' ? (
                          <Mic className="h-4 w-4 text-red-600" />
                        ) : (
                          <MessageSquare className="h-4 w-4 text-blue-600" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">{item.title}</p>
                        <p className="text-xs text-gray-500">
                          {new Date(item.timestamp).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    <Brain className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">No recent activity</p>
                    <p className="text-xs mt-1">Start a session to see activity here</p>
                  </div>
                )}
              </div>
              {stats?.recentActivity.length ? (
                <div className="mt-4 pt-4 border-t border-white/20">
                  <Link 
                    href="/activity" 
                    className="text-sm text-blue-600 hover:text-blue-700 font-medium flex items-center justify-center space-x-1 hover:underline"
                  >
                    <span>View all activity</span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              ) : null}
            </GlassCard>
          </div>
        </div>

        {/* Bottom Navigation Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Link href="/personalize">
            <GlassCard variant="subtle" className="p-6 hover:bg-white/20 transition-all duration-200 cursor-pointer group">
              <div className="flex items-center space-x-3">
                <Settings className="h-6 w-6 text-gray-600 group-hover:text-gray-800 transition-colors" />
                <div>
                  <h3 className="font-medium text-gray-900 group-hover:text-gray-700">Personalize</h3>
                  <p className="text-sm text-gray-600">Customize AI behavior and prompts</p>
                </div>
              </div>
            </GlassCard>
          </Link>

          <Link href="/analytics">
            <GlassCard variant="subtle" className="p-6 hover:bg-white/20 transition-all duration-200 cursor-pointer group">
              <div className="flex items-center space-x-3">
                <BarChart3 className="h-6 w-6 text-gray-600 group-hover:text-gray-800 transition-colors" />
                <div>
                  <h3 className="font-medium text-gray-900 group-hover:text-gray-700">Analytics</h3>
                  <p className="text-sm text-gray-600">View detailed usage statistics</p>
                </div>
              </div>
            </GlassCard>
          </Link>

          <Link href="/team">
            <GlassCard variant="subtle" className="p-6 hover:bg-white/20 transition-all duration-200 cursor-pointer group">
              <div className="flex items-center space-x-3">
                <Users className="h-6 w-6 text-gray-600 group-hover:text-gray-800 transition-colors" />
                <div>
                  <h3 className="font-medium text-gray-900 group-hover:text-gray-700">Team</h3>
                  <p className="text-sm text-gray-600">Collaborate with your team</p>
                </div>
              </div>
            </GlassCard>
          </Link>
        </div>
      </div>
    </GradientBackground>
  )
} 