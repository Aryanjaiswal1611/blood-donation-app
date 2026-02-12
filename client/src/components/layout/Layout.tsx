import { ReactNode } from 'react';
import Header from './Header';

interface LayoutProps {
  children: ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  fullHeight?: boolean;
}

const Layout = ({ 
  children, 
  maxWidth = 'full', 
  className = '', 
  padding = 'md',
  fullHeight = false 
}: LayoutProps) => {
  const maxWidthClasses = {
    sm: 'max-w-screen-sm',
    md: 'max-w-screen-md',
    lg: 'max-w-screen-lg',
    xl: 'max-w-screen-xl',
    '2xl': 'max-w-screen-2xl',
    full: 'max-w-full',
  };

  const paddingClasses = {
    none: 'p-0',
    sm: 'px-2 py-3 sm:px-4 sm:py-4',
    md: 'px-4 py-6 sm:px-6 sm:py-8',
    lg: 'px-6 py-8 sm:px-8 sm:py-12',
  };

  return (
    <div className="min-h-screen bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 transition-colors duration-300">
      {/* Skip to main content link for accessibility */}
      <a
        href="#main-content"
        className="skip-to-main focus:left-1/2 focus:transform focus:-translate-x-1/2 focus:top-4"
      >
        Skip to main content
      </a>
      
      <Header />
      
      <main
        className={`
          container mx-auto 
          ${maxWidthClasses[maxWidth]} 
          ${paddingClasses[padding]}
          ${fullHeight ? 'min-h-[calc(100vh-4rem)]' : ''}
          ${className}
        `}
        id="main-content"
        role="main"
        aria-label="Main content"
      >
        {children}
      </main>
    </div>
  );
};

export default Layout;
