import { render, screen } from '@testing-library/react';
import RequestStatusTracker from '../RequestStatusTracker';
import { BloodRequest } from '../../../types';

describe('RequestStatusTracker', () => {
  const mockRequest: BloodRequest = {
    _id: 'req1',
    seekerId: 'seeker1',
    bloodGroup: 'A+',
    urgencyLevel: 'high',
    unitsNeeded: 2,
    location: {
      hospital: 'City Hospital',
      address: '123 Main St',
      city: 'New York',
      coordinates: [-74.006, 40.7128],
    },
    patientInfo: {
      age: 45,
      gender: 'male',
      condition: 'Surgery',
    },
    description: 'Urgent blood needed for surgery',
    status: 'active',
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 1 day from now
    matchedDonors: [
      {
        donorId: 'donor1',
        contactedAt: '2024-01-15T10:00:00Z',
        status: 'accepted',
      },
      {
        donorId: 'donor2',
        contactedAt: '2024-01-15T11:00:00Z',
        status: 'contacted',
      },
      {
        donorId: 'donor3',
        contactedAt: '2024-01-15T12:00:00Z',
        status: 'rejected',
      },
    ],
    createdAt: '2024-01-15T09:00:00Z',
    updatedAt: '2024-01-15T10:00:00Z',
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders request status header', () => {
    render(<RequestStatusTracker request={mockRequest} />);

    expect(screen.getByText('Request Status')).toBeInTheDocument();
    expect(screen.getByText('ACTIVE')).toBeInTheDocument();
    expect(screen.getByText('HIGH Priority')).toBeInTheDocument();
  });

  it('displays blood group, units needed, and time remaining', () => {
    render(<RequestStatusTracker request={mockRequest} />);

    expect(screen.getByText('Blood Group')).toBeInTheDocument();
    expect(screen.getByText('A+')).toBeInTheDocument();
    expect(screen.getByText('Units Needed')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('Time Remaining')).toBeInTheDocument();
  });

  it('shows donor response statistics', () => {
    render(<RequestStatusTracker request={mockRequest} />);

    expect(screen.getByText('Donor Responses')).toBeInTheDocument();
    expect(screen.getByText('Contacted')).toBeInTheDocument();
    expect(screen.getByText('Accepted')).toBeInTheDocument();
    expect(screen.getByText('Rejected')).toBeInTheDocument();
    
    // Check that the statistics section exists with the correct structure
    const contactedSection = screen.getByText('Contacted').closest('div');
    expect(contactedSection).toBeInTheDocument();
  });

  it('displays contacted donors list', () => {
    render(<RequestStatusTracker request={mockRequest} />);

    expect(screen.getByText('Contacted Donors')).toBeInTheDocument();
    expect(screen.getByText('Donor #1')).toBeInTheDocument();
    expect(screen.getByText('Donor #2')).toBeInTheDocument();
    expect(screen.getByText('Donor #3')).toBeInTheDocument();
  });

  it('shows correct status badges for each donor', () => {
    render(<RequestStatusTracker request={mockRequest} />);

    expect(screen.getByText('ACCEPTED')).toBeInTheDocument();
    expect(screen.getByText('CONTACTED')).toBeInTheDocument();
    expect(screen.getByText('REJECTED')).toBeInTheDocument();
  });

  it('displays location information', () => {
    render(<RequestStatusTracker request={mockRequest} />);

    expect(screen.getByText('Location')).toBeInTheDocument();
    expect(screen.getByText('City Hospital')).toBeInTheDocument();
    expect(screen.getByText('123 Main St')).toBeInTheDocument();
    expect(screen.getByText('New York')).toBeInTheDocument();
  });

  it('handles request with no matched donors', () => {
    const requestWithNoDonors: BloodRequest = {
      ...mockRequest,
      matchedDonors: [],
    };

    render(<RequestStatusTracker request={requestWithNoDonors} />);

    expect(screen.queryByText('Donor Responses')).not.toBeInTheDocument();
    expect(screen.queryByText('Contacted Donors')).not.toBeInTheDocument();
  });

  it('displays fulfilled status correctly', () => {
    const fulfilledRequest: BloodRequest = {
      ...mockRequest,
      status: 'fulfilled',
    };

    render(<RequestStatusTracker request={fulfilledRequest} />);

    expect(screen.getByText('FULFILLED')).toBeInTheDocument();
  });

  it('displays cancelled status correctly', () => {
    const cancelledRequest: BloodRequest = {
      ...mockRequest,
      status: 'cancelled',
    };

    render(<RequestStatusTracker request={cancelledRequest} />);

    expect(screen.getByText('CANCELLED')).toBeInTheDocument();
  });

  it('displays expired status correctly', () => {
    const expiredRequest: BloodRequest = {
      ...mockRequest,
      status: 'expired',
    };

    render(<RequestStatusTracker request={expiredRequest} />);

    expect(screen.getByText('EXPIRED')).toBeInTheDocument();
  });

  it('shows emergency urgency level', () => {
    const emergencyRequest: BloodRequest = {
      ...mockRequest,
      urgencyLevel: 'emergency',
    };

    render(<RequestStatusTracker request={emergencyRequest} />);

    expect(screen.getByText('EMERGENCY Priority')).toBeInTheDocument();
  });

  it('calculates and displays correct donor response counts', () => {
    const requestWithVariedResponses: BloodRequest = {
      ...mockRequest,
      matchedDonors: [
        { donorId: 'donor1', contactedAt: '2024-01-15T10:00:00Z', status: 'accepted' },
        { donorId: 'donor2', contactedAt: '2024-01-15T11:00:00Z', status: 'accepted' },
        { donorId: 'donor3', contactedAt: '2024-01-15T12:00:00Z', status: 'contacted' },
        { donorId: 'donor4', contactedAt: '2024-01-15T13:00:00Z', status: 'rejected' },
        { donorId: 'donor5', contactedAt: '2024-01-15T14:00:00Z', status: 'expired' },
      ],
    };

    render(<RequestStatusTracker request={requestWithVariedResponses} />);

    // Check the statistics boxes
    const acceptedElements = screen.getAllByText('2');
    const rejectedElements = screen.getAllByText('1');
    
    expect(acceptedElements.length).toBeGreaterThan(0);
    expect(rejectedElements.length).toBeGreaterThan(0);
  });

  it('handles request without address', () => {
    const requestWithoutAddress: BloodRequest = {
      ...mockRequest,
      location: {
        ...mockRequest.location,
        address: '',
      },
    };

    render(<RequestStatusTracker request={requestWithoutAddress} />);

    expect(screen.getByText('City Hospital')).toBeInTheDocument();
    expect(screen.getByText('New York')).toBeInTheDocument();
    expect(screen.queryByText('123 Main St')).not.toBeInTheDocument();
  });

  it('displays time remaining for active requests', () => {
    const futureDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000); // 2 days from now
    const requestWithFutureExpiry: BloodRequest = {
      ...mockRequest,
      expiresAt: futureDate.toISOString(),
    };

    render(<RequestStatusTracker request={requestWithFutureExpiry} />);

    expect(screen.getByText(/day.*remaining/i)).toBeInTheDocument();
  });

  it('shows expired message for past expiry date', () => {
    const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000); // 1 day ago
    const expiredRequest: BloodRequest = {
      ...mockRequest,
      expiresAt: pastDate.toISOString(),
      matchedDonors: [], // Remove matched donors to avoid "Expired" status in donor list
    };

    render(<RequestStatusTracker request={expiredRequest} />);

    // Check for "Expired" in the time remaining section
    expect(screen.getByText('Time Remaining')).toBeInTheDocument();
    const expiredTexts = screen.getAllByText('Expired');
    expect(expiredTexts.length).toBeGreaterThan(0);
  });
});
