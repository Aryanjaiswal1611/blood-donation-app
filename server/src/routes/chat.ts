import express from 'express';
import {
  authenticateToken,
  requireDonorOrSeeker,
  requireAdmin,
} from '../middleware/auth';
import { ChatService } from '../services/chatService';
import { validate, validateQuery } from '../middleware/validation';
import Joi from 'joi';

const router = express.Router();
const chatService = new ChatService();

// Validation schemas
const createChatRoomSchema = Joi.object({
  requestId: Joi.string().required().length(24).hex(),
  donorId: Joi.string().required().length(24).hex(),
});

const getChatRoomsSchema = Joi.object({
  status: Joi.string().valid('active', 'archived', 'all').default('active'),
});

const sendMessageSchema = Joi.object({
  content: Joi.string().required().min(1).max(1000),
  messageType: Joi.string()
    .valid('text', 'system', 'request_update')
    .default('text'),
});

const getMessageHistorySchema = Joi.object({
  limit: Joi.number().integer().min(1).max(100).default(50),
  offset: Joi.number().integer().min(0).default(0),
});

/**
 * POST /api/chat/rooms
 * Create a new chat room for donor-seeker communication
 * Requires: seeker role, valid request and donor IDs
 */
router.post(
  '/rooms',
  authenticateToken,
  requireDonorOrSeeker,
  validate(createChatRoomSchema),
  async (req, res) => {
    try {
      const { requestId, donorId } = req.body;
      const seekerId = req.authUser!.userId;

      // Only seekers can create chat rooms
      if (req.authUser!.role !== 'seeker') {
        return res.status(403).json({
          success: false,
          message: 'Only seekers can create chat rooms',
        });
      }

      const chatRoom = await chatService.createChatRoom(
        requestId,
        donorId,
        seekerId
      );

      res.status(201).json({
        success: true,
        message: 'Chat room created successfully',
        data: { chatRoom },
      });
    } catch (error) {
      console.error('Error creating chat room:', error);

      if (error instanceof Error) {
        if (
          error.message.includes('not found') ||
          error.message.includes('not authorized')
        ) {
          return res.status(404).json({
            success: false,
            message: error.message,
          });
        }

        if (
          error.message.includes('inactive') ||
          error.message.includes('not a donor') ||
          error.message.includes('not a seeker')
        ) {
          return res.status(400).json({
            success: false,
            message: error.message,
          });
        }
      }

      res.status(500).json({
        success: false,
        message: 'Failed to create chat room',
      });
    }
  }
);

/**
 * GET /api/chat/rooms
 * Get chat rooms for the authenticated user
 * Query params: status (active|archived|all)
 */
router.get(
  '/rooms',
  authenticateToken,
  requireDonorOrSeeker,
  validateQuery(getChatRoomsSchema),
  async (req, res) => {
    try {
      const { status } = req.query;
      const userId = req.authUser!.userId;

      const chatRooms = await chatService.getUserChatRooms(
        userId,
        status as any
      );

      res.json({
        success: true,
        message: 'Chat rooms retrieved successfully',
        data: {
          chatRooms,
          count: chatRooms.length,
        },
      });
    } catch (error) {
      console.error('Error getting chat rooms:', error);

      res.status(500).json({
        success: false,
        message: 'Failed to get chat rooms',
      });
    }
  }
);

/**
 * GET /api/chat/rooms/:roomId
 * Get a specific chat room with details
 */
router.get(
  '/rooms/:roomId',
  authenticateToken,
  requireDonorOrSeeker,
  async (req, res) => {
    try {
      const { roomId } = req.params;
      const userId = req.authUser!.userId;

      // Validate roomId format
      if (!roomId.match(/^[0-9a-fA-F]{24}$/)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid room ID format',
        });
      }

      const chatRoom = await chatService.getChatRoom(roomId, userId);

      res.json({
        success: true,
        message: 'Chat room retrieved successfully',
        data: { chatRoom },
      });
    } catch (error) {
      console.error('Error getting chat room:', error);

      if (error instanceof Error) {
        if (error.message.includes('not found')) {
          return res.status(404).json({
            success: false,
            message: 'Chat room not found',
          });
        }

        if (error.message.includes('not authorized')) {
          return res.status(403).json({
            success: false,
            message: 'Access denied to this chat room',
          });
        }
      }

      res.status(500).json({
        success: false,
        message: 'Failed to get chat room',
      });
    }
  }
);

/**
 * GET /api/chat/rooms/:roomId/messages
 * Get message history for a chat room
 * Query params: limit, offset
 */
