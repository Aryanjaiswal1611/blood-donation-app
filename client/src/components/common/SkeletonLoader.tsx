import { motion } from 'framer-motion';

interface SkeletonProps {
  className?: string;
  variant?: 'text' | 'circular' | 'rectangular';
  width?: string | number;
  height?: string | number;
  animate?: boolean;
  lines?: number;
}

export const Skeleton = ({
  className = '',
  variant = 'rectangular',
  width,
  height,
  animate = true,
  lines = 1,
}: SkeletonProps) => {
  const baseClasses = 'bg-gray-200 dark:bg-gray-700';
  
  const variantClasses = {
    text: 'rounded h-4',
    circular: 'rounded-full',
    rectangular: 'rounded-lg',
  };

  const inlineStyle: { width?: string; height?: string } = {};
  if (width !== undefined) inlineStyle.width = typeof width === 'number' ? `${width}px` : width;
  if (height !== undefined) inlineStyle.height = typeof height === 'number' ? `${height}px` : height;

  if (variant === 'text' && lines > 1) {
    return (
      <div className={`space-y-2 ${className}`} aria-hidden="true">
        {Array.from({ length: lines }).map((_, i) => (
          <SkeletonLine key={i} animate={animate} width={i === lines - 1 ? '75%' : '100%'} />
        ))}
      </div>
    );
  }

  if (animate) {
    return (
      <motion.div
        className={`${baseClasses} ${variantClasses[variant]} ${className}`}
        style={inlineStyle}
        aria-hidden="true"
        animate={{
          opacity: [0.5, 1, 0.5],
        }}
        transition={{
          duration: 1.5,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      />
    );
  }

  return (
    <div
      className={`${baseClasses} ${variantClasses[variant]} ${className}`}
      style={inlineStyle}
      aria-hidden="true"
    />
  );
};

const SkeletonLine = ({ animate, width }: { animate: boolean; width: string }) => {
  if (animate) {
    return (
      <motion.div
        className="bg-gray-200 dark:bg-gray-700 rounded h-4"
        style={{ width }}
        aria-hidden="true"
        animate={{
          opacity: [0.5, 1, 0.5],
        }}
        transition={{
          duration: 1.5,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      />
    );
  }

  return (
    <div
      className="bg-gray-200 dark:bg-gray-700 rounded h-4"
      style={{ width }}
      aria-hidden="true"
    />
  );
};

// Pre-built skeleton patterns
export const CardSkeleton = ({ compact = false }: { compact?: boolean }) => (
  <div className={`card ${compact ? 'p-4' : 'p-6'} space-y-4`} role="status" aria-label="Loading content">
    <div className="flex items-center gap-4">
      <Skeleton variant="circular" width={compact ? 40 : 48} height={compact ? 40 : 48} />
      <div className="flex-1 space-y-2">
        <Skeleton variant="text" width="60%" />
        <Skeleton variant="text" width="40%" />
      </div>
    </div>
    <div className="space-y-2">
      <Skeleton variant="text" lines={compact ? 2 : 3} />
    </div>
    <span className="sr-only">Loading...</span>
  </div>
);

export const ListSkeleton = ({ count = 3, compact = false }: { count?: number; compact?: boolean }) => (
  <div className="space-y-3" role="status" aria-label="Loading list">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className={`card ${compact ? 'p-3' : 'p-4'} flex items-center gap-4`}>
        <Skeleton variant="circular" width={compact ? 32 : 40} height={compact ? 32 : 40} />
        <div className="flex-1 space-y-2">
          <Skeleton variant="text" width="70%" />
          <Skeleton variant="text" width="50%" />
        </div>
      </div>
    ))}
    <span className="sr-only">Loading...</span>
  </div>
);

export const TableSkeleton = ({ 
  rows = 5, 
  columns = 4, 
  responsive = true 
}: { 
  rows?: number; 
  columns?: number; 
  responsive?: boolean;
}) => (
  <div className="card overflow-hidden" role="status" aria-label="Loading table">
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="bg-gray-50 dark:bg-gray-800">
          <tr>
            {Array.from({ length: columns }).map((_, i) => (
              <th key={i} className={`px-3 py-3 ${responsive ? 'sm:px-6' : 'px-6'}`}>
                <Skeleton variant="text" width="80%" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
          {Array.from({ length: rows }).map((_, rowIndex) => (
            <tr key={rowIndex}>
              {Array.from({ length: columns }).map((_, colIndex) => (
                <td key={colIndex} className={`px-3 py-4 ${responsive ? 'sm:px-6' : 'px-6'}`}>
                  <Skeleton variant="text" width="90%" />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <span className="sr-only">Loading...</span>
  </div>
);

export const ProfileSkeleton = ({ compact = false }: { compact?: boolean }) => (
  <div className={`card ${compact ? 'p-4' : 'p-6'} space-y-6`} role="status" aria-label="Loading profile">
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <Skeleton variant="circular" width={compact ? 80 : 96} height={compact ? 80 : 96} />
      <div className="flex-1 space-y-3 text-center sm:text-left">
        <Skeleton variant="text" width="50%" height={24} />
        <Skeleton variant="text" width="70%" />
        <Skeleton variant="text" width="40%" />
      </div>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {Array.from({ length: compact ? 4 : 6 }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton variant="text" width="40%" />
          <Skeleton variant="rectangular" height={40} />
        </div>
      ))}
    </div>
    <span className="sr-only">Loading...</span>
  </div>
);

export const DashboardSkeleton = ({ compact = false }: { compact?: boolean }) => (
  <div className="space-responsive" role="status" aria-label="Loading dashboard">
    {/* Stats Grid */}
    <div className="grid-responsive-3 gap-responsive">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className={`card ${compact ? 'p-4' : 'p-6'} space-y-3`}>
          <Skeleton variant="text" width="60%" />
          <Skeleton variant="text" width="40%" height={32} />
        </div>
      ))}
    </div>
    
    {/* Main Content */}
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-responsive">
      <div className="lg:col-span-2">
        <CardSkeleton compact={compact} />
      </div>
      <div>
        <ListSkeleton count={4} compact={compact} />
      </div>
    </div>
    <span className="sr-only">Loading...</span>
  </div>
);

export const GridSkeleton = ({ 
  count = 6, 
  columns = 3, 
  compact = false 
}: { 
  count?: number; 
  columns?: 1 | 2 | 3 | 4; 
  compact?: boolean;
}) => {
  const gridClasses = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
  };

  return (
    <div 
      className={`grid ${gridClasses[columns]} gap-responsive`} 
      role="status" 
      aria-label="Loading grid"
    >
      {Array.from({ length: count }).map((_, i) => (
        <CardSkeleton key={i} compact={compact} />
      ))}
      <span className="sr-only">Loading...</span>
    </div>
  );
};

export const FormSkeleton = ({ fields = 4, compact = false }: { fields?: number; compact?: boolean }) => (
  <div className={`card ${compact ? 'p-4' : 'p-6'} space-y-6`} role="status" aria-label="Loading form">
    <Skeleton variant="text" width="40%" height={28} />
    <div className="space-y-4">
      {Array.from({ length: fields }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton variant="text" width="30%" />
          <Skeleton variant="rectangular" height={40} />
        </div>
      ))}
    </div>
    <div className="flex flex-col sm:flex-row gap-3">
      <Skeleton variant="rectangular" height={40} width="120px" />
      <Skeleton variant="rectangular" height={40} width="100px" />
    </div>
    <span className="sr-only">Loading...</span>
  </div>
);

export default Skeleton;
