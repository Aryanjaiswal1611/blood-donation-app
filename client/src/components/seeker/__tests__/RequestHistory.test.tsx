import { render, screen, fireEvent } from '@testing-library/react';
import RequestHistory from '../RequestHistory';
import { BloodRequest } from '../../../types';

describe('RequestHistory', () => {
  const mockOnViewRequest = jest.fn();
  const mockOnCancelRequest = jest.fn();

  const mockRequests: BloodRequest[] = [
    {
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
      expiresAt: '2024-12-31T23:59:59Z',
      matchedDonors: [
        {
          donorId: 'donor1',
          contactedAt: '2024-01-15T10:00:00Z',
          status: 'accepted',
        },
      ],
      createdAt: '2024-01-15T09:00:00Z',
      updatedAt: '2024-01-15T10:00:00Z',
    },
    {
      _id: 'req2',
      seekerId: 'seeker1',
      bloodGroup: 'O-',
      urgencyLevel: 'emergency',
      unitsNeeded: 1,
      location: {
        hospital: 'Memorial Hospital',
        address: '456 Oak Ave',
        city: 'Boston',
        coordinates: [-71.0589, 42.3601],
      },
      patientInfo: {
        age: 30,
        gender: 'female',
        condition: 'Accident',
      },
      description: 'Emergency blood needed',
      status: 'fulfilled',
      expiresAt: '2024-12-31T23:59:59Z',
      matchedDonors: [],
      createdAt: '2024-01-10T08:00:00Z',
      updatedAt: '2024-01-10T12:00:00Z',
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders empty state when no requests are provided', () => {
    render(
      <RequestHistory
        requests={[]}
        onViewRequest={mockOnViewRequest}
      />
    );

    expect(
      screen.getByText(/No blood requests yet/i)
    ).toBeInTheDocument();
  });

  it('renders list of requests with correct information', () => {
    render(
      <RequestHistory
        requests={mockRequests}
        onViewRequest={mockOnViewRequest}
      />
    );

    expect(screen.getByText('Request History (2)')).toBeInTheDocument();
    expect(screen.getByText(/A\+ Blood - 2 Units/i)).toBeInTheDocument();
    expect(screen.getByText(/O- Blood - 1 Unit/i)).toBeInTheDocument();
  });

  it('displays request status with correct styling', () => {
    render(
      <RequestHistory
        requests={mockRequests}
        onViewRequest={mockOnViewRequest}
      />
    );

    expect(screen.getByText('ACTIVE')).toBeInTheDocument();
    expect(screen.getByText('FULFILLED')).toBeInTheDocument();
  });

  it('shows urgency level icons', () => {
    render(
      <RequestHistory
        requests={mockRequests}
        onViewRequest={mockOnViewRequest}
      />
    );

    // Check for urgency icons (emoji)
    expect(screen.getByText('🟠')).toBeInTheDocument(); // high
    expect(screen.getByText('🔴')).toBeInTheDocument(); // emergency
  });

  it('displays hospital and city information', () => {
    render(
      <RequestHistory
        requests={mockRequests}
        onViewRequest={mockOnViewRequest}
      />
    );

    expect(screen.getByText(/City Hospital, New York/i)).toBeInTheDocument();
    expect(screen.getByText(/Memorial Hospital, Boston/i)).toBeInTheDocument();
  });

  it('shows contacted donor count', () => {
    render(
      <RequestHistory
        requests={mockRequests}
        onViewRequest={mockOnViewRequest}
      />
    );

    expect(screen.getByText('1 donor contacted')).toBeInTheDocument();
  });

  it('shows accepted donor count', () => {
    render(
      <RequestHistory
        requests={mockRequests}
        onViewRequest={mockOnViewRequest}
      />
    );

    expect(screen.getByText('1 accepted')).toBeInTheDocument();
  });

  it('calls onViewRequest when View Details button is clicked', () => {
    render(
      <RequestHistory
        requests={mockRequests}
        onViewRequest={mockOnViewRequest}
      />
    );

    const viewButtons = screen.getAllByText('View Details');
    fireEvent.click(viewButtons[0]);

    expect(mockOnViewRequest).toHaveBeenCalledWith('req1');
  });

  it('shows cancel button only for active requests when onCancelRequest is provided', () => {
    render(
      <RequestHistory
        requests={mockRequests}
        onViewRequest={mockOnViewRequest}
        onCancelRequest={mockOnCancelRequest}
      />
    );

    const cancelButtons = screen.getAllByText('Cancel');
    expect(cancelButtons).toHaveLength(1); // Only for active request
  });

  it('does not show cancel button when onCancelRequest is not provided', () => {
    render(
      <RequestHistory
        requests={mockRequests}
        onViewRequest={mockOnViewRequest}
      />
    );

    expect(screen.queryByText('Cancel')).not.toBeInTheDocument();
  });

  it('calls onCancelRequest when Cancel button is clicked', () => {
    render(
      <RequestHistory
        requests={mockRequests}
        onViewRequest={mockOnViewRequest}
        onCancelRequest={mockOnCancelRequest}
      />
    );

    const cancelButton = screen.getByText('Cancel');
    fireEvent.click(cancelButton);

    expect(mockOnCancelRequest).toHaveBeenCalledWith('req1');
  });

  it('sorts requests by creation date (newest first)', () => {
    const unsortedRequests = [...mockRequests].reverse();

    render(
      <RequestHistory
        requests={unsortedRequests}
        onViewRequest={mockOnViewRequest}
      />
    );

    const requestElements = screen.getAllByText(/Blood -/);
    // First should be the newer request (req1)
    expect(requestElements[0]).toHaveTextContent('A+ Blood');
  });

  it('displays description preview', () => {
    render(
      <RequestHistory
        requests={mockRequests}
        onViewRequest={mockOnViewRequest}
      />
    );

    expect(screen.getByText('Urgent blood needed for surgery')).toBeInTheDocument();
    expect(screen.getByText('Emergency blood needed')).toBeInTheDocument();
  });

  it('handles requests with multiple contacted donors', () => {
    const requestWithMultipleDonors: BloodRequest[] = [
      {
        ...mockRequests[0],
        matchedDonors: [
          { donorId: 'donor1', contactedAt: '2024-01-15T10:00:00Z', status: 'accepted' },
          { donorId: 'donor2', contactedAt: '2024-01-15T11:00:00Z', status: 'contacted' },
          { donorId: 'donor3', contactedAt: '2024-01-15T12:00:00Z', status: 'rejected' },
        ],
      },
    ];

    render(
      <RequestHistory
        requests={requestWithMultipleDonors}
        onViewRequest={mockOnViewRequest}
      />
    );

    expect(screen.getByText('3 donors contacted')).toBeInTheDocument();
    expect(screen.getByText('1 accepted')).toBeInTheDocument();
  });
});
