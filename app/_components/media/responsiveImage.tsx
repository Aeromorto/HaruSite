import type { CSSProperties } from "react";

// Zipped with the sources in scripts/generate-images.mjs. A source must have
// every width listed here generated as both AVIF and WebP.
export const IMAGE_WIDTHS = {
  hero: [640, 800, 960, 1280, 1920],
  brand: [480, 640, 768, 1080],
  product: [160, 480, 640, 800, 1024],
  essay: [480, 800, 1200],
  logoLight: [192, 288, 384, 480, 587],
  logoOlive: [64, 128, 256, 544],
} as const;

function variantUrl(src: string, width: number, extension: string) {
  // src already includes basePath when it comes from asset().
  const base = src.replace(/\.[^./?#]+(?=([?#]|$))/, "");
  const suffix = src.match(/([?#].*)$/)?.[1] ?? "";
  return `${base}-${width}.${extension}${suffix}`;
}

function srcSet(src: string, widths: readonly number[], extension: string) {
  return widths
    .map((width) => `${variantUrl(src, width, extension)} ${width}w`)
    .join(", ");
}

interface ResponsiveImageProps {
  src: string;
  alt: string;
  widths: readonly number[];
  sizes: string;
  width?: number;
  height?: number;
  fill?: boolean;
  className?: string;
  style?: CSSProperties;
  loading?: "eager" | "lazy";
  fetchPriority?: "high" | "low" | "auto";
  decoding?: "async" | "sync" | "auto";
  /** Emit a preload link for the AVIF source. Use only for the LCP image. */
  preload?: boolean;
}

/**
 * Native <picture> with pre-generated AVIF/WebP variants. Unlike next/image
 * with `images.unoptimized`, this gives the browser a real responsive srcset
 * on Cloudflare Workers without relying on an image-resizing service.
 */
export default function ResponsiveImage({
  src,
  alt,
  widths,
  sizes,
  width,
  height,
  fill = false,
  className,
  style,
  loading = "lazy",
  fetchPriority = "auto",
  decoding = "async",
  preload = false,
}: ResponsiveImageProps) {
  const avif = srcSet(src, widths, "avif");
  const webp = srcSet(src, widths, "webp");
  const imgStyle: CSSProperties = fill
    ? {
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        ...style,
      }
    : (style ?? {});

  return (
    <>
      {preload && (
        <link
          rel="preload"
          as="image"
          type="image/avif"
          imageSrcSet={avif}
          imageSizes={sizes}
          fetchPriority={fetchPriority}
        />
      )}
      <picture style={{ display: "block" }}>
        <source type="image/avif" srcSet={avif} sizes={sizes} />
        <source type="image/webp" srcSet={webp} sizes={sizes} />
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          className={className}
          style={imgStyle}
          loading={loading}
          fetchPriority={fetchPriority}
          decoding={decoding}
        />
      </picture>
    </>
  );
}
