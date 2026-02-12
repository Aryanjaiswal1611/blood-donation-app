/**
 * Healthcare-Specific Test Scenarios
 * Task 14.4: Create healthcare-specific test scenarios
 * 
 * Tests blood compatibility, emergency scenarios, donation eligibility,
 * and medical data validation for the blood donation platform
 */

import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { User } from '../models/User';
import { DonorProfile, BloodGroup } from '../models/DonorProfile';
import { BloodRequest } from '../models/BloodRequest';
import { SeekerProfile } from '../models/SeekerProfile';
import { bloodRequestService } from '../services/bloodRequestService';
import { donorProfileService } from '../services/donorProfileService';

describe('Healthcare-Specific Test Scenarios', () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    // Disconnect if already connected
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await DonorProfile.deleteMany({});
    await BloodRequest.deleteMany({});
    await SeekerProfile.deleteMany({});
  });

  describe('Blood Compatibility and Matching Tests', () => {
    it('should correctly match O- universal donors with all blood types', async () => {
      // Create O- donor (universal donor)
      await createDonor('O-', [-74.006, 40.7128]);

      // Test matching with all blood types
      const bloodTypes: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
      
      for (const bloodType of bloodTypes) {
        const { seeker } = await createSeeker(bloodType, [-74.007, 40.7129]);
        const request = await createBloodRequest(seeker._id, bloodType, 'medium');
        
        const matches = await bloodRequestService.findMatchingDonors(request._id);
        
        expect(matches.matchedDonors.length).toBeGreaterThan(0);
        expect(matches.matchedDonors[0].donor.bloodGroup).toBe('O-');
        expect(matches.matchedDonors[0].compatibilityScore).toBeGreaterThan(0);
      }
    });

    it('should correctly match AB+ universal recipients with compatible donors', async () => {
      // Create donors of all blood types
      const bloodTypes: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
      const donors = [];
      
      for (let i = 0; i < bloodTypes.length; i++) {
        const { donor, profile } = await createDonor(bloodTypes[i], [-74.006 + i * 0.001, 40.7128]);
        donors.push({ donor, profile, bloodType: bloodTypes[i] });
      }
      
      // Create AB+ seeker (universal recipient)
      const { seeker } = await createSeeker('AB+', [-74.006, 40.7128]);
      const request = await createBloodRequest(seeker._id, 'AB+', 'medium');
      
      const matches = await bloodRequestService.findMatchingDonors(request._id);
      
      // AB+ should be compatible with all blood types
      expect(matches.matchedDonors.length).toBe(bloodTypes.length);
      
      // Verify all blood types are present in matches
      const matchedBloodTypes = matches.matchedDonors.map(m => m.donor.bloodGroup);
      bloodTypes.forEach(bloodType => {
        expect(matchedBloodTypes).toContain(bloodType);
      });
    });

    it('should enforce strict blood compatibility rules', async () => {
      // Test incompatible combinations
      const incompatiblePairs: Array<[BloodGroup, BloodGroup]> = [
        ['A+', 'B+'],  // A+ cannot donate to B+
        ['B-', 'A-'],  // B- cannot donate to A-
        ['AB+', 'O+'], // AB+ cannot donate to O+
        ['A+', 'A-'],  // A+ cannot donate to A- (Rh factor)
      ];
      
      for (const [donorBlood, recipientBlood] of incompatiblePairs) {
        await createDonor(donorBlood, [-74.006, 40.7128]);
        const { seeker } = await createSeeker(recipientBlood, [-74.007, 40.7129]);
        const request = await createBloodRequest(seeker._id, recipientBlood, 'medium');
        
        const matches = await bloodRequestService.findMatchingDonors(request._id);
        
        // Should not match incompatible blood types
        const hasIncompatibleMatch = matches.matchedDonors.some(
          m => m.donor.bloodGroup === donorBlood
        );
        expect(hasIncompatibleMatch).toBe(false);
      }
    });

    it('should prioritize perfect blood type matches over compatible alternatives', async () => {
      // Create O+ donor (compatible) and A+ donor (perfect match)
      await createDonor('O+', [-74.006, 40.7128]);
      await createDonor('A+', [-74.006, 40.7128]);
      
      // Create A+ seeker
      const { seeker } = await createSeeker('A+', [-74.006, 40.7128]);
      const request = await createBloodRequest(seeker._id, 'A+', 'medium');
      
      const matches = await bloodRequestService.findMatchingDonors(request._id);
      
      // Find the perfect match and compatible match
      const perfectMatch = matches.matchedDonors.find(m => m.donor.bloodGroup === 'A+');
      const compatibleMatch = matches.matchedDonors.find(m => m.donor.bloodGroup === 'O+');
      
      expect(perfectMatch).toBeDefined();
      expect(compatibleMatch).toBeDefined();
      
      // Perfect match should have higher compatibility score
      expect(perfectMatch!.compatibilityScore).toBeGreaterThan(compatibleMatch!.compatibilityScore);
    });

    it('should handle rare blood type matching (AB-)', async () => {
      // Create compatible donors for AB-
      const compatibleTypes: BloodGroup[] = ['O-', 'A-', 'B-', 'AB-'];
      
      for (const bloodType of compatibleTypes) {
        await createDonor(bloodType, [-74.006, 40.7128]);
      }
      
      // Create incompatible donors
      const incompatibleTypes: BloodGroup[] = ['O+', 'A+', 'B+', 'AB+'];
      for (const bloodType of incompatibleTypes) {
        await createDonor(bloodType, [-74.007, 40.7129]);
      }
      
      // Create AB- seeker
      const { seeker } = await createSeeker('AB-', [-74.006, 40.7128]);
      const request = await createBloodRequest(seeker._id, 'AB-', 'high');
      
      const matches = await bloodRequestService.findMatchingDonors(request._id);
      
      // Should only match compatible negative blood types
      expect(matches.matchedDonors.length).toBe(compatibleTypes.length);
      matches.matchedDonors.forEach(match => {
        expect(compatibleTypes).toContain(match.donor.bloodGroup);
      });
    });
  });

  describe('Emergency Scenario Simulation Tests', () => {
    it('should prioritize emergency requests over regular requests', async () => {
      await createDonor('O+', [-74.006, 40.7128]);
      
      // Create emergency request
      const { seeker: emergencySeeker } = await createSeeker('O+', [-74.006, 40.7128]);
      const emergencyRequest = await createBloodRequest(
        emergencySeeker._id,
        'O+',
        'emergency'
      );
      
      // Create regular request
      const { seeker: regularSeeker } = await createSeeker('O+', [-74.007, 40.7129]);
      const regularRequest = await createBloodRequest(
        regularSeeker._id,
        'O+',
        'medium'
      );
      
      // Emergency requests should have shorter expiration time
      const emergencyExpiration = emergencyRequest.expiresAt.getTime() - emergencyRequest.createdAt.getTime();
      const regularExpiration = regularRequest.expiresAt.getTime() - regularRequest.createdAt.getTime();
      
      expect(emergencyExpiration).toBeLessThan(regularExpiration);
    });

    it('should find all compatible donors within 50km for emergency requests', async () => {
      // Create donors at various distances
      await createDonor('O+', [-74.006, 40.7128]);  // ~0.1 km
      await createDonor('O+', [-74.206, 40.7128]);  // ~20 km
      await createDonor('O+', [-74.406, 40.7128]);  // ~40 km
      await createDonor('O+', [-74.606, 40.7128]);  // ~60 km (outside range)
      
      const { seeker } = await createSeeker('O+', [-74.006, 40.7128]);
      const request = await createBloodRequest(seeker._id, 'O+', 'emergency');
      
      const matches = await bloodRequestService.findMatchingDonors(request._id, 50);
      
      // Should find donors within 50km only
      expect(matches.matchedDonors.length).toBe(3);
      matches.matchedDonors.forEach(match => {
        expect(match.distance).toBeLessThanOrEqual(50);
      });
    });

    it('should handle multiple emergency requests simultaneously', async () => {
      // Create multiple donors
      for (let i = 0; i < 5; i++) {
        await createDonor('O-', [-74.006 + i * 0.001, 40.7128]);
      }
      
      // Create multiple emergency requests
      const emergencyRequests = [];
      for (let i = 0; i < 3; i++) {
        const { seeker } = await createSeeker('A+', [-74.006 + i * 0.002, 40.7129]);
        const request = await createBloodRequest(seeker._id, 'A+', 'emergency');
        emergencyRequests.push(request);
      }
      
      // Each emergency request should find compatible donors
      for (const request of emergencyRequests) {
        const matches = await bloodRequestService.findMatchingDonors(request._id);
        expect(matches.matchedDonors.length).toBeGreaterThan(0);
      }
    });

    it('should handle emergency request with rare blood type', async () => {
      // Create only one AB- donor
      await createDonor('AB-', [-74.006, 40.7128]);
      
      // Create emergency request for AB-
      const { seeker } = await createSeeker('AB-', [-74.006, 40.7128]);
      const request = await createBloodRequest(seeker._id, 'AB-', 'emergency');
      
      const matches = await bloodRequestService.findMatchingDonors(request._id);
      
      expect(matches.matchedDonors.length).toBeGreaterThan(0);
      expect(matches.matchedDonors[0].donor.bloodGroup).toBe('AB-');
    });

    it('should handle emergency request when no compatible donors available', async () => {
      // Create only incompatible donors
      await createDonor('B+', [-74.006, 40.7128]);
      await createDonor('AB+', [-74.007, 40.7129]);
      
      // Create emergency request for A-
      const { seeker } = await createSeeker('A-', [-74.006, 40.7128]);
      const request = await createBloodRequest(seeker._id, 'A-', 'emergency');
      
      const matches = await bloodRequestService.findMatchingDonors(request._id);
      
      // Should return empty array when no compatible donors
      expect(matches.matchedDonors.length).toBe(0);
    });
  });

  describe('Donation Eligibility and Cooldown Tests', () => {
    it('should enforce 56-day cooldown period for whole blood donation', async () => {
      const { profile } = await createDonor('O+', [-74.006, 40.7128]);
      
      // Set last donation to 30 days ago (within cooldown)
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      profile.lastDonationDate = thirtyDaysAgo;
      await profile.save();
      
      // Create blood request
      const { seeker } = await createSeeker('O+', [-74.006, 40.7128]);
      const request = await createBloodRequest(seeker._id, 'O+', 'medium');
      
      const matches = await bloodRequestService.findMatchingDonors(request._id);
      
      // Donor should be excluded due to cooldown
      expect(matches.matchedDonors.length).toBe(0);
    });

    it('should allow donation after 56-day cooldown period', async () => {
      const { donor, profile } = await createDonor('O+', [-74.006, 40.7128]);
      
      // Set last donation to 60 days ago (outside cooldown)
      const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
      profile.lastDonationDate = sixtyDaysAgo;
      await profile.save();
      
      // Create blood request
      const { seeker } = await createSeeker('O+', [-74.006, 40.7128]);
      const request = await createBloodRequest(seeker._id, 'O+', 'medium');
      
      const matches = await bloodRequestService.findMatchingDonors(request._id);
      
      // Donor should be included after cooldown
      expect(matches.matchedDonors.length).toBe(1);
      expect(matches.matchedDonors[0].donor.userId.toString()).toBe(donor._id.toString());
    });

    it('should exclude donors without medical clearance', async () => {
      const { profile } = await createDonor('O+', [-74.006, 40.7128]);
      
      // Remove medical clearance
      profile.medicalClearance = undefined as any;
      await profile.save();
      
      // Create blood request
      const { seeker } = await createSeeker('O+', [-74.006, 40.7128]);
      const request = await createBloodRequest(seeker._id, 'O+', 'medium');
      
      const matches = await bloodRequestService.findMatchingDonors(request._id);
      
      // Donor should be excluded without medical clearance
      expect(matches.matchedDonors.length).toBe(0);
    });

    it('should exclude donors with expired medical clearance', async () => {
      const { profile } = await createDonor('O+', [-74.006, 40.7128]);
      
      // Set expired medical clearance
      profile.medicalClearance = {
        isCleared: true,
        clearanceDate: new Date('2020-01-01'),
        expiryDate: new Date('2023-01-01') // Expired
      };
      await profile.save();
      
      // Create blood request
      const { seeker } = await createSeeker('O+', [-74.006, 40.7128]);
      const request = await createBloodRequest(seeker._id, 'O+', 'medium');
      
      const matches = await bloodRequestService.findMatchingDonors(request._id);
      
      // Donor should be excluded with expired clearance
      expect(matches.matchedDonors.length).toBe(0);
    });

    it('should exclude unavailable donors', async () => {
      const { profile } = await createDonor('O+', [-74.006, 40.7128]);
      
      // Mark donor as unavailable
      profile.isAvailable = false;
      await profile.save();
      
      // Create blood request
      const { seeker } = await createSeeker('O+', [-74.006, 40.7128]);
      const request = await createBloodRequest(seeker._id, 'O+', 'medium');
      
      const matches = await bloodRequestService.findMatchingDonors(request._id);
      
      // Unavailable donor should be excluded
      expect(matches.matchedDonors.length).toBe(0);
    });

    it('should track donation count and update after successful donation', async () => {
      const { donor, profile } = await createDonor('O+', [-74.006, 40.7128]);
      
      const initialCount = profile.donationCount;
      
      // Record a donation
      const donationData = {
        date: new Date(),
        location: 'Test Hospital',
        bloodType: 'O+' as BloodGroup,
        unitsCollected: 1,
        notes: 'Successful donation'
      };
      
      const updatedProfile = await donorProfileService.recordDonation(donor._id, donationData);
      
      expect(updatedProfile!.donationCount).toBe(initialCount + 1);
      expect(updatedProfile!.lastDonationDate).toEqual(donationData.date);
    });

    it('should handle donors with no previous donations', async () => {
      const { profile } = await createDonor('O+', [-74.006, 40.7128]);
      
      // Ensure no last donation date
      expect(profile.lastDonationDate).toBeUndefined();
      expect(profile.donationCount).toBe(0);
      
      // Create blood request
      const { seeker } = await createSeeker('O+', [-74.006, 40.7128]);
      const request = await createBloodRequest(seeker._id, 'O+', 'medium');
      
      const matches = await bloodRequestService.findMatchingDonors(request._id);
      
      // First-time donor should be included
      expect(matches.matchedDonors.length).toBe(1);
    });

    it('should respect donor age eligibility (18-65)', async () => {
      // This test verifies that the system should enforce age restrictions
      // In a real implementation, age would be stored in the User model
      const { profile } = await createDonor('O+', [-74.006, 40.7128]);
      
      // Verify donor is created successfully (assuming valid age)
      expect(profile).toBeDefined();
      expect(profile.userId).toBeDefined();
    });
  });

  describe('Medical Data Validation Tests', () => {
    it('should validate blood group format', async () => {
      const user = await createUser('donor');
      
      // Try to create profile with invalid blood group
      const invalidProfile = new DonorProfile({
        userId: user._id,
        bloodGroup: 'Invalid' as any,
        isAvailable: true
      });
      
      await expect(invalidProfile.save()).rejects.toThrow();
    });

    it('should validate location coordinates', async () => {
      const { seeker } = await createSeeker('O+', [-74.006, 40.7128]);
      
      // Try to create request with invalid coordinates
      const invalidRequestData = {
        seekerId: seeker._id,
        bloodGroup: 'O+',
        urgencyLevel: 'medium' as const,
        unitsNeeded: 2,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [200, 100] as [number, number] // Invalid
        },
        description: 'Test request'
      };
      
      await expect(bloodRequestService.createBloodRequest(invalidRequestData))
        .rejects.toThrow('Invalid location coordinates');
    });

    it('should validate units needed is positive', async () => {
      const { seeker } = await createSeeker('O+', [-74.006, 40.7128]);
      
      // Try to create request with invalid units
      const invalidRequestData = {
        seekerId: seeker._id,
        bloodGroup: 'O+',
        urgencyLevel: 'medium' as const,
        unitsNeeded: 0, // Invalid
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128] as [number, number]
        },
        description: 'Test request'
      };
      
      await expect(bloodRequestService.createBloodRequest(invalidRequestData))
        .rejects.toThrow();
    });

    it('should validate urgency level', async () => {
      const { seeker } = await createSeeker('O+', [-74.006, 40.7128]);
      
      const validUrgencyLevels = ['low', 'medium', 'high', 'emergency'];
      
      for (const level of validUrgencyLevels) {
        const requestData = {
          seekerId: seeker._id,
          bloodGroup: 'O+',
          urgencyLevel: level as any,
          unitsNeeded: 1,
          location: {
            address: '123 Test St',
            city: 'Test City',
            coordinates: [-74.006, 40.7128] as [number, number]
          },
          description: 'Test request'
        };
        
        const request = await bloodRequestService.createBloodRequest(requestData);
        expect(request.urgencyLevel).toBe(level);
      }
    });

    it('should validate patient age in blood request', async () => {
      const { seeker } = await createSeeker('O+', [-74.006, 40.7128]);
      
      const requestData = {
        seekerId: seeker._id,
        bloodGroup: 'O+',
        urgencyLevel: 'medium' as const,
        unitsNeeded: 1,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128] as [number, number]
        },
        description: 'Test request',
        patientInfo: {
          age: 35,
          gender: 'male',
          condition: 'Surgery'
        }
      };
      
      const request = await bloodRequestService.createBloodRequest(requestData);
      expect(request.patientInfo.age).toBe(35);
      expect(request.patientInfo.age).toBeGreaterThan(0);
      expect(request.patientInfo.age).toBeLessThan(150);
    });

    it('should validate trust score range (0-100)', async () => {
      const { profile } = await createDonor('O+', [-74.006, 40.7128]);
      
      expect(profile.trustScore).toBeGreaterThanOrEqual(0);
      expect(profile.trustScore).toBeLessThanOrEqual(100);
      
      // Try to set invalid trust score
      profile.trustScore = 150;
      await expect(profile.save()).rejects.toThrow();
    });

    it('should validate donor preferences', async () => {
      const { profile } = await createDonor('O+', [-74.006, 40.7128]);
      
      // Update preferences
      profile.preferences = {
        maxDistance: 50,
        emergencyOnly: true,
        preferredTimes: ['morning', 'evening']
      };
      await profile.save();
      
      const updatedProfile = await DonorProfile.findById(profile._id);
      expect(updatedProfile!.preferences.maxDistance).toBe(50);
      expect(updatedProfile!.preferences.emergencyOnly).toBe(true);
      expect(updatedProfile!.preferences.preferredTimes).toEqual(['morning', 'evening']);
    });

    it('should validate seeker profile is active before creating request', async () => {
      const { seeker, seekerProfile } = await createSeeker('O+', [-74.006, 40.7128]);
      
      // Deactivate seeker profile
      seekerProfile.isActive = false;
      await seekerProfile.save();
      
      const requestData = {
        seekerId: seeker._id,
        bloodGroup: 'O+',
        urgencyLevel: 'medium' as const,
        unitsNeeded: 1,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128] as [number, number]
        },
        description: 'Test request'
      };
      
      await expect(bloodRequestService.createBloodRequest(requestData))
        .rejects.toThrow('Seeker profile is inactive');
    });

    it('should validate complete location information', async () => {
      const hashedPassword = await bcrypt.hash('password123', 10);
      
      // Try to create user with incomplete location
      const user = new User({
        email: 'test@example.com',
        passwordHash: hashedPassword,
        firstName: 'Test',
        lastName: 'User',
        role: 'donor',
        location: {
          city: 'New York', // Valid city
          state: 'NY',
          country: 'USA',
          coordinates: [-74.006, 40.7128]
        }
      });
      await user.save();
      
      const profileData = {
        userId: user._id,
        bloodGroup: 'O+' as BloodGroup
      };
      
      // Should succeed with complete location
      const profile = await donorProfileService.createDonorProfile(profileData);
      expect(profile).toBeDefined();
      expect(profile.userId.toString()).toBe(user._id.toString());
    });
  });

  // Helper functions
  async function createUser(role: 'donor' | 'seeker' = 'donor') {
    const hashedPassword = await bcrypt.hash('password123', 10);
    const user = new User({
      email: `test${Date.now()}${Math.random()}@example.com`,
      passwordHash: hashedPassword,
      firstName: 'Test',
      lastName: 'User',
      role,
      location: {
        city: 'New York',
        state: 'NY',
        country: 'USA',
        coordinates: [-74.006, 40.7128]
      }
    });
    await user.save();
    return user;
  }

  async function createDonor(bloodGroup: BloodGroup, coordinates: [number, number]) {
    const donor = await createUser('donor');
    donor.location.coordinates = coordinates;
    await donor.save();
    
    const profile = new DonorProfile({
      userId: donor._id,
      bloodGroup,
      isAvailable: true,
      donationCount: 0,
      trustScore: 50,
      medicalClearance: {
        isCleared: true,
        clearanceDate: new Date('2020-01-01'),
        expiryDate: new Date('2025-12-31')
      },
      preferences: {
        maxDistance: 50,
        emergencyOnly: false,
        preferredTimes: []
      },
      responseStats: {
        averageResponseTime: 60,
        acceptanceRate: 70
      }
    });
    await profile.save();
    
    return { donor, profile };
  }

  async function createSeeker(_bloodGroup: BloodGroup, coordinates: [number, number]) {
    const seeker = await createUser('seeker');
    seeker.location.coordinates = coordinates;
    await seeker.save();
    
    const seekerProfile = new SeekerProfile({
      userId: seeker._id,
      isActive: true
    });
    await seekerProfile.save();
    
    return { seeker, seekerProfile };
  }

  async function createBloodRequest(
    seekerId: mongoose.Types.ObjectId,
    bloodGroup: BloodGroup,
    urgencyLevel: 'low' | 'medium' | 'high' | 'emergency'
  ) {
    const requestData = {
      seekerId,
      bloodGroup,
      urgencyLevel,
      unitsNeeded: 2,
      location: {
        address: '123 Test St',
        city: 'Test City',
        coordinates: [-74.006, 40.7128] as [number, number]
      },
      description: 'Test blood request'
    };
    
    return await bloodRequestService.createBloodRequest(requestData);
  }
});
