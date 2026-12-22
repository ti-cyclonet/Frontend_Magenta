import { Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { ApiService } from '../core/api.service';
import { UNASSIGNED } from '../core/labels';
import { TeamMember } from '../core/models';
import { ProfileStore } from '../core/profile.store';

/**
 * Filtro por técnico de una empresa: todos, sin asignar, la dueña o uno de su
 * equipo. A quien no tiene equipo no le muestra nada.
 */
@Component({
  selector: 'mg-technician-filter',
  standalone: true,
  template: `
    @if (isCompany() && (members().length || value)) {
      <div class="mg-tech-filter">
        <label for="tech-filter">Técnico</label>
        <select #sel id="tech-filter" class="mg-select" (change)="changed.emit(sel.value)">
          <option value="" [selected]="!value">Todos</option>
          @if (unassigned) { <option [value]="none" [selected]="value === none">Sin asignar</option> }
          <option [value]="me()" [selected]="value === me()">Usted</option>
          @for (m of members(); track m.id) { <option [value]="m.id" [selected]="value === m.id">{{ m.displayName }}</option> }
          @if (other()) { <option [value]="value" selected>{{ otherName || 'Técnico retirado' }}</option> }
        </select>
      </div>
    }
  `,
  styles: [`
    .mg-tech-filter { display: flex; align-items: center; gap: .5rem; margin: 0 0 .75rem; }
    .mg-tech-filter label { font-weight: 600; }
    .mg-tech-filter select { flex: 1; min-width: 0; max-width: 20rem; }
  `],
})
export class TechnicianFilterComponent implements OnInit {
  private api = inject(ApiService);
  private profile = inject(ProfileStore);

  @Input() value = '';
  /** Ofrecer «Sin asignar». */
  @Input() unassigned = true;
  /** Nombre de quien ya no está en el equipo, si se filtra por esa persona. */
  @Input() otherName?: string;
  @Output() changed = new EventEmitter<string>();

  readonly none = UNASSIGNED;
  readonly isCompany = computed(() => !!this.profile.technician()?.teamName);
  readonly me = computed(() => this.profile.technician()?.id ?? '');
  readonly members = signal<TeamMember[]>([]);
  private readonly loaded = signal(false);

  other() {
    return this.loaded() && !!this.value && this.value !== UNASSIGNED && this.value !== this.me() && !this.members().some((m) => m.id === this.value);
  }

  ngOnInit() {
    void this.profile.load().then((t) => {
      if (!t?.teamName) return;
      this.api.team().subscribe({
        next: (team) => {
          this.members.set(team.members);
          this.loaded.set(true);
        },
        error: () => undefined,
      });
    });
  }
}
