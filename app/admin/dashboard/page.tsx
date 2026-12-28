"use client";

import { useEffect, useMemo, useState } from "react";
import { catalogPage, type CatalogSort, type CatalogStatus } from "@/lib/admin-catalog";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Product } from "@/lib/products";

const CATEGORY_ORDER = [
  "Rings",
  "Belly Chains",
  "Leg Chains",
  "Back Chains",
  "Body Chains",
  "Shoulder Chains",
  "Anklets",
  "Foot Chains",
  "Bracelets",
  "Necklaces",
  "Hand Chains",
  "Head Chains",
  "Eyeglasses Chains",
  "Bikini Clip Chains",
];

type ProductCardProps = {
  product: Product;
  isDeleting: boolean;
  fast: boolean;
  fastDirty: boolean;
  onDelete: (id: string, name: string) => void;
  onPrice: (id: string, price: number) => void;
  onSale: (id: string, percent: number | null) => void;
  onFast: (product: Product, value: boolean) => void;
  onEdit: (id: string) => void;
  onToggle: (id: string) => void;
};

function ProductCard({ product, isDeleting, fast, fastDirty, onDelete, onPrice, onSale, onFast, onEdit, onToggle }: ProductCardProps) {
  const isActive = product.active ?? true;
  const [saleInput, setSaleInput] = useState(product.salePercent ? String(product.salePercent) : "");
  const [priceInput, setPriceInput] = useState(String(product.price));
  const hasSale = (product.salePercent ?? 0) > 0;
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <div
      style={{
        background: "var(--admin-surface)",
        border: "1px solid var(--admin-border)",
        borderRadius: "8px",
        overflow: "hidden",
        opacity: isActive ? 1 : 0.6,
        position: "relative",
      }}
    >
      {/* Thumbnail */}
      <div style={{
        height: "180px",
        background: "var(--admin-surface2)",
        overflow: "hidden",
        position: "relative",
      }}>
        {product.images[0] && !imageFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.images[0]}
            alt={product.name}
              loading="lazy"
              decoding="async"
              onError={() => setImageFailed(true)}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            height: "100%",
            color: "var(--admin-muted2)",
            fontSize: "0.75rem",
          }}>
            {imageFailed ? "Image not available yet" : "No image"}
          </div>
        )}
        {/* Delete X — top left */}
        <button
          onClick={() => onDelete(product.id, product.name)}
          disabled={isDeleting}
          title="Delete product"
          style={{
            position: "absolute",
            top: "0.5rem",
            left: "0.5rem",
            width: "24px",
            height: "24px",
            borderRadius: "50%",
            border: "none",
            background: isDeleting ? "#fca5a5" : "#ef4444",
            color: "#fff",
            fontSize: "0.75rem",
            fontWeight: 700,
            cursor: isDeleting ? "not-allowed" : "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            lineHeight: 1,
            opacity: 0.85,
            zIndex: 10,
          }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.opacity = "1"; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.opacity = "0.85"; }}
        >
          {isDeleting ? "…" : "✕"}
        </button>
        {/* Active badge — top right */}
        <span style={{
          position: "absolute",
          top: "0.5rem",
          right: "0.5rem",
          padding: "0.2rem 0.5rem",
          background: isActive ? "#d1fae5" : "#fee2e2",
          color: isActive ? "#065f46" : "#991b1b",
          borderRadius: "12px",
          fontSize: "0.65rem",
          fontWeight: 600,
        }}>
          {isActive ? "Active" : "Inactive"}
        </span>
      </div>

      {/* Info */}
      <div style={{ padding: "1rem" }}>
        <h3 style={{ margin: "0 0 0.25rem", fontSize: "0.95rem", fontWeight: 600, color: "var(--admin-text)" }}>
          {product.name}
        </h3>
        <p style={{ margin: "0 0 0.3rem", fontSize: "0.7rem", color: "var(--admin-muted)" }}>{product.category}</p>
        <p style={{ margin: "0 0 0.75rem", fontSize: "0.9rem", fontWeight: 500, color: "#A0622A" }}>
          €{product.price.toFixed(2)}
          {hasSale && (
            <span style={{ marginLeft: "0.5rem", fontSize: "0.7rem", fontWeight: 700, color: "#fff", background: "#A0622A", padding: "0.1rem 0.4rem", borderRadius: "3px" }}>
              -{product.salePercent}%
            </span>
          )}
        </p>

        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", marginBottom: "0.5rem" }}>
          <input
            type="number"
            min={0}
            step="0.01"
            placeholder="Price"
            value={priceInput}
            onChange={(e) => setPriceInput(e.target.value)}
            style={{
              width: "70px",
              padding: "0.3rem 0.5rem",
              fontSize: "0.8rem",
              border: "1px solid var(--admin-border2)",
              borderRadius: "4px",
              background: "var(--admin-surface)",
              color: "var(--admin-text)",
            }}
          />
          <button
            onClick={() => {
              const n = Number(priceInput);
              if (priceInput !== "" && n > 0) onPrice(product.id, n);
            }}
            disabled={priceInput === "" || Number(priceInput) <= 0}
            style={{
              padding: "0.3rem 0.6rem",
              fontSize: "0.75rem",
              background: "#2C2220",
              color: "#fff",
              border: "none",
              borderRadius: "4px",
              cursor: priceInput === "" || Number(priceInput) <= 0 ? "not-allowed" : "pointer",
              opacity: priceInput === "" || Number(priceInput) <= 0 ? 0.5 : 1,
            }}
          >
            Set Price
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", marginBottom: "1rem" }}>
          <input
            type="number"
            min={0}
            max={90}
            placeholder="Sale %"
            value={saleInput}
            onChange={(e) => setSaleInput(e.target.value)}
            style={{
              width: "70px",
              padding: "0.3rem 0.5rem",
              fontSize: "0.8rem",
              border: "1px solid var(--admin-border2)",
              borderRadius: "4px",
              background: "var(--admin-surface)",
              color: "var(--admin-text)",
            }}
          />
          <button
            onClick={() => {
              const n = Number(saleInput);
              if (saleInput !== "" && n > 0) onSale(product.id, n);
            }}
            disabled={saleInput === "" || Number(saleInput) <= 0}
            style={{
              padding: "0.3rem 0.6rem",
              fontSize: "0.75rem",
              background: "#A0622A",
              color: "#fff",
              border: "none",
              borderRadius: "4px",
              cursor: saleInput === "" || Number(saleInput) <= 0 ? "not-allowed" : "pointer",
              opacity: saleInput === "" || Number(saleInput) <= 0 ? 0.5 : 1,
            }}
          >
            Set Sale
          </button>
          {hasSale && (
            <button
              onClick={() => { setSaleInput(""); onSale(product.id, null); }}
              style={{
                padding: "0.3rem 0.6rem",
                fontSize: "0.75rem",
                background: "transparent",
                color: "var(--admin-muted)",
                border: "1px solid var(--admin-border2)",
                borderRadius: "4px",
                cursor: "pointer",
              }}
            >
              Clear
            </button>
          )}
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.75rem", fontSize: "0.8rem", color: "var(--admin-text)", cursor: "pointer", minHeight: "32px" }}>
          <input
            type="checkbox"
            checked={fast}
            onChange={(e) => onFast(product, e.target.checked)}
            style={{ width: "18px", height: "18px", accentColor: "#A0622A", cursor: "pointer" }}
          />
          Ship fast to North America?
          {fastDirty && <span style={{ fontSize: "0.65rem", color: "#A0622A" }}>unsaved</span>}
        </label>

        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button
            onClick={() => onEdit(product.id)}
            style={{
              flex: 1,
              padding: "0.4rem",
              background: "#2C2220",
              color: "#fff",
              border: "none",
              borderRadius: "4px",
              fontSize: "0.8rem",
              cursor: "pointer",
            }}
          >
            Edit
          </button>
          <button
            onClick={() => onToggle(product.id)}
            style={{
              padding: "0.4rem 0.75rem",
              background: "transparent",
              color: "var(--admin-muted)",
              border: "1px solid var(--admin-border2)",
              borderRadius: "4px",
              fontSize: "0.75rem",
              cursor: "pointer",
            }}
          >
            {isActive ? "Deactivate" : "Activate"}
          </button>
        </div>
      </div>
    </div>
  );
}


