# Blood Donation Platform API - Quick Reference

## Base URL
```
Development: http://localhost:5000/api
Production: https://api.blooddonation.example.com/api
```

## Authentication
All endpoints (except auth) require Bearer token:
```
Authorization: Bearer <your_access_token>
```

## Quick Start

### 1. Register
```bash
POST /auth/register
{
  "email": "user@example.com",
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
}
```

### 2. Login
```bash
POST /auth/login
{
  "email": "user@example.com",
  "password": "SecurePass123!"
}
```

### 3. Use Access Token
```bash
GET /auth/profile
Authorization: Bearer <access_token>
```

## Core Endpoints

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/register` | Register new user |
| POST | `/auth/login` | Login user |
| POST | `/auth/refresh` | Refresh access token |
| POST | `/auth/logout` | Logout user |
| GET | `/auth/profile` | Get current user profile |
| PUT | `/auth/profile` | Update user profile |
| GET | `/auth/google` | Google OAuth login |

### Donor Profile
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/donors/profile` | Create donor profile |
| GET | `/donors/profile` | Get donor profile |
| PUT | `/donors/profile` | Update donor profile |
| PUT | `/donors/availability` | Set availability status |
| POST | `/donors/donation` | Record donation |
| GET | `/donors/history` | Get donation history |
| PUT | `/donors/location` | Update location |
| GET | `/donors/eligible` | Get eligible donors |

### Blood Requests
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/requests` | Create blood request |
| GET | `/requests` | Get blood requests (with filters) |
| GET | `/requests/emergency` | Get emergency requests |
| GET | `/requests/:id` | Get specific request |
| PUT | `/requests/:id` | Update request |
| DELETE | `/requests/:id` | Cancel request |
| GET | `/requests/:id/matches` | Find matching donors |
| POST | `/requests/:id/contact-donor` | Contact a donor |
| PUT | `/requests/:id/donor-response` | Update donor response |
| POST | `/requests/:id/emergency-notify` | Send emergency notifications |

### Chat
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/chat/rooms` | Create chat room |
| GET | `/chat/rooms` | Get user's chat rooms |
| GET | `/chat/rooms/:id` | Get specific chat room |
| GET | `/chat/rooms/:id/messages` | Get message history |
| POST | `/chat/rooms/:id/messages` | Send message |
| PUT | `/chat/rooms/:id/read` | Mark messages as read |
| PUT | `/chat/rooms/:id/archive` | Archive chat room |

### Notifications
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/notifications` | Get user notifications |
| PUT | `/notifications/:id/read` | Mark notification as read |
| PUT | `/notifications/read-all` | Mark all as read |
| DELETE | `/notifications/:id` | Delete notification |
| POST | `/notifications/subscribe` | Subscribe to push notifications |
| DELETE | `/notifications/unsubscribe` | Unsubscribe from push |

### Admin
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/admin/dashboard` | Get dashboard stats |
| GET | `/admin/users` | Get users list |
| GET | `/admin/users/:id` | Get user details |
| PUT | `/admin/users/:id/verify` | Verify user |
| PUT | `/admin/users/:id/unverify` | Unverify user |
| PUT | `/admin/users/:id/activate` | Activate user |
| PUT | `/admin/users/:id/deactivate` | Deactivate user |
| GET | `/admin/reports` | Get abuse reports |
| POST | `/admin/reports/:id/action` | Handle report |
| GET | `/admin/audit-logs` | Get audit logs |

### Health & Monitoring
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | System health check |
| GET | `/health/detailed` | Detailed health metrics |
| GET | `/monitoring/metrics` | System metrics |
| GET | `/monitoring/apm` | APM metrics |

## Common Query Parameters

### Pagination
```
?limit=20&offset=0
```

### Filtering Blood Requests
```
?bloodGroup=O+&urgencyLevel=high&status=active&maxDistance=50
```

### Date Range
```
?startDate=2024-01-01&endDate=2024-12-31
```

### Chat Room Status
```
?status=active  // active, archived, all
```

## Response Format

### Success Response
```json
{
  "success": true,
  "message": "Operation successful",
  "data": { ... }
}
```

### Error Response
```json
{
  "success": false,
  "message": "Error description",
  "details": ["Additional error details"]
}
```

## HTTP Status Codes

| Code | Meaning |
|------|---------|
| 200 | OK - Request successful |
| 201 | Created - Resource created |
| 400 | Bad Request - Invalid input |
| 401 | Unauthorized - Authentication required |
| 403 | Forbidden - Insufficient permissions |
| 404 | Not Found - Resource not found |
| 409 | Conflict - Resource already exists |
| 422 | Unprocessable Entity - Validation failed |
| 429 | Too Many Requests - Rate limit exceeded |
| 500 | Internal Server Error |
| 503 | Service Unavailable |

## Blood Groups
Valid values: `A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-`

