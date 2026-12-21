// Turn the text read from a receipt photo into a draft receipt.
// Scanning makes mistakes, so this only FILLS the form: the person checks it and saves.

export interface ScannedLine {
  name: string;
  amountCents: number;
}

export interface ScannedReceipt {
  title: string | null;
  date: string | null; // yyyy-mm-dd
  items: ScannedLine[];
  fees: ScannedLine[]; // tax, VAT, tip, service charge, delivery
  totalCents: number | null;
}

// "Burger ....... $12.50", "2 x Coke 3,00", "Pizza 12.50 USD"
// Many store receipts end a line with a short tax code after the price ("2.78 0", "4.47 X", "0.48 N")
const PRICE_AT_END = /^(.*?)[\s.:\-_]*(?:USD|US\$|\$)?\s*(-?\d{1,3}(?:[ ,]\d{3})*|-?\d+)[.,°·'’](\d{2})\s*(?:USD|\$)?(?:\s+[A-Z0-9]{1,2}){0,2}(?:\s*[^\w\s]{1,3})?\s*$/i;

const TOTAL = /\b(grand\s*total|total\s*(?:due|amount|usd)?|amount\s*due|balance\s*due|net\s*total)\b/i;
const SUBTOTAL = /\bsub[\s-]*total\b/i;
const FEE = /\b(tax|vat|tip|gratuity|service|svc|srv|fee|delivery|packaging|charge)\b/i;
const SKIP = /\b(cash|change|card|visa|master|credit|debit|tender|tend|paid|payment|balance|discount|saving|saved|charged|account|auth|approval|riel|khr|exchange|rate|qty|items?\s*count|points?)\b/i;

function toCents(whole: string, cents: string): number {
  const negative = whole.trim().startsWith('-');
  const digits = whole.replace(/[^\d]/g, '');
  const value = Number(digits) * 100 + Number(cents);
  return negative ? -value : value;
}

function cleanName(raw: string): string {
  return raw
    .replace(/\s+\d{6,}[A-Z]{0,2}\b(\s+[A-Z]{1,2})?/gi, ' ') // barcode numbers + tax letter ("004170901935 F")
    .replace(/^\s*\d+\s*[x×@]\s*/i, (m) => m.trim() + ' ') // keep "2 x" quantity, tidy spacing
    .replace(/^\s*([1-9]\d?)\s+(?![x×@]\s)(?=[\p{L}\d])/u, (_m, q) => (q === '1' ? '' : q + ' x ')) // "1 Bread" -> "Bread", "2 Bananas" -> "2 x Bananas"
    .replace(/[|_*#=~]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 60);
}

// dd/mm/yyyy (common in Cambodia), yyyy-mm-dd, dd-mm-yy
export function findDate(text: string): string | null {
  const iso = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  let y: number, m: number, d: number;
  if (iso) {
    [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  } else {
    const dmy = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
    if (!dmy) return null;
    [d, m, y] = [Number(dmy[1]), Number(dmy[2]), Number(dmy[3])];
    if (m > 12 && d <= 12) [d, m] = [m, d]; // it was mm/dd
    if (y < 100) y += 2000;
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || y < 2000 || date.getTime() > Date.now() + 86400000) return null;
  return date.toISOString().slice(0, 10);
}

export function parseReceiptText(text: string): ScannedReceipt {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const result: ScannedReceipt = { title: null, date: findDate(text), items: [], fees: [], totalCents: null };

  // Title: the first line with real letters near the top (usually the shop name)
  for (const line of lines.slice(0, 6)) {
    const letters = line.replace(/[^a-z]/gi, '');
    const chatter = /feedback|survey|thank|welcome|receipt|www|\.com|@|tel|phone/i.test(line);
    const hasWord = /[a-z]{4,}/i.test(line); // skip scanner noise like "amy 5 ve"
    if (letters.length >= 3 && hasWord && !chatter && !PRICE_AT_END.test(line) && !/\d{3,}/.test(line)) {
      result.title = cleanName(line).replace(/[^\p{L}\p{N}&'\- ]+/gu, ' ').replace(/\s{2,}/g, ' ').trim();
      break;
    }
  }

  // App screens often put the price on the line UNDER the item name, so remember the last name-only line
  let pendingName = '';
  for (const line of lines) {
    const match = line.match(PRICE_AT_END);
    if (!match) {
      const isDetail = /^(qty|quantity)\b|\/\s*(lb|kg|oz|ea|each)\b|^\d+\s*(ct|pk|count)\b/i.test(line); // "Qty 2", "$0.52/lb"
      if (!isDetail) pendingName = /[a-z]{3,}/i.test(line) ? cleanName(line) : '';
      continue;
    }
    let name = cleanName(match[1]);
    if (!/[a-z]/i.test(name) && pendingName) name = pendingName; // "$3.18" alone -> belongs to the name above
    const qty = name.match(/^(?:qty|quantity)\s*:?\s*(\d+)$/i); // "Qty 2  $6.36" under the item name
    if (qty && pendingName) name = qty[1] === '1' ? pendingName : `${qty[1]} x ${pendingName}`;
    pendingName = '';
    const cents = toCents(match[2], match[3]);
    if (cents <= 0 || cents > 10_000_000) continue;

    if (TOTAL.test(name) && !SUBTOTAL.test(name)) {
      result.totalCents = Math.max(result.totalCents ?? 0, cents); // "total" can appear twice
    } else if (SUBTOTAL.test(name) || SKIP.test(name)) {
      continue;
    } else if (FEE.test(name) || /\d[.,]\d+\s*%/.test(name)) { // a rate like "7.000 %" means tax, even if TAX is misread
      result.fees.push({ name: name || 'Fee', amountCents: cents });
    } else if (/[a-z]/i.test(name)) {
      result.items.push({ name, amountCents: cents });
    }
  }
  return result;
}

// Join the text of several screenshots of one receipt. Scrolling screenshots usually
// overlap, so lines already read at the end of one picture are dropped from the next.
export function mergeTexts(texts: string[]): string {
  const norm = (l: string) => l.toLowerCase().replace(/[^a-z0-9]/g, '');
  let merged: string[] = [];
  for (const text of texts) {
    const next = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => norm(l).length > 0);
    let cut = 0;
    // Longest block at the end of what we have that shows up near the top of the next picture
    // (a few lines of app header like the clock may come first)
    search: for (let k = Math.min(merged.length, next.length); k >= 1; k--) {
      const tail = merged.slice(-k).map(norm);
      if (k === 1 && (tail[0].length < 6 || !PRICE_AT_END.test(merged[merged.length - 1]))) break; // one short line is too weak a match
      for (let start = 0; start <= Math.min(6, next.length - k); start++) {
        if (tail.every((l, i) => l === norm(next[start + i]))) {
          cut = start + k;
          break search;
        }
      }
    }
    merged = merged.concat(next.slice(cut));
  }
  return merged.join('\n');
}

// Sum of everything found (items + fees), to compare with the printed total
export function linesTotal(scan: ScannedReceipt): number {
  return [...scan.items, ...scan.fees].reduce((sum, l) => sum + l.amountCents, 0);
}

// True when the lines found add up exactly to the receipt's total
export function addsUp(scan: ScannedReceipt): boolean {
  return scan.totalCents !== null && scan.items.length > 0 && linesTotal(scan) === scan.totalCents;
}

// The reader can get one digit wrong at one image size and right at another,
// so we read a few times and keep the best: adds up > closest to the total > most lines.
export function betterScan(a: ScannedReceipt, b: ScannedReceipt): ScannedReceipt {
  if (addsUp(a) !== addsUp(b)) return addsUp(a) ? a : b;
  const gap = (s: ScannedReceipt) => (s.totalCents === null ? Infinity : Math.abs(linesTotal(s) - s.totalCents));
  if (gap(a) !== gap(b)) return gap(a) < gap(b) ? a : b;
  return b.items.length + b.fees.length > a.items.length + a.fees.length ? b : a;
}
