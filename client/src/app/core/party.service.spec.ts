import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Party, PartyService } from './party.service';
import { environment } from '../../environments/environment';

describe('PartyService', () => {
  let service: PartyService;
  let http: HttpTestingController; // a fake backend we control
  const url = `${environment.apiUrl}/parties`;

  const party: Party = {
    _id: 'p1',
    name: 'Friday dinner',
    members: [{ _id: 'm1', name: 'Cole' }],
    owner: 'u1',
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PartyService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify()); // fails if a request was made that we didn't expect

  it('list() sends GET /parties and returns the parties', () => {
    let result: Party[] = [];
    service.list().subscribe((parties) => (result = parties));

    const req = http.expectOne(url);
    expect(req.request.method).toBe('GET');
    req.flush([party]); // pretend the server answered

    expect(result).toEqual([party]);
  });

  it('create() sends POST /parties with the form data as the body', () => {
    const input = { name: 'Friday dinner', members: [{ name: 'Cole' }] };
    service.create(input).subscribe();

    const req = http.expectOne(url);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(input);
    req.flush(party);
  });

  it('update() sends PATCH /parties/:id', () => {
    service.update('p1', { name: 'New name', members: [] }).subscribe();

    const req = http.expectOne(`${url}/p1`);
    expect(req.request.method).toBe('PATCH');
    req.flush(party);
  });

  it('remove() sends DELETE /parties/:id', () => {
    service.remove('p1').subscribe();

    const req = http.expectOne(`${url}/p1`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('passes server errors through to the caller', () => {
    let status = 0;
    service.get('nope').subscribe({ error: (err) => (status = err.status) });

    http.expectOne(`${url}/nope`).flush({ error: 'Party not found' }, { status: 404, statusText: 'Not Found' });

    expect(status).toBe(404);
  });
});