import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PartyCard } from './party-card';

describe('PartyCard', () => {
  let fixture: ComponentFixture<PartyCard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PartyCard],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(PartyCard);
    // party is a required input, so give it one before rendering
    fixture.componentRef.setInput('party', {
      _id: 'p1',
      name: 'Friday dinner',
      members: [
        { _id: 'm1', name: 'Cole' },
        { _id: 'm2', name: 'Sean' },
      ],
      owner: 'u1',
      createdAt: '',
      updatedAt: '',
    });
    await fixture.whenStable();
  });

  it('shows the party name and its members', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Friday dinner');
    expect(text).toContain('2 members');
    expect(text).toContain('Cole, Sean');
  });

  it('emits deleteClicked when Delete is pressed', () => {
    let clicked = false;
    fixture.componentInstance.deleteClicked.subscribe(() => (clicked = true));
    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    expect(clicked).toBe(true);
  });

  it('hides Edit and Delete when I am only a member', async () => {
    fixture.componentRef.setInput('party', {
      _id: 'p2',
      name: 'Trip',
      members: [{ _id: 'm1', name: 'Cole' }],
      owner: 'u1',
      myRole: 'member',
      createdAt: '',
      updatedAt: '',
    });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('button')).toBeNull();
    expect(el.textContent).toContain('Member');
  });
});
