import React, { useState, useEffect } from 'react';
import { X, Search, Book, MessageCircle, HelpCircle, FileText, Accessibility } from 'lucide-react';

interface HelpArticle {
  id: string;
  title: string;
  category: 'getting-started' | 'donor' | 'seeker' | 'troubleshooting' | 'accessibility' | 'faq';
  content: string;
  keywords: string[];
}

interface HelpSystemProps {
  isOpen: boolean;
  onClose: () => void;
  contextualHelp?: string; // Show help for specific feature
}

const helpArticles: HelpArticle[] = [
  {
    id: 'donor-registration',
    title: 'How to Register as a Donor',
    category: 'getting-started',
    content: `
      <h3>Registering as a Blood Donor</h3>
      <ol>
        <li>Click "Sign Up" on the homepage</li>
        <li>Choose "Donor" as your role</li>
        <li>Fill in your blood group, location, and contact information</li>
        <li>Verify your email address</li>
        <li>Complete your profile for better matching</li>
      </ol>
      <p><strong>Tip:</strong> Verified profiles receive higher trust scores and more requests!</p>
    `,
    keywords: ['register', 'sign up', 'donor', 'create account', 'join']
  },
  {
    id: 'create-blood-request',
    title: 'Creating a Blood Request',
    category: 'seeker',
    content: `
      <h3>How to Request Blood</h3>
      <ol>
        <li>Go to your dashboard and click "Create Request"</li>
        <li>Select the blood group needed</li>
        <li>Choose urgency level (Low, Medium, High, Emergency)</li>
        <li>Enter hospital location and details</li>
        <li>Add patient information (optional but helpful)</li>
        <li>Review AI suggestions and submit</li>
      </ol>
      <p><strong>Emergency Requests:</strong> Use only for life-threatening situations. All compatible donors within 50km will be notified immediately.</p>
    `,
    keywords: ['request', 'blood', 'create', 'seeker', 'need blood', 'emergency']
  },
  {
    id: 'donation-cooldown',
    title: 'Understanding Donation Cooldown',
    category: 'donor',
    content: `
      <h3>Donation Cooldown Period</h3>
      <p>After donating blood, you must wait <strong>56 days (8 weeks)</strong> before donating again. This protects your health and ensures safe donation practices.</p>
      <h4>During Cooldown:</h4>
      <ul>
        <li>You won't appear in search results</li>
        <li>You won't receive blood request notifications</li>
        <li>Your profile shows "Next Eligible Date"</li>
        <li>System automatically tracks your cooldown</li>
      </ul>
      <p><strong>Notification:</strong> You'll receive a reminder when you're eligible to donate again!</p>
    `,
    keywords: ['cooldown', 'waiting period', 'when can I donate', 'eligibility', '56 days']
  },
  {
    id: 'trust-score',
    title: 'How Trust Scores Work',
    category: 'donor',
    content: `
      <h3>Understanding Trust Scores</h3>
      <p>Trust scores (0-100) help seekers identify reliable donors. Your score is based on:</p>
      <ul>
        <li><strong>Donation History (40%):</strong> Completed donations</li>
        <li><strong>Response Time (25%):</strong> How quickly you respond</li>
        <li><strong>Profile Completeness (20%):</strong> Verified information</li>
        <li><strong>Reliability (15%):</strong> Acceptance and follow-through rate</li>
      </ul>
      <h4>Improving Your Score:</h4>
      <ul>
        <li>Complete donations you commit to</li>
        <li>Respond to requests within 1 hour</li>
        <li>Keep your profile complete and verified</li>
        <li>Stay active on the platform</li>
        <li>Avoid cancellations</li>
      </ul>
    `,
    keywords: ['trust score', 'rating', 'reputation', 'reliability', 'ranking']
  },
  {
    id: 'chat-communication',
    title: 'Using the Chat System',
    category: 'getting-started',
    content: `
      <h3>Communicating Through Chat</h3>
      <p>Once a donor accepts your request, real-time chat opens automatically.</p>
      <h4>Chat Features:</h4>
      <ul>
        <li><strong>Real-time Messaging:</strong> Instant message delivery</li>
        <li><strong>Encryption:</strong> All messages are encrypted for privacy</li>
        <li><strong>Typing Indicators:</strong> See when the other person is typing</li>
        <li><strong>Read Receipts:</strong> Know when messages are read</li>
        <li><strong>AI Assistant:</strong> Type "/help" for donation guidance</li>
      </ul>
      <h4>Safety Tips:</h4>
      <ul>
        <li>Never share financial information</li>
        <li>Meet only at verified hospitals</li>
        <li>Report inappropriate behavior immediately</li>
        <li>Keep communication on the platform initially</li>
      </ul>
    `,
    keywords: ['chat', 'messaging', 'communication', 'talk', 'contact']
  },
  {
    id: 'notifications-not-working',
    title: 'Troubleshooting Notifications',
    category: 'troubleshooting',
    content: `
      <h3>Not Receiving Notifications?</h3>
      <h4>Check These Settings:</h4>
      <ol>
        <li><strong>Browser Permissions:</strong> Allow notifications in browser settings</li>
        <li><strong>App Settings:</strong> Enable notifications in Settings > Notifications</li>
        <li><strong>Do Not Disturb:</strong> Disable DND mode on your device</li>
        <li><strong>Battery Saver:</strong> Add app to exceptions</li>
      </ol>
      <h4>Email Notifications:</h4>
      <ul>
        <li>Check spam/junk folder</li>
        <li>Whitelist @blooddonationplatform.org</li>
        <li>Verify email address in settings</li>
      </ul>
      <p><strong>Still not working?</strong> Contact support for assistance.</p>
    `,
    keywords: ['notifications', 'alerts', 'not receiving', 'push', 'email']
  },
  {
    id: 'accessibility-features',
    title: 'Accessibility Features',
    category: 'accessibility',
    content: `
      <h3>Making the Platform Accessible</h3>
      <p>We're committed to accessibility for everyone. Available features:</p>
      <h4>Visual Accessibility:</h4>
      <ul>
        <li><strong>High Contrast Mode:</strong> Enhanced visibility</li>
        <li><strong>Text Sizing:</strong> Adjustable font sizes</li>
        <li><strong>Dark/Light Theme:</strong> Choose what works for you</li>
        <li><strong>Color Blind Modes:</strong> Multiple options available</li>
      </ul>
      <h4>Navigation:</h4>
      <ul>
        <li><strong>Keyboard Navigation:</strong> Full keyboard support</li>
        <li><strong>Screen Readers:</strong> Compatible with NVDA, JAWS, VoiceOver</li>
        <li><strong>Voice Control:</strong> Voice command support</li>
      </ul>
      <h4>Motor Accessibility:</h4>
      <ul>
        <li><strong>Large Touch Targets:</strong> Easy to tap buttons</li>
        <li><strong>Reduced Motion:</strong> Minimize animations</li>
      </ul>
      <p><strong>Access Settings:</strong> Settings > Accessibility</p>
    `,
    keywords: ['accessibility', 'screen reader', 'keyboard', 'contrast', 'disability']
  },
  {
    id: 'blood-compatibility',
    title: 'Blood Type Compatibility',
    category: 'faq',
    content: `
      <h3>Understanding Blood Compatibility</h3>
      <table style="width: 100%; border-collapse: collapse; margin: 1rem 0;">
        <thead>
          <tr style="background: var(--color-bg-secondary);">
            <th style="padding: 0.5rem; border: 1px solid var(--color-border);">Recipient</th>
            <th style="padding: 0.5rem; border: 1px solid var(--color-border);">Can Receive From</th>
          </tr>
        </thead>
        <tbody>
          <tr><td style="padding: 0.5rem; border: 1px solid var(--color-border);">A+</td><td style="padding: 0.5rem; border: 1px solid var(--color-border);">A+, A-, O+, O-</td></tr>
          <tr><td style="padding: 0.5rem; border: 1px solid var(--color-border);">A-</td><td style="padding: 0.5rem; border: 1px solid var(--color-border);">A-, O-</td></tr>
          <tr><td style="padding: 0.5rem; border: 1px solid var(--color-border);">B+</td><td style="padding: 0.5rem; border: 1px solid var(--color-border);">B+, B-, O+, O-</td></tr>
          <tr><td style="padding: 0.5rem; border: 1px solid var(--color-border);">B-</td><td style="padding: 0.5rem; border: 1px solid var(--color-border);">B-, O-</td></tr>
          <tr><td style="padding: 0.5rem; border: 1px solid var(--color-border);">AB+</td><td style="padding: 0.5rem; border: 1px solid var(--color-border);">All types (Universal Recipient)</td></tr>
          <tr><td style="padding: 0.5rem; border: 1px solid var(--color-border);">AB-</td><td style="padding: 0.5rem; border: 1px solid var(--color-border);">AB-, A-, B-, O-</td></tr>
          <tr><td style="padding: 0.5rem; border: 1px solid var(--color-border);">O+</td><td style="padding: 0.5rem; border: 1px solid var(--color-border);">O+, O-</td></tr>
          <tr><td style="padding: 0.5rem; border: 1px solid var(--color-border);">O-</td><td style="padding: 0.5rem; border: 1px solid var(--color-border);">O- only</td></tr>
        </tbody>
      </table>
      <p><strong>Universal Donor:</strong> O- can donate to anyone</p>
      <p><strong>Universal Recipient:</strong> AB+ can receive from anyone</p>
    `,
    keywords: ['blood type', 'compatibility', 'compatible', 'universal donor', 'blood group']
  }
];

