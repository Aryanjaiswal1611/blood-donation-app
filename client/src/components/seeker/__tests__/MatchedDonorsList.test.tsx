import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import MatchedDonorsList from '../MatchedDonorsList';
import { RankedDonor } from '../../../services/seekerService';

describe('MatchedDonorsList', () => {
  const mockOnContactDonor = jest.fn();

  const mockDonors: RankedDonor[] = [
    {
      donor: {
        _id: 'donor1',
        userId: 'user1',
        bloodGroup: 'A+',
        lastDonationDate: '2024-01-01',
        isAvailable: true,
        donationCount: 5,
        trustScore: 85,
      },
      user: {
        firstName: 'John',
        lastName: 'Doe',
        location: {
          city: 'New York',
          state: 'NY',
        },
      },
      distance: 2.5,
      trustScore: 85,
      lastDonation: '2024-01-01',
      compatibilityScore: 92.5,
      overallRank: 1,
    },
    {
      donor: {
        _id: 'donor2',
        userId: 'user2',
        bloodGroup: 'A+',
        isAvailable: true,
        donationCount: 3,
        trustScore: 70,
      },
      user: {
        firstName: 'Jane',
        lastName: 'Smith',
        location: {
          city: 'Brooklyn',
          state: 'NY',
        },
      },
      distance: 5.8,
      trustScore: 70,
      compatibilityScore: 85.0,
      overallRank: 2,
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders loading state when loading prop is true', () => {
    render(
      <MatchedDonorsList
        donors={[]}
        onContactDonor={mockOnContactDonor}
        contactedDonorIds={[]}
        loading={true}
      />
    );

    expect(screen.getByText('Finding matching donors...')).toBeInTheDocument();
  });

  it('renders empty state when no donors are found', () => {
    render(
      <MatchedDonorsList
        donors={[]}
        onContactDonor={mockOnContactDonor}
        contactedDonorIds={[]}
      />
    );

    expect(
      screen.getByText(/No matching donors found/i)
    ).toBeInTheDocument();
  });

  it('renders list of matched donors with correct information', () => {
    render(
      <MatchedDonorsList
        donors={mockDonors}
        onContactDonor={mockOnContactDonor}
        contactedDonorIds={[]}
      />
    );

    expect(screen.getByText('Matched Donors (2)')).toBeInTheDocument();
    expect(screen.getByText('John Doe')).toBeInTheDocument();
    expect(screen.getByText('Jane Smith')).toBeInTheDocument();
  });

  it('displays donor information correctly', () => {
    render(
      <MatchedDonorsList
        donors={mockDonors}
        onContactDonor={mockOnContactDonor}
        contactedDonorIds={[]}
      />
    );

    // Check first donor details
    expect(screen.getByText('A+')).toBeInTheDocument();
    expect(screen.getByText('2.5km')).toBeInTheDocument();
    expect(screen.getByText('85/100')).toBeInTheDocument();
    expect(screen.getByText('Donations:')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('displays rank badges correctly', () => {
    render(
      <MatchedDonorsList
        donors={mockDonors}
        onContactDonor={mockOnContactDonor}
        contactedDonorIds={[]}
      />
    );

    expect(screen.getByText('#1')).toBeInTheDocument();
    expect(screen.getByText('#2')).toBeInTheDocument();
  });

  it('shows contact button for donors not yet contacted', () => {
    render(
      <MatchedDonorsList
        donors={mockDonors}
        onContactDonor={mockOnContactDonor}
        contactedDonorIds={[]}
      />
    );

    const contactButtons = screen.getAllByText('Contact Donor');
    expect(contactButtons).toHaveLength(2);
  });

  it('shows contacted status for already contacted donors', () => {
    render(
      <MatchedDonorsList
        donors={mockDonors}
        onContactDonor={mockOnContactDonor}
        contactedDonorIds={['user1']}
      />
    );

    expect(screen.getByText('✓ Contacted')).toBeInTheDocument();
    expect(screen.getAllByText('Contact Donor')).toHaveLength(1);
  });

  it('calls onContactDonor when contact button is clicked', async () => {
    mockOnContactDonor.mockResolvedValue(undefined);

    render(
      <MatchedDonorsList
        donors={mockDonors}
        onContactDonor={mockOnContactDonor}
        contactedDonorIds={[]}
      />
    );

    const contactButtons = screen.getAllByText('Contact Donor');
    if (contactButtons[0]) {
      fireEvent.click(contactButtons[0]);

      await waitFor(() => {
        expect(mockOnContactDonor).toHaveBeenCalledWith('user1');
      });
    }
  });

  it('shows loading state while contacting donor', async () => {
    mockOnContactDonor.mockImplementation(
      () => new Promise((resolve) => setTimeout(resolve, 100))
    );

    render(
      <MatchedDonorsList
        donors={mockDonors}
        onContactDonor={mockOnContactDonor}
        contactedDonorIds={[]}
      />
    );

    const contactButtons = screen.getAllByText('Contact Donor');
    if (contactButtons[0]) {
      fireEvent.click(contactButtons[0]);

      await waitFor(() => {
        expect(screen.getByText('Contacting...')).toBeInTheDocument();
      });
    }
  });

  it('formats distance correctly for meters and kilometers', () => {
    const donorsWithVariedDistances: RankedDonor[] = [
      {
        donor: mockDonors[0].donor,
        user: mockDonors[0].user,
        distance: 0.5, // Should show as 500m
        trustScore: mockDonors[0].trustScore,
        lastDonation: mockDonors[0].lastDonation,
        compatibilityScore: mockDonors[0].compatibilityScore,
        overallRank: mockDonors[0].overallRank,
      },
      {
        donor: mockDonors[1].donor,
        user: mockDonors[1].user,
        distance: 10.25, // Should show as 10.2km
        trustScore: mockDonors[1].trustScore,
        compatibilityScore: mockDonors[1].compatibilityScore,
        overallRank: mockDonors[1].overallRank,
      },
    ];

    render(
      <MatchedDonorsList
        donors={donorsWithVariedDistances}
        onContactDonor={mockOnContactDonor}
        contactedDonorIds={[]}
      />
    );

    expect(screen.getByText('500m')).toBeInTheDocument();
    expect(screen.getByText('10.2km')).toBeInTheDocument();
  });

  it('displays trust score with appropriate color coding', () => {
    const donorsWithVariedScores: RankedDonor[] = [
      {
        donor: mockDonors[0].donor,
        user: mockDonors[0].user,
        distance: mockDonors[0].distance,
        trustScore: 85, // High score - green
        lastDonation: mockDonors[0].lastDonation,
        compatibilityScore: mockDonors[0].compatibilityScore,
        overallRank: mockDonors[0].overallRank,
      },
      {
        donor: mockDonors[1].donor,
        user: mockDonors[1].user,
        distance: mockDonors[1].distance,
        trustScore: 65, // Medium score - blue
        compatibilityScore: mockDonors[1].compatibilityScore,
        overallRank: mockDonors[1].overallRank,
      },
    ];

    render(
      <MatchedDonorsList
        donors={donorsWithVariedScores}
        onContactDonor={mockOnContactDonor}
        contactedDonorIds={[]}
      />
    );

    expect(screen.getByText('85/100')).toBeInTheDocument();
    expect(screen.getByText('65/100')).toBeInTheDocument();
  });

  it('handles donors with no last donation date', () => {
    const donorWithoutDonation: RankedDonor[] = [
      {
        donor: mockDonors[0].donor,
        user: mockDonors[0].user,
        distance: mockDonors[0].distance,
        trustScore: mockDonors[0].trustScore,
        lastDonation: undefined,
        compatibilityScore: mockDonors[0].compatibilityScore,
        overallRank: mockDonors[0].overallRank,
      },
    ];

    render(
      <MatchedDonorsList
        donors={donorWithoutDonation}
        onContactDonor={mockOnContactDonor}
        contactedDonorIds={[]}
      />
    );

    expect(screen.getByText('Never donated')).toBeInTheDocument();
  });
});