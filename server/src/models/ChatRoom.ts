import mongoose, { Document, Schema } from 'mongoose';
import crypto from 'crypto';

export interface IChatRoom extends Document {
  _id: mongoose.Types.ObjectId;
  requestId: mongoose.Types.ObjectId;
  donorId: mongoose.Types.ObjectId;
  seekerId: mongoose.Types.ObjectId;
  encryptionKey: string;
  status: 'active' | 'archived' | 'blocked';
  lastActivity: Date;
  createdAt: Date;
  updatedAt: Date;

  // Methods
  generateEncryptionKey(): string;
  archiveRoom(): Promise<void>;
}

export interface IChatRoomModel extends mongoose.Model<IChatRoom> {
  createChatRoom(
    requestId: string,
    donorId: string,
    seekerId: string
  ): Promise<IChatRoom>;
  findActiveRoom(
    requestId: string,
    donorId: string,
    seekerId: string
  ): Promise<IChatRoom | null>;
  archiveInactiveRooms(): Promise<number>;
}

const ChatRoomSchema = new Schema<IChatRoom>(
  {
    requestId: {
      type: Schema.Types.ObjectId,
      ref: 'BloodRequest',
      required: true,
      index: true,
    },
    donorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    seekerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    encryptionKey: {
      type: String,
      required: true,
      select: false, // Don't include in queries by default for security
    },
    status: {
      type: String,
      enum: ['active', 'archived', 'blocked'],
      default: 'active',
      index: true,
    },
    lastActivity: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: function (_doc: any, ret: any) {
        delete ret.encryptionKey; // Never expose encryption key in API responses
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Compound indexes for performance optimization
ChatRoomSchema.index(
  { requestId: 1, donorId: 1, seekerId: 1 },
  { unique: true }
);
ChatRoomSchema.index({ donorId: 1, status: 1, lastActivity: -1 });
ChatRoomSchema.index({ seekerId: 1, status: 1, lastActivity: -1 });
ChatRoomSchema.index({ status: 1, lastActivity: 1 }); // For archiving inactive rooms

// Instance methods
ChatRoomSchema.methods.generateEncryptionKey = function (
  this: IChatRoom
): string {
  // Generate a proper 32-byte (256-bit) key for AES-256
  const key = crypto.randomBytes(32).toString('hex');
  this.encryptionKey = key;
  return key;
};

ChatRoomSchema.methods.archiveRoom = async function (
  this: IChatRoom
): Promise<void> {
  this.status = 'archived';
  await this.save();
};

// Static methods
ChatRoomSchema.statics.createChatRoom = async function (
  requestId: string,
  donorId: string,
  seekerId: string
): Promise<IChatRoom> {
  // Check if room already exists
  const existingRoom = await this.findOne({
    requestId: new mongoose.Types.ObjectId(requestId),
    donorId: new mongoose.Types.ObjectId(donorId),
    seekerId: new mongoose.Types.ObjectId(seekerId),
  });

  if (existingRoom) {
    // Reactivate if archived
    if (existingRoom.status === 'archived') {
      existingRoom.status = 'active';
      existingRoom.lastActivity = new Date();
      await existingRoom.save();
    }
    return existingRoom;
  }

  // Create new chat room
  const chatRoom = new this({
    requestId: new mongoose.Types.ObjectId(requestId),
    donorId: new mongoose.Types.ObjectId(donorId),
    seekerId: new mongoose.Types.ObjectId(seekerId),
  });

  // Generate encryption key
  chatRoom.generateEncryptionKey();

  await chatRoom.save();
  return chatRoom;
};

ChatRoomSchema.statics.findActiveRoom = async function (
  requestId: string,
  donorId: string,
  seekerId: string
): Promise<IChatRoom | null> {
  return this.findOne({
    requestId: new mongoose.Types.ObjectId(requestId),
    donorId: new mongoose.Types.ObjectId(donorId),
    seekerId: new mongoose.Types.ObjectId(seekerId),
    status: 'active',
  }).select('+encryptionKey'); // Include encryption key for active operations
};

ChatRoomSchema.statics.archiveInactiveRooms =
  async function (): Promise<number> {
    // Archive rooms inactive for more than 24 hours
    const cutoffDate = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const result = await this.updateMany(
      {
        status: 'active',
        lastActivity: { $lt: cutoffDate },
      },
      {
        $set: { status: 'archived' },
      }
    );

    return result.modifiedCount;
  };

// Pre-save middleware to update lastActivity
ChatRoomSchema.pre('save', function (this: IChatRoom, next) {
  if (this.isModified('status') && this.status === 'active') {
    this.lastActivity = new Date();
  }
  next();
});

export const ChatRoom = mongoose.model<IChatRoom, IChatRoomModel>(
  'ChatRoom',
  ChatRoomSchema
);
