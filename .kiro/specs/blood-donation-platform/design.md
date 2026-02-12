# Design Document: Blood Donation Communication Platform

## Overview

The Blood Donation Communication Platform is a production-grade healthcare technology system built with a modern tech stack to facilitate secure, real-time communication between blood donors and seekers. The platform leverages AI-powered matching algorithms, real-time communication, and comprehensive security measures to create a reliable bridge for life-saving blood donations.

### Key Design Principles

- **Security First**: Healthcare data requires HIPAA-level security with encryption at rest and in transit
- **Real-time Communication**: WebSocket-based chat system for immediate donor-seeker coordination
- **Intelligent Matching**: AI-powered algorithms considering distance, availability, trust scores, and medical compatibility
- **Scalable Architecture**: Microservices-ready design with clear separation of concerns
- **Mobile-First UX**: Responsive design optimized for emergency situations on mobile devices

## Architecture

### High-Level Architecture

```mermaid
graph TB
    subgraph "Client Layer"
        A[React Frontend]
        B[Mobile PWA]
    end
    
    subgraph "API Gateway"
        C[Express.js Server]
        D[Authentication Middleware]
        E[Rate Limiting]
    end
    
    subgraph "Core Services"
        F[User Service]
        G[Matching Service]
        H[Chat Service]
        I[Notification Service]
        J[AI Service]
    end
    
    subgraph "Data Layer"
        K[MongoDB Primary]
        L[Redis Cache]
        M[File Storage]
    end
    
    subgraph "External Services"
        N[Email Service]
        O[Push Notifications]
        P[Geolocation API]
    end
    
    A --> C
    B --> C
    C --> D
    C --> E
    D --> F
    C --> G
    C --> H
    C --> I
    C --> J
    F --> K
    G --> K
    H --> K
    I --> K
    J --> K
    G --> L
    H --> L
    I --> N
    I --> O
    G --> P
```

### Technology Stack

**Frontend:**
- React 18 with TypeScript for type safety
- Tailwind CSS for utility-first styling
- Framer Motion for smooth animations
- React Query for server state management
- React Router v6 for client-side routing
- Socket.io-client for real-time communication

**Backend:**
- Node.js with Express.js framework
- TypeScript for enhanced developer experience
- Socket.io for WebSocket management
- JWT with refresh token rotation
- Helmet for security headers
- Rate limiting with express-rate-limit

**Database & Caching:**
- MongoDB with Mongoose ODM
- Redis for session storage and caching
- GridFS for file storage (profile images, documents)

**Security & Compliance:**
- bcrypt for password hashing
- AES-256 encryption for sensitive data
- HTTPS/WSS for all communications
- CORS configuration for cross-origin security
- Input validation with Joi/Yup

## Components and Interfaces

### Core Components

#### 1. Authentication Service
```typescript
interface AuthService {
  register(userData: UserRegistration): Promise<AuthResponse>
  login(credentials: LoginCredentials): Promise<AuthResponse>
  refreshToken(refreshToken: string): Promise<TokenPair>
  logout(userId: string): Promise<void>
  verifyToken(token: string): Promise<UserPayload>
}

interface UserRegistration {
  email: string
  password: string
  firstName: string
  lastName: string
  role: 'donor' | 'seeker'
  bloodGroup?: BloodGroup
  location: LocationData
}
```

#### 2. Matching Engine
```typescript
interface MatchingEngine {
  findDonors(request: BloodRequest): Promise<RankedDonor[]>
  calculateCompatibility(donor: Donor, request: BloodRequest): CompatibilityScore
  updateTrustScore(userId: string, action: TrustAction): Promise<void>
}

interface RankedDonor {
  donor: DonorProfile
  distance: number
  trustScore: number
  lastDonation: Date
  compatibilityScore: number
  overallRank: number
}
```

#### 3. Real-time Chat System
```typescript
interface ChatService {
  createChatRoom(requestId: string, donorId: string, seekerId: string): Promise<ChatRoom>
  sendMessage(roomId: string, message: EncryptedMessage): Promise<void>
  getMessageHistory(roomId: string, pagination: Pagination): Promise<Message[]>
  encryptMessage(content: string, roomKey: string): EncryptedMessage
  decryptMessage(encrypted: EncryptedMessage, roomKey: string): string
}

interface EncryptedMessage {
  content: string // AES-256 encrypted
  iv: string
  timestamp: Date
  senderId: string
}
```

