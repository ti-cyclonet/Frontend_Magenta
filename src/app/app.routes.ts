import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/guards';

/** Rutas en español: el técnico las ve en la barra de direcciones. */
export const routes: Routes = [
  {
    path: 'ingresar',
    canActivate: [guestGuard],
    title: 'Ingresar · Magenta',
    loadComponent: () => import('./auth/login.page').then((m) => m.LoginPage),
  },
  // Enlace del correo de verificación de Authoriza (MAGENTA_LOGIN_URL).
  { path: 'login', redirectTo: 'ingresar' },
  {
    path: 'registro',
    canActivate: [guestGuard],
    title: 'Crear cuenta · Magenta',
    loadComponent: () => import('./auth/register.page').then((m) => m.RegisterPage),
  },
  {
    path: 'activar',
    canActivate: [guestGuard],
    title: 'Activar Magenta · Magenta',
    loadComponent: () => import('./auth/activate.page').then((m) => m.ActivatePage),
  },
  {
    path: 'recuperar',
    canActivate: [guestGuard],
    title: 'Recuperar contraseña · Magenta',
    loadComponent: () => import('./auth/forgot.page').then((m) => m.ForgotPage),
  },
  // Enlace del correo de recuperación de Authoriza (…/reset-password?token=): sirve con o sin sesión.
  { path: 'reset-password', redirectTo: 'restablecer' },
  {
    path: 'restablecer',
    title: 'Contraseña nueva · Magenta',
    loadComponent: () => import('./auth/reset.page').then((m) => m.ResetPage),
  },
  // Invitación al equipo de una empresa: se ve sin sesión.
  {
    path: 'invitacion/:token',
    title: 'Invitación · Magenta',
    loadComponent: () => import('./public/invitation.page').then((m) => m.InvitationPage),
  },
  // Informe del trabajo para el cliente del técnico: público, por enlace.
  {
    path: 'informe/:token',
    title: 'Informe del trabajo · Magenta',
    loadComponent: () => import('./public/report.page').then((m) => m.PublicReportPage),
  },
  // Cuenta de cobro para el cliente del técnico: pública, por enlace.
  {
    path: 'cobro/:token',
    title: 'Cuenta de cobro · Magenta',
    loadComponent: () => import('./public/collection.page').then((m) => m.PublicCollectionPage),
  },
  // A dónde vuelve el cliente después de pagar en Mercado Pago.
  {
    path: 'pago/:resultado',
    title: 'Pago · Magenta',
    loadComponent: () => import('./public/payment-result.page').then((m) => m.PaymentResultPage),
  },
  {
    path: 'legal/:doc',
    loadComponent: () => import('./auth/legal.page').then((m) => m.LegalPage),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shell/shell.component').then((m) => m.ShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'inicio' },
      { path: 'inicio', title: 'Inicio · Magenta', loadComponent: () => import('./pages/home.page').then((m) => m.HomePage) },

      { path: 'agenda', title: 'Agenda · Magenta', loadComponent: () => import('./pages/agenda/agenda.page').then((m) => m.AgendaPage) },
      { path: 'agenda/mapa', title: 'Mapa del día · Magenta', loadComponent: () => import('./pages/agenda/map.page').then((m) => m.DayMapPage) },
      { path: 'ordenes', title: 'Órdenes · Magenta', loadComponent: () => import('./pages/work-orders/list.page').then((m) => m.WorkOrdersPage) },
      { path: 'ordenes/nueva', title: 'Nueva orden · Magenta', loadComponent: () => import('./pages/work-orders/form.page').then((m) => m.WorkOrderFormPage) },
      { path: 'ordenes/:id', title: 'Orden · Magenta', loadComponent: () => import('./pages/work-orders/detail.page').then((m) => m.WorkOrderDetailPage) },
      { path: 'ordenes/:id/editar', title: 'Editar orden · Magenta', loadComponent: () => import('./pages/work-orders/form.page').then((m) => m.WorkOrderFormPage) },
      { path: 'ordenes/:id/repuestos', title: 'Buscar repuesto · Magenta', loadComponent: () => import('./pages/work-orders/parts.page').then((m) => m.PartsPage) },
      { path: 'ordenes/:id/terminar', title: 'Terminar orden · Magenta', loadComponent: () => import('./pages/work-orders/complete.page').then((m) => m.CompleteWorkOrderPage) },

      { path: 'ordenes/:id/cobro', title: 'Cuenta de cobro · Magenta', loadComponent: () => import('./pages/collections/order-collection.page').then((m) => m.OrderCollectionPage) },

      { path: 'clientes', title: 'Clientes · Magenta', loadComponent: () => import('./pages/clients/list.page').then((m) => m.ClientsPage) },
      { path: 'clientes/nuevo', title: 'Nuevo cliente · Magenta', loadComponent: () => import('./pages/clients/form.page').then((m) => m.ClientFormPage) },
      { path: 'clientes/:id', title: 'Cliente · Magenta', loadComponent: () => import('./pages/clients/detail.page').then((m) => m.ClientDetailPage) },
      { path: 'clientes/:id/editar', title: 'Editar cliente · Magenta', loadComponent: () => import('./pages/clients/form.page').then((m) => m.ClientFormPage) },

      { path: 'equipos', title: 'Equipos · Magenta', loadComponent: () => import('./pages/equipment/list.page').then((m) => m.EquipmentPage) },
      { path: 'equipos/nuevo', title: 'Nuevo equipo · Magenta', loadComponent: () => import('./pages/equipment/form.page').then((m) => m.EquipmentFormPage) },
      { path: 'equipos/:id', title: 'Equipo · Magenta', loadComponent: () => import('./pages/equipment/detail.page').then((m) => m.EquipmentDetailPage) },
      { path: 'equipos/:id/editar', title: 'Editar equipo · Magenta', loadComponent: () => import('./pages/equipment/form.page').then((m) => m.EquipmentFormPage) },

      { path: 'cuenta', title: 'Mi cuenta · Magenta', loadComponent: () => import('./pages/account/account.page').then((m) => m.AccountPage) },
      { path: 'indicadores', title: 'Indicadores · Magenta', loadComponent: () => import('./pages/indicators.page').then((m) => m.IndicatorsPage) },
      { path: 'cuenta/pagos-en-linea', title: 'Pagos en línea · Magenta', loadComponent: () => import('./pages/account/online-payments.page').then((m) => m.OnlinePaymentsPage) },
      { path: 'cuenta/cobros', title: 'Cuentas de cobro · Magenta', loadComponent: () => import('./pages/collections/list.page').then((m) => m.CollectionsPage) },
      { path: 'cuenta/datos-de-cobro', title: 'Datos para cobrar · Magenta', loadComponent: () => import('./pages/collections/issuer.page').then((m) => m.IssuerPage) },
      { path: 'cuenta/equipo', title: 'Equipo de trabajo · Magenta', loadComponent: () => import('./pages/team/team.page').then((m) => m.TeamPage) },
      { path: 'cuenta/pago-tecnicos', title: 'Pago a técnicos · Magenta', loadComponent: () => import('./pages/pay/pay.page').then((m) => m.PayPage) },
      { path: 'cuenta/pago-tecnicos/:id', title: 'Pago a técnicos · Magenta', loadComponent: () => import('./pages/pay/technician-pay.page').then((m) => m.TechnicianPayPage) },
      { path: 'cuenta/mis-pagos', title: 'Mis pagos · Magenta', loadComponent: () => import('./pages/pay/my-pay.page').then((m) => m.MyPayPage) },
      { path: 'liquidaciones/:id', title: 'Liquidación · Magenta', loadComponent: () => import('./pages/pay/settlement.page').then((m) => m.SettlementPage) },
      { path: 'cuenta/precios', title: 'Mis precios · Magenta', loadComponent: () => import('./pages/account/prices.page').then((m) => m.PricesPage) },
      { path: 'cuenta/comision', title: 'Estado de cuenta · Magenta', loadComponent: () => import('./pages/account/statement.page').then((m) => m.StatementPage) },
    ],
  },
  { path: '**', redirectTo: 'inicio' },
];
