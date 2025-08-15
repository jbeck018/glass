'use client'

import { useRouter } from 'next/navigation'
import { Chrome } from 'lucide-react'
import { useState, useEffect } from 'react'

export default function LoginPage() {
  const router = useRouter()
  const [isElectronMode, setIsElectronMode] = useState(false)

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search)
    const mode = urlParams.get('mode')
    setIsElectronMode(mode === 'electron')
  }, [])

  const handleLocalMode = () => {
    if (isElectronMode) {
      window.location.href = 'mindstream://auth-success?uid=default_user&email=contact@mindstream.ai&displayName=Default%20User'
    } else {
      router.push('/settings')
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Welcome to MindStream Glass</h1>
        <p className="text-gray-600 mt-2">Experience powerful AI assistance with local data storage.</p>
        {isElectronMode ? (
          <p className="text-sm text-blue-600 mt-1 font-medium">🔗 Connection requested from Electron app</p>
        ) : (
          <p className="text-sm text-gray-500 mt-1">Your data stays private and secure on your device.</p>
        )}
      </div>
      
      <div className="w-full max-w-sm">
        <div className="bg-white p-8 rounded-lg shadow-md border border-gray-200">
          <div className="text-center mb-6">
            <h2 className="text-lg font-semibold text-gray-900">Local Mode</h2>
            <p className="text-sm text-gray-600 mt-1">
              All your data is stored locally on your device for maximum privacy.
            </p>
          </div>
          
          <button
            onClick={handleLocalMode}
            className="w-full flex items-center justify-center gap-3 py-3 px-4 border border-blue-500 bg-blue-500 rounded-md shadow-sm text-sm font-medium text-white hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            <Chrome className="h-5 w-5" />
            <span>Continue with Local Mode</span>
          </button>
          
          <div className="mt-4 p-3 bg-green-50 rounded-md">
            <p className="text-xs text-green-700">
              ✓ No account required<br/>
              ✓ Complete privacy<br/>
              ✓ Offline functionality
            </p>
          </div>
        </div>
        
        <div className="mt-6 p-4 bg-yellow-50 rounded-lg">
          <p className="text-xs text-yellow-700">
            <strong>Note:</strong> Cloud authentication (Firebase) has been removed. 
            The app now operates in local-only mode for enhanced privacy and security.
            Future updates may include Supabase authentication for optional cloud sync.
          </p>
        </div>
        
        <p className="text-center text-xs text-gray-500 mt-6">
          By using this application, you agree to our Terms of Service and Privacy Policy.
        </p>
      </div>
    </div>
  )
}