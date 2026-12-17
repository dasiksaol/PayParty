import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export type MemberRole = 'member' | 'mod';
export type PartyRole = 'owner' | 'mod' | 'member';

export interface Member {
  _id: string;
  name: string;
  email?: string;
  userId?: string | null; // set once the person joined with their account
  role?: MemberRole;
}

export interface Party {
  _id: string;
  name: string;
  members: Member[];
  owner: string;
  myRole?: PartyRole | null; // what I am in this party
  inviteCode?: string; // only sent to the owner and mods
  inviteExpiresAt?: string;
  joinRequestCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface PartyInput {
  name: string;
  members: { _id?: string; name: string; email?: string }[];
}

export interface JoinRequest {
  _id: string;
  user: { _id: string; name: string; email: string };
  requestedAt: string;
}

export interface InviteLink {
  inviteCode: string;
  inviteExpiresAt: string;
}

@Injectable({ providedIn: 'root' })
export class PartyService {
  private http = inject(HttpClient);
  private url = `${environment.apiUrl}/parties`;

  list(): Observable<Party[]> {
    return this.http.get<Party[]>(this.url);
  }

  get(id: string): Observable<Party> {
    return this.http.get<Party>(`${this.url}/${id}`);
  }

  create(input: PartyInput): Observable<Party> {
    return this.http.post<Party>(this.url, input);
  }

  update(id: string, input: PartyInput): Observable<Party> {
    return this.http.patch<Party>(`${this.url}/${id}`, input);
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  setRole(id: string, memberId: string, role: MemberRole): Observable<Party> {
    return this.http.patch<Party>(`${this.url}/${id}/members/${memberId}/role`, { role });
  }

  // ----- Invite link and join requests (owner and mods) -----

  createLink(id: string): Observable<InviteLink> {
    return this.http.post<InviteLink>(`${this.url}/${id}/invite-link`, {});
  }

  deleteLink(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}/invite-link`);
  }

  joinRequests(id: string): Observable<JoinRequest[]> {
    return this.http.get<JoinRequest[]>(`${this.url}/${id}/join-requests`);
  }

  approve(id: string, requestId: string): Observable<Party> {
    return this.http.post<Party>(`${this.url}/${id}/join-requests/${requestId}/approve`, {});
  }

  decline(id: string, requestId: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}/join-requests/${requestId}`);
  }
}
