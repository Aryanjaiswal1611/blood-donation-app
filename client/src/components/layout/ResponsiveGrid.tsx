import { ReactNode } from 'react';

interface ResponsiveGridProps {
  children: ReactNode;
  columns?: 1 | 2 | 3 | 4 | 5 | 6;
  gap?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  minItemWidth?: string;
  role?: string;
  'aria-label'?: string;
}

const ResponsiveGrid = ({
  children,
  columns = 3,
  gap = 'md',
  className = '',
  minItemWidth,
  role,
  'aria-label': ariaLabel,
}: ResponsiveGridProps) => {
  const columnClasses = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
    5: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5',
    6: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6',
  };

  const gapClasses = {
    sm: 'gap-2 sm:gap-3',
    md: 'gap-4 sm:gap-6',
    lg: 'gap-6 sm:gap-8',
    xl: 'gap-8 sm:gap-10',
  };

  const gridStyle = minItemWidth
    ? {
        display: 'grid',
        gridTemplateColumns: `repeat(auto-fit, minmax(${minItemWidth}, 1fr))`,
      }
    : undefined;

  return (
    <div
      className={`
        grid 
        ${!minItemWidth ? columnClasses[columns] : ''} 
        ${gapClasses[gap]} 
        ${className}
      `}
      style={gridStyle}
      role={role}
      aria-label={ariaLabel}
    >
      {children}
    </div>
  );
};

export default ResponsiveGrid;