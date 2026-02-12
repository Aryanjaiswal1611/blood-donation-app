import { createBrowserRouter, Navigate } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ProtectedRoute from '../components/auth/ProtectedRoute';

// Lazy load pages for code splitting
const HomePage = lazy(() => import('../pages/HomePage'));
const LoginPage = lazy(() => import('../pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('../pages/auth/RegisterPage'));
const OAuthCallbackPage = lazy(() => import('../pages/auth/OAuthCallbackPage'));
const DonorDashboard = lazy(() => import('../pages/donor/DonorDashboard'));
const SeekerDashboard = lazy(() => import('../pages/seeker/SeekerDashboard'));
const ChatPage = lazy(() => import('../pages/ChatPage'));
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'));

// Admin pages
const AdminLayout = lazy(() => import('../components/admin/AdminLayout'));
const AdminDashboard = lazy(() => import('../pages/admin/AdminDashboard'));
const UserManagement = lazy(() => import('../pages/admin/UserManagement'));
const AdminAnalytics = lazy(() => import('../pages/admin/AdminAnalytics'));
const ReportsManagement = lazy(() => import('../pages/admin/ReportsManagement'));
const SystemMonitoring = lazy(() => import('../pages/admin/SystemMonitoring'));

// Wrapper component for lazy-loaded routes
const LazyRoute = ({ children }: { children: React.ReactNode }) => (
  <Suspense fallback={<LoadingSpinner />}>{children}</Suspense>
);

export const router = createBrowserRouter([
  {
    path: '/',
    element: (
      <LazyRoute>
        <HomePage />
      </LazyRoute>
    ),
  },
  {
    path: '/login',
    element: (
      <LazyRoute>
        <LoginPage />
      </LazyRoute>
    ),
  },
  {
    path: '/register',
    element: (
      <LazyRoute>
        <RegisterPage />
      </LazyRoute>
    ),
  },
  {
    path: '/auth/callback',
    element: (
      <LazyRoute>
        <OAuthCallbackPage />
      </LazyRoute>
    ),
  },
  {
    path: '/donor',
    children: [
      {
        path: 'dashboard',
        element: (
          <LazyRoute>
            <ProtectedRoute allowedRoles={['donor']}>
              <DonorDashboard />
            </ProtectedRoute>
          </LazyRoute>
        ),
      },
    ],
  },
  {
    path: '/seeker',
    children: [
      {
        path: 'dashboard',
        element: (
          <LazyRoute>
            <ProtectedRoute allowedRoles={['seeker']}>
              <SeekerDashboard />
            </ProtectedRoute>
          </LazyRoute>
        ),
      },
    ],
  },
  {
    path: '/chat',
    element: (
      <LazyRoute>
        <ProtectedRoute allowedRoles={['donor', 'seeker']}>
          <ChatPage />
        </ProtectedRoute>
      </LazyRoute>
    ),
  },
  {
    path: '/admin',
    element: (
      <LazyRoute>
        <ProtectedRoute allowedRoles={['admin']}>
          <AdminLayout />
        </ProtectedRoute>
      </LazyRoute>
    ),
    children: [
      {
        path: 'dashboard',
        element: (
          <LazyRoute>
            <AdminDashboard />
          </LazyRoute>
        ),
      },
      {
        path: 'users',
        element: (
          <LazyRoute>
            <UserManagement />
          </LazyRoute>
        ),
      },
      {
        path: 'analytics',
        element: (
          <LazyRoute>
            <AdminAnalytics />
          </LazyRoute>
        ),
      },
      {
        path: 'reports',
        element: (
          <LazyRoute>
            <ReportsManagement />
          </LazyRoute>
        ),
      },
      {
        path: 'monitoring',
        element: (
          <LazyRoute>
            <SystemMonitoring />
          </LazyRoute>
        ),
      },
      {
        index: true,
        element: <Navigate to="/admin/dashboard" replace />,
      },
    ],
  },
  {
    path: '/404',
    element: (
      <LazyRoute>
        <NotFoundPage />
      </LazyRoute>
    ),
  },
  {
    path: '*',
    element: <Navigate to="/404" replace />,
  },
]);
