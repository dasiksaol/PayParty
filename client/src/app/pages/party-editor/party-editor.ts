import { Component, ElementRef, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ItemDefault, Member, PartyService } from '../../core/party.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/error-message';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { focusFirstInvalid, invalidMessage } from '../../core/form-errors';

@Component({
  selector: 'app-party-editor',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './party-editor.html',
  styleUrl: './party-editor.css',
})
export class PartyEditor implements OnInit {
  private host = inject(ElementRef<HTMLElement>);
  submitHint = signal<string | null>(null); // "fix the field above" next to the button
  private fb = inject(FormBuilder);
  private partyService = inject(PartyService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private auth = inject(AuthService);

  partyId: string | null = null;
  loading = signal(false);
  saving = signal(false);
  serverError = signal<string | null>(null);

  form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(60)]],
    itemDefault: ['everyone' as ItemDefault],
    members: this.fb.array([this.memberGroup(), this.memberGroup()]),
  });

  get members() {
    return this.form.controls.members;
  }

  ngOnInit(): void {
    this.partyId = this.route.snapshot.paramMap.get('id');
    if (!this.partyId) {
      // "New party": I'm the first member, then one empty row for a friend
      const me = this.auth.user();
      if (me) {
        const row = this.members.at(0);
        row.patchValue({ name: me.name, email: me.email, joined: true });
        row.controls.name.disable(); // my account name
        row.controls.email.disable();
      }
      return;
    }

    this.loading.set(true);
    this.partyService.get(this.partyId).subscribe({
      next: (party) => {
        this.form.controls.name.setValue(party.name);
        this.form.controls.itemDefault.setValue(party.itemDefault ?? 'everyone');
        this.members.clear();
        party.members.forEach((m) => this.members.push(this.memberGroup(m)));
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.serverError.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }

  memberGroup(m?: Member) {
    const joined = !!m?.userId; // they linked their account, so their email can't change
    return this.fb.nonNullable.group({
      _id: [m?._id ?? ''],
      // Joined members always use their account name, so it can't be typed here
      name: [{ value: m?.name ?? '', disabled: joined }, [Validators.required, Validators.maxLength(40)]],
      // Members from before emails existed may have none; new rows must have one
      email: [
        { value: m?.email ?? '', disabled: joined },
        m && !m.email ? [Validators.email] : [Validators.required, Validators.email],
      ],
      joined: [joined],
    });
  }

  addMember(): void {
    this.members.push(this.memberGroup());
  }

  removeMember(index: number): void {
    this.members.removeAt(index);
  }

  constructor() {
    // Hide the hint as soon as everything is fixed
    this.form.statusChanges.pipe(takeUntilDestroyed()).subscribe((status) => {
      if (status === 'VALID') this.submitHint.set(null);
    });
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched(); // show every field's error
      this.submitHint.set(invalidMessage(this.form));
      focusFirstInvalid(this.host.nativeElement); // jump to the first problem
      return;
    }
    this.saving.set(true);
    this.serverError.set(null);

    const { name, members, itemDefault } = this.form.getRawValue();
    const input = {
      name,
      itemDefault,
      members: members.map((m) => ({
        ...(m._id ? { _id: m._id } : {}),
        name: m.name,
        ...(m.email.trim() ? { email: m.email.trim() } : {}),
      })),
    };

    const request = this.partyId
      ? this.partyService.update(this.partyId, input)
      : this.partyService.create(input);

    request.subscribe({
      next: (party) =>
        this.router.navigate(['/parties', party._id], {
          state: {
            notice: this.partyId
              ? 'Party updated.'
              : 'Party created. Friends you added will see an invite when they log in with that email.',
          },
        }),
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.serverError.set(errorMessage(err));
      },
    });
  }

  // Hide the party and make it read-only. Nothing is deleted; it can be restored any time.
  archive(): void {
    if (!this.partyId) return;
    if (!confirm('Archive this party? It moves to "Archived" on My parties and becomes read-only. You can restore it any time.')) return;
    this.saving.set(true);
    this.partyService.archive(this.partyId).subscribe({
      next: (party) => this.router.navigate(['/parties'], { state: { notice: `"${party.name}" was archived.` } }),
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.serverError.set(errorMessage(err));
      },
    });
  }
}
