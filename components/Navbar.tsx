"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { activeCategories } from "@/lib/products";
import SearchModal from "@/components/SearchModal";
import CartIcon from "@/components/CartIcon";
import { useWishlist } from "@/lib/wishlist";
import { useCurrency } from "@/lib/currency-context";
import MobileMenu from "@/components/MobileMenu";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { activeSale } from "@/lib/sale";
import { holidayShippingActive } from "@/lib/holiday-shipping";
import { useSalesLive } from "@/components/SaleGate";
import { useT } from "@/lib/i18n/useT";
import { categoryHref } from "@/lib/i18n/links";

function WishlistIcon({ light }: { light?: boolean }) {
  const { ids } = useWishlist();
  return (
    <Link
      href="/saved"
      aria-label="Favourites"
      className={`relative flex items-center justify-center w-8 h-8 transition-colors duration-200 ${
        light ? "text-[#FDF9F7] hover:text-white" : "text-[#2C2220] hover:text-[#A0622A]"
      }`}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z" />
      </svg>
      {ids.length > 0 && (
        <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#A0622A] text-white text-[0.45rem] flex items-center justify-center leading-none">
          {ids.length}
        </span>
      )}
    </Link>
  );
}

export default function Navbar() {
  // The homepage hero is now a light cream panel, not a dark full-bleed image behind the
  // nav — so nav text/icons should never switch to the light/white variant on this page.
  const overDarkHero = false;
  const { currency, format } = useCurrency();
  const { t, cat: catName, locale } = useT();

  // Countries with their own fixed native-currency thresholds instead of a converted EUR50 —
  // keep these figures in sync by hand with lib/shipping.ts's matching freeThreshold values.
  // USD was stuck at a stale "$60.00" here even after the real threshold moved to $100 on
  // Oct 13, 2026 — fixed Oct 17, 2026 along with adding the new discounted-country tier.
  const SHIPPING_LINES: Partial<Record<string, { full: string; short: string }>> = {
    USD: { full: "Free Shipping in the USA Over $100.00 USD", short: "Free Shipping Over $100.00 USD" },
    CAD: { full: "Free Shipping in Canada Over $75.00 CAD",   short: "Free Shipping Over $75.00 CAD" },
    SGD: { full: "Free Shipping in Singapore Over $75.00 SGD",   short: "Free Shipping Over $75.00 SGD" },
    INR: { full: "Free Shipping in India Over ₹4,500 INR",       short: "Free Shipping Over ₹4,500 INR" },
    AUD: { full: "Free Shipping in Australia Over $85.00 AUD",   short: "Free Shipping Over $85.00 AUD" },
    BRL: { full: "Free Shipping in Brazil Over R$305.00 BRL",    short: "Free Shipping Over R$305.00 BRL" },
    SAR: { full: "Free Shipping in Saudi Arabia Over 200.00 SAR", short: "Free Shipping Over 200.00 SAR" },
    TRY: { full: "Free Shipping in Turkey Over ₺1,850 TRY",      short: "Free Shipping Over ₺1,850 TRY" },
    AED: { full: "Free Shipping in the UAE Over 200.00 AED",     short: "Free Shipping Over 200.00 AED" },
  };
  const shippingLine = SHIPPING_LINES[currency];
  const shippingLineFull  = shippingLine?.full  ?? `Free Shipping in Europe & North America Over ${format(50)}`;
  const shippingLineShort = shippingLine?.short ?? `Free Shipping Over ${format(50)}`;

  const saleLive = useSalesLive();
  const [scrolled,    setScrolled]    = useState(false);
  const [menuOpen,    setMenuOpen]    = useState(false);
  const [shopOpen,    setShopOpen]    = useState(false);
  const [giftsOpen,   setGiftsOpen]   = useState(false);
  const [searchOpen,  setSearchOpen]  = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const giftsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShopOpen(false);
      }
      if (giftsRef.current && !giftsRef.current.contains(e.target as Node)) {
        setGiftsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) setMenuOpen(false); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  const giftLinks = [
    { href: "/gifts#under-25", label: "Under €25" },
    { href: "/gifts#under-40", label: "Under €40" },
    { href: "/personalized", label: "Personalized Gifts" },
    { href: "/gifts#confirmation", label: "Confirmation & Communion Gifts" },
    { href: "/bridal", label: "For the Bride" },
  ];

  const pages = [
    { href: "/sales", label: "Sale", text: t("navSale") },
    { href: "/men", label: "Men", text: t("navMen") },
    { href: "/christmas", label: "Christmas", text: t("navChristmas") },
    { href: "/plus-size", label: "Plus Size", text: t("navPlus") },
    { href: "/personalized", label: "Personalized", text: t("navPersonalized") },
    { href: "/bridal", label: "Bridal", text: t("navBridal") },
    { href: "/blog", label: "Journal", text: t("navJournal") },
    { href: "/about", label: "About", text: t("navAbout") },
    { href: "/contact", label: "Contact", text: t("navContact") },
  ];

  // Split active categories into two columns
  const col1 = activeCategories.slice(0, Math.ceil(activeCategories.length / 2));
  const col2 = activeCategories.slice(Math.ceil(activeCategories.length / 2));

  return (
    <>
    <header className="fixed top-0 left-0 right-0 z-50">
      {/* Announcement bar — sale takes over the whole bar while a sitewide sale is on */}
      {(() => {
        const sale = activeSale();
        return (
          <div
            className={`overflow-hidden transition-all duration-300 ${sale ? "bg-[#A0622A]" : "bg-[#2C2220]"} ${
              scrolled ? "max-h-0 opacity-0" : sale ? "max-h-16 opacity-100" : "max-h-12 opacity-100"
            }`}
          >
            {sale ? (
              <Link href="/sales" className="block text-center py-3 px-4 text-[#FDF9F7]">
                <span className="block text-[0.7rem] sm:text-[0.8rem] font-medium tracking-[0.18em] sm:tracking-[0.28em] uppercase">
                  {sale.name}&nbsp;&nbsp;·&nbsp;&nbsp;{sale.percent}% off{sale.endLabel ? " storewide" : ""}
                </span>
                {sale.endLabel && (
                  <span className="block text-[0.5rem] sm:text-[0.55rem] tracking-[0.2em] uppercase text-[#FDF9F7]/80 mt-0.5">
                    Ends {sale.endLabel}&nbsp;&nbsp;·&nbsp;&nbsp;Shop the sale
                  </span>
                )}
                {holidayShippingActive() && (
                  <span className="block text-[0.5rem] sm:text-[0.55rem] tracking-[0.2em] uppercase text-[#FDF9F7]/90 mt-0.5">
                    Holiday shipping&nbsp;&nbsp;·&nbsp;&nbsp;Orders ship in 1 business day
                  </span>
                )}
              </Link>
            ) : (
              <p className="text-[0.52rem] tracking-[0.14em] sm:tracking-[0.22em] whitespace-nowrap uppercase text-[#E8B4A8]/70 text-center py-2.5 px-4">
                Handmade&nbsp;&nbsp;·&nbsp;&nbsp;{holidayShippingActive() ? "Ships in 1 Business Day" : "Ships in 1–2 Days"}&nbsp;&nbsp;·&nbsp;&nbsp;
                <span className="hidden sm:inline">{shippingLineFull}</span>
                <span className="sm:hidden">{shippingLineShort}</span>
              </p>
            )}
          </div>
        );
      })()}

      <div
        className={`transition-all duration-300 ${
          scrolled ? "bg-[#FDF9F7]/95 backdrop-blur-sm shadow-sm" : "bg-transparent"
        }`}
      >
        <div className="max-w-7xl mx-auto px-2 min-[350px]:px-3 sm:px-6 lg:px-6 2xl:px-10 h-20 md:h-24 flex items-center justify-between gap-2 sm:gap-4 lg:gap-3">
          <Link href="/" className="flex-shrink-0 outline-none">
            <Image
              src="/images/logo.png"
              alt="Bodystrands"
              width={1802}
              height={169}
              className={`h-2.5 min-[350px]:h-3 min-[380px]:h-3.5 sm:h-4 lg:h-3.5 w-auto object-contain transition-all duration-300 ${
                scrolled ? "" : "[filter:drop-shadow(0_1px_6px_rgba(0,0,0,0.55))]"
              }`}
              priority
            />
          </Link>

          {/* Desktop nav */}
          <nav className="hidden lg:flex flex-1 min-w-0 flex-wrap justify-center items-center gap-x-3 gap-y-2 xl:gap-x-4 2xl:gap-x-6">
            {/* Shop with dropdown */}
            <div ref={dropdownRef} className="relative shrink-0">
              <button
                onClick={() => setShopOpen(!shopOpen)}
                className={`flex items-center gap-1.5 text-[0.65rem] font-light tracking-[0.22em] uppercase transition-colors duration-200 ${
                  shopOpen ? "text-[#A0622A]" : (scrolled || !overDarkHero) ? "text-[#2C2220] hover:text-[#A0622A]" : "text-[#FDF9F7] hover:text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.5)]"
                }`}
              >
                {t("navShop")}
                <span className={`text-[0.5rem] transition-transform duration-200 ${shopOpen ? "rotate-180" : ""}`}>
                  ▾
                </span>
              </button>

              {/* Dropdown panel — always in DOM, animated via CSS */}
              <div
                className={`absolute top-full left-1/2 -translate-x-1/2 mt-6 w-[420px] bg-[#FDF9F7] border border-[#E8B4A8]/40 shadow-[0_18px_50px_-12px_rgba(44,34,32,0.25)] transition-all duration-200 ease-out ${
                  shopOpen
                    ? "opacity-100 pointer-events-auto"
                    : "opacity-0 -translate-y-2 pointer-events-none"
                }`}
              >
                <div className="grid grid-cols-1">
                  {/* Category links */}
                  <div className="p-8">
                    <div className="flex items-center gap-3 mb-5">
                      <p className="text-[0.55rem] tracking-[0.3em] uppercase text-[#A0622A]">{t("navShopByCategory")}</p>
                      <div className="flex-1 h-px bg-[#E8B4A8]/40" />
                    </div>
                    <Link
                      href="/shop"
                      onClick={() => setShopOpen(false)}
                      className="group flex items-center gap-2 py-2 mb-3 border-b border-[#E8B4A8]/30"
                    >
                      <span className="text-[#A0622A] text-[0.5rem]">◆</span>
                      <span className="font-heading text-base font-light text-[#2C2220] group-hover:text-[#A0622A] transition-colors">
                        {t("navAllPieces")}
                      </span>
                    </Link>
                    <div className="grid grid-cols-2 gap-x-8">
                      <div className="flex flex-col">
                        {col1.map((cat) => (
                          <Link
                            key={cat}
                            href={categoryHref(locale, cat)}
                            onClick={() => setShopOpen(false)}
                            className="group flex items-center gap-2 py-1.5 -mx-2 px-2 rounded-sm hover:bg-[#F5EDE8]/60 transition-colors duration-150"
                          >
                            <span className="w-1 h-1 rounded-full bg-[#A0622A]/50 group-hover:bg-[#A0622A] transition-colors flex-shrink-0" />
                            <span className="text-[0.58rem] tracking-[0.13em] uppercase text-[#8C7B6E] group-hover:text-[#2C2220] transition-colors">
                              {catName(cat)}
                            </span>
                          </Link>
                        ))}
                      </div>
                      <div className="flex flex-col">
                        {col2.map((cat) => (
                          <Link
                            key={cat}
                            href={categoryHref(locale, cat)}
                            onClick={() => setShopOpen(false)}
                            className="group flex items-center gap-2 py-1.5 -mx-2 px-2 rounded-sm hover:bg-[#F5EDE8]/60 transition-colors duration-150"
                          >
                            <span className="w-1 h-1 rounded-full bg-[#A0622A]/50 group-hover:bg-[#A0622A] transition-colors flex-shrink-0" />
                            <span className="text-[0.58rem] tracking-[0.13em] uppercase text-[#8C7B6E] group-hover:text-[#2C2220] transition-colors">
                              {catName(cat)}
                            </span>
                          </Link>
                        ))}
                      </div>
                    </div>
                    {/* Men's line: separate from the women's categories */}
                    <Link
                      href="/men"
                      onClick={() => setShopOpen(false)}
                      className="group flex items-center gap-2 mt-4 pt-4 border-t border-[#E8B4A8]/30"
                    >
                      <span className="text-[#A0622A] text-[0.5rem]">◆</span>
                      <span className="font-heading text-base font-light text-[#2C2220] group-hover:text-[#A0622A] transition-colors">
                        {t("navMens")}
                      </span>
                      <span className="text-[0.5rem] tracking-[0.2em] uppercase text-[#8C7B6E]">{t("navMensSub")}</span>
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            {/* Gifts with dropdown */}
            <div ref={giftsRef} className="relative shrink-0">
              <button
                onClick={() => setGiftsOpen(!giftsOpen)}
                className={`flex items-center gap-1.5 text-[0.65rem] font-light tracking-[0.22em] uppercase transition-colors duration-200 ${
                  giftsOpen ? "text-[#A0622A]" : (scrolled || !overDarkHero) ? "text-[#2C2220] hover:text-[#A0622A]" : "text-[#FDF9F7] hover:text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.5)]"
                }`}
              >
                {t("navGifts")}
                <span className={`text-[0.5rem] transition-transform duration-200 ${giftsOpen ? "rotate-180" : ""}`}>
                  ▾
                </span>
              </button>

              <div
                className={`absolute top-full left-1/2 -translate-x-1/2 mt-6 w-64 bg-[#FDF9F7] border border-[#E8B4A8]/40 shadow-[0_18px_50px_-12px_rgba(44,34,32,0.25)] transition-all duration-200 ease-out ${
                  giftsOpen
                    ? "opacity-100 pointer-events-auto"
                    : "opacity-0 -translate-y-2 pointer-events-none"
                }`}
              >
                <div className="p-6">
                  <p className="text-[0.55rem] tracking-[0.3em] uppercase text-[#A0622A] mb-4">Shop by Gift</p>
                  <div className="flex flex-col">
                    {giftLinks.map((link) => (
                      <Link
                        key={link.href}
                        href={link.href}
                        onClick={() => setGiftsOpen(false)}
                        className="group flex items-center gap-2 py-1.5 -mx-2 px-2 rounded-sm hover:bg-[#F5EDE8]/60 transition-colors duration-150"
                      >
                        <span className="w-1 h-1 rounded-full bg-[#A0622A]/50 group-hover:bg-[#A0622A] transition-colors flex-shrink-0" />
                        <span className="text-[0.6rem] tracking-[0.1em] text-[#8C7B6E] group-hover:text-[#2C2220] transition-colors">
                          {link.label}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {pages.filter((link) => link.label !== "Sale" || saleLive).map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`shrink-0 whitespace-nowrap text-[0.65rem] tracking-[0.22em] uppercase transition-colors duration-200 ${
                  link.label === "Sale"
                    ? "font-semibold text-[#A0622A] hover:text-[#8a5224]"
                    : `font-light ${(scrolled || !overDarkHero) ? "text-[#2C2220] hover:text-[#A0622A]" : "text-[#FDF9F7] hover:text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.5)]"}`
                }`}
              >
                {link.text}
              </Link>
            ))}
          </nav>

          {/* Desktop: search + cart */}
          <div className="hidden lg:flex shrink-0 items-center gap-2 xl:gap-3">
            <button
              onClick={() => setSearchOpen(true)}
              aria-label="Search"
              className={`flex items-center justify-center w-8 h-8 transition-colors duration-200 ${
                (scrolled || !overDarkHero) ? "text-[#2C2220] hover:text-[#A0622A]" : "text-[#FDF9F7] hover:text-white"
              }`}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
              </svg>
            </button>
            <LanguageSwitcher light={!scrolled && overDarkHero} />
            <WishlistIcon light={!scrolled && overDarkHero} />
            <CartIcon light={!scrolled && overDarkHero} />
          </div>

          {/* Mobile: search + wishlist + cart + hamburger */}
          <div className="lg:hidden flex shrink-0 items-center gap-0 min-[350px]:gap-1 sm:gap-2">
          <button
            onClick={() => setSearchOpen(true)}
            aria-label="Search"
            className="flex items-center justify-center w-8 h-8 text-[#2C2220]"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
            </svg>
          </button>
          <WishlistIcon />
          <CartIcon />
          <button
            className="flex flex-col gap-1.5 p-2"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle menu"
          >
            <span className={`block w-6 h-px bg-[#A0622A] transition-all duration-300 ${menuOpen ? "rotate-45 translate-y-2" : ""}`} />
            <span className={`block w-6 h-px bg-[#A0622A] transition-all duration-300 ${menuOpen ? "opacity-0" : ""}`} />
            <span className={`block w-6 h-px bg-[#A0622A] transition-all duration-300 ${menuOpen ? "-rotate-45 -translate-y-2.5" : ""}`} />
          </button>
          </div>
        </div>

        {/* Full-screen phone menu (SKIMS-style) — portalled to <body>, see MobileMenu.tsx */}
        <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} categories={activeCategories} />
      </div>
    </header>

    {searchOpen && <SearchModal onClose={() => setSearchOpen(false)} />}
    </>
  );
}
