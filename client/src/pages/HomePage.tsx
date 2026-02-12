import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from '../components/common/LanguageSwitcher';
import ThemeToggle from '../components/common/ThemeToggle';

const HomePage = () => {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-secondary-50 dark:from-gray-900 dark:to-gray-800">
      <div className="container-responsive py-responsive">
        <div className="flex justify-end items-center gap-4 mb-6">
          <ThemeToggle />
          <LanguageSwitcher />
        </div>
        
        <motion.header
          className="text-center mb-12 lg:mb-16"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <h1 className="text-responsive-3xl font-bold text-gradient mb-4 lg:mb-6">
            {t('app.title')}
          </h1>
          <p className="text-responsive-lg text-gray-600 dark:text-gray-300 max-w-3xl mx-auto leading-relaxed">
            {t('app.tagline')}
          </p>
        </motion.header>

        <div className="grid-responsive-2 gap-responsive max-w-5xl mx-auto mb-12 lg:mb-16">
          <motion.div
            className="card-interactive p-responsive"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            role="article"
            aria-labelledby="donor-heading"
          >
            <div className="flex items-center mb-4 lg:mb-6">
              <div className="w-12 h-12 lg:w-16 lg:h-16 bg-primary-100 dark:bg-primary-900 rounded-lg flex items-center justify-center mr-4 lg:mr-6">
                <span className="text-2xl lg:text-3xl" aria-hidden="true">🩸</span>
              </div>
              <h2 id="donor-heading" className="text-responsive-xl font-semibold">
                For Donors
              </h2>
            </div>
            <p className="text-responsive-base text-gray-600 dark:text-gray-300 mb-6 lg:mb-8 leading-relaxed">
              Register as a blood donor and help save lives by responding to
              urgent blood requests in your area. Join our community of heroes.
            </p>
            <Link
              to="/register?role=donor"
              className="btn-primary w-full block text-center touch-target text-responsive-base"
              aria-describedby="donor-heading"
            >
              Register as Donor
            </Link>
          </motion.div>

          <motion.div
            className="card-interactive p-responsive"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            role="article"
            aria-labelledby="seeker-heading"
          >
            <div className="flex items-center mb-4 lg:mb-6">
              <div className="w-12 h-12 lg:w-16 lg:h-16 bg-secondary-100 dark:bg-secondary-800 rounded-lg flex items-center justify-center mr-4 lg:mr-6">
                <span className="text-2xl lg:text-3xl" aria-hidden="true">🏥</span>
              </div>
              <h2 id="seeker-heading" className="text-responsive-xl font-semibold">
                For Seekers
              </h2>
            </div>
            <p className="text-responsive-base text-gray-600 dark:text-gray-300 mb-6 lg:mb-8 leading-relaxed">
              Request blood donations for yourself or others and connect with
              compatible donors in your vicinity. Get help when you need it most.
            </p>
            <Link
              to="/register?role=seeker"
              className="btn-primary w-full block text-center touch-target text-responsive-base"
              aria-describedby="seeker-heading"
            >
              Request Blood
            </Link>
          </motion.div>
        </div>

        <motion.section
          className="text-center"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.4 }}
          aria-labelledby="existing-users-heading"
        >
          <div className="card p-responsive max-w-2xl mx-auto">
            <h3 id="existing-users-heading" className="text-responsive-xl font-semibold mb-4 lg:mb-6">
              Already have an account?
            </h3>
            <p className="text-responsive-base text-gray-600 dark:text-gray-300 mb-6 lg:mb-8">
              Sign in to access your dashboard and manage your profile.
            </p>
            <Link 
              to="/login" 
              className="btn-secondary inline-block touch-target text-responsive-base px-8"
            >
              Sign In
            </Link>
          </div>
        </motion.section>

        {/* Features Section */}
        <motion.section
          className="mt-16 lg:mt-24"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.6 }}
          aria-labelledby="features-heading"
        >
          <h2 id="features-heading" className="text-responsive-2xl font-bold text-center mb-8 lg:mb-12">
            Why Choose Our Platform?
          </h2>
          <div className="grid-responsive-3 gap-responsive">
            <div className="card p-6 text-center">
              <div className="w-16 h-16 bg-blue-100 dark:bg-blue-900 rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl" aria-hidden="true">🔒</span>
              </div>
              <h3 className="text-responsive-lg font-semibold mb-3">Secure & Private</h3>
              <p className="text-responsive-sm text-gray-600 dark:text-gray-300">
                Your personal information is protected with enterprise-grade security.
              </p>
            </div>
            <div className="card p-6 text-center">
              <div className="w-16 h-16 bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl" aria-hidden="true">⚡</span>
              </div>
              <h3 className="text-responsive-lg font-semibold mb-3">Fast Matching</h3>
              <p className="text-responsive-sm text-gray-600 dark:text-gray-300">
                AI-powered matching connects you with compatible donors quickly.
              </p>
            </div>
            <div className="card p-6 text-center">
              <div className="w-16 h-16 bg-purple-100 dark:bg-purple-900 rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl" aria-hidden="true">💬</span>
              </div>
              <h3 className="text-responsive-lg font-semibold mb-3">Real-time Chat</h3>
              <p className="text-responsive-sm text-gray-600 dark:text-gray-300">
                Communicate directly with donors and seekers through secure messaging.
              </p>
            </div>
          </div>
        </motion.section>
      </div>
    </div>
  );
};

export default HomePage;
