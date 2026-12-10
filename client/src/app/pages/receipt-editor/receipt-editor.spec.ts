import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ReceiptEditor } from './receipt-editor';

describe('ReceiptEditor', () => {
  let component: ReceiptEditor;
  let fixture: ComponentFixture<ReceiptEditor>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReceiptEditor],
      // Fake router + fake backend, so the page can be created without a real server
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(ReceiptEditor);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});