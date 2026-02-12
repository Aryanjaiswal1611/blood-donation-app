import React from 'react';
import { createRoot } from 'react-dom/client';
import Toast, { ToastType } from '../components/common/Toast';

let toastContainer: HTMLElement | null = null;
let toastRoot: any = null;

const getToastContainer = () => {
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.id = 'toast-container';
    toastContainer.className = 'fixed top-4 right-4 z-50 flex flex-col gap-2 pointer-events-none';
    document.body.appendChild(toastContainer);
    toastRoot = createRoot(toastContainer);
  }
  return { container: toastContainer, root: toastRoot };
};

export const showToast = (message: string, type: ToastType = 'info', duration: number = 5000) => {
  const { root } = getToastContainer();
  const id = `toast-${Date.now()}-${Math.random()}`;
  
  const toast = {
    id,
    type,
    message,
    duration,
  };

  const handleClose = (toastId: string) => {
    // Remove the toast after animation
    setTimeout(() => {
      if (toastContainer && toastContainer.children.length === 0) {
        document.body.removeChild(toastContainer);
        toastContainer = null;
        toastRoot = null;
      }
    }, 300);
  };

  root.render(
    <div className="pointer-events-auto">
      <Toast toast={toast} onClose={handleClose} />
    </div>
  );

  // Auto-remove after duration
  setTimeout(() => {
    handleClose(id);
  }, duration);
};

export const toast = {
  success: (message: string, duration?: number) => showToast(message, 'success', duration),
  error: (message: string, duration?: number) => showToast(message, 'error', duration),
  info: (message: string, duration?: number) => showToast(message, 'info', duration),
  warning: (message: string, duration?: number) => showToast(message, 'warning', duration),
};