import { useState } from 'react';
import { motion } from 'framer-motion';
import { UpdateLocationData } from '../../services/donorService';

interface LocationSettingsProps {
  initialLocation?: {
    city: string;
    state: string;
    country: string;
    coordinates?: [number, number];
  } | undefined;
  onUpdate: (data: UpdateLocationData) => Promise<void>;
  isLoading?: boolean;
}

const LocationSettings = ({ initialLocation, onUpdate, isLoading }: LocationSettingsProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState<UpdateLocationData>({
    city: initialLocation?.city || '',
    state: initialLocation?.state || '',
    country: initialLocation?.country || '',
    coordinates: initialLocation?.coordinates || [0, 0],
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdate(formData);
    setIsEditing(false);
  };

  const handleGetCurrentLocation = () => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        position => {
          setFormData({
            ...formData,
            coordinates: [position.coords.longitude, position.coords.latitude],
          });
        },
        error => {
          console.error('Error getting location:', error);
          alert('Unable to get your current location. Please enter manually.');
        }
      );
    } else {
      alert('Geolocation is not supported by your browser.');
    }
  };

  if (!isEditing) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xl font-semibold text-gray-900 dark:text-white">Location</h3>
          <button
            onClick={() => setIsEditing(true)}
            className="text-primary-600 hover:text-primary-700 dark:text-primary-400 font-medium text-sm"
          >
            Edit
          </button>
        </div>
        <div className="space-y-2">
          <p className="text-gray-700 dark:text-gray-300">
            <span className="font-medium">City:</span> {initialLocation?.city || 'Not set'}
          </p>
          <p className="text-gray-700 dark:text-gray-300">
            <span className="font-medium">State:</span> {initialLocation?.state || 'Not set'}
          </p>
          <p className="text-gray-700 dark:text-gray-300">
            <span className="font-medium">Country:</span> {initialLocation?.country || 'Not set'}
          </p>
          {initialLocation?.coordinates && (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Coordinates: {initialLocation.coordinates[1].toFixed(4)}, {initialLocation.coordinates[0].toFixed(4)}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <motion.div
      className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
        Update Location
      </h3>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            City *
          </label>
          <input
            type="text"
            value={formData.city}
            onChange={e => setFormData({ ...formData, city: e.target.value })}
            className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            State *
          </label>
          <input
            type="text"
            value={formData.state}
            onChange={e => setFormData({ ...formData, state: e.target.value })}
            className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Country *
          </label>
          <input
            type="text"
            value={formData.country}
            onChange={e => setFormData({ ...formData, country: e.target.value })}
            className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Coordinates
          </label>
          <div className="flex gap-2">
            <input
              type="number"
              step="any"
              placeholder="Longitude"
              value={formData.coordinates[0]}
              onChange={e =>
                setFormData({
                  ...formData,
                  coordinates: [parseFloat(e.target.value), formData.coordinates[1]],
                })
              }
              className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white"
            />
            <input
              type="number"
              step="any"
              placeholder="Latitude"
              value={formData.coordinates[1]}
              onChange={e =>
                setFormData({
                  ...formData,
                  coordinates: [formData.coordinates[0], parseFloat(e.target.value)],
                })
              }
              className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white"
            />
          </div>
          <button
            type="button"
            onClick={handleGetCurrentLocation}
            className="mt-2 text-sm text-primary-600 hover:text-primary-700 dark:text-primary-400"
          >
            📍 Use my current location
          </button>
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={isLoading}
            className="flex-1 bg-primary-600 text-white py-2 rounded-lg font-medium hover:bg-primary-700 transition-colors disabled:opacity-50"
          >
            {isLoading ? 'Saving...' : 'Save'}
          </button>
          <button
            type="button"
            onClick={() => setIsEditing(false)}
            className="flex-1 bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300 py-2 rounded-lg font-medium hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
          >
            Cancel
          </button>
        </div>
      </form>
    </motion.div>
  );
};

export default LocationSettings;
