import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../../contexts/AuthContext';
import { donorService } from '../../services/donorService';
import { DonorProfile } from '../../types';
import { DonationHistoryData, UpdateDonorProfileData } from '../../services/donorService';
import DonorProfileForm from '../../components/donor/DonorProfileForm';
import AvailabilityToggle from '../../components/donor/AvailabilityToggle';
import DonationHistory from '../../components/donor/DonationHistory';
import LocationSettings from '../../components/donor/LocationSettings';
import PrivacySettings from '../../components/donor/PrivacySettings';
import LoadingSpinner from '../../components/common/LoadingSpinner';

type TabType = 'overview' | 'profile' | 'settings';

const DonorDashboard = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [profile, setProfile] = useState<DonorProfile | null>(null);
  const [history, setHistory] = useState<DonationHistoryData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadDonorData();
  }, []);

  const loadDonorData = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const [profileData, historyData] = await Promise.all([
        donorService.getProfile(),
        donorService.getDonationHistory(),
      ]);
      setProfile(profileData);
      setHistory(historyData);
    } catch (err: any) {
      console.error('Error loading donor data:', err);
      setError(err.response?.data?.message || 'Failed to load donor data');
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdateProfile = async (data: UpdateDonorProfileData) => {
    try {
      setIsSaving(true);
      const updated = await donorService.updateProfile(data);
      setProfile(updated);
      alert('Profile updated successfully!');
    } catch (err: any) {
      console.error('Error updating profile:', err);
      alert(err.response?.data?.message || 'Failed to update profile');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleAvailability = async (isAvailable: boolean) => {
    try {
      setIsSaving(true);
      await donorService.updateAvailability(isAvailable);
      setProfile(prev => (prev ? { ...prev, isAvailable } : null));
    } catch (err: any) {
      console.error('Error updating availability:', err);
      alert(err.response?.data?.message || 'Failed to update availability');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateLocation = async (data: any) => {
    try {
      setIsSaving(true);
      await donorService.updateLocation(data);
      alert('Location updated successfully!');
      await loadDonorData();
    } catch (err: any) {
      console.error('Error updating location:', err);
      alert(err.response?.data?.message || 'Failed to update location');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdatePrivacy = async (data: { maxDistance?: number; emergencyOnly?: boolean }) => {
    try {
      const updated = await donorService.updateProfile(data);
      setProfile(updated);
    } catch (err: any) {
      console.error('Error updating privacy settings:', err);
      alert(err.response?.data?.message || 'Failed to update privacy settings');
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 dark:text-red-400 mb-4">{error}</p>
          <button
            onClick={loadDonorData}
            className="bg-primary-600 text-white px-6 py-2 rounded-lg hover:bg-primary-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!profile || !history) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-600 dark:text-gray-400">No donor profile found</p>
      </div>
    );
  }

  const tabs: { id: TabType; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'profile', label: 'Profile' },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-secondary-50 dark:from-gray-900 dark:to-gray-800">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mb-8"
        >
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
            Welcome back, {user?.firstName}!
          </h1>
          <p className="text-gray-600 dark:text-gray-400">
            Manage your donor profile and track your donation history
          </p>
        </motion.div>

        {/* Tabs */}
        <div className="mb-6 border-b border-gray-200 dark:border-gray-700">
          <div className="flex space-x-8">
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`pb-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                  activeTab === tab.id
                    ? 'border-primary-600 text-primary-600 dark:text-primary-400'
                    : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tab Content */}
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.3 }}
        >
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <AvailabilityToggle
                isAvailable={profile.isAvailable}
                onToggle={handleToggleAvailability}
                isLoading={isSaving}
              />
              <DonationHistory history={history} />
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
                <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
                  Quick Stats
                </h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <p className="text-sm text-gray-600 dark:text-gray-400">Blood Group</p>
                    <p className="text-2xl font-bold text-primary-600 dark:text-primary-400">
                      {profile.bloodGroup}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600 dark:text-gray-400">Trust Score</p>
                    <p className="text-2xl font-bold text-green-600 dark:text-green-400">
                      {profile.trustScore}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600 dark:text-gray-400">Max Distance</p>
                    <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                      {profile.preferences.maxDistance} km
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600 dark:text-gray-400">Status</p>
                    <p className="text-2xl font-bold text-orange-600 dark:text-orange-400">
                      {profile.isAvailable ? 'Active' : 'Inactive'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
              <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-6">
                Edit Profile
              </h3>
              <DonorProfileForm
                initialData={profile}
                onSubmit={handleUpdateProfile}
                isLoading={isSaving}
              />
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="space-y-6">
              <LocationSettings
                initialLocation={user?.location}
                onUpdate={handleUpdateLocation}
                isLoading={isSaving}
              />
              <PrivacySettings
                maxDistance={profile.preferences.maxDistance}
                emergencyOnly={profile.preferences.emergencyOnly}
                onUpdate={handleUpdatePrivacy}
              />
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
};

export default DonorDashboard;
