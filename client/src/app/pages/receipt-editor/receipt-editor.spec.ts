import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ReceiptEditor } from './receipt-editor';

describe('ReceiptEditor', () => {
  let component: ReceiptEditor;
  let fixture: ComponentFixture<ReceiptEditor>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReceiptEditor],
    }).compileComponents();

    fixture = TestBed.createComponent(ReceiptEditor);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
