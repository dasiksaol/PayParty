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

  it('starts new items with everyone, or with no one when the party says so', () => {
    component.members.set([
      { _id: 'm1', name: 'Cole' },
      { _id: 'm2', name: 'Sean' },
    ] as any);
    component.itemDefault.set('everyone');
    component.addItem();
    expect(component.items.at(component.items.length - 1).controls.memberIds.value).toEqual(['m1', 'm2']);
    component.itemDefault.set('none');
    component.addItem();
    expect(component.items.at(component.items.length - 1).controls.memberIds.value).toEqual([]);
  });

  it('fills the form from a scan but never saves it', () => {
    component.members.set([{ _id: 'm1', name: 'Cole' }, { _id: 'm2', name: 'Sean' }] as any);
    component.itemDefault.set('none');
    component.addItem(); // the empty starter row
    component.applyScan({
      title: 'BROWN COFFEE',
      date: '2026-12-18',
      items: [{ name: 'Iced Latte', amountCents: 350 }, { name: 'Croissant', amountCents: 400 }],
      fees: [{ name: 'VAT 10%', amountCents: 75 }],
      totalCents: 825,
    });
    const v = component.form.getRawValue();
    expect(v.title).toBe('BROWN COFFEE');
    expect(v.total).toBe('8.25');
    expect(v.items.map((i) => [i.name, i.amount, i.memberIds])).toEqual([
      ['Iced Latte', '3.50', []],
      ['Croissant', '4.00', []],
    ]);
    expect(v.fees.length).toBe(1);
    expect(component.scanNotice()).toContain('2 items');
  });

  it('warns when the scanned lines do not add up to the total', () => {
    component.members.set([{ _id: 'm1', name: 'Cole' }] as any);
    component.applyScan({ title: null, date: null, items: [{ name: 'Binder', amountCents: 217 }], fees: [], totalCents: 2023 });
    expect(component.scanError()).toContain('$20.23');
  });
});
