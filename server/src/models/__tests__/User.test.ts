import { User } from '../User';

describe('User Model', () => {
  const validUserData = {
    email: 'test@example.com',
    passwordHash: 'plainPassword123!',
    firstName: 'John',
    lastName: 'Doe',
    role: 'donor' as const,
    location: {
      city: 'New York',
      state: 'NY',
      country: 'USA',
      coordinates: [-74.006, 40.7128] as [number, number],
    },
  };

  describe('User Schema Validation', () => {
    it('should create a user instance with valid data', () => {
      const user = new User(validUserData);
      
      expect(user.email).toBe(validUserData.email);
      expect(user.firstName).toBe(validUserData.firstName);
      expect(user.lastName).toBe(validUserData.lastName);
      expect(user.role).toBe(validUserData.role);
      expect(user.isVerified).toBe(false);
      expect(user.isActive).toBe(true);
    });

    it('should validate email format', () => {
      const userData = { ...validUserData, email: 'invalid-email' };
      const user = new User(userData);
      
      const validationError = user.validateSync();
      expect(validationError).toBeDefined();
      expect(validationError?.errors.email).toBeDefined();
    });

    it('should validate coordinates range', () => {
      const userData = {
        ...validUserData,
        location: {
          ...validUserData.location,
          coordinates: [200, 100] as [number, number], // Invalid coordinates
        },
      };
      const user = new User(userData);
      
      const validationError = user.validateSync();
      expect(validationError).toBeDefined();
      expect(validationError?.errors['location.coordinates']).toBeDefined();
    });

    it('should require required fields', () => {
      const userData = { ...validUserData };
      delete (userData as any).email;
      
      const user = new User(userData);
      const validationError = user.validateSync();
      
      expect(validationError).toBeDefined();
      expect(validationError?.errors.email).toBeDefined();
    });
  });

  describe('User Methods', () => {
    it('should return full name', () => {
      const user = new User(validUserData);
      const fullName = user.getFullName();
      expect(fullName).toBe('John Doe');
    });

    it('should not include password hash in JSON', () => {
      const user = new User(validUserData);
      const userJson = user.toJSON() as any;
      expect(userJson['passwordHash']).toBeUndefined();
      expect(userJson['__v']).toBeUndefined();
    });
  });
});