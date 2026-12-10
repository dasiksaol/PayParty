import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { PartyService } from '../../core/party.service';
import { errorMessage } from '../../core/error-message';

@Component({
  selector: 'app-party-editor',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './party-editor.html',
  styleUrl: './party-editor.css',
})
export class PartyEditor implements OnInit {
  private fb = inject(FormBuilder);
  private partyService = inject(PartyService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  partyId: string | null = null;
  loading = signal(false);
  saving = signal(false);
  serverError = signal<string | null>(null);

  form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(60)]],
    members: this.fb.array([this.memberGroup()]),
  });

  get members() {
    return this.form.controls.members;
  }

  ngOnInit(): void {
    this.partyId = this.route.snapshot.paramMap.get('id');
    if (!this.partyId) return; // "New party": start with an empty form

    this.loading.set(true);
    this.partyService.get(this.partyId).subscribe({
      next: (party) => {
        this.form.controls.name.setValue(party.name);
        this.members.clear();
        party.members.forEach((m) => this.members.push(this.memberGroup(m.name, m._id)));
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.serverError.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }

  memberGroup(name = '', id = '') {
    return this.fb.nonNullable.group({
      _id: [id],
      name: [name, [Validators.required, Validators.maxLength(40)]],
    });
  }

  addMember(): void {
    this.members.push(this.memberGroup());
  }

  removeMember(index: number): void {
    this.members.removeAt(index);
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.serverError.set(null);

    const { name, members } = this.form.getRawValue();
    const input = {
      name,
      members: members.map((m) => (m._id ? { _id: m._id, name: m.name } : { name: m.name })),
    };

    const request = this.partyId
      ? this.partyService.update(this.partyId, input)
      : this.partyService.create(input);

    request.subscribe({
      next: () =>
        this.router.navigate(['/parties'], {
          state: { notice: this.partyId ? 'Party updated.' : 'Party created.' },
        }),
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.serverError.set(errorMessage(err));
      },
    });
  }
}