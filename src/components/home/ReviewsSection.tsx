import Stars from "@/components/Stars";
import { hasReviews, reviews } from "@/lib/homeSections";
import { RAIL, RAIL_END, SectionHeading, SwipeHint } from "./SectionParts";

// "Customer reviews": the newest featured testimonials, one to six. A grid on wide screens, a swipe rail on a phone (no autoplay). Each card: the
// customer's photo (4:3) when there is one, the words in Fraunces italic, the stars (with their number for screen readers) and the name.
export default function ReviewsSection({ settings, sectionId }: { settings: unknown; sectionId: number }) {
  const data = reviews(settings);
  if (!hasReviews(data)) return null;

  const titleId = `reviews-${sectionId}`;

  return (
    <section aria-labelledby={data.title ? titleId : undefined} aria-label={data.title ? undefined : "Customer reviews"} className="bg-linen/60">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <SectionHeading eyebrow={data.eyebrow} title={data.title} id={titleId}>
          {data.items.length > 1 && <SwipeHint />}
        </SectionHeading>

        <ul data-rail="reviews" className={`${RAIL} sm:grid-cols-[repeat(auto-fit,minmax(270px,1fr))] sm:items-start sm:gap-6`}>
          {data.items.map((item) => (
            <li key={item.id} className="flex w-[270px] shrink-0 snap-start flex-col rounded-btn bg-ivory sm:w-auto">
              {item.photo_url && (
                <div className="aspect-[4/3] overflow-hidden rounded-t-btn bg-linen">
                  {/* eslint-disable-next-line @next/next/no-img-element -- next/image is inert under images.unoptimized. */}
                  <img src={item.photo_url} alt={`Photo from ${item.customer_name}`} width={400} height={300} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                </div>
              )}
              <figure className="flex flex-1 flex-col p-6">
                <blockquote className="flex-1 font-serif text-body italic text-charcoal">“{item.quote}”</blockquote>
                <figcaption className="mt-4">
                  {item.rating !== null && <Stars rating={item.rating} className="mb-2" />}
                  <span className="block text-caption font-medium text-stone">{item.customer_name}</span>
                </figcaption>
              </figure>
            </li>
          ))}
          {RAIL_END}
        </ul>
      </div>
    </section>
  );
}
