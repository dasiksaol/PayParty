import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface Member {
  _id: string;
  name: string;
}

export interface Party {
  _id: string;
  name: string;
  members: Member[];
  owner: string;
  createdAt: string;
  updatedAt: string;
}

export interface PartyInput {
  name: string;
  members: { _id?: string; name: string }[];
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
}