"use client";

import { useState } from "react";
import { hasUnboxing, unboxing } from "@/lib/homeSections";
import { FOCUS, SectionHeading, SectionPicture } from "./SectionParts";

const SIZES = "(min-width: 1280px) 620px, (min-width: 640px) 50vw, 100vw";

// "Unboxing": the box closed, then opened. Both pictures sit on top of each other and cross-fade (0.6 s; instantly for anyone who asked for less
// motion). Wide screens: the words on the left with Closed / Opened buttons, the picture 4:3 on the right. Phone: one column, the picture 4:5 and
// a tap on it switches. With only one picture there is nothing to switch: it is simply shown.
export default function UnboxingSection({ settings, sectionId }: { settings: unknown; sectionId: number }) {
  const data = unboxing(settings);
  const [opened, setOpened] = useState(false);

  if (!hasUnboxing(data)) return null;

  const both = data.closed !== null && data.opened !== null;
  const titleId = `unboxing-${sectionId}`;
  const toggle = (open: boolean) => setOpened(open);

  const layer = (which: "closed" | "opened") => {
    const img = data[which];
    if (!img) return null;
    const shown = both ? (which === "opened") === opened : true;
    return (
      <span
        data-layer={which}
        aria-hidden={shown ? undefined : true}
        className={`absolute inset-0 motion-safe:transition-opacity motion-safe:duration-[600ms] ${shown ? "opacity-100" : "opacity-0"}`}
      >
        <SectionPicture image={img} sizes={SIZES} />
      </span>
    );
  };

  const pictures = (
    <>
      {layer("closed")}
      {layer("opened")}
      <span aria-hidden="true" className="pointer-events-none absolute inset-3 border border-gold/70" />
    </>
  );

  return (
    <section aria-labelledby={data.title ? titleId : undefined} aria-label={data.title ? undefined : "Unboxing"} className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
      <div className="grid items-center gap-8 sm:grid-cols-2 sm:gap-12">
        <div>
          <SectionHeading eyebrow={data.eyebrow} title={data.title} id={titleId} />
          {data.text && <p className="-mt-4 max-w-md text-body text-stone">{data.text}</p>}

          {both && (
            <div role="group" aria-label="Show the box" className="mt-8 hidden gap-3 sm:flex">
              {(["Closed", "Opened"] as const).map((label) => {
                const pressed = (label === "Opened") === opened;
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={pressed}
                    onClick={() => toggle(label === "Opened")}
                    className={`min-h-11 rounded-btn border px-6 text-button transition-colors ${pressed ? "border-navy bg-navy text-ivory" : "border-navy text-navy hover:bg-linen"} ${FOCUS}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div>
          {both ? (
            <button
              type="button"
              aria-pressed={opened}
              aria-label={opened ? "Show the box closed" : "Show the box opened"}
              onClick={() => toggle(!opened)}
              className={`relative block aspect-[4/5] w-full overflow-hidden rounded-btn bg-linen sm:aspect-[4/3] ${FOCUS}`}
            >
              {pictures}
            </button>
          ) : (
            <div className="relative aspect-[4/5] w-full overflow-hidden rounded-btn bg-linen sm:aspect-[4/3]">{pictures}</div>
          )}
          {both && (
            <p className="mt-3 text-center text-caption text-stone sm:hidden" aria-hidden="true">
              {opened ? "Tap to close" : "Tap to open"}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
