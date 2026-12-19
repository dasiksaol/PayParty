import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { PersonPage } from './person';

function setup() {
  TestBed.configureTestingModule({
    imports: [PersonPage],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: convertToParamMap({ userId: 'u2' }), queryParamMap: convertToParamMap({ from: 'p1' }) } },
      },
    ],
  });
  const fixture = TestBed.createComponent(PersonPage);
  const http = TestBed.inject(HttpTestingController);
  fixture.detectChanges();
  return { fixture, http };
}

describe('PersonPage', () => {
  it('shows every QR code and the links', () => {
    const { fixture, http } = setup();
    http.expectOne((r) => r.url.endsWith('/profile/people/u2')).flush({
      id: 'u2', name: 'Mia', payNote: 'cash ok', payLinks: [{ label: 'PayPal', url: 'https://paypal.me/mia' }],
      payQrs: [{ id: 'a', label: 'ABA', image: 'data:image/png;base64,x' }, { id: 'b', label: 'Wing', image: 'data:image/png;base64,x' }],
    });
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.qr-card').length).toBe(2);
    expect(el.textContent).toContain('PayPal');
    expect(el.textContent).toContain('Back to party');
  });

  it('explains a 404', () => {
    const { fixture, http } = setup();
    http.expectOne(() => true).flush({ message: 'nope' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('share a party');
  });
});
