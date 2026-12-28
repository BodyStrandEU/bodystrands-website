const GITHUB_API = "https://api.github.com";
const REPO = process.env.GITHUB_REPO ?? "BodyStrandEU/bodystrands-website";
const BRANCH = "main";

function getHeaders(): HeadersInit {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("GITHUB_TOKEN env var is not set");
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28",
    // GitHub's API rejects any request without one. Node's fetch implementations set a
    // default automatically; Cloudflare Workers' native fetch does not, so it must be explicit.
    "User-Agent": "bodystrands-website-admin",
  };
}

export interface GitHubFileResult {
  content: string;
  sha: string;
}

export async function getFile(path: string): Promise<GitHubFileResult> {
  const url = `${GITHUB_API}/repos/${REPO}/contents/${path}?ref=${BRANCH}`;
  const res = await fetch(url, { headers: getHeaders(), cache: "no-store" });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub getFile(${path}) failed ${res.status}: ${text}`);
  }
  const data = (await res.json()) as { content: string; sha: string };
  const content = Buffer.from(data.content, "base64").toString("utf-8");
  return { content, sha: data.sha };
}

function committer() {
  return {
    name: process.env.GITHUB_COMMITTER_NAME ?? "Bodystrands Admin",
    email: process.env.GITHUB_COMMITTER_EMAIL ?? "storenavaria@gmail.com",
  };
}

export async function putFile(
  path: string,
  content: string,
  sha: string | undefined,
  message: string
): Promise<void> {
  const url = `${GITHUB_API}/repos/${REPO}/contents/${path}`;
  const body: Record<string, unknown> = {
    message,
    content: Buffer.from(content, "utf-8").toString("base64"),
    branch: BRANCH,
    committer: committer(),
    author: committer(),
  };
  if (sha) body.sha = sha;

  const res = await fetch(url, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub putFile(${path}) failed ${res.status}: ${text}`);
  }
}

export async function deleteFile(
  path: string,
  sha: string,
  message: string
): Promise<void> {
  const url = `${GITHUB_API}/repos/${REPO}/contents/${path}`;
  const body = { message, sha, branch: BRANCH, committer: committer(), author: committer() };
  const res = await fetch(url, {
    method: "DELETE",
    headers: getHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub deleteFile(${path}) failed ${res.status}: ${text}`);
  }
}

export async function uploadImageToDir(
  publicDir: string, // e.g. "images/products" or "images/reviews/customer-submitted"
  filename: string,
  base64Content: string
): Promise<string> {
  const path = `public/${publicDir}/${filename}`;
  let sha: string | undefined;
  try {
    const existing = await getFile(path);
    sha = existing.sha;
  } catch {
    // File doesn't exist — that's fine, we'll create it
  }

  const url = `${GITHUB_API}/repos/${REPO}/contents/${path}`;
  const body: Record<string, unknown> = {
    message: `Upload image: ${publicDir}/${filename}`,
    content: base64Content,
    branch: BRANCH,
    committer: committer(),
    author: committer(),
  };
  if (sha) body.sha = sha;

  const res = await fetch(url, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub uploadImageToDir(${publicDir}/${filename}) failed ${res.status}: ${text}`);
  }

  return `/${publicDir}/${filename}`;
}

export async function uploadImage(filename: string, base64Content: string): Promise<string> {
  return uploadImageToDir("images/products", filename, base64Content);
}

export interface StagedProductImage { sha: string; filename: string; expires: number; receipt: string }
async function uploadSigningKey() {
  const secret = process.env.GITHUB_TOKEN;
  if (!secret) throw new Error("GitHub upload unavailable");
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), {name:"HMAC", hash:"SHA-256"}, false, ["sign","verify"]);
}
function receiptPayload(file: Omit<StagedProductImage,"receipt">) {
  return new TextEncoder().encode(`product-image-v1:${file.sha}:${file.filename}:${file.expires}`);
}
async function signReceipt(file: Omit<StagedProductImage,"receipt">): Promise<string> {
  const signature = await crypto.subtle.sign("HMAC", await uploadSigningKey(), receiptPayload(file));
  return Buffer.from(signature).toString("hex");
}
async function verifyReceipt(file: StagedProductImage): Promise<boolean> {
  if (file.expires < Date.now() || file.expires > Date.now() + 15 * 60 * 1000) return false;
  return crypto.subtle.verify("HMAC", await uploadSigningKey(), Buffer.from(file.receipt,"hex"), receiptPayload(file));
}
function isActualMedia(bytes: Uint8Array, ext: string) {
  const at = (index: number, text: string) => Array.from(text).every((c,i) => bytes[index+i] === c.charCodeAt(0));
  switch (ext) {
    case "jpg": case "jpeg": return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "png": return bytes[0] === 0x89 && at(1,"PNG") && bytes[4] === 13 && bytes[5] === 10 && bytes[6] === 26 && bytes[7] === 10;
    case "webp": return at(0,"RIFF") && at(8,"WEBP");
    case "mp4": case "mov": return at(4,"ftyp") || (ext === "mov" && (at(4,"moov") || at(4,"mdat") || at(4,"wide")));
    default: return false;
  }
}
const productFilenamePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-[A-Za-z0-9._-]{1,120}\.(?:jpe?g|png|webp|mp4|mov)$/i;

