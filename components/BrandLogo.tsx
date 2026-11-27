import React from "react";

export function BrandLogo({
  variant = "light",
  className = "",
}: {
  variant?: "light" | "dark" | "icon";
  className?: string;
}) {
  if (variant === "icon") {
    return (
      <img
        src="/brand/transparent/learnbody-icon-transparent.png"
        alt="LearnBody"
        className={`h-9 w-9 object-contain shrink-0 ${className}`}
      />
    );
  }

  const src =
    variant === "dark"
      ? "/brand/transparent/learnbody-logo-transparent-dark.svg"
      : "/brand/transparent/learnbody-logo-transparent-light.svg";

  return (
    <span dir="ltr" className={`inline-flex items-center shrink-0 select-none ${className}`}>
      <img
        src={src}
        alt="LearnBody — Learn your body, in 60 seconds."
        className="h-9 sm:h-10 w-auto object-contain"
      />
    </span>
  );
}
