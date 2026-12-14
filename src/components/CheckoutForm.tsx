"use client";

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { ApiError, createOrder, getPaymentSettings, validateCoupon } from "@/lib/api";
import { currentSessionToken, endSession, noteContact, noteStage } from "@/lib/checkoutSession";
import { clearCouponCode, clearRecoveryToken, readCouponCode, readRecoveryToken, saveCouponCode, type AppliedCoupon } from "@/lib/coupon";
import { mayStoreIdentified, validEmail, validPhone } from "@/lib/recovery";
import { parseRecoveredContact } from "@/lib/storedState";
import { resolveWhatsApp, whatsappLink } from "@/lib/whatsapp";
import { getStoredClickIds, getStoredUtmParams } from "@/lib/attribution";
import { orderMatchData, orderSourceUrl } from "@/lib/identity";
import { calmMessage, mobileProblem } from "@/lib/formGuard";
import { useFormGuard } from "./useFormGuard";
import { trackAddPaymentInfo, trackAddShippingInfo, trackBeginCheckout } from "@/lib/tracking";
import { pickBuyer } from "@/lib/userData";
import PhoneField from "@/components/PhoneField";
import { formatPrice } from "@/lib/format";
import { resolvePolicy } from "@/lib/policy";
import { beginCheckoutDue, deliveryChargeFor, deliveryHintText, itemsLabel, totalCaption, type DeliveryZone } from "@/lib/checkout";
import { areasFor, resolveDhakaCity } from "@/lib/dhakaCity";
import { AREA_HELP, AREA_MAX_LENGTH, AREA_MISSING_MESSAGE, AREA_OTHER_MISSING_MESSAGE, OTHER_AREA, areaProblem, effectiveArea, filterDistricts, filterThanas } from "@/lib/locationSearch";
import FreeDeliveryProgress from "@/components/FreeDeliveryProgress";
import GiftCardPreview from "@/components/GiftCardPreview";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { useSiteSettings } from "@/context/SiteSettingsContext";
import {
  BD_DISTRICTS_BY_DIVISION,
  BD_DIVISIONS,
  type BdDivision,
} from "@/lib/bangladesh-geography";
import SearchableSelect from "./SearchableSelect";
import WalletPaymentPanel from "./WalletPaymentPanel";
import MixedCartNotice from "./MixedCartNotice";
import { PREORDER_NOTE, expectedText } from "@/lib/preorder";
import { marketingAllowed } from "@/lib/consent";
import { isWalletMethod, normalizeBdNumber, walletFieldProblems, type WalletMethod } from "@/lib/payment";
import { CTA } from "@/lib/brand";
import type { CreateOrderPayload, PaymentMethod, PaymentSetting } from "@/lib/types";

const PAYMENT_METHODS: { value: PaymentMethod; label: string; initial: string }[] = [
  { value: "bkash", label: "bKash", initial: "b" },
  { value: "nagad", label: "Nagad", initial: "N" },
  { value: "rocket", label: "Rocket", initial: "R" },
  { value: "cod", label: "Cash on delivery", initial: "C" },
];

// Field names the form shows an inline error for. Any other validation key (the server's
// "items" stock check, for one) has no field to light up, so its message is shown in the alert instead.
const FORM_FIELDS = [
  "customer_name",
  "customer_email",
  "customer_phone",
  "customer_address",
  "division",
  "district",
  "thana",
  "payment_method",
  "gift_note",
  "gift_message",
  "payment_sender_number",
  "payment_trx_id",
  "coupon_code",
];

// Used only if an older API sends no steps of its own.
const DEFAULT_STEPS =
  "<ol><li>Send {{amount}} to {{number}}.</li><li>Copy the transaction ID from the confirmation message.</li><li>Enter the number you paid from and the transaction ID below, then place your order.</li></ol>";

function logoFor(settings: PaymentSetting | null, method: PaymentMethod): string | null {
  return method === "cod" || !settings ? null : (settings[`${method as WalletMethod}_logo`] ?? null);
}

