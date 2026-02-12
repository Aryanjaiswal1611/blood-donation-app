import { motion } from 'framer-motion';

interface PrivacySettingsProps {
  maxDistance: number;
  emergencyOnly: boolean;
  onUpdate: (data: { maxDistance?: number; emergencyOnly?: boolean }) => Promise<void>;
}

const PrivacySettings = ({ maxDistance, emergencyOnly, onUpdate }: PrivacySettingsProps) => {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
      <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-6">
        Privacy & Preferences
      </h3>

      <div className="space-y-6">
        {/* Visibility Radius */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Visibility Radius
            </label>
            <span className="text-sm font-semibold text-primary-600 dark:text-primary-400">
              {maxDistance} km
            </span>
          </div>
          <input
            type="range"
            min="1"
            max="100"
            value={maxDistance}
            onChange={e => onUpdate({ maxDistance: parseInt(e.target.value) })}
            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer dark:bg-gray-700"
          />
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
            Only seekers within this radius can see your profile in search results
          </p>
        </div>

        {/* Emergency Only Mode */}
        <motion.div
          className="border border-gray-200 dark:border-gray-700 rounded-lg p-4"
          whileHover={{ scale: 1.01 }}
        >
          <div className="flex items-start">
            <input
              type="checkbox"
              id="emergencyOnly"
              checked={emergencyOnly}
              onChange={e => onUpdate({ emergencyOnly: e.target.checked })}
              className="mt-1 w-4 h-4 text-primary-600 bg-gray-100 border-gray-300 rounded focus:ring-primary-500 dark:bg-gray-700 dark:border-gray-600"
            />
            <div className="ml-3">
              <label
                htmlFor="emergencyOnly"
                className="font-medium text-gray-900 dark:text-white cursor-pointer"
              >
                Emergency Requests Only
              </label>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                Only receive notifications for urgent, life-threatening situations
              </p>
            </div>
          </div>
        </motion.div>

        {/* Privacy Information */}
        <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4">
          <h4 className="font-medium text-blue-900 dark:text-blue-200 mb-2">
            🔒 Your Privacy Matters
          </h4>
          <ul className="text-sm text-blue-800 dark:text-blue-300 space-y-1">
            <li>• Your exact location is never shared with seekers</li>
            <li>• Only approximate distance is shown in search results</li>
            <li>• You control who can contact you through visibility settings</li>
            <li>• All communications are encrypted end-to-end</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default PrivacySettings;
