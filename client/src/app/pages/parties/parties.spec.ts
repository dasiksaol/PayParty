import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Parties } from './parties';
import { environment } from '../../../environments/environment';

describe('Parties page', () => {
  let fixture: ComponentFixture<Parties>;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/parties`;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Parties],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(Parties);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges(); // runs ngOnInit, which calls GET /parties
  });

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('shows a loading message, then the parties from the API', async () => {
    expect(text()).toContain('Loading parties');

    http.expectOne(url).flush([
      { _id: 'p1', name: 'Friday dinner', members: [{ _id: 'm1', name: 'Cole' }], owner: 'u1', createdAt: '', updatedAt: '' },
    ]);
    await fixture.whenStable();

    expect(text()).toContain('Friday dinner');
    expect(text()).not.toContain('Loading parties');
  });

  it('shows the empty state when there are no parties', async () => {
    http.expectOne(url).flush([]);
    await fixture.whenStable();
    expect(text()).toContain('You have no parties yet');
  });

  it('shows a friendly error when the server cannot be reached', async () => {
    http.expectOne(url).error(new ProgressEvent('error')); // status 0 = network down
    await fixture.whenStable();
    expect(text()).toContain('Cannot reach the server');
  });

  it('shows email invites and accepts one', async () => {
    http.expectOne(url).flush([]);
    http.expectOne(`${environment.apiUrl}/invites`).flush([
      { partyId: 'p9', partyName: 'Ski trip', memberName: 'Sean', ownerName: 'Cole' },
    ]);
    await fixture.whenStable();
    expect(text()).toContain("You're invited");
    expect(text()).toContain('Ski trip');

    const accept = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Accept',
    )!;
    accept.click();
    const req = http.expectOne(`${environment.apiUrl}/invites/p9/accept`);
    expect(req.request.method).toBe('POST');
  });
});
