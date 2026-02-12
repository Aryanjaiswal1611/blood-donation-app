import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AvailabilityToggle from '../AvailabilityToggle';

describe('AvailabilityToggle', () => {
  it('renders available status correctly', () => {
    const mockToggle = jest.fn();
    render(<AvailabilityToggle isAvailable={true} onToggle={mockToggle} />);

    expect(screen.getByText(/currently available/i)).toBeInTheDocument();
  });

  it('renders unavailable status correctly', () => {
    const mockToggle = jest.fn();
    render(<AvailabilityToggle isAvailable={false} onToggle={mockToggle} />);

    expect(screen.getByText(/currently unavailable/i)).toBeInTheDocument();
    expect(screen.getByText(/won't receive any donation requests/i)).toBeInTheDocument();
  });

  it('calls onToggle when button is clicked', async () => {
    const mockToggle = jest.fn().mockResolvedValue(undefined);
    render(<AvailabilityToggle isAvailable={true} onToggle={mockToggle} />);

    const toggleButton = screen.getByRole('button');
    fireEvent.click(toggleButton);

    await waitFor(() => {
      expect(mockToggle).toHaveBeenCalledWith(false);
    });
  });

  it('disables toggle when loading', () => {
    const mockToggle = jest.fn();
    render(<AvailabilityToggle isAvailable={true} onToggle={mockToggle} isLoading={true} />);

    const toggleButton = screen.getByRole('button');
    expect(toggleButton).toBeDisabled();
  });

  it('does not call onToggle when disabled', () => {
    const mockToggle = jest.fn();
    render(<AvailabilityToggle isAvailable={true} onToggle={mockToggle} isLoading={true} />);

    const toggleButton = screen.getByRole('button');
    fireEvent.click(toggleButton);

    expect(mockToggle).not.toHaveBeenCalled();
  });
});
