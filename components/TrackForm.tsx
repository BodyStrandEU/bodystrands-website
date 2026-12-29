"use client";
import { useState, type FormEvent } from "react";
import { CARRIERS, buildTrackingUrl, carrierLabel, inferTrackingCarrier, isCarrierId, isValidTrackingNumber, normalizeTrackingNumber, trackingFallbackUrl, type CarrierId } from "@/lib/tracking";

type TrackingDetails = { number: string; carrier: CarrierId };

export default function TrackForm({ initialNumber = "", initialCarrier }: { initialNumber?: string; initialCarrier?: CarrierId }) {
  const [number, setNumber] = useState(initialNumber);
  const [carrier, setCarrier] = useState<CarrierId | null>(initialCarrier ?? null);
  const [details, setDetails] = useState<TrackingDetails | null>(
    isValidTrackingNumber(initialNumber) ? { number: normalizeTrackingNumber(initialNumber), carrier: initialCarrier ?? inferTrackingCarrier(initialNumber) } : null,
  );
  const [error, setError] = useState("");
  const currentCarrier = carrier ?? inferTrackingCarrier(number);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isValidTrackingNumber(number)) {
      setError("Enter a valid tracking number from your order email.");
      setDetails(null);
      return;
    }
    setError("");
    setDetails({ number: normalizeTrackingNumber(number), carrier: currentCarrier });
  }
  const fallback = details && trackingFallbackUrl(details.carrier, details.number);

  return (
    <div className="w-full space-y-5" data-clarity-mask="true">
      <form onSubmit={handleSubmit} className="w-full flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="parcel-number" className="text-[0.65rem] tracking-[0.14em] uppercase text-[#8C7B6E]">Tracking number</label>
          <input id="parcel-number" type="text" value={number} onChange={(e) => { setNumber(e.target.value); setError(""); setDetails(null); }}
            autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="Enter your tracking number" aria-invalid={!!error} aria-describedby={error ? "parcel-error" : undefined}
            className="w-full border border-[#2C2220]/20 bg-white px-4 py-3.5 text-sm tracking-wide text-[#2C2220] placeholder:text-[#8C7B6E]/70 focus:outline-none focus:border-[#A0622A] transition-colors font-light" />
          {error && <p id="parcel-error" role="alert" className="text-sm text-red-700">{error}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="parcel-carrier" className="text-[0.65rem] tracking-[0.14em] uppercase text-[#8C7B6E]">Carrier</label>
          <select id="parcel-carrier" value={currentCarrier} onChange={(e) => { if (isCarrierId(e.target.value)) setCarrier(e.target.value); setDetails(null); }}
            className="w-full border border-[#2C2220]/20 bg-white px-4 py-3.5 text-sm text-[#2C2220] focus:outline-none focus:border-[#A0622A] transition-colors font-light">
            {CARRIERS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </div>
        <button type="submit" className="w-full border border-[#A0622A] bg-[#A0622A] text-[#FDF9F7] py-3.5 min-h-11 text-[0.75rem] tracking-[0.18em] uppercase font-light hover:bg-[#8A5222] hover:border-[#8A5222] transition-colors">Track Parcel</button>
      </form>
      {details && (
        <section aria-live="polite" className="w-full border border-[#E8B4A8] bg-white/60 p-5 space-y-3 text-center">
          <p className="text-[0.65rem] tracking-widest uppercase text-[#8C7B6E]">Your tracking details</p>
          <p className="text-sm break-all font-medium text-[#2C2220]">{details.number}</p>
          <p className="text-xs text-[#8C7B6E]">{carrierLabel(details.carrier)}</p>
          <a href={buildTrackingUrl(details.carrier, details.number)} target="_blank" rel="noopener noreferrer"
            className="block min-h-11 bg-[#2C2220] text-[#FDF9F7] py-3 px-3 text-sm hover:bg-[#4A3630] transition-colors">View live tracking ↗</a>
          {fallback && <a href={fallback} target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-11 py-2 text-sm underline text-[#8A5222]">{details.carrier === "chit-chats-ca" ? "Try alternate official tracking" : "Try alternate tracking"} ↗</a>}
          <p className="text-xs text-[#8C7B6E] leading-relaxed">Tracking updates appear on the carrier&apos;s website after your parcel is received and scanned. If you see “label created” or no updates yet, please check again after the carrier receives it.</p>
          <p className="text-xs text-[#8C7B6E]">Having trouble? <a href="mailto:info@bodystrands.com" className="underline text-[#8A5222]">Contact Bodystrands</a>.</p>
        </section>
      )}
    </div>
  );
}
