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
  SettleResult,
  Settlement,
} from '../../core/payment.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/error-message';
import { formatCents, toCents } from '../../core/money';
import {
  DEFAULT_FILTER,
  ReceiptFilter,
  filterReceipts,
  isOpen as receiptIsOpen,
} from '../../core/receipt-filter';

type Debt = Balances['debts'][number];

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

  // ----- Receipt filter + sort -----
  filter = signal<ReceiptFilter>({ ...DEFAULT_FILTER });
  shownReceipts = computed(() =>
    filterReceipts(this.receipts(), this.payments(), this.filter(), this.myMemberId()),
  );
  filterActive = computed(() => {
    const f = this.filter();
    return !!(f.search || f.from || f.to || f.show !== 'all');
  });

  // ----- Collapsible sections (remembered per party in this browser) -----
  private openState = signal<Record<string, boolean>>({});

  // ----- Settle up -----
  pickingDebt = signal<string | null>(null); // which debt's "pick receipts" list is open
  picked = signal<Set<string>>(new Set()); // receipt ids ticked in that list
  amountDebt = signal<string | null>(null); // which debt's "pay an amount" box is open
  amountText = signal('');
  amountError = signal<string | null>(null);

  pendingSettlements = computed(() =>
    (this.balances()?.settlements ?? []).filter((s) => s.status === 'pending'),
  );
  confirmedSettlements = computed(() =>
    (this.balances()?.settlements ?? []).filter((s) => s.status === 'confirmed'),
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
    this.openState.set(this.readOpenState());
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

  // ----- Collapsible sections -----

  private get storageKey(): string {
    return `payparty_open_${this.partyId}`;
  }

  private readOpenState(): Record<string, boolean> {
    try {
      return JSON.parse(localStorage.getItem(this.storageKey) ?? '{}');
    } catch {
      return {};
    }
  }

  // key: 'members' | 'balances' | 'receipts' | 'r:<receiptId>'
  isOpen(key: string, fallback = true): boolean {
    return this.openState()[key] ?? fallback;
  }

  // Receipts start open only if they still need something from me
  receiptOpen(r: Receipt): boolean {
    return this.isOpen('r:' + r._id, this.needsMe(r));
  }

  onToggle(key: string, event: Event): void {
    const open = (event.target as HTMLDetailsElement).open;
    if (this.openState()[key] === open) return;
    this.setOpen({ [key]: open });
  }

  setAllReceipts(open: boolean): void {
    const changes: Record<string, boolean> = {};
    for (const r of this.shownReceipts()) changes['r:' + r._id] = open;
    this.setOpen(changes);
  }

  private setOpen(changes: Record<string, boolean>): void {
    this.openState.update((state) => ({ ...state, ...changes }));
    localStorage.setItem(this.storageKey, JSON.stringify(this.openState()));
  }

  // ----- Receipt summary line -----

  needsMe(r: Receipt): boolean {
    const me = this.myMemberId();
    return this.payments().some(
      (p) => p.receipt === r._id && p.status !== 'paid' && (p.memberId === me || p.payerId === me),
    );
  }

  openCount(r: Receipt): number {
    return this.payments().filter((p) => p.receipt === r._id && p.status !== 'paid').length;
  }

  isSettled(r: Receipt): boolean {
    return !receiptIsOpen(r, this.payments());
  }

  myOpenShare(r: Receipt): number {
    const me = this.myMemberId();
    const p = this.payments().find((x) => x.receipt === r._id && x.memberId === me && x.status !== 'paid');
    return p ? this.leftOn(p) : 0;
  }

  // ----- Receipt filter -----

  setFilter<K extends keyof ReceiptFilter>(key: K, value: ReceiptFilter[K]): void {
    this.filter.update((f) => ({ ...f, [key]: value }));
  }

  clearFilter(): void {
    this.filter.update((f) => ({ ...DEFAULT_FILTER, sort: f.sort }));
  }

  // ----- Settle up -----

  debtKey(d: Debt): string {
    return `${d.from}>${d.to}`;
  }

  canSettle(d: Debt): boolean {
    const me = this.myMemberId();
    return this.isManager() || d.from === me || d.to === me;
  }

  // The person who owes can only say "I sent it"; the person owed (or a mod) confirms
  confirms(d: Debt): boolean {
    return this.isManager() || d.to === this.myMemberId();
  }

  // How I relate to this debt: I'm owed the money, I owe it, or I'm a mod/owner helping out
  sideOf(d: Debt): 'owed' | 'owes' | 'manager' {
    const me = this.myMemberId();
    if (d.to === me) return 'owed';
    if (d.from === me) return 'owes';
    return 'manager';
  }

  // Button words depend on which side I'm on
  settleText(d: Debt): { all: string; amount: string; submit: string; pick: string } {
    switch (this.sideOf(d)) {
      case 'owed':
        return { all: 'Got it all', amount: 'Got part of it', submit: 'Record', pick: 'Mark paid' };
      case 'owes':
        return { all: 'I paid it all', amount: 'Pay an amount', submit: 'I sent this', pick: 'Mark sent' };
      default:
        return { all: 'Mark all paid', amount: 'Record a payment', submit: 'Record', pick: 'Mark paid' };
    }
  }

  // Receipts where "from" still owes "to"
  openDebtsFor(d: Debt): PaymentRequest[] {
    return this.payments().filter(
      (p) => p.memberId === d.from && p.payerId === d.to && p.status !== 'paid',
    );
  }

  // What is still left on one payment request
  leftOn(p: PaymentRequest): number {
    return p.amountCents - (p.paidCents ?? 0);
  }

  togglePicker(d: Debt): void {
    const key = this.debtKey(d);
    this.pickingDebt.set(this.pickingDebt() === key ? null : key);
    this.amountDebt.set(null);
    this.picked.set(new Set());
  }

  toggleAmount(d: Debt): void {
    const key = this.debtKey(d);
    this.amountDebt.set(this.amountDebt() === key ? null : key);
    this.pickingDebt.set(null);
    this.amountText.set('');
    this.amountError.set(null);
  }

  payAmount(d: Debt): void {
    const cents = toCents(this.amountText());
    const max = this.openDebtsFor(d).reduce((sum, p) => sum + this.leftOn(p), 0);
    if (cents === null || cents < 1) {
      this.amountError.set('Enter an amount like 20 or 12.50');
      return;
    }
    if (cents > max) {
      this.amountError.set(`That's more than what is owed (${this.money(max)})`);
      return;
    }
    this.amountError.set(null);
    this.run(
      this.paymentService.settle(this.partyId, { from: d.from, to: d.to, amountCents: cents }),
      (res) =>
        this.afterSettle(
          res,
          this.confirms(d)
            ? `Recorded ${this.money(cents)} from ${this.memberName(d.from)}.`
            : `Sent ${this.money(cents)}. ${this.memberName(d.to)} needs to confirm.`,
        ),
    );
  }

  canConfirmSettlement(s: Settlement): boolean {
    return this.isManager() || s.to === this.myMemberId();
  }

  canCancelSettlement(s: Settlement): boolean {
    return this.isManager() || s.from === this.myMemberId();
  }

  confirmSettlement(s: Settlement): void {
    this.run(this.paymentService.confirmSettlement(this.partyId, s._id), (res) =>
      this.afterSettle(res, `Confirmed ${this.money(s.amountCents)} from ${this.memberName(s.from)}.`),
    );
  }

  rejectSettlement(s: Settlement): void {
    if (!confirm(`Reject ${this.money(s.amountCents)} from ${this.memberName(s.from)}? Use this if it never arrived.`)) return;
    this.run(this.paymentService.rejectSettlement(this.partyId, s._id), (res) =>
      this.afterSettle(res, 'Payment rejected.'),
    );
  }

  cancelSettlement(s: Settlement): void {
    this.run(this.paymentService.cancelSettlement(this.partyId, s._id), (res) =>
      this.afterSettle(res, 'Payment taken back.'),
    );
  }

  private afterSettle(res: SettleResult, message: string): void {
    this.payments.set(res.payments);
    this.pickingDebt.set(null);
    this.amountDebt.set(null);
    this.picked.set(new Set());
    this.refreshBalances();
    this.notice.set(message);
  }

  togglePick(receiptId: string, checked: boolean): void {
    this.picked.update((set) => {
      const next = new Set(set);
      if (checked) next.add(receiptId);
      else next.delete(receiptId);
      return next;
    });
  }

  pickedTotal(d: Debt): number {
    const picked = this.picked();
    return this.openDebtsFor(d)
      .filter((p) => picked.has(p.receipt))
      .reduce((sum, p) => sum + this.leftOn(p), 0);
  }

  settleAll(d: Debt): void {
    const amount = this.money(d.amountCents);
    const question = {
      owed: `Did ${this.memberName(d.from)} pay you the full ${amount}?`,
      owes: `Mark the full ${amount} to ${this.memberName(d.to)} as sent? They'll confirm it.`,
      manager: `Mark ${this.memberName(d.from)}'s full ${amount} to ${this.memberName(d.to)} as paid?`,
    }[this.sideOf(d)];
    if (!confirm(question)) return;
    this.settle(d, undefined);
  }

  settlePicked(d: Debt): void {
    const receiptIds = [...this.picked()];
    if (receiptIds.length === 0) return;
    this.settle(d, receiptIds);
  }

  private settle(d: Debt, receiptIds: string[] | undefined): void {
    this.run(
      this.paymentService.settle(this.partyId, { from: d.from, to: d.to, receiptIds }),
      (res) =>
        this.afterSettle(
          res,
          this.confirms(d)
            ? `Marked ${res.updated} ${res.updated === 1 ? 'payment' : 'payments'} as paid.`
            : `Marked as sent. ${this.memberName(d.to)} needs to confirm.`,
        ),
    );
  }
}