#### 4. AI Services
```typescript
interface AIService {
  enhanceRequest(request: string): Promise<EnhancedRequest>
  calculateTrustScore(user: User, history: DonationHistory[]): Promise<number>
  chatAssistant(query: string, context: ChatContext): Promise<AIResponse>
  rankDonors(donors: Donor[], request: BloodRequest): Promise<RankedDonor[]>
}

interface EnhancedRequest {
  originalText: string
  enhancedText: string
  urgencyLevel: 'low' | 'medium' | 'high' | 'emergency'
  suggestedImprovements: string[]
}
```

### API Endpoints

#### Authentication Endpoints
```
POST /api/auth/register
POST /api/auth/login
POST /api/auth/refresh
POST /api/auth/logout
GET  /api/auth/profile
PUT  /api/auth/profile
```

#### Donor Management
```
GET    /api/donors/profile
PUT    /api/donors/profile
POST   /api/donors/availability
GET    /api/donors/history
PUT    /api/donors/status
```

#### Blood Requests
```
POST   /api/requests
GET    /api/requests/my-requests
GET    /api/requests/:id/matches
POST   /api/requests/:id/contact-donor
PUT    /api/requests/:id/status
```

#### Chat System
```
GET    /api/chat/rooms
GET    /api/chat/rooms/:id/messages
POST   /api/chat/rooms/:id/messages
PUT    /api/chat/rooms/:id/read
```

#### Admin Panel
```
GET    /api/admin/dashboard
GET    /api/admin/users
PUT    /api/admin/users/:id/verify
GET    /api/admin/reports
POST   /api/admin/reports/:id/action
```

## Data Models

### User Schema
```javascript
const UserSchema = new mongoose.Schema({
  _id: ObjectId,
  email: { type: String, required: true, unique: true, index: true },
  passwordHash: { type: String, required: true },
  firstName: { type: String, required: true },
  lastName: { type: String, required: true },
  role: { type: String, enum: ['donor', 'seeker', 'admin'], required: true },
  isVerified: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  location: {
    city: String,
    state: String,
    country: String,
    coordinates: {
      type: [Number], // [longitude, latitude]
      index: '2dsphere'
    }
  },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
})
```

### Donor Profile Schema
```javascript
const DonorProfileSchema = new mongoose.Schema({
  userId: { type: ObjectId, ref: 'User', required: true, unique: true },
  bloodGroup: { 
    type: String, 
    enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], 
    required: true,
    index: true
  },
  lastDonationDate: Date,
  isAvailable: { type: Boolean, default: true, index: true },
  donationCount: { type: Number, default: 0 },
  trustScore: { type: Number, default: 50, min: 0, max: 100 },
  medicalClearance: {
    isCleared: Boolean,
    clearanceDate: Date,
    expiryDate: Date
  },
  preferences: {
    maxDistance: { type: Number, default: 25 }, // km
    emergencyOnly: { type: Boolean, default: false },
    preferredTimes: [String]
  },
  responseStats: {
    averageResponseTime: Number, // minutes
    acceptanceRate: Number // percentage
  }
})
```

### Blood Request Schema
```javascript
const BloodRequestSchema = new mongoose.Schema({
  _id: ObjectId,
  seekerId: { type: ObjectId, ref: 'User', required: true, index: true },
  bloodGroup: { 
    type: String, 
    enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], 
    required: true,
    index: true
  },
  urgencyLevel: { 
    type: String, 
    enum: ['low', 'medium', 'high', 'emergency'], 
    required: true,
    index: true
  },
  unitsNeeded: { type: Number, required: true, min: 1 },
  location: {
    hospital: String,
    address: String,
    city: String,
    coordinates: {
      type: [Number],
      index: '2dsphere'
    }
  },
  patientInfo: {
    age: Number,
    gender: String,
    condition: String
  },
  description: String,
  enhancedDescription: String, // AI-enhanced version
  status: { 
    type: String, 
    enum: ['active', 'fulfilled', 'cancelled', 'expired'], 
    default: 'active',
    index: true
  },
  expiresAt: { type: Date, index: { expireAfterSeconds: 0 } },
  matchedDonors: [{
    donorId: { type: ObjectId, ref: 'User' },
    contactedAt: Date,
    status: { type: String, enum: ['contacted', 'accepted', 'rejected', 'expired'] },
    chatRoomId: { type: ObjectId, ref: 'ChatRoom' }
  }],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
})
```

