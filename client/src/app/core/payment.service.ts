import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export type PaymentStatus = 'unpaid' | 'awaiting' | 'paid';

export interface PaymentRequest {
  _id: string;
  party: string;
  receipt: string;
  memberId: string; // who owes
  payerId: string; // who is owed
  amountCents: number;
  status: PaymentStatus;
  history: { status: PaymentStatus; at: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface Balances {
  debts: { from: string; to: string; amountCents: number }[]; // "from owes to"
  members: { memberId: string; owesCents: number; owedCents: number; netCents: number }[];
  paidCents: number;
  outstandingCents: number;
  recentPayments: {
    _id: string;
    receipt: string;
    memberId: string;
    payerId: string;
    amountCents: number;
    paidAt: string;
  }[];
}

// What each status is called on screen
export const STATUS_LABEL: Record<PaymentStatus, string> = {
  unpaid: 'Unpaid',
  awaiting: 'Awaiting confirmation',
  paid: 'Paid',
};

@Injectable({ providedIn: 'root' })
export class PaymentService {
  private http = inject(HttpClient);

  private url(partyId: string): string {
    return `${environment.apiUrl}/parties/${partyId}/payments`;
  }

  list(partyId: string): Observable<PaymentRequest[]> {
    return this.http.get<PaymentRequest[]>(this.url(partyId));
  }

  balances(partyId: string): Observable<Balances> {
    return this.http.get<Balances>(`${environment.apiUrl}/parties/${partyId}/balances`);
  }

  setStatus(partyId: string, paymentId: string, status: PaymentStatus): Observable<PaymentRequest> {
    return this.http.patch<PaymentRequest>(`${this.url(partyId)}/${paymentId}`, { status });
  }
}
