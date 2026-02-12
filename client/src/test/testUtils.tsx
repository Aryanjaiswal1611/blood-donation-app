/**
 * Test Utilities for Client-Side Testing
 * 
 * Provides common test helpers, fixtures, and utilities for React component testing
 */

import React, { ReactElement } from 'react';
import { render, RenderOptions } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * Create a new QueryClient for each test to ensure isolation
 */
export const createTestQueryClient = () => {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false, // Disable retries in tests
        cacheTime: 0, // Disable caching in tests
      },
      mutations: {
        retry: false,
      },
    },
  });
};

/**
 * Custom render function that includes common providers
 */
interface CustomRenderOptions extends Omit<RenderOptions, 'wrapper'> {
  queryClient?: QueryClient;
  initialRoute?: string;
}

export const renderWithProviders = (
  ui: ReactElement,
  {
    queryClient = createTestQueryClient(),
    initialRoute = '/',
    ...renderOptions
  }: CustomRenderOptions = {}
) => {
  // Set initial route if specified
  if (initialRoute !== '/') {
    window.history.pushState({}, 'Test page', initialRoute);
  }

  const Wrapper = ({ children }: { children: React.ReactNode }) => {
    return (
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>{children}</BrowserRouter>
      </QueryClientProvider>
    );
  };

  return {
    ...render(ui, { wrapper: Wrapper, ...renderOptions }),
    queryClient,
  };
};

/**
 * Mock user data for testing
 */
