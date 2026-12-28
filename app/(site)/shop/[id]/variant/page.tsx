// Merchant landing only. The canonical, hreflang and catalog are shared with the
// prebuilt base product page, but the selected option is server-rendered here.
import { productMetadata, renderProductPage } from "../product-page";

export const dynamic = "force-dynamic";
export function generateMetadata(props: { params: Promise<{ id: string }> }) { return productMetadata(props); }
export default async function VariantProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ variant?: string | string[] }> }) {
  return renderProductPage({ params, variantValue: (await searchParams).variant, requireVariant: true });
}
