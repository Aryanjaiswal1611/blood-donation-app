import api from '../config/api';
import { BloodRequest, BloodGroup, UrgencyLevel } from '../types';

export interface CreateBloodRequestData {
  bloodGroup: BloodGroup;
  urgencyLevel: UrgencyLevel;
  unitsNeeded: number;
  location: {
    hospital: string;
    address: string;
    city: string;
    coordinates: [number, number];
  };
  patientInfo: {
    age: number;
    gender: string;
    condition: string;
  };
  description: string;
}

export interface RankedDonor {
  donor: {
    _id: string;
    userId: string;
    bloodGroup: BloodGroup;
    lastDonationDate?: string;
    isAvailable: boolean;
    donationCount: number;
    trustScore: number;
  };
  user: {
    firstName: string;
    lastName: string;
    location: {
      city: string;
      state: string;
    };
  };
  distance: number;
  trustScore: number;
  lastDonation?: string;
  compatibilityScore: number;
  overallRank: number;
}

export const seekerService = {
  // Create a new blood request
  async createBloodRequest(data: CreateBloodRequestData): Promise<BloodRequest> {
    const response = await api.post('/requests', data);
    return response.data.data;
  },

  // Get all blood requests for the current seeker
  async getMyRequests(): Promise<BloodRequest[]> {
    const response = await api.get('/requests');
    return response.data.data.requests;
  },

  // Get a specific blood request
  async getBloodRequest(requestId: string): Promise<BloodRequest> {
    const response = await api.get(`/requests/${requestId}`);
    return response.data.data;
  },

  // Update a blood request
  async updateBloodRequest(
    requestId: string,
    updates: Partial<CreateBloodRequestData>
  ): Promise<BloodRequest> {
    const response = await api.put(`/requests/${requestId}`, updates);
    return response.data.data;
  },

  // Cancel a blood request
  async cancelBloodRequest(requestId: string): Promise<BloodRequest> {
    const response = await api.delete(`/requests/${requestId}`);
    return response.data.data;
  },

  // Get matched donors for a request
  async getMatchedDonors(requestId: string, maxDistance?: number): Promise<RankedDonor[]> {
    const params = maxDistance ? { maxDistance } : {};
    const response = await api.get(`/requests/${requestId}/matches`, { params });
    return response.data.data;
  },

  // Contact a donor
  async contactDonor(requestId: string, donorId: string): Promise<BloodRequest> {
    const response = await api.post(`/requests/${requestId}/contact-donor`, { donorId });
    return response.data.data;
  },

  // Trigger emergency notifications
  async triggerEmergencyNotifications(requestId: string): Promise<any> {
    const response = await api.post(`/requests/${requestId}/emergency-notify`);
    return response.data.data;
  },

  // Get AI enhancement suggestions
  async getEnhancementSuggestions(requestId: string): Promise<any> {
    const response = await api.get(`/requests/${requestId}/enhancement-suggestions`);
    return response.data.data;
  },

  // Apply AI enhancements
  async applyEnhancements(
    requestId: string,
    applyEnhancedText: boolean = true,
    applyDetectedUrgency: boolean = false
  ): Promise<BloodRequest> {
    const response = await api.post(`/requests/${requestId}/apply-enhancements`, {
      applyEnhancedText,
      applyDetectedUrgency,
    });
    return response.data.data;
  },
};
