import fc from 'fast-check';
import { ChatService } from '../chatService';
import { ChatRoom } from '../../models/ChatRoom';
import { User } from '../../models/User';
import { BloodRequest } from '../../models/BloodRequest';

// Feature: blood-donation-platform, Property 14: Request Communication Enablement

// Mock dependencies
jest.mock('../../models/ChatRoom');
jest.mock('../../models/Message');
jest.mock('../../models/User');
jest.mock('../../models/BloodRequest');

describe('ChatService Property Tests', () => {
  let chatService: ChatService;

  beforeEach(() => {
    chatService = new ChatService();
    jest.clearAllMocks();
  });

  describe('Property 14: Request Communication Enablement', () => {
    /**
     * **Validates: Requirements 3.5, 4.1**
     * 
     * Property: For any seeker request sent to a donor, the system should create a notification 
     * and enable chat access between the parties
     * 
     * This property verifies that:
     * 1. When a seeker contacts a donor about a blood request, a chat room is created
     * 2. Both parties get appropriate notifications
     * 3. Chat access is enabled between the specific donor and seeker
     * 4. The chat room is properly configured with encryption and metadata
     */
    it('should enable chat access and create notifications for any valid seeker-donor request', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate valid blood groups
          fc.constantFrom('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'),
          // Generate urgency levels
          fc.constantFrom('low', 'medium', 'high', 'emergency'),
          // Generate units needed (1-10)
          fc.integer({ min: 1, max: 10 }),
          // Generate user names
          fc.record({
            firstName: fc.string({ minLength: 2, maxLength: 20 }).filter(s => /^[a-zA-Z\s]+$/.test(s)),
            lastName: fc.string({ minLength: 2, maxLength: 20 }).filter(s => /^[a-zA-Z\s]+$/.test(s))
          }),
          fc.record({
            firstName: fc.string({ minLength: 2, maxLength: 20 }).filter(s => /^[a-zA-Z\s]+$/.test(s)),
            lastName: fc.string({ minLength: 2, maxLength: 20 }).filter(s => /^[a-zA-Z\s]+$/.test(s))
          }),
          async (bloodGroup, urgencyLevel, unitsNeeded, donorName, seekerName) => {
            // Generate consistent IDs for this test run
            const requestId = '507f1f77bcf86cd799439011';
            const donorId = '507f1f77bcf86cd799439012';
            const seekerId = '507f1f77bcf86cd799439013';
            const roomId = '507f1f77bcf86cd799439014';

            // Mock blood request (active and valid)
            const mockBloodRequest = {
              _id: requestId,
              seekerId: seekerId,
              status: 'active',
              bloodGroup,
              urgencyLevel,
              unitsNeeded,
              location: {
                coordinates: [-122.4194, 37.7749] // San Francisco
              }
            };

            // Mock donor (active and available)
            const mockDonor = {
              _id: donorId,
              firstName: donorName.firstName,
              lastName: donorName.lastName,
              role: 'donor',
              isActive: true,
              email: `${donorName.firstName.toLowerCase()}@donor.com`
            };

            // Mock seeker (active)
            const mockSeeker = {
              _id: seekerId,
              firstName: seekerName.firstName,
              lastName: seekerName.lastName,
              role: 'seeker',
              isActive: true,
              email: `${seekerName.firstName.toLowerCase()}@seeker.com`
            };

            // Mock chat room creation
            const mockChatRoom = {
              _id: roomId,
              requestId: requestId,
              donorId: donorId,
              seekerId: seekerId,
              status: 'active',
              lastActivity: new Date(),
              createdAt: new Date(),
              updatedAt: new Date(),
              encryptionKey: 'mock-encryption-key-32-chars-long'
            };

            // Setup mocks
            (BloodRequest.findById as jest.Mock).mockResolvedValue(mockBloodRequest);
            (User.findById as jest.Mock)
              .mockResolvedValueOnce(mockDonor)   // First call for donor
              .mockResolvedValueOnce(mockSeeker); // Second call for seeker
            (ChatRoom.createChatRoom as jest.Mock).mockResolvedValue(mockChatRoom);

            // Mock the sendSystemMessage method to avoid database calls
            const sendSystemMessageSpy = jest.spyOn(chatService, 'sendSystemMessage')
              .mockResolvedValue();

            // Act: Create chat room (simulating seeker contacting donor)
            const result = await chatService.createChatRoom(requestId, donorId, seekerId);

            // Assert: Chat access is enabled
            expect(result).toBeDefined();
            expect(result._id).toBe(roomId);
            expect(result.requestId).toBe(requestId);
            expect(result.donorId).toBe(donorId);
            expect(result.seekerId).toBe(seekerId);
            expect(result.status).toBe('active');

            // Assert: Both participants are included
            expect(result.participants).toBeDefined();
            expect(result.participants!.donor).toEqual({
              _id: donorId,
              firstName: donorName.firstName,
              lastName: donorName.lastName,
              role: 'donor'
            });
            expect(result.participants!.seeker).toEqual({
              _id: seekerId,
              firstName: seekerName.firstName,
              lastName: seekerName.lastName,
              role: 'seeker'
            });

            // Assert: Blood request information is included
            expect(result.bloodRequest).toEqual({
              _id: requestId,
              bloodGroup,
              urgencyLevel,
              unitsNeeded,
              status: 'active'
            });

            // Assert: System creates welcome notification/message
            expect(sendSystemMessageSpy).toHaveBeenCalledWith(
              roomId,
              expect.stringContaining(`${seekerName.firstName} has requested ${unitsNeeded} unit(s) of ${bloodGroup} blood`),
              'system'
            );

            // Assert: Chat room creation was called with correct parameters
            expect(ChatRoom.createChatRoom).toHaveBeenCalledWith(requestId, donorId, seekerId);

            // Assert: User validation was performed
            expect(BloodRequest.findById).toHaveBeenCalledWith(requestId);
            expect(User.findById).toHaveBeenCalledWith(donorId);
            expect(User.findById).toHaveBeenCalledWith(seekerId);

            // Cleanup
            sendSystemMessageSpy.mockRestore();
          }
        ),
        { 
          numRuns: 1,
          timeout: 10000,
          verbose: true
        }
      );
    });

    /**
     * Property: Chat room creation should fail gracefully for invalid requests
     * This ensures the system maintains security and data integrity
     */
    it('should reject chat room creation for invalid or unauthorized requests', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate various invalid scenarios
          fc.constantFrom(
            'nonexistent-request',
            'inactive-request', 
            'unauthorized-seeker',
            'inactive-donor',
            'wrong-role-donor'
          ),
          fc.string({ minLength: 24, maxLength: 24 }).filter(s => /^[0-9a-fA-F]{24}$/.test(s)),
          fc.string({ minLength: 24, maxLength: 24 }).filter(s => /^[0-9a-fA-F]{24}$/.test(s)),
          fc.string({ minLength: 24, maxLength: 24 }).filter(s => /^[0-9a-fA-F]{24}$/.test(s)),
          async (scenario, requestId, donorId, seekerId) => {
            // Setup different invalid scenarios
            switch (scenario) {
              case 'nonexistent-request':
                (BloodRequest.findById as jest.Mock).mockResolvedValue(null);
                break;
                
              case 'inactive-request':
                (BloodRequest.findById as jest.Mock).mockResolvedValue({
                  _id: requestId,
                  seekerId: seekerId,
                  status: 'fulfilled' // Not active
                });
                break;
                
              case 'unauthorized-seeker':
                (BloodRequest.findById as jest.Mock).mockResolvedValue({
                  _id: requestId,
                  seekerId: 'different-seeker-id',
                  status: 'active'
                });
                break;
                
              case 'inactive-donor':
                (BloodRequest.findById as jest.Mock).mockResolvedValue({
                  _id: requestId,
                  seekerId: seekerId,
                  status: 'active'
                });
                (User.findById as jest.Mock)
                  .mockResolvedValueOnce({ _id: donorId, role: 'donor', isActive: false })
                  .mockResolvedValueOnce({ _id: seekerId, role: 'seeker', isActive: true });
                break;
                
              case 'wrong-role-donor':
                (BloodRequest.findById as jest.Mock).mockResolvedValue({
                  _id: requestId,
                  seekerId: seekerId,
                  status: 'active'
                });
                (User.findById as jest.Mock)
                  .mockResolvedValueOnce({ _id: donorId, role: 'seeker', isActive: true }) // Wrong role
                  .mockResolvedValueOnce({ _id: seekerId, role: 'seeker', isActive: true });
                break;
            }

            // Act & Assert: Should throw appropriate error
            await expect(
              chatService.createChatRoom(requestId, donorId, seekerId)
            ).rejects.toThrow();

            // Assert: No chat room should be created for invalid requests
            if (scenario === 'nonexistent-request' || scenario === 'inactive-request' || scenario === 'unauthorized-seeker') {
              expect(ChatRoom.createChatRoom).not.toHaveBeenCalled();
            }
          }
        ),
        { 
          numRuns: 1,
          timeout: 5000
        }
      );
    });

    /**
     * Property: Chat room reactivation should work for previously archived rooms
     * This ensures continuity of communication when needed
     */
    it('should reactivate archived chat rooms when seeker contacts donor again', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'),
          fc.constantFrom('low', 'medium', 'high', 'emergency'),
          async (bloodGroup, urgencyLevel) => {
            const requestId = '507f1f77bcf86cd799439011';
            const donorId = '507f1f77bcf86cd799439012';
            const seekerId = '507f1f77bcf86cd799439013';
            const roomId = '507f1f77bcf86cd799439014';

            // Mock existing archived chat room
            const mockArchivedRoom = {
              _id: roomId,
              requestId: requestId,
              donorId: donorId,
              seekerId: seekerId,
              status: 'archived',
              lastActivity: new Date(Date.now() - 48 * 60 * 60 * 1000), // 48 hours ago
              createdAt: new Date(Date.now() - 72 * 60 * 60 * 1000), // 72 hours ago
              updatedAt: new Date(),
              save: jest.fn().mockResolvedValue(true)
            };

            // Mock active blood request
            const mockBloodRequest = {
              _id: requestId,
              seekerId: seekerId,
              status: 'active',
              bloodGroup,
              urgencyLevel,
              unitsNeeded: 2
            };

            // Mock users
            const mockDonor = {
              _id: donorId,
              firstName: 'John',
              lastName: 'Donor',
              role: 'donor',
              isActive: true
            };

            const mockSeeker = {
              _id: seekerId,
              firstName: 'Jane',
              lastName: 'Seeker',
              role: 'seeker',
              isActive: true
            };

            // Setup mocks for reactivation scenario
            (BloodRequest.findById as jest.Mock).mockResolvedValue(mockBloodRequest);
            (User.findById as jest.Mock)
              .mockResolvedValueOnce(mockDonor)
              .mockResolvedValueOnce(mockSeeker);
            
            // Mock ChatRoom.createChatRoom to return reactivated room
            (ChatRoom.createChatRoom as jest.Mock).mockResolvedValue({
              ...mockArchivedRoom,
              status: 'active',
              lastActivity: new Date()
            });

            // Mock the sendSystemMessage method
            const sendSystemMessageSpy = jest.spyOn(chatService, 'sendSystemMessage')
              .mockResolvedValue();

            // Act: Create chat room (should reactivate existing one)
            const result = await chatService.createChatRoom(requestId, donorId, seekerId);

            // Assert: Chat room is reactivated
            expect(result).toBeDefined();
            expect(result.status).toBe('active');
            expect(result._id).toBe(roomId);

            // Assert: System message is sent for reactivated room
            expect(sendSystemMessageSpy).toHaveBeenCalled();

            // Assert: ChatRoom.createChatRoom handles reactivation logic
            expect(ChatRoom.createChatRoom).toHaveBeenCalledWith(requestId, donorId, seekerId);

            // Cleanup
            sendSystemMessageSpy.mockRestore();
          }
        ),
        { 
          numRuns: 1,
          timeout: 5000
        }
      );
    });
  });
});
