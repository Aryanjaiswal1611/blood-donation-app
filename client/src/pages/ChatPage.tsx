import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ChatList from '../components/chat/ChatList';
import ChatRoom from '../components/chat/ChatRoom';

const ChatPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const roomIdFromUrl = searchParams.get('room');
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(
    roomIdFromUrl
  );

  const handleSelectRoom = (roomId: string) => {
    setSelectedRoomId(roomId);
    setSearchParams({ room: roomId });
  };

  const handleCloseRoom = () => {
    setSelectedRoomId(null);
    setSearchParams({});
  };

  return (
    <div className="h-screen flex flex-col">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-6 py-4">
        <div className="flex items-center space-x-3">
          <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
          </svg>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Messages
          </h1>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Chat list sidebar - hidden on mobile when room is selected */}
        <div
          className={`w-full md:w-96 border-r border-gray-200 dark:border-gray-700 ${
            selectedRoomId ? 'hidden md:block' : 'block'
          }`}
        >
          <ChatList
            onSelectRoom={handleSelectRoom}
            selectedRoomId={selectedRoomId ?? undefined}
          />
        </div>

        {/* Chat room - shown when room is selected */}
        <div
          className={`flex-1 ${
            selectedRoomId ? 'block' : 'hidden md:flex md:items-center md:justify-center'
          }`}
        >
          {selectedRoomId ? (
            <ChatRoom roomId={selectedRoomId} onClose={handleCloseRoom} />
          ) : (
            <div className="text-center px-4">
              <svg className="w-24 h-24 text-gray-400 dark:text-gray-600 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
                Select a conversation
              </h2>
              <p className="text-gray-600 dark:text-gray-400">
                Choose a chat from the list to start messaging
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChatPage;
