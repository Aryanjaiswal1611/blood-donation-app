import { useState } from 'react';
import { motion } from 'framer-motion';
import { BloodGroup, UrgencyLevel } from '../../types';
import { CreateBloodRequestData } from '../../services/seekerService';
import LoadingSpinner from '../common/LoadingSpinner';

interface BloodRequestFormProps {
  onSubmit: (data: CreateBloodRequestData) => Promise<void>;
  onCancel?: () => void;
  initialData?: Partial<CreateBloodRequestData>;
}

const BloodRequestForm = ({ onSubmit, onCancel, initialData }: BloodRequestFormProps) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [formData, setFormData] = useState<CreateBloodRequestData>({
    bloodGroup: initialData?.bloodGroup || 'A+',
    urgencyLevel: initialData?.urgencyLevel || 'medium',
    unitsNeeded: initialData?.unitsNeeded || 1,
    location: {
      hospital: initialData?.location?.hospital || '',
      address: initialData?.location?.address || '',
      city: initialData?.location?.city || '',
      coordinates: initialData?.location?.coordinates || [0, 0],
    },
    patientInfo: {
      age: initialData?.patientInfo?.age || 0,
      gender: initialData?.patientInfo?.gender || 'prefer-not-to-say',
      condition: initialData?.patientInfo?.condition || '',
    },
    description: initialData?.description || '',
  });

  const bloodGroups: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  const urgencyLevels: { value: UrgencyLevel; label: string; color: string }[] = [
    { value: 'low', label: 'Low', color: 'text-green-600 dark:text-green-400' },
    { value: 'medium', label: 'Medium', color: 'text-yellow-600 dark:text-yellow-400' },
    { value: 'high', label: 'High', color: 'text-orange-600 dark:text-orange-400' },
    { value: 'emergency', label: 'Emergency', color: 'text-red-600 dark:text-red-400' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Validation
    if (!formData.location.hospital.trim()) {
      setError('Hospital name is required');
      return;
    }

    if (!formData.location.city.trim()) {
      setError('City is required');
      return;
    }

    if (!formData.description.trim() || formData.description.length < 10) {
      setError('Description must be at least 10 characters');
      return;
    }

    if (formData.unitsNeeded < 1) {
      setError('Units needed must be at least 1');
      return;
    }

    if (formData.patientInfo.age < 0 || formData.patientInfo.age > 150) {
      setError('Please enter a valid age');
      return;
    }

    setLoading(true);
    try {
      await onSubmit(formData);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to submit blood request');
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.form
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="card p-6 space-y-6"
      onSubmit={handleSubmit}
    >
      <h2 className="text-2xl font-bold">Create Blood Request</h2>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 px-4 py-3 rounded">
          {error}
        </div>
      )}

      {/* Blood Group and Urgency */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium mb-2">Blood Group *</label>
          <select
            value={formData.bloodGroup}
            onChange={(e) => setFormData({ ...formData, bloodGroup: e.target.value as BloodGroup })}
            className="input w-full"
            required
          >
            {bloodGroups.map((group) => (
              <option key={group} value={group}>
                {group}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">Urgency Level *</label>
          <select
            value={formData.urgencyLevel}
            onChange={(e) =>
              setFormData({ ...formData, urgencyLevel: e.target.value as UrgencyLevel })
            }
            className="input w-full"
            required
          >
            {urgencyLevels.map((level) => (
              <option key={level.value} value={level.value}>
                {level.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Units Needed */}
      <div>
        <label className="block text-sm font-medium mb-2">Units Needed *</label>
        <input
          type="number"
          min="1"
          max="10"
          value={formData.unitsNeeded}
          onChange={(e) => setFormData({ ...formData, unitsNeeded: parseInt(e.target.value) })}
          className="input w-full"
          required
        />
      </div>

      {/* Location Information */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold">Location Information</h3>
        
        <div>
          <label className="block text-sm font-medium mb-2">Hospital Name *</label>
          <input
            type="text"
            value={formData.location.hospital}
            onChange={(e) =>
              setFormData({
                ...formData,
                location: { ...formData.location, hospital: e.target.value },
              })
            }
            className="input w-full"
            placeholder="e.g., City General Hospital"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">Address</label>
          <input
            type="text"
            value={formData.location.address}
            onChange={(e) =>
              setFormData({
                ...formData,
                location: { ...formData.location, address: e.target.value },
              })
            }
            className="input w-full"
            placeholder="Street address"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">City *</label>
          <input
            type="text"
            value={formData.location.city}
            onChange={(e) =>
              setFormData({
                ...formData,
                location: { ...formData.location, city: e.target.value },
              })
            }
            className="input w-full"
            placeholder="City name"
            required
          />
        </div>
      </div>

      {/* Patient Information */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold">Patient Information</h3>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-2">Age</label>
            <input
              type="number"
              min="0"
              max="150"
              value={formData.patientInfo.age || ''}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  patientInfo: { ...formData.patientInfo, age: parseInt(e.target.value) || 0 },
                })
              }
              className="input w-full"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Gender</label>
            <select
              value={formData.patientInfo.gender}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  patientInfo: { ...formData.patientInfo, gender: e.target.value },
                })
              }
              className="input w-full"
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
              <option value="prefer-not-to-say">Prefer not to say</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">Medical Condition</label>
          <input
            type="text"
            value={formData.patientInfo.condition}
            onChange={(e) =>
              setFormData({
                ...formData,
                patientInfo: { ...formData.patientInfo, condition: e.target.value },
              })
            }
            className="input w-full"
            placeholder="Brief description of condition"
          />
        </div>
      </div>

      {/* Description */}
      <div>
        <label className="block text-sm font-medium mb-2">
          Description * (minimum 10 characters)
        </label>
        <textarea
          value={formData.description}
          onChange={(e) => setFormData({ ...formData, description: e.target.value })}
          className="input w-full"
          rows={4}
          placeholder="Provide details about the blood requirement, urgency, and any other relevant information..."
          required
          minLength={10}
        />
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          {formData.description.length} characters
        </p>
      </div>

      {/* Action Buttons */}
      <div className="flex gap-4">
        <button
          type="submit"
          disabled={loading}
          className="btn-primary flex-1 flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <LoadingSpinner size="sm" fullScreen={false} />
              <span>Submitting...</span>
            </>
          ) : (
            'Submit Request'
          )}
        </button>

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="btn-secondary"
          >
            Cancel
          </button>
        )}
      </div>
    </motion.form>
  );
};

export default BloodRequestForm;
