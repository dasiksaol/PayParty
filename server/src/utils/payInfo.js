const AppError = require('./AppError');

const MAX_LINKS = 5;
const MAX_QRS = 5;
const MAX_QR_BYTES = 400 * 1024; // about 400 KB after the browser shrinks the picture

// Payment links on a profile, e.g. { label: 'PayPal', url: 'https://paypal.me/cole' }
function cleanLinks(input) {
  if (input === undefined) return undefined;
  if (!Array.isArray(input)) throw new AppError('Payment links must be a list', 400);
  if (input.length > MAX_LINKS) throw new AppError(`Add at most ${MAX_LINKS} payment links`, 400);

  return input.map((link) => {
    const label = String(link?.label ?? '').trim().slice(0, 30);
    const url = String(link?.url ?? '').trim();
    if (!label) throw new AppError('Each payment link needs a name, like PayPal', 400);
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      throw new AppError(`"${label}" needs a full link starting with https://`, 400);
    }
    // Only real web links: blocks javascript: and other tricks
    if (!['https:', 'http:'].includes(parsed.protocol) || url.length > 300) {
      throw new AppError(`"${label}" needs a full link starting with https://`, 400);
    }
    return { label, url: parsed.href };
  });
}

// QR code picture, sent as a data URL ("data:image/png;base64,....")
function checkQr(image) {
  const text = String(image ?? '');
  const match = text.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw new AppError('The QR code must be a PNG, JPG or WebP picture', 400);
  const bytes = Math.floor((match[2].length * 3) / 4);
  if (bytes > MAX_QR_BYTES) throw new AppError('That picture is too big. Try a smaller one.', 400);
  return text;
}

function cleanQrLabel(label) {
  const text = String(label ?? '').trim().slice(0, 30);
  if (!text) throw new AppError('Give the QR code a name, like ABA or Wing', 400);
  return text;
}

module.exports = { cleanLinks, checkQr, cleanQrLabel, MAX_LINKS, MAX_QRS };
