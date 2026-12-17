import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, forkJoin } from 'rxjs';
import { JoinRequest, Member, Party, PartyService } from '../../core/party.service';
import { Receipt, ReceiptService } from '../../core/receipt.service';
import {
  Balances,
  PaymentRequest,
  PaymentService,
  PaymentStatus,
  STATUS_LABEL,
} from '../../core/payment.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/error-message';
import { formatCents } from '../../core/money';

@Component({
  selector: 'app-party-detail',
  imports: [RouterLink, DatePipe],
  templateUrl: './party-detail.html',
  styleUrl: './party-detail.css',
})
export class PartyDetail implements OnInit {
  private route = inject(ActivatedRoute);
  private partyService = inject(PartyService);
  private receiptService = inject(ReceiptService);
  private paymentService = inject(PaymentService);
  private auth = inject(AuthService);

  partyId = '';
  party = signal<Party | null>(null);
  receipts = signal<Receipt[]>([]);
  payments = signal<PaymentRequest[]>([]);
  balances = signal<Balances | null>(null);
  joinRequests = signal<JoinRequest[]>([]);
  busyPaymentId = signal<string | null>(null); // the button that is saving
  busy = signal(false); // a manage action is saving
  copied = signal(false);
  loading = signal(true);
  error = signal<string | null>(null); // the page could not load
  actionError = signal<string | null>(null); // an action failed
  notice = signal<string | null>(history.state?.notice ?? null);

  protected money = formatCents;
  protected statusLabel = STATUS_LABEL;

  // ----- Who am I in this party? -----
  private myUserId = computed(() => this.auth.user()?.id ?? '');
  myRole = computed(() => this.party()?.myRole ?? 'owner');
  isOwner = computed(() => this.myRole() === 'owner');
  isManager = computed(() => this.myRole() === 'owner' || this.myRole() === 'mod');
  myMemberId = computed(
    () => this.party()?.members.find((m) => m.userId && m.userId === this.myUserId())?._id ?? '',
  );

  // member id -> member name, rebuilt whenever the party changes
  private names = computed(
    () => new Map((this.party()?.members ?? []).map((m) => [m._id, m.name])),
  );
  totalSpent = computed(() => this.receipts().reduce((sum, r) => sum + r.totalCents, 0));

  // "receiptId:memberId" -> that person's payment request for that receipt
  private paymentIndex = computed(
    () => new Map(this.payments().map((p) => [`${p.receipt}:${p.memberId}`, p])),
  );

  // What I owe and what I'm owed, from the balances
  mySummary = computed(() => {
    const id = this.myMemberId();
    return this.balances()?.members.find((m) => m.memberId === id) ?? null;
  });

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
    forkJoin({
      party: this.partyService.get(this.partyId),
      receipts: this.receiptService.list(this.partyId),
      payments: this.paymentService.list(this.partyId),
      balances: this.paymentService.balances(this.partyId),
    }).subscribe({
      next: ({ party, receipts, payments, balances }) => {
        this.party.set(party);
        this.receipts.set(receipts);
        this.payments.set(payments);
        this.balances.set(balances);
        this.loading.set(false);
        if (this.isManager()) this.loadRequests();
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }

  // Balances change whenever a status changes or a receipt is deleted
  refreshBalances(): void {
    this.paymentService.balances(this.partyId).subscribe({
      next: (balances) => this.balances.set(balances),
      error: (err: HttpErrorResponse) => this.actionError.set(errorMessage(err)),
    });
  }

  receiptTitle(id: string): string {
    return this.receipts().find((r) => r._id === id)?.title ?? 'Deleted receipt';
  }

  memberName(id: string): string {
    const name = this.names().get(id) ?? 'Former member';
    return id === this.myMemberId() ? `${name} (you)` : name;
  }

  memberStatus(m: Member): string {
    if (m.userId && m.userId === this.party()?.owner) return 'Owner';
    if (m.userId) return m.role === 'mod' ? 'Mod' : 'Joined';
    if (m.email) return 'Invited';
    return 'Name only';
  }

  paymentFor(receipt: Receipt, memberId: string): PaymentRequest | undefined {
    return this.paymentIndex().get(`${receipt._id}:${memberId}`);
  }

  // Same rule as the server: locked once any payment is awaiting or paid
  isLocked(receipt: Receipt): boolean {
    return this.payments().some((p) => p.receipt === receipt._id && p.status !== 'unpaid');
  }

  // Same rules as the server
  canEditReceipt(receipt: Receipt): boolean {
    return this.isManager() || (!!receipt.createdBy && receipt.createdBy === this.myUserId());
  }
  canManagePayment(pay: PaymentRequest): boolean {
    return this.isManager() || pay.payerId === this.myMemberId();
  }
  isMyDebt(pay: PaymentRequest): boolean {
    return pay.memberId === this.myMemberId();
  }

  setStatus(payment: PaymentRequest, status: PaymentStatus): void {
    this.busyPaymentId.set(payment._id);
    this.actionError.set(null);

    this.paymentService.setStatus(this.partyId, payment._id, status).subscribe({
      next: (updated) => {
        this.payments.update((list) => list.map((p) => (p._id === updated._id ? updated : p)));
        this.busyPaymentId.set(null);
        this.refreshBalances();
      },
      error: (err: HttpErrorResponse) => {
        this.actionError.set(errorMessage(err));
        this.busyPaymentId.set(null);
      },
    });
  }

  remove(receipt: Receipt): void {
    if (!confirm(`Delete "${receipt.title}"? This cannot be undone.`)) return;
    this.actionError.set(null);

    this.receiptService.remove(this.partyId, receipt._id).subscribe({
      next: () => {
        this.receipts.update((list) => list.filter((r) => r._id !== receipt._id));
        this.payments.update((list) => list.filter((p) => p.receipt !== receipt._id));
        this.refreshBalances();
        this.notice.set(`Deleted "${receipt.title}".`);
      },
      error: (err: HttpErrorResponse) => this.actionError.set(errorMessage(err)),
    });
  }

  // ----- Owner and mods: invite link, join requests, roles -----

  loadRequests(): void {
    this.partyService.joinRequests(this.partyId).subscribe({
      next: (list) => this.joinRequests.set(list),
      error: (err: HttpErrorResponse) => this.actionError.set(errorMessage(err)),
    });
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
