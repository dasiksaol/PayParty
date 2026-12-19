const { cleanLinks, checkQr, cleanQrLabel } = require('../src/utils/payInfo');

describe('cleanLinks', () => {
  test('keeps good links and trims names', () => {
    expect(cleanLinks([{ label: ' PayPal ', url: 'https://paypal.me/cole' }])).toEqual([
      { label: 'PayPal', url: 'https://paypal.me/cole' },
    ]);
  });
  test('refuses javascript: and missing names', () => {
    expect(() => cleanLinks([{ label: 'x', url: 'javascript:alert(1)' }])).toThrow(/https/);
    expect(() => cleanLinks([{ label: '', url: 'https://a.com' }])).toThrow(/needs a name/);
    expect(() => cleanLinks([{ label: 'x', url: 'not a link' }])).toThrow(/https/);
  });
  test('at most 5 links', () => {
    const six = Array.from({ length: 6 }, () => ({ label: 'a', url: 'https://a.com' }));
    expect(() => cleanLinks(six)).toThrow(/at most 5/);
  });
  test('undefined means "not changing links"', () => {
    expect(cleanLinks(undefined)).toBeUndefined();
  });
});

describe('checkQr', () => {
  test('accepts a small PNG data URL', () => {
    expect(checkQr('data:image/png;base64,iVBORw0KGgo=')).toBe('data:image/png;base64,iVBORw0KGgo=');
  });
  test('refuses other types and huge pictures', () => {
    expect(() => checkQr('data:text/html;base64,PGI+')).toThrow(/PNG, JPG/);
    expect(() => checkQr('data:image/png;base64,' + 'A'.repeat(600000))).toThrow(/too big/);
  });
});

describe('cleanQrLabel', () => {
  test('trims and keeps names short', () => {
    expect(cleanQrLabel('  ABA  ')).toBe('ABA');
    expect(cleanQrLabel('x'.repeat(40))).toHaveLength(30);
  });
  test('needs a name', () => {
    expect(() => cleanQrLabel('  ')).toThrow(/name/);
    expect(() => cleanQrLabel(undefined)).toThrow(/name/);
  });
});
