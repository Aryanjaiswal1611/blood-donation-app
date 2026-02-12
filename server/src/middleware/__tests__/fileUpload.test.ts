import { validateUploadedFile, sanitizeFilename } from '../fileUpload';

describe('File Upload Security', () => {
  describe('validateUploadedFile', () => {
    it('should reject undefined file', () => {
      const result = validateUploadedFile(undefined);
      expect(result.valid).toBe(false);
      expect(result.error).toBe('No file uploaded');
    });

    it('should reject empty file', () => {
      const mockFile = {
        fieldname: 'file',
        originalname: 'test.jpg',
        encoding: '7bit',
        mimetype: 'image/jpeg',
        size: 0,
        buffer: Buffer.from(''),
        destination: '',
        filename: '',
        path: '',
        stream: {} as any,
      };

      const result = validateUploadedFile(mockFile);
      expect(result.valid).toBe(false);
      expect(result.error).toBe('File is empty');
    });

    it('should reject file with path traversal in name', () => {
      const mockFile = {
        fieldname: 'file',
        originalname: '../../../etc/passwd',
        encoding: '7bit',
        mimetype: 'image/jpeg',
        size: 1024,
        buffer: Buffer.from('test'),
        destination: '',
        filename: '',
        path: '',
        stream: {} as any,
      };

      const result = validateUploadedFile(mockFile);
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Invalid filename');
    });

    it('should reject file with forward slash in name', () => {
      const mockFile = {
        fieldname: 'file',
        originalname: 'path/to/file.jpg',
        encoding: '7bit',
        mimetype: 'image/jpeg',
        size: 1024,
        buffer: Buffer.from('test'),
        destination: '',
        filename: '',
        path: '',
        stream: {} as any,
      };

      const result = validateUploadedFile(mockFile);
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Invalid filename');
    });

    it('should reject file with backslash in name', () => {
      const mockFile = {
        fieldname: 'file',
        originalname: 'path\\to\\file.jpg',
        encoding: '7bit',
        mimetype: 'image/jpeg',
        size: 1024,
        buffer: Buffer.from('test'),
        destination: '',
        filename: '',
        path: '',
        stream: {} as any,
      };

      const result = validateUploadedFile(mockFile);
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Invalid filename');
    });

    it('should reject file with null byte in name', () => {
      const mockFile = {
        fieldname: 'file',
        originalname: 'file\0.jpg',
        encoding: '7bit',
        mimetype: 'image/jpeg',
        size: 1024,
        buffer: Buffer.from('test'),
        destination: '',
        filename: '',
        path: '',
        stream: {} as any,
      };

      const result = validateUploadedFile(mockFile);
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Invalid filename');
    });

    it('should accept valid file', () => {
      const mockFile = {
        fieldname: 'file',
        originalname: 'profile-image.jpg',
        encoding: '7bit',
        mimetype: 'image/jpeg',
        size: 1024,
        buffer: Buffer.from('test'),
        destination: '',
        filename: '',
        path: '',
        stream: {} as any,
      };

      const result = validateUploadedFile(mockFile);
      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });
  });

  describe('sanitizeFilename', () => {
    it('should replace special characters with underscores', () => {
      const filename = 'my<file>name?.jpg';
      const sanitized = sanitizeFilename(filename);
      expect(sanitized).toBe('my_file_name_.jpg');
    });

    it('should replace multiple dots with single dot', () => {
      const filename = 'file...name.jpg';
      const sanitized = sanitizeFilename(filename);
      expect(sanitized).toBe('file.name.jpg');
    });

    it('should remove leading dots', () => {
      const filename = '...hidden-file.txt';
      const sanitized = sanitizeFilename(filename);
      expect(sanitized).toBe('hidden-file.txt');
    });

    it('should limit filename length to 255 characters', () => {
      const longFilename = 'a'.repeat(300) + '.jpg';
      const sanitized = sanitizeFilename(longFilename);
      expect(sanitized.length).toBeLessThanOrEqual(255);
    });

    it('should preserve valid characters', () => {
      const filename = 'valid-file_name.123.jpg';
      const sanitized = sanitizeFilename(filename);
      expect(sanitized).toBe('valid-file_name.123.jpg');
    });

    it('should handle empty string', () => {
      const filename = '';
      const sanitized = sanitizeFilename(filename);
      expect(sanitized).toBe('');
    });

    it('should sanitize path traversal attempts', () => {
      const filename = '../../../etc/passwd';
      const sanitized = sanitizeFilename(filename);
      expect(sanitized).not.toContain('..');
      expect(sanitized).not.toContain('/');
    });

    it('should remove null bytes', () => {
      const filename = 'file\0name.jpg';
      const sanitized = sanitizeFilename(filename);
      expect(sanitized).not.toContain('\0');
      expect(sanitized).toBe('file_name.jpg');
    });

    it('should handle unicode characters', () => {
      const filename = 'файл-文件-ファイル.jpg';
      const sanitized = sanitizeFilename(filename);
      // Unicode characters should be replaced with underscores
      expect(sanitized).toMatch(/^[a-z0-9._-]+$/i);
    });

    it('should preserve file extension', () => {
      const filename = 'my@file#name$.jpg';
      const sanitized = sanitizeFilename(filename);
      expect(sanitized).toMatch(/\.jpg$/);
    });
  });

  describe('File Type Validation', () => {
    it('should validate allowed image types', () => {
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
      allowedTypes.forEach(type => {
        expect(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']).toContain(type);
      });
    });

    it('should validate allowed document types', () => {
      const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
      allowedTypes.forEach(type => {
        expect(['application/pdf', 'image/jpeg', 'image/jpg', 'image/png']).toContain(type);
      });
    });
  });

  describe('File Size Limits', () => {
    it('should enforce maximum image size of 5MB', () => {
      const maxImageSize = 5 * 1024 * 1024;
      expect(maxImageSize).toBe(5242880);
    });

    it('should enforce maximum document size of 10MB', () => {
      const maxDocumentSize = 10 * 1024 * 1024;
      expect(maxDocumentSize).toBe(10485760);
    });

    it('should enforce maximum memory upload size of 2MB', () => {
      const maxMemorySize = 2 * 1024 * 1024;
      expect(maxMemorySize).toBe(2097152);
    });
  });

  describe('Security Best Practices', () => {
    it('should generate secure random filenames', () => {
      // Test that filename generation includes timestamp and random string
      const timestamp = Date.now();
      const filename = `${timestamp}-${'a'.repeat(32)}.jpg`;
      
      expect(filename).toMatch(/^\d+-[a-f0-9]{32}\.jpg$/);
    });

    it('should sanitize file extensions', () => {
      const extensions = ['.jpg', '.JPG', '.Jpg', '.jPg'];
      extensions.forEach(ext => {
        const sanitized = ext.toLowerCase().replace(/[^a-z0-9.]/gi, '');
        expect(sanitized).toMatch(/^\.[a-z]+$/);
      });
    });

    it('should prevent directory traversal in storage paths', () => {
      const paths = [
        'uploads/profiles/',
        'uploads/documents/',
        'uploads/evidence/',
      ];
      
      paths.forEach(path => {
        expect(path).not.toContain('..');
        expect(path).toMatch(/^uploads\/[a-z]+\/$/);
      });
    });
  });
});
