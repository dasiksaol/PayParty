import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface ReceiptItem {
  _id?: string;
  name: string;
  amountCents: number;
  memberIds: string[];
}

export interface ReceiptFee {
  _id?: string;
  name: string;
  amountCents: number;
}

export interface Share {
  memberId: string;
  amountCents: number;
}

export interface Receipt {
  _id: string;
  party: string;
  title: string;
  date: string;
  payerId: string;
  items: ReceiptItem[];
  fees: ReceiptFee[];
  totalCents: number;
  shares: Share[];
  createdBy?: string | null; // the account that added it
  createdAt: string;
  updatedAt: string;
}

// What we send when creating or editing (the server computes the shares)
export interface ReceiptInput {
  title: string;
  date: string;
  payerId: string;
  items: { name: string; amountCents: number; memberIds: string[] }[];
  fees: { name: string; amountCents: number }[];
  totalCents: number;
}

@Injectable({ providedIn: 'root' })
export class ReceiptService {
  private http = inject(HttpClient);

  private url(partyId: string): string {
    return `${environment.apiUrl}/parties/${partyId}/receipts`;
  }

  list(partyId: string): Observable<Receipt[]> {
    return this.http.get<Receipt[]>(this.url(partyId));
  }

  get(partyId: string, receiptId: string): Observable<Receipt> {
    return this.http.get<Receipt>(`${this.url(partyId)}/${receiptId}`);
  }

  create(partyId: string, input: ReceiptInput): Observable<Receipt> {
    return this.http.post<Receipt>(this.url(partyId), input);
  }

  update(partyId: string, receiptId: string, input: ReceiptInput): Observable<Receipt> {
    return this.http.patch<Receipt>(`${this.url(partyId)}/${receiptId}`, input);
  }

  remove(partyId: string, receiptId: string): Observable<void> {
    return this.http.delete<void>(`${this.url(partyId)}/${receiptId}`);
  }
}