import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { forkJoin } from 'rxjs';
import { Party, PartyService } from '../../core/party.service';
import { Receipt, ReceiptService } from '../../core/receipt.service';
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

  partyId = '';
  party = signal<Party | null>(null);
  receipts = signal<Receipt[]>([]);
  loading = signal(true);
  error = signal<string | null>(null); // the page could not load
  actionError = signal<string | null>(null); // a delete failed
  notice = signal<string | null>(history.state?.notice ?? null);

  protected money = formatCents;

  // member id -> member name, rebuilt whenever the party changes
  private names = computed(
    () => new Map((this.party()?.members ?? []).map((m) => [m._id, m.name])),
  );
  memberList = computed(() => (this.party()?.members ?? []).map((m) => m.name).join(', '));
  totalSpent = computed(() => this.receipts().reduce((sum, r) => sum + r.totalCents, 0));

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
    }).subscribe({
      next: ({ party, receipts }) => {
        this.party.set(party);
        this.receipts.set(receipts);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }

  memberName(id: string): string {
    return this.names().get(id) ?? 'Former member';
  }

  remove(receipt: Receipt): void {
    if (!confirm(`Delete "${receipt.title}"? This cannot be undone.`)) return;
    this.actionError.set(null);

    this.receiptService.remove(this.partyId, receipt._id).subscribe({
      next: () => {
        this.receipts.update((list) => list.filter((r) => r._id !== receipt._id));
        this.notice.set(`Deleted "${receipt.title}".`);
      },
      error: (err: HttpErrorResponse) => this.actionError.set(errorMessage(err)),
    });
  }
}