async function gitData(path: string, method = "GET", body?: unknown): Promise<Response> {
  return fetch(`${GITHUB_API}/repos/${REPO}/git/${path}`, {
    method, headers: getHeaders(), cache: "no-store",
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
async function gitJson<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const result = await gitData(path, method, body);
  if (!result.ok) throw new Error(`GitHub ${path.split("/")[0]} failed (${result.status})`);
  return result.json() as Promise<T>;
}
export async function stageProductImage(file: File): Promise<StagedProductImage> {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const types: Record<string, string[]> = {
    jpg: ["image/jpeg"], jpeg: ["image/jpeg"], png: ["image/png"], webp: ["image/webp"],
    mp4: ["video/mp4"], mov: ["video/quicktime"],
  };
  if (!types[ext] || (file.type && !types[ext].includes(file.type))) throw new Error("Unsupported file type");
  if (!file.size || file.size > 20 * 1024 * 1024) throw new Error("File must be between 1 byte and 20 MB");
  const stem = file.name.slice(0, -(ext.length + 1)).replace(/[^a-zA-Z0-9._-]/g, "-").slice(0,120) || "image";
  const filename = `${crypto.randomUUID()}-${stem}.${ext}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isActualMedia(bytes, ext)) throw new Error("Unsupported file type or invalid media contents");
  const content = Buffer.from(bytes).toString("base64");
  const { sha } = await gitJson<{ sha: string }>("blobs", "POST", {content, encoding:"base64"});
  const staged = {sha, filename, expires: Date.now() + 15 * 60 * 1000};
  return {...staged, receipt: await signReceipt(staged)};
}

export function isStagedProductImages(value: unknown): value is StagedProductImage[] {
  if (!Array.isArray(value) || !value.length || value.length > 30) return false;
  const names = new Set<string>();
  return value.every((v: unknown) => {
    if (!v || typeof v !== "object") return false;
    const { sha, filename, expires, receipt } = v as Partial<StagedProductImage>;
    if (typeof expires !== "number" || !Number.isSafeInteger(expires) || typeof receipt !== "string" || !/^[0-9a-f]{64}$/.test(receipt)) return false;
    if (typeof sha !== "string" || !/^[0-9a-f]{40}$/.test(sha) || typeof filename !== "string" || !productFilenamePattern.test(filename) || names.has(filename)) return false;
    names.add(filename);
    return true;
  });
}

export async function commitProductImages(files: StagedProductImage[]): Promise<string[]> {
  if (!isStagedProductImages(files) || !(await Promise.all(files.map(verifyReceipt))).every(Boolean)) throw new Error("Invalid or expired staged files");
  const ref = `ref/heads/${BRANCH}`;
  const head = async () => (await gitJson<{object:{sha:string}}>(ref)).object.sha;
  for (let attempt = 0; attempt < 5; attempt++) {
    const parent = await head();
    const base = await gitJson<{tree:{sha:string}}>(`commits/${parent}`);
    const { sha: tree } = await gitJson<{sha:string}>("trees", "POST", {
      base_tree: base.tree.sha,
      tree: files.map(file => ({path:`public/images/products/${file.filename}`, mode:"100644", type:"blob", sha:file.sha})),
    });
    const { sha: commit } = await gitJson<{sha:string}>("commits", "POST", {
      message: `Upload ${files.length} product file${files.length === 1 ? "" : "s"}`,
      tree, parents:[parent], committer:committer(), author:committer(),
    });
    const result = await gitData(`refs/heads/${BRANCH}`, "PATCH", {sha:commit, force:false});
    if (result.ok) return files.map(file => `/images/products/${file.filename}`);
    // A competing edit advanced main. Rebuild against its current tree without overwriting it.
    if (![409,422].includes(result.status) || await head() === parent) throw new Error(`GitHub could not publish files (${result.status})`);
    await new Promise(resolve => setTimeout(resolve, 200 * (attempt + 1)));
  }
  throw new Error("The catalog is being updated elsewhere. Please try the upload again.");
}
