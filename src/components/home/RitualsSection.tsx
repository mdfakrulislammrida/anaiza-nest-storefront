import PourLine from "@/components/PourLine";
import { hasRituals, rituals } from "@/lib/homeSections";
import { FOCUS, FOCUS_ON_DARK, RAIL, RAIL_END, SectionHeading, SectionPicture, SmartLink, SwipeHint } from "./SectionParts";

// "Gifting rituals": three to six story cards. A grid on wide screens, a swipe rail on a phone (no autoplay). Each card is one link: its picture
// (4:5, cut at its focal point), its title and one line on a dark band at the foot. Nothing is shown without a card.
export default function RitualsSection({ settings, sectionId }: { settings: unknown; sectionId: number }) {
  const data = rituals(settings);
  if (!hasRituals(data)) return null;
  const titleId = `rituals-${sectionId}`;

  return (
    <section aria-labelledby={data.title ? titleId : undefined} aria-label={data.title ? undefined : "Gifting rituals"} className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6">
        <SectionHeading eyebrow={data.eyebrow} title={data.title} id={titleId}>
          {data.cards.length > 1 && <SwipeHint />}
        </SectionHeading>
        {data.link && (
          <SmartLink href={data.link.href} className={`mb-8 hidden min-h-11 items-center text-button text-navy underline-offset-4 hover:underline md:inline-flex ${FOCUS}`}>
            {data.link.text} →
          </SmartLink>
        )}
      </div>

      <ul data-rail="rituals" className={`${RAIL} sm:grid-cols-[repeat(auto-fit,minmax(260px,1fr))] sm:gap-6`}>
        {data.cards.map((card) => (
          <li key={`${card.title}-${card.href}`} className="w-[300px] shrink-0 snap-start sm:w-auto">
            <SmartLink
              href={card.href}
              className={`group relative flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-btn bg-linen motion-safe:transition-transform motion-safe:duration-200 motion-safe:hover:-translate-y-1 ${card.image ? FOCUS_ON_DARK : FOCUS}`}
            >
              {card.image && (
                <span className="absolute inset-0">
                  <SectionPicture image={card.image} sizes="(min-width: 1280px) 400px, (min-width: 640px) 33vw, 300px" />
                </span>
              )}
              {/* A card without a picture carries the brand kit's pour line instead: 1px, 40px, gold. */}
              {!card.image && <PourLine className="pour-line-gold left-6" length="2.5rem" />}
              <span data-scrim className={card.image ? "relative bg-gradient-to-t from-deepink/90 via-deepink/70 to-transparent p-5 pt-16" : "relative p-5"}>
                <span className={`block font-serif text-h2 ${card.image ? "text-ivory" : "text-charcoal"}`}>{card.title}</span>
                {card.line && <span className={`mt-1 block text-body ${card.image ? "text-champagne" : "text-stone"}`}>{card.line}</span>}
              </span>
            </SmartLink>
          </li>
        ))}
        {RAIL_END}
      </ul>

      {/* Under 768px the link sits on its own line under the cards. */}
      {data.link && (
        <SmartLink href={data.link.href} className={`mt-4 inline-flex min-h-11 items-center text-button text-navy underline-offset-4 hover:underline md:hidden ${FOCUS}`}>
          {data.link.text} →
        </SmartLink>
      )}
    </section>
  );
}
