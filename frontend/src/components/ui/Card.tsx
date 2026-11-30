import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  surface?: 'cream' | 'white' | 'mist' | 'paper';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const SURFACE_MAP = {
  cream: 'bg-[#fffde8]',
  white: 'bg-white',
  mist: 'bg-[#e0e9ff]',
  paper: 'bg-[#fbf8ef]',
};

const PAD_MAP = {
  none: '',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-7 sm:p-8',
};

export function Card({ surface = 'cream', padding = 'md', className = '', children, ...rest }: CardProps) {
  return (
    <div
      className={`rounded-[24px] border-[1.5px] border-[#17181a] ${SURFACE_MAP[surface]} ${PAD_MAP[padding]} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
