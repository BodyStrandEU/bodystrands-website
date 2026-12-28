"use client";

import { useEffect, useState, useCallback, use, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CATEGORIES, type Category, type Product, GIFT_TAGS, suggestGiftTags } from "@/lib/products";
import ProductSeoPanel from "@/components/admin/ProductSeoPanel";
import ProductFAQEditor from "@/components/admin/ProductFAQEditor";
import { cleanProductFAQs } from "@/lib/product-faq";

// ─── Sortable image item ──────────────────────────────────────────────────────

interface HeroBadge {
  label: string;
  active: boolean;
  activeColor: string;
  onClick: () => void;
}

interface SortableImageProps {
  id: string;
  url: string;
  onDelete: (url: string) => void;
  onExpand: (url: string) => void;
  localPreview?: string;
  heroBadges?: HeroBadge[];
}

function SortableImage({ id, url, onDelete, onExpand, localPreview, heroBadges }: SortableImageProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    position: "relative",
    cursor: "grab",
  };

  // localPreview = blob URL kept alive for just-uploaded files (real URL 404s until the site redeploys)
  // Etsy CDN images use /_next/image proxy (domain is in remotePatterns)
  // Local paths served directly
  const displaySrc = localPreview
    ?? (url.startsWith("http") ? `/_next/image?url=${encodeURIComponent(url)}&w=256&q=75` : url);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <div style={{
        width: "100px",
        height: "100px",
        border: "1px solid var(--admin-border)",
        borderRadius: "4px",
        overflow: "hidden",
        position: "relative",
        background: "var(--admin-surface2)",
      }}>
        {url.endsWith(".mp4") || url.endsWith(".mov") ? (
          <video
            src={localPreview ?? url}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
            muted
          />
        ) : failedSrc === displaySrc ? (
          <div role="status" style={{ height: "100%", display: "grid", placeItems: "center", textAlign: "center", padding: "0.5rem", fontSize: "0.65rem", color: "var(--admin-muted)" }}>Image unavailable.<br />Refresh after deployment.</div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={displaySrc}
            alt=""
            decoding="async"
            onError={() => setFailedSrc(displaySrc)}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
            draggable={false}
          />
        )}
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onDelete(url);
          }}
          style={{
            position: "absolute",
            top: "2px",
            right: "2px",
            width: "20px",
            height: "20px",
            background: "rgba(0,0,0,0.7)",
            color: "#fff",
            border: "none",
            borderRadius: "50%",
            cursor: "pointer",
            fontSize: "12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            lineHeight: 1,
          }}
        >
          ×
        </button>
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onExpand(localPreview ?? url);
          }}
          title="View larger"
          style={{
            position: "absolute",
            top: "2px",
            left: "2px",
            width: "20px",
            height: "20px",
            background: "rgba(0,0,0,0.7)",
            color: "#fff",
            border: "none",
            borderRadius: "50%",
            cursor: "pointer",
            fontSize: "11px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            lineHeight: 1,
          }}
        >
          ⤢
        </button>
        {/* Inline hero/main badge buttons — only shown in gallery mode */}
        {heroBadges && heroBadges.length > 0 && (
          <div style={{ position: "absolute", bottom: "2px", left: "2px", display: "flex", gap: "2px" }}>
            {heroBadges.map((badge) => (
              <button
                key={badge.label}
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => { e.stopPropagation(); badge.onClick(); }}
                title={badge.active ? `Currently set as ${badge.label}` : `Set as ${badge.label}`}
                style={{
                  width: "20px",
                  height: "20px",
                  borderRadius: "3px",
                  border: badge.active ? `1px solid ${badge.activeColor}` : "1px solid rgba(255,255,255,0.3)",
                  background: badge.active ? badge.activeColor : "rgba(0,0,0,0.55)",
                  color: "#fff",
                  fontSize: "9px",
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  lineHeight: 1,
                  letterSpacing: 0,
                  transition: "all 0.12s",
                }}
              >
                {badge.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Lightbox — click an image's ⤢ button to view it full-size ───────────────

function ImageLightbox({ url, onClose }: { url: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const isVideo = url.endsWith(".mp4") || url.endsWith(".mov");

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.85)",
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "2rem",
      }}
    >
      <button
        onClick={onClose}
        title="Close"
        style={{
          position: "absolute",
          top: "1.25rem",
          right: "1.25rem",
          width: "36px",
          height: "36px",
          background: "rgba(255,255,255,0.1)",
          color: "#fff",
          border: "1px solid rgba(255,255,255,0.3)",
          borderRadius: "50%",
          cursor: "pointer",
          fontSize: "1.1rem",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          lineHeight: 1,
        }}
      >
        ×
      </button>
      {isVideo ? (
        <video
          src={url}
          controls
          autoPlay
          onClick={(e) => e.stopPropagation()}
          style={{ maxWidth: "90vw", maxHeight: "90vh", borderRadius: "4px" }}
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          onClick={(e) => e.stopPropagation()}
          style={{ maxWidth: "90vw", maxHeight: "90vh", objectFit: "contain", borderRadius: "4px" }}
        />
      )}
    </div>
  );
}

// ─── Image section with dnd ───────────────────────────────────────────────────

type UploadBatchResult = { url: string | null; error?: string };

interface ImageSectionProps {
  title: string;
  images: string[];
  onChange: (images: string[]) => void;
  onUploadBatch: (files: File[]) => Promise<UploadBatchResult[]>;
}

function ImageSection({ title, images, onChange, onUploadBatch }: ImageSectionProps) {
  const [dragOver, setDragOver] = useState(false);
  // pending: blob preview URLs shown while GitHub upload is in flight
  const [pending, setPending] = useState<{ id: string; previewUrl: string }[]>([]);
  // localPreviews: blob URLs kept alive after upload — real path 404s until the site redeploys
  const [localPreviews, setLocalPreviews] = useState<Record<string, string>>({});
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const busyRef = useRef(false);
  const imagesRef = useRef(images);
  useEffect(() => { imagesRef.current = images; }, [images]);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = images.indexOf(active.id as string);
      const newIndex = images.indexOf(over.id as string);
      onChange(arrayMove(images, oldIndex, newIndex));
    }
  }

  function confirmDelete(url: string) {
    onChange(images.filter((img) => img !== url));
  }

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0 || busyRef.current) return;
    if (files.length > 30) { alert("Please select no more than 30 files at once."); return; }
    busyRef.current = true;
    const items = Array.from(files).map((file) => ({
      id: crypto.randomUUID(),
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setPending(items.map(({ id, previewUrl }) => ({ id, previewUrl })));
    try {
      const results = await onUploadBatch(items.map(item => item.file));
      const urls: string[] = [];
      const failures: string[] = [];
      const previews: Record<string, string> = {};
      items.forEach((item, i) => {
        const result = results[i];
        if (result?.url) {
          urls.push(result.url);
          previews[result.url] = item.previewUrl;
        } else {
          URL.revokeObjectURL(item.previewUrl);
          failures.push(`${item.file.name}: ${result?.error ?? "Upload failed"}`);
        }
      });
      setLocalPreviews(prev => ({ ...prev, ...previews }));
      if (urls.length) onChange([...imagesRef.current, ...urls]);
      if (failures.length) alert(`Some files could not be uploaded:\n${failures.join("\n")}`);
    } catch (err) {
      items.forEach(item => URL.revokeObjectURL(item.previewUrl));
      alert(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setPending([]);
      busyRef.current = false;
    }
  }

  const isUploading = pending.length > 0;

  return (
    <div style={{ marginBottom: "1.5rem" }}>
      <h4 style={{ margin: "0 0 0.75rem", fontSize: "0.85rem", fontWeight: 600, color: "var(--admin-text2)" }}>
        {title}
      </h4>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={images} strategy={rectSortingStrategy}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.75rem" }}>
            {images.map((url) => (
              <SortableImage key={url} id={url} url={url} onDelete={confirmDelete} onExpand={setLightboxUrl} localPreview={localPreviews[url]} />
            ))}
            {/* Uploading previews */}
            {pending.map((p) => (
              <div key={p.id} style={{ width: "100px", height: "100px", border: "1px solid var(--admin-border)", borderRadius: "4px", overflow: "hidden", position: "relative", background: "var(--admin-surface2)" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.previewUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.35)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <span style={{ color: "#fff", fontSize: "0.55rem", letterSpacing: "0.08em", textTransform: "uppercase" }}>Uploading…</span>
                </div>
              </div>
            ))}
          </div>
        </SortableContext>
      </DndContext>

      {/* Upload zone */}
      <label
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void handleFiles(e.dataTransfer.files);
        }}
        style={{
          display: "block",
          padding: "1rem",
          border: `2px dashed ${dragOver ? "#A0622A" : "var(--admin-border2)"}`,
          borderRadius: "4px",
          textAlign: "center",
          cursor: isUploading ? "wait" : "pointer",
          background: dragOver ? "#fdf6f0" : "var(--admin-bg)",
          transition: "all 0.15s",
        }}
      >
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
          multiple
          style={{ display: "none" }}
          onChange={(e) => { void handleFiles(e.target.files); e.target.value = ""; }}
          disabled={isUploading}
        />
        <span style={{ fontSize: "0.78rem", color: "var(--admin-muted)" }}>
          {isUploading ? "Uploading..." : "Drop multiple files here or click to select (up to 30, 20 MB each)"}
        </span>
      </label>

      {lightboxUrl && <ImageLightbox url={lightboxUrl} onClose={() => setLightboxUrl(null)} />}
    </div>
  );
}

// ─── Gallery section (unified mode) — images with inline hero badges ─────────

const VARIANT_BADGE_COLORS: Record<string, string> = {
  "Gold Tone":       "#C8A84B",
  "Silver Tone":     "#9ca3af",
  "Silver Plated":   "#9ca3af",
  "Stainless Steel": "#6b7280",
};

// Shortest prefix that uniquely identifies this variant among all variants
function variantBadgeLabel(v: string, all: string[]): string {
  for (let len = 1; len <= v.length; len++) {
    const candidate = v.slice(0, len);
    if (all.every((other) => other === v || !other.toLowerCase().startsWith(candidate.toLowerCase()))) {
      return candidate;
    }
  }
  return v.slice(0, 2);
}

interface GallerySectionProps {
  images: string[];
  variants: string[];
  variantHeroes: Record<string, string>;
  onReorder: (imgs: string[]) => void;
  onUploadBatch: (files: File[]) => Promise<UploadBatchResult[]>;
  onSetHero: (variant: string, img: string) => void;
}

function GallerySection({
  images,
  variants,
  variantHeroes,
  onReorder,
  onUploadBatch,
  onSetHero,
}: GallerySectionProps) {
  const [dragOver, setDragOver] = useState(false);
  const [pending, setPending] = useState<{ id: string; previewUrl: string }[]>([]);
  const [localPreviews, setLocalPreviews] = useState<Record<string, string>>({});
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const busyRef = useRef(false);
  const imagesRef = useRef(images);
  useEffect(() => { imagesRef.current = images; }, [images]);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = images.indexOf(active.id as string);
      const newIndex = images.indexOf(over.id as string);
      onReorder(arrayMove(images, oldIndex, newIndex));
    }
  }

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0 || busyRef.current) return;
    if (files.length > 30) { alert("Please select no more than 30 files at once."); return; }
    busyRef.current = true;
    const items = Array.from(files).map((file) => ({
      id: crypto.randomUUID(),
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setPending(items.map(({ id, previewUrl }) => ({ id, previewUrl })));
    try {
      const results = await onUploadBatch(items.map(item => item.file));
      const urls: string[] = [];
      const failures: string[] = [];
      const previews: Record<string, string> = {};
      items.forEach((item, i) => {
        const result = results[i];
        if (result?.url) {
          urls.push(result.url);
          previews[result.url] = item.previewUrl;
        } else {
          URL.revokeObjectURL(item.previewUrl);
          failures.push(`${item.file.name}: ${result?.error ?? "Upload failed"}`);
        }
      });
      setLocalPreviews(prev => ({ ...prev, ...previews }));
      if (urls.length) onReorder([...imagesRef.current, ...urls]);
      if (failures.length) alert(`Some files could not be uploaded:\n${failures.join("\n")}`);
    } catch (err) {
      items.forEach(item => URL.revokeObjectURL(item.previewUrl));
      alert(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setPending([]);
      busyRef.current = false;
    }
  }

  const isUploading = pending.length > 0;

  return (
    <div style={{ marginBottom: "1.5rem" }}>
      <h4 style={{ margin: "0 0 0.4rem", fontSize: "0.85rem", fontWeight: 600, color: "var(--admin-text2)" }}>
        All Images (drag to reorder)
      </h4>
      <p style={{ margin: "0 0 0.75rem", fontSize: "0.72rem", color: "var(--admin-muted)" }}>
        First image = shop card thumbnail. Drag to reorder.
        {variants.length > 0 && <> Click <strong>{variants.map(v => variantBadgeLabel(v, variants)).join(" / ")}</strong> to set the hero shown when a buyer picks that tone.</>}
      </p>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={images} strategy={rectSortingStrategy}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.75rem" }}>
            {images.map((url) => {
              const badges: HeroBadge[] = variants.map((v) => ({
                label: variantBadgeLabel(v, variants),
                active: variantHeroes[v] === url,
                activeColor: VARIANT_BADGE_COLORS[v] ?? "#A0622A",
                onClick: () => onSetHero(v, url),
              }));
              return (
                <SortableImage
                  key={url}
                  id={url}
                  url={url}
                  onDelete={(img) => onReorder(images.filter((x) => x !== img))}
                  onExpand={setLightboxUrl}
                  localPreview={localPreviews[url]}
                  heroBadges={badges}
                />
              );
            })}
            {pending.map((p) => (
              <div key={p.id} style={{ width: "100px", height: "100px", border: "1px solid var(--admin-border)", borderRadius: "4px", overflow: "hidden", position: "relative", background: "var(--admin-surface2)" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.previewUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.35)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <span style={{ color: "#fff", fontSize: "0.55rem", letterSpacing: "0.08em", textTransform: "uppercase" }}>Uploading…</span>
                </div>
              </div>
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <label
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); void handleFiles(e.dataTransfer.files); }}
        style={{
          display: "block",
          padding: "1rem",
          border: `2px dashed ${dragOver ? "#A0622A" : "var(--admin-border2)"}`,
          borderRadius: "4px",
          textAlign: "center",
          cursor: isUploading ? "wait" : "pointer",
          background: dragOver ? "#fdf6f0" : "var(--admin-bg)",
          transition: "all 0.15s",
        }}
      >
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
          multiple
          style={{ display: "none" }}
          onChange={(e) => { void handleFiles(e.target.files); e.target.value = ""; }}
          disabled={isUploading}
        />
        <span style={{ fontSize: "0.78rem", color: "var(--admin-muted)" }}>
          {isUploading ? "Uploading..." : "Drop multiple files here or click to select (up to 30, 20 MB each)"}
        </span>
      </label>

      {lightboxUrl && <ImageLightbox url={lightboxUrl} onClose={() => setLightboxUrl(null)} />}
    </div>
  );
}

// ─── Video drop zone ─────────────────────────────────────────────────────────

// Stage each file independently, then publish all successful files in a single Git commit.
async function uploadImageBatch(files: File[]): Promise<UploadBatchResult[]> {
  const results: UploadBatchResult[] = files.map(() => ({ url: null }));
  const staged: ({ sha: string; filename: string; receipt: string; expires: number } | null)[] = files.map(() => null);
  let cursor = 0;
  async function worker() {
    while (cursor < files.length) {
      const i = cursor++;
      try {
        const form = new FormData();
        form.append("file", files[i]);
        const response = await fetch("/api/admin/product-images", { method: "POST", body: form });
        const data = await response.json() as { sha?: string; filename?: string; receipt?: string; expires?: number; error?: string };
        if (!response.ok || !data.sha || !data.filename || !data.receipt || typeof data.expires !== "number") throw new Error(data.error || "Could not stage file");
        staged[i] = { sha: data.sha, filename: data.filename, receipt: data.receipt, expires: data.expires };
      } catch (error) {
        results[i].error = error instanceof Error ? error.message : "Could not stage file";
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, files.length) }, worker));
  const indexes = staged.flatMap((item, i) => item ? [i] : []);
  if (!indexes.length) return results;
  try {
    const commit = () => fetch("/api/admin/product-images", {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({ files: indexes.map(i => staged[i]) }),
    });
    let response = await commit();
    let data = await response.json() as { urls?: string[]; error?: string };
    // Previews stay pending during a bounded retry; the same staged receipts can be reused.
    if (response.status === 409) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      response = await commit();
      data = await response.json() as { urls?: string[]; error?: string };
    }
    if (!response.ok || !data.urls || data.urls.length !== indexes.length) throw new Error(data.error || "Could not publish images");
    indexes.forEach((i, index) => { results[i] = { url: data.urls![index] }; });
  } catch (error) {
    indexes.forEach(i => { results[i].error = error instanceof Error ? error.message : "Could not publish images"; });
  }
  return results;
}

interface VideoDropZoneProps {
  value: string;
  onChange: (path: string) => void;
}

function VideoDropZone({ value, onChange }: VideoDropZoneProps) {
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [progress, setProgress] = useState("");

  async function handleFile(file: File) {
    setUploadError("");
    setUploading(true);
    try {
      const mb = (file.size / 1024 / 1024).toFixed(1);
      // Steps 1+2 are retried together: Cloudflare's direct-upload URL is one-time, so every
      // retry asks for a fresh one. A dropped connection ("Failed to fetch") used to kill the
      // whole upload and force the user to re-pick the file 2-3 times.
      let streamUrl = "";
      let uid = "";
      let lastErr = "";
      for (let attempt = 1; attempt <= 4; attempt++) {
        const tag = attempt > 1 ? ` (retry ${attempt - 1}/3)` : "";
        let step = "preparing upload";
        try {
          // Step 1: get a one-time direct upload URL from Cloudflare via our API (tiny request, no file bytes)
          setProgress(`Preparing upload (${mb} MB)…${tag}`);
          const urlRes = await fetch("/api/admin/stream-upload", { cache: "no-store" });
          if (!urlRes.ok) {
            const err = await urlRes.json().catch(() => ({})) as { error?: string };
            if (urlRes.status === 401) throw Object.assign(new Error("Session expired — log in again"), { fatal: true });
            throw new Error(err.error ?? `Failed to get upload URL (${urlRes.status})`);
          }
          const got = await urlRes.json() as { uploadURL: string; streamUrl: string; uid: string };

          // Step 2: POST file directly to Cloudflare — bypasses the Worker entirely, no size limit
          step = "uploading to Cloudflare";
          setProgress(`Uploading ${mb} MB directly to Cloudflare…${tag}`);
          const form = new FormData();
          form.append("file", file, file.name);
          const cfRes = await fetch(got.uploadURL, { method: "POST", body: form });
          if (!cfRes.ok) throw new Error(`Cloudflare rejected upload (${cfRes.status})`);

          streamUrl = got.streamUrl;
          uid = got.uid;
          break;
        } catch (e) {
          if ((e as { fatal?: boolean }).fatal) throw e;
          lastErr = `${e instanceof Error ? e.message : "failed"} while ${step}`;
          if (attempt < 4) {
            setProgress(`Connection hiccup (${lastErr}) — retrying…`);
            await new Promise((r) => setTimeout(r, attempt * 1500));
          }
        }
      }
      if (!uid) throw new Error(`Upload failed after 4 tries: ${lastErr}. Check your connection and try again.`);

      // Step 3: Enable MP4 downloads so /downloads/default.mp4 URL works on the product page.
      // Cloudflare hasn't necessarily finished processing the video the instant the upload POST
      // returns, so this call can fail if the video isn't "ready" yet — retry with backoff instead
      // of firing once and silently moving on (that's how prior uploads ended up with dead videos).
      let enabled = false;
      for (let attempt = 1; attempt <= 8 && !enabled; attempt++) {
        setProgress(`Enabling MP4 playback… (attempt ${attempt}/8)`);
        try {
          const enableRes = await fetch("/api/admin/stream-enable-mp4", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ uid }),
          });
          if (enableRes.ok) enabled = true;
        } catch { /* network blip — fall through to retry */ }
        if (!enabled && attempt < 8) {
          await new Promise((r) => setTimeout(r, attempt * 3000));
        }
      }
      if (!enabled) {
        throw new Error("Video uploaded but Cloudflare hasn't finished processing it yet — MP4 playback could not be enabled. Try re-saving this field in a minute.");
      }

      onChange(streamUrl);
      setProgress("");
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed");
      setProgress("");
    } finally {
      setUploading(false);
    }
  }

  const inputSt: React.CSSProperties = {
    width: "100%", padding: "0.5rem 0.75rem", border: "1px solid var(--admin-border2)",
    borderRadius: "4px", fontSize: "0.85rem", color: "var(--admin-text)", background: "var(--admin-surface)", boxSizing: "border-box",
  };

  return (
    <div>
      <label
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files[0];
          if (file) void handleFile(file);
        }}
        style={{
          display: "block", padding: "1.25rem",
          border: `2px dashed ${dragOver ? "#A0622A" : "var(--admin-border2)"}`,
          borderRadius: "4px", textAlign: "center",
          cursor: uploading ? "wait" : "pointer",
          background: dragOver ? "#fdf6f0" : "var(--admin-bg)",
          transition: "all 0.15s", marginBottom: "0.5rem",
        }}
      >
        <input
          type="file"
          accept="video/mp4,video/quicktime,.mp4,.mov"
          style={{ display: "none" }}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); }}
          disabled={uploading}
        />
        <div style={{ fontSize: "1.4rem", marginBottom: "0.25rem" }}>🎬</div>
        <span style={{ fontSize: "0.78rem", color: uploading ? "#A0622A" : "var(--admin-muted)" }}>
          {progress || (uploading ? "Uploading…" : "Drop video here or click to upload")}
        </span>
        <br />
        <span style={{ fontSize: "0.7rem", color: "var(--admin-muted2)" }}>
          Any size · .mp4 or .mov · uploads directly to Cloudflare Stream
        </span>
      </label>

      {uploadError && (
        <p style={{ fontSize: "0.75rem", color: "#991b1b", margin: "0 0 0.5rem", background: "#fee2e2", padding: "0.5rem 0.75rem", borderRadius: "4px" }}>
          {uploadError}
        </p>
      )}

      <input
        style={inputSt}
        value={value}
        onChange={(e) => { setUploadError(""); onChange(e.target.value); }}
        placeholder="/images/products/my-video.mp4"
      />

      {value && (
        <div style={{ marginTop: "0.5rem", display: "inline-flex", flexDirection: "column", gap: "0.4rem" }}>
          <video
            src={value}
            style={{ width: "100%", maxWidth: "200px", height: "auto", borderRadius: "4px", border: "1px solid var(--admin-border)" }}
            muted
            controls
          />
          <button
            type="button"
            onClick={() => { if (confirm("Remove this video?")) onChange(""); }}
            style={{
              padding: "0.3rem 0.75rem",
              background: "#fee2e2",
              color: "#991b1b",
              border: "1px solid #fca5a5",
              borderRadius: "4px",
              fontSize: "0.75rem",
              cursor: "pointer",
              alignSelf: "flex-start",
            }}
          >
            Remove video
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Size guide image drop zone ───────────────────────────────────────────────

interface SizeGuideDropZoneProps {
  value: string;
  onChange: (url: string) => void;
  onUpload: (file: File) => Promise<string>;
}

function SizeGuideDropZone({ value, onChange, onUpload }: SizeGuideDropZoneProps) {
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver]   = useState(false);
  const [error, setError]         = useState("");
  const [localPreview, setLocalPreview] = useState("");

  async function handleFile(file: File) {
    setError("");
    setUploading(true);
    setLocalPreview(URL.createObjectURL(file));
    try {
      const url = await onUpload(file);
      onChange(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
      setLocalPreview("");
    } finally {
      setUploading(false);
    }
  }

  if (value || localPreview) {
    return (
      <div style={{ display: "inline-flex", flexDirection: "column", gap: "0.5rem" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={localPreview || value}
          alt="Size guide"
          style={{ width: "160px", height: "160px", objectFit: "cover", borderRadius: "4px", border: "1px solid var(--admin-border)" }}
        />
        <button
          type="button"
          onClick={() => { setLocalPreview(""); onChange(""); }}
          style={{ padding: "0.3rem 0.75rem", background: "#fee2e2", color: "#991b1b", border: "1px solid #fca5a5", borderRadius: "4px", fontSize: "0.75rem", cursor: "pointer", alignSelf: "flex-start" }}
        >
          Remove
        </button>
      </div>
    );
  }

  return (
    <div>
      <label
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files[0];
          if (file) void handleFile(file);
        }}
        style={{
          display: "block", padding: "1.25rem",
          border: `2px dashed ${dragOver ? "#A0622A" : "var(--admin-border2)"}`,
          borderRadius: "4px", textAlign: "center",
          cursor: uploading ? "wait" : "pointer",
          background: dragOver ? "#fdf6f0" : "var(--admin-bg)",
          transition: "all 0.15s",
        }}
      >
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          style={{ display: "none" }}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); }}
          disabled={uploading}
        />
        <span style={{ fontSize: "0.78rem", color: uploading ? "#A0622A" : "var(--admin-muted)" }}>
          {uploading ? "Uploading…" : "Drop sizing image here or click to upload"}
        </span>
      </label>
      {error && (
        <p style={{ fontSize: "0.75rem", color: "#991b1b", margin: "0.5rem 0 0" }}>{error}</p>
      )}
    </div>
  );
}

