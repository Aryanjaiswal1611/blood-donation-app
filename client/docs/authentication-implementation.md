# Authentication UI Implementation

## Overview

This document describes the authentication UI components implemented for the Blood Donation Platform, including login, registration, Google OAuth integration, JWT token management, and protected routes.

## Components Implemented

### 1. AuthContext (`src/contexts/AuthContext.tsx`)

A React context that manages authentication state across the application.

**Features:**
- Centralized authentication state management
- User profile loading on app initialization
- Login, register, and logout functions
- Google OAuth integration
- Automatic token storage in localStorage

**API:**
```typescript
interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: LoginCredentials) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => Promise<void>;
  loginWithGoogle: () => void;
}
```

### 2. LoginPage (`src/pages/auth/LoginPage.tsx`)

Full-featured login page with email/password and Google OAuth.

**Features:**
- Email and password validation
- Error handling and display
- Google OAuth button
- Loading states
- Redirect to intended page after login
- OAuth error handling from URL params

**Validation:**
- Email format validation
- Required field validation
- Minimum password length (6 characters)

### 3. RegisterPage (`src/pages/auth/RegisterPage.tsx`)

Comprehensive registration form supporting both donor and seeker roles.

**Features:**
- Role-based registration (donor/seeker)
- Blood group selection for donors
- Location information collection
- Password confirmation
- Google OAuth registration
- Form validation with error messages

**Validation:**
- All required fields
- Email format
- Password length (minimum 6 characters)
- Password confirmation match
- Blood group required for donors
- Location information required

### 4. ProtectedRoute (`src/components/auth/ProtectedRoute.tsx`)

Route wrapper component that enforces authentication and role-based access.

**Features:**
- Authentication check
- Loading state handling
- Role-based access control
- Automatic redirect to login for unauthenticated users
- Redirect to appropriate dashboard for unauthorized roles
- Preserves intended destination URL

**Usage:**
```tsx
<ProtectedRoute allowedRoles={['donor']}>
  <DonorDashboard />
</ProtectedRoute>
```

### 5. OAuthCallbackPage (`src/pages/auth/OAuthCallbackPage.tsx`)

Handles the OAuth callback from Google authentication.

**Features:**
- Token extraction from URL
- Error handling for failed OAuth
- Automatic token storage
- Redirect to appropriate dashboard based on user role

### 6. UserMenu (`src/components/auth/UserMenu.tsx`)

Dropdown menu component for authenticated users.

**Features:**
- User avatar with initials
- User information display
- Dashboard link
- Profile settings link
- Logout functionality
- Click-outside to close
- Smooth animations

## JWT Token Management

### Token Storage

- **Access Token**: Stored in `localStorage` as `accessToken`
- **Refresh Token**: Stored in secure HttpOnly cookie by the backend

### Auto-Refresh Implementation

The API client (`src/config/api.ts`) includes automatic token refresh:

1. **Request Interceptor**: Adds access token to all requests
2. **Response Interceptor**: Handles 401 errors by:
   - Attempting to refresh the token using the refresh endpoint
   - Retrying the original request with the new token
   - Redirecting to login if refresh fails

**Flow:**
```
Request → Add Token → API Call
  ↓
401 Error → Refresh Token → Retry Request
  ↓
Success or Redirect to Login
```

## Google OAuth Integration

### Frontend Flow

1. User clicks "Sign in with Google" button
2. `loginWithGoogle()` redirects to `/api/auth/google`
3. Backend handles Google OAuth flow
4. Google redirects to `/api/auth/google/callback`
5. Backend redirects to `/auth/callback?token=...&success=true`
6. `OAuthCallbackPage` extracts token and stores it
7. User is redirected to appropriate dashboard

### Backend Requirements

The backend must have:
- Google OAuth strategy configured with Passport.js
- `/api/auth/google` endpoint to initiate OAuth
- `/api/auth/google/callback` endpoint to handle callback
- Redirect to frontend with token on success

