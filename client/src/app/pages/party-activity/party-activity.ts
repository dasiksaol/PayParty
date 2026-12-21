import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivityItem, PartyService } from '../../core/party.service';
import { errorMessage } from '../../core/error-message';

// Who did what in a party, newest first, grouped by day. Lines older than ~6 months are gone.
@Component({
  selector: 'app-party-activity',
  imports: [RouterLink, DatePipe],
  templateUrl: './party-activity.html',
})
export class PartyActivity implements OnInit {
  private route = inject(ActivatedRoute);
  private partyService = inject(PartyService);

  partyId = '';
  partyName = signal('');
  items = signal<ActivityItem[]>([]);
  more = signal(false);
  loading = signal(true);
  loadingMore = signal(false);
  error = signal<string | null>(null);

  // [{ day: '2026-12-21', items: [...] }, ...]
  days = computed(() => {
    const groups: { day: string; items: ActivityItem[] }[] = [];
    for (const item of this.items()) {
      const day = new Date(item.createdAt).toDateString();
      const last = groups[groups.length - 1];
      if (last && last.day === day) last.items.push(item);
      else groups.push({ day, items: [item] });
    }
    return groups;
  });

  ngOnInit(): void {
    this.partyId = this.route.snapshot.paramMap.get('id') ?? '';
    this.partyService.get(this.partyId).subscribe({
      next: (party) => this.partyName.set(party.name),
      error: () => {},
    });
    this.load();
  }

  load(): void {
    const older = this.items().length > 0;
    const before = older ? this.items()[this.items().length - 1].createdAt : undefined;
    (older ? this.loadingMore : this.loading).set(true);
    this.partyService.activity(this.partyId, before).subscribe({
      next: (page) => {
        this.items.update((list) => [...list, ...page.items]);
        this.more.set(page.more);
        this.loading.set(false);
        this.loadingMore.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(errorMessage(err));
        this.loading.set(false);
        this.loadingMore.set(false);
      },
    });
  }

  initial(name: string): string {
    return (name || '?').trim().charAt(0).toUpperCase();
  }
}
