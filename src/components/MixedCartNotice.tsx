"use client";

import { useRouter } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { MIXED_CART_MESSAGE } from "@/lib/preorder";

// A cart that holds both pre-orders and ready-to-ship items cannot be checked out as one order (a pre-order is paid on delivery and waits for the goods).
// This says so plainly and offers to check out one kind first; the other stays in the cart for the next order. Nothing here is hidden or removed.
export default function MixedCartNotice({ onChoose }: { onChoose?: () => void }) {
  const router = useRouter();
  const { cartKind, setCheckoutScope } = useCart();

  if (cartKind !== "mixed") return null;

  function choose(scope: "regular" | "preorder") {
    setCheckoutScope(scope);
    onChoose?.();
    router.push("/checkout");
  }

  const button = "flex min-h-11 w-full items-center justify-center rounded-btn border border-navy px-4 text-button text-navy transition-colors hover:bg-linen";

  return (
    <div role="status" className="rounded-btn border border-navy bg-linen/60 p-4 text-body text-charcoal">
      <p className="font-medium">{MIXED_CART_MESSAGE}</p>
      <p className="mt-1 text-caption text-charcoal/80">Which would you like to check out first? The other stays in your cart for the next order.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <button type="button" onClick={() => choose("regular")} className={button}>
          Check out the ready-to-ship items
        </button>
        <button type="button" onClick={() => choose("preorder")} className={button}>
          Check out the pre-orders
        </button>
      </div>
    </div>
  );
}
