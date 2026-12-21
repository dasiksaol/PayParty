import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { PartyDetail } from './party-detail';
import { AuthService } from '../../core/auth.service';

describe('PartyDetail', () => {
  let component: PartyDetail;
  let fixture: ComponentFixture<PartyDetail>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PartyDetail],
      // Fake router + fake backend, so the page can be created without a real server
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(PartyDetail);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('splits my balance into "you owe" and "you\'re owed" and hides other people\'s debts', () => {
    TestBed.inject(AuthService).user.set({ id: 'u1', name: 'Cole', email: 'c@x.com' });
    const f = TestBed.createComponent(PartyDetail);
    const page = f.componentInstance;
    page.party.set({
      _id: 'p1', name: 'Trip', owner: 'u1', myRole: 'owner',
      members: [
        { _id: 'm1', name: 'Cole', email: 'c@x.com', userId: 'u1', role: 'member' },
        { _id: 'm2', name: 'Sean', email: 's@x.com', userId: 'u2', role: 'member' },
        { _id: 'm3', name: 'Paul', email: 'p@x.com', userId: 'u3', role: 'member' },
      ],
    } as any);
    page.balances.set({
      debts: [
        { from: 'm1', to: 'm2', amountCents: 1400 },
        { from: 'm3', to: 'm1', amountCents: 900 },
        { from: 'm2', to: 'm3', amountCents: 3000 },
      ],
      evens: [{ a: 'm1', b: 'm3', amountCents: 500 }, { a: 'm2', b: 'm3', amountCents: 100 }],
      members: [], settlements: [], recentPayments: [], paidCents: 0, outstandingCents: 5300,
    } as any);
    expect(page.iOwe().map((d) => d.to)).toEqual(['m2']);
    expect(page.owedToMe().map((d) => d.from)).toEqual(['m3']);
    expect(page.iOweTotal()).toBe(1400);
    expect(page.owedToMeTotal()).toBe(900);
    expect(page.myEvens()).toEqual([{ other: 'm3', amountCents: 500 }]);

    page.openSide('owe');
    expect(page.sideOpen()).toBe('owe');
    page.closeSide();
    expect(page.sideOpen()).toBeNull();
  });
});
