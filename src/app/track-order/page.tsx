"use client";

import OrderPreorderNote from "@/components/OrderPreorderNote";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ApiError, lookupOrder } from "@/lib/api";
import { courierLink } from "@/lib/courier";
import { formatPrice } from "@/lib/format";
import type { Order } from "@/lib/types";
import PaymentStateNotice from "@/components/PaymentStateNotice";
import InvoiceButton from "@/components/InvoiceButton";
import { orderStatusLabel, orderStatusNote } from "@/lib/orderStatus";
import { useHydrated } from "@/components/useFormGuard";
import PhoneField from "@/components/PhoneField";

// text-base (not text-body): iOS Safari auto-zooms the page when a focused
// input's font is under 16px, which text-body's 14px would trigger.
const inputClass =
  "mt-1 w-full rounded-btn border border-stone/80 bg-ivory min-h-11 px-4 py-2 text-base text-charcoal focus:border-navy focus:outline-none";
const labelClass = "text-caption font-semibold text-stone";

export default function TrackOrderPage() {
  const [order, setOrder] = useState<Order | null>(null);
  const link = order ? courierLink(order) : null;
  const hydrated = useHydrated();
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("loading");
    setError(null);
    setOrder(null);

    const form = new FormData(event.currentTarget);
    const orderId = String(form.get("order_id") ?? "");
    const phone = String(form.get("phone") ?? "");

    try {
      const found = await lookupOrder(orderId, phone);
      setOrder(found);
      setStatus("idle");
    } catch (err) {
      setStatus("error");
      setError(
        err instanceof ApiError && err.status === 404
          ? "No order found with that ID and phone number."
          : "Something went wrong. Please try again.",
      );
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <nav className="mb-6 text-caption text-stone">
        <Link href="/" className="hover:text-navy">
          Home
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-charcoal">Track order</span>
      </nav>

      <h1 className="font-serif text-charcoal text-h1">Track your order</h1>
      <p className="mt-2 text-body text-stone">
        Enter your order number and phone number to see where your order is.
      </p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-4" data-clarity-mask="true">
        <div>
          <label htmlFor="track-1" className={labelClass}>Order number</label>
          <input id="track-1" name="order_id" required className={inputClass} />
        </div>
        <PhoneField id="track-2" name="phone" label="Phone number" labelClassName={labelClass} />
        {error && <p className="text-body text-burgundy">{error}</p>}
        <button
          type="submit"
          disabled={status === "loading" || !hydrated}
          className="rounded-btn bg-navy px-8 py-4 text-button text-ivory transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {status === "loading" ? "Searching..." : "Track order"}
        </button>
      </form>

      {order && (
        <div className="mt-10 rounded-btn border border-linen p-6" data-clarity-mask="true">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-charcoal text-h2">Order #{order.id}</h2>
            <span className="rounded-btn bg-linen px-4 py-1 text-caption font-medium text-navy">
              {orderStatusLabel(order.status)}
            </span>
          </div>
          {orderStatusNote(order.status) && <p className="mt-3 text-body text-stone">{orderStatusNote(order.status)}</p>}
          <OrderPreorderNote order={order} />

          {order.payment_status && order.payment_status !== "cod" && (
            <div className="mt-4">
              <PaymentStateNotice status={order.payment_status} />
            </div>
          )}

          {(order.courier_name || order.tracking_number || order.delivery_update) && (
            <div className="mt-4 rounded-btn bg-linen p-4 text-body text-charcoal">
              {order.delivery_update && <p className="font-medium">{order.delivery_update}</p>}
              {order.courier_name && <p className={order.delivery_update ? "mt-1" : ""}>Courier: {order.courier_name}</p>}
              {order.tracking_number && <p className="break-all">Tracking number: {order.tracking_number}</p>}
              {link && (
                <a href={link.href} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center text-navy underline">
                  {link.label}
                </a>
              )}
            </div>
          )}

          <ul className="mt-4 divide-y divide-linen">
            {order.items.map((item) => (
              <li key={item.id} className="flex justify-between py-4 text-body">
                <span className="text-charcoal/70">
                  {item.product_name} &times; {item.quantity}
                </span>
                <span className="font-medium text-charcoal">{formatPrice(item.price * item.quantity)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex justify-between border-t border-linen pt-4 text-base font-semibold text-charcoal">
            <span>Total</span>
            <span>{formatPrice(order.total)}</span>
          </div>

          <InvoiceButton orderId={order.id} invoiceUrl={order.invoice_url} className="mt-6" />
        </div>
      )}
    </div>
  );
}
