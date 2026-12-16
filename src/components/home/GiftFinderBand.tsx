"use client";

import Link from "next/link";
import { useState } from "react";
import { CTA } from "@/lib/brand";
import { GIFT_BUDGETS, GIFT_OCCASIONS, GIFT_WHO, giftFinderHref, giftFinderBand } from "@/lib/homeSections";
import { FOCUS_ON_DARK, SectionHeading } from "./SectionParts";

type Answers = { who: string | null; occasion: string | null; budget: string | null };

const STEPS = [
  { key: "who", label: "Who is it for?", options: GIFT_WHO.map((value) => ({ label: value, value })) },
  { key: "occasion", label: "What is the occasion?", options: GIFT_OCCASIONS.map((value) => ({ label: value, value })) },
  { key: "budget", label: "Your budget", options: GIFT_BUDGETS.map((budget) => ({ label: budget.label, value: budget.value })) },
] as const;

// "Gift finder band": a navy band with three quick questions and a gold button to the gift finder, carrying what was chosen (?who=, ?occasion=,
// ?budget=). Wide screens show the three questions side by side; a phone shows one at a time with a three-step line and a Back button, and the
// button on the last step. Every answer is optional: the button always works.
export default function GiftFinderBand({ settings, sectionId }: { settings: unknown; sectionId: number }) {
  const data = giftFinderBand(settings);
  const [answers, setAnswers] = useState<Answers>({ who: null, occasion: null, budget: null });
  const [step, setStep] = useState(0);
  const titleId = `gift-finder-${sectionId}`;

  const choose = (key: keyof Answers, value: string, index: number) => {
    setAnswers((current) => ({ ...current, [key]: current[key] === value ? null : value }));
    // On a phone the next question follows the answer.
    if (index < STEPS.length - 1) setStep(index + 1);
  };

  return (
    <section aria-labelledby={data.title ? titleId : undefined} aria-label={data.title ? undefined : "Gift finder"} className="bg-navy text-ivory">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-center">
        <div>
          <SectionHeading eyebrow={data.eyebrow} title={data.title} id={titleId} dark />
          {data.text && <p className="-mt-4 max-w-md text-body text-ivory/80">{data.text}</p>}
        </div>

        <div>
          {/* The three-step line, a phone only. */}
          <div className="mb-6 grid grid-cols-3 gap-2 sm:hidden" aria-hidden="true">
            {STEPS.map((item, index) => (
              <span key={item.key} className={`h-0.5 ${index <= step ? "bg-champagne" : "bg-ivory/25"}`} />
            ))}
          </div>

          <div className="grid gap-6 sm:grid-cols-3">
            {STEPS.map((item, index) => (
              <fieldset key={item.key} data-step={index} className={`${index === step ? "block" : "hidden"} sm:block`}>
                <legend className="mb-3 text-caption font-medium tracking-[0.06em] text-champagne">
                  <span className="sm:hidden">{`${index + 1} of 3 · `}</span>
                  {item.label}
                </legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-1">
                  {item.options.map((option) => {
                    const pressed = answers[item.key] === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={pressed}
                        onClick={() => choose(item.key, option.value, index)}
                        className={`min-h-11 rounded-btn border px-4 py-2 text-left text-button transition-colors ${pressed ? "border-champagne bg-champagne text-navy" : "border-ivory/40 text-ivory hover:border-champagne"} ${FOCUS_ON_DARK}`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className={`min-h-11 rounded-btn px-4 text-button text-ivory underline-offset-4 hover:underline sm:hidden ${FOCUS_ON_DARK}`}
              >
                ← Back
              </button>
            )}
            <Link
              href={giftFinderHref(answers)}
              prefetch={false}
              className={`${step === STEPS.length - 1 ? "flex" : "hidden"} min-h-11 w-full items-center justify-center rounded-btn bg-champagne px-8 text-button text-navy transition-opacity hover:opacity-90 sm:inline-flex sm:w-auto ${FOCUS_ON_DARK}`}
            >
              {data.button_text ?? CTA.findGift}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
