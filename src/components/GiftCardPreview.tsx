import { BODY_INSET, cleanGiftMessage, giftCardFontCqw } from "@/lib/giftCard";

// A picture of the gift-note card that goes in the gift box: the owner's card background (cream, gold border and pin, "Anaiza Nest / Gifted,
// beautifully." printed on it) with the message centred in the middle. Only an on-screen picture: customers cannot download the card.
// The card always has the A6 shape at a fixed width, so it never moves anything around it while the customer types; a longer message just gets
// smaller letters. The message is rendered as text by React (escaped), line breaks kept. No message, no card.
export default function GiftCardPreview({ message, label = "How your card will look" }: { message: string | null | undefined; label?: string }) {
  const text = cleanGiftMessage(message);
  if (text === "") return null;

  return (
    <figure className="mx-auto w-full max-w-[220px]" aria-label={label}>
      <div
        className="relative aspect-[105/148] w-full overflow-hidden rounded-btn bg-[#f6f1e7] bg-cover bg-center shadow-sm [container-type:inline-size]"
        style={{ backgroundImage: "url(/images/gift-card-a6.png)" }}
      >
        <div
          className="absolute flex items-center justify-center overflow-hidden text-center"
          style={{ top: BODY_INSET.top, bottom: BODY_INSET.bottom, left: BODY_INSET.side, right: BODY_INSET.side }}
        >
          <p
            data-gift-card-text
            className="w-full whitespace-pre-line break-words text-[#1b2a41]"
            style={{
              fontFamily: 'var(--font-fraunces), var(--font-bn-sans), Georgia, serif',
              fontSize: `${giftCardFontCqw(text)}cqw`,
              lineHeight: 1.5,
            }}
          >
            {text}
          </p>
        </div>
        <span className="sr-only">Anaiza Nest. Gifted, beautifully.</span>
      </div>
      <figcaption className="mt-2 text-center text-caption text-stone">{label}</figcaption>
    </figure>
  );
}
