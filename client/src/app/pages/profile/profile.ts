import { Component, ElementRef, OnInit, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PayQr, Profile, ProfileService } from '../../core/profile.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/error-message';
import { shrinkImage } from '../../core/image';
import { focusFirstInvalid, invalidMessage } from '../../core/form-errors';

const LINK_PATTERN = /^https?:\/\/\S+$/i;
export const MAX_LINKS = 5;
export const MAX_QRS = 5;

@Component({
  selector: 'app-profile',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class ProfilePage implements OnInit {
  private host = inject(ElementRef<HTMLElement>);
  private fb = inject(FormBuilder);
  private profiles = inject(ProfileService);
  private auth = inject(AuthService);

  protected maxLinks = MAX_LINKS;
  protected maxQrs = MAX_QRS;
  myId = signal('');
  qrs = signal<PayQr[]>([]);
  newQrLabel = signal('');
  renamingId = signal<string | null>(null);
  renameText = signal('');
  loading = signal(true);
  saving = signal(false);
  qrBusy = signal(false);
  notice = signal<string | null>(null);
  serverError = signal<string | null>(null);
  qrError = signal<string | null>(null);
  submitHint = signal<string | null>(null);

  form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(40)]],
    payNote: ['', [Validators.maxLength(200)]],
    payLinks: this.fb.array([] as ReturnType<ProfilePage['linkGroup']>[]),
  });

  get links(): FormArray {
    return this.form.controls.payLinks;
  }

  constructor() {
    this.form.statusChanges.pipe(takeUntilDestroyed()).subscribe((status) => {
      if (status === 'VALID') this.submitHint.set(null);
    });
  }

  ngOnInit(): void {
    this.profiles.get().subscribe({
      next: (p) => {
        this.fill(p);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.serverError.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }

  linkGroup(label = '', url = '') {
    return this.fb.nonNullable.group({
      label: [label, [Validators.required, Validators.maxLength(30)]],
      url: [url, [Validators.required, Validators.pattern(LINK_PATTERN)]],
    });
  }

  addLink(): void {
    if (this.links.length < MAX_LINKS) this.links.push(this.linkGroup());
  }

  removeLink(i: number): void {
    this.links.removeAt(i);
  }

  private fill(p: Profile): void {
    this.myId.set(p.id);
    this.qrs.set(p.payQrs);
    this.links.clear();
    p.payLinks.forEach((l) => this.links.push(this.linkGroup(l.label, l.url)));
    this.form.patchValue({ name: p.name, payNote: p.payNote });
    this.form.markAsPristine();
  }

  save(): void {
    this.notice.set(null);
    this.serverError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.submitHint.set(invalidMessage(this.form));
      focusFirstInvalid(this.host.nativeElement);
      return;
    }
    this.saving.set(true);
    const v = this.form.getRawValue();
    this.profiles
      .update({ name: v.name.trim(), payNote: v.payNote.trim(), payLinks: v.payLinks })
      .subscribe({
        next: (p) => {
          this.fill(p);
          this.auth.updateUser({ name: p.name }); // top bar shows the new name right away
          this.saving.set(false);
          this.notice.set('Profile saved.');
        },
        error: (err: HttpErrorResponse) => {
          this.saving.set(false);
          this.serverError.set(errorMessage(err));
        },
      });
  }

  // Upload a new QR code. It needs a name first, so friends know which app it is for.
  async pickQr(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // so picking the same file again still works
    if (!file) return;
    this.qrError.set(null);
    const label = this.newQrLabel().trim();
    if (!label) {
      this.qrError.set('Type a name for the QR code first, like ABA or Wing.');
      return;
    }
    if (!file.type.startsWith('image/')) {
      this.qrError.set('Pick a picture file (PNG or JPG).');
      return;
    }
    this.qrBusy.set(true);
    try {
      const image = await shrinkImage(file);
      this.profiles.addQr(label, image).subscribe({
        next: (p) => {
          this.qrs.set(p.payQrs);
          this.newQrLabel.set('');
          this.qrBusy.set(false);
          this.notice.set(`QR code "${label}" added.`);
        },
        error: (err: HttpErrorResponse) => {
          this.qrBusy.set(false);
          this.qrError.set(errorMessage(err));
        },
      });
    } catch {
      this.qrBusy.set(false);
      this.qrError.set('Could not read that picture. Try a PNG or JPG.');
    }
  }

  startRename(qr: PayQr): void {
    this.renamingId.set(qr.id);
    this.renameText.set(qr.label);
  }

  saveRename(qr: PayQr): void {
    const label = this.renameText().trim();
    if (!label || label === qr.label) {
      this.renamingId.set(null);
      return;
    }
    this.qrBusy.set(true);
    this.profiles.renameQr(qr.id, label).subscribe({
      next: (p) => {
        this.qrs.set(p.payQrs);
        this.renamingId.set(null);
        this.qrBusy.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.qrBusy.set(false);
        this.qrError.set(errorMessage(err));
      },
    });
  }

  removeQr(qr: PayQr): void {
    if (!confirm(`Remove the "${qr.label}" QR code?`)) return;
    this.qrBusy.set(true);
    this.profiles.deleteQr(qr.id).subscribe({
      next: (p) => {
        this.qrs.set(p.payQrs);
        this.qrBusy.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.qrBusy.set(false);
        this.qrError.set(errorMessage(err));
      },
    });
  }
}
