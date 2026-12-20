import React from 'react';
import { motion } from 'framer-motion';

export const BloodDropLogo: React.FC<{ size?: number; animate?: boolean }> = ({
  size = 40,
  animate = false,
}) => {
  const drop = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="lcDropGrad" cx="35%" cy="30%" r="68%">
          <stop offset="0%" stopColor="#FF7A8A" stopOpacity="0.95" />
          <stop offset="48%" stopColor="#C6283D" stopOpacity="0.94" />
          <stop offset="100%" stopColor="#8E1930" stopOpacity="0.98" />
        </radialGradient>
        <linearGradient id="lcHighlight" x1="20" y1="16" x2="34" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d="M32 6C32 6 12 28.4 12 41.2C12 52.135 20.954 60 32 60C43.046 60 52 52.135 52 41.2C52 28.4 32 6 32 6Z"
        fill="url(#lcDropGrad)"
      />
      <path
        d="M24 27C21 31.5 19.5 36.5 20.5 42C21.2 45.8 23.6 48.8 26.5 50.5"
        stroke="url(#lcHighlight)"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <circle cx="25" cy="24" r="2.2" fill="#FFFFFF" fillOpacity="0.55" />
    </svg>
  );

  if (!animate) return drop;

  return (
    <motion.div
      initial={{ scale: 0.94, opacity: 0.9 }}
      animate={{ scale: [0.97, 1.03, 0.97], opacity: 1 }}
      transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
      className="inline-flex items-center justify-center"
    >
      {drop}
    </motion.div>
  );
};
