import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useState } from 'react';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastMessage {
  id: string;
  type: ToastType;
  message: string;
  duration?: number;
  persistent?: boolean;
}

interface ToastProps {
  toast: ToastMessage;
  onClose: (id: string) => void;
}

const Toast = ({ toast, onClose }: ToastProps) => {
  const [isVisible, setIsVisible] = useState(true);
  const duration = toast.duration || 5000;

  useEffect(() => {
    if (!toast.persistent) {
      const timer = setTimeout(() => {
        setIsVisible(false);
        setTimeout(() => onClose(toast.id), 300);
      }, duration);

      return () => clearTimeout(timer);
    }
  }, [toast.id, toast.persistent, duration, onClose]);

  const handleClose = () => {
    setIsVisible(false);
    setTimeout(() => onClose(toast.id), 300);
  };

  const icons = {
    success: (
      <svg className="w-5 h-5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
        <path
          fillRule="evenodd"
          d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
          clipRule="evenodd"
        />
      </svg>
    ),
    error: (
      <svg className="w-5 h-5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
        <path
          fillRule="evenodd"
          d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
          clipRule="evenodd"
        />
      </svg>
    ),
    info: (
      <svg className="w-5 h-5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
        <path
          fillRule="evenodd"
          d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
          clipRule="evenodd"
        />
      </svg>
    ),
    warning: (
      <svg className="w-5 h-5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
        <path
          fillRule="evenodd"
          d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
          clipRule="evenodd"
        />
      </svg>
    ),
  };

  const colors = {
    success: 'bg-green-50 dark:bg-green-900/30 text-green-800 dark:text-green-200 border-green-200 dark:border-green-800',
    error: 'bg-red-50 dark:bg-red-900/30 text-red-800 dark:text-red-200 border-red-200 dark:border-red-800',
    info: 'bg-blue-50 dark:bg-blue-900/30 text-blue-800 dark:text-blue-200 border-blue-200 dark:border-blue-800',
    warning: 'bg-yellow-50 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-200 border-yellow-200 dark:border-yellow-800',
  };

  const typeLabels = {
    success: 'Success',
    error: 'Error',
    info: 'Information',
    warning: 'Warning',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -50, scale: 0.3 }}
      animate={{ 
        opacity: isVisible ? 1 : 0, 
        y: isVisible ? 0 : -50, 
        scale: isVisible ? 1 : 0.3 
      }}
      exit={{ opacity: 0, scale: 0.5, transition: { duration: 0.2 } }}
      className={`
        flex items-start gap-3 px-4 py-3 rounded-lg border shadow-lg 
        ${colors[toast.type]} 
        min-w-[280px] max-w-md w-full sm:w-auto
        transition-all duration-300
      `}
      role="alert"
      aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
      aria-labelledby={`toast-${toast.id}-title`}
      aria-describedby={`toast-${toast.id}-message`}
    >
      <div className="flex-shrink-0 mt-0.5">
        {icons[toast.type]}
        <span className="sr-only">{typeLabels[toast.type]}</span>
      </div>
      
      <div className="flex-1 min-w-0">
        <div id={`toast-${toast.id}-title`} className="sr-only">
          {typeLabels[toast.type]} notification
        </div>
        <p 
          id={`toast-${toast.id}-message`}
          className="text-sm font-medium leading-relaxed break-words"
        >
          {toast.message}
        </p>
      </div>
      
      <button
        onClick={handleClose}
        className="
          flex-shrink-0 ml-2 p-1 rounded-md
          hover:bg-black/10 dark:hover:bg-white/10 
          focus:outline-none focus:ring-2 focus:ring-current focus:ring-offset-2 
          transition-colors duration-200 touch-target
        "
        aria-label={`Close ${typeLabels[toast.type].toLowerCase()} notification`}
      >
        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
          <path
            fillRule="evenodd"
            d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
            clipRule="evenodd"
          />
        </svg>
      </button>
    </motion.div>
  );
};

interface ToastContainerProps {
  toasts: ToastMessage[];
  onClose: (id: string) => void;
  position?: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left' | 'top-center' | 'bottom-center';
}

export const ToastContainer = ({ 
  toasts, 
  onClose, 
  position = 'top-right' 
}: ToastContainerProps) => {
  const positionClasses = {
    'top-right': 'top-4 right-4 items-end',
    'top-left': 'top-4 left-4 items-start',
    'bottom-right': 'bottom-4 right-4 items-end',
    'bottom-left': 'bottom-4 left-4 items-start',
    'top-center': 'top-4 left-1/2 transform -translate-x-1/2 items-center',
    'bottom-center': 'bottom-4 left-1/2 transform -translate-x-1/2 items-center',
  };

  return (
    <div
      className={`
        fixed z-50 flex flex-col gap-2 pointer-events-none
        px-4 sm:px-0
        ${positionClasses[position]}
      `}
      aria-live="polite"
      aria-atomic="false"
      role="region"
      aria-label="Notifications"
    >
      <AnimatePresence mode="popLayout">
        {toasts.map((toast) => (
          <div key={toast.id} className="pointer-events-auto">
            <Toast toast={toast} onClose={onClose} />
          </div>
        ))}
      </AnimatePresence>
    </div>
  );
};

// Hook for managing toasts
export const useToasts = () => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = (
    type: ToastType, 
    message: string, 
    options?: { duration?: number; persistent?: boolean }
  ) => {
    const id = `${Date.now()}-${Math.random()}`;
    const toast: ToastMessage = {
      id,
      type,
      message,
      ...(options?.duration !== undefined && { duration: options.duration }),
      ...(options?.persistent !== undefined && { persistent: options.persistent }),
    };
    
    setToasts((prev) => [...prev, toast]);
    
    // Announce to screen readers
    const announcement = `${type}: ${message}`;
    const announcer = document.createElement('div');
    announcer.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
    announcer.setAttribute('aria-atomic', 'true');
    announcer.className = 'sr-only';
    announcer.textContent = announcement;
    document.body.appendChild(announcer);
    
    setTimeout(() => {
      document.body.removeChild(announcer);
    }, 1000);
    
    return id;
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  };

  const clearAllToasts = () => {
    setToasts([]);
  };

  return {
    toasts,
    addToast,
    removeToast,
    clearAllToasts,
    success: (message: string, options?: { duration?: number; persistent?: boolean }) => 
      addToast('success', message, options),
    error: (message: string, options?: { duration?: number; persistent?: boolean }) => 
      addToast('error', message, options),
    info: (message: string, options?: { duration?: number; persistent?: boolean }) => 
      addToast('info', message, options),
    warning: (message: string, options?: { duration?: number; persistent?: boolean }) => 
      addToast('warning', message, options),
  };
};

export default Toast;
