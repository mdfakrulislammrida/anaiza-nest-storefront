import { PREORDER_NOTE, expectedText } from "@/lib/preorder";
import type { Order } from "@/lib/types";

// On the order confirmation and the track-order page: this order is a pre-order, the date it was given when it was ordered ("expected around": a guess, never
// a promise), and how it is paid. Nothing for any other order. The words and the date come from the order as the API stored it.
export default function OrderPreorderNote({ order }: { order: Pick<Order, "is_preorder" | "status" | "preorder_expected_date" | "preorder_note"> }) {
  if (order.is_preorder !== true) return null;

  const waiting = order.status === "preorder";
  const expected = waiting ? expectedText(order.preorder_expected_date) : null;

  return (
    <div className="mt-4 rounded-btn border border-navy bg-linen/60 p-4 text-body text-charcoal">
      <p className="font-medium">This is a pre-order{expected ? ` · ${expected}` : ""}</p>
      <p className="mt-1 text-caption text-charcoal/80">{PREORDER_NOTE}</p>
      {waiting && order.preorder_note && <p className="mt-1 text-caption text-charcoal/80">{order.preorder_note}</p>}
    </div>
  );
}
