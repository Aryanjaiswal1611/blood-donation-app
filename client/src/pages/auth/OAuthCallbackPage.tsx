import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import LoadingSpinner from '../../components/common/LoadingSpinner';

const OAuthCallbackPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    const token = searchParams.get('token');
    const success = searchParams.get('success');
    const error = searchParams.get('error');

    if (error) {
      // Handle OAuth error
      navigate('/login?error=oauth_failed', { replace: true });
      return;
    }

    if (success && token) {
      // Store token and reload to fetch user profile
      localStorage.setItem('accessToken', token);
      
      // Redirect based on user role
      if (user) {
        const dashboardPath = user.role === 'donor' ? '/donor/dashboard' : '/seeker/dashboard';
        navigate(dashboardPath, { replace: true });
      } else {
        // Reload page to trigger user profile fetch
        window.location.href = '/';
      }
    } else {
      // Invalid callback
      navigate('/login', { replace: true });
    }
  }, [searchParams, navigate, user]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <LoadingSpinner />
    </div>
  );
};

export default OAuthCallbackPage;
