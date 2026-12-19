import { FormArray, FormControl, FormGroup, Validators } from '@angular/forms';
import { countInvalid, focusFirstInvalid, invalidMessage } from './form-errors';

describe('form errors', () => {
  it('counts invalid fields, including inside arrays', () => {
    const form = new FormGroup({
      name: new FormControl('', Validators.required),
      members: new FormArray([
        new FormGroup({ name: new FormControl('', Validators.required) }),
        new FormGroup({ name: new FormControl('ok', Validators.required) }),
      ]),
    });
    expect(countInvalid(form)).toBe(2);
    expect(invalidMessage(form)).toBe('Fix the 2 highlighted fields first.');
    form.controls.name.setValue('Dinner');
    expect(invalidMessage(form)).toBe('Fix the highlighted field first.');
  });

  it('focuses the first invalid field', async () => {
    const root = document.createElement('div');
    root.innerHTML = '<input id="a" class="ng-valid"><input id="b" class="ng-invalid">';
    document.body.appendChild(root);
    const b = root.querySelector('#b') as HTMLInputElement;
    b.scrollIntoView = () => {};
    focusFirstInvalid(root);
    await new Promise((r) => setTimeout(r));
    expect(document.activeElement).toBe(b);
    root.remove();
  });
});
