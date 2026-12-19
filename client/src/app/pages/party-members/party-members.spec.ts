import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { PartyMembers } from './party-members';

describe('PartyMembers', () => {
  it('lists members and shows join requests to the owner', () => {
    TestBed.configureTestingModule({
      imports: [PartyMembers],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'p1' }) } } },
      ],
    });
    const fixture = TestBed.createComponent(PartyMembers);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/parties/p1')).flush({
      _id: 'p1', name: 'Dinner', owner: 'u1', myRole: 'owner', createdAt: '', updatedAt: '',
      members: [{ _id: 'm1', name: 'Cole', email: 'c@x.com', userId: 'u1' }, { _id: 'm2', name: 'Sean', email: 's@x.com', userId: null }],
    });
    http.expectOne((r) => r.url.endsWith('/join-requests')).flush([
      { _id: 'j1', user: { _id: 'u5', name: 'Alex', email: 'a@x.com' }, requestedAt: '' },
    ]);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('2 members');
    expect(text).toContain('Asking to join');
    expect(text).toContain('Alex');
    http.verify();
  });
});