### Chat Room Schema
```javascript
const ChatRoomSchema = new mongoose.Schema({
  _id: ObjectId,
  requestId: { type: ObjectId, ref: 'BloodRequest', required: true },
  donorId: { type: ObjectId, ref: 'User', required: true },
  seekerId: { type: ObjectId, ref: 'User', required: true },
  encryptionKey: String, // AES-256 key for this room
  status: { 
    type: String, 
    enum: ['active', 'archived', 'blocked'], 
    default: 'active',
    index: true
  },
  lastActivity: { type: Date, default: Date.now, index: true },
  createdAt: { type: Date, default: Date.now }
})
```

### Message Schema
```javascript
const MessageSchema = new mongoose.Schema({
  _id: ObjectId,
  roomId: { type: ObjectId, ref: 'ChatRoom', required: true, index: true },
  senderId: { type: ObjectId, ref: 'User', required: true },
  encryptedContent: String, // AES-256 encrypted message
  iv: String, // Initialization vector for encryption
  messageType: { 
    type: String, 
    enum: ['text', 'system', 'request_update'], 
    default: 'text' 
  },
  isRead: { type: Boolean, default: false },
  timestamp: { type: Date, default: Date.now, index: true }
})
```

### Database Indexes

**Performance Optimization Indexes:**
```javascript
// User collection
db.users.createIndex({ "email": 1 }, { unique: true })
db.users.createIndex({ "location.coordinates": "2dsphere" })

// DonorProfile collection
db.donorprofiles.createIndex({ "bloodGroup": 1, "isAvailable": 1 })
db.donorprofiles.createIndex({ "userId": 1 }, { unique: true })
db.donorprofiles.createIndex({ "trustScore": -1 })

// BloodRequest collection
db.bloodrequests.createIndex({ "bloodGroup": 1, "status": 1, "urgencyLevel": 1 })
db.bloodrequests.createIndex({ "location.coordinates": "2dsphere" })
db.bloodrequests.createIndex({ "seekerId": 1, "createdAt": -1 })
db.bloodrequests.createIndex({ "expiresAt": 1 }, { expireAfterSeconds: 0 })

// ChatRoom collection
db.chatrooms.createIndex({ "donorId": 1, "seekerId": 1 })
db.chatrooms.createIndex({ "requestId": 1 })
db.chatrooms.createIndex({ "lastActivity": -1 })

// Message collection
db.messages.createIndex({ "roomId": 1, "timestamp": -1 })
db.messages.createIndex({ "senderId": 1, "timestamp": -1 })
```

Now I need to use the prework tool to analyze the acceptance criteria before writing the Correctness Properties section:

<function_calls>
<invoke name="prework">
<parameter name="featureName">blood-donation-platform

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Password Security
*For any* user registration with email and password, the stored password should be bcrypt-hashed and never stored in plain text
**Validates: Requirements 1.1**

### Property 2: Authentication Token Generation
*For any* valid login attempt, JWT access and refresh tokens should be generated and refresh tokens stored in secure HttpOnly cookies
**Validates: Requirements 1.2, 1.3**

### Property 3: Rate Limiting Protection
*For any* API endpoint, when request rates exceed configured limits, the system should reject requests with appropriate HTTP error codes
**Validates: Requirements 1.5**

### Property 4: Input Validation Security
*For any* user input containing malicious content (SQL injection, XSS, etc.), the system should sanitize or reject the input before processing
**Validates: Requirements 1.6**

### Property 5: Donor Registration Validation
*For any* donor registration attempt, the system should require and validate blood group, location, and contact information before allowing registration
**Validates: Requirements 2.1**

### Property 6: Donor Availability Matching
*For any* donor marked as inactive or in cooldown period, they should be excluded from all matching algorithms and search results
**Validates: Requirements 2.2, 2.4**

### Property 7: Donation Cooldown Enforcement
*For any* completed donation, the system should enforce the appropriate cooldown period (typically 56 days) before the donor becomes eligible again
**Validates: Requirements 2.3**

### Property 8: Location-Based Match Recalculation
*For any* donor location update, the matching system should recalculate their visibility radius and update future match results accordingly
**Validates: Requirements 2.5**

### Property 9: Donation History Tracking
*For any* completed donation, the system should record it in the donor's history and make it available for display
**Validates: Requirements 2.6**

### Property 10: Blood Request Validation
*For any* blood request submission, the system should require and validate blood group, location, and urgency level before creating the request
**Validates: Requirements 3.1**

