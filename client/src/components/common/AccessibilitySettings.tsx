import React from 'react';
import { useAccessibility } from '../../contexts/AccessibilityContext';

const AccessibilitySettings: React.FC = () => {
  const {
    settings,
    toggleHighContrast,
    toggleLargeText,
    toggleKeyboardNavigation,
    toggleScreenReaderOptimization,
  } = useAccessibility();

  return (
    <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg">
      <h2 className="text-2xl font-bold mb-4 text-gray-900 dark:text-white">
        Accessibility Settings
      </h2>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <label
            htmlFor="high-contrast"
            className="text-gray-700 dark:text-gray-300"
          >
            High Contrast Mode
          </label>
          <button
            id="high-contrast"
            onClick={toggleHighContrast}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
              settings.highContrast
                ? 'bg-blue-600'
                : 'bg-gray-300 dark:bg-gray-600'
            }`}
            role="switch"
            aria-checked={settings.highContrast}
            aria-label="Toggle high contrast mode"
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                settings.highContrast ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between">
          <label
            htmlFor="large-text"
            className="text-gray-700 dark:text-gray-300"
          >
            Large Text Mode
          </label>
          <button
            id="large-text"
            onClick={toggleLargeText}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
              settings.largeText
                ? 'bg-blue-600'
                : 'bg-gray-300 dark:bg-gray-600'
            }`}
            role="switch"
            aria-checked={settings.largeText}
            aria-label="Toggle large text mode"
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                settings.largeText ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between">
          <label
            htmlFor="keyboard-nav"
            className="text-gray-700 dark:text-gray-300"
          >
            Keyboard Navigation
          </label>
          <button
            id="keyboard-nav"
            onClick={toggleKeyboardNavigation}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
              settings.keyboardNavigation
                ? 'bg-blue-600'
                : 'bg-gray-300 dark:bg-gray-600'
            }`}
            role="switch"
            aria-checked={settings.keyboardNavigation}
            aria-label="Toggle keyboard navigation"
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                settings.keyboardNavigation ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between">
          <label
            htmlFor="screen-reader"
            className="text-gray-700 dark:text-gray-300"
          >
            Screen Reader Optimization
          </label>
          <button
            id="screen-reader"
            onClick={toggleScreenReaderOptimization}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
              settings.screenReaderOptimized
                ? 'bg-blue-600'
                : 'bg-gray-300 dark:bg-gray-600'
            }`}
            role="switch"
            aria-checked={settings.screenReaderOptimized}
            aria-label="Toggle screen reader optimization"
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                settings.screenReaderOptimized
                  ? 'translate-x-6'
                  : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      <div className="mt-6 p-4 bg-blue-50 dark:bg-blue-900/20 rounded">
        <h3 className="font-semibold text-blue-900 dark:text-blue-100 mb-2">
          Keyboard Shortcuts
        </h3>
        <ul className="text-sm text-blue-800 dark:text-blue-200 space-y-1">
          <li>
            <kbd className="px-2 py-1 bg-white dark:bg-gray-700 rounded">
              Tab
            </kbd>{' '}
            - Navigate forward
          </li>
          <li>
            <kbd className="px-2 py-1 bg-white dark:bg-gray-700 rounded">
              Shift + Tab
            </kbd>{' '}
            - Navigate backward
          </li>
          <li>
            <kbd className="px-2 py-1 bg-white dark:bg-gray-700 rounded">
              Enter
            </kbd>{' '}
            - Activate element
          </li>
          <li>
            <kbd className="px-2 py-1 bg-white dark:bg-gray-700 rounded">
              Esc
            </kbd>{' '}
            - Close dialogs
          </li>
        </ul>
      </div>
    </div>
  );
};

export default AccessibilitySettings;
