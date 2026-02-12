import mongoose, { Document, Schema } from 'mongoose';
import crypto from 'crypto';
import { config } from '../config/environment';

export interface IEncryptedMessage {
  content: string; // AES-256 encrypted content
  iv: string; // Initialization vector
}

export interface IMessage extends Document {
  _id: mongoose.Types.ObjectId;
  roomId: mongoose.Types.ObjectId;
  senderId: mongoose.Types.ObjectId;
  encryptedContent: string;
  iv: string;
  messageType: 'text' | 'system' | 'request_update';
  isRead: boolean;
  deliveryStatus: 'sent' | 'delivered' | 'failed';
  timestamp: Date;

  // Methods
  encryptMessage(plaintext: string, encryptionKey: string): void;
  decryptMessage(encryptionKey: string): string;
  markAsRead(): Promise<void>;
  markAsDelivered(): Promise<void>;
}

export interface IMessageModel extends mongoose.Model<IMessage> {
  createMessage(
    roomId: string,
    senderId: string,
    content: string,
    encryptionKey: string,
    messageType?: 'text' | 'system' | 'request_update'
  ): Promise<IMessage>;
  getMessageHistory(
    roomId: string,
    limit?: number,
    offset?: number
  ): Promise<IMessage[]>;
  markRoomMessagesAsRead(roomId: string, userId: string): Promise<number>;
  getUnreadCount(roomId: string, userId: string): Promise<number>;
}

const MessageSchema = new Schema<IMessage>(
  {
    roomId: {
      type: Schema.Types.ObjectId,
      ref: 'ChatRoom',
      required: true,
      index: true,
    },
    senderId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    encryptedContent: {
      type: String,
      required: true,
    },
    iv: {
      type: String,
      required: true,
    },
    messageType: {
      type: String,
      enum: ['text', 'system', 'request_update'],
      default: 'text',
      index: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    deliveryStatus: {
      type: String,
      enum: ['sent', 'delivered', 'failed'],
      default: 'sent',
      index: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: false, // Using custom timestamp field
    toJSON: {
      transform: function (_doc: any, ret: any) {
        delete ret.encryptedContent; // Don't expose encrypted content in API responses
        delete ret.iv; // Don't expose IV in API responses
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Compound indexes for performance optimization
MessageSchema.index({ roomId: 1, timestamp: -1 }); // For message history
MessageSchema.index({ roomId: 1, isRead: 1, senderId: 1 }); // For unread counts
MessageSchema.index({ senderId: 1, timestamp: -1 }); // For user message history
MessageSchema.index({ deliveryStatus: 1, timestamp: 1 }); // For delivery tracking

// Instance methods
MessageSchema.methods.encryptMessage = function (
  this: IMessage,
  plaintext: string,
  encryptionKey: string
): void {
  try {
    // Generate random IV for this message
    const iv = crypto.randomBytes(config.ENCRYPTION_IV_LENGTH);

    // Use AES-256-CBC with explicit IV (more secure than deprecated createCipher)
    const cipher = crypto.createCipheriv(
      'aes-256-cbc',
      Buffer.from(encryptionKey, 'hex'),
      iv
    );

    // Encrypt the message
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    // Store encrypted content and IV
    this.encryptedContent = encrypted;
    this.iv = iv.toString('hex');
  } catch (error) {
    throw new Error(
      `Message encryption failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
};

MessageSchema.methods.decryptMessage = function (
  this: IMessage,
  encryptionKey: string
): string {
  try {
    // Convert IV from hex string back to buffer
    const iv = Buffer.from(this.iv, 'hex');

    // Use AES-256-CBC decryption with explicit IV
    const decipher = crypto.createDecipheriv(
      'aes-256-cbc',
      Buffer.from(encryptionKey, 'hex'),
      iv
    );

    // Decrypt the message
    let decrypted = decipher.update(this.encryptedContent, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  } catch (error) {
    throw new Error(
      `Message decryption failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
};

MessageSchema.methods.markAsRead = async function (
  this: IMessage
): Promise<void> {
  this.isRead = true;
  await this.save();
};

MessageSchema.methods.markAsDelivered = async function (
  this: IMessage
): Promise<void> {
  this.deliveryStatus = 'delivered';
  await this.save();
};

// Static methods
MessageSchema.statics.createMessage = async function (
  roomId: string,
  senderId: string,
  content: string,
  encryptionKey: string,
  messageType: 'text' | 'system' | 'request_update' = 'text'
): Promise<IMessage> {
  const message = new this({
    roomId: new mongoose.Types.ObjectId(roomId),
    senderId: new mongoose.Types.ObjectId(senderId),
    messageType,
  });

  // Encrypt the message content
  message.encryptMessage(content, encryptionKey);

  await message.save();
  return message;
};

MessageSchema.statics.getMessageHistory = async function (
  roomId: string,
  limit: number = 50,
  offset: number = 0
): Promise<IMessage[]> {
  return this.find({
    roomId: new mongoose.Types.ObjectId(roomId),
  })
    .sort({ timestamp: -1 })
    .limit(limit)
    .skip(offset)
    .populate('senderId', 'firstName lastName role')
    .exec();
};

MessageSchema.statics.markRoomMessagesAsRead = async function (
  roomId: string,
  userId: string
): Promise<number> {
  const result = await this.updateMany(
    {
      roomId: new mongoose.Types.ObjectId(roomId),
      senderId: { $ne: new mongoose.Types.ObjectId(userId) }, // Don't mark own messages as read
      isRead: false,
    },
    {
      $set: { isRead: true },
    }
  );

  return result.modifiedCount;
};

MessageSchema.statics.getUnreadCount = async function (
  roomId: string,
  userId: string
): Promise<number> {
  return this.countDocuments({
    roomId: new mongoose.Types.ObjectId(roomId),
    senderId: { $ne: new mongoose.Types.ObjectId(userId) }, // Don't count own messages
    isRead: false,
  });
};

export const Message = mongoose.model<IMessage, IMessageModel>(
  'Message',
  MessageSchema
);
