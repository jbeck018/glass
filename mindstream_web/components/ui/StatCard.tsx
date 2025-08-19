'use client'

import { ReactNode } from 'react'
import { LucideIcon } from 'lucide-react'
import GlassCard from './GlassCard'

interface StatCardProps {
  title: string
  value: string | number
  icon: LucideIcon
  trend?: {
    value: number
    label: string
  }
  description?: string
  variant?: 'default' | 'elevated' | 'subtle'
}

export default function StatCard({ 
  title, 
  value, 
  icon: Icon, 
  trend, 
  description,
  variant = 'elevated' 
}: StatCardProps) {
  return (
    <GlassCard variant={variant} className="p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-600">{title}</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
          {description && (
            <p className="text-xs text-gray-500 mt-1">{description}</p>
          )}
        </div>
        <div className="flex flex-col items-end">
          <div className="p-3 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg text-white">
            <Icon className="h-6 w-6" />
          </div>
          {trend && (
            <div className={`text-xs font-medium mt-2 ${
              trend.value >= 0 ? 'text-green-600' : 'text-red-600'
            }`}>
              {trend.value >= 0 ? '+' : ''}{trend.value}% {trend.label}
            </div>
          )}
        </div>
      </div>
    </GlassCard>
  )
}