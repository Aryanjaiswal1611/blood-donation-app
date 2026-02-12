import { render, screen } from '@testing-library/react';
import DonationHistory from '../DonationHistory';
import { DonationHistoryData } from '../../../services/donorService';

describe('DonationHistory', () => {
  const mockProfile: any = {
    _id: '123',
    userId: '456',
    bloodGroup: 'O+',
    isAvailable: true,
    donationCount: 5,
    trustScore: 85,
    preferences: {
      maxDistance: 25,
      emergencyOnly: false,
      preferredTimes: ['anytime'],
    },
    responseStats: {
      averageResponseTime: 15,
      acceptanceRate: 90,
    },
  };

  it('renders donation count correctly', () => {
    const history: DonationHistoryData = {
      profile: mockProfile,
      donationCount: 5,
      daysSinceLastDonation: 30,
      isEligible: false,
    };

    render(<DonationHistory history={history} />);
    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('shows eligible status when donor can donate', () => {
    const history: DonationHistoryData = {
      profile: mockProfile,
      donationCount: 3,
      daysSinceLastDonation: 60,
      isEligible: true,
    };

    render(<DonationHistory history={history} />);
    expect(screen.getByText(/eligible to donate/i)).toBeInTheDocument();
  });

  it('shows days remaining when donor is in cooldown', () => {
    const history: DonationHistoryData = {
      profile: mockProfile,
      donationCount: 2,
      daysSinceLastDonation: 30,
      isEligible: false,
    };

    render(<DonationHistory history={history} />);
    expect(screen.getByText(/can donate again in 26 days/i)).toBeInTheDocument();
  });

  it('displays last donation date correctly', () => {
    const lastDonationDate = '2024-01-15T00:00:00.000Z';
    const history: DonationHistoryData = {
      profile: mockProfile,
      lastDonationDate,
      donationCount: 1,
      daysSinceLastDonation: 45,
      isEligible: false,
    };

    render(<DonationHistory history={history} />);
    expect(screen.getByText(/January 15, 2024/i)).toBeInTheDocument();
  });

  it('shows infinity symbol when no donations yet', () => {
    const history: DonationHistoryData = {
      profile: mockProfile,
      donationCount: 0,
      daysSinceLastDonation: Infinity,
      isEligible: true,
    };

    render(<DonationHistory history={history} />);
    expect(screen.getByText('∞')).toBeInTheDocument();
  });

  it('displays cooldown information', () => {
    const history: DonationHistoryData = {
      profile: mockProfile,
      donationCount: 1,
      daysSinceLastDonation: 20,
      isEligible: false,
    };

    render(<DonationHistory history={history} />);
    expect(screen.getByText(/56 days/i)).toBeInTheDocument();
  });
});
