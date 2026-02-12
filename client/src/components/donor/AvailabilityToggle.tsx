import { motion } from 'framer-motion';

interface AvailabilityToggleProps {
  isAvailable: boolean;
  onToggle: (isAvailable: boolean) => Promise<void>;
  isLoading?: boolean;
}

const AvailabilityToggle = ({ isAvailable, onToggle, isLoading }: AvailabilityToggleProps) => {
  const handleToggle = async () => {
    if (!isLoading) {
      await onToggle(!isAvailable);
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-1">
            Availability Status
          </h3>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            {isAvailable
              ? 'You are currently available for donation requests'
              : 'You are currently unavailable for donation requests'}
          </p>
        </div>
        <button
          onClick={handleToggle}
          disabled={isLoading}
          className="relative inline-flex items-center h-8 w-16 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 disabled:opacity-50"
          style={{
            backgroundColor: isAvailable ? '#10b981' : '#6b7280',
          }}
        >
          <motion.span
            className="inline-block h-6 w-6 transform rounded-full bg-white shadow-lg"
            animate={{
              x: isAvailable ? 36 : 4,
            }}
            transition={{ type: 'spring', stiffness: 500, damping: 30 }}
          />
        </button>
      </div>
      {!isAvailable && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="mt-4 p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg"
        >
          <p className="text-sm text-yellow-800 dark:text-yellow-200">
            ⚠️ While unavailable, you won't receive any donation requests or notifications.
          </p>
        </motion.div>
      )}
    </div>
  );
};

export default AvailabilityToggle;
