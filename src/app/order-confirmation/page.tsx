"use client";

import OrderPreorderNote from "@/components/OrderPreorderNote";
import GiftCardPreview from "@/components/GiftCardPreview";
import { useEffect, useState } from "react";
import Link from "next/link";
import { formatPrice } from "@/lib/format";
import { paymentMethodLabel } from "@/lib/payment";
import { isDhakaCity, resolveDhakaCity } from "@/lib/dhakaCity";
import { formatDays, resolvePolicy } from "@/lib/policy";
import { useSiteSettings } from "@/context/SiteSettingsContext";
import { loadLastOrder, parseNumberList } from "@/lib/storedState";
import { trackPurchase } from "@/lib/tracking";
import { resolveWhatsApp, whatsappLink } from "@/lib/whatsapp";
import type { Order } from "@/lib/types";
import PaymentStateNotice from "@/components/PaymentStateNotice";
import InvoiceButton from "@/components/InvoiceButton";
import { orderStatusLabel, orderStatusNote } from "@/lib/orderStatus";

const TRACKED_ORDERS_KEY = "anaiza-purchase-tracked";

// A page refresh (or back/forward) would re-run this effect against the
// same order still sitting in sessionStorage -- this guard makes sure the
// purchase event only ever fires once per order.
function alreadyTrackedPurchase(orderId: number): boolean {
  try {
    const tracked = parseNumberList(window.sessionStorage.getItem(TRACKED_ORDERS_KEY));
    if (tracked.includes(orderId)) return true;
    window.sessionStorage.setItem(TRACKED_ORDERS_KEY, JSON.stringify([...tracked, orderId]));
    return false;
  } catch {
    return false;
  }
}

