import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, AlertTriangle, Send, Upload } from 'lucide-react';
import LoadingSpinner from './LoadingSpinner';
import { useToasts } from './Toast';

interface AbuseReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  reportedUserId: string;
  reportedUserName: string;
  chatRoomId?: string;
  messageId?: string;
}

interface AbuseReportData {
  reportedUserId: string;
  type: 'harassment' | 'spam' | 'inappropriate_content' | 'fake_profile' | 'other';
  description: string;
  evidence?: {
    messageId?: string;
    chatRoomId?: string;
    screenshots?: string[];
    additionalInfo?: string;
  };
}

const AbuseReportModal: React.FC<AbuseReportModalProps> = ({
  isOpen,
  onClose,
  reportedUserId,
  reportedUserName,
  chatRoomId,
  messageId,
}) => {
  const { success: showSuccess, error: showError } = useToasts();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState<AbuseReportData>({
    reportedUserId,
    type: 'harassment',
    description: '',
    evidence: {
      messageId,
      chatRoomId,
      screenshots: [],
      additionalInfo: '',
    },
  });

  const reportTypes = [
    { value: 'harassment', label: 'Harassment or Bullying', description: 'Threatening, intimidating, or abusive behavior' },
    { value: 'spam', label: 'Spam or Unwanted Messages', description: 'Repetitive or irrelevant messages' },
    { value: 'inappropriate_content', label: 'Inappropriate Content', description: 'Sexual, violent, or offensive content' },
    { value: 'fake_profile', label: 'Fake Profile', description: 'Impersonation or false information' },
    { value: 'other', label: 'Other', description: 'Other violations of community guidelines' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.description.trim()) {
      showError('Please provide a description of the issue');
      return;
    }

    try {
      setLoading(true);
      const token = localStorage.getItem('accessToken');
      if (!token) throw new Error('No access token found');

      const response = await fetch('/api/abuse-reports', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to submit report');
      }

      const data = await response.json();
      showSuccess(data.message);
      onClose();
      
      // Reset form
      setFormData({
        reportedUserId,
        type: 'harassment',
        description: '',
        evidence: {
          messageId,
          chatRoomId,
          screenshots: [],
          additionalInfo: '',
        },
      });
    } catch (err) {
      console.error('Error submitting abuse report:', err);
      showError(err instanceof Error ? err.message : 'Failed to submit report');
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (field: keyof AbuseReportData, value: any) => {
    setFormData(prev => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleEvidenceChange = (field: string, value: any) => {
    setFormData(prev => ({
      ...prev,
      evidence: {
        ...prev.evidence,
        [field]: value,
      },
    }));
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="w-full max-w-2xl bg-white dark:bg-gray-800 rounded-lg shadow-xl max-h-[90vh] overflow-y-auto"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center space-x-3">
              <AlertTriangle className="h-6 w-6 text-red-500" />
              <div>
                <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                  Report User
                </h2>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Report {reportedUserName} for violating community guidelines
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
            >
              <X className="h-6 w-6" />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            {/* Report Type */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
                What type of issue are you reporting?
              </label>
              <div className="space-y-3">
                {reportTypes.map((type) => (
                  <label
                    key={type.value}
                    className="flex items-start space-x-3 p-3 border border-gray-200 dark:border-gray-600 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700"
                  >
                    <input
                      type="radio"
                      name="reportType"
                      value={type.value}
                      checked={formData.type === type.value}
                      onChange={(e) => handleInputChange('type', e.target.value as any)}
                      className="mt-1 text-red-600 focus:ring-red-500"
                    />
                    <div>
                      <div className="font-medium text-gray-900 dark:text-white">
                        {type.label}
                      </div>
                      <div className="text-sm text-gray-600 dark:text-gray-400">
                        {type.description}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Please describe the issue in detail *
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => handleInputChange('description', e.target.value)}
                rows={4}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 focus:border-transparent resize-none"
                placeholder="Provide specific details about what happened, when it occurred, and any other relevant information..."
                required
              />
              <div className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                {formData.description.length}/1000 characters
              </div>
            </div>

            {/* Additional Evidence */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Additional Information (Optional)
              </label>
              <textarea
                value={formData.evidence?.additionalInfo || ''}
                onChange={(e) => handleEvidenceChange('additionalInfo', e.target.value)}
                rows={2}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 focus:border-transparent resize-none"
                placeholder="Any additional context or information that might be helpful..."
              />
            </div>

            {/* Context Information */}
            {(chatRoomId || messageId) && (
              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                <h4 className="font-medium text-blue-900 dark:text-blue-100 mb-2">
                  Context Information
                </h4>
                <div className="text-sm text-blue-800 dark:text-blue-200 space-y-1">
                  {chatRoomId && (
                    <div>Chat Room ID: {chatRoomId}</div>
                  )}
                  {messageId && (
                    <div>Message ID: {messageId}</div>
                  )}
                  <div className="mt-2 text-xs">
                    This information will help our moderation team investigate the issue.
                  </div>
                </div>
              </div>
            )}

            {/* Warning */}
            <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
              <div className="flex items-start space-x-3">
                <AlertTriangle className="h-5 w-5 text-yellow-600 dark:text-yellow-400 mt-0.5" />
                <div className="text-sm text-yellow-800 dark:text-yellow-200">
                  <p className="font-medium mb-1">Important:</p>
                  <ul className="list-disc list-inside space-y-1">
                    <li>False reports may result in action against your account</li>
                    <li>Our team will review this report within 24 hours</li>
                    <li>You'll receive updates on the status of your report</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end space-x-4 pt-4 border-t border-gray-200 dark:border-gray-700">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || !formData.description.trim()}
                className="flex items-center space-x-2 px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <LoadingSpinner size="sm" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>{loading ? 'Submitting...' : 'Submit Report'}</span>
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default AbuseReportModal;