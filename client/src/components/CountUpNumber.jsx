import React, { useEffect, useState } from 'react';
import { formatNumber } from '../utils/formatters.js';

export default function CountUpNumber({ value, lang = 'id', durationMs = 700, className = '' }) {
  const numericValue = Number(value) || 0;
  const [display, setDisplay] = useState(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return numericValue;
    }
    return 0;
  });

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(numericValue);
      return undefined;
    }

    let frameId = null;
    const startTime = performance.now();

    const tick = (now) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(numericValue * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => {
      if (frameId !== null) cancelAnimationFrame(frameId);
    };
  }, [numericValue, durationMs]);

  return <span className={`font-mono-data tabular-nums ${className}`}>{formatNumber(display, lang)}</span>;
}
