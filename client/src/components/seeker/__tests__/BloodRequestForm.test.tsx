import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import BloodRequestForm from '../BloodRequestForm';
import { CreateBloodRequestData } from '../../../services/seekerService';

describe('BloodRequestForm', () => {
  const mockOnSubmit = jest.fn();
  const mockOnCancel = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the form with all required fields', () => {
    render(<BloodRequestForm onSubmit={mockOnSubmit} />);

    expect(screen.getByText('Create Blood Request')).toBeInTheDocument();
    expect(screen.getByText(/Blood Group/i)).toBeInTheDocument();
    expect(screen.getByText(/Urgency Level/i)).toBeInTheDocument();
    expect(screen.getByText(/Units Needed/i)).toBeInTheDocument();
    expect(screen.getByText(/Hospital Name/i)).toBeInTheDocument();
    expect(screen.getByText(/City/i)).toBeInTheDocument();
    expect(screen.getByText(/Description/i)).toBeInTheDocument();
  });

  it('validates required fields before submission', async () => {
    render(<BloodRequestForm onSubmit={mockOnSubmit} />);

    const submitButton = screen.getByText('Submit Request');
    fireEvent.click(submitButton);

    // Wait a bit for validation to potentially trigger
    await new Promise(resolve => setTimeout(resolve, 100));

    // The form should not call onSubmit if validation fails
    expect(mockOnSubmit).not.toHaveBeenCalled();
  });

  it('validates description minimum length', async () => {
    render(<BloodRequestForm onSubmit={mockOnSubmit} />);

    const hospitalInput = screen.getByPlaceholderText(/City General Hospital/i);
    const cityInput = screen.getByPlaceholderText(/City name/i);
    const descriptionInput = screen.getByPlaceholderText(/Provide details about the blood requirement/i);

    fireEvent.change(hospitalInput, { target: { value: 'Test Hospital' } });
    fireEvent.change(cityInput, { target: { value: 'Test City' } });
    fireEvent.change(descriptionInput, { target: { value: 'Short' } });

    const submitButton = screen.getByText('Submit Request');
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText(/Description must be at least 10 characters/i)).toBeInTheDocument();
    });

    expect(mockOnSubmit).not.toHaveBeenCalled();
  });

  it('submits form with valid data', async () => {
    mockOnSubmit.mockResolvedValue(undefined);

    render(<BloodRequestForm onSubmit={mockOnSubmit} />);

    // Fill in required fields using placeholder text
    const hospitalInput = screen.getByPlaceholderText(/City General Hospital/i);
    const cityInput = screen.getByPlaceholderText(/City name/i);
    const descriptionInput = screen.getByPlaceholderText(/Provide details about the blood requirement/i);

    fireEvent.change(hospitalInput, { target: { value: 'City General Hospital' } });
    fireEvent.change(cityInput, { target: { value: 'New York' } });
    fireEvent.change(descriptionInput, { target: { value: 'Urgent blood needed for surgery patient' } });

    const submitButton = screen.getByText('Submit Request');
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          bloodGroup: 'A+',
          urgencyLevel: 'medium',
          unitsNeeded: 1,
          location: expect.objectContaining({
            hospital: 'City General Hospital',
            city: 'New York',
          }),
          description: 'Urgent blood needed for surgery patient',
        })
      );
    });
  });

  it('allows changing blood group and urgency level', () => {
    render(<BloodRequestForm onSubmit={mockOnSubmit} />);

    // Get all select elements
    const selects = screen.getAllByRole('combobox');
    const bloodGroupSelect = selects[0]; // First select is blood group
    const urgencySelect = selects[1]; // Second select is urgency level

    fireEvent.change(bloodGroupSelect, { target: { value: 'O-' } });
    fireEvent.change(urgencySelect, { target: { value: 'emergency' } });

    expect(bloodGroupSelect).toHaveValue('O-');
    expect(urgencySelect).toHaveValue('emergency');
  });

  it('displays cancel button when onCancel is provided', () => {
    render(<BloodRequestForm onSubmit={mockOnSubmit} onCancel={mockOnCancel} />);

    const cancelButton = screen.getByText('Cancel');
    expect(cancelButton).toBeInTheDocument();

    fireEvent.click(cancelButton);
    expect(mockOnCancel).toHaveBeenCalled();
  });

  it('does not display cancel button when onCancel is not provided', () => {
    render(<BloodRequestForm onSubmit={mockOnSubmit} />);

    expect(screen.queryByText('Cancel')).not.toBeInTheDocument();
  });

  it('shows loading state during submission', async () => {
    mockOnSubmit.mockImplementation(
      () => new Promise((resolve) => setTimeout(resolve, 100))
    );

    render(<BloodRequestForm onSubmit={mockOnSubmit} />);

    // Fill in required fields using placeholder text
    const hospitalInput = screen.getByPlaceholderText(/City General Hospital/i);
    const cityInput = screen.getByPlaceholderText(/City name/i);
    const descriptionInput = screen.getByPlaceholderText(/Provide details about the blood requirement/i);

    fireEvent.change(hospitalInput, { target: { value: 'Test Hospital' } });
    fireEvent.change(cityInput, { target: { value: 'Test City' } });
    fireEvent.change(descriptionInput, { target: { value: 'Test description for blood request' } });

    const submitButton = screen.getByText('Submit Request');
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText('Submitting...')).toBeInTheDocument();
    });
  });

  it('displays error message on submission failure', async () => {
    const errorMessage = 'Failed to create blood request';
    mockOnSubmit.mockRejectedValue({
      response: { data: { message: errorMessage } },
    });

    render(<BloodRequestForm onSubmit={mockOnSubmit} />);

    // Fill in required fields using placeholder text
    const hospitalInput = screen.getByPlaceholderText(/City General Hospital/i);
    const cityInput = screen.getByPlaceholderText(/City name/i);
    const descriptionInput = screen.getByPlaceholderText(/Provide details about the blood requirement/i);

    fireEvent.change(hospitalInput, { target: { value: 'Test Hospital' } });
    fireEvent.change(cityInput, { target: { value: 'Test City' } });
    fireEvent.change(descriptionInput, { target: { value: 'Test description for blood request' } });

    const submitButton = screen.getByText('Submit Request');
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText(errorMessage)).toBeInTheDocument();
    });
  });

  it('populates form with initial data when provided', () => {
    const initialData: Partial<CreateBloodRequestData> = {
      bloodGroup: 'AB+',
      urgencyLevel: 'high',
      unitsNeeded: 3,
      location: {
        hospital: 'Memorial Hospital',
        address: '123 Main St',
        city: 'Boston',
        coordinates: [-71.0589, 42.3601],
      },
      description: 'Emergency blood needed',
    };

    render(<BloodRequestForm onSubmit={mockOnSubmit} initialData={initialData} />);

    // Check that values are populated
    const selects = screen.getAllByRole('combobox');
    expect(selects[0]).toHaveValue('AB+'); // Blood group
    expect(selects[1]).toHaveValue('high'); // Urgency level
    
    expect(screen.getByDisplayValue('3')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Memorial Hospital')).toBeInTheDocument();
    expect(screen.getByDisplayValue('123 Main St')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Boston')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Emergency blood needed')).toBeInTheDocument();
  });
});