### Property 11: AI Matching Algorithm Ranking
*For any* blood request, the AI matching engine should rank available donors considering distance, availability, trust score, and blood compatibility
**Validates: Requirements 3.2, 5.1**

### Property 12: Emergency Request Prioritization
*For any* request marked as emergency, the system should notify all compatible donors within 50km radius immediately
**Validates: Requirements 3.3**

### Property 13: Donor Match Information Display
*For any* matched donor display, the system should show distance, last donation date, trust score, and compatibility information
**Validates: Requirements 3.4**

### Property 14: Request Communication Enablement
*For any* seeker request sent to a donor, the system should create a notification and enable chat access between the parties
**Validates: Requirements 3.5, 4.1**

### Property 15: Real-time Status Tracking
*For any* blood request, seekers should be able to track status changes (contacted, accepted, rejected) in real-time
**Validates: Requirements 3.6**

### Property 16: Message Encryption and Delivery
*For any* chat message sent, the system should encrypt the content before storage and deliver it in real-time via WebSocket connections
**Validates: Requirements 4.2, 4.4**

### Property 17: Donor Response Notifications
*For any* donor acceptance or rejection of a request, the seeker should receive immediate notification
**Validates: Requirements 4.3**

### Property 18: Chat Session Management
*For any* chat session inactive for 24 hours, the system should archive the conversation while maintaining message history
**Validates: Requirements 4.5, 4.6**

### Property 19: Request Enhancement Suggestions
*For any* seeker request text, the AI request enhancer should analyze and suggest improvements for clarity and urgency communication
**Validates: Requirements 5.3**

### Property 20: Trust Score Calculation and Updates
*For any* user, the AI trust score should analyze donation history, profile completeness, and response times, updating after each interaction
**Validates: Requirements 5.4, 5.5**

### Property 21: Abuse Report Processing
*For any* submitted abuse report, the system should create an admin ticket and notify administrators immediately
**Validates: Requirements 6.2**

### Property 22: Profile Verification Processing
*For any* administrator profile verification, the system should update verification status and increase the user's trust score
**Validates: Requirements 6.3**

### Property 23: Security Monitoring and Logging
*For any* suspicious activity detection, the system should flag the account and generate comprehensive audit logs
**Validates: Requirements 6.4**

### Property 24: Administrative Action Logging
*For any* administrator moderation action, the system should log the action with timestamp, reason, and administrator identity
**Validates: Requirements 6.6**

### Property 25: Haversine Distance Calculation
*For any* location data provided, the geo-matcher should calculate distances using the Haversine formula for accurate geographic measurements
**Validates: Requirements 7.1**

### Property 26: Location Privacy Enforcement
*For any* donor location preference setting, the system should respect privacy settings and visibility radius in all matching operations
**Validates: Requirements 7.2**

### Property 27: Distance-Based Donor Prioritization
*For any* donor-seeker matching operation, the system should prioritize donors within 25km radius over more distant donors
**Validates: Requirements 7.3**

### Property 28: Location Data Security
*For any* stored location coordinates, the system should encrypt the data and limit access to authorized matching algorithms only
**Validates: Requirements 7.5**

### Property 29: Theme Switching Functionality
*For any* user theme toggle action, the system should smoothly transition between dark and light modes with proper state persistence
**Validates: Requirements 8.2**

### Property 30: Loading State Management
*For any* page load or data fetch operation, the system should display skeleton loaders during loading and toast notifications upon completion
**Validates: Requirements 8.3, 8.4**

### Property 31: API Response Caching
*For any* API request for cacheable data, the system should implement appropriate caching mechanisms to reduce database load
**Validates: Requirements 9.2**

### Property 32: Search Performance Requirements
*For any* search query operation, the system should return results within 500ms to maintain optimal user experience
**Validates: Requirements 9.3**

### Property 33: Database Transaction Integrity
*For any* critical database operation, the system should maintain ACID properties to ensure data consistency
**Validates: Requirements 9.4**

### Property 34: System Error Handling
*For any* system error occurrence, the system should log errors centrally while maintaining system availability
**Validates: Requirements 9.6**

### Property 35: Comprehensive Notification Delivery
*For any* blood request creation, emergency request, or message receipt, the system should deliver appropriate notifications (push, email, in-app) based on user preferences
**Validates: Requirements 10.1, 10.2, 10.4**

