import { SOURCE_LIMIT, VERCEL_UPLOAD_LIMIT } from "./product-edit-contract";

export const imageAccept = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";

export async function checkImageFile(file: File, signal: AbortSignal) {
  if (!file.size) return "imageInvalid";
  if (file.size > SOURCE_LIMIT) return VERCEL_UPLOAD_LIMIT ? "imageSizeVercel" : "imageSize";
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte);
  const webp = String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  if (!jpeg && !png && !webp) return "imageType";
  if (signal.aborted) return;
  try {
    // FastAPI still enforces content, frame and source limits.
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    bitmap.close();
    if (Math.min(width, height) < 320 || Math.max(width, height) > 8192 || width * height > 24_000_000) return "imageDimensions";
  } catch {
    return "imageInvalid";
  }
}
