import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { Message, TypingIndicator } from '../types';

const SOCKET_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

interface UseSocketOptions {
  token: string | null;
  onConnect?: () => void;
  onDisconnect?: () => void;
  onError?: (error: Error) => void;
}

interface SocketEvents {
  onNewMessage?: (message: Message) => void;
  onMessageSent?: (data: any) => void;
  onMessageError?: (error: any) => void;
  onRoomJoined?: (data: any) => void;
  onUserOnline?: (data: { userId: string; userRole: string }) => void;
  onUserOffline?: (data: { userId: string; userRole: string }) => void;
  onUserTyping?: (data: TypingIndicator) => void;
  onMessagesRead?: (data: { userId: string; roomId: string; readCount: number }) => void;
}

export const useSocket = (options: UseSocketOptions) => {
  const { token, onConnect, onDisconnect, onError } = options;
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      return;
    }

    // Initialize socket connection
    const socket = io(SOCKET_URL, {
      auth: {
        token
      },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000
    });

    socketRef.current = socket;

    // Connection event handlers
    socket.on('connect', () => {
      console.log('✅ Socket connected');
      setIsConnected(true);
      setConnectionError(null);
      onConnect?.();
    });

    socket.on('disconnect', (reason) => {
      console.log('❌ Socket disconnected:', reason);
      setIsConnected(false);
      onDisconnect?.();
    });

    socket.on('connect_error', (error) => {
      console.error('Socket connection error:', error);
      setConnectionError(error.message);
      onError?.(error);
    });

    socket.on('connection-established', (data) => {
      console.log('🔗 Connection established:', data);
    });

    socket.on('session-replaced', (data) => {
      console.warn('⚠️ Session replaced:', data.message);
      setConnectionError(data.message);
    });

    // Cleanup on unmount
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, onConnect, onDisconnect, onError]);

  // Join a chat room
  const joinRoom = useCallback((roomId: string, requestId: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('join-room', { roomId, requestId });
    }
  }, []);

  // Leave a chat room
  const leaveRoom = useCallback((roomId: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('leave-room', { roomId });
    }
  }, []);

  // Send a message
  const sendMessage = useCallback((
    roomId: string,
    content: string,
    messageType: 'text' | 'system' | 'request_update' = 'text',
    clientMessageId?: string
  ) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('send-message', {
        roomId,
        content,
        messageType,
        clientMessageId
      });
    }
  }, []);

  // Send typing indicator
  const sendTyping = useCallback((roomId: string, isTyping: boolean) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('typing', { roomId, isTyping });
    }
  }, []);

  // Mark messages as read
  const markMessagesRead = useCallback((roomId: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('mark-messages-read', { roomId });
    }
  }, []);

  // Get message history
  const getMessageHistory = useCallback((
    roomId: string,
    limit: number = 50,
    offset: number = 0
  ) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('get-message-history', { roomId, limit, offset });
    }
  }, []);

  // Subscribe to socket events
  const on = useCallback((event: string, handler: (...args: any[]) => void) => {
    if (socketRef.current) {
      socketRef.current.on(event, handler);
    }
  }, []);

  // Unsubscribe from socket events
  const off = useCallback((event: string, handler?: (...args: any[]) => void) => {
    if (socketRef.current) {
      if (handler) {
        socketRef.current.off(event, handler);
      } else {
        socketRef.current.off(event);
      }
    }
  }, []);

  return {
    socket: socketRef.current,
    isConnected,
    connectionError,
    joinRoom,
    leaveRoom,
    sendMessage,
    sendTyping,
    markMessagesRead,
    getMessageHistory,
    on,
    off
  };
};