export const mockUser = {
  _id: '507f1f77bcf86cd799439011',
  email: 'test@example.com',
  firstName: 'Test',
  lastName: 'User',
  role: 'donor' as const,
  isVerified: true,
  isActive: true,
  location: {
    city: 'Test City',
    state: 'Test State',
    country: 'Test Country',
    coordinates: [0, 0] as [number, number],
  },
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

/**
 * Mock donor profile data
 */
export const mockDonorProfile = {
  _id: '507f1f77bcf86cd799439012',
  userId: mockUser._id,
  bloodGroup: 'O+' as const,
  lastDonationDate: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(), // 60 days ago
  isAvailable: true,
  donationCount: 5,
  trustScore: 75,
  medicalClearance: {
    isCleared: true,
    clearanceDate: new Date().toISOString(),
    expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
  },
  preferences: {
    maxDistance: 25,
    emergencyOnly: false,
    preferredTimes: ['morning', 'afternoon'],
  },
  responseStats: {
    averageResponseTime: 30,
    acceptanceRate: 80,
  },
};

/**
 * Mock blood request data
 */
export const mockBloodRequest = {
  _id: '507f1f77bcf86cd799439013',
  seekerId: '507f1f77bcf86cd799439014',
  bloodGroup: 'O+' as const,
  urgencyLevel: 'medium' as const,
  unitsNeeded: 2,
  location: {
    hospital: 'Test Hospital',
    address: '123 Test St',
    city: 'Test City',
    coordinates: [0, 0] as [number, number],
  },
  patientInfo: {
    age: 35,
    gender: 'male',
    condition: 'Surgery',
  },
  description: 'Urgent blood needed for surgery',
  status: 'active' as const,
  expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  matchedDonors: [],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

/**
 * Mock matched donor data
 */
export const mockMatchedDonor = {
  donor: mockDonorProfile,
  user: mockUser,
  distance: 5.2,
  trustScore: 75,
  lastDonation: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
  compatibilityScore: 95,
  overallRank: 1,
};

/**
 * Mock chat message data
 */
export const mockChatMessage = {
  _id: '507f1f77bcf86cd799439015',
  roomId: '507f1f77bcf86cd799439016',
  senderId: mockUser._id,
  content: 'Hello, I can donate blood',
  messageType: 'text' as const,
  isRead: false,
  timestamp: new Date().toISOString(),
};

/**
 * Mock notification data
 */
export const mockNotification = {
  _id: '507f1f77bcf86cd799439017',
  userId: mockUser._id,
  type: 'blood_request' as const,
  title: 'New Blood Request',
  message: 'A new blood request matches your profile',
  isRead: false,
  createdAt: new Date().toISOString(),
};

/**
 * Mock localStorage
 */
export const mockLocalStorage = () => {
  const store: Record<string, string> = {};

  return {
    getItem: jest.fn((key: string) => store[key] || null),
    setItem: jest.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: jest.fn((key: string) => {
      delete store[key];
    }),
    clear: jest.fn(() => {
      Object.keys(store).forEach(key => delete store[key]);
    }),
  };
};

/**
 * Mock fetch API
 */
export const mockFetch = (response: any, status: number = 200) => {
  return jest.fn(() =>
    Promise.resolve({
      ok: status >= 200 && status < 300,
      status,
      json: () => Promise.resolve(response),
      text: () => Promise.resolve(JSON.stringify(response)),
    })
  ) as jest.Mock;
};

/**
 * Mock axios response
 */
export const mockAxiosResponse = (data: any, status: number = 200) => {
  return {
    data,
    status,
    statusText: 'OK',
    headers: {},
    config: {} as any,
  };
};

/**
 * Mock axios error
 */
export const mockAxiosError = (message: string, status: number = 400) => {
  return {
    response: {
      data: { message },
      status,
      statusText: 'Bad Request',
      headers: {},
      config: {} as any,
    },
    message,
    isAxiosError: true,
  };
};

/**
 * Wait for async operations to complete
 */
export const waitFor = (ms: number = 0): Promise<void> => {
  return new Promise(resolve => setTimeout(resolve, ms));
};

/**
 * Mock IntersectionObserver
 */
export const mockIntersectionObserver = () => {
  const mockIntersectionObserver = jest.fn();
  mockIntersectionObserver.mockReturnValue({
    observe: jest.fn(),
    unobserve: jest.fn(),
    disconnect: jest.fn(),
  });
  window.IntersectionObserver = mockIntersectionObserver as any;
};

/**
 * Mock ResizeObserver
 */
export const mockResizeObserver = () => {
  const mockResizeObserver = jest.fn();
  mockResizeObserver.mockReturnValue({
    observe: jest.fn(),
    unobserve: jest.fn(),
    disconnect: jest.fn(),
  });
  window.ResizeObserver = mockResizeObserver as any;
};

/**
 * Mock geolocation API
 */
export const mockGeolocation = (coords: { latitude: number; longitude: number }) => {
  const mockGeolocation = {
    getCurrentPosition: jest.fn((success) =>
      success({
        coords: {
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: 10,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
        },
        timestamp: Date.now(),
      })
    ),
    watchPosition: jest.fn(),
    clearWatch: jest.fn(),
  };
  Object.defineProperty(navigator, 'geolocation', {
    value: mockGeolocation,
    writable: true,
  });
  return mockGeolocation;
};

/**
 * Mock Socket.IO client
 */
export const mockSocketClient = () => {
  const listeners: Record<string, Function[]> = {};

  return {
    on: jest.fn((event: string, handler: Function) => {
      if (!listeners[event]) {
        listeners[event] = [];
      }
      listeners[event].push(handler);
    }),
    off: jest.fn((event: string, handler?: Function) => {
      if (handler) {
        listeners[event] = listeners[event]?.filter(h => h !== handler) || [];
      } else {
        delete listeners[event];
      }
    }),
    emit: jest.fn((event: string, data: any) => {
      // Mock emit
    }),
    connect: jest.fn(),
    disconnect: jest.fn(),
    connected: true,
    // Helper to trigger events in tests
    trigger: (event: string, data: any) => {
      listeners[event]?.forEach(handler => handler(data));
    },
  };
};

/**
 * Create mock file for file upload testing
 */
export const createMockFile = (
  name: string = 'test.jpg',
  size: number = 1024,
  type: string = 'image/jpeg'
): File => {
  const blob = new Blob(['a'.repeat(size)], { type });
  return new File([blob], name, { type });
};

/**
 * All blood groups for testing
 */
export const ALL_BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

/**
 * All urgency levels for testing
 */
export const ALL_URGENCY_LEVELS = ['low', 'medium', 'high', 'emergency'] as const;

/**
 * All user roles for testing
 */
export const ALL_USER_ROLES = ['donor', 'seeker', 'admin'] as const;