export default function AdminDashboard() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const router = useRouter();
  // "Ship fast to North America" ticks waiting for "Save all" — product id → ticked or not.
  // Only ids that differ from what's saved are kept here, so the bar at the bottom counts real changes.
  const [fastEdits, setFastEdits] = useState<Record<string, boolean>>({});
  const [savingFast, setSavingFast] = useState(false);
  const [fastSaved, setFastSaved] = useState(false);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<CatalogStatus>("all");
  const [sort, setSort] = useState<CatalogSort>("newest");
  const [page, setPage] = useState(1);
  const pageSize = 24;



  useEffect(() => {
    fetch("/api/admin/products")
      .then((r) => {
        if (r.status === 401) {
          router.push("/admin/login");
          return null;
        }
        return r.json() as Promise<Product[]>;
      })
      .then((data) => {
        if (data) {
          setProducts(data);
          try {
            const raw = sessionStorage.getItem("admin-catalog-view");
            if (!raw) return;
            const saved = JSON.parse(raw);
            if (typeof saved.query === "string") setQuery(saved.query);
            if (typeof saved.category === "string") setCategoryFilter(saved.category);
            if (["all", "active", "inactive"].includes(saved.status)) setStatusFilter(saved.status);
            if (["newest", "category", "name"].includes(saved.sort)) setSort(saved.sort);
            if (Number.isInteger(saved.page) && saved.page > 0) setPage(saved.page);
          } catch { /* an invalid saved view must not block the catalog */ }
        }
      })
      .catch(() => setError("Failed to load products"))
      .finally(() => setLoading(false));
  }, [router]);

  // Restore scroll position after returning from product editor
  useEffect(() => {
    if (loading || products.length === 0) return;
    const savedY = sessionStorage.getItem("admin-scroll-y");
    if (savedY) {
      sessionStorage.removeItem("admin-scroll-y");
      window.scrollTo({ top: parseInt(savedY), behavior: "instant" });
    }
  }, [loading, products]);

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
  }

  const isFast = (p: Product) => (p.id in fastEdits ? fastEdits[p.id] : !!p.fastShipNA);

  function setFast(list: Product[], value: boolean) {
    setFastSaved(false);
    setFastEdits((prev) => {
      const next = { ...prev };
      for (const p of list) {
        if (!!p.fastShipNA === value) delete next[p.id];
        else next[p.id] = value;
      }
      return next;
    });
  }

  async function saveFastAll() {
    const count = Object.keys(fastEdits).length;
    if (count === 0) return;
    setSavingFast(true);
    setError("");
    const updated = products.map((p) =>
      p.id in fastEdits ? { ...p, fastShipNA: fastEdits[p.id] ? true : undefined } : p
    );
    // One request = one save to GitHub = one deploy, however many products were ticked
    const res = await fetch("/api/admin/products", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updated),
    });
    if (res.ok) {
      setProducts(updated);
      setFastEdits({});
      setFastSaved(true);
    } else {
      setError("Failed to save shipping changes — your ticks are still here, try again");
    }
    setSavingFast(false);
  }

  async function toggleActive(id: string) {
    const updated = products.map((p) =>
      p.id === id ? { ...p, active: !(p.active ?? true) } : p
    );
    setProducts(updated);
    const res = await fetch("/api/admin/products", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updated),
    });
    if (!res.ok) {
      setError("Failed to save changes");
      setProducts(products);
    }
  }

  async function setProductPrice(id: string, price: number) {
    const updated = products.map((p) =>
      p.id === id ? { ...p, price } : p
    );
    setProducts(updated);
    const res = await fetch("/api/admin/products", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updated),
    });
    if (!res.ok) {
      setError("Failed to save changes");
      setProducts(products);
    }
  }

  async function setSalePercent(id: string, percent: number | null) {
    const updated = products.map((p) =>
      p.id === id ? { ...p, salePercent: percent ?? undefined } : p
    );
    setProducts(updated);
    const res = await fetch("/api/admin/products", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updated),
    });
    if (!res.ok) {
      setError("Failed to save changes");
      setProducts(products);
    }
  }

  async function deleteProduct(id: string, name: string) {
    if (!window.confirm(`Delete "${name}"? This cannot be undone.`)) return;
    setDeleting(id);
    const updated = products.filter((p) => p.id !== id);
    const res = await fetch("/api/admin/products", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updated),
    });
    if (res.ok) {
      setProducts(updated);
    } else {
      setError("Failed to delete product");
    }
    setDeleting(null);
  }

  const categories = useMemo(() => [...new Set(products.map((p) => p.category))].sort(), [products]);
  const result = useMemo(() => catalogPage(products, {
    query, category: categoryFilter, status: statusFilter, sort, page, pageSize,
    categoryOrder: CATEGORY_ORDER,
  }), [products, query, categoryFilter, statusFilter, sort, page]);

  function changePage(next: number) {
    setPage(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function openProduct(id: string) {
    sessionStorage.setItem("admin-scroll-y", String(window.scrollY));
    sessionStorage.setItem("admin-catalog-view", JSON.stringify({ query, category: categoryFilter, status: statusFilter, sort, page: result.page }));
    router.push(`/admin/product/${id}`);
  }

  const filterStyle: React.CSSProperties = {
    minHeight: "38px", padding: "0.5rem 0.7rem", borderRadius: "4px", border: "1px solid var(--admin-border2)",
    background: "var(--admin-surface)", color: "var(--admin-text)", fontSize: "0.85rem",
  };
  const pageButtonStyle: React.CSSProperties = { ...filterStyle, cursor: "pointer" };


  return (
    <div style={{ minHeight: "100vh", background: "var(--admin-bg)" }}>
      {/* Header */}
      <div style={{
        background: "var(--admin-surface)",
        borderBottom: "1px solid var(--admin-border)",
        padding: "1rem 2rem",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
      }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 600, color: "var(--admin-text)" }}>
            Bodystrands Admin
          </h1>
          <p style={{ margin: 0, fontSize: "0.75rem", color: "var(--admin-muted)" }}>Product Manager</p>
        </div>
        <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
          <Link
            href="/"
            style={{ fontSize: "0.8rem", color: "var(--admin-muted)", textDecoration: "none" }}
          >
            ← Back to site
          </Link>
          <button
            onClick={handleLogout}
            style={{
              padding: "0.4rem 1rem",
              background: "transparent",
              border: "1px solid var(--admin-border2)",
              borderRadius: "4px",
              fontSize: "0.8rem",
              cursor: "pointer",
              color: "var(--admin-text2)",
            }}
          >
            Logout
          </button>
        </div>
      </div>

      <div style={{ padding: "2rem", maxWidth: "1200px", margin: "0 auto" }}>
        {/* Actions bar */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "2rem", flexWrap: "wrap", gap: "0.75rem" }}>
          <button
            onClick={() => router.push("/admin/analytics")}
            style={{
              padding: "0.6rem 1.5rem",
              background: "var(--admin-surface)",
              color: "#A0622A",
              border: "1px solid #A0622A",
              borderRadius: "4px",
              fontSize: "0.85rem",
              cursor: "pointer",
              fontWeight: 500,
            }}
          >
            📊 Analytics
          </button>
          <button
            onClick={() => router.push("/admin/orders")}
            style={{
              padding: "0.6rem 1.5rem",
              background: "var(--admin-surface)",
              color: "#A0622A",
              border: "1px solid #A0622A",
              borderRadius: "4px",
              fontSize: "0.85rem",
              cursor: "pointer",
              fontWeight: 500,
            }}
          >
            📦 Orders
          </button>
          <button
            onClick={() => router.push("/admin/reviews")}
            style={{
              padding: "0.6rem 1.5rem",
              background: "var(--admin-surface)",
              color: "#A0622A",
              border: "1px solid #A0622A",
              borderRadius: "4px",
              fontSize: "0.85rem",
              cursor: "pointer",
              fontWeight: 500,
            }}
          >
            📝 Reviews
          </button>
          <a
            href="https://claude.ai/artifact/Qw41KgtjB4SftsjV9U3RgB"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              padding: "0.6rem 1.5rem",
              background: "var(--admin-surface)",
              color: "#A0622A",
              border: "1px solid #A0622A",
              borderRadius: "4px",
              fontSize: "0.85rem",
              cursor: "pointer",
              fontWeight: 500,
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
            }}
          >
            📅 Launch Calendar
          </a>
          <a
            href="https://clarity.microsoft.com/projects/view/xivm4b8y1m/dashboard"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              padding: "0.6rem 1.5rem",
              background: "var(--admin-surface)",
              color: "#A0622A",
              border: "1px solid #A0622A",
              borderRadius: "4px",
              fontSize: "0.85rem",
              cursor: "pointer",
              fontWeight: 500,
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
            }}
          >
            🎥 Session Recordings
          </a>
          <button
            onClick={() => router.push("/admin/site-images")}
            style={{
              padding: "0.6rem 1.5rem",
              background: "var(--admin-surface)",
              color: "#A0622A",
              border: "1px solid #A0622A",
              borderRadius: "4px",
              fontSize: "0.85rem",
              cursor: "pointer",
              fontWeight: 500,
            }}
          >
            🖼 Manage Site Images
          </button>
          <button
            onClick={() => router.push("/admin/ugc")}
            style={{
              padding: "0.6rem 1.5rem",
              background: "var(--admin-surface)",
              color: "#A0622A",
              border: "1px solid #A0622A",
              borderRadius: "4px",
              fontSize: "0.85rem",
              cursor: "pointer",
              fontWeight: 500,
            }}
          >
            📸 Customer Photos
          </button>
          <button
            onClick={() => router.push("/admin/category-hero")}
            style={{
              padding: "0.6rem 1.5rem",
              background: "var(--admin-surface)",
              color: "#A0622A",
              border: "1px solid #A0622A",
              borderRadius: "4px",
              fontSize: "0.85rem",
              cursor: "pointer",
              fontWeight: 500,
            }}
          >
            🎯 Category Hero Position
          </button>
          <button
            onClick={() => router.push("/admin/product-order")}
            style={{
              padding: "0.6rem 1.5rem",
              background: "var(--admin-surface)",
              color: "#A0622A",
              border: "1px solid #A0622A",
              borderRadius: "4px",
              fontSize: "0.85rem",
              cursor: "pointer",
              fontWeight: 500,
            }}
          >
            ↕️ Category &amp; Product Order
          </button>
          <button
            onClick={() => router.push("/admin/product/new")}
            style={{
              padding: "0.6rem 1.5rem",
              background: "#A0622A",
              color: "#fff",
              border: "none",
              borderRadius: "4px",
              fontSize: "0.85rem",
              cursor: "pointer",
              fontWeight: 500,
            }}
          >
            + Add New Product
          </button>
        </div>

        {loading && <p style={{ color: "var(--admin-muted)" }}>Loading products...</p>}
        {error && <p style={{ color: "#c0392b" }}>{error}</p>}

        {!loading && !error && products.length === 0 && (
          <p style={{ color: "var(--admin-muted)" }}>No products found.</p>
        )}

        {!loading && products.length > 0 && (
          <label style={{ display: "inline-flex", alignItems: "center", gap: "0.6rem", marginBottom: "1.5rem", padding: "0.6rem 1rem", background: "var(--admin-surface)", border: "1px solid var(--admin-border)", borderRadius: "6px", fontSize: "0.85rem", fontWeight: 500, color: "var(--admin-text)", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={products.every(isFast)}
              onChange={(e) => setFast(products, e.target.checked)}
              style={{ width: "18px", height: "18px", accentColor: "#A0622A", cursor: "pointer" }}
            />
            Ship fast to North America — select all products
          </label>
        )}

        {!loading && products.length > 0 && (
          <section aria-label="Product search and filters" style={{ marginBottom: "1.5rem", padding: "1rem", border: "1px solid var(--admin-border)", borderRadius: "8px", background: "var(--admin-surface)" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.65rem", alignItems: "center" }}>
              <input aria-label="Search products" placeholder="Search name, ID or keywords…" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} style={{ ...filterStyle, flex: "1 1 240px", minWidth: 0 }} />
              <select aria-label="Filter by category" value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }} style={filterStyle}>
                <option value="">All categories</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select aria-label="Filter by status" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as CatalogStatus); setPage(1); }} style={filterStyle}>
                <option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
              </select>
              <select aria-label="Sort products" value={sort} onChange={(e) => { setSort(e.target.value as CatalogSort); setPage(1); }} style={filterStyle}>
                <option value="newest">Newest first</option><option value="category">Grouped by category</option><option value="name">Name A–Z</option>
              </select>
              {(query || categoryFilter || statusFilter !== "all") && <button style={pageButtonStyle} onClick={() => { setQuery(""); setCategoryFilter(""); setStatusFilter("all"); setPage(1); }}>Clear filters</button>}
            </div>
            <div style={{ marginTop: "0.8rem", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap", fontSize: "0.8rem", color: "var(--admin-muted)" }}>
              <span role="status">{result.total ? `Showing ${result.start + 1}–${result.start + result.items.length} of ${result.total} matching products` : "No matching products"} · {products.length} in catalog</span>
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                <button style={pageButtonStyle} disabled={result.page <= 1} onClick={() => changePage(result.page - 1)}>Previous</button>
                <span>Page {result.page} of {result.pages}</span>
                <button style={pageButtonStyle} disabled={result.page >= result.pages} onClick={() => changePage(result.page + 1)}>Next</button>
              </div>
            </div>
          </section>
        )}

        {result.groups.map(({ category, items }) => (
          <div key={category} style={{ marginBottom: "2.5rem" }}>
            {/* Category header */}
            <div style={{
              display: "flex",
              alignItems: "center",
              gap: "0.75rem",
              marginBottom: "1rem",
            }}>
              <h2 style={{
                margin: 0,
                fontSize: "0.7rem",
                fontWeight: 700,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: "var(--admin-muted)",
              }}>
                {category}
              </h2>
              <span style={{
                fontSize: "0.65rem",
                color: "var(--admin-muted2)",
                background: "var(--admin-surface2)",
                border: "1px solid var(--admin-border)",
                borderRadius: "10px",
                padding: "0.1rem 0.5rem",
              }}>
                {items.length} on page
              </span>
              {category !== "Products" && <label style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", fontSize: "0.7rem", color: "var(--admin-muted)", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={products.filter((p) => p.category === category).every(isFast)}
                  onChange={(e) => setFast(products.filter((p) => p.category === category), e.target.checked)}
                  style={{ width: "16px", height: "16px", accentColor: "#A0622A", cursor: "pointer" }}
                />
                Fast to North America: select all {category} ({products.filter((p) => p.category === category).length})
              </label>}
              <div style={{ flex: 1, height: "1px", background: "var(--admin-border)" }} />
            </div>

            {/* Product grid */}
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
              gap: "1.25rem",
            }}>
              {items.map((product) => (
                <ProductCard key={`${product.id}-${product.price}-${product.salePercent ?? 0}-${product.images[0] ?? ""}`} product={product} isDeleting={deleting === product.id} fast={isFast(product)} fastDirty={product.id in fastEdits} onDelete={deleteProduct} onPrice={setProductPrice} onSale={setSalePercent} onFast={(p, value) => setFast([p], value)} onEdit={openProduct} onToggle={toggleActive} />
              ))}
            </div>
          </div>
        ))}
        {result.pages > 1 && (
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "0.75rem", margin: "1.5rem 0 4rem", color: "var(--admin-muted)", fontSize: "0.85rem" }}>
            <button style={pageButtonStyle} disabled={result.page <= 1} onClick={() => changePage(result.page - 1)}>Previous</button>
            Page {result.page} of {result.pages}
            <button style={pageButtonStyle} disabled={result.page >= result.pages} onClick={() => changePage(result.page + 1)}>Next</button>
          </div>
        )}
      </div>

      {/* Save-all bar: appears as soon as anything is ticked/unticked, stays at the bottom of the screen */}
      {(Object.keys(fastEdits).length > 0 || fastSaved) && (
        <div style={{
          position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 50,
          background: "var(--admin-surface)", borderTop: "2px solid #A0622A",
          padding: "0.9rem 2rem", display: "flex", alignItems: "center", justifyContent: "center", gap: "1rem", flexWrap: "wrap",
          boxShadow: "0 -4px 16px rgba(0,0,0,0.08)",
        }}>
          {Object.keys(fastEdits).length > 0 ? (
            <>
              <span style={{ fontSize: "0.85rem", color: "var(--admin-text)" }}>
                {Object.keys(fastEdits).length} unsaved shipping {Object.keys(fastEdits).length === 1 ? "change" : "changes"}
              </span>
              <button
                onClick={() => setFastEdits({})}
                disabled={savingFast}
                style={{ padding: "0.6rem 1.2rem", background: "transparent", color: "var(--admin-muted)", border: "1px solid var(--admin-border2)", borderRadius: "4px", fontSize: "0.85rem", cursor: "pointer" }}
              >
                Discard
              </button>
              <button
                onClick={saveFastAll}
                disabled={savingFast}
                style={{ padding: "0.6rem 2rem", background: "#A0622A", color: "#fff", border: "none", borderRadius: "4px", fontSize: "0.9rem", fontWeight: 600, cursor: savingFast ? "wait" : "pointer", opacity: savingFast ? 0.7 : 1 }}
              >
                {savingFast ? "Saving…" : "Save all"}
              </button>
            </>
          ) : (
            <>
              <span style={{ fontSize: "0.85rem", color: "#065f46" }}>✓ Saved. The site updates in a few minutes.</span>
              <button onClick={() => setFastSaved(false)} style={{ padding: "0.4rem 1rem", background: "transparent", color: "var(--admin-muted)", border: "1px solid var(--admin-border2)", borderRadius: "4px", fontSize: "0.8rem", cursor: "pointer" }}>OK</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
