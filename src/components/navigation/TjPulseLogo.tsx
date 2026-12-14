"use client";

import React from "react";

interface TjPulseLogoProps {
  size?: number;
  className?: string;
}

/**
 * Pure monochrome squircle (#09090B) emblem containing:
 * - Geometric front silhouette of a TransJakarta bus in crisp white
 * - Two semi-transparent concentric radar rings
 * - Vertical stop-dot transit line top-to-bottom
 */
export function TjPulseLogo({ size = 36, className = "" }: TjPulseLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="TJ PULSE 3D Logo"
    >
      {/* Squircle Obsidian Base */}
      <rect x="1" y="1" width="38" height="38" rx="11" fill="#09090B" />
      <rect
        x="1.5"
        y="1.5"
        width="37"
        height="37"
        rx="10.5"
        stroke="#FFFFFF"
        strokeOpacity="0.16"
      />

      {/* Two Concentric Semi-Transparent Radar Rings */}
      <circle
        cx="20"
        cy="20"
        r="15.5"
        stroke="#FFFFFF"
        strokeOpacity="0.14"
        strokeWidth="1"
      />
      <circle
        cx="20"
        cy="20"
        r="11.5"
        stroke="#FFFFFF"
        strokeOpacity="0.24"
        strokeWidth="1"
        strokeDasharray="2.5 2.5"
      />

      {/* Vertical Stop-Dot Line (Top to Bottom) */}
      <line
        x1="20"
        y1="4.5"
        x2="20"
        y2="9"
        stroke="#FFFFFF"
        strokeOpacity="0.45"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle cx="20" cy="5.5" r="1.4" fill="#FFFFFF" />
      <line
        x1="20"
        y1="31"
        x2="20"
        y2="35.5"
        stroke="#FFFFFF"
        strokeOpacity="0.45"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle cx="20" cy="34.5" r="1.4" fill="#FFFFFF" />

      {/* Geometric Front Bus Silhouette (White) */}
      <rect x="12.5" y="10.5" width="15" height="18.5" rx="3.5" fill="#FFFFFF" />
      {/* Windshield */}
      <rect x="14.5" y="13" width="11" height="7" rx="1.5" fill="#09090B" />
      {/* Route Destination Bar */}
      <rect
        x="16.5"
        y="11.3"
        width="7"
        height="1"
        rx="0.5"
        fill="#09090B"
        fillOpacity="0.65"
      />
      {/* Headlights */}
      <circle cx="15.5" cy="24.5" r="1.35" fill="#09090B" />
      <circle cx="24.5" cy="24.5" r="1.35" fill="#09090B" />
      {/* Front Grille */}
      <rect x="18" y="24" width="4" height="1.1" rx="0.55" fill="#52525B" />
      {/* Wheels */}
      <rect x="14" y="29" width="2.8" height="2" rx="0.8" fill="#D4D4D8" />
      <rect x="23.2" y="29" width="2.8" height="2" rx="0.8" fill="#D4D4D8" />
    </svg>
  );
}
