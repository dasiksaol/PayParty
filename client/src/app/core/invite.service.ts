import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

// A party that added my email as a member
export interface EmailInvite {
  partyId: string;
  partyName: string;
  memberName: string;
  ownerName: string;
}

// What a join link shows before you join
export interface LinkPreview {
  partyId: string;
  partyName: string;
  ownerName: string;
  status: 'none' | 'requested' | 'member';
}

@Injectable({ providedIn: 'root' })
export class InviteService {
  private http = inject(HttpClient);
  private url = `${environment.apiUrl}/invites`;

  list(): Observable<EmailInvite[]> {
    return this.http.get<EmailInvite[]>(this.url);
  }

  accept(partyId: string): Observable<{ partyId: string; partyName: string }> {
    return this.http.post<{ partyId: string; partyName: string }>(`${this.url}/${partyId}/accept`, {});
  }

  decline(partyId: string): Observable<void> {
    return this.http.post<void>(`${this.url}/${partyId}/decline`, {});
  }

  preview(code: string): Observable<LinkPreview> {
    return this.http.get<LinkPreview>(`${this.url}/code/${encodeURIComponent(code)}`);
  }

  requestToJoin(code: string): Observable<{ partyName: string }> {
    return this.http.post<{ partyName: string }>(`${this.url}/code/${encodeURIComponent(code)}/request`, {});
  }
}
