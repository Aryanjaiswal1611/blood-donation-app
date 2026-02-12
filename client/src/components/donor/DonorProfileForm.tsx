import { useState } from 'react';
import { motion } from 'framer-motion';
import { BloodGroup } from '../../types';
import { UpdateDonorProfileData } from '../../services/donorService';

interface DonorProfileFormProps {
  initialData?: UpdateDonorProfileData;
  onSubmit: (data: UpdateDonorProfileData) => Promise<void>;
  isLoading?: boolean;
}

const bloodGroups: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const timeSlots = ['morning', 'afternoon', 'evening', 'night', 'anytime'];

const DonorProfileForm = ({ initialData, onSubmit, isLoading }: DonorProfileFormProps) => {
  const [formData, setFormData] = useState<UpdateDonorProfileData>({
    bloodGroup: initialData?.bloodGroup || 'O+',
    maxDistance: initialData?.maxDistance || 25,
    emergencyOnly: initialData?.emergencyOnly || false,
    preferredTimes: initialData?.preferredTimes || ['anytime'],
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit(formData);
  };

  const togglePreferredTime = (time: string) => {
    const current = formData.preferredTimes || [];
    if (current.includes(time)) {
      setFormData({
        ...formData,
        preferredTimes: current.filter(t => t !== time),
      });
    } else {
      setFormData({
        ...formData,
        preferredTimes: [...current, time],
      });
    }
  };

  return (
    <motion.form
      onSubmit={handleSubmit}
      className="space-y-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
    >
      {/* Blood Group */}
      <div>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          Blood Group *
        </label>
        <select
          value={formData.bloodGroup}
          onChange={e => setFormData({ ...formData, bloodGroup: e.target.value as BloodGroup })}
          className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white"
          required
        >
          {bloodGroups.map(group => (
            <option key={group} value={group}>
              {group}
            </option>
          ))}
        </select>
      </div>

      {/* Max Distance */}
      <div>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          Maximum Distance (km): {formData.maxDistance}
        </label>
        <input
          type="range"
          min="1"
          max="100"
          value={formData.maxDistance}
          onChange={e => setFormData({ ...formData, maxDistance: parseInt(e.target.value) })}
          className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer dark:bg-gray-700"
        />
        <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mt-1">
          <span>1 km</span>
          <span>100 km</span>
        </div>
      </div>

      {/* Emergency Only */}
      <div className="flex items-center">
        <input
          type="checkbox"
          id="emergencyOnly"
          checked={formData.emergencyOnly}
          onChange={e => setFormData({ ...formData, emergencyOnly: e.target.checked })}
          className="w-4 h-4 text-primary-600 bg-gray-100 border-gray-300 rounded focus:ring-primary-500 dark:bg-gray-700 dark:border-gray-600"
        />
        <label htmlFor="emergencyOnly" className="ml-2 text-sm font-medium text-gray-700 dark:text-gray-300">
          Only notify me for emergency requests
        </label>
      </div>

      {/* Preferred Times */}
      <div>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          Preferred Times
        </label>
        <div className="flex flex-wrap gap-2">
          {timeSlots.map(time => (
            <button
              key={time}
              type="button"
              onClick={() => togglePreferredTime(time)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                formData.preferredTimes?.includes(time)
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
              }`}
            >
              {time.charAt(0).toUpperCase() + time.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Submit Button */}
      <button
        type="submit"
        disabled={isLoading}
        className="w-full bg-primary-600 text-white py-3 rounded-lg font-medium hover:bg-primary-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isLoading ? 'Saving...' : 'Save Profile'}
      </button>
    </motion.form>
  );
};

export default DonorProfileForm;
