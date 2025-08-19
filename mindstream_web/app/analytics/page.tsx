'use client'

import { useState, useEffect } from 'react'
import { 
  BarChart, 
  Bar, 
  LineChart, 
  Line, 
  PieChart, 
  Pie, 
  Cell,
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  Area,
  AreaChart,
  Legend
} from 'recharts'
import { 
  TrendingUp, 
  Calendar, 
  Clock, 
  MessageSquare, 
  Mic,
  Brain,
  Users,
  Activity,
  BarChart3,
  Download
} from 'lucide-react'
import { useAuth } from '@/utils/auth'
import { getSessions } from '@/utils/api'
import GradientBackground from '@/components/ui/GradientBackground'
import GlassCard from '@/components/ui/GlassCard'
import StatCard from '@/components/ui/StatCard'

interface AnalyticsData {
  dailyActivity: Array<{
    date: string
    sessions: number
    messages: number
    transcripts: number
    duration: number
  }>
  hourlyPattern: Array<{
    hour: string
    count: number
  }>
  sessionTypes: Array<{
    name: string
    value: number
    color: string
  }>
  monthlyTrends: Array<{
    month: string
    sessions: number
    avgDuration: number
  }>
  weeklyComparison: Array<{
    week: string
    thisWeek: number
    lastWeek: number
  }>
}

