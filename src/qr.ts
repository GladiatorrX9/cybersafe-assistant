import { MAX_CODE_LENGTH, MAX_CODES } from "../agent/qr.ts";

/**
 * Reads the QR codes in a picture, on the phone, after the person has covered what is private.
 * The decoder is loaded only when a picture is added.
 */
export async function readCodes(picture: CanvasImageSource & { width: number; height: number }): Promise<string[]> {
  const { default: decode } = await import("qr/decode.js");
  const found: string[] = [];
  const c = document.createElement("canvas");
  c.width = picture.width;
  c.height = picture.height;
  const g = c.getContext("2d", { willReadFrequently: true });
  if (!g) return found;
  g.drawImage(picture, 0, 0);
  while (found.length < MAX_CODES) {
    let box: { x: number; y: number; width: number; height: number } | null = null;
    try {
      const image = g.getImageData(0, 0, c.width, c.height);
      const text = decode(image, { timeLimit: 600, pointsOnDetect: (p) => void (box = p.boundingBox) });
      if (text && !found.includes(text)) found.push(text.slice(0, MAX_CODE_LENGTH));
    } catch {
      break; // no more codes that can be read
    }
    if (!box) break;
    // Cover the code that was read, so the next look finds another one.
    const { x, y, width, height } = box as { x: number; y: number; width: number; height: number };
    g.fillStyle = "#fff";
    g.fillRect(x - width * 0.05, y - height * 0.05, width * 1.1, height * 1.1);
  }
  return found;
}
