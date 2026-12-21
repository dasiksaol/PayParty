import { Component, ElementRef, OnInit, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/auth.service';
import { ProfileService } from '../../core/profile.service';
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
export class SettingsPage implements OnInit {
  private host = inject(ElementRef<HTMLElement>);
  private fb = inject(FormBuilder);
  private router = inject(Router);
  protected auth = inject(AuthService);
  private profiles = inject(ProfileService);

  hasPassword = signal(true); // Google-only accounts can set a first password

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

  ngOnInit(): void {
    this.profiles.get().subscribe({
      next: (p) => {
        if (p.hasPassword === false) {
          this.hasPassword.set(false);
          const current = this.form.controls.currentPassword;
          current.clearValidators();
          current.updateValueAndValidity();
        }
      },
      error: () => {}, // keep the normal form
    });
  }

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
        this.notice.set(this.hasPassword() ? 'Password changed. Other devices are logged out.' : 'Password set. You can now log in with Google or with your email and password.');
        if (!this.hasPassword()) {
          this.hasPassword.set(true);
          this.form.controls.currentPassword.setValidators(Validators.required);
          this.form.controls.currentPassword.updateValueAndValidity();
        }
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
