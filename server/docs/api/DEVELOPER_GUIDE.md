# Blood Donation Platform - Developer Guide

## Table of Contents
1. [Getting Started](#getting-started)
2. [Authentication](#authentication)
3. [API Integration Examples](#api-integration-examples)
4. [WebSocket Integration](#websocket-integration)
5. [Error Handling](#error-handling)
6. [Rate Limiting](#rate-limiting)
7. [Best Practices](#best-practices)

## Getting Started

### Base URLs

- **Development**: `http://localhost:5000/api`
- **Staging**: `https://staging.blooddonation.example.com/api`
- **Production**: `https://api.blooddonation.example.com/api`

### Prerequisites

- Node.js 18+ or any HTTP client
- Valid API credentials (obtained through registration)
- Understanding of JWT authentication

### Quick Start

```bash
# Install dependencies (for Node.js projects)
npm install axios

# Or use fetch API (built-in)
```

## Authentication

### Registration

Create a new user account:

```javascript
// JavaScript/Node.js Example
const axios = require('axios');

async function register() {
  try {
    const response = await axios.post('http://localhost:5000/api/auth/register', {
      email: 'john.doe@example.com',
      password: 'SecurePass123!',
      firstName: 'John',
      lastName: 'Doe',
      role: 'donor',
      bloodGroup: 'O+',
      location: {
        city: 'San Francisco',
        state: 'California',
        country: 'USA',
        coordinates: [-122.4194, 37.7749]
      }
    });

    const { accessToken, user } = response.data.data;
    console.log('Access Token:', accessToken);
    console.log('User:', user);
    
    // Store the access token securely
    localStorage.setItem('accessToken', accessToken);
    
    return { accessToken, user };
  } catch (error) {
    console.error('Registration failed:', error.response.data);
    throw error;
  }
}
```

```python
# Python Example
import requests

def register():
    url = 'http://localhost:5000/api/auth/register'
    data = {
        'email': 'john.doe@example.com',
        'password': 'SecurePass123!',
        'firstName': 'John',
        'lastName': 'Doe',
        'role': 'donor',
        'bloodGroup': 'O+',
        'location': {
            'city': 'San Francisco',
            'state': 'California',
            'country': 'USA',
            'coordinates': [-122.4194, 37.7749]
        }
    }
    
    response = requests.post(url, json=data)
    
    if response.status_code == 201:
        result = response.json()
        access_token = result['data']['accessToken']
        user = result['data']['user']
        print(f'Access Token: {access_token}')
        return access_token, user
    else:
        print(f'Error: {response.json()}')
        raise Exception('Registration failed')
```

```curl
# cURL Example
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "john.doe@example.com",
    "password": "SecurePass123!",
    "firstName": "John",
    "lastName": "Doe",
    "role": "donor",
    "bloodGroup": "O+",
    "location": {
      "city": "San Francisco",
      "state": "California",
      "country": "USA",
      "coordinates": [-122.4194, 37.7749]
    }
  }'
```

### Login

Authenticate an existing user:

```javascript
// JavaScript/Node.js Example
async function login(email, password) {
  try {
    const response = await axios.post('http://localhost:5000/api/auth/login', {
      email,
      password
    });

    const { accessToken, user } = response.data.data;
    
    // Store the access token
    localStorage.setItem('accessToken', accessToken);
    
    return { accessToken, user };
  } catch (error) {
    console.error('Login failed:', error.response.data);
    throw error;
  }
}
```

### Using Access Tokens

Include the access token in the Authorization header for all authenticated requests:

```javascript
// JavaScript/Node.js Example
const accessToken = localStorage.getItem('accessToken');

const response = await axios.get('http://localhost:5000/api/auth/profile', {
  headers: {
    'Authorization': `Bearer ${accessToken}`
  }
});
```

```python
# Python Example
headers = {
    'Authorization': f'Bearer {access_token}'
}

response = requests.get('http://localhost:5000/api/auth/profile', headers=headers)
```

### Token Refresh

Access tokens expire after 15 minutes. Use the refresh endpoint to get a new token:

```javascript
// JavaScript/Node.js Example
async function refreshToken() {
  try {
    // Refresh token is automatically sent via HttpOnly cookie
    const response = await axios.post('http://localhost:5000/api/auth/refresh', {}, {
      withCredentials: true // Important: include cookies
    });

    const { accessToken } = response.data.data;
    localStorage.setItem('accessToken', accessToken);
    
    return accessToken;
  } catch (error) {
    console.error('Token refresh failed:', error.response.data);
    // Redirect to login
    window.location.href = '/login';
  }
}
```

## API Integration Examples

### Creating a Donor Profile

```javascript
// JavaScript/Node.js Example
async function createDonorProfile() {
  const accessToken = localStorage.getItem('accessToken');
  
  try {
    const response = await axios.post(
      'http://localhost:5000/api/donors/profile',
      {
        bloodGroup: 'O+',
        maxDistance: 25,
        emergencyOnly: false,
        preferredTimes: ['morning', 'evening']
      },
      {
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      }
    );

    console.log('Donor profile created:', response.data.data);
    return response.data.data;
  } catch (error) {
    console.error('Failed to create donor profile:', error.response.data);
    throw error;
  }
}
```

### Creating a Blood Request

```javascript
// JavaScript/Node.js Example
async function createBloodRequest() {
  const accessToken = localStorage.getItem('accessToken');
  
  try {
    const response = await axios.post(
      'http://localhost:5000/api/requests',
      {
        bloodGroup: 'O+',
        urgencyLevel: 'high',
        unitsNeeded: 2,
        location: {
          hospital: 'City General Hospital',
          address: '123 Main St',
          city: 'San Francisco',
          coordinates: [-122.4194, 37.7749]
        },
        patientInfo: {
          age: 45,
          gender: 'male',
          condition: 'Surgery preparation'
        },
        description: 'Urgent need for O+ blood for scheduled surgery'
      },
      {
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      }
    );

    console.log('Blood request created:', response.data.data);
    return response.data.data;
  } catch (error) {
    console.error('Failed to create blood request:', error.response.data);
    throw error;
  }
}
```

### Finding Matching Donors

```javascript
// JavaScript/Node.js Example
async function findMatchingDonors(requestId) {
  const accessToken = localStorage.getItem('accessToken');
  
  try {
    const response = await axios.get(
      `http://localhost:5000/api/requests/${requestId}/matches`,
      {
        params: {
          maxDistance: 50 // km
        },
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      }
    );

    const matches = response.data.data;
    console.log(`Found ${matches.length} matching donors`);
    
    // Display donor information
    matches.forEach((match, index) => {
      console.log(`\nDonor ${index + 1}:`);
      console.log(`  Blood Group: ${match.donor.bloodGroup}`);
      console.log(`  Distance: ${match.distance.toFixed(2)} km`);
      console.log(`  Trust Score: ${match.trustScore}/100`);
      console.log(`  Compatibility: ${match.compatibilityScore}/100`);
    });
    
    return matches;
  } catch (error) {
    console.error('Failed to find matching donors:', error.response.data);
    throw error;
  }
}
```

### Contacting a Donor

```javascript
// JavaScript/Node.js Example
async function contactDonor(requestId, donorId) {
  const accessToken = localStorage.getItem('accessToken');
  
  try {
    const response = await axios.post(
      `http://localhost:5000/api/requests/${requestId}/contact-donor`,
      {
        donorId: donorId
      },
      {
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      }
    );

    console.log('Donor contacted successfully');
    console.log('Chat room created:', response.data.data);
    return response.data.data;
  } catch (error) {
    console.error('Failed to contact donor:', error.response.data);
    throw error;
  }
}
```

### Recording a Donation

```javascript
// JavaScript/Node.js Example
async function recordDonation() {
  const accessToken = localStorage.getItem('accessToken');
  
  try {
    const response = await axios.post(
      'http://localhost:5000/api/donors/donation',
      {
        date: new Date().toISOString(),
        location: 'City Blood Bank',
        bloodType: 'O+',
        unitsCollected: 1,
        notes: 'Routine donation'
      },
      {
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      }
    );

    console.log('Donation recorded successfully');
    console.log('Updated profile:', response.data.data);
    return response.data.data;
  } catch (error) {
    console.error('Failed to record donation:', error.response.data);
    throw error;
  }
}
```

## WebSocket Integration

### Connecting to WebSocket

```javascript
// JavaScript/Node.js Example using Socket.IO client
const io = require('socket.io-client');

function connectWebSocket(accessToken) {
  const socket = io('http://localhost:5000', {
    auth: {
      token: accessToken
    },
    transports: ['websocket']
  });

  // Connection events
  socket.on('connect', () => {
    console.log('Connected to WebSocket server');
    console.log('Socket ID:', socket.id);
  });

  socket.on('disconnect', () => {
    console.log('Disconnected from WebSocket server');
  });

  socket.on('connect_error', (error) => {
    console.error('Connection error:', error.message);
  });

  return socket;
}
```

### Joining a Chat Room

```javascript
// JavaScript/Node.js Example
function joinChatRoom(socket, roomId) {
  socket.emit('join_room', { roomId }, (response) => {
    if (response.success) {
      console.log('Joined chat room:', roomId);
    } else {
      console.error('Failed to join room:', response.message);
    }
  });
}
```

### Sending Messages

```javascript
// JavaScript/Node.js Example
function sendMessage(socket, roomId, content) {
  socket.emit('send_message', {
    roomId,
    content,
    messageType: 'text'
  }, (response) => {
    if (response.success) {
      console.log('Message sent:', response.data.message);
    } else {
      console.error('Failed to send message:', response.message);
    }
  });
}
```

### Receiving Messages

```javascript
// JavaScript/Node.js Example
function setupMessageListeners(socket) {
  // New message received
  socket.on('new_message', (data) => {
    console.log('New message:', data.message);
    // Update UI with new message
  });

  // Typing indicator
  socket.on('user_typing', (data) => {
    console.log(`${data.userId} is typing...`);
    // Show typing indicator in UI
  });

  // Message read receipt
  socket.on('message_read', (data) => {
    console.log('Message read:', data.messageId);
    // Update message status in UI
  });

  // Donor response notification
  socket.on('donor_response', (data) => {
    console.log('Donor response:', data);
    // Show notification to user
  });
}
```

### Complete WebSocket Example

```javascript
// JavaScript/Node.js Example - Complete chat integration
const io = require('socket.io-client');

class ChatClient {
  constructor(accessToken) {
    this.socket = io('http://localhost:5000', {
      auth: { token: accessToken },
      transports: ['websocket']
    });
    
    this.setupListeners();
  }

  setupListeners() {
    this.socket.on('connect', () => {
      console.log('Connected to chat server');
    });

    this.socket.on('new_message', (data) => {
      this.handleNewMessage(data);
    });

    this.socket.on('user_typing', (data) => {
      this.handleTypingIndicator(data);
    });

    this.socket.on('donor_response', (data) => {
      this.handleDonorResponse(data);
    });
  }

  joinRoom(roomId) {
    return new Promise((resolve, reject) => {
      this.socket.emit('join_room', { roomId }, (response) => {
        if (response.success) {
          resolve(response);
        } else {
          reject(new Error(response.message));
        }
      });
    });
  }

  sendMessage(roomId, content) {
    return new Promise((resolve, reject) => {
      this.socket.emit('send_message', {
        roomId,
        content,
        messageType: 'text'
      }, (response) => {
        if (response.success) {
          resolve(response.data.message);
        } else {
          reject(new Error(response.message));
        }
      });
    });
  }

  sendTypingIndicator(roomId) {
    this.socket.emit('typing', { roomId });
  }

  markAsRead(roomId, messageIds) {
    this.socket.emit('mark_read', { roomId, messageIds });
  }

  handleNewMessage(data) {
    console.log('New message received:', data.message);
    // Implement your UI update logic here
  }

  handleTypingIndicator(data) {
    console.log(`User ${data.userId} is typing in room ${data.roomId}`);
    // Show typing indicator in UI
  }

  handleDonorResponse(data) {
    console.log('Donor response:', data);
    // Show notification to user
  }

  disconnect() {
    this.socket.disconnect();
  }
}

// Usage
const accessToken = localStorage.getItem('accessToken');
const chatClient = new ChatClient(accessToken);

// Join a room and send a message
async function startChat(roomId) {
  try {
    await chatClient.joinRoom(roomId);
    console.log('Joined room successfully');
    
    const message = await chatClient.sendMessage(roomId, 'Hello! I need blood donation.');
    console.log('Message sent:', message);
  } catch (error) {
    console.error('Chat error:', error);
  }
}
```

## Error Handling

### Standard Error Response Format

```json
{
  "success": false,
  "message": "Error description",
  "details": ["Additional error details"]
}
```

### Common HTTP Status Codes

- **200 OK**: Request successful
- **201 Created**: Resource created successfully
- **400 Bad Request**: Invalid input data
- **401 Unauthorized**: Authentication required or failed
- **403 Forbidden**: Insufficient permissions
- **404 Not Found**: Resource not found
- **409 Conflict**: Resource already exists
- **422 Unprocessable Entity**: Validation failed
- **429 Too Many Requests**: Rate limit exceeded
- **500 Internal Server Error**: Server error
- **503 Service Unavailable**: Service temporarily unavailable

### Error Handling Best Practices

```javascript
// JavaScript/Node.js Example
async function makeApiRequest() {
  try {
    const response = await axios.get('http://localhost:5000/api/donors/profile', {
      headers: {
        'Authorization': `Bearer ${accessToken}`
      }
    });
    
    return response.data;
  } catch (error) {
    if (error.response) {
      // Server responded with error status
      const status = error.response.status;
      const message = error.response.data.message;
      
      switch (status) {
        case 401:
          // Token expired or invalid - try to refresh
          try {
            const newToken = await refreshToken();
            // Retry the request with new token
            return makeApiRequest();
          } catch (refreshError) {
            // Refresh failed - redirect to login
            window.location.href = '/login';
          }
          break;
          
        case 404:
          console.error('Resource not found:', message);
          break;
          
        case 429:
          console.error('Rate limit exceeded. Please try again later.');
          break;
          
        default:
          console.error(`API error (${status}):`, message);
      }
    } else if (error.request) {
      // Request made but no response received
      console.error('Network error: No response from server');
    } else {
      // Error in request setup
      console.error('Request error:', error.message);
    }
    
    throw error;
  }
}
```

## Rate Limiting

### Rate Limit Headers

The API includes rate limit information in response headers:

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1640000000
```

### Rate Limits by Endpoint Type

- **Authentication endpoints**: 5 requests per 15 minutes per IP
- **Standard API endpoints**: 100 requests per 15 minutes per user
- **Search/matching endpoints**: 50 requests per 15 minutes per user
- **WebSocket connections**: 10 connections per user

### Handling Rate Limits

```javascript
// JavaScript/Node.js Example
async function makeRateLimitedRequest() {
  try {
    const response = await axios.get('http://localhost:5000/api/requests', {
      headers: {
        'Authorization': `Bearer ${accessToken}`
      }
    });
    
    // Check rate limit headers
    const remaining = response.headers['x-ratelimit-remaining'];
    const reset = response.headers['x-ratelimit-reset'];
    
    console.log(`Rate limit remaining: ${remaining}`);
    console.log(`Rate limit resets at: ${new Date(reset * 1000)}`);
    
    return response.data;
  } catch (error) {
    if (error.response && error.response.status === 429) {
      const retryAfter = error.response.headers['retry-after'];
      console.log(`Rate limit exceeded. Retry after ${retryAfter} seconds`);
      
      // Wait and retry
      await new Promise(resolve => setTimeout(resolve, retryAfter * 1000));
      return makeRateLimitedRequest();
    }
    
    throw error;
  }
}
```

## Best Practices

### 1. Secure Token Storage

```javascript
// ✅ Good: Use secure storage
// For web apps: localStorage or sessionStorage
localStorage.setItem('accessToken', token);

// For mobile apps: Use secure storage libraries
// - iOS: Keychain
// - Android: EncryptedSharedPreferences

// ❌ Bad: Don't store tokens in cookies without HttpOnly flag
// ❌ Bad: Don't store tokens in URL parameters
```

### 2. Automatic Token Refresh

```javascript
// ✅ Good: Implement automatic token refresh
axios.interceptors.response.use(
  response => response,
  async error => {
    const originalRequest = error.config;
    
    if (error.response.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      
      try {
        const newToken = await refreshToken();
        originalRequest.headers['Authorization'] = `Bearer ${newToken}`;
        return axios(originalRequest);
      } catch (refreshError) {
        // Redirect to login
        window.location.href = '/login';
        return Promise.reject(refreshError);
      }
    }
    
    return Promise.reject(error);
  }
);
```

### 3. Request Timeout

```javascript
// ✅ Good: Set reasonable timeouts
const response = await axios.get('http://localhost:5000/api/requests', {
  timeout: 10000, // 10 seconds
  headers: {
    'Authorization': `Bearer ${accessToken}`
  }
});
```

### 4. Retry Logic

```javascript
// ✅ Good: Implement retry logic for transient failures
async function makeRequestWithRetry(url, options, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await axios.get(url, options);
    } catch (error) {
      if (i === maxRetries - 1) throw error;
      
      // Only retry on network errors or 5xx status codes
      if (!error.response || error.response.status >= 500) {
        const delay = Math.pow(2, i) * 1000; // Exponential backoff
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      
      throw error;
    }
  }
}
```

### 5. Pagination

```javascript
// ✅ Good: Use pagination for large datasets
async function getAllRequests() {
  const allRequests = [];
  let offset = 0;
  const limit = 20;
  
  while (true) {
    const response = await axios.get('http://localhost:5000/api/requests', {
      params: { limit, offset },
      headers: {
        'Authorization': `Bearer ${accessToken}`
      }
    });
    
    const requests = response.data.data.requests;
    allRequests.push(...requests);
    
    if (requests.length < limit) {
      break; // No more data
    }
    
    offset += limit;
  }
  
  return allRequests;
}
```

### 6. WebSocket Reconnection

```javascript
// ✅ Good: Implement automatic reconnection
class ResilientChatClient {
  constructor(accessToken) {
    this.accessToken = accessToken;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.connect();
  }

  connect() {
    this.socket = io('http://localhost:5000', {
      auth: { token: this.accessToken },
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: this.maxReconnectAttempts
    });

    this.socket.on('connect', () => {
      console.log('Connected to WebSocket');
      this.reconnectAttempts = 0;
    });

    this.socket.on('disconnect', (reason) => {
      console.log('Disconnected:', reason);
      
      if (reason === 'io server disconnect') {
        // Server disconnected - manual reconnection needed
        this.socket.connect();
      }
    });

    this.socket.on('reconnect_attempt', (attemptNumber) => {
      console.log(`Reconnection attempt ${attemptNumber}`);
    });

    this.socket.on('reconnect_failed', () => {
      console.error('Failed to reconnect after maximum attempts');
      // Notify user and provide manual reconnect option
    });
  }
}
```

### 7. Input Validation

```javascript
// ✅ Good: Validate input before sending to API
function validateBloodRequest(data) {
  const errors = [];
  
  if (!['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].includes(data.bloodGroup)) {
    errors.push('Invalid blood group');
  }
  
  if (!['low', 'medium', 'high', 'emergency'].includes(data.urgencyLevel)) {
    errors.push('Invalid urgency level');
  }
  
  if (data.unitsNeeded < 1) {
    errors.push('Units needed must be at least 1');
  }
  
  if (!data.location || !data.location.coordinates || data.location.coordinates.length !== 2) {
    errors.push('Valid location coordinates required');
  }
  
  if (errors.length > 0) {
    throw new Error(`Validation failed: ${errors.join(', ')}`);
  }
  
  return true;
}
```

## Support

For additional help:
- **Documentation**: https://docs.blooddonation.example.com
- **API Status**: https://status.blooddonation.example.com
- **Support Email**: support@blooddonation.example.com
- **GitHub Issues**: https://github.com/blooddonation/platform/issues

## Changelog

### Version 1.0.0 (Current)
- Initial API release
- Authentication with JWT and OAuth
- Donor and seeker profile management
- Blood request creation and matching
- Real-time chat communication
- Admin management tools
