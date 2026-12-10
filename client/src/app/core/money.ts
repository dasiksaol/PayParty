import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

// Digits, optionally followed by a dot and 1 or 2 digits: "12", "12.5", "12.50"
const MONEY = /^\d+(\.\d{1,2})?$/;

// "12.50" -> 1250. Returns null if the text is not a valid amount.
export function toCents(text: string): number | null {
  const clean = text.trim();
  if (!MONEY.test(clean)) return null;
  const [dollars, decimals = ''] = clean.split('.');
  return Number(dollars) * 100 + Number(decimals.padEnd(2, '0'));
}

// 1250 -> "$12.50" (for showing money)
export function formatCents(cents: number): string {
  return '$' + (cents / 100).toFixed(2);
}

// 1250 -> "12.50" (for putting money back into an input box)
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

// Form validator: the value must be a valid amount of at least minCents
export function moneyValidator(minCents = 0): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '').trim();
    if (value === '') return null; // Validators.required handles empty boxes
    const cents = toCents(value);
    if (cents === null) return { money: true };
    if (cents < minCents) return { minMoney: true };
    return null;
  };
}