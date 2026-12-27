import type { PageAlternates } from "@/lib/i18n/config";

/**
 * Tells the language selector which localized URL (if any) exists for THIS page, so it can navigate
 * to it instead of falling back to the Google Translate widget. Renders nothing when only English exists.
 */
export default function LocaleAlternates({ alternates }: { alternates: PageAlternates }) {
  if (Object.keys(alternates).length < 2) return null;
  return <script type="application/json" id="bs-alternates" dangerouslySetInnerHTML={{ __html: JSON.stringify(alternates) }} />;
}
