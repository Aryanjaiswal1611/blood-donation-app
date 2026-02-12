import { ReactNode, FormHTMLAttributes } from 'react';

interface ResponsiveFormProps extends FormHTMLAttributes<HTMLFormElement> {
  children: ReactNode;
  title?: string;
  description?: string;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl';
  spacing?: 'sm' | 'md' | 'lg';
  card?: boolean;
}

export const ResponsiveForm = ({
  children,
  title,
  description,
  maxWidth = 'md',
  spacing = 'md',
  card = true,
  className = '',
  ...props
}: ResponsiveFormProps) => {
  const maxWidthClasses = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };

  const spacingClasses = {
    sm: 'space-y-4',
    md: 'space-y-6',
    lg: 'space-y-8',
  };

  const formContent = (
    <>
      {(title || description) && (
        <div className="text-center sm:text-left mb-6 lg:mb-8">
          {title && (
            <h1 className="text-responsive-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">
              {title}
            </h1>
          )}
          {description && (
            <p className="text-responsive-base text-gray-600 dark:text-gray-400">
              {description}
            </p>
          )}
        </div>
      )}
      <div className={spacingClasses[spacing]}>
        {children}
      </div>
    </>
  );

  return (
    <div className={`w-full mx-auto px-4 sm:px-6 ${maxWidthClasses[maxWidth]}`}>
      <form
        className={`
          ${card ? 'card p-responsive' : ''}
          ${className}
        `}
        {...props}
      >
        {formContent}
      </form>
    </div>
  );
};

interface FormFieldProps {
  children: ReactNode;
  label?: string;
  error?: string;
  required?: boolean;
  description?: string;
  className?: string;
}

export const FormField = ({
  children,
  label,
  error,
  required,
  description,
  className = '',
}: FormFieldProps) => {
  return (
    <div className={`space-y-2 ${className}`}>
      {label && (
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
          {label}
          {required && <span className="text-red-500 ml-1" aria-label="required">*</span>}
        </label>
      )}
      {description && (
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {description}
        </p>
      )}
      {children}
      {error && (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}
    </div>
  );
};

interface FormActionsProps {
  children: ReactNode;
  align?: 'left' | 'center' | 'right';
  stack?: boolean;
  className?: string;
}

export const FormActions = ({
  children,
  align = 'left',
  stack = false,
  className = '',
}: FormActionsProps) => {
  const alignClasses = {
    left: 'justify-start',
    center: 'justify-center',
    right: 'justify-end',
  };

  return (
    <div
      className={`
        flex 
        ${stack ? 'flex-col space-y-3' : 'flex-col sm:flex-row gap-3 sm:gap-4'} 
        ${alignClasses[align]} 
        pt-4 
        ${className}
      `}
    >
      {children}
    </div>
  );
};

interface FormSectionProps {
  children: ReactNode;
  title?: string;
  description?: string;
  className?: string;
}

export const FormSection = ({
  children,
  title,
  description,
  className = '',
}: FormSectionProps) => {
  return (
    <div className={`space-y-4 ${className}`}>
      {(title || description) && (
        <div className="border-b border-gray-200 dark:border-gray-700 pb-4">
          {title && (
            <h3 className="text-responsive-lg font-semibold text-gray-900 dark:text-gray-100">
              {title}
            </h3>
          )}
          {description && (
            <p className="text-responsive-sm text-gray-600 dark:text-gray-400 mt-1">
              {description}
            </p>
          )}
        </div>
      )}
      <div className="space-y-4">
        {children}
      </div>
    </div>
  );
};

interface FormGridProps {
  children: ReactNode;
  columns?: 1 | 2 | 3;
  className?: string;
}

export const FormGrid = ({
  children,
  columns = 2,
  className = '',
}: FormGridProps) => {
  const columnClasses = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  };

  return (
    <div className={`grid ${columnClasses[columns]} gap-4 sm:gap-6 ${className}`}>
      {children}
    </div>
  );
};

export default ResponsiveForm;