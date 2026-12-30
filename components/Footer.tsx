import Image from "next/image";
import Link from "next/link";
import { activeCategories } from "@/lib/products";
import SocialLinks from "@/components/SocialLinks";
import CookieSettingsLink from "@/components/CookieSettingsLink";
import { T, CategoryLink } from "@/components/T";
import type { UiKey } from "@/lib/i18n/ui";

const LINK_CLS = "py-2.5 md:py-0 text-[0.7rem] md:text-[0.65rem] font-light tracking-[0.1em] text-[#E8B4A8]/70 md:text-[#E8B4A8]/60 hover:text-[#E8B4A8] transition-colors";

const INFO_LINKS: { href: string; label: string; k: UiKey }[] = [
  { href: "/about",          label: "About Us", k: "ftAbout" },
  { href: "/contact",        label: "Contact", k: "ftContactLink" },
  { href: "/track",          label: "Track Your Order", k: "ftTrack" },
  { href: "/shipping",       label: "Shipping & Returns", k: "ftShipping" },
  { href: "/care",           label: "Jewelry Care", k: "ftCare" },
  { href: "/faq",            label: "FAQ", k: "ftFaq" },
  { href: "/privacy-policy", label: "Privacy Policy", k: "ftPrivacy" },
  { href: "/terms",          label: "Terms & Conditions", k: "ftTerms" },
];

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="bg-[#2C2220] text-[#E8B4A8]">
      <div className="max-w-7xl mx-auto px-6 md:px-10 py-16 grid grid-cols-2 md:grid-cols-4 gap-10 md:gap-8">

        {/* Brand */}
        <div className="col-span-2 md:col-span-1 flex flex-col gap-5">
          <Image
            src="/images/logo.png"
            alt="Bodystrands"
            width={1802}
            height={169}
            className="h-4 w-auto object-contain opacity-80"
          />
          <p className="text-[0.7rem] font-light leading-relaxed tracking-wide text-[#E8B4A8]/70 max-w-[220px]">
            <T k="ftTagline" />
          </p>
          <div className="pt-1">
            <p className="text-[0.55rem] tracking-[0.25em] uppercase text-[#E8B4A8]/50 mb-3">Follow us</p>
            <SocialLinks tone="dark" />
          </div>
        </div>

        {/* Shop */}
        <div className="flex flex-col gap-0 md:gap-3">
          <p className="text-[0.6rem] tracking-[0.25em] uppercase text-[#E8B4A8]/50 mb-1"><T k="ftShop" /></p>
          <Link href="/shop" className={LINK_CLS}><T k="ftAll" /></Link>
          {activeCategories.map((c) => (
            <CategoryLink key={c} category={c} className={LINK_CLS} />
          ))}
        </div>

        {/* Info */}
        <div className="flex flex-col gap-0 md:gap-3">
          <p className="text-[0.6rem] tracking-[0.25em] uppercase text-[#E8B4A8]/50 mb-1"><T k="ftInfo" /></p>
          {INFO_LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="py-2.5 md:py-0 text-[0.7rem] md:text-[0.65rem] font-light tracking-[0.1em] text-[#E8B4A8]/70 md:text-[#E8B4A8]/60 hover:text-[#E8B4A8] transition-colors"
            >
              <T k={l.k} />
            </Link>
          ))}
          <CookieSettingsLink className="text-left py-2.5 md:py-0 text-[0.7rem] md:text-[0.65rem] font-light tracking-[0.1em] text-[#E8B4A8]/70 md:text-[#E8B4A8]/60 hover:text-[#E8B4A8] transition-colors" />
        </div>

        {/* Contact */}
        <div className="flex flex-col gap-0 md:gap-3">
          <p className="text-[0.6rem] tracking-[0.25em] uppercase text-[#E8B4A8]/50 mb-1"><T k="ftContact" /></p>
          <a
            href="mailto:info@bodystrands.com"
            className="py-2.5 md:py-0 text-[0.7rem] md:text-[0.65rem] font-light tracking-[0.1em] text-[#E8B4A8]/70 md:text-[#E8B4A8]/60 hover:text-[#E8B4A8] transition-colors"
          >
            info@bodystrands.com
          </a>
          <a
            href="https://wa.me/351935483918?text=Hi!%20I%20have%20a%20question%20about%20a%20Bodystrands%20piece."
            target="_blank"
            rel="noopener noreferrer"
            className="py-2.5 md:py-0 text-[0.7rem] md:text-[0.65rem] font-light tracking-[0.1em] text-[#E8B4A8]/70 md:text-[#E8B4A8]/60 hover:text-[#E8B4A8] transition-colors"
          >
            WhatsApp: +351 935 483 918
          </a>
          <p className="text-[0.65rem] font-light tracking-[0.1em] text-[#E8B4A8]/60">
            <T k="ftMade" />
          </p>
          <p className="text-[0.65rem] font-light tracking-[0.1em] text-[#E8B4A8]/60">
            <T k="ftShips" />
          </p>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="border-t border-[#E8B4A8]/10">
        <div className="max-w-7xl mx-auto px-6 md:px-10 pt-5 pb-24 md:pb-5 flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-[0.6rem] tracking-[0.18em] uppercase text-[#E8B4A8]/35">
            © {year} Bodystrands. <T k="ftRights" />
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
            <span className="w-full md:w-auto text-center text-[0.5rem] tracking-[0.15em] uppercase text-[#E8B4A8]/40 whitespace-nowrap">
              <T k="ftSecure" />
            </span>
            {["VISA", "MASTERCARD", "AMEX", "APPLE PAY", "GOOGLE PAY", "PAYPAL"].map((brand) => (
              <span
                key={brand}
                className="text-[0.45rem] tracking-[0.08em] font-light border border-[#E8B4A8]/20 text-[#E8B4A8]/35 px-1.5 py-0.5 rounded-sm whitespace-nowrap"
              >
                {brand}
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
