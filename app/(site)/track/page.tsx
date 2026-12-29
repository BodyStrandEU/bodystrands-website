import type { Metadata } from "next";
import TrackForm from "@/components/TrackForm";
import { isCarrierId, isValidTrackingNumber, normalizeTrackingNumber } from "@/lib/tracking";

export const metadata: Metadata = {
  title: "Track Your Order — Bodystrands",
  description: "Find your Bodystrands parcel's official carrier tracking and follow its delivery progress.",
  alternates: { canonical: "/track" },
};

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ number?: string | string[]; carrier?: string | string[] }> }) {
  const params = await searchParams;
  const number = typeof params.number === "string" && isValidTrackingNumber(params.number) ? normalizeTrackingNumber(params.number) : "";
  const carrier = typeof params.carrier === "string" && isCarrierId(params.carrier) ? params.carrier : undefined;
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center px-6 py-16 md:py-24">
      <div className="w-full max-w-md flex flex-col items-center gap-8">
        <div className="text-center">
          <p className="text-[0.6rem] tracking-[0.35em] uppercase text-[#A0622A] mb-3">Bodystrands</p>
          <h1 className="font-heading text-4xl md:text-5xl font-light tracking-wide text-[#2C2220] mb-4">Track Your Order</h1>
          <p className="text-sm font-light tracking-wide text-[#8C7B6E] leading-relaxed">Enter the tracking number from your shipping confirmation email to find your parcel&apos;s official tracking page.</p>
        </div>
        <TrackForm initialNumber={number} initialCarrier={carrier} />
        <p className="text-center text-xs font-light tracking-wide text-[#8C7B6E] leading-relaxed">No tracking number yet? <a href="mailto:info@bodystrands.com" className="text-[#8A5222] underline">Contact us</a> and we&apos;ll help.</p>
      </div>
    </div>
  );
}
