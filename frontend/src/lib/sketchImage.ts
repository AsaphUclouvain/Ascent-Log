import { exportSvg, type Sketch } from "./sketch";

/** Pixels drawn per CSS pixel, so the image stays sharp on phone and laptop screens. */
const SCALE = 2;

/**
 * Draws the sketch into a PNG file (browser only). `width` is the size to show it at, in CSS
 * pixels; the file itself is twice as wide. Null for an empty sketch.
 */
export async function sketchToPng(sketch: Sketch): Promise<{ file: File; width: number } | null> {
  const exported = exportSvg(sketch);
  if (!exported) return null;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(exported.svg)}`;
  await image.decode();

  const canvas = document.createElement("canvas");
  canvas.width = exported.width * SCALE;
  canvas.height = exported.height * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't draw the image.");
  ctx.scale(SCALE, SCALE);
  ctx.drawImage(image, 0, 0, exported.width, exported.height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("This browser can't draw the image.");
  return { file: new File([blob], "sketch.png", { type: "image/png" }), width: exported.width };
}
