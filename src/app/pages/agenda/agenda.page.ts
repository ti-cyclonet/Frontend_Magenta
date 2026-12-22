import { Component, Input, NgZone, OnDestroy, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { FechaPipe } from '../../core/format';
import { UNASSIGNED, WORK_ORDER_STATUS, belongsTo, teamLabel } from '../../core/labels';
import { PlanVisit, WorkOrder } from '../../core/models';
import { catchError, forkJoin, of } from 'rxjs';

/** Orden, o visita futura de un mantenimiento recurrente (aún sin orden): lleva al equipo. */
type AgendaItem = WorkOrder & { planned?: boolean };

function visitItem(v: PlanVisit): AgendaItem {
  return {
    id: `plan:${v.planId}:${v.dueAt}`, planned: true, code: '', clientId: v.client.id, equipmentId: v.equipment.id,
    kind: 'PREVENTIVE', source: 'DIRECT', shotraContractCode: null, title: v.title, description: null,
    scheduledAt: v.dueAt, durationMinutes: v.durationMinutes, address: null, status: 'SCHEDULED',
    startedAt: null, completedAt: null, cancelledAt: null, cancelReason: null, checklist: {}, findings: null,
    recommendations: null, signedByName: null, signatureUrl: null, chargedAmount: null, currency: 'COP', createdAt: v.dueAt,
    client: { id: v.client.id, name: v.client.name, phone: null }, equipment: v.equipment,
    technicianId: v.technicianId, assignedTechnician: v.assignedTechnician ?? null,
  } as AgendaItem;
}
import { RefreshService } from '../../core/refresh.service';
import { ProfileStore } from '../../core/profile.store';
import { TechnicianFilterComponent } from '../../shared/technician-filter.component';
import { BadgeComponent, ErrorComponent } from '../../shared/ui';
import {
  DayKey, addDays, addMonths, dateTimeInput, dayNumber, dayOf, labelDay, labelHour, labelMonth, labelShortDay, labelWeek,
  layout, minutesOf, sameMonth, startIso, startOfMonth, startOfWeek, today,
} from './calendar';

type Mode = 'dia' | 'semana' | 'mes';
const MODES: [Mode, string][] = [['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes']];
const MODE_KEY = 'mg.agenda.vista';
/** Alto de una hora en la vista de día y semana. */
const HOUR_PX = 56;
const DEFAULT_MIN = 60;
const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

/**
 * Agenda de las órdenes programadas: por día, semana o mes, en hora de
 * Colombia. Tocar un espacio libre crea una orden a esa hora; tocar un día del
 * mes lo abre en la vista de día.
 */
@Component({
  selector: 'mg-agenda',
  standalone: true,
  imports: [RouterLink, FechaPipe, BadgeComponent, ErrorComponent, TechnicianFilterComponent],
  template: `
    <div class="mg-page mg-agenda">
      <div class="mg-page-head">
        <h1>Agenda</h1>
        <a class="mg-btn mg-btn-sec mg-btn-sm" routerLink="/agenda/mapa" [queryParams]="{ fecha: mapDay(), tecnico: who() || null }"><i class="bi bi-map" aria-hidden="true"></i>Mapa</a>
      </div>

      <div class="mg-cal-bar">
        <div class="mg-seg" role="group" aria-label="Ver la agenda por">
          @for (m of modes; track m[0]) {
            <button type="button" [attr.aria-pressed]="mode() === m[0]" (click)="setMode(m[0])">{{ m[1] }}</button>
          }
        </div>
        <div class="mg-cal-nav">
          <button type="button" class="mg-icon-btn" [attr.aria-label]="'Ver ' + stepLabel() + ' anterior'" (click)="move(-1)"><i class="bi bi-chevron-left" aria-hidden="true"></i></button>
          <button type="button" class="mg-btn mg-btn-sec mg-btn-sm" [disabled]="showsToday()" (click)="goToday()">Hoy</button>
          <button type="button" class="mg-icon-btn" [attr.aria-label]="'Ver ' + stepLabel() + ' siguiente'" (click)="move(1)"><i class="bi bi-chevron-right" aria-hidden="true"></i></button>
          <h2 class="mg-cal-title" aria-live="polite">{{ title() }}</h2>
          @if (loading()) { <span class="mg-spinner" role="status" aria-label="Cargando"></span> }
        </div>
      </div>

      <mg-technician-filter [value]="who()" (changed)="setWho($event)" />

      <mg-error [message]="error()" />

      @if (mode() === 'mes') {
        <div class="mg-month">
          <div class="mg-month-head" aria-hidden="true">@for (w of weekdays; track w) { <span>{{ w }}</span> }</div>
          <div class="mg-month-grid">
            @for (d of days(); track d) {
              <button type="button" class="mg-month-cell" [class.is-out]="!inMonth(d)" [class.is-today]="d === todayKey()"
                      [attr.aria-label]="dayLabel(d) + ': ' + countLabel(of(d).length) + '. Ver el día'" (click)="openDay(d)">
                <span class="mg-month-num">{{ num(d) }}</span>
                @if (narrow()) {
                  @if (of(d).length) {
                    <span class="mg-month-dots" aria-hidden="true">
                      @for (wo of of(d).slice(0, 3); track wo.id) { <i class="mg-dot mg-tone-{{ tone(wo) }}" [class.is-planned]="wo.planned"></i> }
                      @if (of(d).length > 3) { <small>+{{ of(d).length - 3 }}</small> }
                    </span>
                  }
                } @else {
                  @for (wo of of(d).slice(0, 3); track wo.id) {
                    <span class="mg-chip mg-tone-{{ tone(wo) }}" [class.is-planned]="wo.planned" aria-hidden="true">{{ wo.scheduledAt | fecha: 'hora' }} {{ wo.title }}</span>
                  }
                  @if (of(d).length > 3) { <span class="mg-month-more" aria-hidden="true">+{{ of(d).length - 3 }} más</span> }
                }
              </button>
            }
          </div>
        </div>
      } @else if (mode() === 'semana' && narrow()) {
        <ul class="mg-cal-list">
          @for (d of days(); track d) {
            <li>
              <div class="mg-cal-listhead" [class.is-today]="d === todayKey()">
                <button type="button" class="mg-cal-daylink" (click)="openDay(d)">{{ shortDay(d) }}@if (d === todayKey()) { · Hoy }</button>
                <button type="button" class="mg-icon-btn" [attr.aria-label]="'Nueva orden el ' + dayLabel(d)" (click)="newAt(d, 8)"><i class="bi bi-plus-lg" aria-hidden="true"></i></button>
              </div>
              @for (wo of of(d); track wo.id) {
                <a class="mg-ev-row mg-tone-{{ tone(wo) }}" [routerLink]="link(wo)" [class.is-planned]="wo.planned">
                  <span class="mg-ev-time">{{ wo.scheduledAt | fecha: 'hora' }}</span>
                  <span class="mg-ev-main">
                    <span class="mg-ev-title">{{ wo.title }}</span>
                    <span class="mg-ev-sub">@if (team(wo); as t) { {{ t }} · }{{ wo.client?.name }}</span>
                  </span>
                  @if (wo.planned) {
                    <span class="mg-badge mg-badge-azul"><i class="bi bi-arrow-repeat" aria-hidden="true"></i>Planeada</span>
                  } @else {
                    <mg-badge [tone]="status[wo.status]" />
                  }
                </a>
              } @empty {
                <p class="mg-small mg-muted mg-cal-empty">Sin trabajos.</p>
              }
            </li>
          }
        </ul>
      } @else {
        <div class="mg-cal" [style.--mg-cal-cols]="days().length">
          @if (days().length > 1) {
            <div class="mg-cal-head">
              <span></span>
              @for (d of days(); track d) {
                <button type="button" class="mg-cal-dayhead" [class.is-today]="d === todayKey()" [attr.aria-label]="'Ver ' + dayLabel(d)" (click)="openDay(d)">
                  {{ weekdayOf(d) }} <strong>{{ num(d) }}</strong>
                </button>
              }
            </div>
          }
          <div class="mg-cal-body" [style.height.px]="(hours().to - hours().from) * hourPx">
            <div class="mg-cal-hours" aria-hidden="true">
              @for (h of hourList(); track h) { <span [style.top.px]="(h - hours().from) * hourPx">{{ hourLabel(h) }}</span> }
            </div>
            @for (d of days(); track d) {
              <div class="mg-cal-col" [class.is-today]="d === todayKey()">
                @for (h of hourList(); track h) {
                  <button type="button" class="mg-cal-slot" [style.top.px]="(h - hours().from) * hourPx" [style.height.px]="hourPx"
                          [attr.aria-label]="'Nueva orden el ' + dayLabel(d) + ' a las ' + hourLabel(h)" (click)="newAt(d, h)"></button>
                }
                @for (p of placed(d); track p.item.id) {
                  <a class="mg-ev mg-tone-{{ tone(p.item) }}" [routerLink]="link(p.item)" [class.is-planned]="p.item.planned"
                     [style.top.px]="top(p.start)" [style.height.px]="height(p.start, p.end)"
                     [style.left]="'calc(' + (p.col * 100) / p.cols + '% + 2px)'" [style.width]="'calc(' + 100 / p.cols + '% - 4px)'"
                     [attr.aria-label]="(p.item.scheduledAt | fecha: 'hora') + ', ' + p.item.title + ', ' + (p.item.client?.name ?? '') + ', ' + (team(p.item) ? team(p.item) + ', ' : '') + (p.item.planned ? 'visita planeada' : status[p.item.status].label)">
                    <span class="mg-ev-time">{{ p.item.scheduledAt | fecha: 'hora' }}</span>
                    <span class="mg-ev-title">{{ p.item.title }}</span>
                    @if (height(p.start, p.end) > 50) { <span class="mg-ev-sub">@if (team(p.item); as t) { {{ t }} · }{{ p.item.client?.name }}</span> }
                  </a>
                }
                @if (d === todayKey() && nowMin() >= hours().from * 60 && nowMin() <= hours().to * 60) {
                  <div class="mg-cal-now" [style.top.px]="top(nowMin())" aria-hidden="true"></div>
                }
              </div>
            }
          </div>
        </div>
        @if (!loading() && !visible().length) {
          <p class="mg-small mg-muted" style="margin-top:.75rem">No hay trabajos {{ who() === none ? 'sin asignar' : 'programados' }} {{ mode() === 'dia' ? 'este día' : 'esta semana' }}. Toque una hora para agregar uno.</p>
        }
      }
    </div>
    <button type="button" class="mg-fab" aria-label="Nueva orden de trabajo" (click)="newAt(anchor(), 8)"><i class="bi bi-plus-lg" aria-hidden="true"></i></button>
  `,
})
export class AgendaPage implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private router = inject(Router);
  private zone = inject(NgZone);
  private refresh = inject(RefreshService);
  private profile = inject(ProfileStore);
  readonly none = UNASSIGNED;
  readonly who = signal('');

  @Input() set vista(v: string | undefined) {
    if (v === 'dia' || v === 'semana' || v === 'mes') this.mode.set(v);
  }
  /** Empresa: id de un técnico o "none" (sin asignar). */
  @Input() set tecnico(v: string | undefined) {
    this.who.set(v ?? '');
  }
  @Input() set fecha(v: string | undefined) {
    if (v && /^\d{4}-\d{2}-\d{2}$/.test(v)) this.anchor.set(v);
  }

  readonly modes = MODES;
  readonly weekdays = WEEKDAYS;
  readonly team = teamLabel;
  readonly status = WORK_ORDER_STATUS;
  readonly hourPx = HOUR_PX;

  private readonly media = typeof matchMedia !== 'undefined' ? matchMedia('(max-width: 699px)') : null;
  readonly narrow = signal(this.media?.matches ?? false);
  readonly mode = signal<Mode>(this.savedMode());
  readonly anchor = signal<DayKey>(today());
  readonly todayKey = signal<DayKey>(today());
  readonly nowMin = signal(minutesOf(new Date().toISOString()));
  readonly items = signal<AgendaItem[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  private timer?: ReturnType<typeof setInterval>;
  private onMedia = (e: MediaQueryListEvent) => this.narrow.set(e.matches);

  /** Días visibles: 1, 7 o la cuadrícula del mes (6 semanas). */
  readonly days = computed<DayKey[]>(() => {
    const a = this.anchor();
    const mode = this.mode();
    const start = mode === 'dia' ? a : mode === 'semana' ? startOfWeek(a) : startOfWeek(startOfMonth(a));
    const n = mode === 'dia' ? 1 : mode === 'semana' ? 7 : 42;
    return Array.from({ length: n }, (_, i) => addDays(start, i));
  });

  readonly title = computed(() => {
    const a = this.anchor();
    return this.mode() === 'dia' ? labelDay(a) : this.mode() === 'semana' ? labelWeek(startOfWeek(a)) : labelMonth(a);
  });

  readonly stepLabel = computed(() => ({ dia: 'el día', semana: 'la semana', mes: 'el mes' })[this.mode()]);
  /** El mapa abre en el día que se ve; desde la semana o el mes de hoy, en hoy. */
  readonly mapDay = computed(() => (this.mode() !== 'dia' && this.showsToday() ? this.todayKey() : this.anchor()));
  readonly showsToday = computed(() => this.days().includes(this.todayKey()) && (this.mode() !== 'mes' || sameMonth(this.anchor(), this.todayKey())));

  /** Lo del técnico elegido. Las visitas planeadas salen con su técnico fijo; sin él, solo en «Todos». */
  readonly visible = computed(() => {
    const who = this.who();
    if (!who) return this.items();
    const me = this.profile.technician()?.id;
    return this.items().filter((wo) => (wo.planned ? wo.assignedTechnician?.id === who : belongsTo(wo, who, me)));
  });

  private readonly byDay = computed(() => {
    const map = new Map<DayKey, AgendaItem[]>();
    for (const wo of this.visible()) {
      if (!wo.scheduledAt) continue;
      const k = dayOf(wo.scheduledAt);
      map.set(k, [...(map.get(k) ?? []), wo]);
    }
    for (const list of map.values()) list.sort((a, b) => a.scheduledAt!.localeCompare(b.scheduledAt!));
    return map;
  });

  /** Horas visibles: de 6 a. m. a 8 p. m., más si hay trabajos por fuera. */
  readonly hours = computed(() => {
    let from = 6;
    let to = 20;
    for (const d of this.days()) {
      for (const wo of this.of(d)) {
        const s = minutesOf(wo.scheduledAt!);
        from = Math.min(from, Math.floor(s / 60));
        to = Math.max(to, Math.min(24, Math.ceil((s + (wo.durationMinutes || DEFAULT_MIN)) / 60)));
      }
    }
    return { from, to };
  });
  readonly hourList = computed(() => Array.from({ length: this.hours().to - this.hours().from }, (_, i) => this.hours().from + i));

  constructor() {
    // Cada cambio de vista o de fecha queda en la URL (atrás vuelve a la anterior) y recarga.
    effect(() => {
      const days = this.days();
      untracked(() => void this.load(days[0], addDays(days[days.length - 1], 1)));
    });
    // Las órdenes nuevas (p. ej. de Shotra) aparecen sin recargar la página.
    let first = true;
    effect(() => {
      this.refresh.tick();
      if (first) return void (first = false);
      untracked(() => {
        const days = this.days();
        void this.load(days[0], addDays(days[days.length - 1], 1), true);
      });
    });
  }

  ngOnInit() {
    this.media?.addEventListener('change', this.onMedia);
    // Fuera de la zona de Angular: un intervalo dentro no deja que la app quede
    // "estable" y el service worker tardaría 30 s en registrarse.
    this.timer = this.zone.runOutsideAngular(() =>
      setInterval(() => {
        this.todayKey.set(today());
        this.nowMin.set(minutesOf(new Date().toISOString()));
      }, 60_000),
    );
  }

  ngOnDestroy() {
    this.media?.removeEventListener('change', this.onMedia);
    clearInterval(this.timer);
  }

  private savedMode(): Mode {
    try {
      const v = localStorage.getItem(MODE_KEY);
      if (v === 'dia' || v === 'semana' || v === 'mes') return v;
    } catch {
      /* sin almacenamiento */
    }
    return this.media?.matches ? 'dia' : 'semana';
  }

  /** `silent`: refresco de fondo, sin indicador y sin borrar lo que se ve si falla. */
  private async load(from: DayKey, to: DayKey, silent = false) {
    if (!silent) this.loading.set(true);
    if (!silent) this.error.set(null);
    const range = { from: startIso(from), to: startIso(to) };
    forkJoin({
      // Sin `take`: el servidor manda el rango completo.
      orders: this.api.workOrders(range),
      // Si las visitas no cargan (p. ej. sin señal y nunca vistas), la agenda sigue con las órdenes.
      visits: this.api.planVisits(range.from, range.to).pipe(catchError(() => of([] as PlanVisit[]))),
    }).subscribe({
      next: ({ orders, visits }) => {
        this.items.set([...orders, ...visits.map(visitItem)]);
        this.loading.set(false);
      },
      error: (err) => {
        if (silent) return;
        this.items.set([]);
        this.error.set(errorMessage(err, 'No pudimos cargar la agenda.'));
        this.loading.set(false);
      },
    });
  }

  private sync() {
    void this.router.navigate([], { queryParams: { vista: this.mode(), fecha: this.anchor(), tecnico: this.who() || null }, replaceUrl: true });
  }

  setMode(m: Mode) {
    this.mode.set(m);
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {
      /* sin almacenamiento */
    }
    this.sync();
  }

  setWho(v: string) {
    this.who.set(v);
    this.sync();
  }

  move(step: number) {
    const a = this.anchor();
    this.anchor.set(this.mode() === 'dia' ? addDays(a, step) : this.mode() === 'semana' ? addDays(a, 7 * step) : addMonths(a, step));
    this.sync();
  }

  goToday() {
    this.anchor.set(today());
    this.sync();
  }

  openDay(d: DayKey) {
    this.anchor.set(d);
    this.mode.set('dia');
    this.sync();
  }

  /** Una orden abre su detalle; una visita planeada, la hoja de vida del equipo. */
  link(item: AgendaItem) {
    return item.planned ? ['/equipos', item.equipmentId] : ['/ordenes', item.id];
  }

  newAt(d: DayKey, h: number) {
    void this.router.navigate(['/ordenes/nueva'], { queryParams: { fecha: dateTimeInput(d, h), tecnico: this.who() || null } });
  }

  of(d: DayKey): AgendaItem[] {
    return this.byDay().get(d) ?? [];
  }

  placed(d: DayKey) {
    return layout(
      this.of(d).map((wo) => {
        const start = minutesOf(wo.scheduledAt!);
        return { item: wo, start, end: Math.min(24 * 60, start + (wo.durationMinutes || DEFAULT_MIN)) };
      }),
    );
  }

  top(min: number) {
    return ((min - this.hours().from * 60) / 60) * HOUR_PX;
  }
  height(start: number, end: number) {
    return Math.max(28, ((end - start) / 60) * HOUR_PX - 2);
  }

  tone(wo: AgendaItem) {
    return WORK_ORDER_STATUS[wo.status].tone;
  }
  inMonth(d: DayKey) {
    return sameMonth(d, this.anchor());
  }
  num(d: DayKey) {
    return dayNumber(d);
  }
  weekdayOf(d: DayKey) {
    return WEEKDAYS[(new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7];
  }
  dayLabel(d: DayKey) {
    return labelDay(d);
  }
  shortDay(d: DayKey) {
    return labelShortDay(d);
  }
  hourLabel(h: number) {
    return labelHour(h);
  }
  countLabel(n: number) {
    return n === 0 ? 'sin trabajos' : n === 1 ? '1 trabajo' : `${n} trabajos`;
  }
}
