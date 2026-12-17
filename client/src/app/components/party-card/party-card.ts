import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Party } from '../../core/party.service';

@Component({
  selector: 'app-party-card',
  imports: [RouterLink],
  templateUrl: './party-card.html',
  styleUrl: './party-card.css',
})
export class PartyCard {
  party = input.required<Party>();
  deleteClicked = output<void>();

  memberNames = computed(() => this.party().members.map((m) => m.name).join(', '));
  // Older responses have no myRole: treat those as mine (they could only be owned parties)
  isOwner = computed(() => (this.party().myRole ?? 'owner') === 'owner');
}
