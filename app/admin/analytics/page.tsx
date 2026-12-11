"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";

/* ───────────────────────── types ───────────────────────── */

const PERIODS = [
  { key: "today",     label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "7d",        label: "7D" },
  { key: "30d",       label: "30D" },
  { key: "90d",       label: "90D" },
  { key: "all",       label: "All" },
] as const;
type PeriodKey = (typeof PERIODS)[number]["key"];

type Order = {
  id: string; productName: string; amount: number; refunded: number; refundStatus: "none" | "partial" | "full";
  currency: string; customerEmail: string; customerName: string; country: string; createdAt: number;
  paymentIntent: string | null; source: string | null; medium: string | null; channel: string | null; landingPage: string | null;
};

type GA4Data = {
  sessions: number; users: number; engagementRate: number; newUsers: number;
  prev: { sessions: number; users: number; engagementRate: number; newUsers: number } | null;
  funnel: { sessions: number; viewItem: number; addToCart: number; beginCheckout: number; purchase: number };
  channels:  { channel: string; sessions: number }[];
  sources:   { source: string; medium: string; sessions: number }[];
  devices:   { device: string; sessions: number }[];
  countries: { country: string; sessions: number }[];
  topPages:  { path: string; views: number }[];
  addToCartProducts: { name: string; count: number }[];
  totalAddToCarts: number;
};

type AnalyticsData = {
  period: string; periodLabel: string; chartUnit: "hour" | "day" | "week";
  revenue: number; grossRevenue: number; refunded: number; refundRate: number;
  refundedOrders: number; fullyRefundedOrders: number; refundsIssued: number; refundsIssuedCount: number;
  orderCount: number; keptOrders: number; aov: number; uniqueCustomers: number;
  previous: { revenue: number; gross: number; refunded: number; orderCount: number; aov: number; uniqueCustomers: number } | null;
  fetchedAt: number;
  chartData: Record<string, number>; chartRefunds: Record<string, number>; chartOrders: Record<string, number>;
  recentOrders: Order[];
  topProducts: { name: string; count: number; revenue: number; refunded: number }[];
  topCountries: { country: string; count: number }[];
  ga4: GA4Data | null; ga4Ready: boolean; ga4Error?: string | null;
  gsc?: {
    site: string; clicks: number; impressions: number; ctr: number; position: number;
    queries: { query: string; clicks: number; impressions: number; position: number }[];
    pages: { path: string; clicks: number; impressions: number }[];
    blogPagesSeen: number; blogImpressions: number;
  } | null;
  gscError?: string | null;
  likedProducts: { name: string; count: number }[]; totalLikes: number;
};

/* ───────────────────────── helpers ───────────────────────── */

const GOLD = "#A0622A";
const BLUSH = "#E8B4A8";
const SAGE = "#6B8E6B";
const RED = "#C0463A";

