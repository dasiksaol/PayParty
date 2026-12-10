import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PartyEditor } from './party-editor';

describe('PartyEditor', () => {
  let component: PartyEditor;
  let fixture: ComponentFixture<PartyEditor>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PartyEditor],
    }).compileComponents();

    fixture = TestBed.createComponent(PartyEditor);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
