// Shrink a picture in the browser before uploading it, so it stays small.
// QR codes stay sharp as PNG; big photos fall back to JPG.
export async function shrinkImage(file: File, maxSide = 600): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser cannot read this picture');
  ctx.fillStyle = '#fff'; // white behind transparent QR codes
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

  const png = canvas.toDataURL('image/png');
  return png.length < 500_000 ? png : canvas.toDataURL('image/jpeg', 0.85);
}
