// Toast notification utility
export const showToast = {
  success(message: string) {
    // For now, use browser alert - in production, use a toast library like react-hot-toast
    console.log('✅ Success:', message);
    if (typeof window !== 'undefined') {
      // Simple implementation - can be replaced with a proper toast library
      const event = new CustomEvent('show-toast', {
        detail: { type: 'success', message },
      });
      window.dispatchEvent(event);
    }
  },

  error(message: string) {
    console.error('❌ Error:', message);
    if (typeof window !== 'undefined') {
      const event = new CustomEvent('show-toast', {
        detail: { type: 'error', message },
      });
      window.dispatchEvent(event);
    }
  },

  info(message: string) {
    console.log('ℹ️ Info:', message);
    if (typeof window !== 'undefined') {
      const event = new CustomEvent('show-toast', {
        detail: { type: 'info', message },
      });
      window.dispatchEvent(event);
    }
  },

  warning(message: string) {
    console.warn('⚠️ Warning:', message);
    if (typeof window !== 'undefined') {
      const event = new CustomEvent('show-toast', {
        detail: { type: 'warning', message },
      });
      window.dispatchEvent(event);
    }
  },
};

export const notificationUtils = {
  // Check if notifications are supported
  isSupported(): boolean {
    return 'Notification' in window && 'serviceWorker' in navigator;
  },

  // Get current permission status
  getPermission(): NotificationPermission {
    return this.isSupported() ? Notification.permission : 'denied';
  },

  // Request notification permission
  async requestPermission(): Promise<NotificationPermission> {
    if (!this.isSupported()) {
      return 'denied';
    }

    if (Notification.permission === 'granted') {
      return 'granted';
    }

    if (Notification.permission !== 'denied') {
      const permission = await Notification.requestPermission();
      return permission;
    }

    return Notification.permission;
  },

  // Show a notification
  async showNotification(
    title: string,
    options?: NotificationOptions
  ): Promise<void> {
    if (!this.isSupported() || Notification.permission !== 'granted') {
      return;
    }

    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification(title, {
        icon: '/icon-192x192.png',
        badge: '/icon-192x192.png',
        ...options,
      });
    } else {
      new Notification(title, options);
    }
  },

  // Show a blood request notification
  async showBloodRequestNotification(
    bloodGroup: string,
    location: string,
    urgency: string
  ): Promise<void> {
    await this.showNotification('New Blood Request', {
      body: `${bloodGroup} blood needed in ${location}`,
      tag: 'blood-request',
      requireInteraction: urgency === 'emergency',
      data: { type: 'blood-request', bloodGroup, location, urgency },
    });
  },

  // Show a message notification
  async showMessageNotification(
    senderName: string,
    message: string
  ): Promise<void> {
    await this.showNotification(`New message from ${senderName}`, {
      body: message,
      tag: 'chat-message',
      data: { type: 'message', senderName },
    });
  },
};

export default notificationUtils;
