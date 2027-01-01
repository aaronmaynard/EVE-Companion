import { useState } from "react";

export function EveImage({
  src,
  alt,
  fallback,
  className,
  fallbackClassName,
}: {
  readonly src?: string;
  readonly alt: string;
  readonly fallback: string;
  readonly className: string;
  readonly fallbackClassName?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | undefined>();
  if (!src || failedSrc === src) {
    return (
      <span
        aria-label={alt}
        className={[className, fallbackClassName].filter(Boolean).join(" ")}
        role="img"
      >
        {fallback}
      </span>
    );
  }
  return (
    <img
      alt={alt}
      className={className}
      decoding="async"
      loading="lazy"
      onError={() => setFailedSrc(src)}
      src={src}
    />
  );
}
