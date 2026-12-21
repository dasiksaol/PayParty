import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { PartyActivity } from './party-activity';

describe('PartyActivity', () => {
  it('groups lines by day and loads older ones', () => {
    TestBed.configureTestingModule({
      imports: [PartyActivity],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'p1' }) } } },
      ],
    });
    const fixture = TestBed.createComponent(PartyActivity);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/parties/p1')).flush({ _id: 'p1', name: 'Trip', members: [] });
    http.expectOne((r) => r.url.endsWith('/parties/p1/activity')).flush({
      items: [
        { _id: 'a', actorName: 'Sean', text: 'added receipt "Pizza" ($30.00)', createdAt: '2026-12-21T10:00:00Z' },
        { _id: 'b', actorName: 'Cole', text: 'created the party', createdAt: '2026-12-21T09:00:00Z' },
        { _id: 'c', actorName: 'Cole', text: 'edited the party', createdAt: '2026-12-19T09:00:00Z' },
      ],
      more: true,
    });
    const page = fixture.componentInstance;
    expect(page.days().length).toBe(2);
    page.load();
    const older = http.expectOne((r) => r.url.includes('/activity?before='));
    expect(older.request.url).toContain(encodeURIComponent('2026-12-19T09:00:00Z'));
    older.flush({ items: [], more: false });
    expect(page.more()).toBe(false);
  });
});
