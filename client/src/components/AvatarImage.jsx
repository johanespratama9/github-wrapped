import React, { useState } from 'react';
import { getInitials } from '../utils/formatters.js';

export default function AvatarImage({
  src,
  name,
  size = 64,
  className = '',
  accentBg = '#164631',
  accentInk = '#F2EFE9',
  priority = false,
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={name ? `Avatar ${name}` : 'GitHub avatar'}
        style={{
          width: size,
          height: size,
          backgroundColor: accentBg,
          color: accentInk,
          fontSize: Math.max(12, Math.round(size * 0.34)),
        }}
        className={`flex shrink-0 items-center justify-center rounded-xl font-bold select-none ${className}`}
      >
        {getInitials(name)}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name ? `Avatar ${name}` : 'GitHub avatar'}
      width={size}
      height={size}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      onError={() => setFailed(true)}
      className={`shrink-0 rounded-xl object-cover ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