## Urgency Levels
Valid values: `low`, `medium`, `high`, `emergency`

## User Roles
Valid values: `donor`, `seeker`, `admin`

## WebSocket Events

### Client → Server
| Event | Description | Payload |
|-------|-------------|---------|
| `join_room` | Join chat room | `{ roomId: string }` |
| `leave_room` | Leave chat room | `{ roomId: string }` |
| `send_message` | Send message | `{ roomId, content, messageType }` |
| `typing` | Send typing indicator | `{ roomId }` |
| `mark_read` | Mark messages as read | `{ roomId, messageIds }` |

### Server → Client
| Event | Description | Payload |
|-------|-------------|---------|
| `new_message` | New message received | `{ message }` |
| `user_typing` | User is typing | `{ userId, roomId }` |
| `message_read` | Message read receipt | `{ messageId, userId }` |
| `donor_response` | Donor accepted/rejected | `{ requestId, status }` |
| `emergency_alert` | Emergency request | `{ request }` |

## Rate Limits

| Endpoint Type | Limit |
|---------------|-------|
| Authentication | 5 requests / 15 min |
| Standard API | 100 requests / 15 min |
| Search/Matching | 50 requests / 15 min |
| WebSocket | 10 connections / user |

## Code Examples

### JavaScript/Node.js
```javascript
const axios = require('axios');

// Login
const response = await axios.post('http://localhost:5000/api/auth/login', {
  email: 'user@example.com',
  password: 'SecurePass123!'
});

const accessToken = response.data.data.accessToken;

// Make authenticated request
const profile = await axios.get('http://localhost:5000/api/auth/profile', {
  headers: { 'Authorization': `Bearer ${accessToken}` }
});
```

### Python
```python
import requests

# Login
response = requests.post('http://localhost:5000/api/auth/login', json={
    'email': 'user@example.com',
    'password': 'SecurePass123!'
})

access_token = response.json()['data']['accessToken']

# Make authenticated request
headers = {'Authorization': f'Bearer {access_token}'}
profile = requests.get('http://localhost:5000/api/auth/profile', headers=headers)
```

### cURL
```bash
# Login
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"SecurePass123!"}'

# Make authenticated request
curl -X GET http://localhost:5000/api/auth/profile \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

## Interactive Documentation

Visit these URLs for interactive API testing:
- **Swagger UI**: http://localhost:5000/api/docs
- **OpenAPI JSON**: http://localhost:5000/api/docs/openapi.json
- **OpenAPI YAML**: http://localhost:5000/api/docs/openapi.yaml
- **Postman Collection**: http://localhost:5000/api/docs/postman
- **Code Examples**: http://localhost:5000/api/docs/examples

## Support Resources

- **Full Developer Guide**: `server/docs/api/DEVELOPER_GUIDE.md`
- **OpenAPI Spec**: `server/docs/api/openapi.yaml`
- **GitHub**: https://github.com/blooddonation/platform
- **Support Email**: support@blooddonation.example.com

## Common Workflows

### Donor Registration Flow
1. Register as donor → `POST /auth/register` (role: "donor")
2. Create donor profile → `POST /donors/profile`
3. Set availability → `PUT /donors/availability`
4. Wait for blood request notifications

### Seeker Request Flow
1. Register as seeker → `POST /auth/register` (role: "seeker")
2. Create blood request → `POST /requests`
3. Find matching donors → `GET /requests/:id/matches`
4. Contact donor → `POST /requests/:id/contact-donor`
5. Chat with donor → WebSocket or `POST /chat/rooms/:id/messages`

### Emergency Request Flow
1. Create emergency request → `POST /requests` (urgencyLevel: "emergency")
2. Trigger emergency notifications → `POST /requests/:id/emergency-notify`
3. System notifies all compatible donors within 50km
4. Monitor donor responses in real-time

## Best Practices

1. **Always validate input** before sending to API
2. **Implement token refresh** for seamless user experience
3. **Handle rate limits** gracefully with retry logic
4. **Use WebSocket** for real-time features
5. **Implement error handling** for all API calls
6. **Store tokens securely** (never in URL or plain cookies)
7. **Use HTTPS** in production
8. **Implement request timeouts** (10-30 seconds)
9. **Log errors** for debugging
10. **Test with Postman/Swagger** before integration

## Troubleshooting

### 401 Unauthorized
- Check if access token is valid
- Try refreshing token: `POST /auth/refresh`
- Re-login if refresh fails

### 429 Rate Limit Exceeded
- Wait for rate limit reset (check `X-RateLimit-Reset` header)
- Implement exponential backoff
- Reduce request frequency

### WebSocket Connection Failed
- Verify access token is valid
- Check network connectivity
- Ensure WebSocket protocol is supported
- Try reconnecting with exponential backoff

### 500 Internal Server Error
- Check server logs
- Verify request payload format
- Contact support if issue persists
