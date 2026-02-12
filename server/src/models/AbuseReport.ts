import mongoose, { Document, Schema } from 'mongoose';

export interface IAbuseReport extends Document {
  _id: mongoose.Types.ObjectId;
  reporterId: mongoose.Types.ObjectId;
  reportedUserId: mongoose.Types.ObjectId;
  type:
    | 'harassment'
    | 'spam'
    | 'inappropriate_content'
    | 'fake_profile'
    | 'other';
  description: string;
  evidence?: {
    messageId?: mongoose.Types.ObjectId;
    chatRoomId?: mongoose.Types.ObjectId;
    screenshots?: string[];
    additionalInfo?: string;
  };
  status: 'pending' | 'under_review' | 'resolved' | 'dismissed';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  resolvedBy?: mongoose.Types.ObjectId;
  resolvedAt?: Date;
  resolution?: {
    action: 'dismiss' | 'warn' | 'suspend' | 'ban';
    reason: string;
    notes?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const AbuseReportSchema = new Schema<IAbuseReport>(
  {
    reporterId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    reportedUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      required: true,
      enum: [
        'harassment',
        'spam',
        'inappropriate_content',
        'fake_profile',
        'other',
      ],
      index: true,
    },
    description: {
      type: String,
      required: true,
      maxlength: 1000,
    },
    evidence: {
      messageId: {
        type: Schema.Types.ObjectId,
        ref: 'Message',
      },
      chatRoomId: {
        type: Schema.Types.ObjectId,
        ref: 'ChatRoom',
      },
      screenshots: [
        {
          type: String, // URLs to uploaded screenshots
        },
      ],
      additionalInfo: {
        type: String,
        maxlength: 500,
      },
    },
    status: {
      type: String,
      required: true,
      enum: ['pending', 'under_review', 'resolved', 'dismissed'],
      default: 'pending',
      index: true,
    },
    priority: {
      type: String,
      required: true,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
      index: true,
    },
    resolvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    resolvedAt: {
      type: Date,
    },
    resolution: {
      action: {
        type: String,
        enum: ['dismiss', 'warn', 'suspend', 'ban'],
      },
      reason: {
        type: String,
        maxlength: 500,
      },
      notes: {
        type: String,
        maxlength: 1000,
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: function (_doc: any, ret: any) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Indexes for performance optimization
AbuseReportSchema.index({ reporterId: 1, createdAt: -1 });
AbuseReportSchema.index({ reportedUserId: 1, createdAt: -1 });
AbuseReportSchema.index({ status: 1, priority: -1, createdAt: -1 });
AbuseReportSchema.index({ type: 1, status: 1 });
AbuseReportSchema.index({ resolvedBy: 1, resolvedAt: -1 });

// Compound index for admin dashboard queries
AbuseReportSchema.index({ status: 1, createdAt: -1 });

// Prevent duplicate reports from same user for same target within 24 hours
AbuseReportSchema.index(
  { reporterId: 1, reportedUserId: 1, createdAt: 1 },
  {
    partialFilterExpression: {
      createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    },
  }
);

export const AbuseReport = mongoose.model<IAbuseReport>(
  'AbuseReport',
  AbuseReportSchema
);
