import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/auth.service';
import { Party, PartyService } from '../../core/party.service';
import { EmailInvite, InviteService } from '../../core/invite.service';
import { errorMessage } from '../../core/error-message';
import { PartyCard } from '../../components/party-card/party-card';

@Component({
  selector: 'app-parties',
  imports: [RouterLink, PartyCard],
  templateUrl: './parties.html',
  styleUrl: './parties.css',
})
export class Parties implements OnInit {
  protected auth = inject(AuthService);
  private partyService = inject(PartyService);
  private inviteService = inject(InviteService);
  private router = inject(Router);

  parties = signal<Party[]>([]);
  activeParties = computed(() => this.parties().filter((p) => !p.archivedAt));
  archivedParties = computed(() => this.parties().filter((p) => !!p.archivedAt));
  showArchived = signal(false);
  invites = signal<EmailInvite[]>([]);
  busyInvite = signal<string | null>(null);
  loading = signal(true);
  error = signal<string | null>(null);
  notice = signal<string | null>(history.state?.notice ?? null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.partyService.list().subscribe({
      next: (parties) => {
        this.parties.set(parties);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(errorMessage(err));
        this.loading.set(false);
      },
    });
    this.loadInvites();
  }

  loadInvites(): void {
    this.inviteService.list().subscribe({
      next: (invites) => this.invites.set(invites),
      error: () => this.invites.set([]), // the party list shows any real problem
    });
  }

  accept(invite: EmailInvite): void {
    this.busyInvite.set(invite.partyId);
    this.inviteService.accept(invite.partyId).subscribe({
      next: () => {
        this.busyInvite.set(null);
        this.notice.set(`You joined "${invite.partyName}".`);
        this.load();
      },
      error: (err: HttpErrorResponse) => {
        this.busyInvite.set(null);
        this.error.set(errorMessage(err));
      },
    });
  }

  decline(invite: EmailInvite): void {
    if (!confirm(`Decline the invite to "${invite.partyName}"?`)) return;
    this.busyInvite.set(invite.partyId);
    this.inviteService.decline(invite.partyId).subscribe({
      next: () => {
        this.busyInvite.set(null);
        this.invites.update((list) => list.filter((i) => i.partyId !== invite.partyId));
      },
      error: (err: HttpErrorResponse) => {
        this.busyInvite.set(null);
        this.error.set(errorMessage(err));
      },
    });
  }

  remove(party: Party): void {
    if (!confirm(`Delete "${party.name}"? This cannot be undone.`)) return;

    this.partyService.remove(party._id).subscribe({
      next: () => {
        this.parties.update((list) => list.filter((p) => p._id !== party._id));
        this.notice.set(`Deleted "${party.name}".`);
      },
      error: (err: HttpErrorResponse) => this.error.set(errorMessage(err)),
    });
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  restore(party: Party): void {
    this.partyService.restore(party._id).subscribe({
      next: (saved) => {
        this.parties.update((list) => list.map((p) => (p._id === saved._id ? saved : p)));
        this.notice.set(`"${saved.name}" is back.`);
      },
      error: (err: HttpErrorResponse) => this.error.set(errorMessage(err)),
    });
  }
}
