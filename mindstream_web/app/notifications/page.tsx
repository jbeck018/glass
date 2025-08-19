'use client'

import { useState, useEffect } from 'react'
import { 
  Bell, 
  CheckCircle, 
  AlertTriangle, 
  Info, 
  X,
  Filter,
  MoreVertical,
  Clock,
  User,
  Settings,
  Trash2,
  Archive,
  Eye,
  Volume2,
  VolumeX,
  Zap,
  MessageSquare,
  Users,
  Shield,
  RefreshCw
} from 'lucide-react'
import { useAuth } from '@/utils/auth'
import GradientBackground from '@/components/ui/GradientBackground'
import GlassCard from '@/components/ui/GlassCard'
import StatCard from '@/components/ui/StatCard'

interface Notification {
  id: string
  type: 'info' | 'success' | 'warning' | 'error'
  title: string
  message: string
  timestamp: string
  read: boolean
  category: 'system' | 'team' | 'session' | 'integration' | 'billing'
  actionUrl?: string
  actionLabel?: string
  source?: string
  metadata?: Record<string, any>
}

type FilterType = 'all' | 'unread' | 'system' | 'team' | 'session' | 'integration' | 'billing'
type SortOrder = 'newest' | 'oldest' | 'unread'

export default function NotificationsPage() {
  const { user, isLoading: authLoading } = useAuth()
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [filter, setFilter] = useState<FilterType>('all')
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest')
  const [selectedNotifications, setSelectedNotifications] = useState<string[]>([])
  const [showSettings, setShowSettings] = useState(false)
  const [notificationSettings, setNotificationSettings] = useState({
    emailNotifications: true,
    pushNotifications: true,
    soundEnabled: true,
    categories: {
      system: true,
      team: true,
      session: true,
      integration: true,
      billing: true
    }
  })

  useEffect(() => {
    const fetchNotifications = async () => {
      if (authLoading || !user) return

      try {
        // Mock data - replace with actual API call
        const mockNotifications: Notification[] = [
          {
            id: '1',
            type: 'success',
            title: 'Session Completed',
            message: 'Your 45-minute conversation session has been successfully transcribed and analyzed.',
            timestamp: '2024-01-20T15:30:00Z',
            read: false,
            category: 'session',
            actionUrl: '/activity/details?sessionId=123',
            actionLabel: 'View Session',
            source: 'MindStream AI'
          },
          {
            id: '2',
            type: 'warning',
            title: 'API Key Expiring',
            message: 'Your OpenAI API key will expire in 7 days. Please update it to avoid service interruption.',
            timestamp: '2024-01-20T14:15:00Z',
            read: false,
            category: 'integration',
            actionUrl: '/integrations',
            actionLabel: 'Update API Key',
            source: 'OpenAI Integration'
          },
          {
            id: '3',
            type: 'info',
            title: 'New Team Member',
            message: 'Alice Brown has joined your team as a viewer. They now have access to shared sessions.',
            timestamp: '2024-01-20T13:45:00Z',
            read: true,
            category: 'team',
            actionUrl: '/team',
            actionLabel: 'View Team',
            source: 'Team Management'
          },
          {
            id: '4',
            type: 'error',
            title: 'Integration Failed',
            message: 'Connection to Deepgram API failed. Please check your configuration and try again.',
            timestamp: '2024-01-20T12:20:00Z',
            read: false,
            category: 'integration',
            actionUrl: '/integrations',
            actionLabel: 'Fix Integration',
            source: 'Deepgram'
          },
          {
            id: '5',
            type: 'info',
            title: 'System Maintenance',
            message: 'Scheduled maintenance will occur tonight from 2:00 AM to 4:00 AM UTC. Minimal disruption expected.',
            timestamp: '2024-01-20T10:00:00Z',
            read: true,
            category: 'system',
            source: 'System Administrator'
          },
          {
            id: '6',
            type: 'success',
            title: 'Backup Completed',
            message: 'Weekly backup of your data has been completed successfully. 2.3 GB backed up to secure storage.',
            timestamp: '2024-01-19T22:30:00Z',
            read: true,
            category: 'system',
            source: 'Backup Service'
          },
          {
            id: '7',
            type: 'warning',
            title: 'Usage Limit Warning',
            message: 'You\'ve used 80% of your monthly API quota. Consider upgrading your plan to avoid service limits.',
            timestamp: '2024-01-19T16:45:00Z',
            read: false,
            category: 'billing',
            actionUrl: '/team?tab=billing',
            actionLabel: 'View Usage',
            source: 'Billing System'
          }
        ]

        setNotifications(mockNotifications)
      } catch (error) {
        console.error('Failed to fetch notifications:', error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchNotifications()
  }, [user, authLoading])

  const filteredNotifications = notifications
    .filter(notification => {
      if (filter === 'all') return true
      if (filter === 'unread') return !notification.read
      return notification.category === filter
    })
    .sort((a, b) => {
      switch (sortOrder) {
        case 'oldest':
          return new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
        case 'unread':
          return Number(a.read) - Number(b.read)
        case 'newest':
        default:
          return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      }
    })

  const handleMarkAsRead = (notificationId: string) => {
    setNotifications(prev =>
      prev.map(notification =>
        notification.id === notificationId
          ? { ...notification, read: true }
          : notification
      )
    )
  }

  const handleMarkAllAsRead = () => {
    setNotifications(prev =>
      prev.map(notification => ({ ...notification, read: true }))
    )
  }

  const handleDeleteNotification = (notificationId: string) => {
    setNotifications(prev =>
      prev.filter(notification => notification.id !== notificationId)
    )
    setSelectedNotifications(prev =>
      prev.filter(id => id !== notificationId)
    )
  }

  const handleBulkAction = (action: 'read' | 'delete' | 'archive') => {
    switch (action) {
      case 'read':
        setNotifications(prev =>
          prev.map(notification =>
            selectedNotifications.includes(notification.id)
              ? { ...notification, read: true }
              : notification
          )
        )
        break
      case 'delete':
        setNotifications(prev =>
          prev.filter(notification => !selectedNotifications.includes(notification.id))
        )
        break
      case 'archive':
        // Mock archive action
        console.log('Archiving notifications:', selectedNotifications)
        break
    }
    setSelectedNotifications([])
  }

  const toggleNotificationSelection = (notificationId: string) => {
    setSelectedNotifications(prev =>
      prev.includes(notificationId)
        ? prev.filter(id => id !== notificationId)
        : [...prev, notificationId]
    )
  }

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'success': return CheckCircle
      case 'warning': return AlertTriangle
      case 'error': return X
      case 'info':
      default: return Info
    }
  }

  const getNotificationColor = (type: string) => {
    switch (type) {
      case 'success': return 'text-green-600 bg-green-100'
      case 'warning': return 'text-yellow-600 bg-yellow-100'
      case 'error': return 'text-red-600 bg-red-100'
      case 'info':
      default: return 'text-blue-600 bg-blue-100'
    }
  }

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'team': return Users
      case 'session': return MessageSquare
      case 'integration': return Zap
      case 'billing': return Shield
      case 'system':
      default: return Settings
    }
  }

  const unreadCount = notifications.filter(n => !n.read).length
  const todayCount = notifications.filter(n => {
    const today = new Date().toDateString()
    return new Date(n.timestamp).toDateString() === today
  }).length

  if (authLoading || isLoading) {
    return (
      <GradientBackground>
        <div className="flex items-center justify-center h-screen">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading notifications...</p>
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
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Notifications</h1>
            <p className="text-gray-600">Stay updated with your MindStream workspace activity</p>
          </div>
          <div className="flex items-center space-x-4">
            {selectedNotifications.length > 0 && (
              <div className="flex items-center space-x-2">
                <span className="text-sm text-gray-600">{selectedNotifications.length} selected</span>
                <button
                  onClick={() => handleBulkAction('read')}
                  className="p-2 text-gray-600 hover:text-gray-800 rounded-lg hover:bg-white/20"
                  title="Mark as read"
                >
                  <Eye className="h-4 w-4" />
                </button>
                <button
                  onClick={() => handleBulkAction('archive')}
                  className="p-2 text-gray-600 hover:text-gray-800 rounded-lg hover:bg-white/20"
                  title="Archive"
                >
                  <Archive className="h-4 w-4" />
                </button>
                <button
                  onClick={() => handleBulkAction('delete')}
                  className="p-2 text-red-600 hover:text-red-800 rounded-lg hover:bg-white/20"
                  title="Delete"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )}
            <button
              onClick={handleMarkAllAsRead}
              className="px-4 py-2 text-gray-700 hover:text-gray-900 underline"
            >
              Mark all as read
            </button>
            <button
              onClick={() => setShowSettings(true)}
              className="p-2 text-gray-600 hover:text-gray-800 rounded-lg hover:bg-white/20"
            >
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <StatCard
            title="Total"
            value={notifications.length}
            icon={Bell}
            description="All notifications"
          />
          <StatCard
            title="Unread"
            value={unreadCount}
            icon={AlertTriangle}
            description="Need your attention"
          />
          <StatCard
            title="Today"
            value={todayCount}
            icon={Clock}
            description="Notifications today"
          />
          <StatCard
            title="Settings"
            value={notificationSettings.emailNotifications ? 'ON' : 'OFF'}
            icon={Volume2}
            description="Email notifications"
          />
        </div>

        {/* Filters and Controls */}
        <GlassCard variant="elevated" className="p-4 mb-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value as FilterType)}
                className="px-3 py-2 border border-gray-300 rounded-lg bg-white/80 backdrop-blur-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="all">All Notifications</option>
                <option value="unread">Unread Only</option>
                <option value="system">System</option>
                <option value="team">Team</option>
                <option value="session">Sessions</option>
                <option value="integration">Integrations</option>
                <option value="billing">Billing</option>
              </select>
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                className="px-3 py-2 border border-gray-300 rounded-lg bg-white/80 backdrop-blur-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="unread">Unread First</option>
              </select>
            </div>
            <div className="text-sm text-gray-600">
              Showing {filteredNotifications.length} of {notifications.length} notifications
            </div>
          </div>
        </GlassCard>

        {/* Notifications List */}
        <GlassCard variant="elevated" className="overflow-hidden">
          {filteredNotifications.length > 0 ? (
            <div className="divide-y divide-white/10">
              {filteredNotifications.map((notification) => {
                const NotificationIcon = getNotificationIcon(notification.type)
                const CategoryIcon = getCategoryIcon(notification.category)
                
                return (
                  <div
                    key={notification.id}
                    className={`p-6 hover:bg-white/10 transition-colors ${
                      !notification.read ? 'bg-blue-50/30' : ''
                    } ${
                      selectedNotifications.includes(notification.id) ? 'bg-blue-100/50' : ''
                    }`}
                  >
                    <div className="flex items-start space-x-4">
                      <div className="flex-shrink-0 mt-1">
                        <input
                          type="checkbox"
                          checked={selectedNotifications.includes(notification.id)}
                          onChange={() => toggleNotificationSelection(notification.id)}
                          className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                      </div>
                      
                      <div className={`flex-shrink-0 p-2 rounded-lg ${getNotificationColor(notification.type)}`}>
                        <NotificationIcon className="h-4 w-4" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center space-x-2 mb-1">
                              <h3 className={`text-sm font-medium ${
                                !notification.read ? 'text-gray-900' : 'text-gray-700'
                              }`}>
                                {notification.title}
                              </h3>
                              {!notification.read && (
                                <div className="w-2 h-2 bg-blue-600 rounded-full"></div>
                              )}
                            </div>
                            <p className="text-sm text-gray-600 mb-2">
                              {notification.message}
                            </p>
                            <div className="flex items-center space-x-4 text-xs text-gray-500">
                              <div className="flex items-center space-x-1">
                                <CategoryIcon className="h-3 w-3" />
                                <span className="capitalize">{notification.category}</span>
                              </div>
                              {notification.source && (
                                <span>• {notification.source}</span>
                              )}
                              <span>• {new Date(notification.timestamp).toLocaleString()}</span>
                            </div>
                          </div>
                          
                          <div className="flex items-center space-x-2 ml-4">
                            {notification.actionUrl && notification.actionLabel && (
                              <a
                                href={notification.actionUrl}
                                className="text-xs bg-blue-600 text-white px-2 py-1 rounded-lg hover:bg-blue-700 transition-colors"
                              >
                                {notification.actionLabel}
                              </a>
                            )}
                            {!notification.read && (
                              <button
                                onClick={() => handleMarkAsRead(notification.id)}
                                className="p-1 text-gray-400 hover:text-blue-600 transition-colors"
                                title="Mark as read"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              onClick={() => handleDeleteNotification(notification.id)}
                              className="p-1 text-gray-400 hover:text-red-600 transition-colors"
                              title="Delete notification"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="p-12 text-center text-gray-500">
              <Bell className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p className="text-lg font-medium mb-2">No notifications found</p>
              <p className="text-sm">
                {filter === 'unread' 
                  ? 'All caught up! No unread notifications.'
                  : filter !== 'all'
                  ? `No ${filter} notifications at this time.`
                  : 'You\'ll see notifications here when they arrive.'
                }
              </p>
            </div>
          )}
        </GlassCard>

        {/* Settings Modal */}
        {showSettings && (
          <div className="fixed inset-0 bg-black bg-opacity-50 backdrop-blur-sm flex items-center justify-center z-50">
            <GlassCard variant="elevated" className="p-6 max-w-md w-full mx-4">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Notification Settings</h3>
              
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">Email Notifications</p>
                    <p className="text-sm text-gray-600">Receive notifications via email</p>
                  </div>
                  <button
                    onClick={() => setNotificationSettings(prev => ({ 
                      ...prev, 
                      emailNotifications: !prev.emailNotifications 
                    }))}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      notificationSettings.emailNotifications ? 'bg-blue-600' : 'bg-gray-300'
                    }`}
                  >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      notificationSettings.emailNotifications ? 'translate-x-6' : 'translate-x-1'
                    }`} />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">Sound Notifications</p>
                    <p className="text-sm text-gray-600">Play sound for new notifications</p>
                  </div>
                  <button
                    onClick={() => setNotificationSettings(prev => ({ 
                      ...prev, 
                      soundEnabled: !prev.soundEnabled 
                    }))}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      notificationSettings.soundEnabled ? 'bg-blue-600' : 'bg-gray-300'
                    }`}
                  >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      notificationSettings.soundEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`} />
                  </button>
                </div>

                <div>
                  <p className="font-medium text-gray-900 mb-3">Categories</p>
                  <div className="space-y-2">
                    {Object.entries(notificationSettings.categories).map(([category, enabled]) => (
                      <div key={category} className="flex items-center justify-between">
                        <span className="text-sm text-gray-700 capitalize">{category}</span>
                        <button
                          onClick={() => setNotificationSettings(prev => ({
                            ...prev,
                            categories: { ...prev.categories, [category]: !enabled }
                          }))}
                          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                            enabled ? 'bg-blue-600' : 'bg-gray-300'
                          }`}
                        >
                          <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                            enabled ? 'translate-x-5' : 'translate-x-1'
                          }`} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end space-x-3 mt-6">
                <button
                  onClick={() => setShowSettings(false)}
                  className="px-4 py-2 text-gray-700 hover:text-gray-900 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    // Save settings
                    console.log('Saving notification settings:', notificationSettings)
                    setShowSettings(false)
                  }}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Save Settings
                </button>
              </div>
            </GlassCard>
          </div>
        )}
      </div>
    </GradientBackground>
  )
}