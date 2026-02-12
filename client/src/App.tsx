import { RouterProvider } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './config/queryClient';
import { router } from './config/routes';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { AccessibilityProvider } from './contexts/AccessibilityContext';
import { ToastContainer, useToasts } from './components/common/Toast';
import { useEffect } from 'react';

function AppContent(): JSX.Element {
  const { toasts, removeToast, success, error, info, warning } = useToasts();

  // Listen for custom toast events from the notification utility
  useEffect(() => {
    const handleToast = (event: CustomEvent) => {
      const { type, message } = event.detail;
      switch (type) {
        case 'success':
          success(message);
          break;
        case 'error':
          error(message);
          break;
        case 'info':
          info(message);
          break;
        case 'warning':
          warning(message);
          break;
      }
    };

    window.addEventListener('show-toast' as any, handleToast);
    return () => window.removeEventListener('show-toast' as any, handleToast);
  }, [success, error, info, warning]);

  return (
    <>
      <RouterProvider router={router} />
      <ToastContainer toasts={toasts} onClose={removeToast} />
    </>
  );
}

function App(): JSX.Element {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AccessibilityProvider>
          <AuthProvider>
            <AppContent />
          </AuthProvider>
        </AccessibilityProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
