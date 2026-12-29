"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CARRIERS, isValidTrackingNumber, normalizeTrackingNumber, resolveTrackingCarrier } from "@/lib/tracking";

type Order = {
  id: string;
  paymentIntent: string | null;
  createdAt: number;
  productName: string;
  giftWrap: boolean;
  giftNote: string;
  amount: number;
  currency: string;
  customerName: string;
  customerEmail: string;
  address: { line1: string; line2: string; city: string; postal_code: string; country: string } | null;
  trackingNumber: string | null;
  trackingSentAt: string | null;
  trackingCarrier: string | null;
  reviewRequestedAt: string | null;
  refundedAmount: number;
};

const COUNTRY_FLAG: Record<string, string> = {
  FR:"🇫🇷",GB:"🇬🇧",DE:"🇩🇪",IT:"🇮🇹",ES:"🇪🇸",NL:"🇳🇱",PT:"🇵🇹",BE:"🇧🇪",PL:"🇵🇱",SE:"🇸🇪",
  NO:"🇳🇴",DK:"🇩🇰",FI:"🇫🇮",IE:"🇮🇪",AT:"🇦🇹",CH:"🇨🇭",US:"🇺🇸",CA:"🇨🇦",AU:"🇦🇺",BR:"🇧🇷",
};

export default function OrdersPage() {
  const [orders, setOrders]           = useState<Order[]>([]);
  const [loading, setLoading]         = useState(true);
  const [tracking, setTracking]       = useState<Record<string, string>>({});
  const [carrier, setCarrier]         = useState<Record<string, string>>({});
  const [sending, setSending]         = useState<Record<string, boolean>>({});
  const [sent, setSent]               = useState<Record<string, boolean>>({});
  const [error, setError]             = useState<Record<string, string>>({});
  const [reviewSending, setReviewSending] = useState<Record<string, boolean>>({});
  const [reviewSent, setReviewSent]       = useState<Record<string, boolean>>({});
  const [reviewError, setReviewError]     = useState<Record<string, string>>({});
  const [refundOpen, setRefundOpen]       = useState<Record<string, boolean>>({});
  const [refundAmount, setRefundAmount]   = useState<Record<string, string>>({});
  const [refunding, setRefunding]         = useState<Record<string, boolean>>({});
  const [refundMsg, setRefundMsg]         = useState<Record<string, string>>({});
  const [refundError, setRefundError]     = useState<Record<string, string>>({});
  const [nextCursor, setNextCursor]   = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const router = useRouter();

  useEffect(() => {
    fetch("/api/admin/orders")
      .then(r => r.json())
      .then(d => { setOrders(d.orders ?? []); setNextCursor(d.nextCursor ?? null); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  async function loadOlder() {
    if (!nextCursor) return;
    setLoadingMore(true);
    try {
      const d = await fetch(`/api/admin/orders?after=${encodeURIComponent(nextCursor)}`).then(r => r.json());
      setOrders(prev => [...prev, ...(d.orders ?? [])]);
      setNextCursor(d.nextCursor ?? null);
    } catch {}
    setLoadingMore(false);
  }

  async function sendTracking(orderId: string, existingNumber: string | null, existingCarrier: string | null) {
    const num = normalizeTrackingNumber(tracking[orderId] ?? existingNumber ?? "");
    const car = resolveTrackingCarrier(carrier[orderId] ?? existingCarrier, num);
    if (!isValidTrackingNumber(num)) { setError(p => ({ ...p, [orderId]: "Enter a valid tracking number." })); return; }
    setSending(p => ({ ...p, [orderId]: true }));
    setError(p => ({ ...p, [orderId]: "" }));
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: orderId, trackingNumber: num, carrier: car }),
      });
      if (!res.ok) {
        const d = await res.json();
        setError(p => ({ ...p, [orderId]: d.error ?? "Failed" }));
      } else {
        setSent(p => ({ ...p, [orderId]: true }));
        setTracking(p => ({ ...p, [orderId]: num }));
        setOrders(prev => prev.map(o => o.id === orderId ? { ...o, trackingNumber: num, trackingSentAt: new Date().toISOString(), trackingCarrier: car } : o));
      }
    } catch {
      setError(p => ({ ...p, [orderId]: "Network error" }));
    } finally {
      setSending(p => ({ ...p, [orderId]: false }));
    }
  }

  async function requestReview(orderId: string) {
    setReviewSending(p => ({ ...p, [orderId]: true }));
    setReviewError(p => ({ ...p, [orderId]: "" }));
    try {
      const res = await fetch("/api/admin/request-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: orderId }),
      });
      if (!res.ok) {
        const d = await res.json();
        setReviewError(p => ({ ...p, [orderId]: d.error ?? "Failed" }));
      } else {
        setReviewSent(p => ({ ...p, [orderId]: true }));
        setOrders(prev => prev.map(o => o.id === orderId ? { ...o, reviewRequestedAt: new Date().toISOString() } : o));
      }
    } catch {
      setReviewError(p => ({ ...p, [orderId]: "Network error" }));
    } finally {
      setReviewSending(p => ({ ...p, [orderId]: false }));
    }
  }

  // amount undefined = full refund of what is left. Asks for confirmation first (money moves, buyer is emailed).
  async function refundOrder(order: Order, amount?: number) {
    const left = Math.round((order.amount - order.refundedAmount) * 100) / 100;
    const value = amount ?? left;
    if (!(value > 0) || value > left) {
      setRefundError(p => ({ ...p, [order.id]: `Enter an amount between 0.01 and ${left.toFixed(2)}` }));
      return;
    }
    if (!window.confirm(`Refund ${order.currency} ${value.toFixed(2)} to ${order.customerName}?\n\nStripe refunds the card now and a confirmation email goes to ${order.customerEmail}. This can't be undone.`)) return;
    setRefunding(p => ({ ...p, [order.id]: true }));
    setRefundError(p => ({ ...p, [order.id]: "" }));
    setRefundMsg(p => ({ ...p, [order.id]: "" }));
    try {
      const res = await fetch("/api/admin/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: order.id, ...(amount !== undefined ? { amount } : {}) }),
      });
      const d = await res.json();
      if (!res.ok) {
        setRefundError(p => ({ ...p, [order.id]: d.error ?? "Failed" }));
      } else {
        setRefundMsg(p => ({
          ...p,
          [order.id]: d.emailSent
            ? `✓ Refunded ${order.currency} ${d.refunded.toFixed(2)} · confirmation email sent`
            : `✓ Refunded ${order.currency} ${d.refunded.toFixed(2)} · EMAIL NOT SENT (${d.emailError ?? "unknown"}), tell the buyer yourself`,
        }));
        setRefundOpen(p => ({ ...p, [order.id]: false }));
        setRefundAmount(p => ({ ...p, [order.id]: "" }));
        setOrders(prev => prev.map(o => o.id === order.id ? { ...o, refundedAmount: d.totalRefunded } : o));
      }
    } catch {
      setRefundError(p => ({ ...p, [order.id]: "Network error — check Stripe before retrying" }));
    } finally {
      setRefunding(p => ({ ...p, [order.id]: false }));
    }
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--admin-bg)" }}>
      <div className="p-6 md:p-10 max-w-5xl mx-auto">
        <div className="mb-8 flex items-center gap-4">
          <button
            onClick={() => router.push("/admin/dashboard")}
            aria-label="Back to dashboard"
            style={{ fontSize: "1.1rem", color: "var(--admin-muted)", background: "none", border: "none", cursor: "pointer", lineHeight: 1, padding: "0.25rem" }}
          >
            ←
          </button>
          <div>
            <p style={{ fontSize: "0.55rem", letterSpacing: "0.3em", textTransform: "uppercase", color: "#A0622A", marginBottom: "0.25rem" }}>Admin</p>
            <h1 style={{ fontSize: "1.5rem", fontWeight: 300, letterSpacing: "0.02em", color: "var(--admin-text)" }}>Orders</h1>
          </div>
        </div>

        {loading ? (
          <p style={{ fontSize: "0.7rem", letterSpacing: "0.02em", color: "var(--admin-muted)" }}>Loading orders…</p>
        ) : orders.length === 0 ? (
          <p style={{ fontSize: "0.7rem", letterSpacing: "0.02em", color: "var(--admin-muted)" }}>No orders found.</p>
        ) : (
          <div className="flex flex-col gap-4">
            {orders.map(order => {
              const date = new Date(order.createdAt * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
              const flag = order.address ? (COUNTRY_FLAG[order.address.country] ?? "🌍") : "—";
              const shipped = !!(order.trackingNumber || sent[order.id]);
              const currentTracking = tracking[order.id] ?? order.trackingNumber ?? "";
              const currentCarrier = resolveTrackingCarrier(carrier[order.id] ?? order.trackingCarrier, currentTracking);
              const refundLeft = Math.round((order.amount - order.refundedAmount) * 100) / 100;
              const fullyRefunded = refundLeft <= 0;

              return (
                <div
                  key={order.id}
                  className="p-5"
                  style={{
                    border: `1px solid ${shipped ? "#A0622A4d" : "var(--admin-border)"}`,
                    background: shipped ? "#A0622A0d" : "var(--admin-surface)",
                  }}
                >
                  <div className="flex flex-col md:flex-row md:items-start gap-4">

                    {/* Order info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-2">
                        <span className="text-xl">{flag}</span>
                        <div>
                          <p style={{ fontSize: "0.8rem", fontWeight: 500, color: "var(--admin-text)" }}>{order.customerName}</p>
                          <p style={{ fontSize: "0.65rem", color: "var(--admin-muted)" }}>{order.customerEmail}</p>
                        </div>
                        <span
                          className="ml-auto px-2 py-1"
                          style={{
                            fontSize: "0.55rem", letterSpacing: "0.15em", textTransform: "uppercase",
                            background: shipped ? "#A0622A1a" : "var(--admin-surface2)",
                            color: shipped ? "#A0622A" : "var(--admin-muted)",
                          }}
                        >
                          {shipped ? "Tracking ready" : "Pending"}
                        </span>
                      </div>

                      <p style={{ fontSize: "0.75rem", color: "var(--admin-text)", marginBottom: "0.25rem" }} className="truncate">{order.productName}</p>
                      <p style={{ fontSize: "0.65rem", color: "var(--admin-muted)", marginBottom: "0.5rem" }}>
                        {date} · {order.currency} {order.amount.toFixed(2)}
                        {order.refundedAmount > 0 && (
                          <span style={{ color: "#f87171", marginLeft: "0.5rem", fontWeight: 600 }}>
                            · {fullyRefunded ? "Fully refunded" : `Refunded ${order.currency} ${order.refundedAmount.toFixed(2)}`}
                          </span>
                        )}
                      </p>

                      {order.giftWrap && (
                        <div style={{ background: "#FBF2EC", border: "1px solid #E8B4A8", padding: "0.5rem 0.75rem", marginBottom: "0.5rem" }}>
                          <p style={{ fontSize: "0.65rem", fontWeight: 700, color: "#A0622A", marginBottom: order.giftNote ? "0.2rem" : 0 }}>🎁 Gift wrap requested</p>
                          {order.giftNote && (
                            <p style={{ fontSize: "0.65rem", color: "var(--admin-text)", whiteSpace: "pre-wrap" }}>&quot;{order.giftNote}&quot;</p>
                          )}
                        </div>
                      )}

                      {order.address && (
                        <p style={{ fontSize: "0.65rem", color: "var(--admin-muted)", lineHeight: 1.6 }}>
                          {[order.address.line1, order.address.line2, order.address.city, order.address.postal_code, order.address.country].filter(Boolean).join(", ")}
                        </p>
                      )}

                      {shipped && order.trackingNumber && (
                        <p style={{ fontSize: "0.65rem", color: "#A0622A", marginTop: "0.5rem", letterSpacing: "0.02em" }}>
                          Tracking sent: <strong>{order.trackingNumber}</strong>
                          {" "}({CARRIERS.find(c => c.id === order.trackingCarrier)?.label ?? "Auto-detect (17track)"})
                          {order.trackingSentAt && ` · ${new Date(order.trackingSentAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
                        </p>
                      )}
                    </div>

                    {/* Tracking input — stays editable after shipping so mistakes can be corrected and resent */}
                    <div className="flex flex-col gap-2 md:w-64 flex-shrink-0">
                      <input
                        type="text"
                        placeholder="Tracking number"
                        value={currentTracking}
                        onChange={e => { setTracking(p => ({ ...p, [order.id]: e.target.value })); setSent(p => ({ ...p, [order.id]: false })); }}
                        className="w-full px-3 py-2 transition-colors"
                        style={{
                          border: "1px solid var(--admin-border2)",
                          background: "var(--admin-surface)",
                          fontSize: "0.7rem",
                          letterSpacing: "0.05em",
                          color: "var(--admin-text)",
                        }}
                      />
                      <select
                        value={currentCarrier}
                        onChange={e => { setCarrier(p => ({ ...p, [order.id]: e.target.value })); setSent(p => ({ ...p, [order.id]: false })); }}
                        className="w-full px-3 py-2 transition-colors"
                        style={{
                          border: "1px solid var(--admin-border2)",
                          background: "var(--admin-surface)",
                          fontSize: "0.65rem",
                          letterSpacing: "0.03em",
                          color: "var(--admin-text)",
                        }}
                      >
                        {CARRIERS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                      </select>
                      <button
                        onClick={() => sendTracking(order.id, order.trackingNumber, order.trackingCarrier)}
                        disabled={sending[order.id] || !isValidTrackingNumber(currentTracking)}
                        className="w-full py-2 transition-colors disabled:opacity-40"
                        style={{
                          background: "#A0622A",
                          color: "#FDF9F7",
                          fontSize: "0.58rem",
                          letterSpacing: "0.22em",
                          textTransform: "uppercase",
                          border: "none",
                          cursor: sending[order.id] || !isValidTrackingNumber(currentTracking) ? "default" : "pointer",
                        }}
                      >
                        {sending[order.id] ? "Sending…" : shipped ? "Resend Tracking Email" : "Send Tracking Email"}
                      </button>
                      {sent[order.id] && (
                        <p style={{ fontSize: "0.6rem", color: "#A0622A", letterSpacing: "0.02em" }}>✓ Tracking email accepted by email provider</p>
                      )}
                      {error[order.id] && (
                        <p style={{ fontSize: "0.6rem", color: "#f87171", letterSpacing: "0.02em" }}>{error[order.id]}</p>
                      )}

                      <button
                        onClick={() => requestReview(order.id)}
                        disabled={reviewSending[order.id]}
                        className="w-full py-2 mt-1 transition-colors disabled:opacity-40"
                        style={{
                          background: "none",
                          color: "var(--admin-muted)",
                          fontSize: "0.58rem",
                          letterSpacing: "0.15em",
                          textTransform: "uppercase",
                          border: "1px solid var(--admin-border2)",
                          cursor: reviewSending[order.id] ? "default" : "pointer",
                        }}
                      >
                        {reviewSending[order.id]
                          ? "Sending…"
                          : order.reviewRequestedAt
                          ? "Resend Review Request"
                          : "Send Review Request"}
                      </button>
                      {(reviewSent[order.id] || order.reviewRequestedAt) && (
                        <p style={{ fontSize: "0.6rem", color: "var(--admin-muted)", letterSpacing: "0.02em" }}>
                          ✓ Review requested{order.reviewRequestedAt && ` · ${new Date(order.reviewRequestedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
                        </p>
                      )}
                      {reviewError[order.id] && (
                        <p style={{ fontSize: "0.6rem", color: "#f87171", letterSpacing: "0.02em" }}>{reviewError[order.id]}</p>
                      )}

                      {/* Refund — one click opens it, then Full or a typed amount. Stripe refunds, buyer is emailed. */}
                      {!fullyRefunded && (
                        <button
                          onClick={() => setRefundOpen(p => ({ ...p, [order.id]: !p[order.id] }))}
                          className="w-full py-2 mt-1 transition-colors"
                          style={{
                            background: "none",
                            color: "#f87171",
                            fontSize: "0.58rem",
                            letterSpacing: "0.15em",
                            textTransform: "uppercase",
                            border: "1px solid #f8717166",
                            cursor: "pointer",
                          }}
                        >
                          {refundOpen[order.id] ? "Cancel refund" : order.refundedAmount > 0 ? "Refund more" : "Refund"}
                        </button>
                      )}
                      {refundOpen[order.id] && !fullyRefunded && (
                        <div className="flex flex-col gap-2 p-3" style={{ border: "1px solid #f8717166", background: "var(--admin-surface2)" }}>
                          <button
                            onClick={() => refundOrder(order)}
                            disabled={refunding[order.id]}
                            className="w-full py-2 disabled:opacity-40"
                            style={{ background: "#f87171", color: "#fff", fontSize: "0.58rem", letterSpacing: "0.15em", textTransform: "uppercase", border: "none", cursor: refunding[order.id] ? "default" : "pointer" }}
                          >
                            {refunding[order.id] ? "Refunding…" : `Full refund · ${order.currency} ${refundLeft.toFixed(2)}`}
                          </button>
                          <div className="flex gap-2">
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0.01"
                              max={refundLeft}
                              step="0.01"
                              placeholder="Amount"
                              value={refundAmount[order.id] ?? ""}
                              onChange={e => setRefundAmount(p => ({ ...p, [order.id]: e.target.value }))}
                              className="w-full px-3 py-2"
                              style={{ border: "1px solid var(--admin-border2)", background: "var(--admin-surface)", fontSize: "0.7rem", color: "var(--admin-text)" }}
                            />
                            <button
                              onClick={() => refundOrder(order, Number(refundAmount[order.id]))}
                              disabled={refunding[order.id] || !(Number(refundAmount[order.id]) > 0)}
                              className="px-3 py-2 disabled:opacity-40 flex-shrink-0"
                              style={{ background: "none", color: "#f87171", fontSize: "0.58rem", letterSpacing: "0.12em", textTransform: "uppercase", border: "1px solid #f87171", cursor: "pointer" }}
                            >
                              Refund
                            </button>
                          </div>
                        </div>
                      )}
                      {refundMsg[order.id] && (
                        <p style={{ fontSize: "0.6rem", color: "#A0622A", letterSpacing: "0.02em" }}>{refundMsg[order.id]}</p>
                      )}
                      {refundError[order.id] && (
                        <p style={{ fontSize: "0.6rem", color: "#f87171", letterSpacing: "0.02em" }}>{refundError[order.id]}</p>
                      )}
                    </div>

                  </div>
                </div>
              );
            })}
            {nextCursor && (
              <button
                onClick={loadOlder}
                disabled={loadingMore}
                style={{ alignSelf: "center", fontSize: "0.65rem", letterSpacing: "0.15em", textTransform: "uppercase", color: "#A0622A", background: "none", border: "1px solid #A0622A", padding: "0.75rem 1.5rem", minHeight: "44px", cursor: loadingMore ? "default" : "pointer", opacity: loadingMore ? 0.6 : 1 }}
              >
                {loadingMore ? "Loading…" : "Load older orders"}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
