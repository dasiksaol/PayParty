import { Component, ElementRef, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { GoogleButton } from '../../components/google-button/google-button';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/error-message';
import { safeReturnUrl } from '../../core/auth.guard';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { focusFirstInvalid, invalidMessage } from '../../core/form-errors';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, GoogleButton],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private host = inject(ElementRef<HTMLElement>);
  submitHint = signal<string | null>(null); // "fix the field above" next to the button
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  protected router = inject(Router);
  private route = inject(ActivatedRoute);

  // Where to go after logging in (e.g. back to a join link)
  returnUrl = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'));

  showPassword = signal(false); // the Show/Hide button next to the password
  loading = signal(false);
  serverError = signal<string | null>(null);

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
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

    const { email, password } = this.form.getRawValue();
    this.auth.login(email, password).subscribe({
      next: () => this.router.navigateByUrl(this.returnUrl),
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.serverError.set(errorMessage(err));
      },
    });
  }
}