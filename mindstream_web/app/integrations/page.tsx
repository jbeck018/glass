'use client'

import { useState, useEffect } from 'react'
import { 
  Zap, 
  Plus, 
  Settings, 
  Key, 
  CheckCircle, 
  XCircle, 
  AlertCircle,
  ExternalLink,
  Trash2,
  Edit,
  RefreshCw,
  Eye,
  EyeOff,
  Copy,
  Brain,
  MessageSquare,
  Mic,
  Globe
} from 'lucide-react'
import { useAuth } from '@/utils/auth'
import GradientBackground from '@/components/ui/GradientBackground'
import GlassCard from '@/components/ui/GlassCard'
import StatCard from '@/components/ui/StatCard'

interface APIProvider {
  id: string
  name: string
  type: 'llm' | 'stt' | 'tts' | 'other'
  status: 'connected' | 'error' | 'disconnected'
  description: string
  icon: string
  hasApiKey: boolean
  lastTested?: string
  usageCount?: number
  features: string[]
  documentationUrl?: string
  setupComplexity: 'easy' | 'medium' | 'hard'
}

interface Integration {
  id: string
  providerId: string
  apiKey: string
  isActive: boolean
  configuration: Record<string, any>
  createdAt: string
  lastUsed?: string
  errorCount: number
}

