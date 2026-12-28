export type CatalogSort = "newest" | "category" | "name";
export type CatalogStatus = "all" | "active" | "inactive";

type CatalogProduct = {
  id: string;
  name: string;
  category: string;
  active?: boolean;
  dateAdded?: string;
  tags?: string[];
  variants?: string[];
};

export function catalogPage<T extends CatalogProduct>(products: readonly T[], options: {
  query: string;
  category: string;
  status: CatalogStatus;
  sort: CatalogSort;
  page: number;
  pageSize: number;
  categoryOrder: readonly string[];
}) {
  const terms = options.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = products.filter((p) => {
    if (options.category && p.category !== options.category) return false;
    const active = p.active !== false;
    if (options.status === "active" && !active || options.status === "inactive" && active) return false;
    const haystack = [p.name, p.id, p.category, ...(p.tags ?? []), ...(p.variants ?? [])].join(" ").toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
  const ranks = new Map(options.categoryOrder.map((category, index) => [category, index]));
  const timestamp = (p: T) => Date.parse(p.dateAdded ?? "") || 0;
  if (options.sort === "newest") matches.sort((a, b) => timestamp(b) - timestamp(a) || a.name.localeCompare(b.name));
  else if (options.sort === "name") matches.sort((a, b) => a.name.localeCompare(b.name));
  else matches.sort((a, b) => (ranks.get(a.category) ?? ranks.size) - (ranks.get(b.category) ?? ranks.size) || a.category.localeCompare(b.category));
  const pageSize = Math.max(1, Math.floor(options.pageSize));
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const page = Math.max(1, Math.min(Math.floor(options.page) || 1, pages));
  const start = (page - 1) * pageSize;
  const items = matches.slice(start, start + pageSize);
  const groups: Array<{ category: string; items: T[] }> = [];
  if (options.sort !== "category" && !options.category) {
    if (items.length) groups.push({ category: "Products", items });
  } else {
    for (const p of items) {
      const group = groups.find((g) => g.category === p.category);
      if (group) group.items.push(p);
      else groups.push({ category: p.category, items: [p] });
    }
  }
  return { items, groups, total: matches.length, page, pages, start };
}
