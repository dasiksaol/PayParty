import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, forkJoin } from 'rxjs';
import { Party, PartyService } from '../../core/party.service';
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
  imports: [RouterLink, DatePipe, NgTemplateOutlet],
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
  busyPaymentId = signal<string | null>(null); // the button that is saving
  busy = signal(false); // a manage action is saving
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


  // ----- Receipt filter + sort -----
  filter = signal<ReceiptFilter>({ ...DEFAULT_FILTER });
  shownReceipts = computed(() =>
    filterReceipts(this.receipts(), this.payments(), this.filter(), this.myMemberId()),
  );
  filtersOpen = signal(false); // the Show / From / To box under the search bar
  filterCount = computed(() => {
    const f = this.filter();
    return [f.show !== 'all', !!f.from, !!f.to].filter(Boolean).length;
  });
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

  // ----- Short lists: show 3, then "See more" -----
  private expandedLists = signal<Set<string>>(new Set());

  // Only debts I'm part of are shown: what I owe, and what I'm owed (biggest first)
  private myDebts = computed(() => {
    const me = this.myMemberId();
    return [...(this.balances()?.debts ?? [])]
      .filter((d) => d.from === me || d.to === me)
      .sort((a, b) => b.amountCents - a.amountCents);
  });
  iOwe = computed(() => this.myDebts().filter((d) => d.from === this.myMemberId()));
  owedToMe = computed(() => this.myDebts().filter((d) => d.to === this.myMemberId()));
  // Which details popup is open: "You owe" or "You're owed"
  sideOpen = signal<'owe' | 'owed' | null>(null);
  // Payments other people sent me that I still have to confirm
  decisionsForMe = computed(() => this.pendingSettlements().filter((s) => this.canConfirmSettlement(s)).length);
  // People I owe exactly as much as they owe me: nothing to pay, just "call it even"
  myEvens = computed(() => {
    const me = this.myMemberId();
    return (this.balances()?.evens ?? [])
      .filter((e) => e.a === me || e.b === me)
      .map((e) => ({ other: e.a === me ? e.b : e.a, amountCents: e.amountCents }));
  });
  iOweTotal = computed(() => this.iOwe().reduce((sum, d) => sum + d.amountCents, 0));
  owedToMeTotal = computed(() => this.owedToMe().reduce((sum, d) => sum + d.amountCents, 0));

  // Receipt payments and custom amounts in one list, newest first
  recentItems = computed(() => {
    const b = this.balances();
    if (!b) return [];
    const items = [
      ...(b.settlements ?? [])
        .filter((s) => s.status === 'confirmed' && this.involvesMe(s.from, s.to))
        .map((s) => ({
          id: s._id,
          text: `${this.memberName(s.from)} paid ${this.memberName(s.to)} toward the balance`,
          amountCents: s.amountCents,
          date: s.confirmedAt ?? s.createdAt,
        })),
      ...b.recentPayments.filter((pay) => this.involvesMe(pay.memberId, pay.payerId)).map((pay) => ({
        id: pay._id,
        text: `${this.memberName(pay.memberId)} paid ${this.memberName(pay.payerId)} for ${this.receiptTitle(pay.receipt)}`,
        amountCents: pay.amountCents,
        date: pay.paidAt,
      })),
    ];
    return items.sort((x, y) => String(y.date).localeCompare(String(x.date)));
  });

  pendingSettlements = computed(() =>
    (this.balances()?.settlements ?? []).filter((s) => s.status === 'pending' && this.involvesMe(s.from, s.to)),
  );
  confirmedSettlements = computed(() =>
    (this.balances()?.settlements ?? []).filter((s) => s.status === 'confirmed'),
  );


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
  isOpen(key: string, fallback = false): boolean {
    return this.openState()[key] ?? fallback;
  }

  // Everything starts closed; the page remembers what you open
  receiptOpen(r: Receipt): boolean {
    return this.isOpen('r:' + r._id);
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

  callItEven(e: { other: string; amountCents: number }): void {
    const name = this.memberName(e.other);
    if (!confirm(`You and ${name} owe each other ${this.money(e.amountCents)}. Mark both sides as paid?`)) return;
    this.run(
      this.paymentService.settle(this.partyId, { from: this.myMemberId(), to: e.other, even: true }),
      (res) => this.afterSettle(res, `You and ${name} are even. Marked ${res.updated} payments as paid.`),
    );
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

  // ----- Short lists -----

  isExpanded(key: string): boolean {
    return this.expandedLists().has(key);
  }

  shown<T>(list: T[], key: string): T[] {
    return this.isExpanded(key) ? list : list.slice(0, 3);
  }

  toggleList(key: string): void {
    this.expandedLists.update((set) => {
      const next = new Set(set);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  // ----- How to pay -----

  initial(name: string): string {
    return (name || '?').trim().charAt(0).toUpperCase();
  }


  openSide(side: 'owe' | 'owed'): void {
    this.actionError.set(null);
    this.sideOpen.set(side);
  }

  @HostListener('document:keydown.escape')
  closeSide(): void {
    this.sideOpen.set(null);
    this.amountDebt.set(null);
    this.pickingDebt.set(null);
  }

  peopleText(n: number): string {
    return n === 1 ? '1 person' : `${n} people`;
  }

  restoreParty(): void {
    this.run(this.partyService.restore(this.partyId), (saved) => {
      this.party.set(saved);
      this.notice.set('Party restored. You can make changes again.');
    });
  }

  // Is this money between me and someone else? (Other people's deals are hidden.)
  involvesMe(a: string, b: string): boolean {
    const me = this.myMemberId();
    return !!me && (a === me || b === me);
  }

  // Account id of a member who joined, so we can link to their profile (QR codes, links)
  userIdOf(memberId: string): string | null {
    return this.party()?.members.find((m) => m._id === memberId)?.userId ?? null;
  }
}
