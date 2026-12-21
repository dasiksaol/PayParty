import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface PayLink {
  label: string; // e.g. "PayPal"
  url: string;
}

export interface PayQr {
  id: string;
  label: string; // e.g. "ABA" or "Wing"
  image: string; // picture as a data URL
}

// What anyone in a party with me can see on my profile page
export interface PublicProfile {
  id: string;
  name: string;
  payNote: string; // e.g. "ABA 000 123 456"
  payLinks: PayLink[];
  payQrs: PayQr[];
}

// My own profile also has my email
export interface Profile extends PublicProfile {
  email: string;
  hasPassword?: boolean; // false for accounts made with "Sign in with Google"
}

@Injectable({ providedIn: 'root' })
export class ProfileService {
  private http = inject(HttpClient);
  private url = `${environment.apiUrl}/profile`;

  get(): Observable<Profile> {
    return this.http.get<Profile>(this.url);
  }

  update(changes: { name?: string; payNote?: string; payLinks?: PayLink[] }): Observable<Profile> {
    return this.http.patch<Profile>(this.url, changes);
  }

  addQr(label: string, image: string): Observable<Profile> {
    return this.http.post<Profile>(`${this.url}/qrs`, { label, image });
  }

  renameQr(qrId: string, label: string): Observable<Profile> {
    return this.http.patch<Profile>(`${this.url}/qrs/${qrId}`, { label });
  }

  deleteQr(qrId: string): Observable<Profile> {
    return this.http.delete<Profile>(`${this.url}/qrs/${qrId}`);
  }

  // Someone else's profile (only people who share a party with me)
  person(userId: string): Observable<PublicProfile> {
    return this.http.get<PublicProfile>(`${this.url}/people/${userId}`);
  }
}
