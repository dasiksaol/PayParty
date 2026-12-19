import { Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { forkJoin, of } from 'rxjs';
import { Member, PartyService } from '../../core/party.service';
import { Receipt, ReceiptInput, ReceiptService } from '../../core/receipt.service';
import { errorMessage } from '../../core/error-message';
import { AuthService } from '../../core/auth.service';
import { centsToInput, formatCents, moneyValidator, toCents } from '../../core/money';
import { SplitInput, previewSplit } from '../../core/split-preview';

type ItemForm = FormGroup<{
  name: FormControl<string>;
  amount: FormControl<string>;
  memberIds: FormControl<string[]>;
}>;
type FeeForm = FormGroup<{
  name: FormControl<string>;
  amount: FormControl<string>;
}>;

interface PreviewView {
  message: string | null;
  rows: { memberId: string; name: string; amountCents: number }[];
  itemsCents: number;
  feesCents: number;
  differenceCents: number;
}

// Today's date as "YYYY-MM-DD" in the user's own time zone (for <input type="date">)
function todayInput(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { focusFirstInvalid, invalidMessage } from '../../core/form-errors';

@Component({
  selector: 'app-receipt-editor',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './receipt-editor.html',
  styleUrl: './receipt-editor.css',
})
export class ReceiptEditor implements OnInit {
  private host = inject(ElementRef<HTMLElement>);
  submitHint = signal<string | null>(null); // "fix the field above" next to the button
  private fb = inject(FormBuilder);
  private partyService = inject(PartyService);
  private receiptService = inject(ReceiptService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private auth = inject(AuthService);

  partyId = '';
  receiptId: string | null = null;
  partyName = signal('');
  members = signal<Member[]>([]);
  loading = signal(true);
  loadError = signal<string | null>(null);
  saving = signal(false);
  serverError = signal<string | null>(null);

  protected money = formatCents;

  form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(80)]],
    date: [todayInput(), Validators.required],
    payerId: ['', Validators.required],
    total: ['', [Validators.required, moneyValidator(1)]],
    items: this.fb.array<ItemForm>([]),
    fees: this.fb.array<FeeForm>([]),
  });

  get items() {
    return this.form.controls.items;
  }
  get fees() {
    return this.form.controls.fees;
  }

  // A signal that changes every time any field in the form changes
  private formChanges = toSignal(this.form.valueChanges);

  // Live split preview, recalculated on every keystroke
  preview = computed<PreviewView>(() => {
    this.formChanges(); // re-run whenever the form changes
    const members = this.members();
    const v = this.form.getRawValue();
    const notReady = (message: string): PreviewView => ({
      message,
      rows: [],
      itemsCents: 0,
      feesCents: 0,
      differenceCents: 0,
    });

    const totalCents = toCents(v.total);
    if (totalCents === null || totalCents < 1)
      return notReady('Enter the receipt total to see the split.');
    if (!v.payerId) return notReady('Choose who paid.');

    const items: SplitInput['items'] = [];
    for (const item of v.items) {
      const amountCents = toCents(item.amount);
      if (amountCents === null || amountCents < 1 || item.memberIds.length === 0) {
        return notReady('Give every item an amount and at least one person.');
      }
      items.push({ amountCents, memberIds: item.memberIds });
    }

    const fees: SplitInput['fees'] = [];
    for (const fee of v.fees) {
      const amountCents = toCents(fee.amount);
      if (amountCents === null) return notReady('Give every fee an amount (0 is fine).');
      fees.push({ amountCents });
    }

    const result = previewSplit({
      items,
      fees,
      totalCents,
      payerId: v.payerId,
      memberOrder: members.map((m) => m._id),
    });
    if (!result.ok) return notReady(result.message);

    return {
      message: null,
      rows: members
        .map((m) => ({ memberId: m._id, name: m.name, amountCents: result.shares.get(m._id) ?? 0 }))
        .filter((row) => row.amountCents !== 0),
      itemsCents: result.itemsCents,
      feesCents: result.feesCents,
      differenceCents: result.differenceCents,
    };
  });

  ngOnInit(): void {
    this.partyId = this.route.snapshot.paramMap.get('id') ?? '';
    this.receiptId = this.route.snapshot.paramMap.get('receiptId');

    forkJoin({
      party: this.partyService.get(this.partyId),
      receipt: this.receiptId ? this.receiptService.get(this.partyId, this.receiptId) : of(null),
    }).subscribe({
      next: ({ party, receipt }) => {
        this.partyName.set(party.name);
        this.members.set(party.members);
        if (receipt) {
          this.fillForm(receipt);
        } else {
          // Default payer: me (if I'm linked to a member), otherwise the first member
          const me = party.members.find((m) => m.userId && m.userId === this.auth.user()?.id);
          this.form.controls.payerId.setValue(me?._id ?? party.members[0]?._id ?? '');
          this.addItem();
        }
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.loadError.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }

  itemGroup(name = '', amount = '', memberIds: string[] = []): ItemForm {
    return this.fb.nonNullable.group({
      name: [name, [Validators.required, Validators.maxLength(60)]],
      amount: [amount, [Validators.required, moneyValidator(1)]],
      memberIds: this.fb.nonNullable.control(memberIds, Validators.required),
    });
  }

  feeGroup(name = '', amount = ''): FeeForm {
    return this.fb.nonNullable.group({
      name: [name, [Validators.required, Validators.maxLength(40)]],
      amount: [amount, [Validators.required, moneyValidator(0)]],
    });
  }

  // Edit mode: put the saved receipt back into the form (cents -> "12.50")
  fillForm(receipt: Receipt): void {
    this.form.patchValue({
      title: receipt.title,
      date: receipt.date.slice(0, 10),
      payerId: receipt.payerId,
      total: centsToInput(receipt.totalCents),
    });
    this.items.clear();
    receipt.items.forEach((i) =>
      this.items.push(this.itemGroup(i.name, centsToInput(i.amountCents), i.memberIds)),
    );
    this.fees.clear();
    receipt.fees.forEach((f) => this.fees.push(this.feeGroup(f.name, centsToInput(f.amountCents))));
  }

  addItem(): void {
    // New items start shared by everyone (the most common case)
    this.items.push(
      this.itemGroup(
        '',
        '',
        this.members().map((m) => m._id),
      ),
    );
  }

  removeItem(index: number): void {
    this.items.removeAt(index);
  }

  addFee(): void {
    this.fees.push(this.feeGroup());
  }

  removeFee(index: number): void {
    this.fees.removeAt(index);
  }

  // Checkbox clicked: add or remove that member from the item
  toggleMember(item: ItemForm, memberId: string, checked: boolean): void {
    const control = item.controls.memberIds;
    const others = control.value.filter((id) => id !== memberId);
    control.setValue(checked ? [...others, memberId] : others);
    control.markAsTouched();
  }

  selectEveryone(item: ItemForm): void {
    item.controls.memberIds.setValue(this.members().map((m) => m._id));
  }

  showError(control: AbstractControl): boolean {
    return control.touched && control.invalid;
  }

  moneyError(control: AbstractControl, label: string): string | null {
    if (!control.touched || !control.errors) return null;
    if (control.hasError('required')) return `${label} is required.`;
    if (control.hasError('money'))
      return `${label} must be a number with at most 2 decimals, like 12.50.`;
    if (control.hasError('minMoney')) return `${label} must be more than $0.00.`;
    return null;
  }

  private toInput(): ReceiptInput {
    const v = this.form.getRawValue();
    return {
      title: v.title,
      date: v.date,
      payerId: v.payerId,
      totalCents: toCents(v.total) ?? 0,
      items: v.items.map((i) => ({
        name: i.name,
        amountCents: toCents(i.amount) ?? 0,
        memberIds: i.memberIds,
      })),
      fees: v.fees.map((f) => ({ name: f.name, amountCents: toCents(f.amount) ?? 0 })),
    };
  }

  constructor() {
    // Hide the hint as soon as everything is fixed
    this.form.statusChanges.pipe(takeUntilDestroyed()).subscribe((status) => {
      if (status === 'VALID') this.submitHint.set(null);
    });
  }

  submit(): void {
    this.serverError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched(); // show every field's error
      this.submitHint.set(invalidMessage(this.form));
      focusFirstInvalid(this.host.nativeElement); // jump to the first problem
      return;
    }
    const problem = this.preview().message;
    if (problem) {
      this.serverError.set(problem); // e.g. items don't add up to the total
      return;
    }

    this.saving.set(true);
    const input = this.toInput();
    const request = this.receiptId
      ? this.receiptService.update(this.partyId, this.receiptId, input)
      : this.receiptService.create(this.partyId, input);

    request.subscribe({
      next: () =>
        this.router.navigate(['/parties', this.partyId], {
          state: { notice: this.receiptId ? 'Receipt updated.' : 'Receipt added.' },
        }),
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.serverError.set(errorMessage(err));
      },
    });
  }
}
