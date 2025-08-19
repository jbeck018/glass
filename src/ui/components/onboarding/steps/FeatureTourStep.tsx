import React, { useState, useEffect, useRef } from 'react';
import { OnboardingStepProps } from '../types';
import { EnhancedButton } from '../../EnhancedButton';
import { EnhancedCard } from '../../EnhancedCard';
import { cn, layoutUtils } from '../../../lib/utils';

interface TourStop {
  id: string;
  title: string;
  description: string;
  content: React.ReactNode;
  highlightArea?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  animation?: 'fade' | 'slide' | 'scale' | 'spotlight';
  tips?: string[];
}

const TOUR_STOPS: TourStop[] = [
  {
    id: 'voice-recording',
    title: 'Voice Recording & Transcription',
    description: 'Record your voice and get instant, accurate transcriptions powered by AI',
    content: (
      <div className="relative glass-bg glass-border rounded-xl p-6 max-w-md">
        <div className="flex items-center space-x-4 mb-4">
          <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center animate-pulse">
            <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
            </svg>
          </div>
          <div>
            <h3 className="text-white font-semibold">Recording Active</h3>
            <p className="text-white/70 text-sm">00:42 • Processing...</p>
          </div>
        </div>
        
        <div className="space-y-2 mb-4">
          <div className="glass-bg-subtle p-2 rounded">
            <p className="text-white/80 text-sm">
              "Let me record this important meeting discussion about the quarterly budget..."
            </p>
          </div>
          <div className="glass-bg-subtle p-2 rounded animate-pulse">
            <p className="text-white/60 text-sm">Transcribing...</p>
          </div>
        </div>
        
        <div className="flex space-x-2">
          <EnhancedButton variant="glass-danger" size="sm">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 10a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
            </svg>
          </EnhancedButton>
          <EnhancedButton variant="glass-outline" size="sm">Pause</EnhancedButton>
        </div>
      </div>
    ),
    animation: 'spotlight',
    tips: [
      'Use Cmd+R to start/stop recording quickly',
      'MindStream Glass works in the background',
      'All processing happens locally for privacy'
    ],
  },
  {
    id: 'ai-chat',
    title: 'Intelligent AI Assistant',
    description: 'Chat with your recordings and get insights from your conversations',
    content: (
      <div className="relative glass-bg glass-border rounded-xl p-6 max-w-lg">
        <div className="space-y-4 mb-4 max-h-64 overflow-y-auto">
          <div className="flex items-start space-x-3">
            <div className="w-8 h-8 bg-blue-500/20 rounded-full flex items-center justify-center">
              <span className="text-blue-400 text-sm font-bold">AI</span>
            </div>
            <div className="glass-bg-subtle p-3 rounded-lg flex-1">
              <p className="text-white/80 text-sm">
                I've analyzed your meeting recording. Here are the key action items I identified:
              </p>
              <ul className="mt-2 space-y-1 text-white/70 text-sm">
                <li>• Follow up with marketing team by Friday</li>
                <li>• Review budget proposal for Q2</li>
                <li>• Schedule client demo for next week</li>
              </ul>
            </div>
          </div>
          
          <div className="flex items-start space-x-3 justify-end">
            <div className="bg-blue-500/20 p-3 rounded-lg max-w-xs">
              <p className="text-white/80 text-sm">
                Can you summarize the budget discussion?
              </p>
            </div>
            <div className="w-8 h-8 bg-purple-500/20 rounded-full flex items-center justify-center">
              <span className="text-purple-400 text-sm">You</span>
            </div>
          </div>
          
          <div className="flex items-start space-x-3">
            <div className="w-8 h-8 bg-blue-500/20 rounded-full flex items-center justify-center">
              <span className="text-blue-400 text-sm font-bold">AI</span>
            </div>
            <div className="glass-bg-subtle p-3 rounded-lg flex-1">
              <p className="text-white/80 text-sm">
                The budget discussion focused on three main areas: increasing marketing spend by 15%, 
                reducing operational costs through automation, and allocating resources for the new product launch...
              </p>
            </div>
          </div>
        </div>
        
        <div className="flex items-center space-x-2 glass-bg-subtle p-2 rounded-lg">
          <input 
            type="text" 
            placeholder="Ask about your recordings..." 
            className="flex-1 bg-transparent text-white placeholder-white/50 outline-none text-sm"
          />
          <EnhancedButton variant="glass-primary" size="sm">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
          </EnhancedButton>
        </div>
      </div>
    ),
    animation: 'slide',
    tips: [
      'Ask questions about any recording',
      'Get summaries, action items, and insights',
      'Search across all your sessions'
    ],
  },
  {
    id: 'smart-summaries',
    title: 'Automated Summaries',
    description: 'Get intelligent summaries and key insights from every session',
    content: (
      <div className="relative glass-bg glass-border rounded-xl p-6 max-w-lg">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-white font-semibold">Meeting Summary</h3>
          <span className="text-white/60 text-sm">2 min read</span>
        </div>
        
        <div className="space-y-4">
          <div className="glass-bg-subtle p-4 rounded-lg">
            <h4 className="text-white font-medium mb-2 flex items-center">
              <span className="w-2 h-2 bg-green-400 rounded-full mr-2"></span>
              Key Decisions
            </h4>
            <ul className="space-y-1 text-white/80 text-sm">
              <li>• Approved Q2 marketing budget increase</li>
              <li>• Delayed product launch to ensure quality</li>
              <li>• Hired additional customer support staff</li>
            </ul>
          </div>
          
          <div className="glass-bg-subtle p-4 rounded-lg">
            <h4 className="text-white font-medium mb-2 flex items-center">
              <span className="w-2 h-2 bg-yellow-400 rounded-full mr-2"></span>
              Action Items
            </h4>
            <ul className="space-y-1 text-white/80 text-sm">
              <li>• Sarah: Draft marketing proposal by Thu</li>
              <li>• Mike: Review tech stack options</li>
              <li>• Team: Conduct user testing sessions</li>
            </ul>
          </div>
          
          <div className="glass-bg-subtle p-4 rounded-lg">
            <h4 className="text-white font-medium mb-2 flex items-center">
              <span className="w-2 h-2 bg-blue-400 rounded-full mr-2"></span>
              Next Steps
            </h4>
            <p className="text-white/80 text-sm">
              Follow-up meeting scheduled for next Tuesday to review progress and finalize Q2 plans.
            </p>
          </div>
        </div>
        
        <div className="flex space-x-2 mt-4">
          <EnhancedButton variant="glass-outline" size="sm">Export PDF</EnhancedButton>
          <EnhancedButton variant="glass-outline" size="sm">Share Link</EnhancedButton>
        </div>
      </div>
    ),
    animation: 'scale',
    tips: [
      'Summaries are generated automatically',
      'Export to PDF, Notion, or Slack',
      'Customize summary templates'
    ],
  },
  {
    id: 'team-collaboration',
    title: 'Team Collaboration',
    description: 'Share sessions, collaborate in real-time, and keep your team aligned',
    content: (
      <div className="relative glass-bg glass-border rounded-xl p-6 max-w-lg">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-white font-semibold">Shared Session</h3>
          <div className="flex items-center space-x-2">
            <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
            <span className="text-green-400 text-sm">3 online</span>
          </div>
        </div>
        
        <div className="flex -space-x-2 mb-4">
          {[
            { name: 'Alex', color: 'bg-blue-500' },
            { name: 'Sarah', color: 'bg-purple-500' },
            { name: 'Mike', color: 'bg-green-500' },
            { name: '+2', color: 'bg-gray-500' },
          ].map((member, index) => (
            <div
              key={member.name}
              className={cn(
                'w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-medium border-2 border-white/20',
                member.color
              )}
            >
              {member.name.slice(0, 1)}
            </div>
          ))}
        </div>
        
        <div className="space-y-3 mb-4">
          <div className="flex items-start space-x-3">
            <div className="w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center text-xs text-white">A</div>
            <div className="glass-bg-subtle p-2 rounded flex-1">
              <p className="text-white/80 text-sm">Great insights on the customer feedback analysis!</p>
              <span className="text-white/50 text-xs">2 min ago</span>
            </div>
          </div>
          
          <div className="flex items-start space-x-3">
            <div className="w-6 h-6 bg-purple-500 rounded-full flex items-center justify-center text-xs text-white">S</div>
            <div className="glass-bg-subtle p-2 rounded flex-1">
              <p className="text-white/80 text-sm">Added timestamp for the pricing discussion at 15:32</p>
              <span className="text-white/50 text-xs">5 min ago</span>
            </div>
          </div>
        </div>
        
        <div className="flex items-center space-x-2 glass-bg-subtle p-2 rounded-lg">
          <input 
            type="text" 
            placeholder="Add a comment..." 
            className="flex-1 bg-transparent text-white placeholder-white/50 outline-none text-sm"
          />
          <EnhancedButton variant="glass-primary" size="sm">Post</EnhancedButton>
        </div>
      </div>
    ),
    animation: 'fade',
    tips: [
      'Real-time collaboration with teammates',
      'Add comments and timestamps',
      'Share insights and action items'
    ],
  },
];

