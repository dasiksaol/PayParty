import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Join } from './join';
import { environment } from '../../../environments/environment';

describe('Join page', () => {
  let fixture: ComponentFixture<Join>;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/invites/code/abc123`;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Join],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ code: 'abc123' }) } } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Join);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('shows the party and sends a join request', async () => {
    http.expectOne(url).flush({ partyId: 'p1', partyName: 'Ski trip', ownerName: 'Cole', status: 'none' });
    await fixture.whenStable();
    expect(text()).toContain('Join Ski trip');

    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    http.expectOne(`${url}/request`).flush({ partyName: 'Ski trip' }, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    expect(text()).toContain('Request sent');
  });

  it('shows a clear message for an expired link', async () => {
    http.expectOne(url).flush(
      { error: 'This invite link is invalid or has expired' },
      { status: 404, statusText: 'Not Found' },
    );
    await fixture.whenStable();
    expect(text()).toContain('invalid or has expired');
  });
});
