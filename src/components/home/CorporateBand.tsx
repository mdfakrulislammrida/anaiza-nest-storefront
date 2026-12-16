import { corporateBand, hasCorporate } from "@/lib/homeSections";
import { FOCUS_ON_DARK, SectionHeading, SectionPicture, SmartLink } from "./SectionParts";

// "Corporate band": a deep ink box, the words and an outline button on the left, the picture on the right. A phone puts the picture first
// (16:10) and the button full width. No title and no text: nothing is shown.
export default function CorporateBand({ settings, sectionId }: { settings: unknown; sectionId: number }) {
  const data = corporateBand(settings);
  if (!hasCorporate(data)) return null;

  const titleId = `corporate-${sectionId}`;

  return (
    <section aria-labelledby={data.title ? titleId : undefined} aria-label={data.title ? undefined : "Corporate gifting"} className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
      <div className={`grid overflow-hidden rounded-btn bg-deepink text-ivory ${data.image ? "md:grid-cols-2" : ""}`}>
        {data.image && (
          <div className="aspect-[16/10] md:order-2 md:aspect-auto md:min-h-[22rem]">
            <SectionPicture image={data.image} sizes="(min-width: 1280px) 616px, (min-width: 768px) 50vw, 100vw" />
          </div>
        )}
        <div className="flex flex-col justify-center p-8 sm:p-12">
          <SectionHeading eyebrow={data.eyebrow} title={data.title} id={titleId} dark />
          {data.text && <p className="-mt-4 max-w-md text-body text-ivory/80">{data.text}</p>}
          {data.link && (
            <SmartLink
              href={data.link.href}
              className={`mt-8 flex min-h-11 w-full items-center justify-center rounded-btn border border-ivory/60 px-8 text-button text-ivory transition-colors hover:border-champagne hover:text-champagne sm:w-fit ${FOCUS_ON_DARK}`}
            >
              {data.link.text}
            </SmartLink>
          )}
        </div>
      </div>
    </section>
  );
}
