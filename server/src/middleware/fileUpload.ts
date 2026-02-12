import multer from 'multer';
import path from 'path';
import crypto from 'crypto';
import { Request } from 'express';

// Allowed file types for different upload categories
const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];
const ALLOWED_DOCUMENT_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
];

// Maximum file sizes (in bytes)
const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024; // 10MB

// File type validation
const validateFileType = (allowedTypes: string[]) => {
  return (
    _req: Request,
    file: Express.Multer.File,
    callback: multer.FileFilterCallback
  ) => {
    if (allowedTypes.includes(file.mimetype)) {
      callback(null, true);
    } else {
      callback(
        new Error(
          `Invalid file type. Allowed types: ${allowedTypes.join(', ')}`
        )
      );
    }
  };
};

// Generate secure filename
const generateSecureFilename = (originalname: string): string => {
  const timestamp = Date.now();
  const randomString = crypto.randomBytes(16).toString('hex');
  const extension = path.extname(originalname).toLowerCase();

  // Sanitize extension to prevent path traversal
  const safeExtension = extension.replace(/[^a-z0-9.]/gi, '');

  return `${timestamp}-${randomString}${safeExtension}`;
};

// Storage configuration for profile images
const profileImageStorage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    // In production, this should be a cloud storage service (S3, GCS, etc.)
    callback(null, 'uploads/profiles/');
  },
  filename: (_req, file, callback) => {
    callback(null, generateSecureFilename(file.originalname));
  },
});

// Storage configuration for documents (medical clearance, etc.)
const documentStorage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    callback(null, 'uploads/documents/');
  },
  filename: (_req, file, callback) => {
    callback(null, generateSecureFilename(file.originalname));
  },
});

// Storage configuration for abuse report evidence
const evidenceStorage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    callback(null, 'uploads/evidence/');
  },
  filename: (_req, file, callback) => {
    callback(null, generateSecureFilename(file.originalname));
  },
});

// Profile image upload middleware
export const uploadProfileImage = multer({
  storage: profileImageStorage,
  limits: {
    fileSize: MAX_IMAGE_SIZE,
    files: 1,
  },
  fileFilter: validateFileType(ALLOWED_IMAGE_TYPES),
});

// Document upload middleware
export const uploadDocument = multer({
  storage: documentStorage,
  limits: {
    fileSize: MAX_DOCUMENT_SIZE,
    files: 1,
  },
  fileFilter: validateFileType(ALLOWED_DOCUMENT_TYPES),
});

// Evidence upload middleware (for abuse reports)
export const uploadEvidence = multer({
  storage: evidenceStorage,
  limits: {
    fileSize: MAX_IMAGE_SIZE,
    files: 5, // Allow up to 5 evidence files
  },
  fileFilter: validateFileType(ALLOWED_IMAGE_TYPES),
});

// Memory storage for temporary file processing (e.g., CSV imports)
export const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024, // 2MB for CSV/text files
    files: 1,
  },
  fileFilter: (_req, file, callback) => {
    const allowedTypes = ['text/csv', 'application/vnd.ms-excel', 'text/plain'];
    if (allowedTypes.includes(file.mimetype)) {
      callback(null, true);
    } else {
      callback(
        new Error('Invalid file type. Only CSV and text files are allowed.')
      );
    }
  },
});

// File validation helper
export const validateUploadedFile = (
  file: Express.Multer.File | undefined
): { valid: boolean; error?: string } => {
  if (!file) {
    return { valid: false, error: 'No file uploaded' };
  }

  // Check file size
  if (file.size === 0) {
    return { valid: false, error: 'File is empty' };
  }

  // Check filename for path traversal attempts
  if (
    file.originalname.includes('..') ||
    file.originalname.includes('/') ||
    file.originalname.includes('\\')
  ) {
    return { valid: false, error: 'Invalid filename' };
  }

  // Check for null bytes in filename (security risk)
  if (file.originalname.includes('\0')) {
    return { valid: false, error: 'Invalid filename' };
  }

  return { valid: true };
};

// Sanitize filename helper
export const sanitizeFilename = (filename: string): string => {
  return filename
    .replace(/[^a-z0-9._-]/gi, '_') // Replace special chars with underscore
    .replace(/\.{2,}/g, '.') // Replace multiple dots with single dot
    .replace(/^\.+/, '') // Remove leading dots
    .substring(0, 255); // Limit length
};
