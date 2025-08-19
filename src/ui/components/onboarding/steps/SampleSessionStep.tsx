import React, { useState, useEffect, useRef } from 'react';
import { OnboardingStepProps, SampleSessionData } from '../types';
import { EnhancedButton } from '../../EnhancedButton';
import { EnhancedCard } from '../../EnhancedCard';
import { cn, performanceUtils } from '../../../lib/utils';

interface DemoStep {
  id: string;
  title: string;
  description: string;
  duration: number;
  action: 'record' | 'transcribe' | 'analyze' | 'chat' | 'complete';
  content?: React.ReactNode;
}

const DEMO_STEPS: DemoStep[] = [
  {
    id: 'start-recording',
    title: 'Start Recording',
    description: 'Let\'s begin by starting a sample recording session',
    duration: 2000,
    action: 'record',
  },
  {
    id: 'live-transcription',
    title: 'Live Transcription',
    description: 'Watch as your speech is transcribed in real-time',
    duration: 4000,
    action: 'transcribe',
  },
  {
    id: 'ai-analysis',
    title: 'AI Analysis',
    description: 'MindStream analyzes your content for insights',
    duration: 3000,
    action: 'analyze',
  },
  {
    id: 'ai-chat',
    title: 'Ask AI Questions',
    description: 'Chat with AI about your recording content',
    duration: 4000,
    action: 'chat',
  },
  {
    id: 'complete',
    title: 'Demo Complete!',
    description: 'You\'ve experienced the core MindStream workflow',
    duration: 2000,
    action: 'complete',
  },
];

const SAMPLE_TRANSCRIPT_LINES = [
  "Hello, this is a sample recording to demonstrate MindStream Glass capabilities.",
  "We're going to explore how the AI transcription works in real-time.",
  "Notice how the text appears as we speak, with high accuracy and proper punctuation.",
  "The system also identifies speakers and maintains context throughout the conversation.",
  "This is incredibly useful for meetings, interviews, and personal note-taking sessions."
];

const SAMPLE_AI_RESPONSES = [
  {
    question: "What were the main topics discussed?",
    answer: "The sample recording covered MindStream Glass capabilities, focusing on real-time AI transcription, speaker identification, context maintenance, and practical use cases including meetings, interviews, and note-taking."
  },
  {
    question: "Can you summarize the key features?",
    answer: "Key features demonstrated include: 1) Real-time transcription with high accuracy, 2) Automatic punctuation, 3) Speaker identification, 4) Context awareness, and 5) Versatile applications for various recording scenarios."
  },
];

