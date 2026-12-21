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
  itemDefault?: ItemDefault; // who new receipt items start split between
  archivedAt?: string | null; // set while the party is archived (read-only)
  createdAt: string;
  updatedAt: string;
}

export type ItemDefault = 'everyone' | 'none';

export interface ActivityItem {
  _id: string;
  actorName: string;
  text: string; // e.g. 'added receipt "Pizza" ($30.00)'
  createdAt: string;
}

export interface ActivityPage {
  items: ActivityItem[];
  more: boolean;
}

export interface PartyInput {
  name: string;
  itemDefault?: ItemDefault;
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

  archive(id: string): Observable<Party> {
    return this.http.post<Party>(`${this.url}/${id}/archive`, {});
  }

  restore(id: string): Observable<Party> {
    return this.http.delete<Party>(`${this.url}/${id}/archive`);
  }

  // Newest 30 lines; pass the oldest date you have to get the next 30
  activity(id: string, before?: string): Observable<ActivityPage> {
    const query = before ? `?before=${encodeURIComponent(before)}` : '';
    return this.http.get<ActivityPage>(`${this.url}/${id}/activity${query}`);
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
