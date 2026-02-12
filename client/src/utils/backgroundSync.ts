interface PendingMessage {
  id: string;
  roomId: string;
  content: string;
  timestamp: number;
}

const PENDING_MESSAGES_KEY = 'pendingMessages';

export const backgroundSync = {
  // Add a message to the pending queue
  addPendingMessage(roomId: string, content: string): string {
    const id = `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const message: PendingMessage = {
      id,
      roomId,
      content,
      timestamp: Date.now(),
    };

    const pending = this.getPendingMessages();
    pending.push(message);
    localStorage.setItem(PENDING_MESSAGES_KEY, JSON.stringify(pending));

    // Register background sync if available
    if (
      'serviceWorker' in navigator &&
      'sync' in ServiceWorkerRegistration.prototype
    ) {
      navigator.serviceWorker.ready.then(registration => {
        // @ts-expect-error - Background Sync API not fully typed
        return registration.sync.register('sync-messages');
      });
    }

    return id;
  },

  // Get all pending messages
  getPendingMessages(): PendingMessage[] {
    const stored = localStorage.getItem(PENDING_MESSAGES_KEY);
    return stored ? JSON.parse(stored) : [];
  },

  // Remove a message from the pending queue
  removePendingMessage(id: string): void {
    const pending = this.getPendingMessages();
    const filtered = pending.filter(msg => msg.id !== id);
    localStorage.setItem(PENDING_MESSAGES_KEY, JSON.stringify(filtered));
  },

  // Clear all pending messages
  clearPendingMessages(): void {
    localStorage.removeItem(PENDING_MESSAGES_KEY);
  },

  // Sync pending messages when online
  async syncPendingMessages(): Promise<void> {
    if (!navigator.onLine) return;

    const pending = this.getPendingMessages();
    if (pending.length === 0) return;

    for (const message of pending) {
      try {
        // Attempt to send the message
        const response = await fetch(
          `/api/chat/rooms/${message.roomId}/messages`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ content: message.content }),
          }
        );

        if (response.ok) {
          this.removePendingMessage(message.id);
        }
      } catch (error) {
        console.error('Failed to sync message:', error);
      }
    }
  },
};

// Listen for online event to sync messages
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    backgroundSync.syncPendingMessages();
  });
}

export default backgroundSync;
