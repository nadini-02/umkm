import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}

export function Card({ children, className = '', onClick }: CardProps) {
  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-5 ${
        onClick ? 'cursor-pointer hover:border-gray-200 hover:shadow-md transition-all' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}
