import { AbstractControl, FormArray, FormGroup } from '@angular/forms';

// How many fields are invalid (counts a group's own error, like "passwords don't match", once)
export function countInvalid(control: AbstractControl): number {
  if (control instanceof FormGroup || control instanceof FormArray) {
    const children = Object.values(control.controls) as AbstractControl[];
    const n = children.reduce((sum, c) => sum + countInvalid(c), 0);
    return n || (control.invalid ? 1 : 0);
  }
  return control.invalid ? 1 : 0;
}

// Text shown next to the submit button when the form can't be sent yet
export function invalidMessage(control: AbstractControl): string {
  const n = countInvalid(control);
  return n <= 1 ? 'Fix the highlighted field first.' : `Fix the ${n} highlighted fields first.`;
}

// Scroll to the first field with a problem and put the cursor in it.
// Runs after Angular has drawn the error messages.
export function focusFirstInvalid(root: HTMLElement): void {
  setTimeout(() => {
    const field = root.querySelector<HTMLElement>(
      'input.ng-invalid, select.ng-invalid, textarea.ng-invalid, [aria-invalid="true"]',
    );
    const target = field ?? root.querySelector<HTMLElement>('.field-error');
    if (!target) return;
    target.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    field?.focus({ preventScroll: true });
  });
}
