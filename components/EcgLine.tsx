import React from "react";

export function EcgLine({
  className = "",
  opacity = 0.55,
  color = "#38BDF8",
}: {
  className?: string;
  opacity?: number;
  color?: string;
}) {
  return (
    <svg
      viewBox="0 0 600 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
      style={{ opacity }}
    >
      <path
        d="M0 36 H150 L168 36 L180 22 L192 48 L208 8 L224 56 L236 30 L248 36 H360 L376 36 L388 24 L400 46 L414 12 L428 52 L440 32 L452 36 H600"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
