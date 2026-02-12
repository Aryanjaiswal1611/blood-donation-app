import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import fc from 'fast-check';
import { ThemeProvider } from '../../../contexts/ThemeContext';
import ThemeToggle from '../ThemeToggle';

// Feature: blood-donation-platform, Property 29: Theme Switching Functionality

describe('Property 29: Theme Switching Functionality', () => {
  beforeEach(() => {
    // Clear localStorage before each test
    localStorage.clear();
    // Reset document classes
    document.documentElement.classList.remove('light', 'dark');
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('light', 'dark');
  });

  it('should smoothly transition between dark and light modes with proper state persistence', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('light', 'dark'),
        fc.integer({ min: 1, max: 10 }),
        (initialTheme, toggleCount) => {
          // Set initial theme in localStorage
          localStorage.setItem('theme', initialTheme);

          const { unmount } = render(
            <ThemeProvider>
              <ThemeToggle />
            </ThemeProvider>
          );

          // Verify initial theme is applied
          expect(document.documentElement.classList.contains(initialTheme)).toBe(true);
          
          const toggleButton = screen.getByRole('button', { name: /switch to/i });
          expect(toggleButton).toBeInTheDocument();

          let currentTheme = initialTheme;
          
          // Perform multiple toggles
          for (let i = 0; i < toggleCount; i++) {
            const expectedNextTheme = currentTheme === 'light' ? 'dark' : 'light';
            
            // Toggle theme
            fireEvent.click(toggleButton);
            
            // Verify theme class is updated on document
            expect(document.documentElement.classList.contains(expectedNextTheme)).toBe(true);
            expect(document.documentElement.classList.contains(currentTheme)).toBe(false);
            
            // Verify localStorage is updated
            expect(localStorage.getItem('theme')).toBe(expectedNextTheme);
            
            // Verify button aria-pressed state
            expect(toggleButton).toHaveAttribute('aria-pressed', expectedNextTheme === 'dark' ? 'true' : 'false');
            
            currentTheme = expectedNextTheme;
          }

          unmount();
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should maintain theme state across component remounts', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('light', 'dark'),
        (persistedTheme) => {
          // Set theme in localStorage
          localStorage.setItem('theme', persistedTheme);

          // First mount
          const { unmount: unmount1 } = render(
            <ThemeProvider>
              <ThemeToggle />
            </ThemeProvider>
          );

          // Verify theme is applied
          expect(document.documentElement.classList.contains(persistedTheme)).toBe(true);
          
          unmount1();

          // Clear document classes to simulate fresh page load
          document.documentElement.classList.remove('light', 'dark');

          // Second mount - should restore from localStorage
          const { unmount: unmount2 } = render(
            <ThemeProvider>
              <ThemeToggle />
            </ThemeProvider>
          );

          // Verify theme is restored
          expect(document.documentElement.classList.contains(persistedTheme)).toBe(true);
          expect(localStorage.getItem('theme')).toBe(persistedTheme);

          unmount2();
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should default to dark mode when no theme is stored', () => {
    fc.assert(
      fc.property(
        fc.constant(null),
        () => {
          // Ensure no theme is stored
          localStorage.removeItem('theme');

          const { unmount } = render(
            <ThemeProvider>
              <ThemeToggle />
            </ThemeProvider>
          );

          // Should default to dark mode as per requirements 8.1
          expect(document.documentElement.classList.contains('dark')).toBe(true);
          expect(localStorage.getItem('theme')).toBe('dark');

          const toggleButton = screen.getByRole('button', { name: /switch to/i });
          expect(toggleButton).toHaveAttribute('aria-pressed', 'true');

          unmount();
        }
      ),
      { numRuns: 20 }
    );
  });

  it('should provide smooth transitions with proper CSS classes', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('light', 'dark'),
        (initialTheme) => {
          localStorage.setItem('theme', initialTheme);

          const { unmount } = render(
            <ThemeProvider>
              <ThemeToggle />
            </ThemeProvider>
          );

          const toggleButton = screen.getByRole('button', { name: /switch to/i });
          
          // Verify transition classes are present
          expect(toggleButton).toHaveClass('transition-colors', 'duration-300');
          
          // Verify toggle animation container has proper classes
          const toggleContainer = toggleButton.querySelector('div');
          expect(toggleContainer).toBeInTheDocument();

          unmount();
        }
      ),
      { numRuns: 30 }
    );
  });
});

/**
 * **Validates: Requirements 8.2**
 * 
 * This property-based test validates that the theme switching functionality works correctly:
 * - Smooth transitions between dark and light modes
 * - Proper state persistence in localStorage
 * - Default to dark mode as specified in requirements
 * - Accessibility compliance with ARIA attributes
 * - CSS transition classes for smooth animations
 */