import { useState } from 'react';
import { motion } from 'framer-motion';
import { RankedDonor } from '../../services/seekerService';
import LoadingSpinner from '../common/LoadingSpinner';

interface MatchedDonorsListProps {
  donors: RankedDonor[];
  onContactDonor: (donorId: string) => Promise<void>;
  contactedDonorIds: string[];
  loading?: boolean;
}

const MatchedDonorsList = ({
  donors,
  onContactDonor,
  contactedDonorIds,
  loading,
}: MatchedDonorsListProps) => {
  const [contactingDonorId, setContactingDonorId] = useState<string | null>(null);

  const handleContact = async (donorId: string) => {
    setContactingDonorId(donorId);
    try {
      await onContactDonor(donorId);
    } finally {
      setContactingDonorId(null);
    }
  };

  const formatDistance = (distance: number) => {
    if (distance < 1) {
      return `${Math.round(distance * 1000)}m`;
    }
    return `${distance.toFixed(1)}km`;
  };

  const formatLastDonation = (date?: string) => {
    if (!date) return 'Never donated';
    
    const donationDate = new Date(date);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - donationDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 30) {
      return `${diffDays} days ago`;
    } else if (diffDays < 365) {
      const months = Math.floor(diffDays / 30);
      return `${months} month${months > 1 ? 's' : ''} ago`;
    } else {
      const years = Math.floor(diffDays / 365);
      return `${years} year${years > 1 ? 's' : ''} ago`;
    }
  };

  const getTrustScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-600 dark:text-green-400';
    if (score >= 60) return 'text-blue-600 dark:text-blue-400';
    if (score >= 40) return 'text-yellow-600 dark:text-yellow-400';
    return 'text-orange-600 dark:text-orange-400';
  };

  const getRankBadgeColor = (rank: number) => {
    if (rank === 1) return 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300';
    if (rank === 2) return 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-300';
    if (rank === 3) return 'bg-orange-100 dark:bg-orange-900/30 text-orange-800 dark:text-orange-300';
    return 'bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300';
  };

  if (loading) {
    return (
      <div className="card p-6 flex items-center justify-center">
        <LoadingSpinner size="md" fullScreen={false} />
        <span className="ml-3">Finding matching donors...</span>
      </div>
    );
  }

  if (donors.length === 0) {
    return (
      <div className="card p-6 text-center">
        <p className="text-gray-600 dark:text-gray-300">
          No matching donors found. Try adjusting your search criteria or check back later.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="text-xl font-semibold">
        Matched Donors ({donors.length})
      </h3>

      <div className="grid grid-cols-1 gap-4">
        {donors.map((rankedDonor, index) => {
          const isContacted = contactedDonorIds.includes(rankedDonor.donor.userId);
          const isContacting = contactingDonorId === rankedDonor.donor.userId;

          return (
            <motion.div
              key={rankedDonor.donor._id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className="card p-4 hover:shadow-lg transition-shadow"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  {/* Rank Badge */}
                  <div className="flex items-center gap-3 mb-3">
                    <span
                      className={`px-3 py-1 rounded-full text-sm font-semibold ${getRankBadgeColor(
                        rankedDonor.overallRank
                      )}`}
                    >
                      #{rankedDonor.overallRank}
                    </span>
                    <h4 className="text-lg font-semibold">
                      {rankedDonor.user.firstName} {rankedDonor.user.lastName}
                    </h4>
                  </div>

                  {/* Donor Information Grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                    <div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">Blood Group</p>
                      <p className="font-semibold text-lg">{rankedDonor.donor.bloodGroup}</p>
                    </div>

                    <div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">Distance</p>
                      <p className="font-semibold">{formatDistance(rankedDonor.distance)}</p>
                    </div>

                    <div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">Trust Score</p>
                      <p className={`font-semibold ${getTrustScoreColor(rankedDonor.trustScore)}`}>
                        {rankedDonor.trustScore}/100
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">Last Donation</p>
                      <p className="font-semibold text-sm">
                        {formatLastDonation(rankedDonor.lastDonation)}
                      </p>
                    </div>
                  </div>

                  {/* Additional Stats */}
                  <div className="flex flex-wrap gap-4 text-sm text-gray-600 dark:text-gray-300">
                    <div className="flex items-center gap-1">
                      <span className="font-medium">Donations:</span>
                      <span>{rankedDonor.donor.donationCount}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="font-medium">Location:</span>
                      <span>
                        {rankedDonor.user.location.city}, {rankedDonor.user.location.state}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="font-medium">Compatibility:</span>
                      <span>{rankedDonor.compatibilityScore.toFixed(1)}</span>
                    </div>
                  </div>
                </div>

                {/* Contact Button */}
                <div className="ml-4">
                  {isContacted ? (
                    <div className="px-4 py-2 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 rounded-lg text-sm font-medium">
                      ✓ Contacted
                    </div>
                  ) : (
                    <button
                      onClick={() => handleContact(rankedDonor.donor.userId)}
                      disabled={isContacting}
                      className="btn-primary whitespace-nowrap"
                    >
                      {isContacting ? (
                        <span className="flex items-center gap-2">
                          <LoadingSpinner size="sm" fullScreen={false} />
                          Contacting...
                        </span>
                      ) : (
                        'Contact Donor'
                      )}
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

export default MatchedDonorsList;