export const HelpSystem: React.FC<HelpSystemProps> = ({ isOpen, onClose, contextualHelp }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedArticle, setSelectedArticle] = useState<HelpArticle | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  useEffect(() => {
    if (contextualHelp && isOpen) {
      const article = helpArticles.find(a => a.id === contextualHelp);
      if (article) {
        setSelectedArticle(article);
      }
    }
  }, [contextualHelp, isOpen]);

  const categories = [
    { id: 'all', label: 'All Topics', icon: Book },
    { id: 'getting-started', label: 'Getting Started', icon: HelpCircle },
    { id: 'donor', label: 'For Donors', icon: FileText },
    { id: 'seeker', label: 'For Seekers', icon: FileText },
    { id: 'troubleshooting', label: 'Troubleshooting', icon: MessageCircle },
    { id: 'accessibility', label: 'Accessibility', icon: Accessibility },
    { id: 'faq', label: 'FAQ', icon: HelpCircle }
  ];

  const filteredArticles = helpArticles.filter(article => {
    const matchesCategory = selectedCategory === 'all' || article.category === selectedCategory;
    const matchesSearch = searchQuery === '' || 
      article.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      article.keywords.some(keyword => keyword.toLowerCase().includes(searchQuery.toLowerCase())) ||
      article.content.toLowerCase().includes(searchQuery.toLowerCase());
    
    return matchesCategory && matchesSearch;
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <HelpCircle className="w-6 h-6" />
            Help Center
          </h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
            aria-label="Close help"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search */}
        <div className="p-4 border-b border-gray-200 dark:border-gray-700">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search for help..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              aria-label="Search help articles"
            />
          </div>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Sidebar */}
          <div className="w-64 border-r border-gray-200 dark:border-gray-700 overflow-y-auto">
            <nav className="p-4 space-y-1">
              {categories.map(category => {
                const Icon = category.icon;
                return (
                  <button
                    key={category.id}
                    onClick={() => {
                      setSelectedCategory(category.id);
                      setSelectedArticle(null);
                    }}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left transition-colors ${
                      selectedCategory === category.id
                        ? 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400'
                        : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-sm font-medium">{category.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6">
            {selectedArticle ? (
              <div>
                <button
                  onClick={() => setSelectedArticle(null)}
                  className="text-red-600 dark:text-red-400 hover:underline mb-4 text-sm"
                >
                  ← Back to articles
                </button>
                <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
                  {selectedArticle.title}
                </h3>
                <div 
                  className="prose dark:prose-invert max-w-none"
                  dangerouslySetInnerHTML={{ __html: selectedArticle.content }}
                />
              </div>
            ) : (
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                  {selectedCategory === 'all' ? 'All Help Articles' : categories.find(c => c.id === selectedCategory)?.label}
                </h3>
                {filteredArticles.length === 0 ? (
                  <div className="text-center py-12">
                    <p className="text-gray-500 dark:text-gray-400">
                      No articles found. Try a different search term or category.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredArticles.map(article => (
                      <button
                        key={article.id}
                        onClick={() => setSelectedArticle(article)}
                        className="w-full text-left p-4 border border-gray-200 dark:border-gray-700 rounded-lg hover:border-red-500 dark:hover:border-red-500 hover:shadow-md transition-all"
                      >
                        <h4 className="font-semibold text-gray-900 dark:text-white mb-1">
                          {article.title}
                        </h4>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                          {article.category.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
          <div className="flex items-center justify-between text-sm">
            <p className="text-gray-600 dark:text-gray-400">
              Can't find what you're looking for?
            </p>
            <a
              href="mailto:support@blooddonationplatform.org"
              className="text-red-600 dark:text-red-400 hover:underline font-medium"
            >
              Contact Support
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HelpSystem;