router.get(
  '/rooms/:roomId/messages',
  authenticateToken,
  requireDonorOrSeeker,
  validateQuery(getMessageHistorySchema),
  async (req, res) => {
    try {
      const { roomId } = req.params;
      const { limit, offset } = req.query;
      const userId = req.authUser!.userId;

      // Validate roomId format
      if (!roomId.match(/^[0-9a-fA-F]{24}$/)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid room ID format',
        });
      }

      const messageHistory = await chatService.getMessageHistory(
        roomId,
        userId,
        Number(limit),
        Number(offset)
      );

      res.json({
        success: true,
        message: 'Message history retrieved successfully',
        data: messageHistory,
      });
    } catch (error) {
      console.error('Error getting message history:', error);

      if (error instanceof Error) {
        if (error.message.includes('not found')) {
          return res.status(404).json({
            success: false,
            message: 'Chat room not found',
          });
        }

        if (error.message.includes('not authorized')) {
          return res.status(403).json({
            success: false,
            message: 'Access denied to this chat room',
          });
        }
      }

      res.status(500).json({
        success: false,
        message: 'Failed to get message history',
      });
    }
  }
);

/**
 * POST /api/chat/rooms/:roomId/messages
 * Send a message in a chat room
 */
router.post(
  '/rooms/:roomId/messages',
  authenticateToken,
  requireDonorOrSeeker,
  validate(sendMessageSchema),
  async (req, res) => {
    try {
      const { roomId } = req.params;
      const { content, messageType } = req.body;
      const senderId = req.authUser!.userId;

      // Validate roomId format
      if (!roomId.match(/^[0-9a-fA-F]{24}$/)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid room ID format',
        });
      }

      const message = await chatService.sendMessage(
        roomId,
        senderId,
        content,
        messageType
      );

      res.status(201).json({
        success: true,
        message: 'Message sent successfully',
        data: { message },
      });
    } catch (error) {
      console.error('Error sending message:', error);

      if (error instanceof Error) {
        if (error.message.includes('not found')) {
          return res.status(404).json({
            success: false,
            message: 'Chat room not found',
          });
        }

        if (error.message.includes('not authorized')) {
          return res.status(403).json({
            success: false,
            message: 'Access denied to this chat room',
          });
        }

        if (error.message.includes('inactive')) {
          return res.status(400).json({
            success: false,
            message: 'Cannot send message to inactive chat room',
          });
        }
      }

      res.status(500).json({
        success: false,
        message: 'Failed to send message',
      });
    }
  }
);

/**
 * PUT /api/chat/rooms/:roomId/read
 * Mark messages as read in a chat room
 */
router.put(
  '/rooms/:roomId/read',
  authenticateToken,
  requireDonorOrSeeker,
  async (req, res) => {
    try {
      const { roomId } = req.params;
      const userId = req.authUser!.userId;

      // Validate roomId format
      if (!roomId.match(/^[0-9a-fA-F]{24}$/)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid room ID format',
        });
      }

      const markedCount = await chatService.markMessagesAsRead(roomId, userId);

      res.json({
        success: true,
        message: `Marked ${markedCount} messages as read`,
        data: { markedCount },
      });
    } catch (error) {
      console.error('Error marking messages as read:', error);

      if (error instanceof Error) {
        if (error.message.includes('not found')) {
          return res.status(404).json({
            success: false,
            message: 'Chat room not found',
          });
        }

        if (error.message.includes('not authorized')) {
          return res.status(403).json({
            success: false,
            message: 'Access denied to this chat room',
          });
        }
      }

      res.status(500).json({
        success: false,
        message: 'Failed to mark messages as read',
      });
    }
  }
);

/**
 * PUT /api/chat/rooms/:roomId/archive
 * Archive a chat room
 */
router.put(
  '/rooms/:roomId/archive',
  authenticateToken,
  requireDonorOrSeeker,
  async (req, res) => {
    try {
      const { roomId } = req.params;
      const userId = req.authUser!.userId;

      // Validate roomId format
      if (!roomId.match(/^[0-9a-fA-F]{24}$/)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid room ID format',
        });
      }

      await chatService.archiveChatRoom(roomId, userId);

      res.json({
        success: true,
        message: 'Chat room archived successfully',
      });
    } catch (error) {
      console.error('Error archiving chat room:', error);

      if (error instanceof Error) {
        if (error.message.includes('not found')) {
          return res.status(404).json({
            success: false,
            message: 'Chat room not found',
          });
        }

        if (error.message.includes('not authorized')) {
          return res.status(403).json({
            success: false,
            message: 'Access denied to this chat room',
          });
        }
      }

      res.status(500).json({
        success: false,
        message: 'Failed to archive chat room',
      });
    }
  }
);

/**
 * GET /api/chat/stats
 * Get chat room statistics (admin only)
 */
router.get('/stats', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const stats = await chatService.getChatRoomStats();

    res.json({
      success: true,
      message: 'Chat statistics retrieved successfully',
      data: { stats },
    });
  } catch (error) {
    console.error('Error getting chat stats:', error);

    res.status(500).json({
      success: false,
      message: 'Failed to get chat statistics',
    });
  }
});

export default router;
