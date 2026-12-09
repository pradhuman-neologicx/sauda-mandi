import { Routes } from '@angular/router';
import { AuthGuard } from '../core/auth/auth-guard';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    canActivate: [AuthGuard],
    loadComponent: () =>
      import('./admin.component').then((c) => c.AdminComponent),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        canActivate: [AuthGuard],
        loadComponent: () =>
          import('./dashboard/dashboard.component').then(
            (c) => c.DashboardComponent,
          ),
      },
      {
        path: 'firm-management',
        canActivate: [AuthGuard],
        loadComponent: () =>
          import('./firm-management/firm-management.component').then(
            (c) => c.FirmManagementComponent,
          ),
      },
      {
        path: 'party-management',
        canActivate: [AuthGuard],
        loadComponent: () =>
          import('./party-mangement/party-mangement.component').then(
            (c) => c.PartyMangementComponent,
          ),
      },
      {
        path: 'party-management/:id',
        canActivate: [AuthGuard],
        loadComponent: () =>
          import('./party-mangement/party-details/party-details.component').then(
            (c) => c.PartyDetailsComponent,
          ),
      },
      {
        path: 'party-mangement',
        redirectTo: 'party-management',
        pathMatch: 'full',
      },
      {
        path: 'configuration',
        canActivate: [AuthGuard],
        children: [
          { path: '', redirectTo: 'uom', pathMatch: 'full' },
          {
            path: 'uom',
            loadComponent: () =>
              import('./masters/uom/uom.component').then((c) => c.UomComponent),
          },
          {
            path: 'warehouse',
            loadComponent: () =>
              import('./masters/warehouse/warehouse.component').then(
                (c) => c.WarehouseComponent,
              ),
          },
          {
            path: 'godown',
            loadComponent: () =>
              import('./masters/godown/godown.component').then(
                (c) => c.GodownComponent,
              ),
          },
        ],
      },
      {
        path: 'sauda-management',
        canActivate: [AuthGuard],
        loadComponent: () =>
          import('./sauda-management/sauda-management.component').then(
            (c) => c.SaudaManagementComponent,
          ),
      },
      {
        path: 'sauda-management/:id',
        canActivate: [AuthGuard],
        loadComponent: () =>
          import('./sauda-management/sauda-details/sauda-details.component').then(
            (c) => c.SaudaDetailsComponent,
          ),
      },
      {
        path: 'truck-management',
        canActivate: [AuthGuard],
        loadComponent: () =>
          import('./truck-management/truck-management.component').then(
            (c) => c.TruckManagementComponent,
          ),
      },
      {
        path: 'inventory-management',
        canActivate: [AuthGuard],
        children: [
          { path: '', redirectTo: 'inventory', pathMatch: 'full' },
          {
            path: 'categories',
            loadComponent: () =>
              import('./inventory-management/categories/categories.component').then(
                (c) => c.CategoriesComponent,
              ),
          },
          {
            path: 'product-master',
            loadComponent: () =>
              import('./inventory-management/product-master/product-master.component').then(
                (c) => c.ProductMasterComponent,
              ),
          },
          {
            path: 'inventory',
            loadComponent: () =>
              import('./inventory-management/inventory/inventory.component').then(
                (c) => c.InventoryComponent,
              ),
          },
        ],
      },
      {
        path: 'user-management',
        canActivate: [AuthGuard],
        loadComponent: () =>
          import('./user-management/user-management.component').then(
            (c) => c.UserManagementComponent,
          ),
      },
      {
        path: 'journal-entries',
        canActivate: [AuthGuard],
        loadComponent: () =>
          import('./junral-entries/junral-entries.component').then(
            (c) => c.JunralEntriesComponent,
          ),
      },
      {
        path: 'journal-entries/:id',
        canActivate: [AuthGuard],
        loadComponent: () =>
          import('./junral-entries/junal-details/junal-details.component').then(
            (c) => c.JunalDetailsComponent,
          ),
      },
      {
        path: 'junral-entries',
        redirectTo: 'journal-entries',
        pathMatch: 'full',
      },
      {
        path: 'payments',
        canActivate: [AuthGuard],
        loadComponent: () =>
          import('./payments/payments.component').then(
            (c) => c.PaymentsComponent,
          ),
      },
    ],
  },
];
