import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { InviteService, LinkPreview } from '../../core/invite.service';
import { errorMessage } from '../../core/error-message';

// Opened from an invite link: /join/<code>
@Component({
  selector: 'app-join',
  imports: [RouterLink],
  templateUrl: './join.html',
})
export class Join implements OnInit {
  private route = inject(ActivatedRoute);
  private invites = inject(InviteService);

  code = '';
  preview = signal<LinkPreview | null>(null);
  loading = signal(true);
  sending = signal(false);
  error = signal<string | null>(null);

  ngOnInit(): void {
    this.code = this.route.snapshot.paramMap.get('code') ?? '';
    this.invites.preview(this.code).subscribe({
      next: (p) => {
        this.preview.set(p);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }

  askToJoin(): void {
    this.sending.set(true);
    this.error.set(null);
    this.invites.requestToJoin(this.code).subscribe({
      next: () => {
        this.preview.update((p) => (p ? { ...p, status: 'requested' } : p));
        this.sending.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(errorMessage(err));
        this.sending.set(false);
      },
    });
  }
}
