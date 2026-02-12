import { motion } from 'framer-motion';
import { BloodRequest } from '../../types';

interface RequestStatusTrackerProps {
  request: BloodRequest;
}

const RequestStatusTracker = ({ request }: RequestStatusTrackerProps) => {
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300';
      case 'fulfilled':
        return 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300';
      case 'cancelled':
        return 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300';
      case 'expired':
        return 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300';
      default:
        return 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300';
    }
  };

  const getUrgencyColor = (urgency: string) => {
    switch (urgency) {
      case 'low':
        return 'text-green-600 dark:text-green-400';
      case 'medium':
        return 'text-yellow-600 dark:text-yellow-400';
      case 'high':
        return 'text-orange-600 dark:text-orange-400';
      case 'emergency':
        return 'text-red-600 dark:text-red-400';
      default:
        return 'text-gray-600 dark:text-gray-400';
    }
  };

  const getDonorResponseStats = () => {
    const contacted = request.matchedDonors.filter((d) => d.status === 'contacted').length;
    const accepted = request.matchedDonors.filter((d) => d.status === 'accepted').length;
    const rejected = request.matchedDonors.filter((d) => d.status === 'rejected').length;
    const expired = request.matchedDonors.filter((d) => d.status === 'expired').length;

    return { contacted, accepted, rejected, expired, total: request.matchedDonors.length };
  };

  const stats = getDonorResponseStats();

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getTimeRemaining = () => {
    const expiresAt = new Date(request.expiresAt);
    const now = new Date();
    const diffMs = expiresAt.getTime() - now.getTime();

    if (diffMs <= 0) return 'Expired';

    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);

    if (diffDays > 0) {
      return `${diffDays} day${diffDays > 1 ? 's' : ''} remaining`;
    } else if (diffHours > 0) {
      return `${diffHours} hour${diffHours > 1 ? 's' : ''} remaining`;
    } else {
      const diffMinutes = Math.floor(diffMs / (1000 * 60));
      return `${diffMinutes} minute${diffMinutes > 1 ? 's' : ''} remaining`;
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="card p-6 space-y-6"
    >
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-xl font-bold mb-2">Request Status</h3>
          <div className="flex items-center gap-3">
            <span className={`px-3 py-1 rounded-full text-sm font-semibold ${getStatusColor(request.status)}`}>
              {request.status.toUpperCase()}
            </span>
            <span className={`font-semibold ${getUrgencyColor(request.urgencyLevel)}`}>
              {request.urgencyLevel.toUpperCase()} Priority
            </span>
          </div>
        </div>
        <div className="text-right">
          <p className="text-sm text-gray-500 dark:text-gray-400">Created</p>
          <p className="font-medium">{formatDate(request.createdAt)}</p>
        </div>
      </div>

      {/* Request Details */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg">
        <div>
          <p className="text-sm text-gray-500 dark:text-gray-400">Blood Group</p>
          <p className="text-lg font-bold">{request.bloodGroup}</p>
        </div>
        <div>
          <p className="text-sm text-gray-500 dark:text-gray-400">Units Needed</p>
          <p className="text-lg font-bold">{request.unitsNeeded}</p>
        </div>
        <div>
          <p className="text-sm text-gray-500 dark:text-gray-400">Time Remaining</p>
          <p className="text-lg font-bold">{getTimeRemaining()}</p>
        </div>
      </div>

      {/* Donor Response Statistics */}
      {stats.total > 0 && (
        <div>
          <h4 className="font-semibold mb-3">Donor Responses</h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
              <p className="text-sm text-gray-600 dark:text-gray-400">Contacted</p>
              <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{stats.contacted}</p>
            </div>
            <div className="p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
              <p className="text-sm text-gray-600 dark:text-gray-400">Accepted</p>
              <p className="text-2xl font-bold text-green-600 dark:text-green-400">{stats.accepted}</p>
            </div>
            <div className="p-3 bg-red-50 dark:bg-red-900/20 rounded-lg">
              <p className="text-sm text-gray-600 dark:text-gray-400">Rejected</p>
              <p className="text-2xl font-bold text-red-600 dark:text-red-400">{stats.rejected}</p>
            </div>
            <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
              <p className="text-sm text-gray-600 dark:text-gray-400">Expired</p>
              <p className="text-2xl font-bold text-gray-600 dark:text-gray-400">{stats.expired}</p>
            </div>
          </div>
        </div>
      )}

      {/* Contacted Donors List */}
      {request.matchedDonors.length > 0 && (
        <div>
          <h4 className="font-semibold mb-3">Contacted Donors</h4>
          <div className="space-y-2">
            {request.matchedDonors.map((donor, index) => (
              <div
                key={index}
                className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg"
              >
                <div>
                  <p className="font-medium">Donor #{index + 1}</p>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Contacted: {formatDate(donor.contactedAt)}
                  </p>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold ${
                    donor.status === 'accepted'
                      ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
                      : donor.status === 'rejected'
                      ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300'
                      : donor.status === 'expired'
                      ? 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
                      : 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                  }`}
                >
                  {donor.status.toUpperCase()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Location Information */}
      <div>
        <h4 className="font-semibold mb-2">Location</h4>
        <div className="text-gray-600 dark:text-gray-300">
          <p className="font-medium">{request.location.hospital}</p>
          {request.location.address && <p>{request.location.address}</p>}
          <p>{request.location.city}</p>
        </div>
      </div>
    </motion.div>
  );
};

export default RequestStatusTracker;
