import { NextRequest, NextResponse } from "next/server";
import { isValidToken, COOKIE_NAME } from "@/lib/auth";
import { stageProductImage, commitProductImages, isStagedProductImages } from "@/lib/github";

export async function POST(request: NextRequest) {
  const token = request.cookies.get(COOKIE_NAME)?.value;
  if (!token || !isValidToken(token)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    if (request.headers.get("content-type")?.includes("application/json")) {
      const { files } = await request.json() as { files?: unknown };
      if (!isStagedProductImages(files)) return NextResponse.json({ error: "Invalid file batch" }, { status: 400 });
      return NextResponse.json({ urls: await commitProductImages(files) });
    }
    const length = Number(request.headers.get("content-length") || 0);
    if (length > 21 * 1024 * 1024) return NextResponse.json({ error: "File exceeds 20 MB" }, { status: 413 });
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Select a file" }, { status: 400 });
    return NextResponse.json(await stageProductImage(file));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed";
    // Do not return raw API responses or credentials to the browser.
    return NextResponse.json({ error: /^(Unsupported file type|File must be|GitHub |The catalog is being updated|Invalid or expired)/.test(message) ? message : "Upload failed" }, { status: message.startsWith("The catalog is being updated") ? 409 : 400 });
  }
}
