import { motion } from 'framer-motion';

interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  fullScreen?: boolean;
}

const LoadingSpinner = ({ size = 'lg', fullScreen = true }: LoadingSpinnerProps) => {
  const sizeClasses = {
    sm: 'w-4 h-4 border-2',
    md: 'w-8 h-8 border-3',
    lg: 'w-16 h-16 border-4',
  };

  const spinner = (
    <motion.div
      className={`${sizeClasses[size]} border-primary-200 border-t-primary-600 rounded-full`}
      animate={{ rotate: 360 }}
      transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
    />
  );

  if (!fullScreen) {
    return spinner;
  }

  return (
    <div className="flex items-center justify-center min-h-screen">
      {spinner}
    </div>
  );
};

export default LoadingSpinner;
