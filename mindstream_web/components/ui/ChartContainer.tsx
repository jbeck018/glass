'use client'

import { ReactNode } from 'react'
import GlassCard from './GlassCard'

interface ChartContainerProps {
  title: string
  icon?: ReactNode
  children: ReactNode
  description?: string
  className?: string
}

export default function ChartContainer({ 
  title, 
  icon, 
  children, 
  description, 
  className 
}: ChartContainerProps) {
  return (
    <GlassCard variant="elevated" className={`p-6 ${className || ''}`}>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
          {description && (
            <p className="text-sm text-gray-600 mt-1">{description}</p>
          )}
        </div>
        {icon && (
          <div className="text-gray-500">
            {icon}
          </div>
        )}
      </div>
      {children}
    </GlassCard>
  )
}