const money = (n: number, cur = "EUR", digits = 2) =>
  new Intl.NumberFormat("en-IE", { style: "currency", currency: cur, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
const compact = (n: number) => new Intl.NumberFormat("en-IE", { notation: "compact", maximumFractionDigits: 1 }).format(n);
const pct = (n: number, d = 1) => `${(n * 100).toFixed(d)}%`;

function timeAgo(ts: number) {
  const d = Math.max(0, Math.floor(Date.now() / 1000) - ts);
  if (d < 60) return `${d}s ago`;
  if (d < 3600) return `${Math.floor(d / 60)}m ago`;
  if (d < 86400) return `${Math.floor(d / 3600)}h ago`;
  return new Date(ts * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** % change vs previous; null when there is nothing to compare to. */
function delta(cur: number, prev: number | undefined | null): number | null {
  if (prev === undefined || prev === null) return null;
  if (prev === 0) return cur === 0 ? 0 : null;
  return (cur - prev) / prev;
}

function toCsv(rows: (string | number)[][]) {
  return rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
}

/* ───────────────────────── styles ───────────────────────── */

const CSS = `
.an { --card: var(--admin-surface); --line: var(--admin-border); --ink: var(--admin-text); --mute: var(--admin-muted);
  --gold: ${GOLD}; --blush: ${BLUSH}; --sage: ${SAGE}; --red: ${RED};
  min-height: 100vh; background: var(--admin-bg); color: var(--ink);
  font-family: var(--font-josefin), system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
.an *, .an *::before, .an *::after { box-sizing: border-box; }
.an h1, .an h2, .an .serif { font-family: var(--font-cormorant), Georgia, serif; font-weight: 500; letter-spacing: -0.01em; }
.an .num { font-variant-numeric: tabular-nums; }
.an-top { position: sticky; top: 0; z-index: 30; backdrop-filter: saturate(1.4) blur(14px); -webkit-backdrop-filter: saturate(1.4) blur(14px);
  background: color-mix(in srgb, var(--admin-bg) 78%, transparent); border-bottom: 1px solid var(--line); }
.an-top-in { max-width: 1240px; margin: 0 auto; padding: 0.85rem 1.5rem; display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; }
.an-wrap { max-width: 1240px; margin: 0 auto; padding: 1.5rem 1.5rem 5rem; display: grid; gap: 1.1rem; }
.an-card { background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 1.25rem 1.35rem; min-width: 0;
  box-shadow: 0 1px 0 rgba(0,0,0,0.02), 0 8px 24px -18px rgba(44,34,32,0.25); }
.an-eyebrow { font-size: 0.62rem; letter-spacing: 0.18em; text-transform: uppercase; color: var(--mute); margin: 0; }
.an-h { display: flex; align-items: baseline; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.9rem; }
.an-h h2 { font-size: 1.25rem; margin: 0; }
.an-sub { font-size: 0.68rem; color: var(--mute); }
.an-seg { display: inline-flex; padding: 3px; gap: 2px; border: 1px solid var(--line); border-radius: 999px; background: var(--card); }
.an-seg button { border: 0; background: transparent; color: var(--mute); font: inherit; font-size: 0.72rem; letter-spacing: 0.06em;
  padding: 0.4rem 0.8rem; border-radius: 999px; cursor: pointer; transition: background .15s, color .15s; min-height: 32px; }
.an-seg button:hover { color: var(--ink); }
.an-seg button[aria-pressed="true"] { background: var(--gold); color: #fff; font-weight: 600; }
.an-btn { border: 1px solid var(--line); background: var(--card); color: var(--ink); font: inherit; font-size: 0.72rem; padding: 0.45rem 0.85rem;
  border-radius: 999px; cursor: pointer; min-height: 34px; transition: border-color .15s, transform .1s; }
.an-btn:hover { border-color: var(--gold); }
.an-btn:active { transform: scale(0.97); }
.an-btn:focus-visible, .an-seg button:focus-visible, .an-tab:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
.an-grid-hero { display: grid; gap: 1.1rem; grid-template-columns: 1.55fr 1fr; }
.an-grid-4 { display: grid; gap: 1.1rem; grid-template-columns: repeat(4, 1fr); }
.an-grid-2 { display: grid; gap: 1.1rem; grid-template-columns: 1fr 1fr; }
.an-grid-3 { display: grid; gap: 1.1rem; grid-template-columns: repeat(3, 1fr); }
@media (max-width: 980px) { .an-grid-hero, .an-grid-2, .an-grid-3 { grid-template-columns: 1fr; } .an-grid-4 { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: 520px) { .an-wrap { padding: 1rem 0.9rem 5rem; } .an-top-in { padding: 0.7rem 0.9rem; } .an-grid-4 { grid-template-columns: 1fr 1fr; gap: 0.7rem; } .an-card { padding: 1rem; } }
.an-hero-num { font-family: var(--font-cormorant), Georgia, serif; font-weight: 400; font-size: clamp(2.6rem, 6vw, 4rem); line-height: 1; letter-spacing: -0.02em; margin: 0.35rem 0 0; }
.an-kpi-num { font-family: var(--font-cormorant), Georgia, serif; font-weight: 500; font-size: 2rem; line-height: 1.05; margin: 0.3rem 0 0; }
.an-chip { display: inline-flex; align-items: center; gap: 3px; font-size: 0.66rem; font-weight: 600; padding: 2px 8px; border-radius: 999px; white-space: nowrap; }
.an-chip.up { color: #2f7a46; background: rgba(47,122,70,0.12); }
.an-chip.down { color: var(--red); background: rgba(192,70,58,0.12); }
.an-chip.flat { color: var(--mute); background: color-mix(in srgb, var(--mute) 14%, transparent); }
.an-break { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.6rem; margin-top: 1.15rem; padding-top: 1rem; border-top: 1px dashed var(--line); }
.an-break b { display: block; font-size: 1.05rem; font-weight: 600; margin-top: 2px; }
.an-row { display: grid; gap: 0.35rem; }
.an-row-top { display: flex; justify-content: space-between; gap: 0.6rem; font-size: 0.78rem; }
.an-row-top span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.an-row-top span:last-child { color: var(--mute); white-space: nowrap; }
.an-bar { height: 6px; border-radius: 999px; background: color-mix(in srgb, var(--line) 70%, transparent); overflow: hidden; }
.an-bar > i { display: block; width: 100%; height: 100%; border-radius: 999px; transform-origin: left; transition: transform .6s cubic-bezier(.2,.8,.2,1); }
.an-list { display: grid; gap: 0.95rem; }
.an-tabs { display: inline-flex; gap: 1rem; border-bottom: 1px solid var(--line); margin-bottom: 1rem; width: 100%; }
.an-tab { border: 0; background: none; font: inherit; font-size: 0.74rem; letter-spacing: 0.04em; color: var(--mute); padding: 0.35rem 0 0.6rem; cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; }
.an-tab[aria-selected="true"] { color: var(--ink); border-bottom-color: var(--gold); font-weight: 600; }
.an-table-wrap { overflow-x: auto; margin: 0 -0.35rem; }
.an-table { width: 100%; border-collapse: collapse; min-width: 720px; }
.an-table th { text-align: left; font-size: 0.58rem; letter-spacing: 0.16em; text-transform: uppercase; color: var(--mute); font-weight: 500; padding: 0.5rem 0.6rem; border-bottom: 1px solid var(--line); }
.an-table td { padding: 0.8rem 0.6rem; font-size: 0.76rem; border-bottom: 1px solid color-mix(in srgb, var(--line) 60%, transparent); vertical-align: middle; }
.an-table tr:last-child td { border-bottom: 0; }
.an-badge { font-size: 0.6rem; letter-spacing: 0.08em; text-transform: uppercase; font-weight: 600; padding: 2px 8px; border-radius: 999px; white-space: nowrap; }
.an-badge.full { background: rgba(192,70,58,0.13); color: var(--red); }
.an-badge.partial { background: rgba(224,160,40,0.18); color: #9a6a00; }
.an-badge.ok { background: rgba(47,122,70,0.12); color: #2f7a46; }
.an-skel { border-radius: 16px; background: linear-gradient(100deg, var(--card) 30%, color-mix(in srgb, var(--line) 55%, var(--card)) 50%, var(--card) 70%); background-size: 200% 100%; border: 1px solid var(--line); animation: an-sh 1.3s linear infinite; }
@keyframes an-sh { to { background-position: -200% 0; } }
.an-live { width: 7px; height: 7px; border-radius: 50%; background: #2f9e5a; display: inline-block; box-shadow: 0 0 0 0 rgba(47,158,90,.5); animation: an-pulse 2s infinite; }
@keyframes an-pulse { 70% { box-shadow: 0 0 0 7px rgba(47,158,90,0); } 100% { box-shadow: 0 0 0 0 rgba(47,158,90,0); } }
@keyframes an-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.an-wrap > * { animation: an-in .35s ease both; }
.an-wrap > *:nth-child(2) { animation-delay: .04s; } .an-wrap > *:nth-child(3) { animation-delay: .08s; } .an-wrap > *:nth-child(4) { animation-delay: .12s; }
@media (prefers-reduced-motion: reduce) { .an *, .an *::before, .an *::after { animation: none !important; transition: none !important; } }
.an-callout { border: 1px solid color-mix(in srgb, var(--gold) 35%, var(--line)); background: color-mix(in srgb, var(--gold) 6%, var(--card)); border-radius: 12px; padding: 0.8rem 1rem; font-size: 0.74rem; color: var(--mute); line-height: 1.6; }
`;

/* ───────────────────────── small components ───────────────────────── */

function Delta({ cur, prev, invert = false }: { cur: number; prev: number | undefined | null; invert?: boolean }) {
  const d = delta(cur, prev);
  if (d === null) return <span className="an-chip flat">new</span>;
  if (Math.abs(d) < 0.0005) return <span className="an-chip flat">0%</span>;
  const good = invert ? d < 0 : d > 0;
  return <span className={`an-chip ${good ? "up" : "down"}`}>{d > 0 ? "▲" : "▼"} {Math.abs(d * 100).toFixed(Math.abs(d) >= 1 ? 0 : 1)}%</span>;
}

function Bar({ value, max, color = GOLD }: { value: number; max: number; color?: string }) {
  const w = max > 0 ? Math.max(3, (value / max) * 100) : 0;
  return <div className="an-bar"><i style={{ transform: `scaleX(${w / 100})`, background: color }} /></div>;
}

function Rows({ items, color = GOLD, empty = "Nothing here yet." }: { items: { label: string; value: number; right?: string; title?: string }[]; color?: string; empty?: string }) {
  if (items.length === 0) return <p className="an-sub" style={{ margin: 0 }}>{empty}</p>;
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <div className="an-list">
      {items.map((i) => (
        <div className="an-row" key={i.label}>
          <div className="an-row-top"><span title={i.title ?? i.label}>{i.label}</span><span className="num">{i.right ?? i.value.toLocaleString()}</span></div>
          <Bar value={i.value} max={max} color={color} />
        </div>
      ))}
    </div>
  );
}

function Sparkline({ values, color = GOLD, height = 34 }: { values: number[]; color?: string; height?: number }) {
  if (values.length < 2 || values.every((v) => v === 0)) return <div style={{ height }} />;
  const w = 120, max = Math.max(...values, 1);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, height - 3 - (v / max) * (height - 8)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const id = `sp${color.replace("#", "")}`;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} width="100%" height={height} preserveAspectRatio="none" aria-hidden="true" style={{ display: "block", marginTop: 8 }}>
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".28" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <path d={`${line} L${w},${height} L0,${height} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Kpi({ label, value, cur, prev, series, color, note, invert }: {
  label: string; value: string; cur?: number; prev?: number | null; series?: number[]; color?: string; note?: string; invert?: boolean;
}) {
  return (
    <div className="an-card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <p className="an-eyebrow">{label}</p>
        {cur !== undefined && prev !== undefined && <Delta cur={cur} prev={prev} invert={invert} />}
      </div>
      <p className="an-kpi-num num">{value}</p>
      {note && <p className="an-sub" style={{ margin: "0.3rem 0 0" }}>{note}</p>}
      {series && <Sparkline values={series} color={color} />}
    </div>
  );
}

/** Interactive net-revenue area chart with refund markers and a hover tooltip. */
function RevenueChart({ net, refunds, orders }: { net: Record<string, number>; refunds: Record<string, number>; orders: Record<string, number> }) {
  const keys = Object.keys(net);
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const W = 800, H = 240, padL = 8, padR = 8, padT = 14, padB = 26;
  const max = Math.max(...keys.map((k) => net[k]), 1) * 1.12;
  const x = (i: number) => padL + (keys.length <= 1 ? 0 : (i / (keys.length - 1)) * (W - padL - padR));
  const y = (v: number) => padT + (1 - v / max) * (H - padT - padB);
  const pts = keys.map((k, i) => [x(i), y(net[k])] as const);
  // smooth curve (monotone-ish via Catmull-Rom → Bézier)
  const path = pts.map(([px, py], i) => {
    if (i === 0) return `M${px},${py}`;
    const [x0, y0] = pts[i - 1], [xm, ym] = pts[i - 2] ?? pts[i - 1], [xn, yn] = pts[i + 1] ?? pts[i];
    const c1x = x0 + (px - xm) / 6, c1y = y0 + (py - ym) / 6, c2x = px - (xn - x0) / 6, c2y = py - (yn - y0) / 6;
    const cy1 = Math.min(Math.max(c1y, padT), H - padB), cy2 = Math.min(Math.max(c2y, padT), H - padB);
    return `C${c1x},${cy1} ${c2x},${cy2} ${px},${py}`;
  }).join(" ");
  const area = `${path} L${x(keys.length - 1)},${H - padB} L${x(0)},${H - padB} Z`;
  const total = keys.reduce((a, k) => a + net[k], 0);
  const labelEvery = Math.max(1, Math.ceil(keys.length / 8));

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const r = ref.current?.getBoundingClientRect(); if (!r) return;
    const rel = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.min(keys.length - 1, Math.max(0, Math.round(((rel - padL) / (W - padL - padR)) * (keys.length - 1)))));
  }
  const hk = hover !== null ? keys[hover] : null;

  if (total === 0 && keys.every((k) => refunds[k] === 0)) {
    return <div style={{ height: H, display: "grid", placeItems: "center", color: "var(--admin-muted)", fontSize: "0.8rem" }}>No sales in this period yet.</div>;
  }
  return (
    <div style={{ position: "relative" }}>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", touchAction: "pan-y", overflow: "visible" }}
        onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img"
        aria-label={`Net revenue over time, ${money(total)} total`}>
        <defs><linearGradient id="rev-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={GOLD} stopOpacity=".32" /><stop offset="1" stopColor={GOLD} stopOpacity="0" /></linearGradient></defs>
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={y(max * t)} y2={y(max * t)} stroke="var(--admin-border)" strokeDasharray={t === 0 ? "" : "3 5"} />
            {t > 0 && <text x={W - padR} y={y(max * t) - 4} textAnchor="end" fontSize="10" fill="var(--admin-muted)">{money(max * t, "EUR", 0)}</text>}
          </g>
        ))}
        <path d={area} fill="url(#rev-fill)" />
        <path d={path} fill="none" stroke={GOLD} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        {keys.map((k, i) => refunds[k] > 0 && <circle key={`r${k}`} cx={x(i)} cy={H - padB - 5} r="4.5" fill={RED} stroke="var(--admin-surface)" strokeWidth="2"><title>{`Refunded ${money(refunds[k])}`}</title></circle>)}
        {keys.map((k, i) => (i % labelEvery === 0 || i === keys.length - 1) && (
          <text key={`l${k}`} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === keys.length - 1 ? "end" : "middle"} fontSize="10" fill="var(--admin-muted)">{k}</text>
        ))}
        {hover !== null && hk && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={padT} y2={H - padB} stroke={GOLD} strokeOpacity=".4" />
            <circle cx={x(hover)} cy={y(net[hk])} r="5" fill={GOLD} stroke="var(--admin-surface)" strokeWidth="2.5" />
          </g>
        )}
      </svg>
      {hover !== null && hk && (
        <div style={{
          position: "absolute", top: 0, left: `${(x(hover) / W) * 100}%`, transform: `translateX(${hover > keys.length * 0.7 ? "-105%" : "8px"})`,
          background: "var(--admin-surface)", border: "1px solid var(--admin-border)", borderRadius: 10, padding: "0.5rem 0.7rem",
          fontSize: "0.72rem", boxShadow: "0 8px 24px -8px rgba(0,0,0,.3)", pointerEvents: "none", whiteSpace: "nowrap", zIndex: 2,
        }}>
          <div style={{ color: "var(--admin-muted)", fontSize: "0.62rem", letterSpacing: "0.1em", textTransform: "uppercase" }}>{hk}</div>
          <div className="num" style={{ fontWeight: 600, fontSize: "0.9rem" }}>{money(net[hk])} <span style={{ fontWeight: 400, color: "var(--admin-muted)", fontSize: "0.68rem" }}>net</span></div>
          <div style={{ color: "var(--admin-muted)" }}>{orders[hk]} order{orders[hk] === 1 ? "" : "s"}{refunds[hk] > 0 && <span style={{ color: RED }}> · −{money(refunds[hk])} refunded</span>}</div>
        </div>
      )}
    </div>
  );
}

function Donut({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  if (total === 0) return null;
  const r = 38, c = 2 * Math.PI * r;
  const offsets = parts.map((_, i) => parts.slice(0, i).reduce((a, p) => a + (p.value / total) * c, 0));
  return (
    <svg viewBox="0 0 100 100" width="132" height="132" role="img" aria-label="Sessions by device" style={{ flex: "none" }}>
      <circle cx="50" cy="50" r={r} fill="none" stroke="var(--admin-border)" strokeWidth="12" />
      {parts.map((p, i) => {
        const len = (p.value / total) * c;
        return <circle key={p.label} cx="50" cy="50" r={r} fill="none" stroke={p.color} strokeWidth="12" strokeDasharray={`${Math.max(0, len - 1.5)} ${c}`} strokeDashoffset={-offsets[i]} transform="rotate(-90 50 50)" />;
      })}
      <text x="50" y="48" textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--admin-text)">{compact(total)}</text>
      <text x="50" y="60" textAnchor="middle" fontSize="6.5" fill="var(--admin-muted)" letterSpacing=".1em">SESSIONS</text>
    </svg>
  );
}

function Funnel({ f, orders }: { f: GA4Data["funnel"]; orders: number }) {
  const steps = [
    { label: "Visited", v: f.sessions || 0, note: "sessions" },
    { label: "Viewed a product", v: f.viewItem, note: "visitors" },
    { label: "Added to cart", v: f.addToCart, note: "visitors" },
    { label: "Started checkout", v: f.beginCheckout, note: "visitors" },
    { label: "Purchased", v: Math.max(f.purchase, orders), note: "paid orders (Stripe)" },
  ];
  const top = Math.max(steps[0].v, ...steps.map((s) => s.v), 1);
  return (
    <div style={{ display: "grid", gap: "0.65rem" }}>
      {steps.map((s, i) => {
        const prev = i === 0 ? null : steps[i - 1].v;
        const step = prev && prev > 0 ? s.v / prev : null;
        return (
          <div key={s.label} style={{ display: "grid", gridTemplateColumns: "minmax(110px, 150px) 1fr auto", alignItems: "center", gap: "0.8rem" }}>
            <span style={{ fontSize: "0.75rem" }}>{s.label}</span>
            <div style={{ position: "relative", height: 26, background: "color-mix(in srgb, var(--admin-border) 55%, transparent)", borderRadius: 8, overflow: "hidden" }}>
              <div style={{ width: "100%", height: "100%", borderRadius: 8, background: `linear-gradient(90deg, ${BLUSH}, ${GOLD})`, opacity: 1 - i * 0.1, transformOrigin: "left", transform: `scaleX(${Math.max(0.025, s.v / top)})`, transition: "transform .6s cubic-bezier(.2,.8,.2,1)" }} />
            </div>
            <span className="num" style={{ fontSize: "0.78rem", minWidth: 96, textAlign: "right" }}>
              <b>{s.v.toLocaleString()}</b>{step !== null && <span style={{ color: "var(--admin-muted)" }}> · {pct(Math.min(step, 1), 0)}</span>}
            </span>
          </div>
        );
      })}
      <p className="an-sub" style={{ margin: "0.25rem 0 0" }}>Percentages show how many carried on from the step above. Purchased uses real Stripe orders so it is never undercounted by cookie banners.</p>
    </div>
  );
}

/* ───────────────────────── bio links ───────────────────────── */

const SHORT_LINKS = [
  { key: "ig", label: "Instagram", path: "/ig" }, { key: "tiktok", label: "TikTok", path: "/tiktok" },
  { key: "yt", label: "YouTube", path: "/yt" }, { key: "pin", label: "Pinterest", path: "/pin" }, { key: "fb", label: "Facebook", path: "/fb" },
];

function ShortLinkClicks({ period, tick }: { period: PeriodKey; tick: number }) {
  const days = period === "today" ? 1 : period === "yesterday" ? 2 : period === "7d" ? 7 : period === "30d" ? 30 : 90;
  const [clicks, setClicks] = useState<Record<string, { total: number; byDay: Record<string, number> }> | null>(null);
  const [yday, setYday] = useState("");
  useEffect(() => {
    let live = true;
    fetch(`/api/admin/short-link-clicks?days=${days}`).then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && d?.clicks) { setYday(new Date(Date.now() - 86400000).toISOString().slice(0, 10)); setClicks(d.clicks); } }).catch(() => {});
    return () => { live = false; };
  }, [days, tick]);
  if (!clicks) return null;
  const items = SHORT_LINKS.map((l) => {
    const c = clicks[l.key];
    const n = !c ? 0 : period === "yesterday" ? c.byDay[yday] ?? 0 : c.total;
    return { label: l.label, value: n, right: `${n.toLocaleString()} clicks`, title: `bodystrands.com${l.path}` };
  }).sort((a, b) => b.value - a.value);
  const total = items.reduce((a, i) => a + i.value, 0);
  return (
    <div className="an-card">
      <div className="an-h"><h2>Bio link clicks</h2><span className="an-sub">{period === "all" ? "last 90 days" : "this period"} · {total.toLocaleString()} total · counted server-side</span></div>
      <Rows items={items} color={GOLD} />
    </div>
  );
}

/* ───────────────────────── page ───────────────────────── */

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState<PeriodKey>("30d");
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [tab, setTab] = useState<"products" | "countries" | "pages">("products");
  const [tab2, setTab2] = useState<"channels" | "sources">("channels");
  const router = useRouter();

  // Each request gets an id so a slow older response (e.g. the previous period) can never overwrite newer data.
  const reqId = useRef(0);
  const lastLoad = useRef(0);
  const load = useCallback((p: PeriodKey, silent = false, fresh = false) => {
    const id = ++reqId.current;
    if (!silent) setLoading(true);
    fetch(`/api/admin/analytics?period=${p}${fresh ? "&fresh=1" : ""}`, { cache: "no-store" })
      .then((r) => { if (r.status === 401) { router.push("/admin/login"); return null; } return r.json() as Promise<AnalyticsData & { error?: string }>; })
      .then((d) => {
        if (!d || id !== reqId.current) return;
        if ("error" in d && d.error) { if (!silent) setError(d.error); return; }
        setError(""); setData(d); setTick((t) => t + 1); lastLoad.current = Date.now();
      })
      // A failed background refresh keeps the numbers already on screen instead of flashing an error.
      .catch(() => { if (id === reqId.current && !silent) setError("Failed to load"); })
      .finally(() => { if (id === reqId.current) setLoading(false); });
  }, [router]);

  useEffect(() => { load(period, true); }, [load, period]);
  // Live: refresh quietly every 60s while the tab is visible, catch up the moment you come back to the tab,
  // and tick the "updated" clock every 10s.
  useEffect(() => {
    const a = setInterval(() => { if (document.visibilityState === "visible") load(period, true); }, 60000);
    const b = setInterval(() => setNow(Date.now()), 10000);
    const onVisible = () => { if (document.visibilityState === "visible" && Date.now() - lastLoad.current > 30000) load(period, true); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(a); clearInterval(b); document.removeEventListener("visibilitychange", onVisible); };
  }, [load, period]);

  const series = useMemo(() => {
    if (!data) return { net: [] as number[], orders: [] as number[] };
    return { net: Object.values(data.chartData), orders: Object.values(data.chartOrders) };
  }, [data]);

  function exportCsv() {
    if (!data) return;
    const rows: (string | number)[][] = [["Date", "Product", "Customer", "Country", "Gross", "Refunded", "Net", "Currency", "Source", "Medium", "Stripe session"]];
    for (const o of data.recentOrders) rows.push([new Date(o.createdAt * 1000).toISOString(), o.productName, o.customerEmail, o.country, o.amount.toFixed(2), o.refunded.toFixed(2), (o.amount - o.refunded).toFixed(2), o.currency, o.source ?? "", o.medium ?? "", o.id]);
    const blob = new Blob([toCsv(rows)], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `bodystrands-orders-${period}.csv`; a.click(); URL.revokeObjectURL(a.href);
  }

  const updatedAgo = data ? Math.max(0, Math.round((now - data.fetchedAt) / 1000)) : 0;
  const conv = data?.ga4 && data.ga4.sessions > 0 ? data.keptOrders / data.ga4.sessions : null;
  const prevConv = data?.ga4?.prev && data.previous && data.ga4.prev.sessions > 0 ? data.previous.orderCount / data.ga4.prev.sessions : null;

  return (
    <div className="an">
      <style>{CSS}</style>

      <header className="an-top">
        <div className="an-top-in">
          <button className="an-btn" onClick={() => router.push("/admin/dashboard")} aria-label="Back to dashboard">← Admin</button>
          <div style={{ flex: 1, minWidth: 140 }}>
            <h1 style={{ margin: 0, fontSize: "1.55rem", lineHeight: 1 }}>Analytics</h1>
            <p className="an-sub" style={{ margin: "3px 0 0", display: "flex", alignItems: "center", gap: 6 }}>
              <span className="an-live" aria-hidden="true" />
              {data ? `Live from Stripe${data.ga4Ready ? " + Google" : ""} · updated ${updatedAgo < 5 ? "just now" : `${updatedAgo}s ago`}` : "Loading…"}
            </p>
          </div>
          <div className="an-seg" role="group" aria-label="Time period">
            {PERIODS.map((p) => (
              <button key={p.key} aria-pressed={period === p.key} onClick={() => { setPeriod(p.key); setData(null); }}>{p.label}</button>
            ))}
          </div>
          <button className="an-btn" onClick={exportCsv} disabled={!data}>Export CSV</button>
          <button className="an-btn" onClick={() => load(period, false, true)} style={{ borderColor: GOLD, color: GOLD }}>{loading ? "Loading…" : "Refresh"}</button>
        </div>
      </header>

      <main className="an-wrap">
        {error && <div className="an-callout" style={{ borderColor: RED, color: RED }}>{error}</div>}

        {!data && !error && (
          <>
            <div className="an-grid-hero"><div className="an-skel" style={{ height: 380 }} /><div className="an-skel" style={{ height: 380 }} /></div>
            <div className="an-grid-4">{[0, 1, 2, 3].map((i) => <div key={i} className="an-skel" style={{ height: 130 }} />)}</div>
          </>
        )}

        {data && (
          <>
            {/* ── Hero: net revenue + refund truth ── */}
            <section className="an-grid-hero" aria-label="Revenue">
              <div className="an-card">
                <div className="an-h" style={{ marginBottom: 0 }}>
                  <div>
                    <p className="an-eyebrow">Net revenue · after refunds</p>
                    <p className="an-hero-num num">{money(data.revenue)}</p>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    {data.previous ? <Delta cur={data.revenue} prev={data.previous.revenue} /> : <span className="an-chip flat">{data.periodLabel}</span>}
                    {data.previous && <p className="an-sub" style={{ margin: "6px 0 0" }}>vs {money(data.previous.revenue, "EUR", 0)} before</p>}
                  </div>
                </div>
                <div style={{ margin: "1rem 0 0.2rem" }}>
                  <RevenueChart net={data.chartData} refunds={data.chartRefunds} orders={data.chartOrders} />
                </div>
                <div className="an-sub" style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
                  <span><i style={{ display: "inline-block", width: 14, height: 3, background: GOLD, borderRadius: 2, verticalAlign: "middle", marginRight: 6 }} />Net revenue {data.chartUnit === "hour" ? "by hour" : data.chartUnit === "day" ? "by day" : "by week"}</span>
                  <span><i style={{ display: "inline-block", width: 8, height: 8, background: RED, borderRadius: "50%", verticalAlign: "middle", marginRight: 6 }} />A refund hit that day&apos;s orders</span>
                </div>
              </div>

              <div className="an-card" style={{ display: "flex", flexDirection: "column" }}>
                <div className="an-h"><h2>The honest number</h2><span className="an-sub">straight from Stripe charges</span></div>
                <div style={{ display: "grid", gap: "0.7rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                    <span style={{ fontSize: "0.8rem" }}>Gross sales <span className="an-sub">({data.orderCount} paid order{data.orderCount === 1 ? "" : "s"})</span></span>
                    <b className="num">{money(data.grossRevenue)}</b>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", color: data.refunded > 0 ? RED : "var(--admin-muted)" }}>
                    <span style={{ fontSize: "0.8rem" }}>Refunds <span className="an-sub">({data.refundedOrders} order{data.refundedOrders === 1 ? "" : "s"}{data.fullyRefundedOrders ? `, ${data.fullyRefundedOrders} in full` : ""})</span></span>
                    <b className="num">−{money(data.refunded)}</b>
                  </div>
                  <div style={{ height: 1, background: "var(--admin-border)" }} />
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                    <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>Net revenue</span>
                    <b className="num" style={{ fontSize: "1.25rem", color: GOLD }}>{money(data.revenue)}</b>
                  </div>
                </div>
                <div className="an-break">
                  <div><p className="an-eyebrow">Refund rate</p><b className="num" style={{ color: data.refundRate > 0.1 ? RED : undefined }}>{pct(data.refundRate)}</b></div>
                  <div><p className="an-eyebrow">Orders kept</p><b className="num">{data.keptOrders}</b></div>
                  <div><p className="an-eyebrow">Customers</p><b className="num">{data.uniqueCustomers}</b></div>
                </div>
                {Math.abs(data.refundsIssued - data.refunded) > 0.005 && (
                  <p className="an-callout" style={{ margin: "1rem 0 0" }}>
                    Refunds <b>issued</b> in this period total {money(data.refundsIssued)} ({data.refundsIssuedCount}), which includes refunds on older orders. The figure above only counts refunds on orders placed in this period.
                  </p>
                )}
                <p className="an-sub" style={{ margin: "auto 0 0", paddingTop: "1rem" }}>
                  Sales include shipping and VAT collected. Stripe fees are not deducted. Refunds made from the admin Orders page show up here instantly.
                </p>
              </div>
            </section>

            {/* ── KPI row ── */}
            <section className="an-grid-4" aria-label="Key numbers">
              <Kpi label="Orders" value={String(data.orderCount)} cur={data.orderCount} prev={data.previous?.orderCount} series={series.orders} color={GOLD} note={data.fullyRefundedOrders ? `${data.fullyRefundedOrders} fully refunded` : data.periodLabel} />
              <Kpi label="Avg order value" value={money(data.aov)} cur={data.aov} prev={data.previous?.aov} note="net, per kept order" />
              {data.ga4 ? (
                <>
                  <Kpi label="Visitors" value={data.ga4.users.toLocaleString()} cur={data.ga4.users} prev={data.ga4.prev?.users} note={`${data.ga4.newUsers.toLocaleString()} new · ${data.ga4.sessions.toLocaleString()} sessions`} />
                  <Kpi label="Conversion" value={conv !== null ? pct(conv, 2) : "—"} cur={conv ?? 0} prev={prevConv} note="sessions → kept order" />
                </>
              ) : (
                <>
                  <Kpi label="Customers" value={String(data.uniqueCustomers)} cur={data.uniqueCustomers} prev={data.previous?.uniqueCustomers} note="unique emails" />
                  <Kpi label="Refund rate" value={pct(data.refundRate)} note="of gross sales" invert />
                </>
              )}
            </section>

            {/* ── Funnel + devices ── */}
            {data.ga4 && (
              <section className="an-grid-hero" aria-label="Funnel">
                <div className="an-card">
                  <div className="an-h"><h2>Shopping funnel</h2><span className="an-sub">{data.periodLabel}</span></div>
                  <Funnel f={data.ga4.funnel} orders={data.orderCount} />
                </div>
                <div className="an-card">
                  <div className="an-h"><h2>Devices</h2><span className="an-sub">share of sessions</span></div>
                  {(() => {
                    const colors = [GOLD, BLUSH, SAGE, "#8B7355"];
                    const parts = data.ga4!.devices.map((d, i) => ({ label: d.device, value: d.sessions, color: colors[i % colors.length] }));
                    const total = parts.reduce((a, p) => a + p.value, 0) || 1;
                    return (
                      <div style={{ display: "flex", gap: "1.2rem", alignItems: "center", flexWrap: "wrap" }}>
                        <Donut parts={parts} />
                        <div style={{ display: "grid", gap: "0.55rem", flex: 1, minWidth: 120 }}>
                          {parts.map((p) => (
                            <div key={p.label} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem", gap: 8 }}>
                              <span><i style={{ display: "inline-block", width: 9, height: 9, borderRadius: 3, background: p.color, marginRight: 8 }} />{p.label}</span>
                              <b className="num">{Math.round((p.value / total) * 100)}%</b>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </section>
            )}

            {/* ── Where visitors come from + what sells ── */}
            <section className="an-grid-2">
              <div className="an-card">
                <div className="an-h"><h2>Best sellers</h2><span className="an-sub">net of refunds</span></div>
                <div role="tablist" className="an-tabs" aria-label="Lists">
                  {([["products", "Products"], ["countries", "Order countries"], ["pages", "Top pages"]] as const).map(([k, l]) => (
                    (k !== "pages" || data.ga4) && <button key={k} role="tab" className="an-tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>
                  ))}
                </div>
                {tab === "products" && (
                  <Rows empty="No sales in this period." items={data.topProducts.map((p) => ({ label: p.name, value: Math.max(p.revenue, 0), right: `${money(p.revenue)} · ${p.count} sold${p.refunded > 0 ? ` · −${money(p.refunded, "EUR", 0)}` : ""}` }))} />
                )}
                {tab === "countries" && <Rows empty="No orders in this period." items={data.topCountries.map((c) => ({ label: c.country, value: c.count, right: `${c.count} order${c.count === 1 ? "" : "s"}` }))} color={SAGE} />}
                {tab === "pages" && data.ga4 && <Rows items={data.ga4.topPages.map((p) => ({ label: p.path, value: p.views, right: `${p.views.toLocaleString()} views` }))} />}
              </div>

              <div className="an-card">
                <div className="an-h"><h2>Where visitors come from</h2><span className="an-sub">{data.periodLabel}</span></div>
                {data.ga4 ? (
                  <>
                    <div role="tablist" className="an-tabs" aria-label="Traffic view">
                      {([["channels", "Channels"], ["sources", "Exact source"]] as const).map(([k, l]) => (
                        <button key={k} role="tab" className="an-tab" aria-selected={tab2 === k} onClick={() => setTab2(k)}>{l}</button>
                      ))}
                    </div>
                    {tab2 === "channels"
                      ? <Rows color={SAGE} items={data.ga4.channels.map((c) => ({ label: c.channel || "Direct", value: c.sessions, right: `${c.sessions.toLocaleString()} sessions` }))} />
                      : <Rows color={SAGE} items={data.ga4.sources.map((s) => ({ label: `${s.source || "(direct)"} / ${s.medium || "(none)"}`, value: s.sessions }))} />}
                  </>
                ) : <p className="an-sub">Google Analytics isn&apos;t connected, so only sales data is shown.</p>}
              </div>
            </section>

            <ShortLinkClicks period={period} tick={tick} />

            {/* ── Google Search ── */}
            {data.gsc && (
              <section style={{ display: "grid", gap: "1.1rem" }} aria-label="Google Search">
                <div className="an-grid-4">
                  <Kpi label="Google impressions" value={compact(data.gsc.impressions)} note="times shown in search" />
                  <Kpi label="Google clicks" value={data.gsc.clicks.toLocaleString()} note={`${pct(data.gsc.ctr)} click-through`} />
                  <Kpi label="Avg position" value={data.gsc.position ? data.gsc.position.toFixed(1) : "—"} note="page 1 = 1 to 10" />
                  <Kpi label="Blog posts seen" value={String(data.gsc.blogPagesSeen)} note={`${data.gsc.blogImpressions.toLocaleString()} blog impressions`} />
                </div>
                <div className="an-grid-2">
                  <div className="an-card">
                    <div className="an-h"><h2>Top searches</h2><span className="an-sub">clicks · shown</span></div>
                    <Rows color={SAGE} empty="No search data for this period yet." items={data.gsc.queries.map((q) => ({ label: q.query, value: q.impressions, right: `${q.clicks} · ${q.impressions.toLocaleString()}`, title: `avg position ${q.position.toFixed(1)}` }))} />
                  </div>
                  <div className="an-card">
                    <div className="an-h"><h2>Top pages in Google</h2><span className="an-sub">clicks · shown</span></div>
                    <Rows empty="No pages yet." items={data.gsc.pages.map((p) => ({ label: p.path, value: p.impressions, right: `${p.clicks} · ${p.impressions.toLocaleString()}` }))} />
                  </div>
                </div>
              </section>
            )}
            {data.gsc === null && data.gscError && data.ga4Ready && (
              <div className="an-callout"><b>Search Console connection error.</b> {data.gscError}</div>
            )}

            {/* ── Intent: carts + likes ── */}
            <section className="an-grid-2">
              {data.ga4 && (
                <div className="an-card">
                  <div className="an-h"><h2>Added to cart</h2><span className="an-sub">{data.ga4.totalAddToCarts} total</span></div>
                  <Rows color={BLUSH} empty="No add-to-cart events in this period." items={data.ga4.addToCartProducts.map((p) => ({ label: p.name, value: p.count, right: `${p.count}×` }))} />
                </div>
              )}
              <div className="an-card">
                <div className="an-h"><h2>Most liked</h2><span className="an-sub">{data.totalLikes} saves, all time</span></div>
                <Rows color={BLUSH} empty="No likes yet." items={data.likedProducts.map((p) => ({ label: p.name, value: p.count, right: `${p.count}×` }))} />
              </div>
            </section>

            {/* ── Orders ── */}
            <section className="an-card" aria-label="Recent orders">
              <div className="an-h"><h2>Recent orders</h2><span className="an-sub">{data.orderCount} in {data.periodLabel} · showing latest {data.recentOrders.length}</span></div>
              {data.recentOrders.length === 0 ? <p className="an-sub">No orders in this period.</p> : (
                <div className="an-table-wrap">
                  <table className="an-table">
                    <thead><tr>{["When", "Product", "Customer", "Source", "Paid", "Refunded", "Net", ""].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                    <tbody>
                      {data.recentOrders.map((o) => (
                        <tr key={o.id}>
                          <td style={{ color: "var(--admin-muted)", whiteSpace: "nowrap" }}>{timeAgo(o.createdAt)}</td>
                          <td style={{ maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.productName}</td>
                          <td><div>{o.customerName}</div><div className="an-sub">{o.country} · {o.customerEmail}</div></td>
                          <td>
                            {o.source ? <><div>{o.source}</div><div className="an-sub">{o.medium}</div></> : <span className="an-sub">untracked</span>}
                          </td>
                          <td className="num" style={{ whiteSpace: "nowrap" }}>{money(o.amount, o.currency)}</td>
                          <td style={{ whiteSpace: "nowrap" }}>
                            {o.refundStatus === "none" ? <span className="an-badge ok">none</span>
                              : <><span className={`an-badge ${o.refundStatus}`}>{o.refundStatus === "full" ? "full" : "partial"}</span> <span className="num" style={{ color: RED }}>−{money(o.refunded, o.currency)}</span></>}
                          </td>
                          <td className="num" style={{ whiteSpace: "nowrap", fontWeight: 600, color: o.refundStatus === "full" ? "var(--admin-muted)" : GOLD, textDecoration: o.refundStatus === "full" ? "line-through" : "none" }}>
                            {money(o.amount - o.refunded, o.currency)}
                          </td>
                          <td style={{ textAlign: "right" }}>
                            {o.paymentIntent && <a href={`https://dashboard.stripe.com/payments/${o.paymentIntent}`} target="_blank" rel="noopener noreferrer" className="an-btn" style={{ textDecoration: "none", fontSize: "0.66rem", padding: "0.25rem 0.65rem", minHeight: 28, display: "inline-flex", alignItems: "center" }}>Stripe ↗</a>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {!data.ga4Ready && <div className="an-callout"><b>Connect Google Analytics</b> to unlock visitors, traffic sources, the shopping funnel and conversion rate, all filtered by the same period.</div>}
            {data.ga4Ready && data.ga4Error && <div className="an-callout" style={{ borderColor: RED }}><b>Google Analytics connection error.</b> {data.ga4Error}</div>}
          </>
        )}
      </main>
    </div>
  );
}