export default function IntegrationsPage() {
  const { user, isLoading: authLoading } = useAuth()
  const [activeTab, setActiveTab] = useState<'all' | 'llm' | 'stt' | 'tts' | 'other'>('all')
  const [showApiKey, setShowApiKey] = useState<Record<string, boolean>>({})
  const [showAddModal, setShowAddModal] = useState(false)
  const [selectedProvider, setSelectedProvider] = useState<APIProvider | null>(null)
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [isTestingConnection, setIsTestingConnection] = useState<string | null>(null)

  // Mock data - replace with actual API calls
  const [providers] = useState<APIProvider[]>([
    {
      id: '1',
      name: 'OpenAI',
      type: 'llm',
      status: 'connected',
      description: 'GPT-4 and GPT-3.5 models for advanced AI conversations',
      icon: '🤖',
      hasApiKey: true,
      lastTested: '2024-01-20T10:30:00Z',
      usageCount: 245,
      features: ['GPT-4', 'GPT-3.5-turbo', 'Function Calling', 'Streaming'],
      documentationUrl: 'https://platform.openai.com/docs',
      setupComplexity: 'easy'
    },
    {
      id: '2',
      name: 'Anthropic',
      type: 'llm',
      status: 'connected',
      description: 'Claude models for safe and helpful AI assistance',
      icon: '🧠',
      hasApiKey: true,
      lastTested: '2024-01-20T09:15:00Z',
      usageCount: 156,
      features: ['Claude-3', 'Claude-2', 'Large Context', 'Reasoning'],
      documentationUrl: 'https://docs.anthropic.com',
      setupComplexity: 'easy'
    },
    {
      id: '3',
      name: 'Google Gemini',
      type: 'llm',
      status: 'disconnected',
      description: 'Google\'s multimodal AI for text, images, and more',
      icon: '🔷',
      hasApiKey: false,
      usageCount: 0,
      features: ['Gemini Pro', 'Multimodal', 'Vision', 'Code Generation'],
      documentationUrl: 'https://ai.google.dev/docs',
      setupComplexity: 'medium'
    },
    {
      id: '4',
      name: 'Whisper',
      type: 'stt',
      status: 'connected',
      description: 'OpenAI\'s speech-to-text transcription service',
      icon: '🎤',
      hasApiKey: true,
      lastTested: '2024-01-20T08:45:00Z',
      usageCount: 89,
      features: ['Multiple Languages', 'High Accuracy', 'Real-time', 'Noise Reduction'],
      documentationUrl: 'https://platform.openai.com/docs/guides/speech-to-text',
      setupComplexity: 'easy'
    },
    {
      id: '5',
      name: 'Deepgram',
      type: 'stt',
      status: 'error',
      description: 'Advanced speech recognition and understanding',
      icon: '🌊',
      hasApiKey: true,
      lastTested: '2024-01-19T16:20:00Z',
      usageCount: 34,
      features: ['Real-time STT', 'Speaker Diarization', 'Sentiment Analysis', 'Punctuation'],
      documentationUrl: 'https://developers.deepgram.com',
      setupComplexity: 'medium'
    },
    {
      id: '6',
      name: 'ElevenLabs',
      type: 'tts',
      status: 'disconnected',
      description: 'High-quality text-to-speech with voice cloning',
      icon: '🔊',
      hasApiKey: false,
      usageCount: 0,
      features: ['Voice Cloning', 'Multiple Languages', 'Realistic Speech', 'Custom Voices'],
      documentationUrl: 'https://docs.elevenlabs.io',
      setupComplexity: 'medium'
    },
    {
      id: '7',
      name: 'Ollama',
      type: 'llm',
      status: 'connected',
      description: 'Run large language models locally',
      icon: '🏠',
      hasApiKey: false,
      lastTested: '2024-01-20T11:00:00Z',
      usageCount: 67,
      features: ['Local Models', 'Privacy', 'Llama 2', 'Code Llama'],
      documentationUrl: 'https://ollama.ai/docs',
      setupComplexity: 'hard'
    }
  ])

  const [integrations, setIntegrations] = useState<Integration[]>([
    {
      id: '1',
      providerId: '1',
      apiKey: 'sk-...',
      isActive: true,
      configuration: { model: 'gpt-4', temperature: 0.7 },
      createdAt: '2024-01-15T00:00:00Z',
      lastUsed: '2024-01-20T10:30:00Z',
      errorCount: 0
    }
  ])

  const filteredProviders = providers.filter(provider => 
    activeTab === 'all' || provider.type === activeTab
  )

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'connected': return 'text-green-600 bg-green-100'
      case 'error': return 'text-red-600 bg-red-100'
      case 'disconnected': return 'text-gray-600 bg-gray-100'
      default: return 'text-gray-600 bg-gray-100'
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'connected': return CheckCircle
      case 'error': return XCircle
      case 'disconnected': return AlertCircle
      default: return AlertCircle
    }
  }

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'llm': return Brain
      case 'stt': return Mic
      case 'tts': return MessageSquare
      default: return Globe
    }
  }

  const handleTestConnection = async (providerId: string) => {
    setIsTestingConnection(providerId)
    try {
      // Mock API test
      await new Promise(resolve => setTimeout(resolve, 2000))
      // Update provider status based on test result
      console.log(`Testing connection for provider ${providerId}`)
    } catch (error) {
      console.error('Connection test failed:', error)
    } finally {
      setIsTestingConnection(null)
    }
  }

  const handleAddIntegration = async () => {
    if (!selectedProvider || !apiKeyInput) return

    try {
      const newIntegration: Integration = {
        id: Date.now().toString(),
        providerId: selectedProvider.id,
        apiKey: apiKeyInput,
        isActive: true,
        configuration: {},
        createdAt: new Date().toISOString(),
        errorCount: 0
      }

      setIntegrations(prev => [...prev, newIntegration])
      setShowAddModal(false)
      setSelectedProvider(null)
      setApiKeyInput('')
    } catch (error) {
      console.error('Failed to add integration:', error)
      alert('Failed to add integration')
    }
  }

  const toggleApiKeyVisibility = (providerId: string) => {
    setShowApiKey(prev => ({
      ...prev,
      [providerId]: !prev[providerId]
    }))
  }

  const connectedCount = providers.filter(p => p.status === 'connected').length
  const errorCount = providers.filter(p => p.status === 'error').length
  const totalUsage = providers.reduce((sum, p) => sum + (p.usageCount || 0), 0)

  if (authLoading) {
    return (
      <GradientBackground>
        <div className="flex items-center justify-center h-screen">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading integrations...</p>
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
            <h1 className="text-3xl font-bold text-gray-900 mb-2">API Integrations</h1>
            <p className="text-gray-600">Connect and manage your AI providers and services</p>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center space-x-2"
          >
            <Plus className="h-4 w-4" />
            <span>Add Integration</span>
          </button>
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <StatCard
            title="Connected"
            value={connectedCount}
            icon={CheckCircle}
            description="Active integrations"
            variant="elevated"
          />
          <StatCard
            title="Errors"
            value={errorCount}
            icon={XCircle}
            description="Need attention"
            variant="elevated"
          />
          <StatCard
            title="Total Usage"
            value={totalUsage}
            icon={Zap}
            trend={{ value: 15, label: 'this month' }}
            description="API calls made"
            variant="elevated"
          />
          <StatCard
            title="Available"
            value={providers.length}
            icon={Globe}
            description="Supported providers"
            variant="elevated"
          />
        </div>

        {/* Filter Tabs */}
        <div className="mb-8">
          <div className="flex space-x-1 bg-white/20 backdrop-blur-sm rounded-lg p-1">
            {[
              { id: 'all', label: 'All Providers', icon: Globe },
              { id: 'llm', label: 'Language Models', icon: Brain },
              { id: 'stt', label: 'Speech-to-Text', icon: Mic },
              { id: 'tts', label: 'Text-to-Speech', icon: MessageSquare }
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

        {/* Providers Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filteredProviders.map((provider) => {
            const StatusIcon = getStatusIcon(provider.status)
            const TypeIcon = getTypeIcon(provider.type)
            const integration = integrations.find(i => i.providerId === provider.id)

            return (
              <GlassCard key={provider.id} variant="elevated" className="p-6">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-start space-x-3">
                    <div className="text-2xl">{provider.icon}</div>
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 flex items-center space-x-2">
                        <span>{provider.name}</span>
                        <TypeIcon className="h-4 w-4 text-gray-500" />
                      </h3>
                      <p className="text-sm text-gray-600 mt-1">{provider.description}</p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(provider.status)}`}>
                      <StatusIcon className="h-3 w-3 mr-1" />
                      {provider.status}
                    </span>
                  </div>
                </div>

                {/* Features */}
                <div className="mb-4">
                  <div className="flex flex-wrap gap-2">
                    {provider.features.map((feature, index) => (
                      <span
                        key={index}
                        className="px-2 py-1 text-xs bg-blue-100 text-blue-700 rounded-full"
                      >
                        {feature}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Connection Info */}
                {provider.hasApiKey && integration && (
                  <div className="mb-4 p-3 bg-white/30 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-gray-700">API Key</span>
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => toggleApiKeyVisibility(provider.id)}
                          className="p-1 text-gray-400 hover:text-gray-600"
                        >
                          {showApiKey[provider.id] ? (
                            <EyeOff className="h-3 w-3" />
                          ) : (
                            <Eye className="h-3 w-3" />
                          )}
                        </button>
                        <button
                          onClick={() => navigator.clipboard.writeText(integration.apiKey)}
                          className="p-1 text-gray-400 hover:text-gray-600"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <div className="font-mono text-xs text-gray-600">
                      {showApiKey[provider.id] 
                        ? integration.apiKey
                        : '•'.repeat(integration.apiKey.length)
                      }
                    </div>
                    {integration.lastUsed && (
                      <div className="text-xs text-gray-500 mt-1">
                        Last used: {new Date(integration.lastUsed).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                )}

                {/* Usage Stats */}
                {provider.usageCount !== undefined && (
                  <div className="mb-4 flex items-center justify-between text-sm text-gray-600">
                    <span>Usage this month: {provider.usageCount} calls</span>
                    {provider.lastTested && (
                      <span>Last tested: {new Date(provider.lastTested).toLocaleDateString()}</span>
                    )}
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    {provider.documentationUrl && (
                      <a
                        href={provider.documentationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:text-blue-700 text-sm flex items-center space-x-1"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Docs</span>
                      </a>
                    )}
                    <div className={`text-xs px-2 py-1 rounded-full ${
                      provider.setupComplexity === 'easy' ? 'bg-green-100 text-green-700' :
                      provider.setupComplexity === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                      'bg-red-100 text-red-700'
                    }`}>
                      {provider.setupComplexity} setup
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    {provider.hasApiKey && (
                      <button
                        onClick={() => handleTestConnection(provider.id)}
                        disabled={isTestingConnection === provider.id}
                        className="px-3 py-1 text-sm border border-gray-300 rounded-lg hover:bg-white/20 disabled:opacity-50 flex items-center space-x-1"
                      >
                        {isTestingConnection === provider.id ? (
                          <RefreshCw className="h-3 w-3 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3 w-3" />
                        )}
                        <span>Test</span>
                      </button>
                    )}
                    {provider.hasApiKey ? (
                      <button className="px-3 py-1 text-sm bg-gray-600 text-white rounded-lg hover:bg-gray-700 flex items-center space-x-1">
                        <Settings className="h-3 w-3" />
                        <span>Configure</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          setSelectedProvider(provider)
                          setShowAddModal(true)
                        }}
                        className="px-3 py-1 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center space-x-1"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Connect</span>
                      </button>
                    )}
                  </div>
                </div>
              </GlassCard>
            )
          })}
        </div>

        {/* Add Integration Modal */}
        {showAddModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 backdrop-blur-sm flex items-center justify-center z-50">
            <GlassCard variant="elevated" className="p-6 max-w-md w-full mx-4">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                {selectedProvider ? `Connect ${selectedProvider.name}` : 'Add Integration'}
              </h3>
              
              {!selectedProvider && (
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Select Provider
                  </label>
                  <select
                    onChange={(e) => {
                      const provider = providers.find(p => p.id === e.target.value)
                      setSelectedProvider(provider || null)
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white/80 backdrop-blur-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="">Choose a provider...</option>
                    {providers.filter(p => !p.hasApiKey).map(provider => (
                      <option key={provider.id} value={provider.id}>
                        {provider.name} ({provider.type})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {selectedProvider && (
                <div className="space-y-4">
                  <div className="flex items-center space-x-3 p-3 bg-white/20 rounded-lg">
                    <div className="text-xl">{selectedProvider.icon}</div>
                    <div>
                      <h4 className="font-medium text-gray-900">{selectedProvider.name}</h4>
                      <p className="text-sm text-gray-600">{selectedProvider.description}</p>
                    </div>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      API Key
                      <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="password"
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white/80 backdrop-blur-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Enter your API key..."
                    />
                    {selectedProvider.documentationUrl && (
                      <p className="text-xs text-gray-500 mt-1">
                        Get your API key from{' '}
                        <a
                          href={selectedProvider.documentationUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:text-blue-700 underline"
                        >
                          their documentation
                        </a>
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end space-x-3 mt-6">
                <button
                  onClick={() => {
                    setShowAddModal(false)
                    setSelectedProvider(null)
                    setApiKeyInput('')
                  }}
                  className="px-4 py-2 text-gray-700 hover:text-gray-900 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddIntegration}
                  disabled={!selectedProvider || !apiKeyInput}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
                >
                  <Key className="h-4 w-4" />
                  <span>Connect</span>
                </button>
              </div>
            </GlassCard>
          </div>
        )}
      </div>
    </GradientBackground>
  )
}