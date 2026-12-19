import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { PartyEditor } from './party-editor';

describe('PartyEditor', () => {
  let component: PartyEditor;
  let fixture: ComponentFixture<PartyEditor>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PartyEditor],
      // Fake router + fake backend, so the page can be created without a real server
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(PartyEditor);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows a hint next to the button when the form is incomplete', async () => {
    const fixture = TestBed.createComponent(PartyEditor);
    await fixture.whenStable();
    fixture.componentInstance.form.controls.name.setValue('');
    fixture.componentInstance.submit();
    fixture.detectChanges();
    const hint = (fixture.nativeElement as HTMLElement).querySelector('.submit-hint');
    expect(hint?.textContent).toContain('highlighted field');
  });
});
