import { Component, ElementRef, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/error-message';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { focusFirstInvalid, invalidMessage } from '../../core/form-errors';

@Component({
  selector: 'app-forgot-password',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './forgot-password.html',
  styleUrl: './forgot-password.css',
})
export class ForgotPassword {
  private host = inject(ElementRef<HTMLElement>);
  submitHint = signal<string | null>(null); // "fix the field above" next to the button
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);

  loading = signal(false);
  serverError = signal<string | null>(null);
  sentMessage = signal<string | null>(null);

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  constructor() {
    // Hide the hint as soon as everything is fixed
    this.form.statusChanges.pipe(takeUntilDestroyed()).subscribe((status) => {
      if (status === 'VALID') this.submitHint.set(null);
    });
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched(); // show every field's error
      this.submitHint.set(invalidMessage(this.form));
      focusFirstInvalid(this.host.nativeElement); // jump to the first problem
      return;
    }
    this.loading.set(true);
    this.serverError.set(null);

    this.auth.forgotPassword(this.form.getRawValue().email).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.sentMessage.set(res.message);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.serverError.set(errorMessage(err));
      },
    });
  }
}
