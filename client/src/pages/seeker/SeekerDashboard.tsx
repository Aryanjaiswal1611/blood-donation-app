import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../../contexts/AuthContext';
import { seekerService, RankedDonor } from '../../services/seekerService';
import { BloodRequest } from '../../types';
import BloodRequestForm from '../../components/seeker/BloodRequestForm';
import MatchedDonorsList from '../../components/seeker/MatchedDonorsList';
import RequestStatusTracker from '../../components/seeker/RequestStatusTracker';
import RequestHistory from '../../components/seeker/RequestHistory';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { showToast } from '../../utils/notifications';

type ViewMode = 'overview' | 'create' | 'view-request';

const SeekerDashboard = () => {
  const { user } = useAuth();
  const [viewMode, setViewMode] = useState<ViewMode>('overview');
  const [requests, setRequests] = useState<BloodRequest[]>([]);
  const [selectedRequest, setSelectedRequest] = useState<BloodRequest | null>(null);
  const [matchedDonors, setMatchedDonors] = useState<RankedDonor[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingDonors, setLoadingDonors] = useState(false);

  useEffect(() => {
    loadRequests();
  }, []);

  const loadRequests = async () => {
    try {
      setLoading(true);
      const data = await seekerService.getMyRequests();
      setRequests(data);
    } catch (error: any) {
      showToast.error('Failed to load requests');
      console.error('Error loading requests:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateRequest = async (data: any) => {
    try {
      const newRequest = await seekerService.createBloodRequest(data);
      showToast.success('Blood request created successfully!');
      setRequests([newRequest, ...requests]);
      setViewMode('overview');
    } catch (error: any) {
      throw error;
    }
  };

  const handleViewRequest = async (requestId: string) => {
    try {
      setLoadingDonors(true);
      const request = await seekerService.getBloodRequest(requestId);
      setSelectedRequest(request);
      
      // Load matched donors
      const donors = await seekerService.getMatchedDonors(requestId);
      setMatchedDonors(donors);
      
      setViewMode('view-request');
    } catch (error: any) {
      showToast.error('Failed to load request details');
      console.error('Error loading request:', error);
    } finally {
      setLoadingDonors(false);
    }
  };

  const handleContactDonor = async (donorId: string) => {
    if (!selectedRequest) return;

    try {
      const updatedRequest = await seekerService.contactDonor(selectedRequest._id, donorId);
      setSelectedRequest(updatedRequest);
      showToast.success('Donor contacted successfully! You can now chat with them.');
      
      // Refresh requests list
      await loadRequests();
    } catch (error: any) {
      showToast.error(error.response?.data?.message || 'Failed to contact donor');
      throw error;
    }
  };

  const handleCancelRequest = async (requestId: string) => {
    if (!confirm('Are you sure you want to cancel this blood request?')) {
      return;
    }

    try {
      await seekerService.cancelBloodRequest(requestId);
      showToast.success('Blood request cancelled');
      await loadRequests();
      
      if (selectedRequest?._id === requestId) {
        setViewMode('overview');
        setSelectedRequest(null);
      }
    } catch (error: any) {
      showToast.error('Failed to cancel request');
      console.error('Error cancelling request:', error);
    }
  };

  const handleEmergencyNotify = async () => {
    if (!selectedRequest) return;

    if (!confirm('This will send immediate notifications to all compatible donors within 50km. Continue?')) {
      return;
    }

    try {
      await seekerService.triggerEmergencyNotifications(selectedRequest._id);
      showToast.success('Emergency notifications sent to nearby donors!');
    } catch (error: any) {
      showToast.error(error.response?.data?.message || 'Failed to send emergency notifications');
    }
  };

  const getContactedDonorIds = () => {
    if (!selectedRequest) return [];
    return selectedRequest.matchedDonors.map((d) => d.donorId);
  };

  const activeRequests = requests.filter((r) => r.status === 'active');
  const completedRequests = requests.filter((r) => r.status !== 'active');

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-primary-50 to-secondary-50 dark:from-gray-900 dark:to-gray-800 flex items-center justify-center">
        <LoadingSpinner size="lg" fullScreen={false} />
      </div>
    );
  }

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
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-3xl font-bold">Seeker Dashboard</h1>
              <p className="text-gray-600 dark:text-gray-300 mt-1">
                Welcome back, {user?.firstName}!
              </p>
            </div>
            {viewMode === 'overview' && (
              <button
                onClick={() => setViewMode('create')}
                className="btn-primary"
              >
                + Create Blood Request
              </button>
            )}
            {viewMode !== 'overview' && (
              <button
                onClick={() => {
                  setViewMode('overview');
                  setSelectedRequest(null);
                }}
                className="btn-secondary"
              >
                ← Back to Dashboard
              </button>
            )}
          </div>

          {/* Stats Cards */}
          {viewMode === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="card p-4">
                <p className="text-sm text-gray-500 dark:text-gray-400">Active Requests</p>
                <p className="text-3xl font-bold text-blue-600 dark:text-blue-400">
                  {activeRequests.length}
                </p>
              </div>
              <div className="card p-4">
                <p className="text-sm text-gray-500 dark:text-gray-400">Total Requests</p>
                <p className="text-3xl font-bold text-gray-700 dark:text-gray-300">
                  {requests.length}
                </p>
              </div>
              <div className="card p-4">
                <p className="text-sm text-gray-500 dark:text-gray-400">Completed</p>
                <p className="text-3xl font-bold text-green-600 dark:text-green-400">
                  {completedRequests.length}
                </p>
              </div>
            </div>
          )}
        </motion.div>

        {/* Content Area */}
        <div className="space-y-6">
          {viewMode === 'overview' && (
            <>
              {/* Active Requests */}
              {activeRequests.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                >
                  <h2 className="text-2xl font-bold mb-4">Active Requests</h2>
                  <RequestHistory
                    requests={activeRequests}
                    onViewRequest={handleViewRequest}
                    onCancelRequest={handleCancelRequest}
                  />
                </motion.div>
              )}

              {/* Request History */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
              >
                <h2 className="text-2xl font-bold mb-4">
                  {activeRequests.length > 0 ? 'Past Requests' : 'All Requests'}
                </h2>
                <RequestHistory
                  requests={activeRequests.length > 0 ? completedRequests : requests}
                  onViewRequest={handleViewRequest}
                />
              </motion.div>
            </>
          )}

          {viewMode === 'create' && (
            <BloodRequestForm
              onSubmit={handleCreateRequest}
              onCancel={() => setViewMode('overview')}
            />
          )}

          {viewMode === 'view-request' && selectedRequest && (
            <div className="space-y-6">
              {/* Request Status */}
              <RequestStatusTracker request={selectedRequest} />

              {/* Emergency Notify Button */}
              {selectedRequest.status === 'active' &&
                selectedRequest.urgencyLevel === 'emergency' && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                  >
                    <button
                      onClick={handleEmergencyNotify}
                      className="w-full btn-primary bg-red-600 hover:bg-red-700 text-white py-4 text-lg font-semibold"
                    >
                      🚨 Send Emergency Notifications to All Nearby Donors
                    </button>
                  </motion.div>
                )}

              {/* Matched Donors */}
              {selectedRequest.status === 'active' && (
                <MatchedDonorsList
                  donors={matchedDonors}
                  onContactDonor={handleContactDonor}
                  contactedDonorIds={getContactedDonorIds()}
                  loading={loadingDonors}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SeekerDashboard;
