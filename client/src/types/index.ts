// User types
export type UserRole = 'donor' | 'seeker' | 'admin';
export type BloodGroup =
  | 'A+'
  | 'A-'
  | 'B+'
  | 'B-'
  | 'AB+'
  | 'AB-'
  | 'O+'
  | 'O-';

export interface User {
  _id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  isVerified: boolean;
  isActive: boolean;
  location: {
    city: string;
    state: string;
    country: string;
    coordinates?: [number, number]; // [longitude, latitude]
  };
  createdAt: string;
  updatedAt: string;
}

// Auth types
export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterData {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  bloodGroup?: BloodGroup;
  location: {
    city: string;
    state: string;
    country: string;
  };
}

export interface AuthResponse {
  user: User;
  accessToken: string;
}

// Donor types
export interface DonorProfile {
  _id: string;
  userId: string;
  bloodGroup: BloodGroup;
  lastDonationDate?: string;
  isAvailable: boolean;
  donationCount: number;
  trustScore: number;
  medicalClearance?: {
    isCleared: boolean;
    clearanceDate: string;
    expiryDate: string;
  };
  preferences: {
    maxDistance: number;
    emergencyOnly: boolean;
    preferredTimes: string[];
  };
  responseStats: {
    averageResponseTime: number;
    acceptanceRate: number;
  };
}

// Blood Request types
export type UrgencyLevel = 'low' | 'medium' | 'high' | 'emergency';
export type RequestStatus = 'active' | 'fulfilled' | 'cancelled' | 'expired';

export interface BloodRequest {
  _id: string;
  seekerId: string;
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
  enhancedDescription?: string;
  status: RequestStatus;
  expiresAt: string;
  matchedDonors: MatchedDonor[];
  createdAt: string;
  updatedAt: string;
}

export interface MatchedDonor {
  donorId: string;
  contactedAt: string;
  status: 'contacted' | 'accepted' | 'rejected' | 'expired';
  chatRoomId?: string;
}

// Chat types
export interface ChatRoom {
  _id: string;
  requestId: string;
  donorId: string;
  seekerId: string;
  status: 'active' | 'archived' | 'blocked';
  lastActivity: string;
  createdAt: string;
  unreadCount?: number;
  participants?: {
    donor?: {
      _id: string;
      firstName: string;
      lastName: string;
      role: string;
    };
    seeker?: {
      _id: string;
      firstName: string;
      lastName: string;
      role: string;
    };
  };
  bloodRequest?: {
    _id: string;
    bloodGroup: BloodGroup;
    urgencyLevel: UrgencyLevel;
    unitsNeeded: number;
    status: RequestStatus;
  };
}

export interface Message {
  _id: string;
  roomId: string;
  senderId: string;
  sender?: {
    _id: string;
    firstName: string;
    lastName: string;
    role: string;
  };
  content: string; // Decrypted on client
  messageType: 'text' | 'system' | 'request_update';
  isRead: boolean;
  timestamp: string;
  deliveryStatus?: 'sent' | 'delivered' | 'read' | 'failed';
  clientMessageId?: string;
}

export interface TypingIndicator {
  userId: string;
  userRole: string;
  isTyping: boolean;
}

// API Response types
export interface ApiError {
  message: string;
  code?: string;
  details?: unknown;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