// ─── Sortable variant block ───────────────────────────────────────────────────

interface SortableVariantBlockProps {
  variant: string;
  images: string[];
  videoValue: string;
  isFirst: boolean;
  onImagesChange: (imgs: string[]) => void;
  onVideoChange: (url: string) => void;
  onRemove: () => void;
  onUploadBatch: (files: File[]) => Promise<UploadBatchResult[]>;
}

function SortableVariantBlock({
  variant, images, videoValue, isFirst,
  onImagesChange, onVideoChange, onRemove, onUploadBatch,
}: SortableVariantBlockProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: variant });

  const blockStyle: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
    border: "1px solid var(--admin-border)",
    borderRadius: "6px",
    padding: "1rem",
    marginBottom: "1rem",
    background: isDragging ? "var(--admin-surface2)" : undefined,
  };

  const handleLabelStyle: React.CSSProperties = {
    display: "block",
    fontSize: "0.75rem",
    fontWeight: 600,
    color: "var(--admin-text2)",
    marginBottom: "0.35rem",
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  };

  return (
    <div ref={setNodeRef} style={blockStyle} {...attributes}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.75rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          {/* Drag handle — only this triggers drag, not clicks inside the block */}
          <div
            ref={setActivatorNodeRef}
            {...listeners}
            title="Drag to reorder"
            style={{
              cursor: isDragging ? "grabbing" : "grab",
              color: "var(--admin-muted2)",
              fontSize: "1rem",
              lineHeight: 1,
              padding: "0.2rem 0.1rem",
              userSelect: "none",
              touchAction: "none",
            }}
          >
            ⠿
          </div>
          <h3 style={{ margin: 0, fontSize: "0.85rem", fontWeight: 600, color: "var(--admin-text2)" }}>
            {variant}
          </h3>
          {isFirst && (
            <span style={{
              fontSize: "0.65rem",
              background: "#fef3c7",
              color: "#92400e",
              padding: "0.1rem 0.45rem",
              borderRadius: "10px",
              fontWeight: 600,
              letterSpacing: "0.03em",
            }}>
              Default
            </span>
          )}
        </div>
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onRemove}
          style={{ background: "none", border: "none", cursor: "pointer", color: "var(--admin-muted2)", fontSize: "0.75rem" }}
        >
          Remove variant
        </button>
      </div>

      <ImageSection
        title={`${variant} — Images (drag to reorder)`}
        images={images}
        onChange={onImagesChange}
        onUploadBatch={onUploadBatch}
      />

      <div>
        <label style={handleLabelStyle}>Video (optional)</label>
        <VideoDropZone value={videoValue} onChange={onVideoChange} />
      </div>
    </div>
  );
}

