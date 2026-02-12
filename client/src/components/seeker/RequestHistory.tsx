import { motion } from 'framer-motion';
import { BloodRequest } from '../../types';

interface RequestHistoryProps {
  requests: BloodRequest[];
  onViewRequest: (requestId: string) => void;
  onCancelRequest?: (requestId: string) => void;
}

const RequestHistory = ({ requests, onViewRequest, onCancelRequest }: RequestHistoryProps) => {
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

  const getUrgencyIcon = (urgency: string) => {
    switch (urgency) {
      case 'low':
        return '🟢';
      case 'medium':
        return '🟡';
      case 'high':
        return '🟠';
      case 'emergency':
        return '🔴';
      default:
        return '⚪';
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const sortedRequests = [...requests].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  if (requests.length === 0) {
    return (
      <div className="card p-6 text-center">
        <p className="text-gray-600 dark:text-gray-300">
          No blood requests yet. Create your first request to get started.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="text-xl font-semibold">Request History ({requests.length})</h3>

      <div className="space-y-3">
        {sortedRequests.map((request, index) => {
          const acceptedCount = request.matchedDonors.filter((d) => d.status === 'accepted').length;
          const contactedCount = request.matchedDonors.length;

          return (
            <motion.div
              key={request._id}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.05 }}
              className="card p-4 hover:shadow-lg transition-shadow"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  {/* Header */}
                  <div className="flex items-center gap-3 mb-2">
                    <span className="text-2xl">{getUrgencyIcon(request.urgencyLevel)}</span>
                    <div>
                      <h4 className="font-semibold text-lg">
                        {request.bloodGroup} Blood - {request.unitsNeeded} Unit
                        {request.unitsNeeded > 1 ? 's' : ''}
                      </h4>
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {request.location.hospital}, {request.location.city}
                      </p>
                    </div>
                  </div>

                  {/* Status and Stats */}
                  <div className="flex flex-wrap items-center gap-3 mb-3">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-semibold ${getStatusColor(
                        request.status
                      )}`}
                    >
                      {request.status.toUpperCase()}
                    </span>
                    <span className="text-sm text-gray-600 dark:text-gray-300">
                      Created: {formatDate(request.createdAt)}
                    </span>
                    {contactedCount > 0 && (
                      <span className="text-sm text-gray-600 dark:text-gray-300">
                        {contactedCount} donor{contactedCount > 1 ? 's' : ''} contacted
                      </span>
                    )}
                    {acceptedCount > 0 && (
                      <span className="text-sm font-medium text-green-600 dark:text-green-400">
                        {acceptedCount} accepted
                      </span>
                    )}
                  </div>

                  {/* Description Preview */}
                  <p className="text-sm text-gray-600 dark:text-gray-300 line-clamp-2">
                    {request.description}
                  </p>
                </div>

                {/* Actions */}
                <div className="ml-4 flex flex-col gap-2">
                  <button
                    onClick={() => onViewRequest(request._id)}
                    className="btn-primary text-sm whitespace-nowrap"
                  >
                    View Details
                  </button>
                  {request.status === 'active' && onCancelRequest && (
                    <button
                      onClick={() => onCancelRequest(request._id)}
                      className="btn-secondary text-sm whitespace-nowrap"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};

export default RequestHistory;
