import React, { useState, useEffect } from 'react';
import { X, ChevronLeft, ChevronRight, Check } from 'lucide-react';

interface TutorialStep {
  id: string;
  title: string;
  description: string;
  target?: string; // CSS selector for element to highlight
  position?: 'top' | 'bottom' | 'left' | 'right';
  action?: string; // Optional action text
}

interface Tutorial {
  id: string;
  name: string;
  description: string;
  role: 'donor' | 'seeker' | 'both';
  steps: TutorialStep[];
}

interface TutorialSystemProps {
  userRole: 'donor' | 'seeker';
  onComplete: (tutorialId: string) => void;
  completedTutorials: string[];
}

const tutorials: Tutorial[] = [
  {
    id: 'donor-welcome',
    name: 'Welcome to Blood Donation Platform',
    description: 'Learn the basics of being a donor',
    role: 'donor',
    steps: [
      {
        id: 'welcome',
        title: 'Welcome, Blood Donor!',
        description: 'Thank you for joining our platform. This quick tutorial will help you get started as a blood donor.',
      },
      {
        id: 'profile',
        title: 'Complete Your Profile',
        description: 'Your profile is the key to getting matched with seekers. Make sure to add your blood group, location, and verify your account for a higher trust score.',
        target: '[data-tutorial="profile-link"]',
        position: 'bottom',
        action: 'Go to Profile'
      },
      {
        id: 'availability',
        title: 'Set Your Availability',
        description: 'Toggle your availability status to control when you receive blood requests. You can turn it off anytime you\'re not available to donate.',
        target: '[data-tutorial="availability-toggle"]',
        position: 'bottom'
      },
      {
        id: 'requests',
        title: 'Receiving Blood Requests',
        description: 'When someone needs your blood type, you\'ll receive a notification. You can view request details and decide whether to accept or decline.',
        target: '[data-tutorial="notifications"]',
        position: 'left'
      },
      {
        id: 'chat',
        title: 'Communicate with Seekers',
        description: 'Once you accept a request, you can chat with the seeker to coordinate donation details, location, and timing.',
        target: '[data-tutorial="chat-link"]',
        position: 'bottom'
      },
      {
        id: 'cooldown',
        title: 'Donation Cooldown',
        description: 'After donating, you\'ll be in a 56-day cooldown period. The system automatically tracks this to protect your health. You\'ll be notified when you\'re eligible again.',
      },
      {
        id: 'complete',
        title: 'You\'re All Set!',
        description: 'You\'re ready to start saving lives! Remember to keep your profile updated and respond promptly to requests to maintain a high trust score.',
      }
    ]
  },
  {
    id: 'seeker-welcome',
    name: 'Welcome to Blood Donation Platform',
    description: 'Learn how to find blood donors',
    role: 'seeker',
    steps: [
      {
        id: 'welcome',
        title: 'Welcome, Blood Seeker!',
        description: 'We\'re here to help you find blood donors quickly and safely. This tutorial will guide you through creating your first blood request.',
      },
      {
        id: 'create-request',
        title: 'Create a Blood Request',
        description: 'Click "Create Request" to start. You\'ll need to provide the blood group needed, urgency level, and hospital location.',
        target: '[data-tutorial="create-request"]',
        position: 'bottom',
        action: 'Create Request'
      },
      {
        id: 'urgency',
        title: 'Choose Urgency Level',
        description: 'Select the appropriate urgency: Low (scheduled), Medium (few days), High (24 hours), or Emergency (immediate). Emergency requests notify all compatible donors within 50km.',
      },
      {
        id: 'ai-enhancement',
        title: 'AI Request Enhancement',
        description: 'Our AI will analyze your request and suggest improvements to increase response rates. Review and accept suggestions for better results.',
      },
      {
        id: 'matching',
        title: 'View Matched Donors',
        description: 'Once submitted, you\'ll see a list of matched donors ranked by distance, availability, and trust score. Contact the ones that best fit your needs.',
        target: '[data-tutorial="matched-donors"]',
        position: 'top'
      },
      {
        id: 'contact',
        title: 'Contact Donors',
        description: 'Click "Contact Donor" to send a request. If they accept, you can chat to coordinate donation details. Contact multiple donors to increase your chances.',
      },
      {
        id: 'tracking',
        title: 'Track Request Status',
        description: 'Monitor your request status in real-time. You\'ll see who viewed your request, who accepted, and can manage all communications from your dashboard.',
        target: '[data-tutorial="request-status"]',
        position: 'top'
      },
      {
        id: 'complete',
        title: 'You\'re Ready!',
        description: 'You now know how to create requests and find donors. Remember to provide clear information and respond promptly to donor messages for the best results.',
      }
    ]
  },
  {
    id: 'chat-tutorial',
    name: 'Using the Chat System',
    description: 'Learn how to communicate effectively',
    role: 'both',
    steps: [
      {
        id: 'intro',
        title: 'Chat System Overview',
        description: 'The chat system allows secure, real-time communication between donors and seekers. All messages are encrypted for your privacy.',
      },
      {
        id: 'features',
        title: 'Chat Features',
        description: 'You can see typing indicators, read receipts, and message history. Use the AI assistant by typing "/help" for quick guidance on donation procedures.',
        target: '[data-tutorial="chat-input"]',
        position: 'top'
      },
      {
        id: 'safety',
        title: 'Safety Guidelines',
        description: 'Never share financial information or personal details beyond what\'s necessary. Meet only at verified hospitals or blood banks. Report any suspicious behavior immediately.',
      },
      {
        id: 'tips',
        title: 'Communication Tips',
        description: 'Be clear about timing and location. Share hospital requirements and visiting hours. Be respectful and patient. Remember, donors are volunteers helping save lives.',
      }
    ]
  },
  {
    id: 'accessibility-tutorial',
    name: 'Accessibility Features',
    description: 'Customize the platform for your needs',
    role: 'both',
    steps: [
      {
        id: 'intro',
        title: 'Accessibility Options',
        description: 'We\'re committed to making the platform accessible to everyone. Let\'s explore the available accessibility features.',
      },
      {
        id: 'visual',
        title: 'Visual Accessibility',
        description: 'Adjust text size, enable high contrast mode, switch between dark and light themes, or activate color blind modes in Settings > Accessibility.',
        target: '[data-tutorial="settings"]',
        position: 'bottom',
        action: 'Open Settings'
      },
      {
        id: 'keyboard',
        title: 'Keyboard Navigation',
        description: 'Navigate the entire platform using only your keyboard. Press Tab to move forward, Shift+Tab to move backward, and Enter to activate buttons.',
      },
      {
        id: 'screen-reader',
        title: 'Screen Reader Support',
        description: 'The platform is fully compatible with NVDA, JAWS, VoiceOver, and TalkBack. All interactive elements have proper labels and descriptions.',
      },
      {
        id: 'motion',
        title: 'Reduced Motion',
        description: 'If animations cause discomfort, enable "Reduce Motion" in accessibility settings to minimize movement and transitions.',
      }
    ]
  }
];