## Protected Routes

Routes are protected using the `ProtectedRoute` component:

```tsx
// Donor-only route
<ProtectedRoute allowedRoles={['donor']}>
  <DonorDashboard />
</ProtectedRoute>

// Seeker-only route
<ProtectedRoute allowedRoles={['seeker']}>
  <SeekerDashboard />
</ProtectedRoute>

// Any authenticated user
<ProtectedRoute>
  <ProfilePage />
</ProtectedRoute>
```

## Security Features

1. **Password Validation**: Minimum 6 characters (enforced on both frontend and backend)
2. **Email Validation**: Proper email format checking
3. **HTTPS Only**: Secure cookies require HTTPS in production
4. **HttpOnly Cookies**: Refresh tokens not accessible via JavaScript
5. **Token Expiration**: Automatic refresh before expiration
6. **CSRF Protection**: SameSite cookie attribute
7. **Input Sanitization**: All inputs validated before submission

## Error Handling

### Login Errors
- Invalid credentials
- Network errors
- OAuth failures
- Rate limiting

### Registration Errors
- Duplicate email
- Validation errors
- Network errors
- OAuth failures

### Token Errors
- Expired tokens (auto-refresh)
- Invalid tokens (redirect to login)
- Refresh failures (redirect to login)

## User Experience

### Loading States
- Form submission loading
- Initial app loading (checking authentication)
- OAuth redirect loading

### Error Display
- Inline error messages
- Clear error descriptions
- OAuth error handling from URL params

### Redirects
- Post-login redirect to intended page
- Role-based dashboard redirects
- Unauthorized access redirects

## Integration with App

The `AuthProvider` wraps the entire application in `App.tsx`:

```tsx
<QueryClientProvider client={queryClient}>
  <AuthProvider>
    <RouterProvider router={router} />
  </AuthProvider>
</QueryClientProvider>
```

This ensures authentication state is available throughout the app.

## Testing Considerations

### Manual Testing Checklist

- [ ] Login with valid credentials
- [ ] Login with invalid credentials
- [ ] Register as donor with all fields
- [ ] Register as seeker with all fields
- [ ] Google OAuth login
- [ ] Google OAuth registration
- [ ] Token auto-refresh on 401
- [ ] Protected route access when authenticated
- [ ] Protected route redirect when not authenticated
- [ ] Role-based access control
- [ ] Logout functionality
- [ ] User menu interactions

### Edge Cases

- [ ] Expired token handling
- [ ] Network failure during auth
- [ ] OAuth callback errors
- [ ] Concurrent requests during token refresh
- [ ] Browser back button after logout
- [ ] Multiple tabs with different auth states

## Future Enhancements

1. **Password Reset**: Forgot password functionality
2. **Email Verification**: Verify email after registration
3. **Two-Factor Authentication**: Optional 2FA for enhanced security
4. **Social Login**: Additional OAuth providers (Facebook, Apple)
5. **Remember Me**: Persistent login option
6. **Session Management**: View and revoke active sessions
7. **Password Strength Meter**: Visual feedback on password strength
8. **Biometric Authentication**: Fingerprint/Face ID on mobile

## API Endpoints Used

- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `POST /api/auth/refresh` - Token refresh
- `GET /api/auth/profile` - Get user profile
- `GET /api/auth/google` - Initiate Google OAuth
- `GET /api/auth/google/callback` - Google OAuth callback

## Dependencies

- `react-router-dom` - Routing and navigation
- `framer-motion` - Animations
- `axios` - HTTP client
- `@tanstack/react-query` - Server state management (optional for auth)

## Configuration

### Environment Variables

```env
VITE_API_URL=http://localhost:5000/api
```

### Backend Configuration Required

- Google OAuth credentials
- JWT secret keys
- Cookie configuration
- CORS settings
- Frontend URL for OAuth redirects
