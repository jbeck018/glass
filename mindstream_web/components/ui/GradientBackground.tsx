'use client'

import { ReactNode } from 'react'

interface GradientBackgroundProps {
  children: ReactNode
  variant?: 'primary' | 'secondary' | 'accent'
}

export default function GradientBackground({ 
  children, 
  variant = 'primary' 
}: GradientBackgroundProps) {
  const gradients = {
    primary: 'bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50',
    secondary: 'bg-gradient-to-br from-gray-50 via-slate-50 to-zinc-50',
    accent: 'bg-gradient-to-br from-emerald-50 via-teal-50 to-cyan-50'
  }

  return (
    <div className={`min-h-screen ${gradients[variant]} relative overflow-hidden`}>
      {/* Decorative elements */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-32 w-96 h-96 bg-gradient-to-br from-blue-400/20 to-purple-600/20 rounded-full blur-3xl"></div>
        <div className="absolute top-80 -left-40 w-80 h-80 bg-gradient-to-br from-emerald-400/20 to-blue-600/20 rounded-full blur-3xl"></div>
        <div className="absolute bottom-20 right-20 w-64 h-64 bg-gradient-to-br from-purple-400/20 to-pink-600/20 rounded-full blur-3xl"></div>
      </div>
      
      {/* Content */}
      <div className="relative z-10">
        {children}
      </div>
    </div>
  )
}