// The checkout page, and (with `embedded`) the same checkout inside a landing page's Order form block: no page chrome,
// stacked rather than side by side, quantities editable in the summary, and a sticky order button on a phone. It is one
// component on purpose, so a landing order goes through exactly the same validation, protections and tracking.
export default function CheckoutForm({
  paymentSettings: initialPaymentSettings,
  embedded = false,
  landing,
  heading,
  intro,
}: {
  paymentSettings: PaymentSetting | null;
  embedded?: boolean;
  // The landing page the order is placed from; its slug travels with the order.
  landing?: { id: number; slug: string };
  heading?: string | null;
  intro?: string | null;
}) {
  const router = useRouter();
  const cart = useCart();
  const { ready, updateQuantity, removeItem } = cart;
  // The lines of THIS checkout: the whole cart, or (when it holds pre-orders and ready-to-ship items) the kind the visitor chose.
  const { checkoutItems: items, checkoutCount: itemCount, checkoutSubtotal: subtotal } = cart;
  const hasPreorder = items.some((item) => item.preorder === true);
  const preorderDate = hasPreorder ? items.reduce<string | null>((latest, item) => (item.preorder && item.preorderDate && (latest === null || item.preorderDate > latest) ? item.preorderDate : latest), null) : null;
  const { customer: signedIn } = useAuth();
  // The order summary shows a live estimate from the editable delivery settings;
  // the server always recomputes and charges the authoritative fee itself.
  const { siteSettings } = useSiteSettings();
  const policy = resolvePolicy(siteSettings);
  const supportPhone = siteSettings?.contact_phone ?? null;
  const whatsapp = resolveWhatsApp(siteSettings);
  const whatsappHref = whatsappLink(whatsapp.number, whatsapp.message);
  const uid = useId();
  const guard = useFormGuard("order");
  const alertRef = useRef<HTMLDivElement>(null);

  // Seeded from the build, then refreshed once on load: a merchant number or step the shop has just changed
  // must never wait for a rebuild, because customers send real money to it.
  const [paymentSettings, setPaymentSettings] = useState<PaymentSetting | null>(initialPaymentSettings);

  useEffect(() => {
    let cancelled = false;
    getPaymentSettings()
      .then((fresh) => {
        if (!cancelled) setPaymentSettings(fresh);
      })
      .catch(() => {
        // Keep what the build had.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // A wallet is offered only when the shop has published a number to pay to; cash on delivery unless switched off.
  const paymentMethods = useMemo(() => {
    const open = PAYMENT_METHODS.filter((method) =>
      method.value === "cod"
        ? paymentSettings?.cod_enabled !== false
        : Boolean(paymentSettings?.[`${method.value}_number` as const]?.trim()),
    );

    // A pre-order is cash on delivery only, whatever else the shop offers (the server refuses anything else too).
    return hasPreorder ? open.filter((method) => method.value === "cod") : open;
  }, [paymentSettings, hasPreorder]);

  // Where the parcel goes: nothing is chosen for the visitor, and no delivery charge is shown until the area is chosen. Inside
  // Dhaka city is Dhaka division and district and a city thana; Outside Dhaka city asks for the division, district and area
  // (Dhaka district then offers only its upazilas outside the city, so the choice and the fee never disagree).
  const [zone, setZone] = useState<DeliveryZone>(null);
  const [division, setDivision] = useState<BdDivision | "">("");
  const [district, setDistrict] = useState("");
  // The area is a thana picked from the list or, after choosing "Other / not listed", what the customer wrote: `thana` is what is sent (and what the fee is
  // worked out from, so an area that is not in Dhaka city's list is charged as the server charges it).
  const [thanaChoice, setThanaChoice] = useState("");
  const [otherArea, setOtherArea] = useState("");
  const thana = effectiveArea(thanaChoice, otherArea);

  function clearThana() {
    setThanaChoice("");
    setOtherArea("");
  }
  // What is shown on a phone: the folded summary, the coupon field and the optional note.
  const phone = useMediaQuery("(max-width: 639px)");
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [couponOpen, setCouponOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [phoneNote, setPhoneNote] = useState<string | null>(null);
  // add_shipping_info and add_payment_info: once for a choice, and for the default payment method at the order if never chosen.
  const paymentTracked = useRef(false);
  const [chosenMethod, setChosenMethod] = useState<PaymentMethod | null>(null);
  // The visitor's choice if it is still on offer, otherwise the first method that is.
  const paymentMethod: PaymentMethod | null =
    paymentMethods.find((method) => method.value === chosenMethod)?.value ?? paymentMethods[0]?.value ?? null;
  const [isGift, setIsGift] = useState(false);
  const [giftMessage, setGiftMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // Server messages that belong to no single field, e.g. "Insufficient stock for ...".
  const [orderProblems, setOrderProblems] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [orderPlaced, setOrderPlaced] = useState(false);

  // Bumped whenever a problem should be brought into view. The effect below runs after the alert
  // and the field errors are on screen, then moves the visitor to what needs fixing: the first
  // invalid text field if there is one, otherwise the alert. Without this the message sat below
  // the fold, next to a button the visitor had already scrolled past.
  const [revealCount, setRevealCount] = useState(0);

  // A coupon: only the code is kept here. What it takes off is decided by the server, for the preview and again when the
  // order is placed.
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  // Whether the line about a reminder email is true: notice mode keeps identified carts; opt-in mode only once marketing is allowed.
  const [reminderMayBeSent, setReminderMayBeSent] = useState(true);

  useEffect(() => {
    const update = () => setReminderMayBeSent(mayStoreIdentified(window.anaizaConsent?.optIn === true, marketingAllowed()));
    update();
    window.addEventListener("anaiza:consent", update);
    return () => window.removeEventListener("anaiza:consent", update);
  }, []);

  useEffect(() => {
    if (revealCount === 0) return;
    const firstInvalid = document
      .getElementById("checkout-form")
      ?.querySelector<HTMLElement>('[aria-invalid="true"]:not(button)');
    const target = firstInvalid ?? alertRef.current;
    target?.scrollIntoView({ block: "center" });
    target?.focus({ preventScroll: true });
  }, [revealCount]);

  const districts = division ? BD_DISTRICTS_BY_DIVISION[division] : [];
  // Falls back to free-text whenever a district's upazila list is missing or
  // empty, so a data gap never blocks checkout.
  const dhakaCity = resolveDhakaCity(policy.dhaka_city);
  const upazilas = district ? areasFor(dhakaCity, zone, division, district) : [];
  // Null until the area is chosen: the fee depends on it, so a charge is never shown before that. It is worked out from the
  // address as it stands on every render, so a change of zone, division, district or area can never leave an old fee on screen.
  const deliveryFee = deliveryChargeFor(policy, division, district, thana, subtotal);
  const discounted = Math.max(0, subtotal - (coupon?.discount ?? 0));
  const total = discounted + (deliveryFee ?? 0);
  // The nudge needs the shop's own threshold: with the settings not loaded there is none, and none is assumed.

  // InitiateCheckout and the "checkout started" stage fire once. On the checkout page that is when it opens; inside a landing
  // page, where the form is far down the page, it is the first time the visitor touches the form.
  const flowStarted = useRef(false);

  function noteFlowStarted() {
    if (flowStarted.current) return;
    flowStarted.current = true;
    if (items.length > 0) trackBeginCheckout(items, subtotal, buyerNow());
    noteStage("checkout_started");
  }

  // The cart is read from the browser after the first render, so the page opening and there being something to check out are
  // not the same moment. This waits for the cart (it used to fire at the first render, find nothing, and never fire again).
  useEffect(() => {
    if (!beginCheckoutDue({ embedded, cartReady: ready, itemCount: items.length, alreadyFired: flowStarted.current })) return;
    noteFlowStarted();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fires once, when the cart is first there
  }, [ready, items.length]);

  // Details from a reminder's link start the form filled in (only fields still empty), and its coupon is checked. The cart
  // is read from storage after the first render, so this waits until there is a cart (and so a form) to fill.
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current || items.length === 0) return;
    startedRef.current = true;

    try {
      const raw = window.sessionStorage.getItem("anaiza-recovered-contact");
      if (raw) {
        const saved = parseRecoveredContact(raw);
        const form = document.getElementById("checkout-form") as HTMLFormElement | null;
        const fill = (field: string, value: string | null | undefined) => {
          const input = form?.elements.namedItem(field) as HTMLInputElement | null;
          if (input && value && input.value === "") {
            input.value = value;
            // The phone field turns what it is given into the local number when it hears an "input" event (a reminder's number may be +880...).
            input.dispatchEvent(new Event("input", { bubbles: true }));
          }
        };
        fill("customer_name", saved.name);
        fill("customer_email", saved.email);
        fill("customer_phone", saved.phone);
      }
    } catch {
      // Checkout simply starts empty.
    }

    const stored = readCouponCode();
    if (stored) {
      // One-time sync from storage on mount -- window is unavailable during the static render.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCouponInput(stored);
      void applyCoupon(stored, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the cart first has something in it
  }, [items.length]);

  // The cart changed after a code was applied: ask again, so the figure shown is the server's.
  useEffect(() => {
    if (coupon) void applyCoupon(coupon.code, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follows the cart's value only
  }, [subtotal]);

  // Who is buying, for the hashed details in the data layer (only ever pushed when the visitor allowed marketing): the signed-in customer, or what is
  // typed in the form so far. Never sent anywhere raw.
  function buyerNow() {
    const typed = contactFromForm();

    // Each of email and phone is the first VALID one of (typed, saved on the account): an invalid saved number never hides a valid typed one.
    return { ...pickBuyer(typed, signedIn), customerId: signedIn?.id ?? null };
  }

  function contactFromForm() {
    const form = document.getElementById("checkout-form") as HTMLFormElement | null;
    const data = form ? new FormData(form) : null;

    return {
      name: String(data?.get("customer_name") ?? ""),
      email: String(data?.get("customer_email") ?? ""),
      phone: String(data?.get("customer_phone") ?? ""),
      whatsappOptIn: data?.get("whatsapp_optin") === "on",
    };
  }

  // A field was left. Only a complete, valid email or phone number is passed on; nothing is sent from here directly.
  function handleContactBlur() {
    const contact = contactFromForm();
    noteContact({
      name: contact.name,
      email: validEmail(contact.email),
      phone: validPhone(contact.phone),
      whatsappOptIn: contact.whatsappOptIn,
    });
  }

  async function applyCoupon(code: string, quiet = false) {
    const trimmed = code.trim();
    if (trimmed === "" || items.length === 0) return;

    const contact = contactFromForm();
    setCouponBusy(true);
    if (!quiet) setCouponError(null);

    try {
      const preview = await validateCoupon({
        code: trimmed,
        email: validEmail(contact.email),
        phone: validPhone(contact.phone),
        items: items.map((item) => ({ product_id: item.productId, variant_id: item.variantId, quantity: item.quantity })),
      });
      setCoupon({ code: preview.code, value_label: preview.value_label, discount: preview.discount, valid_until_text: preview.valid_until_text });
      saveCouponCode(preview.code);
      setCouponError(null);
    } catch (error) {
      setCoupon(null);
      if (error instanceof ApiError && error.status === 422) {
        setCouponError(error.message);
        clearCouponCode();
      } else if (!quiet) {
        setCouponError("We could not check that code just now. Please try again in a moment.");
      }
    } finally {
      setCouponBusy(false);
    }
  }

  function removeCoupon() {
    setCoupon(null);
    setCouponInput("");
    setCouponError(null);
    clearCouponCode();
  }

  // The sticky order button on a phone: with nothing chosen yet it takes the visitor up to the products.
  function scrollToId(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  if (items.length === 0 && !orderPlaced && embedded) {
    return (
      <div>
        <div className="rounded-btn border border-linen bg-linen/50 p-6 text-center">
          <p className="text-body text-charcoal">Choose a gift above and it will appear here, ready to order.</p>
        </div>
        <div
          data-bottom-bar
          className="fixed inset-x-0 bottom-0 z-30 border-t border-linen bg-ivory p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:hidden"
        >
          <button
            type="button"
            onClick={() => scrollToId("landing-products")}
            className="w-full rounded-btn bg-burgundy px-4 py-4 text-button text-ivory transition-opacity hover:opacity-90"
          >
            {siteSettings?.cod_enabled === false ? "Order now" : CTA.order}
          </button>
        </div>
      </div>
    );
  }

  // Pre-orders and ready-to-ship items in one cart: say so, and offer one kind first (nothing is removed).
  if (cart.cartKind === "mixed" && items.length === 0 && !orderPlaced) {
    return (
      <div className={`mx-auto max-w-3xl px-4 py-16 sm:px-6 ${ready ? "" : "min-h-screen"}`}>
        <h1 className="font-serif text-charcoal text-h1">One kind at a time</h1>
        <div className="mt-6">
          <MixedCartNotice />
        </div>
      </div>
    );
  }

  if (items.length === 0 && !orderPlaced) {
    return (
      <div className={`mx-auto max-w-3xl px-4 py-24 text-center sm:px-6 ${ready ? "" : "min-h-screen"}`}>
        <h1 className="font-serif text-charcoal text-h1">Nothing to check out</h1>
        <p className="mt-4 text-body text-stone">Your cart is empty. Browse the collection and find something worth keeping.</p>
        <Link
          href="/shop?search=tea%20sets"
          className="mt-8 inline-flex items-center justify-center rounded-btn bg-navy px-8 py-4 text-button text-ivory transition-opacity hover:opacity-90"
        >
          {CTA.shopTeaSets}
        </Link>
      </div>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setFormError(null);
    setOrderProblems([]);
    setFieldErrors({});

    if (zone === null) {
      setFormError("Please choose Inside Dhaka city or Outside Dhaka city, so we can work out delivery.");
      setRevealCount((count) => count + 1);
      return;
    }

    const areaIssue = !division || !district ? AREA_MISSING_MESSAGE : areaProblem(thanaChoice, otherArea);

    if (areaIssue) {
      setFormError(areaIssue);
      if (areaIssue === AREA_OTHER_MISSING_MESSAGE) setFieldErrors({ thana: [areaIssue] });
      setRevealCount((count) => count + 1);
      return;
    }

    if (!paymentMethod) {
      setFormError("There is no way to pay online just now. Please contact us and we will help you order.");
      setRevealCount((count) => count + 1);
      return;
    }

    const form = new FormData(formElement);

    if (String(form.get("customer_address") ?? "").trim() === "") {
      setFieldErrors({ customer_address: ["Please enter your street address."] });
      setFormError("Please check the highlighted fields and try again.");
      setRevealCount((count) => count + 1);
      return;
    }

    // Caught here, in words that say what a number looks like, rather than after the order is sent.
    const phoneProblem = mobileProblem(String(form.get("customer_phone") ?? ""));
    if (phoneProblem) {
      setFieldErrors({ customer_phone: [phoneProblem] });
      setFormError("Please check the highlighted fields and try again.");
      setRevealCount((count) => count + 1);
      return;
    }

    const senderNumber = String(form.get("payment_sender_number") ?? "");
    const trxId = String(form.get("payment_trx_id") ?? "");

    // A wallet payment is checked against the number and transaction ID, so a typo is caught here, not after the order.
    if (isWalletMethod(paymentMethod)) {
      const problems = walletFieldProblems(senderNumber, trxId);
      if (Object.keys(problems).length > 0) {
        setFieldErrors(problems);
        setFormError("Please check the highlighted fields and try again.");
        setRevealCount((count) => count + 1);
        return;
      }
    }

    setSubmitting(true);
    const email = String(form.get("customer_email") ?? "").trim();

    // The payment method was never touched (the first one on offer was already chosen for the visitor): report it now.
    if (!paymentTracked.current) {
      paymentTracked.current = true;
      trackAddPaymentInfo(items, subtotal, paymentMethod, buyerNow());
    }

    // Waits out the bot trap's minimum time (invisibly, with the button already busy), then carries its two fields.
    const proof = await guard.proof();

    const payload: CreateOrderPayload = {
      ...proof,
      customer_name: String(form.get("customer_name") ?? ""),
      customer_email: email || null,
      customer_phone: String(form.get("customer_phone") ?? ""),
      customer_address: String(form.get("customer_address") ?? ""),
      division,
      district,
      thana,
      payment_method: paymentMethod,
      ...(isWalletMethod(paymentMethod)
        ? { payment_sender_number: normalizeBdNumber(senderNumber.trim()), payment_trx_id: trxId.trim().toUpperCase() }
        : {}),
      gift_note: String(form.get("gift_note") ?? "") || null,
      is_gift: isGift,
      marketing_consent: marketingAllowed(),
      gift_message: isGift ? giftMessage.trim() || null : null,
      items: items.map((item) => ({
        product_id: item.productId,
        quantity: item.quantity,
        variant_id: item.variantId,
      })),
      ...getStoredUtmParams(),
      ...getStoredClickIds(),
      ...(await orderMatchData()),
      ...(orderSourceUrl() ? { source_url: orderSourceUrl() as string } : {}),
      ...(landing ? { landing_page: landing.slug } : {}),
      ...(coupon ? { coupon_code: coupon.code } : {}),
      ...(currentSessionToken() ? { checkout_session: currentSessionToken() as string } : {}),
    };

    // An order that came back through a reminder says so (the server marks it from the token as well).
    const recoveryToken = readRecoveryToken();
    if (recoveryToken) {
      payload.recovery_token = recoveryToken;
      payload.utm_source = "cart_recovery";
      payload.utm_medium = "email";
      payload.utm_campaign = "abandoned_cart";
    }

    try {
      const order = await createOrder(payload);
      // The API does not send a product's category; the cart lines do, so each order line keeps it for the purchase event's item_category.
      const categoryOf = new Map(items.map((line) => [line.productId, line.category] as const));
      const placed = { ...order, items: order.items.map((line) => (categoryOf.get(line.product_id) ? { ...line, category: categoryOf.get(line.product_id) } : line)) };
      window.sessionStorage.setItem("anaiza-last-order", JSON.stringify(placed));
      setOrderPlaced(true);
      endSession();
      clearCouponCode();
      clearRecoveryToken();
      cart.completeCheckout();
      router.push("/order-confirmation");
    } catch (error) {
      if (error instanceof ApiError && error.errors) {
        setFieldErrors(error.errors);
        if (error.errors.coupon_code) {
          setCoupon(null);
          setCouponError(error.errors.coupon_code[0]);
          clearCouponCode();
        }
        const unplaced = Object.entries(error.errors)
          .filter(([key]) => !FORM_FIELDS.includes(key))
          .flatMap(([, messages]) => messages);
        const hasFieldErrors = Object.keys(error.errors).some((key) => FORM_FIELDS.includes(key));

        setOrderProblems(unplaced);
        setFormError(
          unplaced.length > 0
            ? "We couldn't place your order."
            : hasFieldErrors
              ? "Please check the highlighted fields and try again."
              : error.message || "We couldn't place your order. Please try again.",
        );
      } else {
        setFormError(calmMessage(error, "Sorry, we could not place your order just now. Please try again in a moment."));
      }
      setRevealCount((count) => count + 1);
    } finally {
      setSubmitting(false);
    }
  }

  // On a phone the order button is fixed to the bottom of the screen for the whole page. Pressed while the form is out of
  // sight, it takes the visitor to the form instead of asking for fields they cannot see.
  function handleStickyOrder(event: { preventDefault: () => void }) {
    const section = document.getElementById("landing-order");
    const rect = section?.getBoundingClientRect();
    const formInView = rect !== undefined && rect.bottom > 0 && rect.top < window.innerHeight * 0.7;

    if (!formInView) {
      event.preventDefault();
      scrollToId("landing-order");
    }
  }

  function errorFor(field: string) {
    const message = fieldErrors[field]?.[0];
    return message ? <p className="mt-1 text-caption text-burgundy">{message}</p> : null;
  }

  // text-base (not text-body): iOS Safari auto-zooms the page when a focused
  // input's font is under 16px, which text-body's 14px would trigger.
  const inputClass =
    "mt-1 w-full rounded-btn border border-stone/80 bg-ivory min-h-11 px-4 py-2 text-base text-charcoal focus:border-navy focus:outline-none disabled:cursor-not-allowed disabled:bg-linen disabled:text-stone";
  const labelClass = "text-caption font-medium text-stone";

  function chooseZone(next: "inside" | "outside") {
    if (zone === next) return;

    setZone(next);
    clearThana();

    if (next === "inside") {
      setDivision("Dhaka");
      setDistrict("Dhaka");
    } else {
      setDivision("");
      setDistrict("");
    }

    trackAddShippingInfo(items, subtotal, next === "inside" ? "Inside Dhaka" : "Outside Dhaka");
  }

  const phoneProblemText = fieldErrors.customer_phone?.[0] ?? phoneNote;

  const zoneButton = (value: "inside" | "outside", label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={zone === value}
      onClick={() => chooseZone(value)}
      className={`flex min-h-14 flex-1 items-center justify-center rounded-btn border px-4 text-button transition-colors ${
        zone === value ? "border-navy bg-linen text-navy" : "border-stone/80 text-charcoal hover:border-navy"
      }`}
    >
      {label}
    </button>
  );

  const areaField =
    upazilas.length > 0 ? (
      <SearchableSelect
        label="Area (thana)"
        value={thanaChoice}
        options={[...upazilas, OTHER_AREA]}
        disabled={!district}
        disabledHint="Select district first"
        placeholder="Select your area"
        searchPlaceholder="Search your area, or type sadar or city..."
        error={errorFor("thana") && thanaChoice !== OTHER_AREA ? fieldErrors.thana?.[0] : null}
        // The search box is always there (the district's thanas by name, old spelling, "sadar" or "city"), and "Other / not listed" is always the last entry.
        alwaysSearch
        filter={(options, query) => filterThanas(options, query, district)}
        pinnedLast={OTHER_AREA}
        onChange={(next) => {
          setThanaChoice(next);
          if (next !== OTHER_AREA) setOtherArea("");
        }}
      />
    ) : (
      <div>
        <label htmlFor={`${uid}-thana`} className={labelClass}>
          Area (thana)
        </label>
        <input
          id={`${uid}-thana`}
          autoComplete="off"
          aria-invalid={fieldErrors.thana ? true : undefined}
          value={thanaChoice}
          onChange={(event) => setThanaChoice(event.target.value)}
          disabled={!district}
          required
          placeholder={district ? "e.g. Banani, Gulshan" : "Select district first"}
          className={inputClass}
        />
        {errorFor("thana")}
      </div>
    );

  const checkoutForm = (
    <form
      id="checkout-form"
      data-clarity-mask="true"
      onSubmit={handleSubmit}
      onBlur={handleContactBlur}
      onFocusCapture={embedded ? noteFlowStarted : undefined}
      className="relative min-w-0 space-y-6"
    >
      {guard.trap}
      {formError && (
        <div
          ref={alertRef}
          role="alert"
          tabIndex={-1}
          className="rounded-btn border border-burgundy/30 bg-linen p-4 text-body text-burgundy focus:outline-none"
        >
          <p className="font-medium">
            {formError}
            {(formError === AREA_MISSING_MESSAGE || formError === AREA_OTHER_MISSING_MESSAGE) && whatsappHref && (
              <>
                {" "}
                Can&apos;t find it?{" "}
                <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="underline">
                  Message us on WhatsApp
                </a>
                .
              </>
            )}
          </p>
          {orderProblems.length > 0 && (
            <>
              <ul className="mt-2 list-disc space-y-1 pl-6">
                {orderProblems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
              <p className="mt-4">
                {embedded ? (
                  <a href="#landing-order" className="font-medium underline">
                    Change the quantity below
                  </a>
                ) : (
                  <Link href="/cart" className="font-medium underline">
                    Review your cart
                  </Link>
                )}{" "}
                {embedded ? "and lower it, then place the order again." : "and lower the quantity, then place the order again."}
              </p>
            </>
          )}
          {(supportPhone || whatsappHref) && (
            <p className="mt-4">
              Need a hand?{" "}
              {supportPhone && (
                <>
                  Call{" "}
                  <a href={`tel:${supportPhone.replace(/\s+/g, "")}`} className="font-medium underline">
                    {supportPhone}
                  </a>
                </>
              )}
              {supportPhone && whatsappHref && " or "}
              {whatsappHref && (
                <a href={whatsappHref} target="_blank" rel="noreferrer noopener" className="font-medium underline">
                  {supportPhone ? "message us on WhatsApp" : "Message us on WhatsApp"}
                </a>
              )}
              .
            </p>
          )}
        </div>
      )}

      <fieldset className="space-y-4">
        <legend className="font-serif text-h2 text-charcoal">Your details</legend>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${uid}-name`} className={labelClass}>
              Full name
            </label>
            <input
              id={`${uid}-name`}
              name="customer_name"
              autoComplete="name"
              required
              aria-invalid={fieldErrors.customer_name ? true : undefined}
              className={inputClass}
            />
            {errorFor("customer_name")}
          </div>
          {/* A fixed +88, then the number; typed, pasted or autofilled it ends as 01XXXXXXXXX, which is what is sent (see PhoneField). The problem shown here is the
              form's own (its check at submit) or the server's; the field judges the number itself as the person leaves it. */}
          <PhoneField
            id={`${uid}-phone`}
            name="customer_phone"
            label="Phone number"
            labelClassName={labelClass}
            externalError={phoneProblemText}
            onValueChange={(value) => {
              if (phoneNote && mobileProblem(value) === null) setPhoneNote(null);
            }}
          />
        </div>

        {/* The email is optional but always open, right under the name and the phone number: empty is fine, and one that is
            typed has to be a real address (the browser checks it, and the order is checked again on the server). */}
        <div>
          <label htmlFor={`${uid}-email`} className={labelClass}>
            Email (optional)
          </label>
          <input
            id={`${uid}-email`}
            name="customer_email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="name@example.com"
            aria-invalid={fieldErrors.customer_email ? true : undefined}
            className={inputClass}
          />
          {errorFor("customer_email")}
          {reminderMayBeSent && (
            <p className="mt-2 text-caption text-stone">
              If you leave without ordering, we may email you a reminder. You can unsubscribe any time.
            </p>
          )}
        </div>

        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-body text-charcoal">
          <input type="checkbox" name="whatsapp_optin" onChange={handleContactBlur} className="h-5 w-5 accent-navy" />
          Send me updates and offers on WhatsApp
        </label>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="font-serif text-h2 text-charcoal">Where should we deliver?</legend>

        <div role="radiogroup" aria-label="Delivery area" className="flex gap-3">
          {zoneButton("inside", "Inside Dhaka city")}
          {zoneButton("outside", "Outside Dhaka city")}
        </div>
        {errorFor("division")}

        {deliveryFee === null && (
          <p className="text-caption text-stone" aria-live="polite">
            {deliveryHintText(policy, formatPrice)}
            {zone === null && " Choose one above to add your address."}
          </p>
        )}

        {zone === "outside" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <SearchableSelect
              label="Division"
              value={division}
              options={[...BD_DIVISIONS]}
              placeholder="Select division"
              error={errorFor("division") ? fieldErrors.division?.[0] : null}
              onChange={(next) => {
                setDivision(next as BdDivision);
                setDistrict("");
                clearThana();
              }}
            />
            <SearchableSelect
              label="District"
              value={district}
              options={districts}
              disabled={!division}
              disabledHint="Select division first"
              placeholder="Select district"
              error={errorFor("district") ? fieldErrors.district?.[0] : null}
              // The old spellings (Chittagong, Comilla ...) find their district; the list shows the current ones.
              alwaysSearch
              searchPlaceholder="Search your district..."
              filter={filterDistricts}
              onChange={(next) => {
                setDistrict(next);
                clearThana();
              }}
            />
          </div>
        )}

        {zone !== null && areaField}

        {zone !== null && thanaChoice === OTHER_AREA && (
          <div>
            <label htmlFor={`${uid}-other-area`} className={labelClass}>
              Your area / thana
            </label>
            <input
              id={`${uid}-other-area`}
              autoComplete="off"
              required
              maxLength={AREA_MAX_LENGTH}
              value={otherArea}
              onChange={(event) => setOtherArea(event.target.value)}
              aria-invalid={fieldErrors.thana ? true : undefined}
              placeholder="e.g. your area or the nearest thana"
              className={inputClass}
            />
            {errorFor("thana")}
          </div>
        )}

        {zone !== null && <p className="text-caption text-stone">{AREA_HELP}</p>}

        {zone !== null && (
          <div>
            <label htmlFor={`${uid}-address`} className={labelClass}>
              Street address
            </label>
            <textarea
              id={`${uid}-address`}
              name="customer_address"
              rows={3}
              autoComplete="street-address"
              required={thana !== ""}
              aria-invalid={fieldErrors.customer_address ? true : undefined}
              aria-describedby={`${uid}-address-hint`}
              className={inputClass}
            />
            <p id={`${uid}-address-hint`} className="mt-1 text-caption text-stone">
              House, road, block and a landmark help the rider find you.
            </p>
            {errorFor("customer_address")}
          </div>
        )}

        <div className={noteOpen ? "" : "hidden"}>
          <label htmlFor={`${uid}-notes`} className={labelClass}>
            Order notes (optional)
          </label>
          <textarea id={`${uid}-notes`} name="gift_note" rows={3} autoComplete="off" className={inputClass} />
          {errorFor("gift_note")}
        </div>
        {!noteOpen && (
          <button type="button" onClick={() => setNoteOpen(true)} className="flex min-h-11 items-center text-body text-navy underline">
            Add a note (optional)
          </button>
        )}

        <div className="rounded-btn border border-linen bg-linen/50 p-4">
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-body font-medium text-charcoal">
            <input
              type="checkbox"
              checked={isGift}
              onChange={(event) => setIsGift(event.target.checked)}
              className="h-5 w-5 accent-navy"
            />
            This is a gift
          </label>
          <p className="text-caption text-stone">Free, and it does not change your total.</p>
          {isGift && (
            <div className="mt-3">
              <label htmlFor={`${uid}-gift`} className={labelClass}>
                Gift message (optional)
              </label>
              <textarea
                id={`${uid}-gift`}
                name="gift_message"
                rows={3}
                maxLength={200}
                value={giftMessage}
                onChange={(event) => setGiftMessage(event.target.value)}
                autoComplete="off"
                className={inputClass}
              />
              <p className="mt-1 text-right text-caption text-stone" aria-live="polite">
                {giftMessage.length}/200
              </p>
              {errorFor("gift_message")}
              <div className="mt-3">
                <GiftCardPreview message={giftMessage} />
              </div>
            </div>
          )}
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="font-serif text-h2 text-charcoal">Payment method</legend>
        <p className="text-body text-stone">
          {hasPreorder
            ? "Pre-orders are paid in cash on delivery, when they arrive. No advance is needed."
            : paymentSettings?.cod_enabled === false
              ? "Pay with a mobile wallet."
              : "Pay with a mobile wallet, or choose cash on delivery."}
        </p>
        {hasPreorder && (
          <div className="rounded-btn border border-navy bg-linen/60 p-3 text-body text-charcoal">
            <p className="font-medium">This is a pre-order{expectedText(preorderDate) ? ` · ${expectedText(preorderDate)}` : ""}</p>
            <p className="mt-1 text-caption text-charcoal/80">{PREORDER_NOTE}</p>
          </div>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          {paymentMethods.map((method) => (
            <label
              key={method.value}
              className={`flex cursor-pointer items-center gap-4 rounded-btn border px-4 py-4 text-button transition-colors ${
                paymentMethod === method.value ? "border-navy bg-linen" : "border-stone/80 hover:border-navy"
              }`}
            >
              <input
                type="radio"
                name="payment_method"
                value={method.value}
                checked={paymentMethod === method.value}
                onChange={() => {
                  setChosenMethod(method.value);
                  paymentTracked.current = true;
                  trackAddPaymentInfo(items, subtotal, method.value, buyerNow());
                }}
                className="sr-only"
              />
              {logoFor(paymentSettings, method.value) ? (
                // eslint-disable-next-line @next/next/no-img-element -- next/image is inert under images.unoptimized.
                <img src={logoFor(paymentSettings, method.value) ?? undefined} alt="" height={28} loading="lazy" decoding="async" className="h-7 w-auto" />
              ) : (
                <span className="flex h-7 w-7 items-center justify-center rounded-btn bg-navy text-caption font-semibold text-ivory">
                  {method.initial}
                </span>
              )}
              {method.label}
            </label>
          ))}
        </div>

        {paymentMethods.length === 0 && (
          <p className="text-body text-charcoal/70">
            There is no way to pay online just now. Please{" "}
            <Link href="/contact" className="underline hover:text-navy">
              contact us
            </Link>{" "}
            and we will help you order.
          </p>
        )}
        {paymentMethod && isWalletMethod(paymentMethod) && paymentSettings && (
          <WalletPaymentPanel
            key={paymentMethod}
            method={paymentMethod}
            label={PAYMENT_METHODS.find((method) => method.value === paymentMethod)?.label ?? paymentMethod}
            number={(paymentSettings[`${paymentMethod}_number`] ?? "").trim()}
            amount={deliveryFee === null ? null : total}
            instructionsHtml={paymentSettings[`${paymentMethod}_instructions`] || DEFAULT_STEPS}
            logo={logoFor(paymentSettings, paymentMethod)}
            errors={fieldErrors}
          />
        )}
        {paymentMethod === "cod" && <p className="text-body text-charcoal/70">Pay when your order arrives.</p>}
      </fieldset>
    </form>
  );

  // The lines of the order, their sums and the delivery charge. A product photo (48 px) only when the cart line has one.
  const summaryBody = (
    <>
      <ul className="space-y-3">
        {items.map((item) => (
          <li key={item.key} className="text-body text-charcoal/70">
            <div className="flex items-start gap-3">
              {item.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- next/image is inert under images.unoptimized.
                <img src={item.image} alt="" width={48} height={48} loading="lazy" decoding="async" className="h-12 w-12 shrink-0 bg-linen object-cover" />
              ) : (
                <span aria-hidden="true" className="h-12 w-12 shrink-0 bg-linen" />
              )}
              <span className="min-w-0 flex-1">
                {item.name}
                {item.variantLabel ? ` (${item.variantLabel})` : ""} &times; {item.quantity}
                {item.preorder && <span className="block text-caption font-medium text-navy">Pre-order{expectedText(item.preorderDate, "short") ? ` · ${expectedText(item.preorderDate, "short")}` : ""}</span>}
              </span>
              <span className="whitespace-nowrap font-medium text-charcoal">{formatPrice(item.price * item.quantity)}</span>
            </div>
            {item.regularPrice !== undefined && item.regularPrice > item.price && (
              <p className="mt-1 pl-[3.75rem] text-caption text-stone">You save {formatPrice((item.regularPrice - item.price) * item.quantity)}</p>
            )}
            {embedded && (
              <div className="mt-2 flex items-center gap-3">
                <div className="flex items-center rounded-btn border border-stone/80">
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.key, item.quantity - 1)}
                    className="flex h-11 w-11 items-center justify-center text-charcoal hover:bg-linen"
                    aria-label={`Fewer ${item.name}`}
                  >
                    &minus;
                  </button>
                  <span className="flex h-11 min-w-8 items-center justify-center text-body font-medium text-charcoal">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.key, item.quantity + 1)}
                    className="flex h-11 w-11 items-center justify-center text-charcoal hover:bg-linen"
                    aria-label={`More ${item.name}`}
                  >
                    +
                  </button>
                </div>
                <button type="button" onClick={() => removeItem(item.key)} className="min-h-11 text-caption font-medium text-navy underline">
                  Remove
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-4 space-y-2 border-t border-linen pt-4 text-body text-charcoal/70">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span className="font-medium text-charcoal">{formatPrice(subtotal)}</span>
        </div>
        {coupon && (
          <div className="flex justify-between">
            <span>Code {coupon.code}</span>
            <span className="font-medium text-charcoal">&minus;{formatPrice(coupon.discount)}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span>Delivery</span>
          <span className="font-medium text-charcoal">{deliveryFee === null ? "Choose your area" : deliveryFee === 0 ? "Free" : formatPrice(deliveryFee)}</span>
        </div>
        <FreeDeliveryProgress subtotal={subtotal} zone={zone} />
      </div>

      <div className="mt-4 flex justify-between border-t border-linen pt-4 text-base font-semibold text-charcoal">
        <span>Total</span>
        <span>
          {formatPrice(total)}
          {totalCaption(deliveryFee) && <span className="ml-1 text-caption font-normal text-stone">{totalCaption(deliveryFee)}</span>}
        </span>
      </div>
    </>
  );

  // "Have a code?" is a link until it is wanted. A code already applied (or being typed, or refused) keeps the field in view.
  const couponBlock = coupon ? (
    <div className="rounded-btn border border-linen bg-linen/60 p-3 text-body text-charcoal">
      <p>
        <span className="font-medium">{coupon.code}</span> is applied: {coupon.value_label} off
        {coupon.valid_until_text ? `, until ${coupon.valid_until_text}` : ""}.
      </p>
      <button type="button" onClick={removeCoupon} className="mt-1 min-h-11 text-caption font-medium text-navy underline">
        Remove code
      </button>
    </div>
  ) : couponOpen || couponInput !== "" || couponError ? (
    <div>
      <label htmlFor={`${uid}-coupon`} className={labelClass}>
        Have a code?
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id={`${uid}-coupon`}
          value={couponInput}
          onChange={(event) => setCouponInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void applyCoupon(couponInput);
            }
          }}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={couponError ? true : undefined}
          className="w-full min-w-0 rounded-btn border border-stone/80 bg-ivory min-h-11 px-4 py-2 text-base text-charcoal focus:border-navy focus:outline-none"
        />
        <button
          type="button"
          onClick={() => void applyCoupon(couponInput)}
          disabled={couponBusy || couponInput.trim() === ""}
          className="min-h-11 shrink-0 rounded-btn bg-navy px-5 text-button text-ivory transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {couponBusy ? "Checking..." : "Apply"}
        </button>
      </div>
      {couponError && (
        <p role="alert" className="mt-1 text-caption text-burgundy">
          {couponError}
        </p>
      )}
    </div>
  ) : (
    <button type="button" onClick={() => setCouponOpen(true)} className="flex min-h-11 items-center text-body text-navy underline">
      Have a code?
    </button>
  );

  const terms = (
    <p className="mt-4 text-center text-caption text-stone">
      By placing this order you agree to our{" "}
      <Link href="/pages/terms" className="underline hover:text-navy">
        Terms
      </Link>{" "}
      and{" "}
      <Link href="/pages/returns" className="underline hover:text-navy">
        Return policy
      </Link>
      .
    </p>
  );

  const orderLabel = submitting ? "Placing your order..." : paymentMethod === "cod" ? CTA.order : "Place order";

  // The checkout page. A phone sees, top to bottom: the folded order summary (its total always in sight), the form, the code
  // link and the order button, with the same total and "Confirm order" in a 64 px bar fixed to the bottom. From 640 px the
  // summary is a card, and from 1024 px it sits beside the form.
  if (!embedded) {
    return (
      <div className="mx-auto max-w-6xl px-4 pb-10 pt-4 sm:px-6 sm:pt-8">
        <h1 className="font-serif text-[1.5rem] leading-7 text-charcoal sm:text-h1">Checkout</h1>

        <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-x-10">
          <div className="rounded-btn border border-linen sm:hidden">
            <button
              type="button"
              onClick={() => setSummaryOpen((open) => !open)}
              aria-expanded={summaryOpen}
              aria-controls={`${uid}-summary`}
              className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left"
            >
              <span className="flex min-w-0 items-center gap-2 text-body font-medium text-charcoal">
                <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className={`h-4 w-4 shrink-0 transition-transform ${summaryOpen ? "rotate-180" : ""}`}>
                  <path d="m6 9 6 6 6-6" />
                </svg>
                <span className="truncate">Order summary ({itemsLabel(itemCount)})</span>
              </span>
              <span data-checkout-total className="shrink-0 text-right leading-tight">
                <span className="block text-body font-semibold text-charcoal">{formatPrice(total)}</span>
                {totalCaption(deliveryFee) && <span className="block text-caption text-stone">{totalCaption(deliveryFee)}</span>}
              </span>
            </button>
            {summaryOpen && (
              <div id={`${uid}-summary`} className="border-t border-linen px-4 pb-4 pt-4">
                {summaryBody}
              </div>
            )}
          </div>

          <div className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">{checkoutForm}</div>

          <section data-clarity-mask="true" className="hidden rounded-btn border border-linen p-6 sm:block lg:col-start-2 lg:row-start-1 lg:rounded-b-none lg:border-b-0 lg:pb-0">
            <h2 className="font-serif text-charcoal text-h2">Order summary</h2>
            <div className="mt-4">{summaryBody}</div>
          </section>

          <div className="rounded-btn border border-linen p-4 sm:p-6 lg:col-start-2 lg:row-start-2 lg:self-start lg:rounded-t-none lg:border-t-0 lg:pt-4">
            <div>{couponBlock}</div>
            <button
              type="submit"
              form="checkout-form"
              disabled={submitting || !guard.ready}
              className="mt-4 min-h-[3.25rem] w-full scroll-mb-[calc(var(--cookie-top,0px)+1rem)] rounded-btn bg-burgundy px-4 py-3 text-button text-ivory transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {orderLabel}
            </button>
            {paymentMethod === "cod" && <p className="mt-3 text-center text-caption text-stone">Cash on delivery: pay when your order arrives.</p>}
            {terms}
          </div>
        </div>

        {phone && (
          <div
            data-bottom-bar
            className="fixed inset-x-0 bottom-0 z-30 flex h-[calc(4rem+env(safe-area-inset-bottom))] items-center justify-between gap-3 border-t border-linen bg-ivory px-4 pb-[env(safe-area-inset-bottom)]"
          >
            <p className="min-w-0 leading-tight">
              <span className="block text-caption text-stone">Total{deliveryFee === null ? " + delivery" : ""}</span>
              <span className="block text-body font-semibold text-charcoal">{formatPrice(total)}</span>
            </p>
            <button
              type="submit"
              form="checkout-form"
              disabled={submitting || !guard.ready}
              className="h-11 shrink-0 rounded-btn bg-navy px-6 text-button text-ivory transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Placing..." : "Confirm order"}
            </button>
          </div>
        )}
      </div>
    );
  }

  // The same checkout inside a landing page: stacked, quantities editable, a bar of its own on a phone.
  return (
    <div>
      <div>
        <h2 className="font-serif text-charcoal text-h2">{heading || "Your order"}</h2>
        {intro && <p className="mt-2 text-body text-stone">{intro}</p>}
      </div>

      <div className="mt-6 flex flex-col gap-8">
        {checkoutForm}

        <aside className="w-full" data-clarity-mask="true">
          <div className="rounded-btn border border-linen p-6">
            <h2 className="font-serif text-charcoal text-h2">Order summary</h2>
            <div className="mt-4">{summaryBody}</div>
            <div className="mt-6">{couponBlock}</div>

            <div
              data-bottom-bar
              className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 border-t border-linen bg-ivory p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:static lg:z-auto lg:mt-6 lg:border-0 lg:bg-transparent lg:p-0"
            >
              <span className="shrink-0 text-body font-semibold text-charcoal lg:hidden">{formatPrice(total)}</span>
              <button
                type="submit"
                form="checkout-form"
                onClick={handleStickyOrder}
                disabled={submitting || !guard.ready}
                className="w-full flex-1 scroll-mb-[calc(var(--cookie-top,0px)+1rem)] rounded-btn bg-burgundy px-4 py-4 text-button text-ivory transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {orderLabel}
              </button>
            </div>

            {terms}
          </div>
        </aside>
      </div>
    </div>
  );
}
