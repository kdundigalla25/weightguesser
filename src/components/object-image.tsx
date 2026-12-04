"use client";

import { useState } from "react";

/** Shows an object's 2D image, falling back to a placeholder if the file is missing. */
export function ObjectImage({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={failed ? "/placeholder.svg" : src}
      alt={alt}
      onError={() => setFailed(true)}
      className={`object-contain ${className}`}
    />
  );
}