export const TutorialSystem: React.FC<TutorialSystemProps> = ({ 
  userRole, 
  onComplete, 
  completedTutorials 
}) => {
  const [activeTutorial, setActiveTutorial] = useState<Tutorial | null>(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [showTutorialList, setShowTutorialList] = useState(false);

  // Auto-show welcome tutorial for new users
  useEffect(() => {
    const welcomeTutorialId = userRole === 'donor' ? 'donor-welcome' : 'seeker-welcome';
    if (!completedTutorials.includes(welcomeTutorialId)) {
      const tutorial = tutorials.find(t => t.id === welcomeTutorialId);
      if (tutorial) {
        setActiveTutorial(tutorial);
      }
    }
  }, [userRole, completedTutorials]);

  const availableTutorials = tutorials.filter(
    t => t.role === 'both' || t.role === userRole
  );

  const handleNext = () => {
    if (activeTutorial && currentStep < activeTutorial.steps.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handlePrevious = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleComplete = () => {
    if (activeTutorial) {
      onComplete(activeTutorial.id);
      setActiveTutorial(null);
      setCurrentStep(0);
    }
  };

  const handleSkip = () => {
    if (activeTutorial) {
      onComplete(activeTutorial.id);
    }
    setActiveTutorial(null);
    setCurrentStep(0);
  };

  const startTutorial = (tutorial: Tutorial) => {
    setActiveTutorial(tutorial);
    setCurrentStep(0);
    setShowTutorialList(false);
  };

  if (showTutorialList) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-2xl max-h-[80vh] overflow-y-auto">
          <div className="p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                Available Tutorials
              </h2>
              <button
                onClick={() => setShowTutorialList(false)}
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
                aria-label="Close tutorials"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {availableTutorials.map(tutorial => {
                const isCompleted = completedTutorials.includes(tutorial.id);
                return (
                  <div
                    key={tutorial.id}
                    className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 hover:border-red-500 dark:hover:border-red-500 transition-colors"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <h3 className="font-semibold text-gray-900 dark:text-white">
                            {tutorial.name}
                          </h3>
                          {isCompleted && (
                            <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
                              <Check className="w-3 h-3" />
                              Completed
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
                          {tutorial.description}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-500">
                          {tutorial.steps.length} steps
                        </p>
                      </div>
                      <button
                        onClick={() => startTutorial(tutorial)}
                        className="ml-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm font-medium"
                      >
                        {isCompleted ? 'Replay' : 'Start'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!activeTutorial) {
    return (
      <button
        onClick={() => setShowTutorialList(true)}
        className="fixed bottom-4 right-4 bg-red-600 text-white px-4 py-2 rounded-lg shadow-lg hover:bg-red-700 transition-colors flex items-center gap-2 z-40"
        aria-label="Open tutorials"
      >
        <span className="text-sm font-medium">Tutorials</span>
      </button>
    );
  }

  const step = activeTutorial.steps[currentStep];
  const isLastStep = currentStep === activeTutorial.steps.length - 1;
  const progress = ((currentStep + 1) / activeTutorial.steps.length) * 100;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-lg">
        {/* Progress Bar */}
        <div className="h-1 bg-gray-200 dark:bg-gray-700 rounded-t-lg overflow-hidden">
          <div 
            className="h-full bg-red-600 transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Content */}
        <div className="p-6">
          <div className="flex items-start justify-between mb-4">
            <div className="flex-1">
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">
                Step {currentStep + 1} of {activeTutorial.steps.length}
              </p>
              <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                {step.title}
              </h3>
            </div>
            <button
              onClick={handleSkip}
              className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 text-sm"
            >
              Skip
            </button>
          </div>

          <p className="text-gray-600 dark:text-gray-300 mb-6 leading-relaxed">
            {step.description}
          </p>

          {step.action && (
            <div className="mb-6 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
              <p className="text-sm text-red-800 dark:text-red-200">
                <strong>Action:</strong> {step.action}
              </p>
            </div>
          )}

          {/* Navigation */}
          <div className="flex items-center justify-between">
            <button
              onClick={handlePrevious}
              disabled={currentStep === 0}
              className="flex items-center gap-2 px-4 py-2 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>

            <div className="flex gap-1">
              {activeTutorial.steps.map((_, index) => (
                <div
                  key={index}
                  className={`w-2 h-2 rounded-full transition-colors ${
                    index === currentStep
                      ? 'bg-red-600'
                      : index < currentStep
                      ? 'bg-red-300 dark:bg-red-700'
                      : 'bg-gray-300 dark:bg-gray-600'
                  }`}
                />
              ))}
            </div>

            {isLastStep ? (
              <button
                onClick={handleComplete}
                className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium"
              >
                <Check className="w-4 h-4" />
                Complete
              </button>
            ) : (
              <button
                onClick={handleNext}
                className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TutorialSystem;
