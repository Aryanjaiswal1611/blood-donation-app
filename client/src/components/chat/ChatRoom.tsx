import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Message, ChatRoom as ChatRoomType, TypingIndicator } from '../../types';
import { useSocket } from '../../hooks/useSocket';
import { chatService } from '../../services/chatService';
import { useAuth } from '../../contexts/AuthContext';
import MessageList from './MessageList';
import MessageInput from './MessageInput';
import ChatHeader from './ChatHeader';
import LoadingSpinner from '../common/LoadingSpinner';

interface ChatRoomProps {
  roomId: string;
  onClose?: () => void;
}

const ChatRoom: React.FC<ChatRoomProps> = ({ roomId, onClose }) => {
  const { user, token } = useAuth();
  const [chatRoom, setChatRoom] = useState<ChatRoomType | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [typingUsers, setTypingUsers] = useState<Set<string>>(new Set());
  const [hasMore, setHasMore] = useState(false);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const socket = useSocket({
    token,
    onConnect: () => {
      console.log('Socket connected, joining room:', roomId);
      socket.joinRoom(roomId, chatRoom?.requestId || '');
    },
    onError: (error) => {
      console.error('Socket error:', error);
      setError('Connection error. Please refresh the page.');
    }
  });

  // Load chat room and initial messages
  useEffect(() => {
    const loadChatRoom = async () => {
      try {
        setLoading(true);
        setError(null);

        const [roomData, messageHistory] = await Promise.all([
          chatService.getChatRoom(roomId),
          chatService.getMessageHistory(roomId, 50, 0)
        ]);

        setChatRoom(roomData);
        setMessages(messageHistory.messages);
        setHasMore(messageHistory.hasMore);

        // Join room via socket
        if (socket.isConnected) {
          socket.joinRoom(roomId, roomData.requestId);
        }

        // Mark messages as read
        await chatService.markMessagesAsRead(roomId);
      } catch (err) {
        console.error('Error loading chat room:', err);
        setError('Failed to load chat room');
      } finally {
        setLoading(false);
      }
    };

    loadChatRoom();
  }, [roomId]);

  // Socket event handlers
  useEffect(() => {
    if (!socket.socket) return;

    const handleNewMessage = (message: Message) => {
      setMessages((prev) => [...prev, message]);
      scrollToBottom();

      // Mark as read if not from current user
      if (message.senderId !== user?._id) {
        socket.markMessagesRead(roomId);
      }
    };

    const handleRoomJoined = (data: any) => {
      console.log('Room joined:', data);
    };

    const handleUserTyping = (data: TypingIndicator) => {
      if (data.userId !== user?._id) {
        setTypingUsers((prev) => {
          const newSet = new Set(prev);
          if (data.isTyping) {
            newSet.add(data.userId);
          } else {
            newSet.delete(data.userId);
          }
          return newSet;
        });
      }
    };

    const handleMessagesRead = (data: { userId: string; roomId: string }) => {
      if (data.userId !== user?._id && data.roomId === roomId) {
        setMessages((prev) =>
          prev.map((msg) =>
            msg.senderId === user?._id ? { ...msg, isRead: true } : msg
          )
        );
      }
    };

    socket.on('new-message', handleNewMessage);
    socket.on('room-joined', handleRoomJoined);
    socket.on('user-typing', handleUserTyping);
    socket.on('messages-read', handleMessagesRead);

    return () => {
      socket.off('new-message', handleNewMessage);
      socket.off('room-joined', handleRoomJoined);
      socket.off('user-typing', handleUserTyping);
      socket.off('messages-read', handleMessagesRead);
    };
  }, [socket.socket, roomId, user?._id]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (socket.isConnected) {
        socket.leaveRoom(roomId);
      }
    };
  }, [roomId]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSendMessage = useCallback(
    (content: string) => {
      if (!content.trim() || !socket.isConnected) return;

      const clientMessageId = `${Date.now()}-${Math.random()}`;
      socket.sendMessage(roomId, content.trim(), 'text', clientMessageId);

      // Optimistically add message to UI
      const optimisticMessage: Message = {
        _id: clientMessageId,
        roomId,
        senderId: user!._id,
        sender: {
          _id: user!._id,
          firstName: user!.firstName,
          lastName: user!.lastName,
          role: user!.role
        },
        content: content.trim(),
        messageType: 'text',
        isRead: false,
        timestamp: new Date().toISOString(),
        deliveryStatus: 'sent',
        clientMessageId
      };

      setMessages((prev) => [...prev, optimisticMessage]);
      scrollToBottom();
    },
    [socket, roomId, user]
  );

  const handleTyping = useCallback(
    (isTyping: boolean) => {
      if (!socket.isConnected) return;

      socket.sendTyping(roomId, isTyping);

      // Clear existing timeout
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }

      // Auto-stop typing after 3 seconds
      if (isTyping) {
        typingTimeoutRef.current = setTimeout(() => {
          socket.sendTyping(roomId, false);
        }, 3000);
      }
    },
    [socket, roomId]
  );

  const loadMoreMessages = async () => {
    if (!hasMore || loading) return;

    try {
      const messageHistory = await chatService.getMessageHistory(
        roomId,
        50,
        messages.length
      );

      setMessages((prev) => [...messageHistory.messages, ...prev]);
      setHasMore(messageHistory.hasMore);
    } catch (err) {
      console.error('Error loading more messages:', err);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <LoadingSpinner />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <p className="text-red-600 dark:text-red-400 mb-4">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
          >
            Reload Page
          </button>
        </div>
      </div>
    );
  }

  if (!chatRoom) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-gray-600 dark:text-gray-400">Chat room not found</p>
      </div>
    );
  }

  const otherParticipant =
    user?.role === 'donor'
      ? chatRoom.participants?.seeker
      : chatRoom.participants?.donor;

  return (
    <div className="flex flex-col h-full bg-white dark:bg-gray-800">
      <ChatHeader
        participant={otherParticipant}
        bloodRequest={chatRoom.bloodRequest}
        isOnline={socket.isConnected}
        onClose={onClose}
      />

      <MessageList
        messages={messages}
        currentUserId={user!._id}
        typingUsers={typingUsers}
        hasMore={hasMore}
        onLoadMore={loadMoreMessages}
        messagesEndRef={messagesEndRef}
      />

      <MessageInput
        onSendMessage={handleSendMessage}
        onTyping={handleTyping}
        disabled={!socket.isConnected}
      />

      {!socket.isConnected && (
        <div className="absolute top-0 left-0 right-0 bg-yellow-500 text-white text-center py-2 text-sm">
          Reconnecting...
        </div>
      )}
    </div>
  );
};

export default ChatRoom;
