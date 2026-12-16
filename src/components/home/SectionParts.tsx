import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { focalPosition, isExternal, type SectionImage } from "@/lib/homeSections";

// Pieces the newer homepage sections share: the heading (small line, title), a section picture, a link that is a plain <a> for another site,
// and the swipe rail. Pictures come from the API with their own srcset and focal point; they are never fetched early (only the hero is).

/** The visible keyboard focus ring: navy on light backgrounds, champagne on dark ones. */
export const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy";
export const FOCUS_ON_DARK = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-champagne";

export function SectionHeading({
  eyebrow,
  title,
  dark = false,
  id,
  children,
}: {
  eyebrow: string | null;
  title: string | null;
  dark?: boolean;
  id?: string;
  children?: ReactNode;
}) {
  if (!eyebrow && !title && !children) return null;

  return (
    <div className="mb-8">
      {eyebrow && (
        // A short gold rule carries the gold; the words stay in a colour that reads at small size (gold text on ivory is too faint).
        <p className={`flex items-center gap-3 text-caption font-medium tracking-[0.06em] ${dark ? "text-champagne" : "text-navy"}`}>
          <span aria-hidden="true" className="h-px w-6 bg-gold" />
          {eyebrow}
        </p>
      )}
      {title && (
        <h2 id={id} className={`mt-3 font-serif text-h2 ${dark ? "text-ivory" : "text-charcoal"}`}>
          {title}
        </h2>
      )}
      {children}
    </div>
  );
}

/** A section picture: the API's copies (srcset) with the sizes given, lazy, its own width and height (no layout shift), cut at its focal point. */
export function SectionPicture({
  image,
  sizes,
  className = "",
  style,
  focal = true,
}: {
  image: SectionImage;
  sizes: string;
  className?: string;
  style?: CSSProperties;
  // False when the caller sets object-position itself (a class that changes it per screen size).
  focal?: boolean;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- next/image is inert under images.unoptimized (static export).
    <img
      src={image.src}
      srcSet={image.srcset || undefined}
      sizes={image.srcset ? sizes : undefined}
      width={image.width}
      height={image.height}
      alt={image.alt}
      loading="lazy"
      fetchPriority="low"
      decoding="async"
      className={`h-full w-full object-cover ${className}`}
      style={focal ? { objectPosition: focalPosition(image), ...style } : style}
    />
  );
}

/** A link to a page of this site (the Next router) or, for a full address, a plain <a>. */
export function SmartLink({ href, className, children, ...rest }: { href: string; className?: string; children: ReactNode; "aria-label"?: string }) {
  if (isExternal(href)) {
    return (
      <a href={href} className={className} {...rest}>
        {children}
      </a>
    );
  }

  return (
    <Link href={href} prefetch={false} className={className} {...rest}>
      {children}
    </Link>
  );
}

// The swipe rail on a phone: scroll-snap, no autoplay, no buttons, 20px of room after the last card. From 640px it is a grid.
export const RAIL =
  "-mx-4 flex snap-x snap-mandatory scroll-pl-4 gap-4 overflow-x-auto pb-2 pl-4 [scrollbar-width:none] sm:mx-0 sm:grid sm:overflow-visible sm:pb-0 sm:pl-0 [&::-webkit-scrollbar]:hidden";
export const RAIL_END = <li aria-hidden="true" className="w-1 shrink-0 sm:hidden" />;

export function SwipeHint() {
  return (
    <p className="mt-2 text-caption text-stone sm:hidden" aria-hidden="true">
      Swipe to see more →
    </p>
  );
}
