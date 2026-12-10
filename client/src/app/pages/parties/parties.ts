import { Component, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/auth.service';
import { Party, PartyService } from '../../core/party.service';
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
  private router = inject(Router);

  parties = signal<Party[]>([]);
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
}