// ─── Main page ───────────────────────────────────────────────────────────────

type ProductForm = Omit<Product, "price"> & { price: string };

export default function ProductEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const isNew = id === "new";
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(0);
  const activeImageUploads = useRef(0);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  const emptyForm = (): ProductForm => ({
    id: "",
    name: "",
    price: "",
    currency: "EUR",
    category: "Body Chains" as Category,
    description: "",
    fullDescription: "",
    specs: [],
    variantGroups: [],
    images: [],
    gallery: undefined,
    variantImages: {},
    variantHeroes: {},
    video: "",
    variantVideos: {},
    featured: false,
    variants: [],
    active: true,
  });

  const [form, setForm] = useState<ProductForm>(emptyForm());
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [rawPrices, setRawPrices] = useState<Record<number, string>>({});

  useEffect(() => {
    fetch("/api/admin/products")
      .then((r) => {
        if (r.status === 401) { router.push("/admin/login"); return null; }
        return r.json() as Promise<Product[]>;
      })
      .then((data) => {
        if (!data) return;
        setAllProducts(data);
        if (!isNew) {
          const found = data.find((p) => p.id === id);
          if (found) {
            setForm({
              ...found,
              price: String(found.price),
              fullDescription: found.fullDescription ?? "",
              video: found.video ?? "",
              gallery: found.gallery,
              variantImages: found.variantImages ?? {},
              variantHeroes: found.variantHeroes ?? {},
              variantVideos: found.variantVideos ?? {},
              variants: found.variants ?? [],
              specs: found.specs ?? [],
              variantGroups: found.variantGroups ?? [],
            });
          } else {
            setError("Product not found");
          }
        }
      })
      .catch(() => setError("Failed to load products"))
      .finally(() => setLoading(false));
  }, [id, isNew, router]);

  const uploadBatch = useCallback(async (files: File[]): Promise<UploadBatchResult[]> => {
    activeImageUploads.current++;
    setUploadingImages(activeImageUploads.current);
    try { return await uploadImageBatch(files); }
    finally {
      activeImageUploads.current--;
      setUploadingImages(activeImageUploads.current);
    }
  }, []);
  const uploadFile = useCallback(async (file: File): Promise<string> => {
    const [result] = await uploadBatch([file]);
    if (!result.url) throw new Error(result.error || "Upload failed");
    return result.url;
  }, [uploadBatch]);

  async function handleSave() {
    if (activeImageUploads.current > 0) { setError("Wait for the photo uploads to finish before saving."); return; }
    setError("");
    setSaving(true);
    setSuccess(false);

    try {
      // Validate
      if (!form.name.trim()) { setError("Name is required"); setSaving(false); return; }
      if (!form.id.trim()) { setError("ID is required"); setSaving(false); return; }
      if (!form.price || isNaN(Number(form.price))) { setError("Valid price is required"); setSaving(false); return; }

      const product: Product = {
        ...form,
        price: Number(form.price),
        dateAdded: form.dateAdded ?? (isNew ? new Date().toISOString() : undefined),
        fullDescription: form.fullDescription || undefined,
        faq: cleanProductFAQs(form.faq).length ? cleanProductFAQs(form.faq) : undefined,
        video: form.video || undefined,
        gallery: (form.gallery ?? []).length > 0 ? form.gallery : undefined,
        sizeGuideImage: form.sizeGuideImage || undefined,
        // In gallery mode, first image is always the shop card thumbnail
        images: form.gallery && form.gallery.length > 0 ? [form.gallery[0]] : form.images,
        variantImages: !form.gallery && Object.keys(form.variantImages ?? {}).length > 0 ? form.variantImages : undefined,
        variantHeroes: Object.keys(form.variantHeroes ?? {}).length > 0 ? form.variantHeroes : undefined,
        variantVideos: Object.keys(form.variantVideos ?? {}).length > 0 ? form.variantVideos : undefined,
        variants: (form.variants ?? []).length > 0 ? form.variants : undefined,
        specs: (form.specs ?? []).length > 0 ? form.specs : undefined,
        variantGroups: (form.variantGroups ?? []).length > 0 ? form.variantGroups : undefined,
      };

      let updated: Product[];
      if (isNew) {
        if (allProducts.find((p) => p.id === product.id)) {
          setError("A product with this ID already exists");
          setSaving(false);
          return;
        }
        updated = [...allProducts, product];
      } else {
        updated = allProducts.map((p) => (p.id === product.id ? product : p));
      }

      const res = await fetch("/api/admin/products", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updated),
      });

      if (!res.ok) {
        const data = await res.json() as { error?: string };
        throw new Error(data.error ?? "Save failed");
      }

      setSuccess(true);
      setAllProducts(updated);
      if (isNew) {
        router.push(`/admin/product/${product.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  function updateVariantImages(variant: string, images: string[]) {
    setForm((f) => ({
      ...f,
      variantImages: { ...(f.variantImages ?? {}), [variant]: images },
    }));
  }

  function updateVariantVideo(variant: string, url: string) {
    setForm((f) => ({
      ...f,
      variantVideos: { ...(f.variantVideos ?? {}), [variant]: url },
    }));
  }

  function addVariant() {
    const name = prompt("Variant name (e.g. Gold Tone):");
    if (!name?.trim()) return;
    setForm((f) => ({
      ...f,
      variants: [...(f.variants ?? []), name.trim()],
      variantImages: { ...(f.variantImages ?? {}), [name.trim()]: [] },
    }));
  }

  function removeVariant(name: string) {
    if (activeImageUploads.current > 0) { alert("Wait for the photos to finish uploading."); return; }
    if (!confirm(`Remove variant "${name}"?`)) return;
    setForm((f) => {
      const vi = { ...(f.variantImages ?? {}) };
      const vv = { ...(f.variantVideos ?? {}) };
      delete vi[name];
      delete vv[name];
      return {
        ...f,
        variants: (f.variants ?? []).filter((v) => v !== name),
        variantImages: vi,
        variantVideos: vv,
      };
    });
  }

  const variantSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  function handleVariantDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const variants = form.variants ?? [];
    const oldIndex = variants.indexOf(active.id as string);
    const newIndex = variants.indexOf(over.id as string);
    if (oldIndex === -1 || newIndex === -1) return;

    const newVariants = arrayMove(variants, oldIndex, newIndex);

    // Rebuild both maps in the new order — Object.values() on the saved JSON must
    // return the first variant's data first, so insertion order matters here.
    const vi = form.variantImages ?? {};
    const vv = form.variantVideos ?? {};
    const newVariantImages: Record<string, string[]> = {};
    const newVariantVideos: Record<string, string> = {};
    for (const v of newVariants) {
      if (vi[v] !== undefined) newVariantImages[v] = vi[v];
      if (vv[v] !== undefined) newVariantVideos[v] = vv[v];
    }

    setForm((f) => ({
      ...f,
      variants: newVariants,
      variantImages: newVariantImages,
      variantVideos: newVariantVideos,
    }));
  }

  function addSpec() {
    setForm((f) => ({ ...f, specs: [...(f.specs ?? []), { label: "", value: "" }] }));
  }

  function updateSpec(index: number, field: "label" | "value", value: string) {
    setForm((f) => {
      const specs = [...(f.specs ?? [])];
      specs[index] = { ...specs[index], [field]: value };
      return { ...f, specs };
    });
  }

  function removeSpec(index: number) {
    setForm((f) => ({ ...f, specs: (f.specs ?? []).filter((_, i) => i !== index) }));
  }

  function addVariantGroup() {
    const typeChoice = prompt("Selector type:\n\n1 = Options (buttons customer clicks)\n2 = Text Box (customer types something)\n\nEnter 1 or 2:");
    const type: "options" | "text" = typeChoice === "2" ? "text" : "options";
    const label = prompt("Selector label (e.g. Size, Engraving Text, Butterfly Color):");
    if (!label?.trim()) return;
    if (type === "text") {
      const placeholder = prompt("Placeholder text shown inside the box (e.g. 'Enter your name'):") ?? "";
      setForm((f) => ({
        ...f,
        variantGroups: [...(f.variantGroups ?? []), { label: label.trim(), type: "text", placeholder }],
      }));
    } else {
      const raw = prompt(`Options for "${label.trim()}" — comma-separated (e.g. Small,Medium,Large):`);
      if (!raw?.trim()) return;
      const options = raw.split(",").map((o) => o.trim()).filter(Boolean);
      if (options.length === 0) return;
      setForm((f) => ({
        ...f,
        variantGroups: [...(f.variantGroups ?? []), { label: label.trim(), type: "options", options }],
      }));
    }
  }

  function removeVariantGroup(index: number) {
    setForm((f) => ({ ...f, variantGroups: (f.variantGroups ?? []).filter((_, i) => i !== index) }));
  }

  function updateVariantGroupOptions(index: number, raw: string) {
    const options = raw.split(",").map((o) => o.trim()).filter(Boolean);
    setForm((f) => {
      const vg = [...(f.variantGroups ?? [])];
      vg[index] = { ...vg[index], options };
      return { ...f, variantGroups: vg };
    });
  }

  function updateVariantGroupPlaceholder(index: number, value: string) {
    setForm((f) => {
      const vg = [...(f.variantGroups ?? [])];
      vg[index] = { ...vg[index], placeholder: value };
      return { ...f, variantGroups: vg };
    });
  }

  // optionPrices stored as "OptionName:price" comma-separated string for easy editing
  function parseOptionPrices(raw: string): Record<string, number> {
    const result: Record<string, number> = {};
    raw.split(",").forEach((pair) => {
      const [name, val] = pair.split(":").map((s) => s.trim());
      const num = parseFloat(val);
      if (name && !isNaN(num) && num > 0) result[name] = num;
    });
    return result;
  }

  function formatOptionPrices(prices?: Record<string, number>): string {
    if (!prices) return "";
    return Object.entries(prices).map(([k, v]) => `${k}:${v}`).join(", ");
  }

  function updateVariantGroupPrices(index: number, raw: string) {
    setForm((f) => {
      const vg = [...(f.variantGroups ?? [])];
      vg[index] = { ...vg[index], optionPrices: raw.trim() ? parseOptionPrices(raw) : undefined };
      return { ...f, variantGroups: vg };
    });
  }

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "0.5rem 0.75rem",
    border: "1px solid var(--admin-border2)",
    borderRadius: "4px",
    fontSize: "0.85rem",
    color: "var(--admin-text)",
    background: "var(--admin-surface)",
    boxSizing: "border-box",
  };

  const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: "0.75rem",
    fontWeight: 600,
    color: "var(--admin-text2)",
    marginBottom: "0.35rem",
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  };

  const sectionStyle: React.CSSProperties = {
    background: "var(--admin-surface)",
    border: "1px solid var(--admin-border)",
    borderRadius: "8px",
    padding: "1.5rem",
    marginBottom: "1.25rem",
  };

  if (loading) return (
    <div style={{ padding: "2rem", color: "var(--admin-muted)" }}>Loading...</div>
  );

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
        position: "sticky",
        top: 0,
        zIndex: 10,
      }}>
        <div>
          <button
            onClick={() => router.push("/admin/dashboard")}
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--admin-muted)", fontSize: "0.85rem", padding: 0 }}
          >
            ← Dashboard
          </button>
          <h1 style={{ margin: "0.25rem 0 0", fontSize: "1.1rem", fontWeight: 600, color: "var(--admin-text)" }}>
            {isNew ? "New Product" : form.name || "Edit Product"}
          </h1>
        </div>

        <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
          {success && (
            <span style={{ fontSize: "0.8rem", color: "#065f46", background: "#d1fae5", padding: "0.35rem 0.75rem", borderRadius: "4px" }}>
              Saved! Changes will be live in ~1 minute
            </span>
          )}
          {error && (
            <span style={{ fontSize: "0.8rem", color: "#991b1b", background: "#fee2e2", padding: "0.35rem 0.75rem", borderRadius: "4px" }}>
              {error}
            </span>
          )}
          <button
            onClick={handleSave}
            disabled={saving || uploadingImages > 0}
            style={{
              padding: "0.5rem 1.5rem",
              background: saving ? "#9ca3af" : "#A0622A",
              color: "#fff",
              border: "none",
              borderRadius: "4px",
              fontSize: "0.85rem",
              cursor: saving ? "wait" : "pointer",
              fontWeight: 500,
            }}
          >
            {uploadingImages > 0 ? "Uploading photos…" : saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>

      <div style={{ padding: "2rem", maxWidth: "900px", margin: "0 auto" }}>

        {/* Basic Info */}
        <div style={sectionStyle}>
          <h2 style={{ margin: "0 0 1.25rem", fontSize: "0.9rem", fontWeight: 700, color: "var(--admin-text)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
            Basic Info
          </h2>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", marginBottom: "1rem" }}>
            <div>
              <label style={labelStyle}>Product ID</label>
              <input
                style={inputStyle}
                value={form.id}
                onChange={(e) => setForm((f) => ({ ...f, id: e.target.value.toLowerCase().replace(/\s+/g, "-") }))}
                placeholder="my-product-id"
                disabled={!isNew}
              />
              {isNew && <p style={{ fontSize: "0.7rem", color: "var(--admin-muted)", margin: "0.25rem 0 0" }}>URL-safe, lowercase, hyphens only. Cannot be changed later.</p>}
            </div>
            <div>
              <label style={labelStyle}>Name</label>
              <input
                style={inputStyle}
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Product name"
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1rem", marginBottom: "1rem" }}>
            <div>
              <label style={labelStyle}>Price (EUR)</label>
              <input
                style={inputStyle}
                type="number"
                step="0.01"
                min="0"
                value={form.price}
                onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
              />
            </div>
            <div>
              <label style={labelStyle}>Category</label>
              <select
                style={{ ...inputStyle }}
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as Category }))}
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: "0.5rem" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer", fontSize: "0.82rem", color: "var(--admin-text2)" }}>
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(e) => setForm((f) => ({ ...f, featured: e.target.checked }))}
                />
                Featured
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer", fontSize: "0.82rem", color: "var(--admin-text2)" }}>
                <input
                  type="checkbox"
                  checked={form.active ?? true}
                  onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                />
                Active (visible on site)
              </label>
            </div>
          </div>

          <div style={{ marginBottom: "1rem" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.5rem" }}>
              <label style={labelStyle}>Gift Tags (for the /gifts page — Personalization, Confirmation, Bridal)</label>
              <button
                type="button"
                onClick={() => {
                  const suggested = suggestGiftTags(form.name);
                  setForm((f) => ({ ...f, giftTags: Array.from(new Set([...(f.giftTags ?? []), ...suggested])) }));
                }}
                style={{ fontSize: "0.7rem", color: "var(--admin-accent)", background: "none", border: "none", cursor: "pointer", textDecoration: "underline" }}
              >
                Suggest from name
              </button>
            </div>
            <div style={{ display: "flex", gap: "1.25rem" }}>
              {GIFT_TAGS.map((tag) => (
                <label key={tag} style={{ display: "flex", alignItems: "center", gap: "0.4rem", cursor: "pointer", fontSize: "0.82rem", color: "var(--admin-text2)", textTransform: "capitalize" }}>
                  <input
                    type="checkbox"
                    checked={(form.giftTags ?? []).includes(tag)}
                    onChange={(e) => {
                      const current = new Set(form.giftTags ?? []);
                      if (e.target.checked) current.add(tag); else current.delete(tag);
                      setForm((f) => ({ ...f, giftTags: Array.from(current) }));
                    }}
                  />
                  {tag}
                </label>
              ))}
            </div>
            <p style={{ fontSize: "0.7rem", color: "var(--admin-muted)", marginTop: "0.35rem" }}>
              &quot;Suggest&quot; is a starting point based on keywords in the name — always double check it&apos;s actually right before saving.
            </p>
          </div>

          <div style={{ marginBottom: "1rem" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", cursor: "pointer", fontSize: "0.82rem", color: "var(--admin-text2)" }}>
              <input
                type="checkbox"
                checked={form.plusSize ?? false}
                onChange={(e) => setForm((f) => ({ ...f, plusSize: e.target.checked }))}
              />
              Plus Size (also shows on the /plus-size page)
            </label>
            <p style={{ fontSize: "0.7rem", color: "var(--admin-muted)", marginTop: "0.35rem" }}>
              Keeps the product in its regular category too — this just adds it to the dedicated collection page as well.
            </p>
          </div>

          <div style={{ marginBottom: "1rem" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", cursor: "pointer", fontSize: "0.82rem", color: "var(--admin-text2)" }}>
              <input
                type="checkbox"
                checked={form.christmas ?? false}
                onChange={(e) => setForm((f) => ({ ...f, christmas: e.target.checked }))}
              />
              Christmas (also shows on the /christmas page)
            </label>
            <p style={{ fontSize: "0.7rem", color: "var(--admin-muted)", marginTop: "0.35rem" }}>
              Keeps the product in its regular category too — this just adds it to the dedicated collection page as well.
            </p>
          </div>

          <div style={{ marginBottom: "1rem" }}>
            <label style={{ display: "block", fontSize: "0.82rem", color: "var(--admin-text2)", marginBottom: "0.35rem" }}>
              Audience
            </label>
            <select
              value={form.audience ?? ""}
              onChange={(e) => setForm((f) => ({ ...f, audience: (e.target.value || undefined) as typeof f.audience }))}
              style={{
                padding: "0.5rem 0.75rem",
                borderRadius: "4px",
                border: "1px solid var(--admin-border2)",
                background: "var(--admin-surface)",
                color: "var(--admin-text)",
                fontSize: "0.8rem",
              }}
            >
              <option value="">Women (default)</option>
              <option value="men">Men — shows only on /men, excluded from main shop/homepage</option>
              <option value="unisex">Unisex</option>
            </select>
          </div>

          <div style={{ marginBottom: "1rem" }}>
            <label style={labelStyle}>Short Description</label>
            <textarea
              style={{ ...inputStyle, minHeight: "80px", resize: "vertical" }}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Short teaser shown on product page"
            />
          </div>

          <div>
            <label style={labelStyle}>Full Description (optional)</label>
            <textarea
              style={{ ...inputStyle, minHeight: "120px", resize: "vertical" }}
              value={form.fullDescription ?? ""}
              onChange={(e) => setForm((f) => ({ ...f, fullDescription: e.target.value }))}
              placeholder="Longer copy shown in collapsible details"
            />
          </div>
        </div>

        <ProductSeoPanel product={{ ...form, price: Number(form.price) || 0 }} onAltTextChange={(altText) => setForm(f => ({ ...f, altText }))} />

        <div style={{ marginBottom: "1.5rem" }}>
          <ProductFAQEditor product={form} onChange={faq => setForm(f => ({ ...f, faq }))} />
        </div>

        {/* Specs */}
        <div style={sectionStyle}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1rem" }}>
            <h2 style={{ margin: 0, fontSize: "0.9rem", fontWeight: 700, color: "var(--admin-text)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Specs
            </h2>
            <button
              onClick={addSpec}
              style={{
                padding: "0.3rem 0.75rem",
                background: "transparent",
                border: "1px solid #d1d5db",
                borderRadius: "4px",
                fontSize: "0.75rem",
                cursor: "pointer",
                color: "var(--admin-text2)",
              }}
            >
              + Add Spec
            </button>
          </div>

          {(form.specs ?? []).map((spec, i) => (
            <div key={i} style={{ display: "flex", gap: "0.5rem", marginBottom: "0.5rem", alignItems: "center" }}>
              <input
                style={{ ...inputStyle, flex: "0 0 180px" }}
                value={spec.label}
                onChange={(e) => updateSpec(i, "label", e.target.value)}
                placeholder="Label"
              />
              <input
                style={{ ...inputStyle, flex: 1 }}
                value={spec.value}
                onChange={(e) => updateSpec(i, "value", e.target.value)}
                placeholder="Value"
              />
              <button
                onClick={() => removeSpec(i)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: "var(--admin-muted2)",
                  fontSize: "1.2rem",
                  lineHeight: 1,
                  padding: "0.25rem",
                }}
              >
                ×
              </button>
            </div>
          ))}
          {(form.specs ?? []).length === 0 && (
            <p style={{ fontSize: "0.78rem", color: "var(--admin-muted2)" }}>No specs yet.</p>
          )}
        </div>

        {/* Variant Groups (mandatory customer selectors) */}
        <div style={sectionStyle}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.5rem" }}>
            <h2 style={{ margin: 0, fontSize: "0.9rem", fontWeight: 700, color: "var(--admin-text)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Customer Selectors
            </h2>
            <button
              onClick={addVariantGroup}
              style={{ padding: "0.3rem 0.75rem", background: "transparent", border: "1px solid var(--admin-border2)", borderRadius: "4px", fontSize: "0.75rem", cursor: "pointer", color: "var(--admin-text2)" }}
            >
              + Add Selector
            </button>
          </div>
          <p style={{ margin: "0 0 1rem", fontSize: "0.78rem", color: "var(--admin-muted)" }}>
            Mandatory options the buyer must choose before adding to cart (e.g. Size, Butterfly Color, Birthstone).
          </p>
          {(form.variantGroups ?? []).map((group, i) => (
            <div key={i} style={{ background: "var(--admin-bg)", border: "1px solid var(--admin-border)", borderRadius: "6px", padding: "0.75rem 1rem", marginBottom: "0.75rem" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.5rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <span style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--admin-text)" }}>{group.label}</span>
                  <span style={{ fontSize: "0.65rem", background: group.type === "text" ? "#ede9fe" : "#e0f2fe", color: group.type === "text" ? "#6d28d9" : "#0369a1", padding: "0.1rem 0.4rem", borderRadius: "3px", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                    {group.type === "text" ? "Text Box" : "Options"}
                  </span>
                </div>
                <button onClick={() => removeVariantGroup(i)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--admin-muted2)", fontSize: "1.1rem", lineHeight: 1 }}>×</button>
              </div>

              {group.type === "text" ? (
                <>
                  <input
                    style={{ ...inputStyle, fontSize: "0.78rem" }}
                    value={group.placeholder ?? ""}
                    onChange={(e) => updateVariantGroupPlaceholder(i, e.target.value)}
                    placeholder="Placeholder text shown to customer (e.g. Enter your name)"
                  />
                  <p style={{ margin: "0.3rem 0 0", fontSize: "0.72rem", color: "var(--admin-muted2)" }}>
                    Customer must fill this in before they can buy
                  </p>
                </>
              ) : (
                <>
                  <input
                    style={{ ...inputStyle, fontSize: "0.78rem", marginBottom: "0.5rem" }}
                    value={(group.options ?? []).join(", ")}
                    onChange={(e) => updateVariantGroupOptions(i, e.target.value)}
                    placeholder="Option 1, Option 2, Option 3"
                  />
                  <p style={{ margin: "0 0 0.5rem", fontSize: "0.72rem", color: "var(--admin-muted2)" }}>
                    Edit options as comma-separated values
                  </p>
                  <input
                    style={{ ...inputStyle, fontSize: "0.78rem" }}
                    value={i in rawPrices ? rawPrices[i] : formatOptionPrices(group.optionPrices)}
                    onChange={(e) => setRawPrices((prev) => ({ ...prev, [i]: e.target.value }))}
                    onBlur={(e) => {
                      updateVariantGroupPrices(i, e.target.value);
                      setRawPrices((prev) => { const n = { ...prev }; delete n[i]; return n; });
                    }}
                    placeholder="Price add-ons (optional) — e.g. Large:5, XL:10"
                  />
                  <p style={{ margin: "0.3rem 0 0", fontSize: "0.72rem", color: "var(--admin-muted2)" }}>
                    Format: OptionName:amount — leave blank for no price add
                  </p>
                </>
              )}
            </div>
          ))}
          {(form.variantGroups ?? []).length === 0 && (
            <p style={{ fontSize: "0.78rem", color: "var(--admin-muted2)" }}>No customer selectors yet.</p>
          )}
        </div>

        {/* Size Guide — single image shown via a "Size Guide" button on the product page */}
        <div style={sectionStyle}>
          <h2 style={{ margin: "0 0 0.5rem", fontSize: "0.9rem", fontWeight: 700, color: "var(--admin-text)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
            Size Guide
          </h2>
          <p style={{ margin: "0 0 1rem", fontSize: "0.78rem", color: "var(--admin-muted)" }}>
            Optional. Upload a sizing infographic and a &quot;Size Guide&quot; button automatically appears next to the Size selector on this product&apos;s page. Leave empty to hide it.
          </p>
          <SizeGuideDropZone
            value={form.sizeGuideImage ?? ""}
            onChange={(url) => setForm((f) => ({ ...f, sizeGuideImage: url }))}
            onUpload={uploadFile}
          />
        </div>

        {/* Card thumbnail images — only shown when there are no variants and no unified
            gallery; otherwise the shop card thumbnail is derived automatically (first
            variant's images, or gallery[0] in Unified Gallery mode — see save logic below) */}
        {(form.variants ?? []).length === 0 && !form.gallery && (
          <div style={sectionStyle}>
            <h2 style={{ margin: "0 0 0.75rem", fontSize: "0.9rem", fontWeight: 700, color: "var(--admin-text)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Card Thumbnail Images
            </h2>
            <p style={{ margin: "0 0 1rem", fontSize: "0.78rem", color: "var(--admin-muted)" }}>
              Used on the shop grid. First image is the main thumbnail.
            </p>
            <ImageSection
              title=""
              images={form.images}
              onChange={(imgs) => setForm((f) => ({ ...f, images: imgs }))}
              onUploadBatch={uploadBatch}
            />
          </div>
        )}

        {/* Variants & Gallery Images */}
        <div style={sectionStyle}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1rem" }}>
            <div>
              <h2 style={{ margin: 0, fontSize: "0.9rem", fontWeight: 700, color: "var(--admin-text)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                Variants &amp; Gallery Images
              </h2>
              <p style={{ margin: "0.25rem 0 0", fontSize: "0.78rem", color: "var(--admin-muted)" }}>
                {form.gallery ? "Unified gallery — one image row for all variants." : "Drag ⠿ to reorder variants — first variant is the default shown on shop cards."}
              </p>
            </div>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <button
                disabled={uploadingImages > 0}
                onClick={() => {
                  if (activeImageUploads.current > 0) return;
                  if (form.gallery) {
                    // Switch back to per-variant mode
                    const vi: Record<string, string[]> = {};
                    for (const v of form.variants ?? []) vi[v] = form.gallery ?? [];
                    setForm((f) => ({ ...f, gallery: undefined, variantHeroes: {}, variantImages: vi }));
                  } else {
                    // Switch to gallery mode — merge all variant images
                    const all: string[] = [];
                    for (const v of form.variants ?? []) {
                      for (const img of (form.variantImages ?? {})[v] ?? []) {
                        if (!all.includes(img)) all.push(img);
                      }
                    }
                    const heroes: Record<string, string> = {};
                    for (const v of form.variants ?? []) {
                      const first = (form.variantImages ?? {})[v]?.[0];
                      if (first) heroes[v] = first;
                    }
                    // A product can have a Color/Finish/Tone checkout dropdown (variantGroups)
                    // with no hero-selector variants set up yet — without this, Unified Gallery
                    // mode has no variants to attach G/S badges to, and every save silently
                    // drops back to a flat gallery with no way to pick a hero per finish.
                    // Seed `variants` from that dropdown the moment gallery mode turns on, so
                    // the badges exist from the very first photo upload instead of requiring a
                    // manual data fix after the fact.
                    let variants = form.variants ?? [];
                    if (variants.length === 0) {
                      const colorGroup = (form.variantGroups ?? []).find(
                        (g) => /^(color|finish|tone)$/i.test(g.label) && (g.options?.length ?? 0) >= 2 && (g.options?.length ?? 0) <= 6
                      );
                      if (colorGroup?.options) variants = colorGroup.options;
                    }
                    setForm((f) => ({ ...f, variants, gallery: all, variantHeroes: heroes, variantImages: {} }));
                  }
                }}
                style={{
                  padding: "0.3rem 0.75rem",
                  background: form.gallery ? "#e0f2fe" : "transparent",
                  border: `1px solid ${form.gallery ? "#0369a1" : "#d1d5db"}`,
                  borderRadius: "4px",
                  fontSize: "0.75rem",
                  cursor: "pointer",
                  color: form.gallery ? "#0369a1" : "var(--admin-text2)",
                  fontWeight: form.gallery ? 600 : 400,
                }}
              >
                {form.gallery ? "✓ Unified Gallery" : "Switch to Unified Gallery"}
              </button>
              {!form.gallery && (
                <button
                  onClick={addVariant}
                  style={{
                    padding: "0.3rem 0.75rem",
                    background: "transparent",
                    border: "1px solid #d1d5db",
                    borderRadius: "4px",
                    fontSize: "0.75rem",
                    cursor: "pointer",
                    color: "var(--admin-text2)",
                  }}
                >
                  + Add Variant
                </button>
              )}
            </div>
          </div>

          {/* Unified Gallery Mode */}
          {form.gallery ? (
            <div>
              <GallerySection
                images={form.gallery}
                variants={form.variants ?? []}
                variantHeroes={form.variantHeroes ?? {}}
                onReorder={(imgs) => setForm((f) => ({ ...f, gallery: imgs }))}
                onUploadBatch={uploadBatch}
                onSetHero={(variant, img) => setForm((f) => ({
                  ...f,
                  variantHeroes: { ...(f.variantHeroes ?? {}), [variant]: img },
                }))}
              />
              {/* Video section for gallery mode — single unified dropzone */}
              <div style={{ marginTop: "1.5rem" }}>
                <h3 style={{ margin: "0 0 0.75rem", fontSize: "0.85rem", fontWeight: 700, color: "var(--admin-text)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Video
                </h3>
                <VideoDropZone
                  value={(form.variants ?? []).length > 0
                    ? (form.variantVideos ?? {})[(form.variants ?? [])[0]] ?? ""
                    : form.video ?? ""}
                  onChange={(v) => {
                    if ((form.variants ?? []).length > 0) {
                      const vv: Record<string, string> = {};
                      for (const variant of (form.variants ?? [])) vv[variant] = v;
                      setForm((f) => ({ ...f, variantVideos: vv }));
                    } else {
                      setForm((f) => ({ ...f, video: v }));
                    }
                  }}
                />
              </div>
            </div>
          ) : (
            /* Per-Variant Mode (existing behavior) */
            <>
              {(form.variants ?? []).length === 0 && (
                <p style={{ fontSize: "0.78rem", color: "var(--admin-muted2)" }}>No variants. Click &quot;Add Variant&quot; to add one.</p>
              )}
              <DndContext
                sensors={variantSensors}
                collisionDetection={closestCenter}
                onDragEnd={handleVariantDragEnd}
              >
                <SortableContext items={form.variants ?? []} strategy={verticalListSortingStrategy}>
                  {(form.variants ?? []).map((variant, index) => (
                    <SortableVariantBlock
                      key={variant}
                      variant={variant}
                      images={(form.variantImages ?? {})[variant] ?? []}
                      videoValue={(form.variantVideos ?? {})[variant] ?? ""}
                      isFirst={index === 0}
                      onImagesChange={(imgs) => updateVariantImages(variant, imgs)}
                      onVideoChange={(v) => updateVariantVideo(variant, v)}
                      onRemove={() => removeVariant(variant)}
                      onUploadBatch={uploadBatch}
                    />
                  ))}
                </SortableContext>
              </DndContext>
            </>
          )}
        </div>

        {/* No-variant video — only when not in gallery mode (gallery has its own video slot) */}
        {(form.variants ?? []).length === 0 && !form.gallery && (
          <div style={sectionStyle}>
            <h2 style={{ margin: "0 0 0.75rem", fontSize: "0.9rem", fontWeight: 700, color: "var(--admin-text)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Video (optional)
            </h2>
            <VideoDropZone
              value={form.video ?? ""}
              onChange={(v) => setForm((f) => ({ ...f, video: v }))}
            />
          </div>
        )}

        {/* Bottom save */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "1rem", paddingTop: "0.5rem" }}>
          <button
            onClick={() => router.push("/admin/dashboard")}
            style={{
              padding: "0.6rem 1.5rem",
              background: "transparent",
              border: "1px solid var(--admin-border2)",
              borderRadius: "4px",
              fontSize: "0.85rem",
              cursor: "pointer",
              color: "var(--admin-text2)",
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || uploadingImages > 0}
            style={{
              padding: "0.6rem 1.5rem",
              background: saving ? "#9ca3af" : "#A0622A",
              color: "#fff",
              border: "none",
              borderRadius: "4px",
              fontSize: "0.85rem",
              cursor: saving ? "wait" : "pointer",
              fontWeight: 500,
            }}
          >
            {uploadingImages > 0 ? "Uploading photos…" : saving ? "Saving..." : "Save Changes"}
          </button>
        </div>

      </div>
    </div>
  );
}
