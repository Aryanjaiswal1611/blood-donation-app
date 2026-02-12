import React, { useState, useEffect } from 'react';
import { ChatRoom } from '../../types';
import { chatService } from '../../services/chatService';
import LoadingSpinner from '../common/LoadingSpinner';

interface ChatListProps {
  onSelectRoom: (roomId: string) => void;
  selectedRoomId?: string;
}

const ChatList: React.FC<ChatListProps> = ({ onSelectRoom, selectedRoomId }) => {
  const [chatRooms, setChatRooms] = useState<ChatRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'active' | 'archived' | 'all'>('active');

  useEffect(() => {
    loadChatRooms();
  }, [filter]);

  const loadChatRooms = async () => {
    try {
      setLoading(true);
      setError(null);
      const rooms = await chatService.getChatRooms(filter);
      setChatRooms(rooms);
    } catch (err) {
      console.error('Error loading chat rooms:', err);
      setError('Failed to load chat rooms');
    } finally {
      setLoading(false);
    }
  };

  const formatLastActivity = (date: string) => {
    const now = new Date();
    const activityDate = new Date(date);
    const diffMs = now.getTime() - activityDate.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return activityDate.toLocaleDateString();
  };

  const getUrgencyColor = (urgency: string) => {
    switch (urgency) {
      case 'emergency':
        return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
      case 'high':
        return 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200';
      case 'medium':
        return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
      default:
        return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-8">
        <p className="text-red-600 dark:text-red-400 mb-4">{error}</p>
        <button
          onClick={loadChatRooms}
          className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Filter tabs */}
      <div className="flex border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
        <button
          onClick={() => setFilter('active')}
          className={`flex-1 px-4 py-3 text-sm font-medium ${
            filter === 'active'
              ? 'text-red-600 border-b-2 border-red-600'
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          Active
        </button>
        <button
          onClick={() => setFilter('archived')}
          className={`flex-1 px-4 py-3 text-sm font-medium ${
            filter === 'archived'
              ? 'text-red-600 border-b-2 border-red-600'
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          Archived
        </button>
        <button
          onClick={() => setFilter('all')}
          className={`flex-1 px-4 py-3 text-sm font-medium ${
            filter === 'all'
              ? 'text-red-600 border-b-2 border-red-600'
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          All
        </button>
      </div>

      {/* Chat room list */}
      <div className="flex-1 overflow-y-auto">
        {chatRooms.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-4">
            <svg className="w-16 h-16 text-gray-400 dark:text-gray-600 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
            <p className="text-gray-600 dark:text-gray-400 mb-2">
              No {filter !== 'all' && filter} chat rooms
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-500">
              Start a conversation by contacting a donor or responding to a request
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-gray-700">
            {chatRooms.map((room) => {
              const otherParticipant =
                room.participants?.donor || room.participants?.seeker;
              const isSelected = room._id === selectedRoomId;

              return (
                <button
                  key={room._id}
                  onClick={() => onSelectRoom(room._id)}
                  className={`w-full px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors ${
                    isSelected ? 'bg-red-50 dark:bg-red-900/20' : ''
                  }`}
                >
                  <div className="flex items-start space-x-3">
                    <div className="relative flex-shrink-0">
                      <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900 flex items-center justify-center">
                        <span className="text-red-600 dark:text-red-400 font-semibold">
                          {otherParticipant?.firstName?.[0]}
                          {otherParticipant?.lastName?.[0]}
                        </span>
                      </div>
                      {room.unreadCount && room.unreadCount > 0 && (
                        <div className="absolute -top-1 -right-1 w-5 h-5 bg-red-600 text-white text-xs rounded-full flex items-center justify-center">
                          {room.unreadCount > 9 ? '9+' : room.unreadCount}
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <h4 className="font-semibold text-gray-900 dark:text-white truncate">
                          {otherParticipant?.firstName}{' '}
                          {otherParticipant?.lastName}
                        </h4>
                        <span className="text-xs text-gray-500 dark:text-gray-400 ml-2">
                          {formatLastActivity(room.lastActivity)}
                        </span>
                      </div>

                      {room.bloodRequest && (
                        <div className="flex items-center space-x-2 mb-1">
                          <span
                            className={`px-2 py-0.5 text-xs font-medium rounded ${getUrgencyColor(
                              room.bloodRequest.urgencyLevel
                            )}`}
                          >
                            {room.bloodRequest.urgencyLevel.toUpperCase()}
                          </span>
                          <span className="text-sm text-gray-600 dark:text-gray-400">
                            {room.bloodRequest.bloodGroup} •{' '}
                            {room.bloodRequest.unitsNeeded} unit
                            {room.bloodRequest.unitsNeeded > 1 ? 's' : ''}
                          </span>
                        </div>
                      )}

                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {room.status === 'archived' ? 'Archived' : 'Active'}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatList;
