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
  paidCents?: number; // part already paid with a custom amount
  status: PaymentStatus;
  history: { status: PaymentStatus; at: string }[];
  createdAt: string;
  updatedAt: string;
}

// A custom-amount payment toward a balance ("Sean paid Cole $20")
export interface Settlement {
  _id: string;
  from: string; // member who paid
  to: string; // member who got it
  amountCents: number;
  status: 'pending' | 'confirmed' | 'rejected';
  createdAt: string;
  confirmedAt: string | null;
}

export interface Balances {
  debts: { from: string; to: string; amountCents: number }[]; // "from owes to"
  evens?: { a: string; b: string; amountCents: number }[]; // owe each other the same amount (each way)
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
  settlements?: Settlement[]; // pending first, then the latest confirmed
}

// What each status is called on screen
export const STATUS_LABEL: Record<PaymentStatus, string> = {
  unpaid: 'Unpaid',
  awaiting: 'Awaiting confirmation',
  paid: 'Paid',
};

export interface SettleResult {
  updated: number;
  payments: PaymentRequest[];
}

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

  // Pay off what "from" owes "to" in one go: everything, or only the picked receipts
  settle(
    partyId: string,
    body: { from: string; to: string; receiptIds?: string[]; amountCents?: number; even?: boolean },
  ): Observable<SettleResult> {
    return this.http.post<SettleResult>(
      `${this.url(partyId)}/settle`,
      body,
    );
  }

  confirmSettlement(partyId: string, id: string): Observable<SettleResult> {
    return this.http.post<SettleResult>(`${this.url(partyId)}/settlements/${id}/confirm`, {});
  }

  rejectSettlement(partyId: string, id: string): Observable<SettleResult> {
    return this.http.post<SettleResult>(`${this.url(partyId)}/settlements/${id}/reject`, {});
  }

  cancelSettlement(partyId: string, id: string): Observable<SettleResult> {
    return this.http.delete<SettleResult>(`${this.url(partyId)}/settlements/${id}`);
  }

  setStatus(partyId: string, paymentId: string, status: PaymentStatus): Observable<PaymentRequest> {
    return this.http.patch<PaymentRequest>(`${this.url(partyId)}/${paymentId}`, { status });
  }
}
