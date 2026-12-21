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

// Get a receipt photo ready for text reading: about 2000px on the long side by default
// (small screenshots are enlarged, huge phone photos shrunk), gray, and with the
// contrast stretched so faded thermal print gets darker.
export async function prepareForOcr(file: File, targetSide = 2000): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(4, targetSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Your browser cannot read this picture');
  ctx.imageSmoothingQuality = 'high';
  ctx.filter = 'grayscale(1)';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  ctx.filter = 'none';
  stretchContrast(ctx, canvas.width, canvas.height);
  return canvas;
}

// Make the darkest 2% black and the lightest 2% white, spreading everything in between
function stretchContrast(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const image = ctx.getImageData(0, 0, width, height);
  const px = image.data;
  const histogram = new Array(256).fill(0);
  for (let i = 0; i < px.length; i += 4) histogram[px[i]]++;
  const cut = (width * height) * 0.02;
  let low = 0;
  for (let sum = 0; low < 255 && sum + histogram[low] < cut; low++) sum += histogram[low];
  let high = 255;
  for (let sum = 0; high > 0 && sum + histogram[high] < cut; high--) sum += histogram[high];
  if (high - low < 10) return; // nearly blank picture: leave it
  const range = high - low;
  for (let i = 0; i < px.length; i += 4) {
    const v = Math.max(0, Math.min(255, ((px[i] - low) * 255) / range));
    px[i] = px[i + 1] = px[i + 2] = v;
  }
  ctx.putImageData(image, 0, 0);
}
