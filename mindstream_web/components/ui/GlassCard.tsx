'use client'

import { ReactNode } from 'react'
import { cn } from '@/utils/cn'

interface GlassCardProps {
  children: ReactNode
  className?: string
  variant?: 'default' | 'elevated' | 'subtle'
  blur?: 'sm' | 'md' | 'lg'
}

export default function GlassCard({ 
  children, 
  className, 
  variant = 'default',
  blur = 'md'
}: GlassCardProps) {
  const baseClasses = "backdrop-blur border border-white/20 rounded-xl"
  
  const variantClasses = {
    default: "bg-white/10",
    elevated: "bg-white/20 shadow-xl",
    subtle: "bg-white/5"
  }
  
  const blurClasses = {
    sm: "backdrop-blur-sm",
    md: "backdrop-blur-md", 
    lg: "backdrop-blur-lg"
  }

  return (
    <div className={cn(
      baseClasses,
      variantClasses[variant],
      blurClasses[blur],
      className
    )}>
      {children}
    </div>
  )
}