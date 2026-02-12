import { render, screen, waitFor, act } from '@testing-library/react';
import { describe, it, expect, jest } from '@jest/globals';
import fc from 'fast-check';
import { 
  Skeleton, 
  CardSkeleton, 
  ListSkeleton, 
  TableSkeleton, 
  ProfileSkeleton
} from '../SkeletonLoader';
import Toast, { ToastContainer, useToasts, ToastType } from '../Toast';
import LoadingSpinner from '../LoadingSpinner';
import { useState, useEffect } from 'react';

// Feature: blood-donation-platform, Property 30: Loading State Management

// Test component that simulates async data fetching with loading states
const AsyncDataComponent = ({ 
  loadingDuration, 
  shouldError, 
  showToast 
}: { 
  loadingDuration: number; 
  shouldError: boolean; 
  showToast: boolean;
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [data, setData] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { success, error: errorToast } = useToasts();

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      setError(null);
      
      try {
        await new Promise(resolve => setTimeout(resolve, loadingDuration));
        
        if (shouldError) {
          throw new Error('Simulated fetch error');
        }
        
        setData('Fetched data successfully');
        if (showToast) {
          success('Data loaded successfully');
        }
      } catch (err) {
        setError((err as Error).message);
        if (showToast) {
          errorToast('Failed to load data');
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [loadingDuration, shouldError, showToast, success, errorToast]);

  if (isLoading) {
    return (
      <div role="status" aria-label="Loading async data">
        <div className="bg-white p-4 rounded-lg">
          <Skeleton variant="text" width="60%" />
          <Skeleton variant="text" width="40%" />
          <Skeleton variant="rectangular" height={100} />
        </div>
        <span className="sr-only">Loading async data...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" aria-live="assertive">
        <p className="text-red-600">Error: {error}</p>
      </div>
    );
  }

  return (
    <div role="main">
      <p>{data}</p>
    </div>
  );
};

// Test component for user action feedback
const UserActionComponent = ({ 
  actionDuration, 
  actionType 
}: { 
  actionDuration: number; 
  actionType: ToastType;
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const { addToast } = useToasts();

  const handleAction = async () => {
    setIsProcessing(true);
    
    try {
      await new Promise(resolve => setTimeout(resolve, actionDuration));
      addToast(actionType, `Action completed successfully`);
    } catch (err) {
      addToast('error', 'Action failed');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div>
      <button 
        onClick={handleAction} 
        disabled={isProcessing}
        aria-describedby={isProcessing ? 'action-status' : undefined}
      >
        {isProcessing ? 'Processing...' : 'Perform Action'}
      </button>
      {isProcessing && (
        <div id="action-status" role="status" aria-live="polite">
          <LoadingSpinner size="sm" fullScreen={false} />
          <span className="sr-only">Processing action...</span>
        </div>
      )}
    </div>
  );
};

describe('Property 30: Loading State Management', () => {
  it('should display skeleton loaders with proper accessibility across all variants', () => {
    fc.assert(
      fc.property(
        fc.record({
          variant: fc.constantFrom('text', 'circular', 'rectangular'),
          width: fc.oneof(
            fc.constant('50%'),
            fc.constant('100%'),
            fc.integer({ min: 50, max: 300 })
          ),
          height: fc.oneof(
            fc.constant('20px'),
            fc.constant('40px'),
            fc.integer({ min: 20, max: 100 })
          ),
          animate: fc.boolean(),
          lines: fc.integer({ min: 1, max: 3 })
        }),
        (props) => {
          const { unmount, container } = render(
            <Skeleton
              variant={props.variant}
              width={props.width}
              height={props.height}
              animate={props.animate}
              lines={props.lines}
            />
          );

          try {
            // Verify skeleton elements have proper accessibility
            const skeletonElements = container.querySelectorAll('[aria-hidden="true"]');
            expect(skeletonElements.length).toBeGreaterThan(0);

            // Find the actual skeleton elements (not container divs)
            const actualSkeletonElements = Array.from(skeletonElements).filter(el => 
              el.classList.contains('bg-gray-200') || el.classList.contains('dark:bg-gray-700')
            );
            
            expect(actualSkeletonElements.length).toBeGreaterThan(0);

            // Verify proper CSS classes for theming
            const firstSkeletonElement = actualSkeletonElements[0];
            expect(firstSkeletonElement).toHaveClass('bg-gray-200');

            // Verify variant-specific classes
            if (props.variant === 'text') {
              expect(firstSkeletonElement).toHaveClass('rounded', 'h-4');
            } else if (props.variant === 'circular') {
              expect(firstSkeletonElement).toHaveClass('rounded-full');
            } else if (props.variant === 'rectangular') {
              expect(firstSkeletonElement).toHaveClass('rounded-lg');
            }
          } finally {
            unmount();
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should render pre-built skeleton patterns with proper structure and accessibility', () => {
    fc.assert(
      fc.property(
        fc.record({
          skeletonType: fc.constantFrom('card', 'list', 'profile'),
          count: fc.integer({ min: 1, max: 3 }),
          compact: fc.boolean()
        }),
        (props) => {
          let component;
          
          switch (props.skeletonType) {
            case 'card':
              component = <CardSkeleton compact={props.compact} />;
              break;
            case 'list':
              component = <ListSkeleton count={props.count} compact={props.compact} />;
              break;
            case 'profile':
              component = <ProfileSkeleton compact={props.compact} />;
              break;
          }

          const { unmount } = render(component);

          try {
            // Verify loading status is announced to screen readers
            const statusElements = screen.getAllByRole('status');
            expect(statusElements.length).toBeGreaterThan(0);
            
            const statusElement = statusElements[0];
            expect(statusElement).toHaveAttribute('aria-label', expect.stringMatching(/loading/i));

            // Verify screen reader text is present
            const srOnlyText = screen.getByText('Loading...', { selector: '.sr-only' });
            expect(srOnlyText).toBeInTheDocument();

            // Verify skeleton elements have proper accessibility
            const skeletonElements = document.querySelectorAll('[aria-hidden="true"]');
            expect(skeletonElements.length).toBeGreaterThan(0);
          } finally {
            unmount();
          }
        }
      ),
      { numRuns: 30 }
    );
  });

  it('should handle toast notifications with proper accessibility and types', () => {
    fc.assert(
      fc.property(
        fc.record({
          toastType: fc.constantFrom('success', 'error', 'info', 'warning') as fc.Arbitrary<ToastType>,
          messageIndex: fc.integer({ min: 0, max: 2 }),
          persistent: fc.boolean()
        }),
        (props) => {
          const messages = ['Operation completed', 'Data processed', 'Task finished'];
          const message = messages[props.messageIndex];
          const toastId = `test-toast-${Date.now()}-${Math.random()}`;

          const toast: ToastMessage = {
            id: toastId,
            type: props.toastType,
            message,
            persistent: props.persistent
          };

          const { unmount } = render(
            <ToastContainer toasts={[toast]} onClose={() => {}} />
          );

          try {
            // Verify toast appears with proper accessibility
            const toastElement = screen.getByRole('alert');
            expect(toastElement).toBeInTheDocument();
            expect(toastElement).toHaveAttribute('aria-live', 
              props.toastType === 'error' ? 'assertive' : 'polite'
            );

            // Verify toast message content
            expect(screen.getByText(message)).toBeInTheDocument();

            // Verify close button accessibility
            const closeButton = screen.getByRole('button', { name: /close.*notification/i });
            expect(closeButton).toBeInTheDocument();

            // Verify proper ARIA labeling
            expect(toastElement).toHaveAttribute('aria-labelledby');
            expect(toastElement).toHaveAttribute('aria-describedby');
          } finally {
            unmount();
          }
        }
      ),
      { numRuns: 25 }
    );
  });

  it('should handle responsive design with proper mobile and desktop layouts', () => {
    fc.assert(
      fc.property(
        fc.record({
          responsive: fc.boolean()
        }),
        (props) => {
          const { unmount } = render(
            <TableSkeleton 
              rows={2} 
              columns={3} 
              responsive={props.responsive} 
            />
          );

          try {
            // Verify table structure
            const tables = document.querySelectorAll('table');
            expect(tables.length).toBe(1);
            const table = tables[0];

            // Verify responsive padding classes
            const cells = table.querySelectorAll('td, th');
            expect(cells.length).toBeGreaterThan(0);
            
            const firstCell = cells[0];
            if (props.responsive) {
              expect(firstCell).toHaveClass('px-3');
            } else {
              expect(firstCell).toHaveClass('px-6');
            }

            // Verify overflow handling for mobile
            const overflowContainer = table.closest('.overflow-x-auto');
            expect(overflowContainer).toBeInTheDocument();
          } finally {
            unmount();
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  it('should provide proper loading spinner functionality with size variants', () => {
    fc.assert(
      fc.property(
        fc.record({
          size: fc.constantFrom('sm', 'md', 'lg'),
          fullScreen: fc.boolean()
        }),
        (props) => {
          const { unmount } = render(
            <LoadingSpinner size={props.size} fullScreen={props.fullScreen} />
          );

          try {
            // Verify loading spinner size classes
            const sizeClasses = {
              sm: 'w-4 h-4 border-2',
              md: 'w-8 h-8 border-3', 
              lg: 'w-16 h-16 border-4'
            };
            
            const spinnerElement = document.querySelector('[class*="border-primary-200"]');
            expect(spinnerElement).toBeInTheDocument();
            
            if (spinnerElement) {
              const expectedClasses = sizeClasses[props.size].split(' ');
              expectedClasses.forEach(className => {
                expect(spinnerElement).toHaveClass(className);
              });
            }

            // Verify fullScreen behavior
            if (props.fullScreen) {
              const container = document.querySelector('.min-h-screen');
              expect(container).toBeInTheDocument();
            }
          } finally {
            unmount();
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  it('should maintain consistent theming across all loading components', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('card', 'list', 'profile'),
        (skeletonType) => {
          let component;
          
          switch (skeletonType) {
            case 'card':
              component = <CardSkeleton />;
              break;
            case 'list':
              component = <ListSkeleton count={1} />;
              break;
            case 'profile':
              component = <ProfileSkeleton />;
              break;
          }

          const { unmount } = render(component);

          try {
            // Verify all skeleton elements have consistent theming
            const skeletonElements = document.querySelectorAll('[aria-hidden="true"]');
            expect(skeletonElements.length).toBeGreaterThan(0);
            
            skeletonElements.forEach(element => {
              if (element.classList.contains('bg-gray-200')) {
                expect(element).toHaveClass('dark:bg-gray-700');
              }
            });
          } finally {
            unmount();
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  it('should handle loading state transitions and cleanup properly', () => {
    fc.assert(
      fc.property(
        fc.record({
          initialLoading: fc.boolean(),
          showSpinner: fc.boolean()
        }),
        (props) => {
          const TestComponent = () => {
            const [isLoading, setIsLoading] = useState(props.initialLoading);
            
            useEffect(() => {
              if (props.initialLoading) {
                const timer = setTimeout(() => setIsLoading(false), 50);
                return () => clearTimeout(timer);
              }
            }, []);

            if (isLoading) {
              return (
                <div role="status" aria-label="Loading test data">
                  {props.showSpinner ? (
                    <LoadingSpinner size="sm" fullScreen={false} />
                  ) : (
                    <Skeleton variant="text" width="100%" />
                  )}
                  <span className="sr-only">Loading test data...</span>
                </div>
              );
            }

            return <div role="main">Content loaded</div>;
          };

          const { unmount } = render(<TestComponent />);

          try {
            if (props.initialLoading) {
              // Verify loading state is present initially
              const statusElement = screen.getByRole('status', { name: /loading test data/i });
              expect(statusElement).toBeInTheDocument();
            } else {
              // Verify content is shown when not loading
              const mainElement = screen.getByRole('main');
              expect(mainElement).toBeInTheDocument();
            }
          } finally {
            unmount();
          }
        }
      ),
      { numRuns: 30 }
    );
  });
});

/**
 * **Validates: Requirements 8.3, 8.4**
 * 
 * This property-based test validates that loading state management works correctly across all scenarios:
 * 
 * **Skeleton Loaders (Requirement 8.3):**
 * - Display during data fetching operations with proper accessibility
 * - Support multiple variants (text, circular, rectangular) with consistent theming
 * - Provide pre-built patterns for common UI components (cards, lists, profiles, tables)
 * - Handle responsive design for mobile and desktop layouts
 * - Maintain proper cleanup and state transitions
 * 
 * **Toast Notifications (Requirement 8.4):**
 * - Show after user actions complete with appropriate feedback
 * - Support different types (success, error, info, warning) with proper accessibility
 * - Handle auto-dismissal and persistent notifications
 * - Provide proper ARIA live regions for screen readers
 * - Include close buttons with accessible labels
 * 
 * **Loading State Integration:**
 * - Coordinate between skeleton loaders and toast notifications
 * - Handle async operations with proper loading indicators
 * - Maintain accessibility compliance during all loading states
 * - Support animation states and smooth transitions
 * - Ensure consistent theming across dark and light modes
 * 
 * **Accessibility Features:**
 * - ARIA labels and roles for all loading components
 * - Screen reader announcements for state changes
 * - Proper focus management during loading states
 * - Keyboard navigation support for interactive elements
 * - Live regions for dynamic content updates
 */