import { MAX_DOCUMENT_BYTES } from "../driver-application";

const LONGEST_SIDE = 2000;

/** Photos are resized and re-saved as JPEG in the browser, which also removes the location stored in phone photos. */
async function shrinkPhoto(file: File): Promise<Blob> {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new Error("This photo type can't be opened here. Use a JPG or PNG.");
  }
  const canvas = document.createElement("canvas");
  let scale = Math.min(1, LONGEST_SIDE / Math.max(image.width, image.height));
  for (let quality = 0.85; quality > 0.4; quality -= 0.1, scale *= 0.9) {
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) break;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= MAX_DOCUMENT_BYTES) return blob;
  }
  throw new Error("This photo couldn't be made small enough. Try another one.");
}

export async function fileToBase64(file: File, photoOnly: boolean): Promise<string> {
  const pdf = file.type === "application/pdf";
  if (pdf && photoOnly) throw new Error("Upload a photo here, not a PDF.");
  if (pdf && file.size > MAX_DOCUMENT_BYTES) throw new Error("This PDF is over 1.4 MB. Upload a photo of the page instead.");
  const blob = pdf ? file : await shrinkPhoto(file);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("The file couldn't be read. Try again."));
    reader.readAsDataURL(blob);
  });
}