export const FeatureTourStep: React.FC<OnboardingStepProps> = ({
  onNext,
}) => {
  const [currentStop, setCurrentStop] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentTourStop = TOUR_STOPS[currentStop];
  const progress = ((currentStop + 1) / TOUR_STOPS.length) * 100;

  // Auto-advance tour
  useEffect(() => {
    if (!isPlaying) return;

    const timer = setTimeout(() => {
      if (currentStop < TOUR_STOPS.length - 1) {
        setCurrentStop(prev => prev + 1);
      } else {
        setIsPlaying(false);
      }
    }, 4000);

    return () => clearTimeout(timer);
  }, [currentStop, isPlaying]);

  const goToStop = (index: number) => {
    setCurrentStop(index);
    setIsPlaying(false);
  };

  const playTour = () => {
    setIsPlaying(true);
    if (currentStop === TOUR_STOPS.length - 1) {
      setCurrentStop(0);
    }
  };

  const pauseTour = () => {
    setIsPlaying(false);
  };

  const nextStop = () => {
    if (currentStop < TOUR_STOPS.length - 1) {
      setCurrentStop(prev => prev + 1);
    }
    setIsPlaying(false);
  };

  const prevStop = () => {
    if (currentStop > 0) {
      setCurrentStop(prev => prev - 1);
    }
    setIsPlaying(false);
  };

  const handleContinue = () => {
    onNext({ completedTour: true, viewedFeatures: TOUR_STOPS.map(stop => stop.id) });
  };

  return (
    <div ref={containerRef} className="space-y-6">
      {/* Header */}
      <div className="text-center space-y-2">
        <h2 className="text-2xl font-bold text-white">
          Interactive Feature Tour
        </h2>
        <p className="text-white/70">
          Discover the powerful features that make MindStream Glass your ultimate AI companion
        </p>
      </div>

      {/* Tour Controls */}
      <div className="flex items-center justify-center space-x-4">
        <EnhancedButton
          variant="glass-outline"
          size="sm"
          onClick={prevStop}
          disabled={currentStop === 0}
          leftIcon={
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          }
        >
          Previous
        </EnhancedButton>

        <EnhancedButton
          variant={isPlaying ? "glass-danger" : "glass-primary"}
          size="sm"
          onClick={isPlaying ? pauseTour : playTour}
          leftIcon={
            isPlaying ? (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6" />
              </svg>
            ) : (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h1m4 0h1m-6 4h8m-9 4h10a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            )
          }
        >
          {isPlaying ? 'Pause Tour' : 'Play Tour'}
        </EnhancedButton>

        <EnhancedButton
          variant="glass-outline"
          size="sm"
          onClick={nextStop}
          disabled={currentStop === TOUR_STOPS.length - 1}
          rightIcon={
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          }
        >
          Next
        </EnhancedButton>
      </div>

      {/* Progress Bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm text-white/70">
            Feature {currentStop + 1} of {TOUR_STOPS.length}
          </span>
          <span className="text-sm text-white/70">
            {Math.round(progress)}% complete
          </span>
        </div>
        <div className="w-full h-2 glass-bg-subtle rounded-full overflow-hidden">
          <div 
            className="h-full bg-gradient-to-r from-blue-400 to-purple-400 transition-all duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Tour Stop Indicators */}
      <div className="flex items-center justify-center space-x-2">
        {TOUR_STOPS.map((stop, index) => (
          <button
            key={stop.id}
            onClick={() => goToStop(index)}
            className={cn(
              'w-3 h-3 rounded-full transition-all duration-300',
              index === currentStop
                ? 'bg-blue-400 scale-125'
                : index < currentStop
                ? 'bg-blue-400/60'
                : 'bg-white/20 hover:bg-white/40'
            )}
            aria-label={`Go to ${stop.title}`}
          />
        ))}
      </div>

      {/* Main Tour Content */}
      <div className="relative min-h-[500px] flex items-center justify-center">
        {/* Background Animation */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div 
            className={cn(
              'absolute inset-0 transition-all duration-1000',
              currentTourStop.animation === 'spotlight' && 'bg-black/50',
              currentTourStop.animation === 'fade' && 'bg-black/20',
            )}
          />
          
          {currentTourStop.animation === 'spotlight' && (
            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-gradient-radial from-transparent via-blue-500/10 to-transparent rounded-full animate-pulse-soft" />
          )}
        </div>

        {/* Feature Content */}
        <div 
          className={cn(
            'relative z-10 flex flex-col items-center space-y-6 transition-all duration-700',
            currentTourStop.animation === 'slide' && 'animate-slide-in',
            currentTourStop.animation === 'scale' && 'animate-scale-in',
            currentTourStop.animation === 'fade' && 'animate-fade-in',
          )}
        >
          {/* Feature Demo */}
          <div className="flex items-center justify-center">
            {currentTourStop.content}
          </div>

          {/* Feature Description */}
          <div className="text-center max-w-lg space-y-4">
            <h3 className="text-2xl font-bold text-white">
              {currentTourStop.title}
            </h3>
            <p className="text-lg text-white/80">
              {currentTourStop.description}
            </p>

            {/* Tips */}
            {currentTourStop.tips && (
              <div className="glass-bg-subtle glass-border rounded-xl p-4">
                <h4 className="font-semibold text-white text-sm mb-2">💡 Pro Tips</h4>
                <ul className="space-y-1 text-white/70 text-sm">
                  {currentTourStop.tips.map((tip, index) => (
                    <li key={index}>• {tip}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Navigation Footer */}
      <div className="flex items-center justify-between pt-6 border-t glass-border">
        <div className="text-white/60 text-sm">
          {isPlaying && "Tour will auto-advance in a few seconds..."}
        </div>
        
        <div className="flex items-center space-x-4">
          <EnhancedButton
            variant="glass-ghost"
            size="lg"
            onClick={handleContinue}
          >
            Skip Tour
          </EnhancedButton>
          
          {currentStop === TOUR_STOPS.length - 1 ? (
            <EnhancedButton
              variant="glass-primary"
              size="lg"
              animation="shimmer"
              onClick={handleContinue}
              rightIcon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              }
            >
              Continue Setup
            </EnhancedButton>
          ) : (
            <EnhancedButton
              variant="glass-primary"
              size="lg"
              onClick={nextStop}
              rightIcon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              }
            >
              Next Feature
            </EnhancedButton>
          )}
        </div>
      </div>
    </div>
  );
};