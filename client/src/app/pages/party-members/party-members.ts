import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { JoinRequest, Member, Party, PartyService } from '../../core/party.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/error-message';

// Members of a party, the invite link and join requests (moved off the party page)
@Component({
  selector: 'app-party-members',
  imports: [RouterLink, DatePipe],
  templateUrl: './party-members.html',
  styleUrl: './party-members.css',
})
export class PartyMembers implements OnInit {
  private route = inject(ActivatedRoute);
  private partyService = inject(PartyService);
  private auth = inject(AuthService);

  partyId = '';
  party = signal<Party | null>(null);
  joinRequests = signal<JoinRequest[]>([]);
  loading = signal(true);
  busy = signal(false);
  copied = signal(false);
  error = signal<string | null>(null);
  actionError = signal<string | null>(null);
  notice = signal<string | null>(null);

  private myUserId = computed(() => this.auth.user()?.id ?? '');
  myRole = computed(() => this.party()?.myRole ?? 'owner');
  isOwner = computed(() => this.myRole() === 'owner');
  isManager = computed(() => this.myRole() === 'owner' || this.myRole() === 'mod');
  myMemberId = computed(
    () => this.party()?.members.find((m) => m.userId && m.userId === this.myUserId())?._id ?? '',
  );
  inviteUrl = computed(() => {
    const code = this.party()?.inviteCode;
    return code ? `${location.origin}/join/${code}` : '';
  });
  linkExpired = computed(() => {
    const at = this.party()?.inviteExpiresAt;
    return !!at && new Date(at).getTime() < Date.now();
  });

  ngOnInit(): void {
    this.partyId = this.route.snapshot.paramMap.get('id') ?? '';
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.partyService.get(this.partyId).subscribe({
      next: (party) => {
        this.party.set(party);
        this.loading.set(false);
        if (this.isManager()) this.loadRequests();
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }

  loadRequests(): void {
    this.partyService.joinRequests(this.partyId).subscribe({
      next: (list) => this.joinRequests.set(list),
      error: (err: HttpErrorResponse) => this.actionError.set(errorMessage(err)),
    });
  }

  initial(name: string): string {
    return (name || '?').trim().charAt(0).toUpperCase();
  }

  memberStatus(m: Member): string {
    if (m.userId && m.userId === this.party()?.owner) return 'Owner';
    if (m.userId) return m.role === 'mod' ? 'Mod' : 'Joined';
    if (m.email) return 'Invited';
    return 'Name only';
  }

  private run<T>(request: Observable<T>, done: (value: T) => void): void {
    this.busy.set(true);
    this.actionError.set(null);
    request.subscribe({
      next: (value) => {
        this.busy.set(false);
        done(value);
      },
      error: (err: HttpErrorResponse) => {
        this.busy.set(false);
        this.actionError.set(errorMessage(err));
      },
    });
  }

  makeLink(): void {
    this.run(this.partyService.createLink(this.partyId), (link) => {
      this.party.update((p) => (p ? { ...p, ...link } : p));
      this.copied.set(false);
    });
  }

  turnOffLink(): void {
    if (!confirm('Turn off the invite link? People with the old link won’t be able to ask to join.')) return;
    this.run(this.partyService.deleteLink(this.partyId), () =>
      this.party.update((p) => (p ? { ...p, inviteCode: undefined, inviteExpiresAt: undefined } : p)),
    );
  }

  copyLink(): void {
    navigator.clipboard?.writeText(this.inviteUrl()).then(
      () => this.copied.set(true),
      () => this.copied.set(false),
    );
  }

  approve(req: JoinRequest): void {
    this.run(this.partyService.approve(this.partyId, req._id), (party) => {
      this.party.set(party);
      this.joinRequests.update((list) => list.filter((r) => r._id !== req._id));
      this.notice.set(`${req.user.name} joined the party.`);
    });
  }

  decline(req: JoinRequest): void {
    this.run(this.partyService.decline(this.partyId, req._id), () =>
      this.joinRequests.update((list) => list.filter((r) => r._id !== req._id)),
    );
  }

  toggleMod(m: Member): void {
    const role = m.role === 'mod' ? 'member' : 'mod';
    this.run(this.partyService.setRole(this.partyId, m._id, role), (party) => this.party.set(party));
  }
}