export const SampleSessionStep: React.FC<OnboardingStepProps> = ({
  onNext,
  stepData,
  isLastStep,
}) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [currentTranscriptIndex, setCurrentTranscriptIndex] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [aiMessages, setAiMessages] = useState<Array<{type: 'user' | 'ai', content: string}>>([]);
  const [recordingTime, setRecordingTime] = useState(0);
  const [currentAiResponse, setCurrentAiResponse] = useState(0);
  const [hasStartedDemo, setHasStartedDemo] = useState(false);
  const [completedFeatures, setCompletedFeatures] = useState<string[]>(stepData?.exploredFeatures || []);

  const timerRef = useRef<NodeJS.Timeout>();
  const currentDemoStep = DEMO_STEPS[currentStep];

  // Recording timer
  useEffect(() => {
    if (isRecording) {
      const timer = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [isRecording]);

  // Demo step progression
  useEffect(() => {
    if (!isPlaying) return;

    const timer = setTimeout(() => {
      handleStepComplete();
    }, currentDemoStep.duration);

    return () => clearTimeout(timer);
  }, [currentStep, isPlaying]);

  // Transcript typing effect
  useEffect(() => {
    if (currentDemoStep.action === 'transcribe' && isPlaying) {
      const typingInterval = setInterval(() => {
        if (currentTranscriptIndex < SAMPLE_TRANSCRIPT_LINES.length) {
          const currentLine = SAMPLE_TRANSCRIPT_LINES[currentTranscriptIndex];
          const currentText = transcript.split('\n').pop() || '';
          
          if (currentText.length < currentLine.length) {
            setTranscript(prev => prev + currentLine[currentText.length]);
          } else {
            setTranscript(prev => prev + '\n\n');
            setCurrentTranscriptIndex(prev => prev + 1);
          }
        }
      }, 50);

      return () => clearInterval(typingInterval);
    }
  }, [currentDemoStep.action, isPlaying, transcript, currentTranscriptIndex]);

  const startDemo = () => {
    setIsPlaying(true);
    setHasStartedDemo(true);
    setCurrentStep(0);
    setIsRecording(true);
    setRecordingTime(0);
    setTranscript('');
    setCurrentTranscriptIndex(0);
    setAiMessages([]);
    setCurrentAiResponse(0);
  };

  const pauseDemo = () => {
    setIsPlaying(false);
  };

  const resumeDemo = () => {
    setIsPlaying(true);
  };

  const stopDemo = () => {
    setIsPlaying(false);
    setIsRecording(false);
    setCurrentStep(0);
  };

  const handleStepComplete = () => {
    const feature = currentDemoStep.id;
    if (!completedFeatures.includes(feature)) {
      setCompletedFeatures(prev => [...prev, feature]);
    }

    if (currentDemoStep.action === 'record') {
      // Move to transcription
      setCurrentStep(1);
    } else if (currentDemoStep.action === 'transcribe') {
      // Move to analysis
      setCurrentStep(2);
      setIsRecording(false);
    } else if (currentDemoStep.action === 'analyze') {
      // Move to chat
      setCurrentStep(3);
      // Start AI conversation
      setTimeout(() => {
        setAiMessages([
          { type: 'user', content: SAMPLE_AI_RESPONSES[0].question }
        ]);
        setTimeout(() => {
          setAiMessages(prev => [
            ...prev,
            { type: 'ai', content: SAMPLE_AI_RESPONSES[0].answer }
          ]);
        }, 1000);
      }, 500);
    } else if (currentDemoStep.action === 'chat') {
      // Add second AI interaction
      setTimeout(() => {
        setAiMessages(prev => [
          ...prev,
          { type: 'user', content: SAMPLE_AI_RESPONSES[1].question }
        ]);
        setTimeout(() => {
          setAiMessages(prev => [
            ...prev,
            { type: 'ai', content: SAMPLE_AI_RESPONSES[1].answer }
          ]);
          setCurrentStep(4); // Move to complete
        }, 1500);
      }, 1000);
    } else if (currentDemoStep.action === 'complete') {
      setIsPlaying(false);
    }
  };

  const handleContinue = () => {
    const data: SampleSessionData = {
      completedDemo: hasStartedDemo,
      recordedSample: isRecording || recordingTime > 0,
      exploredFeatures: completedFeatures,
    };
    onNext(data);
  };

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center space-y-2">
        <h2 className="text-2xl font-bold text-white">
          Try MindStream Glass
        </h2>
        <p className="text-white/70">
          Experience the power of AI-driven voice recording and analysis with this interactive demo
        </p>
      </div>

      {/* Demo Controls */}
      <div className="flex items-center justify-center space-x-4">
        {!hasStartedDemo ? (
          <EnhancedButton
            variant="glass-primary"
            size="lg"
            onClick={startDemo}
            animation="shimmer"
            leftIcon={
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h1m4 0h1m-6 4h8m-9 4h10a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            }
          >
            Start Interactive Demo
          </EnhancedButton>
        ) : (
          <>
            <EnhancedButton
              variant={isPlaying ? "glass-danger" : "glass-primary"}
              size="sm"
              onClick={isPlaying ? pauseDemo : resumeDemo}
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
              {isPlaying ? 'Pause Demo' : 'Resume Demo'}
            </EnhancedButton>

            <EnhancedButton
              variant="glass-outline"
              size="sm"
              onClick={stopDemo}
              leftIcon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 10a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
                </svg>
              }
            >
              Reset Demo
            </EnhancedButton>
          </>
        )}
      </div>

      {/* Progress Indicator */}
      {hasStartedDemo && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm text-white/70">
              Step {currentStep + 1} of {DEMO_STEPS.length}: {currentDemoStep.title}
            </span>
            {isRecording && (
              <span className="text-sm text-red-400 flex items-center space-x-1">
                <div className="w-2 h-2 bg-red-400 rounded-full animate-pulse" />
                <span>{formatTime(recordingTime)}</span>
              </span>
            )}
          </div>
          <div className="w-full h-1 glass-bg-subtle rounded-full overflow-hidden">
            <div 
              className="h-full bg-gradient-to-r from-blue-400 to-purple-400 transition-all duration-300"
              style={{ width: `${((currentStep + 1) / DEMO_STEPS.length) * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Demo Interface */}
      <div className="min-h-[500px] space-y-6">
        {hasStartedDemo ? (
          <>
            {/* Current Step Description */}
            <EnhancedCard variant="glass-subtle" className="text-center">
              <h3 className="text-xl font-semibold text-white mb-2">
                {currentDemoStep.title}
              </h3>
              <p className="text-white/80">
                {currentDemoStep.description}
              </p>
            </EnhancedCard>

            {/* Demo Content */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Recording/Transcription Panel */}
              <EnhancedCard variant="glass-subtle">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold text-white">Live Transcription</h4>
                    {isRecording && (
                      <div className="flex items-center space-x-2">
                        <div className="w-3 h-3 bg-red-400 rounded-full animate-pulse" />
                        <span className="text-red-400 text-sm">Recording</span>
                      </div>
                    )}
                  </div>
                  
                  <div className="glass-bg-subtle rounded-lg p-4 min-h-[200px] max-h-[300px] overflow-y-auto">
                    {transcript ? (
                      <div className="space-y-2">
                        {transcript.split('\n\n').filter(line => line.trim()).map((line, index) => (
                          <p key={index} className="text-white/80 text-sm leading-relaxed">
                            {line.trim()}
                          </p>
                        ))}
                        {currentDemoStep.action === 'transcribe' && isPlaying && (
                          <div className="flex items-center space-x-2 text-white/60">
                            <div className="w-1 h-4 bg-blue-400 animate-pulse" />
                            <span className="text-xs">Transcribing...</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-center h-full text-white/50">
                        {currentDemoStep.action === 'record' ? (
                          <div className="text-center space-y-2">
                            <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto animate-pulse">
                              <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                              </svg>
                            </div>
                            <p>Starting recording...</p>
                          </div>
                        ) : (
                          <p>Transcription will appear here</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </EnhancedCard>

              {/* AI Chat Panel */}
              <EnhancedCard variant="glass-subtle">
                <div className="space-y-4">
                  <h4 className="font-semibold text-white">AI Assistant</h4>
                  
                  <div className="glass-bg-subtle rounded-lg p-4 min-h-[200px] max-h-[300px] overflow-y-auto">
                    {aiMessages.length > 0 ? (
                      <div className="space-y-3">
                        {aiMessages.map((message, index) => (
                          <div
                            key={index}
                            className={cn(
                              'flex items-start space-x-3',
                              message.type === 'user' ? 'justify-end' : ''
                            )}
                          >
                            {message.type === 'ai' && (
                              <div className="w-8 h-8 bg-blue-500/20 rounded-full flex items-center justify-center flex-shrink-0">
                                <span className="text-blue-400 text-xs font-bold">AI</span>
                              </div>
                            )}
                            <div
                              className={cn(
                                'p-3 rounded-lg max-w-xs',
                                message.type === 'user'
                                  ? 'bg-blue-500/20 text-white'
                                  : 'glass-bg text-white/80'
                              )}
                            >
                              <p className="text-sm">{message.content}</p>
                            </div>
                            {message.type === 'user' && (
                              <div className="w-8 h-8 bg-purple-500/20 rounded-full flex items-center justify-center flex-shrink-0">
                                <span className="text-purple-400 text-xs">You</span>
                              </div>
                            )}
                          </div>
                        ))}
                        
                        {currentDemoStep.action === 'chat' && isPlaying && aiMessages.length % 2 === 1 && (
                          <div className="flex items-start space-x-3">
                            <div className="w-8 h-8 bg-blue-500/20 rounded-full flex items-center justify-center">
                              <span className="text-blue-400 text-xs font-bold">AI</span>
                            </div>
                            <div className="glass-bg p-3 rounded-lg">
                              <div className="flex space-x-1">
                                <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" />
                                <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }} />
                                <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-center h-full text-white/50">
                        {currentDemoStep.action === 'analyze' ? (
                          <div className="text-center space-y-2">
                            <div className="w-12 h-12 border-2 border-blue-400 border-t-transparent rounded-full animate-spin mx-auto" />
                            <p>Analyzing content...</p>
                          </div>
                        ) : (
                          <p>AI conversation will appear here</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </EnhancedCard>
            </div>

            {/* Feature Completion Tracker */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {DEMO_STEPS.slice(0, -1).map((step, index) => (
                <div
                  key={step.id}
                  className={cn(
                    'glass-bg-subtle glass-border rounded-lg p-3 text-center transition-all duration-300',
                    completedFeatures.includes(step.id) && 'ring-2 ring-green-400/50 bg-green-400/10',
                    index === currentStep && 'ring-2 ring-blue-400/50'
                  )}
                >
                  <div className={cn(
                    'w-8 h-8 rounded-full flex items-center justify-center mx-auto mb-2',
                    completedFeatures.includes(step.id) ? 'bg-green-400/20 text-green-400' :
                    index === currentStep ? 'bg-blue-400/20 text-blue-400' :
                    'bg-white/10 text-white/50'
                  )}>
                    {completedFeatures.includes(step.id) ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : (
                      <span className="text-xs font-bold">{index + 1}</span>
                    )}
                  </div>
                  <p className="text-white text-xs font-medium">{step.title}</p>
                </div>
              ))}
            </div>
          </>
        ) : (
          /* Demo Introduction */
          <div className="text-center space-y-6">
            <div className="w-32 h-32 mx-auto glass-bg-strong rounded-3xl flex items-center justify-center">
              <svg className="w-16 h-16 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h1m4 0h1m-6 4h8m-9 4h10a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            
            <div className="space-y-4">
              <h3 className="text-xl font-semibold text-white">
                Experience MindStream in Action
              </h3>
              <p className="text-white/70 max-w-2xl mx-auto">
                This interactive demo will walk you through the core features of MindStream Glass. 
                You'll see how voice recording, AI transcription, and intelligent analysis work together 
                to create powerful insights from your conversations.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl mx-auto">
              {DEMO_STEPS.slice(0, -1).map((step, index) => (
                <div key={step.id} className="glass-bg-subtle glass-border rounded-lg p-4 text-left">
                  <div className="flex items-center space-x-3 mb-2">
                    <div className="w-8 h-8 bg-blue-400/20 rounded-full flex items-center justify-center text-blue-400 text-sm font-bold">
                      {index + 1}
                    </div>
                    <h4 className="font-semibold text-white">{step.title}</h4>
                  </div>
                  <p className="text-white/60 text-sm">{step.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex items-center justify-between pt-6 border-t glass-border">
        <div className="text-white/60 text-sm">
          {hasStartedDemo ? 
            `Demo ${currentDemoStep.action === 'complete' ? 'completed' : 'in progress'}` : 
            'Ready to experience MindStream Glass?'}
        </div>
        
        <div className="flex items-center space-x-4">
          <EnhancedButton
            variant="glass-ghost"
            size="lg"
            onClick={handleContinue}
          >
            {hasStartedDemo ? 'Continue to App' : 'Skip Demo'}
          </EnhancedButton>
          
          {(!hasStartedDemo || currentDemoStep.action === 'complete') && (
            <EnhancedButton
              variant="glass-primary"
              size="lg"
              animation="shimmer"
              onClick={handleContinue}
              rightIcon={
                isLastStep ? (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                )
              }
            >
              {isLastStep ? 'Complete Onboarding' : 'Continue Setup'}
            </EnhancedButton>
          )}
        </div>
      </div>
    </div>
  );
};