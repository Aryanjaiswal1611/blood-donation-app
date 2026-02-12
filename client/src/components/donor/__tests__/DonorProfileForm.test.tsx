import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import DonorProfileForm from '../DonorProfileForm';
import { UpdateDonorProfileData } from '../../../services/donorService';

describe('DonorProfileForm', () => {
  it('renders form with initial data', () => {
    const initialData: UpdateDonorProfileData = {
      bloodGroup: 'A+',
      maxDistance: 30,
      emergencyOnly: false,
      preferredTimes: ['morning', 'evening'],
    };

    const mockSubmit = jest.fn();
    render(<DonorProfileForm initialData={initialData} onSubmit={mockSubmit} />);

    expect(screen.getByDisplayValue('A+')).toBeInTheDocument();
    expect(screen.getByText(/Maximum Distance \(km\): 30/i)).toBeInTheDocument();
  });

  it('submits form with updated data', async () => {
    const mockSubmit = jest.fn().mockResolvedValue(undefined);
    render(<DonorProfileForm onSubmit={mockSubmit} />);

    const submitButton = screen.getByText('Save Profile');
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(mockSubmit).toHaveBeenCalled();
    });
  });

  it('toggles preferred times correctly', () => {
    const mockSubmit = jest.fn();
    render(<DonorProfileForm onSubmit={mockSubmit} />);

    const morningButton = screen.getByText('Morning');
    fireEvent.click(morningButton);

    expect(morningButton).toHaveClass('bg-primary-600');
  });

  it('updates max distance slider', () => {
    const mockSubmit = jest.fn();
    render(<DonorProfileForm onSubmit={mockSubmit} />);

    const slider = screen.getByRole('slider');
    fireEvent.change(slider, { target: { value: '50' } });

    expect(screen.getByText(/Maximum Distance \(km\): 50/i)).toBeInTheDocument();
  });

  it('disables submit button when loading', () => {
    const mockSubmit = jest.fn();
    render(<DonorProfileForm onSubmit={mockSubmit} isLoading={true} />);

    const submitButton = screen.getByText('Saving...');
    expect(submitButton).toBeDisabled();
  });
});
