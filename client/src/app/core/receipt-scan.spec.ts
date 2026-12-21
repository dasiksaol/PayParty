import { addsUp, betterScan, findDate, mergeTexts, parseReceiptText } from './receipt-scan';

describe('parseReceiptText', () => {
  const text = `
    BROWN COFFEE
    St. 294, Phnom Penh
    Date: 18/12/2026 14:05
    1 x Iced Latte        $3.50
    2 x Croissant ....... 4,00
    Banana Bread           2.75 USD
    SUBTOTAL              10.25
    VAT 10%                1.03
    TOTAL                 11.28
    CASH                  20.00
    CHANGE                 8.72
  `;

  it('finds the shop, date, items, fees and total', () => {
    const r = parseReceiptText(text);
    expect(r.title).toBe('BROWN COFFEE');
    expect(r.date).toBe('2026-12-18');
    expect(r.items).toEqual([
      { name: '1 x Iced Latte', amountCents: 350 },
      { name: '2 x Croissant', amountCents: 400 },
      { name: 'Banana Bread', amountCents: 275 },
    ]);
    expect(r.fees).toEqual([{ name: 'VAT 10%', amountCents: 103 }]);
    expect(r.totalCents).toBe(1128);
  });

  it('reads real scanner output (from a test photo)', () => {
    const ocr = `BROWN COFFEE\nSt. 294, Phnom Penh\nTel 023 999 888\n\nDate: 18/12/2026 14:05\nTable 7\n1 x Iced Latte $3.50\n2 x Croissant 4.00\nBanana Bread 2.75\nMango Smoothie 3.25\nSubtotal 13.50\nVAT 10% 1.35\nTOTAL 14.85\nCash 20.00\nChange 5.15\n\nThank you!`;
    const r = parseReceiptText(ocr);
    expect(r.items.map((i) => i.amountCents)).toEqual([350, 400, 275, 325]);
    expect(r.fees).toEqual([{ name: 'VAT 10%', amountCents: 135 }]);
    expect(r.totalCents).toBe(1485);
    expect(r.date).toBe('2026-12-18');
  });

  it('reads a supermarket receipt with barcodes and tax codes', () => {
    const ocr = [
      'Give us feedback @ survey. walmart.com',
      'Thank you! ID #:7PIW2NF Jon',
      'Walmart >.<.',
      '325-655-4949 Mgr: KATHRINE',
      'ST# 01249 OP# 009046 TE# 46 TRH 06/33',
      'NIGHT HAWK 004170901935 F 2.78 0',
      'HEAL THCHOICE 007265545445 F 2.98 0',
      'MANGO YOGURT 005360000026 F 0.50 0',
      'BANAN YOGURT 005360000030 F 0.50 0',
      'POTATOES 089286700194 F 2.94 N',
      'AUTODRIVE 20 068113109287 4.47 X',
      'BULK LEMONS 000000004958KF 0.48 N',
      'SUBTOTAL 44.04',
      'TAX 1 8.250 % 2.38',
      'TOTAL 46.42',
      'DEBIT TEND 46.42',
      'CHANGE DUE 0.00',
    ].join('\n');
    const r = parseReceiptText(ocr);
    expect(r.title).toBe('Walmart');
    expect(r.items.map((i) => [i.name, i.amountCents])).toEqual([
      ['NIGHT HAWK', 278],
      ['HEAL THCHOICE', 298],
      ['MANGO YOGURT', 50],
      ['BANAN YOGURT', 50],
      ['POTATOES', 294],
      ['AUTODRIVE 20', 447],
      ['BULK LEMONS', 48],
    ]);
    expect(r.fees).toEqual([{ name: 'TAX 1 8.250 %', amountCents: 238 }]);
    expect(r.totalCents).toBe(4642);
  });

  it('keeps lines whose decimal point was misread', () => {
    const r = parseReceiptText('amy 5 ve\nMOUTHWASH 031254742833 5°58 X\nBINDER 007891043621 2.17 X J\nMAX 1 7.000 % 1.32\nTOTAL 7.75');
    expect(r.title).toBeNull();
    expect(r.fees).toEqual([{ name: 'MAX 1 7.000 %', amountCents: 132 }]);
    expect(r.items.map((i) => [i.name, i.amountCents])).toEqual([
      ['MOUTHWASH', 558],
      ['BINDER', 217],
    ]);
  });

  it('reads quantities in front and skips card/charged lines', () => {
    const r = parseReceiptText(
      'ALBERTSONS\n2 Organic Bananas 3.18\n1 2% Milk Gallon 4,99\nTax $2.88\nTOTAL $11.05\nAmount Charged $11.05\nAuth Code 047823\nYou Saved $3.25 Today!',
    );
    expect(r.items.map((i) => [i.name, i.amountCents])).toEqual([
      ['2 x Organic Bananas', 318],
      ['2% Milk Gallon', 499],
    ]);
    expect(r.fees).toEqual([{ name: 'Tax', amountCents: 288 }]);
    expect(r.totalCents).toBe(1105);
    expect(addsUp(r)).toBe(true);
  });

  it('prefers the read that adds up to the total', () => {
    const off = parseReceiptText('Bread 3.48\nTax 1.00\nTOTAL 4.49');
    const right = parseReceiptText('Bread 3.49\nTax 1.00\nTOTAL 4.49');
    const missing = parseReceiptText('Tax 1.00\nTOTAL 4.49');
    expect(addsUp(off)).toBe(false);
    expect(betterScan(off, right)).toBe(right);
    expect(betterScan(right, off)).toBe(right);
    expect(betterScan(missing, off)).toBe(off); // closer to the total
  });

  it('pairs a price with the item name on the line above (app screens)', () => {
    const r = parseReceiptText(
      'Great Value Whole Milk, 1 Gallon\n$3.48\nBananas, each\n$0.52/lb\nQty 6\n$1.58\nFreshness Guaranteed Bagels\nQty 2 $6.36\nDelivery fee\n$7.95\nDriver tip\n$5.00\nTotal\n$24.37',
    );
    expect(r.items.map((i) => [i.name, i.amountCents])).toEqual([
      ['Great Value Whole Milk, 1 Gallon', 348],
      ['Bananas, each', 158],
      ['2 x Freshness Guaranteed Bagels', 636],
    ]);
    expect(r.fees.map((f) => f.amountCents)).toEqual([795, 500]);
    expect(r.totalCents).toBe(2437);
  });

  it('copes with a receipt that has nothing readable', () => {
    const r = parseReceiptText('~~~ blurry ~~~');
    expect(r.items).toEqual([]);
    expect(r.totalCents).toBeNull();
  });
});

describe('mergeTexts', () => {
  it('drops the lines two scrolling screenshots share', () => {
    const one = 'Order details\nMilk 3.48\nBread 2.50\nEggs 4.12';
    const two = '9:41\nBread 2.50\nEggs 4.12\nCheese 5.00\nTotal 15.10';
    expect(mergeTexts([one, two]).split('\n')).toEqual([
      'Order details', 'Milk 3.48', 'Bread 2.50', 'Eggs 4.12', 'Cheese 5.00', 'Total 15.10', // the clock (9:41) is dropped too
    ]);
    expect(addsUp(parseReceiptText(mergeTexts([one, two])))).toBe(true);
  });

  it('just joins screenshots that do not overlap', () => {
    expect(mergeTexts(['Milk 3.48', 'Bread 2.50'])).toBe('Milk 3.48\nBread 2.50');
  });
});

describe('findDate', () => {
  it('reads day-first, year-first and two-digit years', () => {
    expect(findDate('05/11/2026')).toBe('2026-11-05');
    expect(findDate('2026-12-01')).toBe('2026-12-01');
    expect(findDate('12/15/26')).toBe('2026-12-15'); // month-first when the day can't be a month
    expect(findDate('31/02/2026')).toBeNull();
  });
});
