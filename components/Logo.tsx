import React from 'react';

export const Logo: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    className={`bg-current ${className}`}
    style={{ mask: 'url(/favicon.svg) center/contain no-repeat', WebkitMask: 'url(/favicon.svg) center/contain no-repeat' }}
    role="img"
    aria-label="Logo"
  />
);
