import apiClient from '../config/api';
import { DonorProfile, BloodGroup } from '../types';

export interface CreateDonorProfileData {
  bloodGroup: BloodGroup;
  maxDistance?: number;
  emergencyOnly?: boolean;
  preferredTimes?: string[];
}

export interface UpdateDonorProfileData {
  bloodGroup?: BloodGroup;
  isAvailable?: boolean;
  maxDistance?: number;
  emergencyOnly?: boolean;
  preferredTimes?: string[];
  medicalClearance?: {
    isCleared: boolean;
    clearanceDate?: string;
    expiryDate?: string;
  };
}

export interface UpdateLocationData {
  city: string;
  state: string;
  country: string;
  coordinates: [number, number];
}

export interface DonationHistoryData {
  profile: DonorProfile;
  lastDonationDate?: string;
  donationCount: number;
  daysSinceLastDonation: number;
  isEligible: boolean;
}

export const donorService = {
  async createProfile(data: CreateDonorProfileData): Promise<DonorProfile> {
    const response = await apiClient.post('/donors/profile', data);
    return response.data.data;
  },

  async getProfile(): Promise<DonorProfile> {
    const response = await apiClient.get('/donors/profile');
    return response.data.data;
  },

  async updateProfile(data: UpdateDonorProfileData): Promise<DonorProfile> {
    const response = await apiClient.put('/donors/profile', data);
    return response.data.data;
  },

  async updateAvailability(isAvailable: boolean): Promise<{ isAvailable: boolean }> {
    const response = await apiClient.put('/donors/availability', { isAvailable });
    return response.data.data;
  },

  async updateLocation(data: UpdateLocationData): Promise<{ user: any; profile: DonorProfile }> {
    const response = await apiClient.put('/donors/location', data);
    return response.data.data;
  },

  async getDonationHistory(): Promise<DonationHistoryData> {
    const response = await apiClient.get('/donors/history');
    return response.data.data;
  },

  async recordDonation(data: {
    date: string;
    location: string;
    bloodType: BloodGroup;
    unitsCollected: number;
    notes?: string;
  }): Promise<any> {
    const response = await apiClient.post('/donors/donation', data);
    return response.data.data;
  },
};
