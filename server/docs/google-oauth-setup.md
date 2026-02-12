# Google OAuth Integration Setup

This document explains how to set up and use Google OAuth authentication in the Blood Donation Platform.

## Prerequisites

1. Google Cloud Console project with OAuth 2.0 credentials
2. Environment variables configured
3. Frontend application to handle OAuth callbacks

## Environment Variables

Add the following environment variables to your `.env` file:

```env
# Google OAuth Configuration
GOOGLE_CLIENT_ID=your_google_client_id_here
GOOGLE_CLIENT_SECRET=your_google_client_secret_here
FRONTEND_URL=http://localhost:3000
```

## Google Cloud Console Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Enable the Google+ API
4. Go to "Credentials" → "Create Credentials" → "OAuth 2.0 Client IDs"
5. Set application type to "Web application"
6. Add authorized redirect URIs:
   - `http://localhost:5000/api/auth/google/callback` (development)
   - `https://yourdomain.com/api/auth/google/callback` (production)

## API Endpoints

### Initiate Google OAuth
```
GET /api/auth/google
```
Redirects user to Google OAuth consent screen.

### OAuth Callback (handled automatically)
```
GET /api/auth/google/callback
```
Google redirects here after user consent. Automatically creates/links user account and redirects to frontend.

### Link Google Account to Existing User
```
POST /api/auth/google/link
Authorization: Bearer <access_token>
Content-Type: application/json

{
  "googleId": "google_user_id"
}
```

### Unlink Google Account
```
DELETE /api/auth/google/unlink
Authorization: Bearer <access_token>
```

## Frontend Integration

### Initiate OAuth Flow
```javascript
// Redirect user to Google OAuth
window.location.href = '/api/auth/google';
```

### Handle OAuth Callback
```javascript
// In your callback route (e.g., /auth/callback)
const urlParams = new URLSearchParams(window.location.search);
const token = urlParams.get('token');
const error = urlParams.get('error');

if (token) {
  // Store token and redirect to dashboard
  localStorage.setItem('accessToken', token);
  window.location.href = '/dashboard';
} else if (error) {
  // Handle error
  console.error('OAuth failed:', error);
}
```

## User Account Behavior

### New Users
- Automatically creates account with Google profile information
- Sets default role as 'seeker' (can be changed later)
- Marks account as verified (Google accounts are trusted)
- Sets default location (user should update this)

### Existing Users
- Links Google account to existing user
- Updates verification status to true
- Preserves all existing user data

### OAuth-Only Users
- Cannot login with password (no password set)
- Must use Google OAuth for authentication
- Cannot unlink Google account without first setting a password

## Security Features

- Google ID is stored securely and not exposed in API responses
- Prevents linking same Google account to multiple users
- Validates Google profile information before account creation
- Maintains audit trail of OAuth operations

## Error Handling

Common error scenarios:
- Missing Google credentials → 500 Internal Server Error
- Invalid Google profile → 400 Bad Request
- Google account already linked → 409 Conflict
- Attempting to unlink without password → 400 Bad Request

## Testing

The implementation includes comprehensive tests covering:
- OAuth user creation and linking
- Account unlinking with proper validation
- Error scenarios and edge cases
- Integration with existing authentication system

Run tests with:
```bash
npm test -- --testPathPattern=auth.test.ts
```