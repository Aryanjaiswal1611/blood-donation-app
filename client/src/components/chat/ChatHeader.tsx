import React from 'react';
import { BloodGroup, UrgencyLevel } from '../../types';

interface ChatHeaderProps {
  participant?: {
    _id: string;
    firstName: string;
    lastName: string;
    role: string;
  };
  bloodRequest?: {
    _id: string;
    bloodGroup: BloodGroup;
    urgencyLevel: UrgencyLevel;
    unitsNeeded: number;
    status: string;
  };
  isOnline: boolean;
  onClose?: () => void;
}

const ChatHeader: React.FC<ChatHeaderProps> = ({
  participant,
  bloodRequest,
  isOnline,
  onClose
}) => {
  const getUrgencyColor = (urgency: UrgencyLevel) => {
    switch (urgency) {
      case 'emergency':
        return 'text-red-600 dark:text-red-400';
      case 'high':
        return 'text-orange-600 dark:text-orange-400';
      case 'medium':
        return 'text-yellow-600 dark:text-yellow-400';
      default:
        return 'text-green-600 dark:text-green-400';
    }
  };

  return (
    <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
      <div className="flex items-center space-x-3">
        <div className="relative">
          <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900 flex items-center justify-center">
            <span className="text-red-600 dark:text-red-400 font-semibold">
              {participant?.firstName?.[0]}
              {participant?.lastName?.[0]}
            </span>
          </div>
          {isOnline && (
            <span
              className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 border-2 border-white dark:border-gray-800 rounded-full"
              aria-label="Online"
            />
          )}
        </div>

        <div>
          <h3 className="font-semibold text-gray-900 dark:text-white">
            {participant?.firstName} {participant?.lastName}
          </h3>
          {bloodRequest && (
            <p className="text-sm text-gray-600 dark:text-gray-400">
              <span className={getUrgencyColor(bloodRequest.urgencyLevel)}>
                {bloodRequest.urgencyLevel.toUpperCase()}
              </span>
              {' • '}
              {bloodRequest.bloodGroup} • {bloodRequest.unitsNeeded} unit
              {bloodRequest.unitsNeeded > 1 ? 's' : ''}
            </p>
          )}
        </div>
      </div>

      {onClose && (
        <button
          onClick={onClose}
          className="p-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
          aria-label="Close chat"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );
};

export default ChatHeader;
