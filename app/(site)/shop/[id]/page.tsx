// Canonical product page: intentionally never reads searchParams so Next/OpenNext can
// prebuild and cache it. Dedicated variant landings have their own dynamic route.
import { staticProductParams, productMetadata, renderProductPage } from "./product-page";

export function generateStaticParams() { return staticProductParams(); }
export function generateMetadata(props: { params: Promise<{ id: string }> }) { return productMetadata(props); }
export default function ProductPage(props: { params: Promise<{ id: string }> }) { return renderProductPage(props); }
