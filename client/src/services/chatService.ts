import api from '../config/api';
import { ChatRoom, Message } from '../types';

export interface MessageHistory {
  messages: Message[];
  hasMore: boolean;
  totalCount: number;
}

export const chatService = {
  /**
   * Get all chat rooms for the authenticated user
   */
  async getChatRooms(status: 'active' | 'archived' | 'all' = 'active'): Promise<ChatRoom[]> {
    const response = await api.get(`/chat/rooms?status=${status}`);
    return response.data.data.chatRooms;
  },

  /**
   * Get a specific chat room
   */
  async getChatRoom(roomId: string): Promise<ChatRoom> {
    const response = await api.get(`/chat/rooms/${roomId}`);
    return response.data.data.chatRoom;
  },

  /**
   * Get message history for a chat room
   */
  async getMessageHistory(
    roomId: string,
    limit: number = 50,
    offset: number = 0
  ): Promise<MessageHistory> {
    const response = await api.get(`/chat/rooms/${roomId}/messages`, {
      params: { limit, offset }
    });
    return response.data.data;
  },

  /**
   * Send a message in a chat room (via REST API as fallback)
   */
  async sendMessage(
    roomId: string,
    content: string,
    messageType: 'text' | 'system' | 'request_update' = 'text'
  ): Promise<Message> {
    const response = await api.post(`/chat/rooms/${roomId}/messages`, {
      content,
      messageType
    });
    return response.data.data.message;
  },

  /**
   * Mark messages as read in a chat room
   */
  async markMessagesAsRead(roomId: string): Promise<number> {
    const response = await api.put(`/chat/rooms/${roomId}/read`);
    return response.data.data.markedCount;
  },

  /**
   * Archive a chat room
   */
  async archiveChatRoom(roomId: string): Promise<void> {
    await api.put(`/chat/rooms/${roomId}/archive`);
  },

  /**
   * Create a new chat room
   */
  async createChatRoom(requestId: string, donorId: string): Promise<ChatRoom> {
    const response = await api.post('/chat/rooms', {
      requestId,
      donorId
    });
    return response.data.data.chatRoom;
  }
};