export default function OrderConfirmationPage() {
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const { siteSettings } = useSiteSettings();
  const policy = resolvePolicy(siteSettings);
  const supportPhone = siteSettings?.contact_phone ?? null;
  const whatsapp = resolveWhatsApp(siteSettings);
  const whatsappHref = whatsappLink(whatsapp.number, whatsapp.message);

  useEffect(() => {
    try {
      const parsed = loadLastOrder(window.sessionStorage);
      // One-time sync from sessionStorage on mount — see CartContext.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOrder(parsed);
      if (parsed && !alreadyTrackedPurchase(parsed.id)) {
        void trackPurchase(parsed);
      }
    } catch {
      setOrder(null);
    }
  }, []);

  if (order === undefined) return null;

  if (!order) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center sm:px-6">
        <h1 className="font-serif text-charcoal text-h1">No recent order found</h1>
        <p className="mt-4 text-body text-stone">
          We couldn&apos;t find a recent order to show. If you just placed one, check your phone for a
          confirmation, or look it up on the Track order page.
        </p>
        <Link
          href="/shop"
          className="mt-8 inline-flex items-center justify-center rounded-btn bg-navy px-8 py-4 text-button text-ivory transition-opacity hover:opacity-90"
        >
          Continue shopping
        </Link>
      </div>
    );
  }

  // A link to the shop's WhatsApp about this order, only when the shop has a number saved in its settings.
  const orderWhatsAppHref = whatsappLink(whatsapp.number, `Hello, I placed order #${order.id}.`);

  // Whether the parcel went inside Dhaka city (the same rule the server charged by): sets the delivery time quoted below.
  const insideDhakaCity = isDhakaCity(resolveDhakaCity(policy.dhaka_city), order.customer.division, order.customer.district, order.customer.thana);

  // A wallet order is not confirmed until its payment has been checked.
  const waitingOnPayment = order.payment_status === "awaiting_verification" || order.payment_status === "failed";

  return (
    // Microsoft Clarity records what is on screen: this page shows the customer's name, address, email and phone, so it is masked (docs/tracking-setup-guide.md).
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6" data-clarity-mask="true">
      <p className="text-caption font-medium text-navy">{waitingOnPayment ? "Order received" : "Order confirmed"}</p>
      {/* The page's one italic line (Fraunces italic 300), said as the host. A wallet order whose payment is still being
          checked is not being packed yet, so it says what is true. */}
      <h1 className="mt-2 text-emotional text-navy sm:text-[1.75rem] sm:leading-9">
        {waitingOnPayment ? "Thank you. Your order is received." : "Thank you. Your gift is being packed by hand."}
      </h1>
      <p className="mt-4 text-body text-charcoal/80">
        {waitingOnPayment ? (
          <>
            Order <span className="font-semibold text-charcoal">#{order.id}</span> is received, {order.customer.name.split(" ")[0]}.
          </>
        ) : (
          <>
            Order <span className="font-semibold text-charcoal">#{order.id}</span> is confirmed, {order.customer.name.split(" ")[0]}. It will be with you soon.
          </>
        )}
      </p>
      <p className="mt-2 text-body text-stone">
        Status: <span className="font-medium text-charcoal">{orderStatusLabel(order.status)}</span>
      </p>
      {orderStatusNote(order.status) && <p className="mt-2 text-body text-stone">{orderStatusNote(order.status)}</p>}
      <OrderPreorderNote order={order} />
      {order.payment_status && order.payment_status !== "cod" && (
        <div className="mt-6">
          <PaymentStateNotice status={order.payment_status} />
        </div>
      )}

      <div className="mt-10 rounded-btn border border-linen p-6">
        <h2 className="font-serif text-charcoal text-h2">Order details</h2>

        <ul className="mt-4 divide-y divide-linen">
          {order.items.map((item) => (
            <li key={item.id} className="flex justify-between py-4 text-body">
              <span className="text-charcoal/70">
                {item.product_name}
                {item.variant_name ? ` (${item.variant_name}: ${item.variant_value})` : ""}{" "}
                &times; {item.quantity}
              </span>
              <span className="font-medium text-charcoal">{formatPrice(item.price * item.quantity)}</span>
            </li>
          ))}
        </ul>

        <div className="mt-4 space-y-2 border-t border-linen pt-4 text-body text-charcoal/70">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span className="font-medium text-charcoal">{formatPrice(order.subtotal)}</span>
          </div>
          {(order.discount_amount ?? 0) > 0 && (
            <div className="flex justify-between">
              <span>Code {order.coupon_code}</span>
              <span className="font-medium text-charcoal">&minus;{formatPrice(order.discount_amount ?? 0)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span>Delivery</span>
            <span className="font-medium text-charcoal">
              {order.delivery_fee === 0 ? "Free" : formatPrice(order.delivery_fee)}
            </span>
          </div>
        </div>

        <div className="mt-4 flex justify-between border-t border-linen pt-4 text-base font-semibold text-charcoal">
          <span>Total</span>
          <span>{formatPrice(order.total)}</span>
        </div>
      </div>

      <InvoiceButton orderId={order.id} invoiceUrl={order.invoice_url} className="mt-6" />

      {orderWhatsAppHref && (
        <a
          href={orderWhatsAppHref}
          target="_blank"
          rel="noreferrer noopener"
          className="mt-4 inline-flex min-h-11 items-center text-body text-navy underline"
        >
          Follow this order on WhatsApp
        </a>
      )}

      <div className="mt-6 rounded-btn border border-linen p-6 text-body text-charcoal/70">
        <h2 className="font-serif text-charcoal text-h2">Shipping to</h2>
        <p className="mt-2">{order.customer.name}</p>
        <p>{order.customer.address}</p>
        <p>
          {order.customer.thana}, {order.customer.district}, {order.customer.division}
        </p>
        {order.customer.email && <p className="mt-2">{order.customer.email}</p>}
        <p>{order.customer.phone}</p>
      </div>

      {order.is_gift && (
        <div className="mt-6 rounded-btn border border-linen p-6 text-body text-charcoal/70">
          <h2 className="font-serif text-charcoal text-h2">Your gift note</h2>
          {order.gift_message ? (
            <>
              <p className="mt-2">We print it on our card and put it in the gift box:</p>
              <div className="mt-4">
                <GiftCardPreview message={order.gift_message} label="Your gift note card" />
              </div>
            </>
          ) : (
            <p className="mt-2">This order is marked as a gift. You did not add a message.</p>
          )}
        </div>
      )}

      <section className="mt-6 rounded-btn border border-linen p-6">
        <h2 className="font-serif text-charcoal text-h2">What happens next</h2>
        <ol className="mt-4 space-y-4 text-body text-charcoal/70">
          <li>
            <span className="font-medium text-charcoal">Keep your order number.</span> It is #{order.id}. With the phone
            number you ordered with, it lets you follow this order on the{" "}
            <Link href="/track-order" className="underline hover:text-navy">
              Track order
            </Link>{" "}
            page.
          </li>
          <li>
            <span className="font-medium text-charcoal">Delivery.</span> Orders to{" "}
            {insideDhakaCity ? "addresses inside Dhaka city" : "addresses outside Dhaka city"} usually take{" "}
            {formatDays(insideDhakaCity ? policy.delivery_days_dhaka : policy.delivery_days_outside_dhaka)}{" "}
            business days.
          </li>
          <li>
            <span className="font-medium text-charcoal">Payment.</span>{" "}
            {order.payment_method === "cod"
              ? `Pay ${formatPrice(order.total)} in cash when your order arrives.`
              : `You chose ${paymentMethodLabel(order.payment_method)} for ${formatPrice(order.total)}.`}
          </li>
          <li>
            <span className="font-medium text-charcoal">Questions?</span>{" "}
            {supportPhone || whatsappHref ? (
              <>
                {supportPhone && (
                  <>
                    Call{" "}
                    <a href={`tel:${supportPhone.replace(/\s+/g, "")}`} className="underline hover:text-navy">
                      {supportPhone}
                    </a>
                  </>
                )}
                {supportPhone && whatsappHref && " or "}
                {whatsappHref && (
                  <a href={whatsappHref} target="_blank" rel="noreferrer noopener" className="underline hover:text-navy">
                    {supportPhone ? "message us on WhatsApp" : "Message us on WhatsApp"}
                  </a>
                )}
                , and mention order #{order.id}.
              </>
            ) : (
              <>
                Use the{" "}
                <Link href="/contact" className="underline hover:text-navy">
                  Contact
                </Link>{" "}
                page and mention order #{order.id}.
              </>
            )}
          </li>
        </ol>
      </section>

      <div className="mt-8 flex flex-wrap gap-4">
        <Link
          href="/shop"
          className="inline-flex items-center justify-center rounded-btn bg-navy px-8 py-4 text-button text-ivory transition-opacity hover:opacity-90"
        >
          Continue shopping
        </Link>
        <Link
          href="/track-order"
          className="inline-flex items-center justify-center rounded-btn border border-stone/80 px-8 py-4 text-button text-charcoal hover:bg-linen"
        >
          Track this order
        </Link>
      </div>
    </div>
  );
}
