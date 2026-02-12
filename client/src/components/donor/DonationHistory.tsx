import { motion } from 'framer-motion';
import { DonationHistoryData } from '../../services/donorService';

interface DonationHistoryProps {
  history: DonationHistoryData;
}

const DonationHistory = ({ history }: DonationHistoryProps) => {
  const { donationCount, lastDonationDate, daysSinceLastDonation, isEligible } = history;

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'Never';
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const getEligibilityMessage = () => {
    if (isEligible) {
      return {
        text: 'You are eligible to donate!',
        color: 'text-green-600 dark:text-green-400',
        bgColor: 'bg-green-50 dark:bg-green-900/20',
      };
    }

    const daysRemaining = 56 - daysSinceLastDonation;
    return {
      text: `You can donate again in ${daysRemaining} days`,
      color: 'text-orange-600 dark:text-orange-400',
      bgColor: 'bg-orange-50 dark:bg-orange-900/20',
    };
  };

  const eligibility = getEligibilityMessage();
  const progressPercentage = Math.min((daysSinceLastDonation / 56) * 100, 100);

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
      <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-6">
        Donation History
      </h3>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <motion.div
          className="bg-primary-50 dark:bg-primary-900/20 rounded-lg p-4"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">Total Donations</p>
          <p className="text-3xl font-bold text-primary-600 dark:text-primary-400">
            {donationCount}
          </p>
        </motion.div>

        <motion.div
          className="bg-secondary-50 dark:bg-secondary-900/20 rounded-lg p-4"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">Last Donation</p>
          <p className="text-lg font-semibold text-gray-900 dark:text-white">
            {formatDate(lastDonationDate)}
          </p>
        </motion.div>

        <motion.div
          className="bg-accent-50 dark:bg-accent-900/20 rounded-lg p-4"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">Days Since Last</p>
          <p className="text-3xl font-bold text-accent-600 dark:text-accent-400">
            {daysSinceLastDonation === Infinity ? '∞' : daysSinceLastDonation}
          </p>
        </motion.div>
      </div>

      {/* Eligibility Status */}
      <motion.div
        className={`${eligibility.bgColor} rounded-lg p-4 mb-4`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
      >
        <div className="flex items-center justify-between mb-2">
          <p className={`font-semibold ${eligibility.color}`}>{eligibility.text}</p>
          <span className={`text-sm ${eligibility.color}`}>
            {Math.round(progressPercentage)}%
          </span>
        </div>
        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
          <motion.div
            className="bg-primary-600 h-2 rounded-full"
            initial={{ width: 0 }}
            animate={{ width: `${progressPercentage}%` }}
            transition={{ duration: 1, ease: 'easeOut' }}
          />
        </div>
      </motion.div>

      {/* Info Box */}
      <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4">
        <p className="text-sm text-blue-800 dark:text-blue-200">
          ℹ️ The standard waiting period between whole blood donations is 56 days (8 weeks).
          This ensures your body has enough time to replenish red blood cells.
        </p>
      </div>
    </div>
  );
};

export default DonationHistory;
