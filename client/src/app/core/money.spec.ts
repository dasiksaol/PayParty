import { FormControl } from '@angular/forms';
import { centsToInput, formatCents, moneyValidator, toCents } from './money';

describe('money helpers', () => {
  it('toCents converts typed amounts to whole cents', () => {
    expect(toCents('12')).toBe(1200);
    expect(toCents('12.5')).toBe(1250);
    expect(toCents('12.50')).toBe(1250);
    expect(toCents(' 0.07 ')).toBe(7);
    expect(toCents('19.99')).toBe(1999); // 19.99 * 100 in floating point is 1998.9999...
  });

  it('toCents rejects anything that is not a valid amount', () => {
    expect(toCents('12.345')).toBeNull();
    expect(toCents('-5')).toBeNull();
    expect(toCents('abc')).toBeNull();
    expect(toCents('1,200')).toBeNull();
    expect(toCents('')).toBeNull();
  });

  it('formatCents and centsToInput go back the other way', () => {
    expect(formatCents(4595)).toBe('$45.95');
    expect(formatCents(7)).toBe('$0.07');
    expect(centsToInput(1250)).toBe('12.50');
  });

  it('moneyValidator flags bad and too-small amounts', () => {
    const validator = moneyValidator(1);
    expect(validator(new FormControl('12.50'))).toBeNull();
    expect(validator(new FormControl(''))).toBeNull(); // left to Validators.required
    expect(validator(new FormControl('1.234'))).toEqual({ money: true });
    expect(validator(new FormControl('0'))).toEqual({ minMoney: true });
  });
});