export default function AnalyticsPage() {
  const { user, isLoading: authLoading } = useAuth()
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '90d' | '1y'>('30d')

  useEffect(() => {
    const fetchAnalytics = async () => {
      if (authLoading || !user) return

      try {
        const sessions = await getSessions()
        
        // Generate daily activity data for the last 30 days
        const now = new Date()
        const dailyActivity = []
        for (let i = 29; i >= 0; i--) {
          const date = new Date(now)
          date.setDate(date.getDate() - i)
          const dateStr = date.toISOString().split('T')[0]
          
          const daySessions = sessions.filter(s => {
            const sessionDate = new Date(s.started_at * 1000).toISOString().split('T')[0]
            return sessionDate === dateStr
          })
          
          dailyActivity.push({
            date: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
            sessions: daySessions.length,
            messages: daySessions.reduce((sum, s) => sum + (s.message_count || 0), 0),
            transcripts: daySessions.filter(s => s.session_type === 'listen').length,
            duration: daySessions.reduce((sum, s) => sum + ((s.ended_at || s.started_at) - s.started_at), 0) / 60
          })
        }

        // Generate hourly pattern
        const hourlyPattern = Array.from({ length: 24 }, (_, hour) => {
          const hourSessions = sessions.filter(s => {
            const sessionHour = new Date(s.started_at * 1000).getHours()
            return sessionHour === hour
          })
          return {
            hour: `${hour}:00`,
            count: hourSessions.length
          }
        })

        // Session types distribution
        const askSessions = sessions.filter(s => s.session_type === 'ask').length
        const listenSessions = sessions.filter(s => s.session_type === 'listen').length
        const sessionTypes = [
          { name: 'Chat Sessions', value: askSessions, color: '#3b82f6' },
          { name: 'Voice Transcripts', value: listenSessions, color: '#ef4444' },
        ]

        // Monthly trends (last 6 months)
        const monthlyTrends = []
        for (let i = 5; i >= 0; i--) {
          const date = new Date(now)
          date.setMonth(date.getMonth() - i)
          const monthStr = date.toISOString().substring(0, 7)
          
          const monthSessions = sessions.filter(s => {
            const sessionMonth = new Date(s.started_at * 1000).toISOString().substring(0, 7)
            return sessionMonth === monthStr
          })
          
          const avgDuration = monthSessions.length > 0 
            ? monthSessions.reduce((sum, s) => sum + ((s.ended_at || s.started_at) - s.started_at), 0) / monthSessions.length / 60
            : 0

          monthlyTrends.push({
            month: date.toLocaleDateString('en-US', { month: 'short' }),
            sessions: monthSessions.length,
            avgDuration: Math.round(avgDuration)
          })
        }

        // Weekly comparison (last 4 weeks)
        const weeklyComparison = []
        for (let i = 3; i >= 0; i--) {
          const weekStart = new Date(now)
          weekStart.setDate(weekStart.getDate() - (i * 7 + 6))
          const weekEnd = new Date(now)
          weekEnd.setDate(weekEnd.getDate() - (i * 7))
          
          const thisWeekSessions = sessions.filter(s => {
            const sessionDate = new Date(s.started_at * 1000)
            return sessionDate >= weekStart && sessionDate <= weekEnd
          })

          const lastWeekStart = new Date(weekStart)
          lastWeekStart.setDate(lastWeekStart.getDate() - 7)
          const lastWeekEnd = new Date(weekEnd)
          lastWeekEnd.setDate(lastWeekEnd.getDate() - 7)
          
          const lastWeekSessions = sessions.filter(s => {
            const sessionDate = new Date(s.started_at * 1000)
            return sessionDate >= lastWeekStart && sessionDate <= lastWeekEnd
          })

          weeklyComparison.push({
            week: `Week ${4-i}`,
            thisWeek: thisWeekSessions.length,
            lastWeek: lastWeekSessions.length
          })
        }

        setAnalytics({
          dailyActivity,
          hourlyPattern,
          sessionTypes,
          monthlyTrends,
          weeklyComparison
        })
      } catch (error) {
        console.error('Failed to fetch analytics:', error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchAnalytics()
  }, [user, authLoading, timeRange])

  if (authLoading || isLoading) {
    return (
      <GradientBackground>
        <div className="flex items-center justify-center h-screen">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading analytics...</p>
          </div>
        </div>
      </GradientBackground>
    )
  }

  if (!user) {
    return null
  }

  const totalSessions = analytics?.dailyActivity.reduce((sum, day) => sum + day.sessions, 0) || 0
  const totalMessages = analytics?.dailyActivity.reduce((sum, day) => sum + day.messages, 0) || 0
  const totalDuration = analytics?.dailyActivity.reduce((sum, day) => sum + day.duration, 0) || 0
  const avgSessionLength = totalSessions > 0 ? Math.round(totalDuration / totalSessions) : 0

  return (
    <GradientBackground>
      <div className="px-8 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Analytics Dashboard</h1>
            <p className="text-gray-600">Track your MindStream usage patterns and insights</p>
          </div>
          <div className="flex items-center space-x-4">
            <select 
              value={timeRange} 
              onChange={(e) => setTimeRange(e.target.value as any)}
              className="px-4 py-2 border border-gray-300 rounded-lg bg-white/80 backdrop-blur-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="1y">Last year</option>
            </select>
            <button className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center space-x-2">
              <Download className="h-4 w-4" />
              <span>Export</span>
            </button>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <StatCard
            title="Total Sessions"
            value={totalSessions}
            icon={Activity}
            trend={{ value: 15, label: 'vs last period' }}
            description="All conversation sessions"
          />
          <StatCard
            title="Total Messages"
            value={totalMessages}
            icon={MessageSquare}
            trend={{ value: 8, label: 'vs last period' }}
            description="AI interactions sent"
          />
          <StatCard
            title="Total Duration"
            value={`${Math.round(totalDuration)}m`}
            icon={Clock}
            trend={{ value: -5, label: 'vs last period' }}
            description="Time spent in sessions"
          />
          <StatCard
            title="Avg Session"
            value={`${avgSessionLength}m`}
            icon={TrendingUp}
            trend={{ value: 3, label: 'vs last period' }}
            description="Average session length"
          />
        </div>

        {/* Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          {/* Daily Activity Chart */}
          <GlassCard variant="elevated" className="p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-gray-900">Daily Activity</h2>
              <BarChart3 className="h-5 w-5 text-blue-500" />
            </div>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics?.dailyActivity}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.1)" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'rgba(255,255,255,0.95)', 
                      backdropFilter: 'blur(10px)',
                      border: '1px solid rgba(255,255,255,0.2)',
                      borderRadius: '8px'
                    }} 
                  />
                  <Area 
                    type="monotone" 
                    dataKey="sessions" 
                    stroke="#3b82f6" 
                    fill="url(#colorSessions)" 
                    strokeWidth={2}
                  />
                  <Area 
                    type="monotone" 
                    dataKey="messages" 
                    stroke="#10b981" 
                    fill="url(#colorMessages)" 
                    strokeWidth={2}
                  />
                  <defs>
                    <linearGradient id="colorSessions" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="colorMessages" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <Legend />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>

          {/* Session Types Distribution */}
          <GlassCard variant="elevated" className="p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-gray-900">Session Types</h2>
              <Brain className="h-5 w-5 text-purple-500" />
            </div>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics?.sessionTypes}
                    cx="50%"
                    cy="50%"
                    outerRadius={100}
                    fill="#8884d8"
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  >
                    {analytics?.sessionTypes.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>
        </div>

        {/* More Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          {/* Hourly Usage Pattern */}
          <GlassCard variant="elevated" className="p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-gray-900">Usage by Hour</h2>
              <Clock className="h-5 w-5 text-orange-500" />
            </div>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.hourlyPattern}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.1)" />
                  <XAxis dataKey="hour" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'rgba(255,255,255,0.95)', 
                      backdropFilter: 'blur(10px)',
                      border: '1px solid rgba(255,255,255,0.2)',
                      borderRadius: '8px'
                    }} 
                  />
                  <Bar 
                    dataKey="count" 
                    fill="url(#colorHourly)" 
                    radius={[4, 4, 0, 0]}
                  />
                  <defs>
                    <linearGradient id="colorHourly" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.3}/>
                    </linearGradient>
                  </defs>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>

          {/* Monthly Trends */}
          <GlassCard variant="elevated" className="p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-gray-900">Monthly Trends</h2>
              <Calendar className="h-5 w-5 text-green-500" />
            </div>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analytics?.monthlyTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.1)" />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'rgba(255,255,255,0.95)', 
                      backdropFilter: 'blur(10px)',
                      border: '1px solid rgba(255,255,255,0.2)',
                      borderRadius: '8px'
                    }} 
                  />
                  <Line 
                    type="monotone" 
                    dataKey="sessions" 
                    stroke="#10b981" 
                    strokeWidth={3}
                    dot={{ fill: '#10b981', strokeWidth: 2, r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="avgDuration" 
                    stroke="#8b5cf6" 
                    strokeWidth={3}
                    dot={{ fill: '#8b5cf6', strokeWidth: 2, r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                  <Legend />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>
        </div>

        {/* Weekly Comparison */}
        <GlassCard variant="elevated" className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-semibold text-gray-900">Weekly Comparison</h2>
            <TrendingUp className="h-5 w-5 text-indigo-500" />
          </div>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics?.weeklyComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.1)" />
                <XAxis dataKey="week" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'rgba(255,255,255,0.95)', 
                    backdropFilter: 'blur(10px)',
                    border: '1px solid rgba(255,255,255,0.2)',
                    borderRadius: '8px'
                  }} 
                />
                <Bar dataKey="thisWeek" fill="#6366f1" name="This Period" radius={[2, 2, 0, 0]} />
                <Bar dataKey="lastWeek" fill="#d1d5db" name="Previous Period" radius={[2, 2, 0, 0]} />
                <Legend />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>
      </div>
    </GradientBackground>
  )
}