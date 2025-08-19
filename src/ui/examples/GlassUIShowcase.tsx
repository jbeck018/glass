import React, { useState } from 'react';
import {
  EnhancedButton,
  EnhancedCard,
  EnhancedInput,
  EnhancedModal,
  EnhancedLayout,
  EnhancedMainHeader,
  NotificationProvider,
  useToast,
  LoadingSkeleton,
  EnhancedSpinner,
  LayoutHeader,
  LayoutSidebar,
  LayoutContent,
} from '../components';

// Main showcase component
export const GlassUIShowcase: React.FC = () => {
  return (
    <NotificationProvider>
      <ShowcaseContent />
    </NotificationProvider>
  );
};

const ShowcaseContent: React.FC = () => {
  const [modalOpen, setModalOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [inputError, setInputError] = useState('');
  const toast = useToast();

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setInputValue(value);
    
    if (value.length > 0 && value.length < 3) {
      setInputError('Must be at least 3 characters');
    } else {
      setInputError('');
    }
  };

  const handleApiCall = async () => {
    setLoading(true);
    
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    setLoading(false);
    toast.success('Operation completed!', 'Your request was processed successfully.');
  };

  const handleError = () => {
    toast.error('Something went wrong', 'Please try again later.');
  };

  const Header = (
    <LayoutHeader className="p-4">
      <EnhancedMainHeader
        onListenClick={() => toast.info('Listen activated', 'Voice recording started')}
        onAskClick={() => setModalOpen(true)}
        onSettingsClick={() => toast.default('Settings', 'Opening settings panel')}
      />
    </LayoutHeader>
  );

  const Sidebar = (
    <LayoutSidebar>
      <div className="p-6 space-y-6">
        <div>
          <h3 className="glass-text-primary font-semibold mb-3">Quick Actions</h3>
          <div className="space-y-2">
            <EnhancedButton
              variant="glass-outline"
              size="sm"
              className="w-full justify-start"
              leftIcon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
              }
              onClick={() => toast.info('New Session', 'Starting new recording session')}
            >
              New Session
            </EnhancedButton>
            
            <EnhancedButton
              variant="glass-outline"
              size="sm"
              className="w-full justify-start"
              leftIcon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2H5a2 2 0 00-2 2z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2" />
                </svg>
              }
              onClick={() => toast.info('Archive', 'Viewing archived sessions')}
            >
              Archive
            </EnhancedButton>
            
            <EnhancedButton
              variant="glass-outline"
              size="sm"
              className="w-full justify-start"
              leftIcon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 00-2-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              }
              onClick={() => toast.info('Analytics', 'Viewing session analytics')}
            >
              Analytics
            </EnhancedButton>
          </div>
        </div>

        <div>
          <h3 className="glass-text-primary font-semibold mb-3">Recent Sessions</h3>
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <EnhancedCard
                key={i}
                variant="subtle"
                size="sm"
                interactive="hover"
                className="cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="glass-text text-sm font-medium">Session {i}</div>
                    <div className="glass-text-muted text-xs">2 hours ago</div>
                  </div>
                  <div className="w-2 h-2 bg-green-400 rounded-full"></div>
                </div>
              </EnhancedCard>
            ))}
          </div>
        </div>
      </div>
    </LayoutSidebar>
  );

  const Content = (
    <LayoutContent className="p-6">
      <div className="space-y-8 max-w-4xl mx-auto">
        {/* Welcome Section */}
        <EnhancedCard
          variant="gradient"
          interactive="glow"
          animation="slide-in"
          className="text-center"
        >
          <div className="space-y-4">
            <h1 className="text-3xl font-bold glass-text-primary">
              Welcome to MindStream Glass
            </h1>
            <p className="glass-text-muted text-lg leading-relaxed">
              Experience the future of AI-powered transcription with our enhanced glassmorphism UI
            </p>
            <div className="flex justify-center gap-4 mt-6">
              <EnhancedButton
                variant="glass-primary"
                size="lg"
                onClick={() => setModalOpen(true)}
                leftIcon={
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                }
              >
                Get Started
              </EnhancedButton>
              <EnhancedButton
                variant="glass-outline"
                size="lg"
                onClick={() => toast.info('Demo', 'Starting interactive demo')}
              >
                View Demo
              </EnhancedButton>
            </div>
          </div>
        </EnhancedCard>

        {/* Features Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            {
              title: 'Real-time Transcription',
              description: 'Advanced AI-powered voice-to-text conversion with high accuracy',
              icon: (
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 1a3 3 0 013 3v8a3 3 0 01-6 0V4a3 3 0 013-3z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 10v2a7 7 0 01-14 0v-2" />
                  <line x1="12" y1="19" x2="12" y2="23" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
                  <line x1="8" y1="23" x2="16" y2="23" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
                </svg>
              ),
              color: 'glass-success',
            },
            {
              title: 'Smart Summaries',
              description: 'Intelligent content analysis and automatic summarization',
              icon: (
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              ),
              color: 'glass-primary',
            },
            {
              title: 'Team Collaboration',
              description: 'Share and collaborate on sessions with your team members',
              icon: (
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              ),
              color: 'glass-secondary',
            },
          ].map((feature, index) => (
            <EnhancedCard
              key={index}
              variant="strong"
              interactive="hover"
              animation="scale-in"
              className="group"
            >
              <div className="space-y-4">
                <div className={`w-12 h-12 rounded-lg glass-bg-strong flex items-center justify-center group-hover:scale-110 transition-transform duration-300`}>
                  <div className="glass-text-primary">
                    {feature.icon}
                  </div>
                </div>
                <div>
                  <h3 className="glass-text-primary font-semibold text-lg mb-2">
                    {feature.title}
                  </h3>
                  <p className="glass-text-muted leading-relaxed">
                    {feature.description}
                  </p>
                </div>
              </div>
            </EnhancedCard>
          ))}
        </div>

        {/* Interactive Demo Section */}
        <EnhancedCard variant="strong" className="space-y-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold glass-text-primary mb-2">
              Interactive Demo
            </h2>
            <p className="glass-text-muted">
              Try out our enhanced UI components
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Input Demo */}
            <div className="space-y-4">
              <h3 className="glass-text-primary font-medium">Enhanced Input</h3>
              <EnhancedInput
                label="Sample Input"
                value={inputValue}
                onChange={handleInputChange}
                error={inputError}
                success={inputValue.length >= 3 ? 'Looks good!' : undefined}
                placeholder="Type something..."
                leftIcon={
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                }
                helperText="This input validates in real-time"
              />
            </div>

            {/* Button Demo */}
            <div className="space-y-4">
              <h3 className="glass-text-primary font-medium">Enhanced Buttons</h3>
              <div className="flex flex-wrap gap-2">
                <EnhancedButton
                  variant="glass-primary"
                  loading={loading}
                  onClick={handleApiCall}
                  animation="shimmer"
                >
                  {loading ? 'Processing...' : 'API Call'}
                </EnhancedButton>
                
                <EnhancedButton
                  variant="glass-danger"
                  onClick={handleError}
                >
                  Trigger Error
                </EnhancedButton>
                
                <EnhancedButton
                  variant="glass-success"
                  onClick={() => toast.success('Success!', 'Action completed successfully')}
                >
                  Success
                </EnhancedButton>
              </div>
            </div>
          </div>

          {/* Loading Demo */}
          {loading && (
            <div className="space-y-4">
              <h3 className="glass-text-primary font-medium">Loading States</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <div className="text-sm glass-text-muted">Spinner</div>
                  <EnhancedSpinner variant="glass" size="lg" />
                </div>
                <div className="space-y-2">
                  <div className="text-sm glass-text-muted">Skeleton</div>
                  <LoadingSkeleton lines={3} />
                </div>
                <div className="space-y-2">
                  <div className="text-sm glass-text-muted">Pulse Animation</div>
                  <EnhancedSpinner variant="pulse" size="lg" />
                </div>
              </div>
            </div>
          )}
        </EnhancedCard>
      </div>
    </LayoutContent>
  );

  return (
    <>
      <EnhancedLayout
        header={Header}
        sidebar={Sidebar}
        sidebarCollapsed={sidebarCollapsed}
        onSidebarToggle={setSidebarCollapsed}
        responsive={true}
        background="glass-subtle"
      >
        {Content}
      </EnhancedLayout>

      {/* Modal Demo */}
      <EnhancedModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        variant="strong"
        size="lg"
        title="Enhanced Modal"
        description="This modal showcases our glassmorphism design with smooth animations"
        animation="scale"
      >
        <div className="space-y-6">
          <div className="space-y-4">
            <p className="glass-text">
              This modal demonstrates the enhanced UI components with proper accessibility, 
              keyboard navigation, and beautiful glassmorphism effects.
            </p>
            
            <div className="grid grid-cols-2 gap-4">
              <EnhancedCard variant="subtle" size="sm">
                <div className="text-center">
                  <div className="text-2xl font-bold glass-text-primary">45ms</div>
                  <div className="text-sm glass-text-muted">Response Time</div>
                </div>
              </EnhancedCard>
              
              <EnhancedCard variant="subtle" size="sm">
                <div className="text-center">
                  <div className="text-2xl font-bold glass-text-primary">99.9%</div>
                  <div className="text-sm glass-text-muted">Accuracy</div>
                </div>
              </EnhancedCard>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <EnhancedButton
              variant="glass-outline"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </EnhancedButton>
            <EnhancedButton
              variant="glass-primary"
              onClick={() => {
                setModalOpen(false);
                toast.success('Modal Action', 'Action completed successfully!');
              }}
            >
              Confirm
            </EnhancedButton>
          </div>
        </div>
      </EnhancedModal>
    </>
  );
};

export default GlassUIShowcase;