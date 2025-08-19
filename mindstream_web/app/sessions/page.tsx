'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { 
  Search, 
  Filter, 
  Calendar, 
  MessageSquare, 
  Mic, 
  Clock,
  MoreVertical,
  Download,
  Trash2,
  Eye,
  Play,
  Pause,
  Volume2,
  FileText,
  Tag,
  SortAsc,
  SortDesc
} from 'lucide-react'
import { useAuth } from '@/utils/auth'
import { getSessions, deleteSession, Session } from '@/utils/api'
import GradientBackground from '@/components/ui/GradientBackground'
import GlassCard from '@/components/ui/GlassCard'

type SortField = 'date' | 'title' | 'type' | 'duration'
type SortOrder = 'asc' | 'desc'
type FilterType = 'all' | 'ask' | 'listen'

export default function SessionsPage() {
  const { user, isLoading: authLoading } = useAuth()
  const [sessions, setSessions] = useState<Session[]>([])
  const [filteredSessions, setFilteredSessions] = useState<Session[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [filterType, setFilterType] = useState<FilterType>('all')
  const [sortField, setSortField] = useState<SortField>('date')
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc')
  const [selectedSessions, setSelectedSessions] = useState<string[]>([])
  const [showFilters, setShowFilters] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [dateRange, setDateRange] = useState({ start: '', end: '' })

  useEffect(() => {
    const fetchSessions = async () => {
      if (authLoading || !user) return

      try {
        const fetchedSessions = await getSessions()
        setSessions(fetchedSessions)
        setFilteredSessions(fetchedSessions)
      } catch (error) {
        console.error('Failed to fetch sessions:', error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchSessions()
  }, [user, authLoading])

  useEffect(() => {
    let filtered = sessions.filter(session => {
      // Search filter
      const matchesSearch = !searchTerm || 
        session.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        session.session_type?.toLowerCase().includes(searchTerm.toLowerCase())

      // Type filter
      const matchesType = filterType === 'all' || session.session_type === filterType

      // Date range filter
      const sessionDate = new Date(session.started_at * 1000)
      const matchesDateRange = (!dateRange.start || sessionDate >= new Date(dateRange.start)) &&
                               (!dateRange.end || sessionDate <= new Date(dateRange.end))

      return matchesSearch && matchesType && matchesDateRange
    })

    // Sort sessions
    filtered.sort((a, b) => {
      let aValue: any, bValue: any

      switch (sortField) {
        case 'date':
          aValue = a.started_at
          bValue = b.started_at
          break
        case 'title':
          aValue = a.title || `${a.session_type} Session`
          bValue = b.title || `${b.session_type} Session`
          break
        case 'type':
          aValue = a.session_type
          bValue = b.session_type
          break
        case 'duration':
          aValue = (a.ended_at || a.started_at) - a.started_at
          bValue = (b.ended_at || b.started_at) - b.started_at
          break
        default:
          aValue = a.started_at
          bValue = b.started_at
      }

      if (typeof aValue === 'string') {
        return sortOrder === 'asc' 
          ? aValue.localeCompare(bValue)
          : bValue.localeCompare(aValue)
      }

      return sortOrder === 'asc' ? aValue - bValue : bValue - aValue
    })

    setFilteredSessions(filtered)
  }, [sessions, searchTerm, filterType, sortField, sortOrder, dateRange])

  const handleDelete = async (sessionId: string) => {
    if (!window.confirm('Are you sure you want to delete this session? This cannot be undone.')) return
    
    setDeletingId(sessionId)
    try {
      await deleteSession(sessionId)
      setSessions(prev => prev.filter(s => s.id !== sessionId))
      setSelectedSessions(prev => prev.filter(id => id !== sessionId))
    } catch (error) {
      console.error('Failed to delete session:', error)
      alert('Failed to delete session.')
    } finally {
      setDeletingId(null)
    }
  }

  const handleBulkDelete = async () => {
    if (selectedSessions.length === 0) return
    if (!window.confirm(`Delete ${selectedSessions.length} selected sessions? This cannot be undone.`)) return

    try {
      await Promise.all(selectedSessions.map(id => deleteSession(id)))
      setSessions(prev => prev.filter(s => !selectedSessions.includes(s.id)))
      setSelectedSessions([])
    } catch (error) {
      console.error('Failed to delete sessions:', error)
      alert('Failed to delete some sessions.')
    }
  }

  const toggleSessionSelection = (sessionId: string) => {
    setSelectedSessions(prev => 
      prev.includes(sessionId) 
        ? prev.filter(id => id !== sessionId)
        : [...prev, sessionId]
    )
  }

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortOrder('desc')
    }
  }

  const getSessionDuration = (session: Session) => {
    const duration = ((session.ended_at || session.started_at) - session.started_at) / 60
    return Math.round(duration)
  }

  const getSessionIcon = (type: string) => {
    return type === 'listen' ? Mic : MessageSquare
  }

  if (authLoading || isLoading) {
    return (
      <GradientBackground>
        <div className="flex items-center justify-center h-screen">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading sessions...</p>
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
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Sessions Manager</h1>
            <p className="text-gray-600">Manage all your conversation sessions and recordings</p>
          </div>
          <div className="flex items-center space-x-4">
            {selectedSessions.length > 0 && (
              <div className="flex items-center space-x-2 px-4 py-2 bg-blue-100 rounded-lg">
                <span className="text-sm font-medium text-blue-800">
                  {selectedSessions.length} selected
                </span>
                <button
                  onClick={handleBulkDelete}
                  className="text-red-600 hover:text-red-700 p-1"
                  title="Delete selected"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )}
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`px-4 py-2 rounded-lg transition-colors flex items-center space-x-2 ${
                showFilters ? 'bg-blue-600 text-white' : 'bg-white/80 text-gray-700 hover:bg-white'
              }`}
            >
              <Filter className="h-4 w-4" />
              <span>Filters</span>
            </button>
          </div>
        </div>

        {/* Search and Filters */}
        <GlassCard variant="elevated" className="p-6 mb-8">
          <div className="flex items-center space-x-4 mb-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search sessions..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg bg-white/80 backdrop-blur-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as FilterType)}
              className="px-4 py-2 border border-gray-300 rounded-lg bg-white/80 backdrop-blur-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="all">All Types</option>
              <option value="ask">Chat Sessions</option>
              <option value="listen">Voice Recordings</option>
            </select>
          </div>

          {showFilters && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-white/20">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Start Date</label>
                <input
                  type="date"
                  value={dateRange.start}
                  onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white/80 backdrop-blur-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">End Date</label>
                <input
                  type="date"
                  value={dateRange.end}
                  onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white/80 backdrop-blur-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div className="flex items-end">
                <button
                  onClick={() => {
                    setDateRange({ start: '', end: '' })
                    setSearchTerm('')
                    setFilterType('all')
                  }}
                  className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 underline"
                >
                  Clear Filters
                </button>
              </div>
            </div>
          )}
        </GlassCard>

        {/* Sessions List */}
        <GlassCard variant="elevated" className="overflow-hidden">
          {/* Table Header */}
          <div className="px-6 py-4 border-b border-white/20 bg-white/20">
            <div className="grid grid-cols-12 gap-4 text-sm font-medium text-gray-700">
              <div className="col-span-1 flex items-center">
                <input
                  type="checkbox"
                  checked={selectedSessions.length === filteredSessions.length && filteredSessions.length > 0}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedSessions(filteredSessions.map(s => s.id))
                    } else {
                      setSelectedSessions([])
                    }
                  }}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
              </div>
              <div className="col-span-4">
                <button
                  onClick={() => toggleSort('title')}
                  className="flex items-center space-x-1 hover:text-gray-900"
                >
                  <span>Title</span>
                  {sortField === 'title' && (
                    sortOrder === 'asc' ? <SortAsc className="h-3 w-3" /> : <SortDesc className="h-3 w-3" />
                  )}
                </button>
              </div>
              <div className="col-span-2">
                <button
                  onClick={() => toggleSort('type')}
                  className="flex items-center space-x-1 hover:text-gray-900"
                >
                  <span>Type</span>
                  {sortField === 'type' && (
                    sortOrder === 'asc' ? <SortAsc className="h-3 w-3" /> : <SortDesc className="h-3 w-3" />
                  )}
                </button>
              </div>
              <div className="col-span-2">
                <button
                  onClick={() => toggleSort('date')}
                  className="flex items-center space-x-1 hover:text-gray-900"
                >
                  <span>Date</span>
                  {sortField === 'date' && (
                    sortOrder === 'asc' ? <SortAsc className="h-3 w-3" /> : <SortDesc className="h-3 w-3" />
                  )}
                </button>
              </div>
              <div className="col-span-2">
                <button
                  onClick={() => toggleSort('duration')}
                  className="flex items-center space-x-1 hover:text-gray-900"
                >
                  <span>Duration</span>
                  {sortField === 'duration' && (
                    sortOrder === 'asc' ? <SortAsc className="h-3 w-3" /> : <SortDesc className="h-3 w-3" />
                  )}
                </button>
              </div>
              <div className="col-span-1">Actions</div>
            </div>
          </div>

          {/* Sessions List */}
          <div className="max-h-96 overflow-y-auto">
            {filteredSessions.length > 0 ? (
              filteredSessions.map((session) => {
                const SessionIcon = getSessionIcon(session.session_type)
                const duration = getSessionDuration(session)
                
                return (
                  <div
                    key={session.id}
                    className={`px-6 py-4 border-b border-white/10 hover:bg-white/20 transition-colors ${
                      selectedSessions.includes(session.id) ? 'bg-blue-50/50' : ''
                    }`}
                  >
                    <div className="grid grid-cols-12 gap-4 items-center">
                      <div className="col-span-1">
                        <input
                          type="checkbox"
                          checked={selectedSessions.includes(session.id)}
                          onChange={() => toggleSessionSelection(session.id)}
                          className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                      </div>
                      <div className="col-span-4">
                        <div className="flex items-center space-x-3">
                          <div className={`p-2 rounded-lg ${
                            session.session_type === 'listen' 
                              ? 'bg-red-100 text-red-600' 
                              : 'bg-blue-100 text-blue-600'
                          }`}>
                            <SessionIcon className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="font-medium text-gray-900">
                              {session.title || `${session.session_type === 'listen' ? 'Recording' : 'Chat'} Session`}
                            </p>
                            <p className="text-sm text-gray-500">
                              {session.message_count ? `${session.message_count} messages` : 'No messages'}
                            </p>
                          </div>
                        </div>
                      </div>
                      <div className="col-span-2">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          session.session_type === 'listen'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}>
                          {session.session_type === 'listen' ? 'Voice Recording' : 'Chat Session'}
                        </span>
                      </div>
                      <div className="col-span-2 text-sm text-gray-600">
                        {new Date(session.started_at * 1000).toLocaleDateString()}
                      </div>
                      <div className="col-span-2 text-sm text-gray-600">
                        <div className="flex items-center space-x-1">
                          <Clock className="h-3 w-3" />
                          <span>{duration}m</span>
                        </div>
                      </div>
                      <div className="col-span-1">
                        <div className="flex items-center space-x-1">
                          <Link
                            href={`/activity/details?sessionId=${session.id}`}
                            className="p-1 text-gray-400 hover:text-blue-600 transition-colors"
                            title="View details"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                          <button
                            onClick={() => handleDelete(session.id)}
                            disabled={deletingId === session.id}
                            className="p-1 text-gray-400 hover:text-red-600 transition-colors disabled:opacity-50"
                            title="Delete session"
                          >
                            {deletingId === session.id ? (
                              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-red-600"></div>
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })
            ) : (
              <div className="px-6 py-12 text-center text-gray-500">
                <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p className="text-lg font-medium mb-2">No sessions found</p>
                <p className="text-sm">
                  {searchTerm || filterType !== 'all' || dateRange.start || dateRange.end
                    ? 'Try adjusting your filters or search terms'
                    : 'Start using MindStream to see your sessions here'
                  }
                </p>
              </div>
            )}
          </div>
        </GlassCard>

        {/* Summary Stats */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-4 gap-4">
          <GlassCard variant="subtle" className="p-4 text-center">
            <div className="text-2xl font-bold text-gray-900">{filteredSessions.length}</div>
            <div className="text-sm text-gray-600">Total Sessions</div>
          </GlassCard>
          <GlassCard variant="subtle" className="p-4 text-center">
            <div className="text-2xl font-bold text-blue-600">
              {filteredSessions.filter(s => s.session_type === 'ask').length}
            </div>
            <div className="text-sm text-gray-600">Chat Sessions</div>
          </GlassCard>
          <GlassCard variant="subtle" className="p-4 text-center">
            <div className="text-2xl font-bold text-red-600">
              {filteredSessions.filter(s => s.session_type === 'listen').length}
            </div>
            <div className="text-sm text-gray-600">Voice Recordings</div>
          </GlassCard>
          <GlassCard variant="subtle" className="p-4 text-center">
            <div className="text-2xl font-bold text-green-600">
              {Math.round(filteredSessions.reduce((sum, s) => sum + getSessionDuration(s), 0))}m
            </div>
            <div className="text-sm text-gray-600">Total Duration</div>
          </GlassCard>
        </div>
      </div>
    </GradientBackground>
  )
}