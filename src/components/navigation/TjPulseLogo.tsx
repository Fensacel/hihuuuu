"use client";

import React from "react";

interface TjPulseLogoProps {
  size?: number;
  className?: string;
}

/**
 * Official-inspired TransJakarta "tije" emblem:
 * Crisp white rounded squircle holding the deep TIJE blue (#0E3C8C) badge
 * with the iconic diagonal two-way transit wave mark.
 */
export function TjPulseLogo({ size = 36, className = "" }: TjPulseLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="tije TransJakarta Logo"
    >
      <rect x="1" y="1" width="42" height="42" rx="12" fill="#FFFFFF" />
      <rect
        x="1.5"
        y="1.5"
        width="41"
        height="41"
        rx="11.5"
        stroke="#0E3C8C"
        strokeOpacity="0.16"
      />
      <circle cx="22" cy="22" r="15.5" fill="#0E3C8C" />
      <path
        d="M12.5 22.8L17.4 17.6C18.2 16.8 19.4 16.8 20.1 17.6L21.9 19.6L28.6 12.8"
        stroke="#FFFFFF"
        strokeWidth="3.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M31.5 21.2L26.6 26.4C25.8 27.2 24.6 27.2 23.9 26.4L22.1 24.4L15.4 31.2"
        stroke="#FFFFFF"
        strokeWidth="3.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="31.5" cy="12.5" r="2.1" fill="#F58220" />
    </svg>
  );
}
