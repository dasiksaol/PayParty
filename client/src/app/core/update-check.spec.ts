import { bundleName } from './update-check';

describe('bundleName', () => {
  it('finds the hashed main file in index.html', () => {
    const html = '<script src="polyfills-X1.js"></script><script src="main-AB12CD34.js" type="module"></script>';
    expect(bundleName(html)).toBe('main-AB12CD34.js');
  });
  it('returns null for the dev server (no hash)', () => {
    expect(bundleName('<script src="main.js"></script>')).toBeNull();
  });
});
