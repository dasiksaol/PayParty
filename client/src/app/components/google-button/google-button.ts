import { Component, ElementRef, OnInit, inject, output, signal, viewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/error-message';

// Google's script adds window.google
declare global {
  interface Window {
    google?: any;
  }
}

let scriptLoading: Promise<void> | null = null;

// Load Google's sign-in script once, only on pages that show the button
function loadGoogleScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!scriptLoading) {
    scriptLoading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        scriptLoading = null;
        reject(new Error('Could not load Google sign-in'));
      };
      document.head.appendChild(script);
    });
  }
  return scriptLoading;
}

// "Continue with Google". Shows nothing if the server has no Google client id yet.
@Component({
  selector: 'app-google-button',
  template: `
    @if (enabled()) {
      <div class="or-line" aria-hidden="true"><span>or</span></div>
      <div class="google-button" #slot></div>
      @if (busy()) { <p class="muted" role="status">Signing in with Google…</p> }
      @if (error()) { <p class="form-error" role="alert">{{ error() }}</p> }
    }
  `,
})
export class GoogleButton implements OnInit {
  private auth = inject(AuthService);
  private slot = viewChild<ElementRef<HTMLElement>>('slot');

  signedIn = output<void>();
  enabled = signal(false);
  busy = signal(false);
  error = signal<string | null>(null);

  ngOnInit(): void {
    this.auth.config().subscribe({
      next: ({ googleClientId }) => {
        if (!googleClientId) return; // not set up on the server: just email + password
        this.enabled.set(true);
        loadGoogleScript()
          .then(() => this.render(googleClientId))
          .catch(() => this.error.set("Google sign-in couldn't load. You can still use email and password."));
      },
      error: () => {}, // the normal login form still works
    });
  }

  private render(clientId: string): void {
    const google = window.google;
    google.accounts.id.initialize({
      client_id: clientId,
      callback: (response: { credential: string }) => this.finish(response.credential),
    });
    // Wait one tick so the slot element exists
    setTimeout(() => {
      const el = this.slot()?.nativeElement;
      if (!el) return;
      google.accounts.id.renderButton(el, {
        theme: 'filled_black',
        shape: 'pill',
        size: 'large',
        text: 'continue_with',
        width: Math.min(el.clientWidth || 320, 400),
      });
    });
  }

  private finish(credential: string): void {
    this.busy.set(true);
    this.error.set(null);
    this.auth.googleLogin(credential).subscribe({
      next: () => {
        this.busy.set(false);
        this.signedIn.emit();
      },
      error: (err: HttpErrorResponse) => {
        this.busy.set(false);
        this.error.set(errorMessage(err));
      },
    });
  }
}
