import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { PayQr, ProfileService, PublicProfile } from '../../core/profile.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/error-message';

// Read-only profile: how to pay this person (QR codes, links, note)
@Component({
  selector: 'app-person',
  imports: [RouterLink],
  templateUrl: './person.html',
})
export class PersonPage implements OnInit {
  private route = inject(ActivatedRoute);
  private profiles = inject(ProfileService);
  private auth = inject(AuthService);

  person = signal<PublicProfile | null>(null);
  loading = signal(true);
  error = signal<string | null>(null);
  bigQr = signal<PayQr | null>(null); // QR shown large, easier to scan
  fromParty = ''; // party page to go back to, if we came from one

  isMe = computed(() => this.person()?.id === this.auth.user()?.id);
  hasPayInfo = computed(() => {
    const p = this.person();
    return !!p && (p.payQrs.length > 0 || p.payLinks.length > 0 || !!p.payNote);
  });

  ngOnInit(): void {
    this.fromParty = this.route.snapshot.queryParamMap.get('from') ?? '';
    const userId = this.route.snapshot.paramMap.get('userId') ?? '';
    this.profiles.person(userId).subscribe({
      next: (p) => {
        this.person.set(p);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(err.status === 404 ? 'Profile not found. You can only see people who share a party with you.' : errorMessage(err));
        this.loading.set(false);
      },
    });
  }

  initial(name: string): string {
    return (name || '?').trim().charAt(0).toUpperCase();
  }
}
