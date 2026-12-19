import { Component, ElementRef, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/error-message';
import { focusFirstInvalid, invalidMessage } from '../../core/form-errors';

function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const { newPassword, confirm } = group.value;
  return newPassword === confirm ? null : { mismatch: true };
}

@Component({
  selector: 'app-settings',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './settings.html',
})
export class SettingsPage {
  private host = inject(ElementRef<HTMLElement>);
  private fb = inject(FormBuilder);
  private router = inject(Router);
  protected auth = inject(AuthService);

  showPassword = signal(false);
  saving = signal(false);
  notice = signal<string | null>(null);
  serverError = signal<string | null>(null);
  submitHint = signal<string | null>(null);

  form = this.fb.nonNullable.group(
    {
      currentPassword: ['', [Validators.required]],
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirm: ['', [Validators.required]],
    },
    { validators: passwordsMatch },
  );

  changePassword(): void {
    this.notice.set(null);
    this.serverError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.submitHint.set(invalidMessage(this.form));
      focusFirstInvalid(this.host.nativeElement);
      return;
    }
    this.submitHint.set(null);
    this.saving.set(true);
    const v = this.form.getRawValue();
    this.auth.changePassword(v.currentPassword, v.newPassword).subscribe({
      next: () => {
        this.saving.set(false);
        this.form.reset();
        this.notice.set('Password changed. Other devices are logged out.');
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.serverError.set(errorMessage(err));
      },
    });
  }

  logout(): void {
    this.auth.logout();
    this.router.navigateByUrl('/login');
  }
}