### Property 36: Donation Eligibility Reminders
*For any* donor whose cooldown period ends, the system should send eligibility reminder notifications
**Validates: Requirements 10.3**

## Error Handling

### Error Categories and Responses

**Authentication Errors:**
- Invalid credentials: 401 Unauthorized with clear error message
- Expired tokens: 401 Unauthorized with token refresh instructions
- Missing authentication: 401 Unauthorized with login redirect
- Rate limit exceeded: 429 Too Many Requests with retry-after header

**Validation Errors:**
- Missing required fields: 400 Bad Request with field-specific error messages
- Invalid data format: 400 Bad Request with format requirements
- Business rule violations: 422 Unprocessable Entity with rule explanation

**System Errors:**
- Database connection failures: 503 Service Unavailable with retry guidance
- External service failures: 502 Bad Gateway with fallback options
- Internal server errors: 500 Internal Server Error with error tracking ID

**Security Errors:**
- Suspicious activity: Account flagging with admin notification
- Injection attempts: Request blocking with security logging
- Unauthorized access: 403 Forbidden with audit trail

### Error Recovery Strategies

**Client-Side Recovery:**
- Automatic token refresh for expired JWT tokens
- Retry mechanisms for transient network failures
- Offline mode for critical functionality
- Graceful degradation when services are unavailable

**Server-Side Recovery:**
- Circuit breaker pattern for external service calls
- Database connection pooling with automatic reconnection
- Message queue for reliable notification delivery
- Health checks and automatic service restart

### Logging and Monitoring

**Error Logging Structure:**
```javascript
{
  timestamp: Date,
  level: 'error' | 'warn' | 'info',
  service: 'auth' | 'matching' | 'chat' | 'notification',
  errorCode: string,
  message: string,
  userId?: string,
  requestId: string,
  stackTrace?: string,
  context: object
}
```

**Monitoring Metrics:**
- Error rate by service and endpoint
- Response time percentiles (p50, p95, p99)
- Database query performance
- WebSocket connection stability
- Notification delivery success rates

## Testing Strategy

### Dual Testing Approach

The Blood Donation Platform requires comprehensive testing using both unit tests and property-based tests to ensure reliability in life-critical scenarios.

**Unit Tests:**
- Focus on specific examples, edge cases, and error conditions
- Test integration points between components
- Verify specific business logic scenarios
- Mock external dependencies for isolated testing

**Property-Based Tests:**
- Verify universal properties across all inputs using randomized data
- Test system behavior with generated edge cases
- Validate correctness properties from the design document
- Ensure comprehensive input coverage through randomization

### Property-Based Testing Configuration

**Testing Library:** fast-check for JavaScript/TypeScript
- Minimum 1000 iterations per property test (healthcare-critical system)
- Custom generators for healthcare-specific data (blood groups, medical conditions)
- Shrinking enabled to find minimal failing examples

**Test Tagging Format:**
Each property test must include a comment referencing the design document:
```javascript
// Feature: blood-donation-platform, Property 1: Password Security
```

### Testing Categories

**Security Testing:**
- Authentication and authorization flows
- Input validation and sanitization
- Encryption and data protection
- Rate limiting and abuse prevention

**Functional Testing:**
- Blood type compatibility matching
- Distance-based donor ranking
- Real-time communication flows
- Notification delivery systems

**Performance Testing:**
- API response times under load
- Database query optimization
- WebSocket connection handling
- Caching effectiveness

**Integration Testing:**
- End-to-end user workflows
- External service integrations
- Database transaction handling
- Cross-service communication

### Healthcare-Specific Testing

**Medical Data Validation:**
- Blood group compatibility rules
- Donation eligibility criteria
- Medical clearance verification
- Emergency request prioritization

**Compliance Testing:**
- Data encryption verification
- Audit trail completeness
- Privacy setting enforcement
- Access control validation

**Reliability Testing:**
- System availability during peak usage
- Failover and recovery procedures
- Data consistency across services
- Message delivery guarantees

### Test Data Management

**Synthetic Data Generation:**
- HIPAA-compliant test data creation
- Realistic user behavior simulation
- Geographic data for location testing
- Time-based scenarios for cooldown testing

**Test Environment Isolation:**
- Separate databases for testing
- Mock external services
- Controlled notification delivery
- Isolated chat environments

This comprehensive testing strategy ensures the Blood Donation Platform meets the highest standards of reliability, security, and performance required for healthcare applications.