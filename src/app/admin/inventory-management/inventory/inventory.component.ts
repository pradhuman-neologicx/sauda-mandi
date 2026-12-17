import { CommonModule, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  inject,
  OnInit,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { NgxPaginationModule } from 'ngx-pagination';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import {
  ChamberConfig,
  CommodityRecord,
  FirmRecord,
  GodownRecord,
  InventoryRecord,
  InventoryService,
  PackagingUom,
  PackagingUomRecord,
  StockAdjustmentRecord,
  StockMovementRecord,
  WarehouseRecord,
} from '../../../core/services/inventory.service';
import {
  GodownApiItem,
  MastersService,
  WarehouseApiItem,
} from '../../../core/services/masters.service';
import { ApiEnvelope } from '../../../core/services/api.service';
import { NotificationService } from '../../../core/services/notificationnew.service';
import { JwtService } from '../../../core/services/jwt.service';

interface NamedRef {
  id?: number | string | null;
  name?: string | null;
  role?: string | null;
  is_active?: boolean;
  party?: { id?: number | string | null; name?: string | null } | null;
  sub_category?: { category_id?: number | string | null; name?: string | null } | null;
}

interface StockLotApiItem {
  id?: number | string;
  lot_id?: number | string;
  warehouse_id?: number | string | null;
  warehouse_name?: string | null;
  warehouse?: NamedRef | null;
  is_active_warehouse?: boolean;
  product_id?: number | string | null;
  product_name?: string | null;
  product?: NamedRef | null;
  commodity?: string | null;
  commodity_name?: string | null;
  party?: NamedRef | null;
  party_name?: string | null;
  counterparty_name?: string | null;
  warehouse_owner_party?: NamedRef | null;
  warehouse_owner_party_name?: string | null;
  firm?: NamedRef | null;
  firm_name?: string | null;
  client_firm?: string | null;
  godown_id?: number | string | null;
  godown_name?: string | null;
  godown?: NamedRef | null;
  chamber_id?: number | string | null;
  chamber_name?: string | null;
  chamber?: NamedRef | null;
  stack_no?: string | null;
  stack_number?: string | null;
  stack?: { stack_no?: string | null } | null;
  uom?: NamedRef | null;
  uom_name?: string | null;
  packaging_uom?: string | null;
  available_units?: number | string | null;
  available_bags?: number | string | null;
  units?: number | string | null;
  quantity?: number | string | null;
  qty?: number | string | null;
  available_qtl?: number | string | null;
  available_weight_qtl?: number | string | null;
  available_qty_qtl?: number | string | null;
  quantity_qtl?: number | string | null;
  weight_qtl?: number | string | null;
  stock_qtl?: number | string | null;
  total_weight_qtl?: number | string | null;
  qtl?: number | string | null;
  available_weight_mt?: number | string | null;
  available_weight?: number | string | null;
  category_id?: number | string | null;
  category?: NamedRef | null;
  category_name?: string | null;
  sub_category?: NamedRef | null;
  sub_category_name?: string | null;
  avg_weight_kg?: number | string | null;
  average_weight_kg?: number | string | null;
  min_stock_qtl?: number | string | null;
  min_threshold_qtl?: number | string | null;
  min_threshold_mt?: number | string | null;
  updated_at?: string | null;
  last_updated?: string | null;
}

interface StockMovementApiItem extends StockLotApiItem {
  direction?: string | null;
  movement_direction?: string | null;
  movement_no?: string | null;
  movement_number?: string | null;
  movement_type?: string | null;
  ref_no?: string | null;
  reference_no?: string | null;
  reference?: string | null;
  source_ref?: string | null;
  source_reference?: string | null;
  source_type?: string | null;
  source_id?: number | string | null;
  sauda_no?: string | null;
  truck_no?: string | null;
  truck_number?: string | null;
  truck_ref?: string | null;
  truck?: { vehicle_no?: string | null; truck_no?: string | null } | null;
  vehicle_no?: string | null;
  movement_date?: string | null;
  date?: string | null;
  recorded_at?: string | null;
  created_at?: string | null;
  recorded_by?: NamedRef | string | null;
  created_by?: NamedRef | string | null;
  created_by_name?: string | null;
  remarks?: string | null;
  notes?: string | null;
  maker_checker_details?: string | null;
  balance_units_after?: number | string | null;
  balance_after_units?: number | string | null;
  stock_balance_units_after?: number | string | null;
  balance_qtl_after?: number | string | null;
  balance_weight_qtl_after?: number | string | null;
  balance_after_qtl?: number | string | null;
  stock_balance_qtl_after?: number | string | null;
  stock_balance_weight_mt_after?: number | string | null;
  weight_mt?: number | string | null;
  total_weight_mt?: number | string | null;
  weight?: number | string | null;
  adjustment_type?: string | null;
  stock_adjustment_id?: number | string | null;
  adjustment_id?: number | string | null;
  reference_id?: number | string | null;
  adj_no?: string | null;
  stock_adjustment_no?: string | null;
  reason?: string | null;
  status?: string | null;
  checker_name?: string | null;
  approved_by_name?: string | null;
  checker_role?: string | null;
}

interface StockAdjustmentApiItem extends StockLotApiItem {
  total_weight_mt?: number | string | null;
  adjustment_type?: string | null;
  adj_no?: string | null;
  adjustment_no?: string | null;
  reference_no?: string | null;
  godown_chamber_id?: number | string | null;
  godown_chamber?: NamedRef | null;
  godown_stack?: { stack_no?: string | null } | null;
  reason?: string | null;
  adjustment_date?: string | null;
  date?: string | null;
  submitted_at?: string | null;
  created_at?: string | null;
  maker_id?: number | string | null;
  maker?: NamedRef | null;
  maker_name?: string | null;
  maker_role?: string | null;
  created_by?: NamedRef | string | null;
  created_by_name?: string | null;
  checker?: NamedRef | null;
  checker_name?: string | null;
  checker_role?: string | null;
  reviewed_by?: NamedRef | null;
  approved_by?: NamedRef | null;
  approved_by_name?: string | null;
  rejected_by?: NamedRef | null;
  rejected_by_name?: string | null;
  reviewed_at?: string | null;
  approved_at?: string | null;
  rejected_at?: string | null;
  decided_at?: string | null;
  rejection_reason?: string | null;
  status?: string | null;
}

interface CommodityWarehouseLot {
  warehouseId: string;
  warehouseName: string;
  isActiveWarehouse: boolean;
  godownName?: string;
  chamberName?: string;
  stackNumber?: string;
  partyName: string;
  packagingUom: PackagingUom;
  availableUnits: number;
  availableWeightMt: number;
  rawRecord: InventoryRecord;
}

interface CommodityPartyShare {
  partyName: string;
  warehouses: string[];
  totalUnits: number;
  totalWeightMt: number;
  percentage: number;
}

interface StackOption {
  id: number | null;
  stackNo: string;
}

interface StockAdjustmentViewRecord extends StockAdjustmentRecord {
  makerId?: number | null;
  stockAdjustmentId?: number | string | null;
  isMovementLedger?: boolean;
}

interface CommodityGroupedRecord {
  commodity: string;
  productIds: string[];
  productNames: string[];
  parties: string[];
  warehouses: string[];
  locationsDisplay: string[];
  packagingUoms: string[];
  totalAvailableUnits: number;
  totalAvailableWeightMt: number;
  stockStatus: 'Available Stock' | 'Zero Stock';
  lots: CommodityWarehouseLot[];
  rawRecords: InventoryRecord[];
}

@Component({
  selector: 'app-inventory',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    DecimalPipe,
    NgxPaginationModule,
    NgSelectModule,
  ],
  templateUrl: './inventory.component.html',
  styleUrl: './inventory.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class InventoryComponent implements OnInit {
  protected readonly Math = Math;
  private readonly inventoryService = inject(InventoryService);
  private readonly mastersService = inject(MastersService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notification = inject(NotificationService);
  private readonly jwtService = inject(JwtService);
  private readonly cdr = inject(ChangeDetectorRef);

  // Loading states
  isStockLoading = false;
  isAdjLoading = false;
  isCreateAdjSubmitting = false;
  isReviewDetailLoading = false;
  isReviewSubmitting = false;
  isMovLoading = false;
  isCommodityMovLoading = false;
  isMovementDetailLoading = false;

  // Active Tab
  activeTab: 'current-stock' | 'adjustments' | 'history' = 'current-stock';

  // Role Switcher & Access Scope (UC-INV-01, UC-INV-06, Cross-Use-Case Rules)
  currentActorRole:
    | 'Operations Executive (Maker)'
    | 'Business Owner / Admin (Checker)' = 'Business Owner / Admin (Checker)';
  currentActorName = '';

  isChecker = true;
  isMaker = false;

  // Master Data
  inventoryList: InventoryRecord[] = [];
  filteredInventory: InventoryRecord[] = [];
  filteredCommodities: CommodityGroupedRecord[] = [];

  // Commodity View Detail Modal State
  showCommodityModal = false;
  selectedCommodityGroup: CommodityGroupedRecord | null = null;
  selectedCommodityParties: CommodityPartyShare[] = [];
  selectedCommodityMovements: StockMovementRecord[] = [];
  commodityModalTab: 'warehouses' | 'parties' | 'history' = 'warehouses';

  stockAdjustments: StockAdjustmentViewRecord[] = [];
  filteredAdjustments: StockAdjustmentViewRecord[] = [];

  stockMovements: StockMovementRecord[] = [];
  filteredMovements: StockMovementRecord[] = [];

  warehouses: WarehouseRecord[] = [];
  godowns: GodownRecord[] = [];
  chamberStacksMap: Record<string, StackOption[]> = {};
  parties: string[] = [];
  lookupParties: Array<{ id: number; name: string }> = [];
  lookupFirms: Array<{ id: number; name: string }> = [];
  lookupWarehouses: Array<{
    id: number;
    name: string;
    isActive: boolean;
    partyId?: number | null;
    partyName?: string;
  }> = [];
  lookupProducts: Array<{ id: number; name: string }> = [];
  commodities: CommodityRecord[] = [];
  commodityFilterOptions: Array<{ label: string; value: string }> = [
    { label: 'All Commodities', value: 'All' },
  ];
  partyFilterOptions: Array<{ label: string; value: string | number }> = [
    { label: 'All Parties', value: 'All' },
  ];
  firms: FirmRecord[] = [];
  packagingUomRecords: PackagingUomRecord[] = [];
  readonly tableSizes: Array<number | 'all'> = [10, 25, 50, 'all'];

  // ── Tab 1: Current Stock Filters & State (UC-INV-01) ──
  stockSearchTerm = '';
  appliedStockSearchTerm = '';
  stockWarehouseFilter = 'All';
  stockCommodityFilter = 'All';
  stockUomFilter = 'All';
  stockAvailabilityFilter: 'All' | 'Available Stock' | 'Zero Stock' = 'All';
  stockFirmFilter = 'All';
  stockPartyFilter: string | number = 'All';
  showStockReset = false;
  stockPage = 1;
  stockTableSize: number | 'all' = 10;

  // ── Tab 2: Adjustments State (UC-INV-04 & UC-INV-05) ──
  adjSubView: 'pending' | 'history' = 'pending';
  adjSearchTerm = '';
  appliedAdjSearchTerm = '';
  adjWarehouseFilter = 'All';
  adjFirmFilter = 'All';
  adjPartyFilter: string | number = 'All';
  showAdjReset = false;
  adjPage = 1;
  adjTableSize: number | 'all' = 10;
  totalAdjustments = 0;

  getPackagingDisplay(name: string): string {
    const pkg = this.packagingUomRecords.find(
      (p) => p.name.toLowerCase() === (name || '').toLowerCase(),
    );
    return pkg?.name || name;
  }

  onAdjPackagingOrQuantityChange(recomputeWeight: boolean = false): void {
    this.updateAdjCalculations();
  }

  // Create Adjustment Modal (UC-INV-04)
  showCreateAdjModal = false;
  createAdjError = '';
  createAdjSubmitted = false;
  todayDate = new Date().toISOString().slice(0, 10);
  createAdjErrors: Partial<
    Record<
      | 'partyId'
      | 'productId'
      | 'firmId'
      | 'warehouseId'
      | 'godownId'
      | 'chamberId'
      | 'stackId'
      | 'adjustmentDate'
      | 'uomId'
      | 'totalWeightMt'
      | 'reason',
      string
    >
  > = {};
  availableWarehouses: WarehouseRecord[] = [];
  isModalWarehousesLoading = false;
  availableGodowns: GodownRecord[] = [];
  availableChambers: ChamberConfig[] = [];
  availableStacks: StackOption[] = [];

  createAdjForm = {
    firmId: null as number | string | null,
    partyId: null as number | string | null,
    clientFirm: '',
    partyName: '',
    warehouseId: '' as number | string,
    godownId: '' as number | string,
    chamberId: '' as number | string,
    stackId: null as number | null,
    stackNumber: '',
    commodity: '',
    productId: null as number | string | null,
    uomId: '' as number | string,
    adjustmentType: 'Increase' as 'Increase' | 'Decrease',
    packagingUom: 'Bag' as PackagingUom,
    quantity: null as number | null,
    totalWeightMt: null as number | null,
    reason: '',
    adjustmentDate: '',
  };

  // Review Adjustment Modal (UC-INV-05)
  showReviewAdjModal = false;
  selectedAdj: StockAdjustmentViewRecord | null = null;
  reviewError = '';
  isRejecting = false;
  rejectionReasonInput = '';
  rejectionReasonError = '';
  currentUserId: number | null = null;

  // Movement Detail Modal (Tab 3 View)
  showMovementDetailModal = false;
  selectedMovement: StockMovementRecord | null = null;
  selectedMovementAdjustment: StockAdjustmentViewRecord | null = null;

  // ── Tab 3: Movement History Filters & State (UC-INV-06) ──
  movSearchTerm = '';
  appliedMovSearchTerm = '';
  movFirmFilter = 'All';
  movPartyFilter: string | number = 'All';
  movWarehouseFilter = 'All';
  movCommodityFilter = 'All';
  movTypeFilter:
    | 'All'
    | 'Purchase Receipt'
    | 'Sales Dispatch'
    | 'Stock Adjustment' = 'All';
  movDirectionFilter: 'All' | 'Stock In' | 'Stock Out' = 'All';
  movFromDate = '';
  movToDate = '';
  showMovReset = false;
  movPage = 1;
  movTableSize: number | 'all' = 10;

  private initUserRole(): void {
    const user = this.jwtService.getUser();
    const role = this.jwtService.getadmiRole() || user?.role || '';
    const isOperationsExecutive =
      String(role).trim().toLowerCase() === 'operations executive';
    this.isMaker = isOperationsExecutive;
    this.isChecker = !isOperationsExecutive;
    this.currentActorRole = isOperationsExecutive
      ? 'Operations Executive (Maker)'
      : 'Business Owner / Admin (Checker)';
    const displayName = user?.name || this.jwtService.getadminame();
    if (displayName) {
      this.currentActorName = displayName;
    }
    this.currentUserId = user?.id ? Number(user.id) : null;
  }

  totalMovements = 0;

  ngOnInit(): void {
    this.initUserRole();
    this.loadLookups();
    this.loadCurrentStock();
    this.loadStockAdjustments();
    this.loadStockMovements();
  }

  private loadLookups(): void {
    this.mastersService
      .getLookups([
        'firms',
        'parties',
        'products',
        'warehouses',
        'uoms',
        'godowns',
      ])
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.cdr.detectChanges()),
      )
      .subscribe({
        next: (res) => {
          const data = res?.data ?? res ?? {};

          const rawParties = Array.isArray(data.parties) ? data.parties : [];
          this.lookupParties = rawParties
            .map((p) => ({
              id: Number(p.id),
              name: (p.name || '').trim(),
            }))
            .filter((p: { id: number; name: string }) => p.id && p.name);
          this.parties = this.lookupParties.map((p) => p.name);
          this.partyFilterOptions = [
            { label: 'All Parties', value: 'All' },
            ...this.lookupParties.map((p) => ({ label: p.name, value: p.id })),
          ];

          const rawWarehouses = Array.isArray(data.warehouses)
            ? data.warehouses
            : [];
          this.lookupWarehouses = rawWarehouses.map((w) => ({
            id: Number(w.id),
            name: (w.name || '').trim(),
            isActive: w.is_active !== false,
            partyId:
              w.party_id != null
                ? Number(w.party_id)
                : w.party?.id != null
                  ? Number(w.party.id)
                  : null,
            partyName: w.party?.name ?? (w as { party_name?: string }).party_name ?? '',
          }));
          this.warehouses = this.lookupWarehouses.map((w) => ({
            id: String(w.id),
            name: w.name,
            isActive: w.isActive,
          }));

          const rawProducts = Array.isArray(data.products) ? data.products : [];
          this.lookupProducts = rawProducts
            .map((p) => ({
              id: Number(p.id),
              name: (p.name || '').trim(),
            }))
            .filter((p: { id: number; name: string }) => p.id && p.name);
          this.commodities = this.lookupProducts.map((p) => ({
            id: String(p.id),
            name: p.name,
            isActive: true,
          }));
          this.commodityFilterOptions = [
            { label: 'All Commodities', value: 'All' },
            ...this.commodities.map((c) => ({ label: c.name, value: c.name })),
          ];

          const rawFirms = Array.isArray(data.firms) ? data.firms : [];
          this.lookupFirms = rawFirms
            .map((f) => ({
              id: Number(f.id),
              name: (f.name || '').trim(),
            }))
            .filter((f: { id: number; name: string }) => f.id && f.name);
          this.firms = this.lookupFirms.map((f) => ({
            id: String(f.id),
            name: f.name,
            isActive: true,
          }));

          const rawUoms = Array.isArray(data.uoms) ? data.uoms : [];
          if (rawUoms.length > 0) {
            this.packagingUomRecords = rawUoms.map((u) => ({
              id: String(u.id),
              name: (u.name || '').trim(),
              bagQuantity: Number(u.bag_quantity ?? 0) || 0,
              unit: u.unit || 'Kg',
              isActive: u.is_active !== false,
            }));
          }

          if (Array.isArray(data.godowns) && data.godowns.length > 0) {
            this.setGodownsFromApi(data.godowns);
          } else {
            this.loadGodownsFallback();
          }
        },
        error: () => {
          this.loadGodownsFallback();
        },
      });
  }

  private loadGodownsFallback(): void {
    this.mastersService
      .getGodowns({ per_page: 200 })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(() => of(null)),
      )
      .subscribe((res) => {
        const rawGodowns: GodownApiItem[] =
          res?.data?.items ??
          res?.data?.data ??
          (Array.isArray(res?.data) ? (res.data as unknown as GodownApiItem[]) : []);
        if (Array.isArray(rawGodowns) && rawGodowns.length > 0) {
          this.setGodownsFromApi(rawGodowns);
        }
      });
  }

  private setGodownsFromApi(rawGodowns: GodownApiItem[]): void {
    const stacksMap: Record<string, StackOption[]> = {};
    this.godowns = rawGodowns
      .filter((g) => g.is_active !== false)
      .map((g) => ({
        id: String(g.id),
        warehouseId: String(g.warehouse_id ?? g.warehouse?.id ?? ''),
        warehouseName: g.warehouse?.name || '',
        name: g.name || '',
        chambers: Array.isArray(g.chambers)
          ? g.chambers.map((c, idx) => {
              const chId = String(c.id ?? idx + 1);
              const stackOpts: StackOption[] = Array.isArray(c.stacks)
                ? c.stacks
                    .filter((s) => s.stack_no)
                    .map((s) => ({
                      id: s.id != null ? Number(s.id) : null,
                      stackNo: s.stack_no,
                    }))
                : Array.isArray(c.stack_numbers)
                  ? c.stack_numbers.map((sn) => ({
                      id: null,
                      stackNo: sn,
                    }))
                  : [];
              stacksMap[chId] = stackOpts;
              return {
                id: chId,
                name: c.name || '',
                stackNumbers: stackOpts.map((s) => s.stackNo),
              };
            })
          : [],
        isActive: g.is_active !== false,
      }));
    this.chamberStacksMap = stacksMap;
  }

  private extractArrayFromResponse<T = Record<string, unknown>>(res: unknown, fallbackKeys: string[] = []): T[] {
    if (Array.isArray(res)) return res as T[];
    const obj = (res ?? {}) as Record<string, unknown>;
    const dataObj =
      typeof obj['data'] === 'object' && obj['data'] !== null
        ? (obj['data'] as Record<string, unknown>)
        : null;
    if (dataObj && Array.isArray(dataObj['items'])) return dataObj['items'] as T[];
    for (const key of fallbackKeys) {
      if (dataObj && Array.isArray(dataObj[key])) return dataObj[key] as T[];
      if (Array.isArray(obj[key])) return obj[key] as T[];
    }
    if (dataObj && Array.isArray(dataObj['data'])) return dataObj['data'] as T[];
    if (Array.isArray(obj['data'])) return obj['data'] as T[];
    return [];
  }

  private formatTimestamp(value?: string | null): string {
    if (!value) return '';
    const str = String(value).trim();
    if (!str) return '';
    const d = new Date(str);
    if (Number.isNaN(d.getTime())) return str.slice(0, 16).replace('T', ' ');
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
  }

  private mapStockLotToInventoryRecord(item: StockLotApiItem): InventoryRecord {
    const warehouseIdNum = Number(item.warehouse_id ?? item.warehouse?.id ?? 0);
    const warehouseId = warehouseIdNum ? String(warehouseIdNum) : '';
    const warehouseLookup = this.lookupWarehouses.find(
      (w) => w.id === warehouseIdNum,
    );
    const warehouseName =
      (
        item.warehouse?.name ??
        item.warehouse_name ??
        warehouseLookup?.name ??
        '—'
      ).trim() || '—';
    const isActiveWarehouse =
      item.warehouse?.is_active !== undefined
        ? Boolean(item.warehouse.is_active)
        : item.is_active_warehouse !== undefined
          ? Boolean(item.is_active_warehouse)
          : warehouseLookup?.isActive ?? true;

    const productIdNum = Number(item.product_id ?? item.product?.id ?? 0);
    const productId = productIdNum ? String(productIdNum) : '';
    const productLookup = this.lookupProducts.find((p) => p.id === productIdNum);
    const productName = (
      item.product?.name ??
      item.product_name ??
      item.commodity ??
      item.commodity_name ??
      productLookup?.name ??
      ''
    ).trim();
    const commodity = (
      item.commodity ??
      item.commodity_name ??
      productName ??
      'Unknown'
    ).trim() || 'Unknown';

    const partyName = (
      item.party?.name ??
      item.party_name ??
      item.warehouse_owner_party?.name ??
      item.warehouse_owner_party_name ??
      item.warehouse?.party?.name ??
      warehouseLookup?.partyName ??
      ''
    ).trim();
    const clientFirm = (
      item.firm?.name ??
      item.firm_name ??
      item.client_firm ??
      partyName
    ).trim();

    const godownId =
      item.godown_id != null
        ? String(item.godown_id)
        : item.godown?.id != null
          ? String(item.godown.id)
          : undefined;
    const godownName =
      (item.godown?.name ?? item.godown_name ?? '').trim() || undefined;

    const chamberId =
      item.chamber_id != null
        ? String(item.chamber_id)
        : item.chamber?.id != null
          ? String(item.chamber.id)
          : undefined;
    const chamberName =
      (item.chamber?.name ?? item.chamber_name ?? '').trim() || undefined;

    const stackNumber =
      (
        item.stack_no ??
        item.stack_number ??
        item.stack?.stack_no ??
        ''
      ).trim() || undefined;

    const packagingUom = (
      (item.uom?.name ?? item.uom_name ?? item.packaging_uom ?? 'Bag').trim() ||
      'Bag'
    ) as PackagingUom;

    const availableUnits =
      Number(
        item.available_units ??
          item.available_bags ??
          item.units ??
          item.quantity ??
          item.qty ??
          0,
      ) || 0;
    const availableWeightMt =
      Number(
        item.available_qtl ??
          item.available_weight_qtl ??
          item.available_qty_qtl ??
          item.quantity_qtl ??
          item.weight_qtl ??
          item.stock_qtl ??
          item.total_weight_qtl ??
          item.qtl ??
          item.available_weight_mt ??
          item.available_weight ??
          0,
      ) || 0;

    return {
      id: String(
        item.id ??
          item.lot_id ??
          `${warehouseId}-${productId}-${godownId || ''}-${chamberId || ''}-${stackNumber || ''}-${packagingUom}`,
      ),
      warehouseId,
      warehouseName,
      isActiveWarehouse,
      godownId,
      godownName,
      chamberId,
      chamberName,
      stackNumber,
      productId,
      productName: productName || commodity,
      categoryId: String(
        item.category_id ??
          item.category?.id ??
          item.product?.sub_category?.category_id ??
          '',
      ),
      categoryName: (
        item.category?.name ??
        item.category_name ??
        ''
      ).trim(),
      subCategoryName: (
        item.sub_category?.name ??
        item.sub_category_name ??
        item.product?.sub_category?.name ??
        ''
      ).trim(),
      commodity,
      partyName,
      clientFirm,
      packagingUom,
      availableUnits,
      availableWeightMt,
      averageWeightKg:
        Number(item.avg_weight_kg ?? item.average_weight_kg ?? 0) || 0,
      minThresholdMt:
        Number(
          item.min_stock_qtl ??
            item.min_threshold_qtl ??
            item.min_threshold_mt ??
            0,
        ) || 0,
      lastUpdated: this.formatTimestamp(item.updated_at ?? item.last_updated),
    };
  }

  private mapMovementItem(m: StockMovementApiItem): StockMovementRecord {
    const rawDirection = String(
      m.direction ??
        m.movement_direction ??
        'Stock In',
    ).trim();
    const movementDirection: 'Stock In' | 'Stock Out' =
      rawDirection.toLowerCase().includes('out') ? 'Stock Out' : 'Stock In';

    const recordedBy =
      typeof m.recorded_by === 'object' && m.recorded_by !== null
        ? m.recorded_by.name || 'System'
        : typeof m.created_by === 'object' && m.created_by !== null
          ? m.created_by.name || 'System'
          : (m.recorded_by ?? m.created_by_name ?? 'System');

    const partyName = String(
      m.party?.name ??
        m.party_name ??
        m.counterparty_name ??
        '',
    ).trim();
    const clientFirm = String(
      m.firm?.name ??
        m.firm_name ??
        m.client_firm ??
        partyName ??
        '—',
    ).trim();

    return {
      id: String(m.id ?? m.movement_no ?? Math.random()),
      movementNo: String(
        m.movement_no ??
          m.movement_number ??
          m.ref_no ??
          m.reference_no ??
          (m.id ? `MOV-${m.id}` : '—'),
      ),
      movementType: (m.movement_type ?? 'Purchase Receipt') as StockMovementRecord['movementType'],
      movementDirection,
      partyName,
      clientFirm: clientFirm || '—',
      warehouseName:
        String(
          m.warehouse?.name ??
            m.warehouse_name ??
            '—',
        ).trim() || '—',
      godownName:
        String(m.godown?.name ?? m.godown_name ?? '').trim() || undefined,
      chamberName:
        String(m.chamber?.name ?? m.chamber_name ?? '').trim() || undefined,
      stackNumber:
        String(m.stack_no ?? m.stack_number ?? m.stack?.stack_no ?? '').trim() ||
        undefined,
      commodity:
        String(
          m.commodity ??
            m.commodity_name ??
            m.product?.name ??
            m.product_name ??
            '—',
        ).trim() || '—',
      packagingUom: (
        String(m.uom?.name ?? m.uom_name ?? m.packaging_uom ?? 'Bag').trim() ||
        'Bag'
      ) as PackagingUom,
      quantity: Number(m.quantity ?? m.units ?? m.qty ?? 0) || 0,
      totalWeightMt:
        Number(
          m.qtl ??
            m.weight_qtl ??
            m.total_weight_qtl ??
            m.quantity_qtl ??
            m.total_weight_mt ??
            m.weight ??
            0,
        ) || 0,
      averageWeightKg:
        Number(m.avg_weight_kg ?? m.average_weight_kg ?? 0) || 0,
      sourceRef: String(
        m.source_ref ??
          m.source_reference ??
          m.sauda_no ??
          m.adj_no ??
          m.reference ??
          '—',
      ),
      sourceType: m.source_type ? String(m.source_type) : undefined,
      sourceId: m.source_id ?? m.stock_adjustment_id ?? m.adjustment_id ?? null,
      truckNo:
        String(
          m.truck_no ??
            m.truck_number ??
            m.vehicle_no ??
            m.truck_ref ??
            m.truck?.truck_no ??
            m.truck?.vehicle_no ??
            '',
        ).trim() || undefined,
      movementDate: String(m.movement_date ?? m.date ?? m.created_at ?? '').slice(
        0,
        10,
      ),
      recordedAt: this.formatTimestamp(m.recorded_at ?? m.created_at),
      recordedBy: String(recordedBy || 'System'),
      remarks: String(m.remarks ?? m.notes ?? '').trim() || undefined,
      makerCheckerDetails:
        String(m.maker_checker_details ?? m.remarks ?? m.notes ?? '').trim() ||
        undefined,
      stockBalanceUnitsAfter:
        Number(
          m.balance_units_after ??
            m.stock_balance_units_after ??
            m.balance_after_units ??
            0,
        ) || 0,
      stockBalanceWeightMtAfter:
        Number(
          m.balance_qtl_after ??
            m.balance_weight_qtl_after ??
            m.stock_balance_qtl_after ??
            m.stock_balance_weight_mt_after ??
            m.balance_after_qtl ??
            0,
        ) || 0,
    };
  }

  loadCurrentStock(): void {
    this.isStockLoading = true;
    const baseParams = {
      group_by: 'lot' as const,
      search: this.appliedStockSearchTerm || undefined,
      warehouse_id:
        this.stockWarehouseFilter !== 'All'
          ? this.stockWarehouseFilter
          : undefined,
      party_id:
        this.stockPartyFilter !== 'All' ? this.stockPartyFilter : undefined,
      per_page: 100,
    };

    this.inventoryService
      .getStock({ ...baseParams, page: 1 })
      .pipe(
        switchMap((firstRes: ApiEnvelope) => {
          const firstItems = this.extractArrayFromResponse<StockLotApiItem>(firstRes, [
            'lots',
            'stock',
          ]);
          const dataObj = (firstRes?.data ?? {}) as Record<string, unknown>;
          const pagination = (
            dataObj['pagination'] ??
            firstRes?.['meta'] ??
            dataObj['meta'] ??
            null
          ) as { last_page?: number } | null;
          const lastPage = Math.min(Number(pagination?.last_page ?? 1), 10);

          if (lastPage <= 1) {
            return of(firstItems);
          }

          const pageRequests = [];
          for (let p = 2; p <= lastPage; p++) {
            pageRequests.push(
              this.inventoryService
                .getStock({ ...baseParams, page: p })
                .pipe(catchError(() => of(null))),
            );
          }
          return forkJoin(pageRequests).pipe(
            switchMap((restResponses) => {
              const allItems = [...firstItems];
              for (const res of restResponses) {
                if (res) {
                  allItems.push(
                    ...this.extractArrayFromResponse<StockLotApiItem>(res, ['lots', 'stock']),
                  );
                }
              }
              return of(allItems);
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isStockLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (rawItems: StockLotApiItem[]) => {
          this.inventoryList = rawItems.map((item) =>
            this.mapStockLotToInventoryRecord(item),
          );
          this.applyStockFilters();
          this.isStockLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.inventoryList = [];
          this.applyStockFilters();
          this.isStockLoading = false;
          this.cdr.detectChanges();
        },
      });
  }

  loadStockMovements(): void {
    this.isMovLoading = true;
    const perPage =
      this.movTableSize === 'all' ? 100 : Number(this.movTableSize);
    this.movPageSize = perPage;

    this.inventoryService
      .getStockMovements({
        search: this.appliedMovSearchTerm || undefined,
        warehouse_id:
          this.movWarehouseFilter !== 'All'
            ? this.movWarehouseFilter
            : undefined,
        movement_type:
          this.movTypeFilter !== 'All' ? this.movTypeFilter : undefined,
        direction:
          this.movDirectionFilter !== 'All'
            ? this.movDirectionFilter
            : undefined,
        party_id:
          this.movPartyFilter !== 'All' ? this.movPartyFilter : undefined,
        firm_id: this.movFirmFilter !== 'All' ? this.movFirmFilter : undefined,
        from: this.movFromDate || undefined,
        to: this.movToDate || undefined,
        page: this.movPage,
        per_page: perPage,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isMovLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          const rawItems = this.extractArrayFromResponse<StockMovementApiItem>(res, ['movements']);
          const mapped = rawItems.map((m) => this.mapMovementItem(m));
          this.stockMovements = mapped;
          this.filteredMovements = mapped;

          const dataObj = (res?.data ?? {}) as Record<string, unknown>;
          const pagination = (
            dataObj['pagination'] ?? res?.['meta'] ?? dataObj['meta'] ?? null
          ) as { total?: number; current_page?: number; per_page?: number } | null;
          this.totalMovements = Number(
            pagination?.total ?? res?.['total'] ?? mapped.length,
          );
          this.movPage = Number(pagination?.current_page ?? this.movPage);
          this.movPageSize = Number(pagination?.per_page ?? perPage);

          this.updateMovKpis();
          this.isMovLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.stockMovements = [];
          this.filteredMovements = [];
          this.totalMovements = 0;
          this.updateMovKpis();
          this.isMovLoading = false;
          this.cdr.detectChanges();
        },
      });
  }

  setActiveTab(tab: 'current-stock' | 'adjustments' | 'history'): void {
    this.activeTab = tab;
    if (tab === 'current-stock') {
      this.loadCurrentStock();
    } else if (tab === 'adjustments') {
      this.loadStockAdjustments();
    } else if (tab === 'history') {
      this.loadStockMovements();
    }
  }

  private mapStockAdjustmentItem(item: StockAdjustmentApiItem): StockAdjustmentRecord & {
    partyName?: string;
    makerId?: number | null;
    stockAdjustmentId?: number | string | null;
    isMovementLedger?: boolean;
  } {
    const units = Number(item.units ?? item.quantity ?? 0) || 0;
    const weightQtl =
      Number(item.weight_qtl ?? item.total_weight_qtl ?? item.total_weight_mt ?? 0) ||
      0;
    const avgWeight =
      Number(item.avg_weight_kg ?? item.average_weight_kg ?? 0) ||
      (units > 0 && weightQtl > 0
        ? Number(((weightQtl * 100) / units).toFixed(2))
        : 0);

    const makerName =
      typeof item.maker === 'object' && item.maker !== null
        ? item.maker.name || '—'
        : typeof item.created_by === 'object' && item.created_by !== null
          ? item.created_by.name || '—'
          : (item.maker_name ?? item.created_by_name ?? '—');
    const makerIdRaw =
      item.maker_id ??
      (typeof item.maker === 'object' && item.maker !== null ? item.maker.id : null) ??
      (typeof item.created_by === 'object' && item.created_by !== null
        ? item.created_by.id
        : null);

    const checkerName =
      typeof item.checker === 'object' && item.checker !== null
        ? item.checker.name
        : typeof item.reviewed_by === 'object' && item.reviewed_by !== null
          ? item.reviewed_by.name
          : typeof item.approved_by === 'object' && item.approved_by !== null
            ? item.approved_by.name
            : typeof item.rejected_by === 'object' && item.rejected_by !== null
              ? item.rejected_by.name
              : (item.checker_name ??
                  item.approved_by_name ??
                  item.rejected_by_name ??
                  undefined);

    const partyName = (item.party?.name ?? item.party_name ?? '').trim();
    const clientFirm = (
      item.firm?.name ??
      item.firm_name ??
      item.client_firm ??
      partyName ??
      '—'
    ).trim();

    const rawType = (item.adjustment_type ?? 'Increase').toString().trim();
    const adjustmentType: 'Increase' | 'Decrease' =
      rawType.toLowerCase() === 'decrease' ? 'Decrease' : 'Increase';

    return {
      id: String(item.id ?? ''),
      adjNo: (
        item.adj_no ??
        item.adjustment_no ??
        item.reference_no ??
        (item.id ? `ADJ-${item.id}` : '—')
      ).toString(),
      partyName,
      clientFirm: clientFirm || '—',
      warehouseId: String(item.warehouse_id ?? item.warehouse?.id ?? ''),
      warehouseName: (item.warehouse?.name ?? item.warehouse_name ?? '—').trim(),
      isActiveWarehouse:
        item.warehouse?.is_active !== undefined
          ? Boolean(item.warehouse.is_active)
          : true,
      godownId:
        item.godown_id != null
          ? String(item.godown_id)
          : item.godown?.id != null
            ? String(item.godown.id)
            : undefined,
      godownName:
        (item.godown?.name ?? item.godown_name ?? '').trim() || undefined,
      chamberId:
        item.godown_chamber_id != null
          ? String(item.godown_chamber_id)
          : item.chamber_id != null
            ? String(item.chamber_id)
            : item.chamber?.id != null
              ? String(item.chamber.id)
              : undefined,
      chamberName:
        (
          item.chamber?.name ??
          item.godown_chamber?.name ??
          item.chamber_name ??
          ''
        ).trim() || undefined,
      stackNumber:
        (
          item.stack?.stack_no ??
          item.godown_stack?.stack_no ??
          item.stack_no ??
          item.stack_number ??
          ''
        ).trim() || undefined,
      commodity: (
        item.product?.name ??
        item.product_name ??
        item.commodity ??
        '—'
      ).trim(),
      productId:
        item.product_id != null
          ? String(item.product_id)
          : item.product?.id != null
            ? String(item.product.id)
            : undefined,
      productName:
        (item.product?.name ?? item.product_name ?? '').trim() || undefined,
      adjustmentType,
      packagingUom: (
        (item.uom?.name ?? item.uom_name ?? item.packaging_uom ?? 'Bag').trim() ||
        'Bag'
      ) as PackagingUom,
      quantity: units,
      totalWeightMt: weightQtl,
      averageWeightKg: avgWeight,
      reason: (item.reason ?? '—').toString(),
      adjustmentDate: (item.adjustment_date ?? item.date ?? item.created_at ?? '')
        .toString()
        .slice(0, 10),
      submittedAt: this.formatTimestamp(item.submitted_at ?? item.created_at),
      makerId: makerIdRaw != null ? Number(makerIdRaw) : null,
      makerRole: (item.maker_role ??
        item.maker?.role ??
        'Operations Executive (Maker)') as StockAdjustmentRecord['makerRole'],
      makerName: String(makerName || '—'),
      status: (item.status ?? 'Pending Approval') as StockAdjustmentRecord['status'],
      checkerRole: item.checker_role ?? item.checker?.role ?? undefined,
      checkerName: checkerName ? String(checkerName) : undefined,
      reviewedAt: this.formatTimestamp(
        item.reviewed_at ?? item.approved_at ?? item.rejected_at ?? item.decided_at,
      ),
      rejectionReason:
        (item.rejection_reason ?? '').trim() || undefined,
      isMovementLedger: false,
    };
  }

  private mapAdjustmentMovementToViewRecord(
    m: StockMovementApiItem,
  ): StockAdjustmentViewRecord {
    const mappedMov = this.mapMovementItem(m);
    const isDecrease =
      mappedMov.movementDirection === 'Stock Out' ||
      (m.adjustment_type ?? '').toString().toLowerCase() === 'decrease';

    const stockAdjustmentId =
      m.stock_adjustment_id ??
      m.adjustment_id ??
      m.source_id ??
      m.reference_id ??
      null;

    return {
      id: String(m.id ?? mappedMov.movementNo),
      stockAdjustmentId,
      isMovementLedger: true,
      adjNo:
        m.adj_no ??
        m.stock_adjustment_no ??
        (mappedMov.sourceRef !== '—' ? mappedMov.sourceRef : mappedMov.movementNo),
      partyName: mappedMov.partyName,
      clientFirm: mappedMov.clientFirm,
      warehouseId: String(m.warehouse_id ?? m.warehouse?.id ?? ''),
      warehouseName: mappedMov.warehouseName,
      isActiveWarehouse:
        m.warehouse?.is_active !== undefined
          ? Boolean(m.warehouse.is_active)
          : true,
      godownName: mappedMov.godownName,
      chamberName: mappedMov.chamberName,
      stackNumber: mappedMov.stackNumber,
      commodity: mappedMov.commodity,
      productId:
        m.product_id != null
          ? String(m.product_id)
          : m.product?.id != null
            ? String(m.product.id)
            : undefined,
      adjustmentType: isDecrease ? 'Decrease' : 'Increase',
      packagingUom: mappedMov.packagingUom,
      quantity: mappedMov.quantity,
      totalWeightMt: mappedMov.totalWeightMt,
      averageWeightKg: mappedMov.averageWeightKg,
      reason:
        (m.reason ?? m.remarks ?? m.notes ?? mappedMov.makerCheckerDetails ?? '—').toString(),
      adjustmentDate: mappedMov.movementDate,
      submittedAt: mappedMov.recordedAt,
      makerRole: 'Operations Executive (Maker)',
      makerName: mappedMov.recordedBy,
      status: (m.status ?? 'Approved') as StockAdjustmentRecord['status'],
      checkerName: m.checker_name ?? m.approved_by_name ?? undefined,
      checkerRole: m.checker_role ?? undefined,
      reviewedAt: mappedMov.recordedAt,
    };
  }

  loadStockAdjustments(): void {
    this.isAdjLoading = true;
    const perPage =
      this.adjTableSize === 'all' ? 100 : Number(this.adjTableSize);
    this.adjPageSize = perPage;

    const request$ =
      this.adjSubView === 'pending'
        ? this.inventoryService.getStockAdjustments({
            status: 'Pending Approval',
            search: this.appliedAdjSearchTerm || undefined,
            warehouse_id:
              this.adjWarehouseFilter !== 'All'
                ? this.adjWarehouseFilter
                : undefined,
            party_id:
              this.adjPartyFilter !== 'All' ? this.adjPartyFilter : undefined,
            firm_id:
              this.adjFirmFilter !== 'All' ? this.adjFirmFilter : undefined,
            page: this.adjPage,
            per_page: perPage,
          })
        : this.inventoryService.getStockMovements({
            movement_type: 'Stock Adjustment',
            search: this.appliedAdjSearchTerm || undefined,
            warehouse_id:
              this.adjWarehouseFilter !== 'All'
                ? this.adjWarehouseFilter
                : undefined,
            party_id:
              this.adjPartyFilter !== 'All' ? this.adjPartyFilter : undefined,
            firm_id:
              this.adjFirmFilter !== 'All' ? this.adjFirmFilter : undefined,
            page: this.adjPage,
            per_page: perPage,
          });

    request$
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isAdjLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          const mapped =
            this.adjSubView === 'pending'
              ? this.extractArrayFromResponse<StockAdjustmentApiItem>(res, [
                  'adjustments',
                  'stock_adjustments',
                  'movements',
                ]).map((item) => this.mapStockAdjustmentItem(item))
              : this.extractArrayFromResponse<StockMovementApiItem>(res, [
                  'adjustments',
                  'stock_adjustments',
                  'movements',
                ]).map((item) => this.mapAdjustmentMovementToViewRecord(item));

          this.stockAdjustments = mapped;
          this.filteredAdjustments = mapped;

          const dataObj = (res?.data ?? {}) as Record<string, unknown>;
          const pagination = (
            dataObj['pagination'] ?? res?.['meta'] ?? dataObj['meta'] ?? null
          ) as { total?: number; current_page?: number; per_page?: number } | null;
          this.totalAdjustments = Number(
            pagination?.total ?? res?.['total'] ?? mapped.length,
          );
          this.adjPage = Number(pagination?.current_page ?? this.adjPage);
          this.adjPageSize = Number(pagination?.per_page ?? perPage);

          if (this.adjSubView === 'pending') {
            this.pendingAdjustmentsCount = this.totalAdjustments;
          }
          this.isAdjLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.stockAdjustments = [];
          this.filteredAdjustments = [];
          this.totalAdjustments = 0;
          this.isAdjLoading = false;
          this.cdr.detectChanges();
        },
      });
  }

  // ── Tab 1: Current Stock Helpers & Filtering (UC-INV-01) ──
  stockPageSize: number = 10;
  totalCommoditiesCount: number = 0;
  totalStockWeightMt: number = 0;
  totalUnitsByUomSummary: string = '0 Units';
  zeroStockCount: number = 0;

  groupInventoryByCommodity(): void {
    const map = new Map<string, CommodityGroupedRecord>();

    for (const item of this.filteredInventory) {
      const commKey = (item.commodity || 'Unknown').trim();
      let group = map.get(commKey);
      if (!group) {
        group = {
          commodity: commKey,
          productIds: [],
          productNames: [],
          parties: [],
          warehouses: [],
          locationsDisplay: [],
          packagingUoms: [],
          totalAvailableUnits: 0,
          totalAvailableWeightMt: 0,
          stockStatus: 'Zero Stock',
          lots: [],
          rawRecords: [],
        };
        map.set(commKey, group);
      }

      if (item.productId && !group.productIds.includes(item.productId)) {
        group.productIds.push(item.productId);
      }

      if (item.productName && !group.productNames.includes(item.productName)) {
        group.productNames.push(item.productName);
      }

      const party = (item.partyName || item.clientFirm || '').trim();
      if (party && !group.parties.includes(party)) {
        group.parties.push(party);
      }

      if (
        item.warehouseName &&
        !group.warehouses.includes(item.warehouseName)
      ) {
        group.warehouses.push(item.warehouseName);
      }

      let loc = item.warehouseName;
      const subLocs = [
        item.godownName,
        item.chamberName,
        item.stackNumber,
      ].filter(Boolean);
      if (subLocs.length > 0) {
        loc += ` (${subLocs.join(', ')})`;
      }
      if (!group.locationsDisplay.includes(loc)) {
        group.locationsDisplay.push(loc);
      }

      const uomDisplay = this.getPackagingDisplay(item.packagingUom);
      if (uomDisplay && !group.packagingUoms.includes(uomDisplay)) {
        group.packagingUoms.push(uomDisplay);
      }

      group.totalAvailableUnits += item.availableUnits || 0;
      group.totalAvailableWeightMt = Number(
        (group.totalAvailableWeightMt + (item.availableWeightMt || 0)).toFixed(
          3,
        ),
      );

      group.lots.push({
        warehouseId: item.warehouseId,
        warehouseName: item.warehouseName,
        isActiveWarehouse: item.isActiveWarehouse,
        godownName: item.godownName,
        chamberName: item.chamberName,
        stackNumber: item.stackNumber,
        partyName: party,
        packagingUom: item.packagingUom,
        availableUnits: item.availableUnits,
        availableWeightMt: item.availableWeightMt,
        rawRecord: item,
      });

      group.rawRecords.push(item);
    }

    map.forEach((g) => {
      g.stockStatus =
        g.totalAvailableWeightMt > 0 ? 'Available Stock' : 'Zero Stock';
    });

    this.filteredCommodities = Array.from(map.values()).sort((a, b) =>
      a.commodity.localeCompare(b.commodity),
    );
  }

  updateStockKpis(): void {
    this.groupInventoryByCommodity();

    this.stockPageSize =
      this.stockTableSize === 'all'
        ? Math.max(this.filteredCommodities.length, 1)
        : this.stockTableSize;

    const unique = new Set(
      this.filteredInventory.map((i) => i.commodity.trim().toLowerCase()),
    );
    this.totalCommoditiesCount = unique.size;

    this.totalStockWeightMt = Number(
      this.filteredInventory
        .reduce((sum, item) => sum + item.availableWeightMt, 0)
        .toFixed(2),
    );

    const uomMap = new Map<string, number>();
    for (const item of this.filteredInventory) {
      if (item.availableUnits > 0) {
        const uom = item.packagingUom || 'Units';
        uomMap.set(uom, (uomMap.get(uom) || 0) + item.availableUnits);
      }
    }
    if (uomMap.size === 0) {
      this.totalUnitsByUomSummary = '0 Units';
    } else {
      const parts: string[] = [];
      uomMap.forEach((qty, uom) => {
        parts.push(`${qty.toLocaleString()} ${uom}${qty > 1 ? 's' : ''}`);
      });
      this.totalUnitsByUomSummary = parts.join(' • ');
    }

    this.zeroStockCount = this.filteredInventory.filter(
      (i) => i.availableWeightMt <= 0,
    ).length;
  }

  onStockTableSizeChange(): void {
    this.stockPage = 1;
    this.updateStockKpis();
  }

  onStockFilterSelect(
    field: 'stockCommodityFilter' | 'stockPartyFilter',
    value: string | number | null | undefined,
  ): void {
    if (field === 'stockCommodityFilter') {
      this.stockCommodityFilter = value ? String(value) : 'All';
    } else {
      this.stockPartyFilter = value ?? 'All';
    }
    this.onStockSearch();
  }

  onStockSearch(): void {
    this.appliedStockSearchTerm = (this.stockSearchTerm || '')
      .trim()
      .toLowerCase();
    this.stockPage = 1;
    this.showStockReset =
      !!this.appliedStockSearchTerm ||
      this.stockWarehouseFilter !== 'All' ||
      this.stockCommodityFilter !== 'All' ||
      this.stockUomFilter !== 'All' ||
      this.stockAvailabilityFilter !== 'All' ||
      this.stockPartyFilter !== 'All' ||
      (this.isChecker && this.stockFirmFilter !== 'All');
    this.loadCurrentStock();
  }

  resetStockFilters(): void {
    this.stockSearchTerm = '';
    this.appliedStockSearchTerm = '';
    this.stockWarehouseFilter = 'All';
    this.stockCommodityFilter = 'All';
    this.stockUomFilter = 'All';
    this.stockAvailabilityFilter = 'All';
    this.stockPartyFilter = 'All';
    this.stockFirmFilter = 'All';
    this.showStockReset = false;
    this.stockPage = 1;
    this.loadCurrentStock();
  }

  applyStockFilters(): void {
    this.filteredInventory = this.inventoryList.filter((item) => {
      // Commodity filter
      if (
        this.stockCommodityFilter !== 'All' &&
        item.commodity !== this.stockCommodityFilter
      ) {
        return false;
      }

      // UOM filter
      if (
        this.stockUomFilter !== 'All' &&
        item.packagingUom !== this.stockUomFilter
      ) {
        return false;
      }

      // Availability filter
      const isZero = item.availableWeightMt <= 0;
      if (this.stockAvailabilityFilter === 'Available Stock' && isZero) {
        return false;
      }
      if (this.stockAvailabilityFilter === 'Zero Stock' && !isZero) {
        return false;
      }

      return true;
    });
    this.updateStockKpis();
  }

  // ── Tab 2: Stock Adjustments Helpers & Workflow (UC-INV-04 & UC-INV-05) ──
  pendingAdjustmentsCount: number = 0;
  adjPageSize: number = 10;

  onAdjTableSizeChange(): void {
    this.adjPage = 1;
    this.loadStockAdjustments();
  }

  onAdjPageChange(page: number): void {
    this.adjPage = page;
    this.loadStockAdjustments();
  }

  setAdjSubView(view: 'pending' | 'history'): void {
    this.adjSubView = view;
    this.adjPage = 1;
    this.loadStockAdjustments();
  }

  onAdjPartyFilterChange(value: string | number | null | undefined): void {
    this.adjPartyFilter = value ?? 'All';
    this.onAdjSearch();
  }

  onAdjSearch(): void {
    this.appliedAdjSearchTerm = (this.adjSearchTerm || '').trim().toLowerCase();
    this.adjPage = 1;
    this.showAdjReset =
      !!this.appliedAdjSearchTerm ||
      this.adjWarehouseFilter !== 'All' ||
      this.adjPartyFilter !== 'All' ||
      (this.isChecker && this.adjFirmFilter !== 'All');
    this.loadStockAdjustments();
  }

  resetAdjFilters(): void {
    this.adjSearchTerm = '';
    this.appliedAdjSearchTerm = '';
    this.adjWarehouseFilter = 'All';
    this.adjPartyFilter = 'All';
    this.adjFirmFilter = 'All';
    this.showAdjReset = false;
    this.adjPage = 1;
    this.loadStockAdjustments();
  }

  onCreateAdjPartyChange(partyId: number | string | null | undefined): void {
    this.createAdjForm.partyId = partyId ?? null;
    this.loadWarehousesForParty(this.createAdjForm.partyId, false);
    this.onCreateAdjFieldChange();
  }

  private loadWarehousesForParty(
    partyId: number | string | null | undefined,
    preserveSelection: boolean = false,
  ): void {
    if (!preserveSelection) {
      this.createAdjForm.warehouseId = '';
      this.createAdjForm.godownId = '';
      this.createAdjForm.chamberId = '';
      this.createAdjForm.stackId = null;
      this.createAdjForm.stackNumber = '';
      this.availableGodowns = [];
      this.availableChambers = [];
      this.availableStacks = [];
    }

    if (!partyId) {
      this.availableWarehouses = [];
      this.isModalWarehousesLoading = false;
      return;
    }

    const pidNum = Number(partyId);
    this.availableWarehouses = this.lookupWarehouses
      .filter((w) => w.partyId === pidNum)
      .map((w) => ({
        id: String(w.id),
        name: w.name,
        isActive: w.isActive,
      }));

    this.isModalWarehousesLoading = true;
    this.mastersService
      .getWarehouses({
        party_id: pidNum,
        status: 'active',
        per_page: 200,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isModalWarehousesLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res) => {
          // Guard against stale async response if user changed party meanwhile
          if (Number(this.createAdjForm.partyId) !== pidNum) return;

          const rawList = this.extractArrayFromResponse<WarehouseApiItem>(res, ['warehouses']);
          this.availableWarehouses = rawList
            .filter((w) => w.is_active !== false)
            .map((w) => ({
              id: String(w.id),
              name: String(w.name || '').trim(),
              isActive: w.is_active !== false,
            }));

          if (
            this.createAdjForm.warehouseId &&
            !this.availableWarehouses.some(
              (w) => w.id === String(this.createAdjForm.warehouseId),
            )
          ) {
            this.onWarehouseChange();
          }

          this.isModalWarehousesLoading = false;
          this.updateAdjCalculations();
          this.cdr.detectChanges();
        },
        error: () => {
          this.isModalWarehousesLoading = false;
          this.cdr.detectChanges();
        },
      });
  }

  // 4-Level Location cascade handlers
  onWarehouseChange(): void {
    const whId = String(this.createAdjForm.warehouseId || '');
    this.availableGodowns = this.godowns.filter((g) => g.warehouseId === whId);
    this.createAdjForm.godownId = '';
    this.availableChambers = [];
    this.createAdjForm.chamberId = '';
    this.availableStacks = [];
    this.createAdjForm.stackId = null;
    this.createAdjForm.stackNumber = '';
  }

  onGodownChange(): void {
    const gdId = String(this.createAdjForm.godownId || '');
    const gd = this.availableGodowns.find((g) => g.id === gdId);
    this.availableChambers = gd?.chambers || [];
    this.createAdjForm.chamberId = '';
    this.availableStacks = [];
    this.createAdjForm.stackId = null;
    this.createAdjForm.stackNumber = '';
  }

  onChamberChange(): void {
    const chId = String(this.createAdjForm.chamberId || '');
    const ch = this.availableChambers.find((c) => c.id === chId);
    this.availableStacks =
      this.chamberStacksMap[chId] ||
      (ch?.stackNumbers || []).map((sn) => ({ id: null, stackNo: sn }));
    this.createAdjForm.stackId = null;
    this.createAdjForm.stackNumber = '';
  }

  onStackChange(selectedValue: number | string | null): void {
    if (selectedValue === null || selectedValue === '' || selectedValue === undefined) {
      this.createAdjForm.stackId = null;
      this.createAdjForm.stackNumber = '';
      return;
    }
    const matched = this.availableStacks.find(
      (s) =>
        (s.id !== null && String(s.id) === String(selectedValue)) ||
        s.stackNo === String(selectedValue),
    );
    this.createAdjForm.stackId = matched?.id ?? null;
    this.createAdjForm.stackNumber = matched?.stackNo ?? String(selectedValue);
  }

  // Commodity View Detail Modal (Aggregated Stock & History)
  openCommodityDetailModal(group: CommodityGroupedRecord): void {
    this.selectedCommodityGroup = group;
    this.commodityModalTab = 'warehouses';

    // Calculate Party Shares
    const partyMap = new Map<
      string,
      { warehouses: Set<string>; units: number; weight: number }
    >();
    for (const lot of group.lots) {
      const p = lot.partyName || 'Unknown Party';
      let entry = partyMap.get(p);
      if (!entry) {
        entry = { warehouses: new Set<string>(), units: 0, weight: 0 };
        partyMap.set(p, entry);
      }
      entry.warehouses.add(lot.warehouseName);
      entry.units += lot.availableUnits;
      entry.weight = Number((entry.weight + lot.availableWeightMt).toFixed(3));
    }

    const totalWeight = group.totalAvailableWeightMt || 1;
    this.selectedCommodityParties = Array.from(partyMap.entries())
      .map(([partyName, data]) => ({
        partyName,
        warehouses: Array.from(data.warehouses),
        totalUnits: data.units,
        totalWeightMt: data.weight,
        percentage:
          group.totalAvailableWeightMt > 0
            ? Number(((data.weight / totalWeight) * 100).toFixed(1))
            : 0,
      }))
      .sort((a, b) => b.totalWeightMt - a.totalWeightMt);

    // Get movement history for this commodity via live API
    this.selectedCommodityMovements = [];
    this.showCommodityModal = true;

    const productIds = (group.productIds || []).filter(Boolean);
    if (productIds.length > 0) {
      this.isCommodityMovLoading = true;
      const requests = productIds.map((pid) =>
        this.inventoryService
          .getStockMovements({ product_id: pid, per_page: 100 })
          .pipe(catchError(() => of(null))),
      );
      forkJoin(requests)
        .pipe(
          takeUntilDestroyed(this.destroyRef),
          finalize(() => {
            this.isCommodityMovLoading = false;
            this.cdr.detectChanges();
          }),
        )
        .subscribe((responses) => {
          const seenIds = new Set<string>();
          const combined: StockMovementRecord[] = [];
          for (const res of responses) {
            if (!res) continue;
            const rawItems = this.extractArrayFromResponse(res, ['movements']);
            for (const raw of rawItems) {
              const mapped = this.mapMovementItem(raw);
              if (!seenIds.has(mapped.id)) {
                seenIds.add(mapped.id);
                combined.push(mapped);
              }
            }
          }
          this.selectedCommodityMovements = combined.sort((a, b) =>
            (b.movementDate || '').localeCompare(a.movementDate || ''),
          );
          this.isCommodityMovLoading = false;
          this.cdr.detectChanges();
        });
    } else {
      const commLower = group.commodity.trim().toLowerCase();
      this.selectedCommodityMovements = this.stockMovements
        .filter((m) => (m.commodity || '').trim().toLowerCase() === commLower)
        .sort((a, b) =>
          (b.movementDate || '').localeCompare(a.movementDate || ''),
        );
    }
  }

  closeCommodityDetailModal(): void {
    this.showCommodityModal = false;
    this.selectedCommodityGroup = null;
    this.selectedCommodityParties = [];
    this.selectedCommodityMovements = [];
  }

  adjustLotFromModal(lot: CommodityWarehouseLot): void {
    this.closeCommodityDetailModal();
    this.openCreateAdjModal(lot.rawRecord);
  }

  adjustCommodityFromModal(): void {
    if (
      this.selectedCommodityGroup &&
      this.selectedCommodityGroup.rawRecords.length > 0
    ) {
      const raw = this.selectedCommodityGroup.rawRecords[0];
      this.closeCommodityDetailModal();
      this.openCreateAdjModal(raw);
    }
  }

  private getLocalTodayDate(): string {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  // Create Adjustment Modal (UC-INV-04)
  openCreateAdjModal(preset?: InventoryRecord): void {
    this.createAdjError = '';
    this.createAdjSubmitted = false;
    this.createAdjErrors = {};
    this.todayDate = this.getLocalTodayDate();

    if (!preset) {
      this.createAdjForm = {
        firmId: null,
        partyId: null,
        clientFirm: '',
        partyName: '',
        warehouseId: '',
        godownId: '',
        chamberId: '',
        stackId: null,
        stackNumber: '',
        commodity: '',
        productId: null,
        uomId: '',
        adjustmentType: 'Increase',
        packagingUom: 'Bag',
        quantity: null,
        totalWeightMt: null,
        reason: '',
        adjustmentDate: this.todayDate,
      };
      this.availableWarehouses = [];
      this.isModalWarehousesLoading = false;
      this.availableGodowns = [];
      this.availableChambers = [];
      this.availableStacks = [];
      this.liveSelectedStock = undefined;
      this.computedAverageWeightKg = 0;
      this.showCreateAdjModal = true;
      return;
    }

    const matchedParty = this.lookupParties.find(
      (p) =>
        p.name.toLowerCase() ===
        (preset.partyName || preset.clientFirm || '').trim().toLowerCase(),
    );
    const defaultPartyId = matchedParty?.id ?? null;
    const defaultPartyName =
      matchedParty?.name ?? preset.partyName ?? preset.clientFirm ?? '';

    const matchedFirm = preset.clientFirm
      ? this.lookupFirms.find(
          (f) => f.name.toLowerCase() === preset.clientFirm.trim().toLowerCase(),
        )
      : undefined;
    const defaultFirmId = matchedFirm?.id ?? null;

    const defaultWhId = preset.warehouseId ? String(preset.warehouseId) : '';

    const matchedProduct = preset.productId
      ? this.lookupProducts.find((p) => String(p.id) === String(preset.productId))
      : preset.commodity
        ? this.lookupProducts.find(
            (p) => p.name.toLowerCase() === preset.commodity.trim().toLowerCase(),
          )
        : undefined;
    const defaultProductId = matchedProduct?.id ?? null;
    const defaultComm = matchedProduct?.name ?? preset.commodity ?? '';

    const matchedUom = preset.packagingUom
      ? this.packagingUomRecords.find(
          (u) => u.name.toLowerCase() === preset.packagingUom.trim().toLowerCase(),
        )
      : undefined;
    const defaultUomId = matchedUom ? Number(matchedUom.id) || '' : '';
    const defaultUom = (matchedUom?.name || preset.packagingUom || 'Bag') as PackagingUom;

    this.createAdjForm = {
      firmId: defaultFirmId,
      partyId: defaultPartyId,
      clientFirm: defaultPartyName,
      partyName: defaultPartyName,
      warehouseId: defaultWhId,
      godownId: preset.godownId ? String(preset.godownId) : '',
      chamberId: preset.chamberId ? String(preset.chamberId) : '',
      stackId: null,
      stackNumber: preset.stackNumber || '',
      commodity: defaultComm,
      productId: defaultProductId,
      uomId: defaultUomId,
      adjustmentType: 'Increase',
      packagingUom: defaultUom,
      quantity: null,
      totalWeightMt: null,
      reason: '',
      adjustmentDate: this.todayDate,
    };

    const whIdStr = String(defaultWhId || '');
    this.availableGodowns = whIdStr
      ? this.godowns.filter((g) => g.warehouseId === whIdStr)
      : [];
    this.availableChambers = [];
    this.availableStacks = [];

    if (this.createAdjForm.godownId) {
      const gd = this.availableGodowns.find(
        (g) => g.id === String(this.createAdjForm.godownId),
      );
      this.availableChambers = gd?.chambers || [];
      if (this.createAdjForm.chamberId) {
        const chIdStr = String(this.createAdjForm.chamberId);
        const ch = this.availableChambers.find((c) => c.id === chIdStr);
        this.availableStacks =
          this.chamberStacksMap[chIdStr] ||
          (ch?.stackNumbers || []).map((sn) => ({ id: null, stackNo: sn }));
        if (this.createAdjForm.stackNumber) {
          const st = this.availableStacks.find(
            (s) => s.stackNo === this.createAdjForm.stackNumber,
          );
          this.createAdjForm.stackId = st?.id ?? null;
        }
      }
    }

    this.loadWarehousesForParty(defaultPartyId, true);
    this.updateAdjCalculations();
    this.showCreateAdjModal = true;
  }

  closeCreateAdjModal(): void {
    this.showCreateAdjModal = false;
    this.createAdjError = '';
    this.createAdjSubmitted = false;
    this.createAdjErrors = {};
  }

  onCreateAdjFieldChange(): void {
    this.createAdjError = '';
    this.updateAdjCalculations();
    if (this.createAdjSubmitted) {
      this.validateCreateAdjForm(false);
    }
  }

  private validateCreateAdjForm(showBanner: boolean = true): boolean {
    const form = this.createAdjForm;
    const errors: typeof this.createAdjErrors = {};

    if (!form.partyId) {
      errors.partyId = 'Party selection is mandatory.';
    }
    if (!form.productId) {
      errors.productId = 'Commodity selection is mandatory.';
    }
    if (!form.warehouseId) {
      errors.warehouseId = 'Warehouse selection is mandatory.';
    }

    const adjDate = (form.adjustmentDate || '').trim();
    if (!adjDate) {
      errors.adjustmentDate = 'Adjustment date is mandatory.';
    } else if (!/^\d{4}-\d{2}-\d{2}$/.test(adjDate)) {
      errors.adjustmentDate = 'Enter a valid adjustment date.';
    } else if (adjDate > this.todayDate) {
      errors.adjustmentDate = 'Adjustment date cannot be in the future.';
    }

    if (!form.uomId) {
      errors.uomId = 'Packaging UOM selection is mandatory.';
    }

    const rawWt = form.totalWeightMt;
    const weightQtl = Number(rawWt);
    if (rawWt === null || rawWt === undefined || String(rawWt).trim() === '') {
      errors.totalWeightMt = 'Quantity (QTL) is required.';
    } else if (!Number.isFinite(weightQtl) || weightQtl <= 0) {
      errors.totalWeightMt = 'Quantity (QTL) must be greater than zero.';
    } else if (weightQtl > 1000000) {
      errors.totalWeightMt = 'Quantity (QTL) cannot exceed 1,000,000 QTL.';
    } else if (
      form.adjustmentType === 'Decrease' &&
      this.liveSelectedStock &&
      weightQtl > this.liveSelectedStock.availableWeightMt
    ) {
      errors.totalWeightMt = `Requested quantity (${weightQtl} QTL) exceeds available stock (${this.liveSelectedStock.availableWeightMt} QTL).`;
    }

    const reason = (form.reason || '').trim();
    if (!reason) {
      errors.reason = 'Reason for stock adjustment is mandatory.';
    } else if (reason.length < 3) {
      errors.reason = 'Reason must be at least 3 characters.';
    } else if (reason.length > 500) {
      errors.reason = 'Reason cannot exceed 500 characters.';
    } else if (/[<>]/.test(reason)) {
      errors.reason = 'Reason cannot contain < or > characters.';
    }

    this.createAdjErrors = errors;
    const firstError = Object.values(errors).find(Boolean) || '';
    if (showBanner) {
      this.createAdjError = firstError;
    }
    return Object.keys(errors).length === 0;
  }

  liveSelectedStock: InventoryRecord | undefined = undefined;
  computedAverageWeightKg: number = 0;

  private getUomKg(uom?: PackagingUomRecord): number {
    if (uom?.bagQuantity && uom.bagQuantity > 0) {
      return String(uom.unit || '').toLowerCase() === 'qtl'
        ? uom.bagQuantity * 100
        : uom.bagQuantity;
    }
    const match = (uom?.name || '').match(/(\d+(?:\.\d+)?)/);
    if (match) {
      const parsed = Number(match[1]);
      if (parsed > 0) return parsed;
    }
    return 50;
  }

  updateAdjCalculations(): void {
    const form = this.createAdjForm;
    const selectedParty = this.lookupParties.find(
      (p) => String(p.id) === String(form.partyId),
    );
    const selectedWarehouse = this.lookupWarehouses.find(
      (w) => String(w.id) === String(form.warehouseId),
    );
    const selectedProduct = this.lookupProducts.find(
      (p) => String(p.id) === String(form.productId),
    );
    const selectedUom = this.packagingUomRecords.find(
      (u) => String(u.id) === String(form.uomId),
    );

    if (selectedParty) {
      form.partyName = selectedParty.name;
      form.clientFirm = selectedParty.name;
    }
    if (selectedProduct) {
      form.commodity = selectedProduct.name;
    }
    if (selectedUom) {
      form.packagingUom = selectedUom.name as PackagingUom;
    }

    const whIdStr = String(form.warehouseId || '');
    const prodIdStr = String(form.productId || '');
    if (!form.partyId || !whIdStr || !prodIdStr) {
      this.liveSelectedStock = undefined;
    } else {
      const partyLower = (selectedParty?.name || '').toLowerCase();
      const whNameLower = (selectedWarehouse?.name || '').toLowerCase();
      const prodNameLower = (selectedProduct?.name || '').toLowerCase();
      this.liveSelectedStock = this.inventoryList.find(
        (i) =>
          (i.warehouseId === whIdStr ||
            (whNameLower && i.warehouseName.toLowerCase() === whNameLower)) &&
          (i.productId === prodIdStr ||
            (prodNameLower && i.commodity.toLowerCase() === prodNameLower)) &&
          (!partyLower ||
            !i.partyName ||
            i.partyName.toLowerCase() === partyLower ||
            i.clientFirm.toLowerCase() === partyLower) &&
          (!form.godownId ||
            !i.godownId ||
            i.godownId === String(form.godownId)) &&
          (!form.chamberId ||
            !i.chamberId ||
            i.chamberId === String(form.chamberId)),
      );
    }

    const wt = Number(form.totalWeightMt);
    const bagKg = this.getUomKg(selectedUom);
    const qty = wt > 0 ? Math.max(1, Math.round((wt * 100) / bagKg)) : 0;
    form.quantity = qty > 0 ? qty : null;
    if (!qty || qty <= 0 || !wt || wt <= 0) {
      this.computedAverageWeightKg = 0;
    } else {
      this.computedAverageWeightKg = Number(((wt * 100) / qty).toFixed(2));
    }
  }

  submitCreateAdjustment(): void {
    this.createAdjSubmitted = true;
    this.createAdjError = '';
    this.updateAdjCalculations();

    if (!this.validateCreateAdjForm(true)) {
      return;
    }

    const form = this.createAdjForm;
    const weightQtl = Number(form.totalWeightMt);
    const selectedUom = this.packagingUomRecords.find(
      (u) => String(u.id) === String(form.uomId),
    );
    const bagKg = this.getUomKg(selectedUom);
    const units = Math.max(1, Math.round((weightQtl * 100) / bagKg));

    this.isCreateAdjSubmitting = true;
    this.inventoryService
      .createStockAdjustment({
        firm_id: form.firmId ? Number(form.firmId) : undefined,
        party_id: Number(form.partyId),
        warehouse_id: Number(form.warehouseId),
        godown_id: form.godownId ? Number(form.godownId) : null,
        godown_chamber_id: form.chamberId ? Number(form.chamberId) : null,
        godown_stack_id: form.stackId ? Number(form.stackId) : null,
        product_id: Number(form.productId),
        uom_id: Number(form.uomId),
        adjustment_type: form.adjustmentType,
        units,
        weight_qtl: weightQtl,
        reason: form.reason.trim(),
        adjustment_date: form.adjustmentDate,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isCreateAdjSubmitting = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.notification.show(
            res?.message || 'Stock adjustment request submitted.',
            'success',
            3500,
          );
          this.closeCreateAdjModal();
          this.activeTab = 'current-stock';
          this.adjSubView = 'pending';
          this.adjPage = 1;
          this.loadStockAdjustments();
        },
        error: (err: { validationErrors?: Record<string, string[] | string>; message?: string; error?: { message?: string } }) => {
          const valErrors = err?.validationErrors;
          if (valErrors && typeof valErrors === 'object') {
            const fieldMap: Record<string, keyof typeof this.createAdjErrors> = {
              party_id: 'partyId',
              product_id: 'productId',
              firm_id: 'firmId',
              warehouse_id: 'warehouseId',
              godown_id: 'godownId',
              godown_chamber_id: 'chamberId',
              godown_stack_id: 'stackId',
              adjustment_date: 'adjustmentDate',
              uom_id: 'uomId',
              weight_qtl: 'totalWeightMt',
              units: 'totalWeightMt',
              reason: 'reason',
            };
            const mapped: typeof this.createAdjErrors = {};
            for (const [apiKey, msgs] of Object.entries(valErrors)) {
              const targetKey = fieldMap[apiKey];
              const msg = Array.isArray(msgs) ? msgs[0] : String(msgs || '');
              if (targetKey && msg) {
                mapped[targetKey] = msg;
              }
            }
            if (Object.keys(mapped).length > 0) {
              this.createAdjErrors = { ...this.createAdjErrors, ...mapped };
            }
          }
          this.createAdjError =
            err?.message ||
            err?.error?.message ||
            'Failed to submit stock adjustment.';
        },
      });
  }

  isSelfSubmittedAdjustment(adj: StockAdjustmentViewRecord | null): boolean {
    if (!adj) return false;
    if (this.currentUserId && adj.makerId) {
      return Number(this.currentUserId) === Number(adj.makerId);
    }
    return (
      Boolean(this.currentActorName) &&
      this.currentActorName.trim().toLowerCase() ===
        (adj.makerName || '').trim().toLowerCase()
    );
  }

  // Review / Decision Modal (UC-INV-05)
  openReviewAdjModal(adj: StockAdjustmentViewRecord): void {
    this.selectedAdj = adj;
    this.reviewError = '';
    this.isRejecting = false;
    this.rejectionReasonInput = '';
    this.rejectionReasonError = '';
    this.showReviewAdjModal = true;

    const detailId = adj.isMovementLedger
      ? adj.stockAdjustmentId
      : adj.id;
    if (!detailId) return;

    this.isReviewDetailLoading = true;
    this.inventoryService
      .getStockAdjustmentById(detailId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isReviewDetailLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          const resData = res?.data as { adjustment?: StockAdjustmentApiItem } | StockAdjustmentApiItem | undefined;
          const item = (resData && !Array.isArray(resData) && 'adjustment' in resData ? resData.adjustment : resData) ?? null;
          if (item && typeof item === 'object' && !Array.isArray(item)) {
            this.selectedAdj = this.mapStockAdjustmentItem(item as StockAdjustmentApiItem);
          }
        },
        error: () => {
          // Keep existing summary fields if detail call fails
        },
      });
  }

  closeReviewAdjModal(): void {
    this.showReviewAdjModal = false;
    this.selectedAdj = null;
    this.reviewError = '';
    this.isRejecting = false;
    this.rejectionReasonInput = '';
    this.rejectionReasonError = '';
  }

  approveAdjustment(adj: StockAdjustmentViewRecord): void {
    if (this.isReviewSubmitting) return;
    this.reviewError = '';
    this.isReviewSubmitting = true;

    this.inventoryService
      .approveStockAdjustment(adj.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isReviewSubmitting = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.notification.show(
            res?.message || 'Stock adjustment approved and inventory updated.',
            'success',
            3500,
          );
          this.closeReviewAdjModal();
          this.loadStockAdjustments();
          this.loadCurrentStock();
          this.loadStockMovements();
        },
        error: (err: { message?: string; error?: { message?: string } }) => {
          const msg =
            err?.message ||
            err?.error?.message ||
            'Failed to approve stock adjustment.';
          this.reviewError = msg;
        },
      });
  }

  startRejectFlow(): void {
    this.isRejecting = true;
    this.reviewError = '';
    this.rejectionReasonError = '';
  }

  cancelRejectFlow(): void {
    this.isRejecting = false;
    this.rejectionReasonInput = '';
    this.rejectionReasonError = '';
    this.reviewError = '';
  }

  onRejectionReasonChange(): void {
    this.rejectionReasonError = '';
    this.reviewError = '';
  }

  confirmRejectAdjustment(): void {
    if (!this.selectedAdj || this.isReviewSubmitting) return;
    this.reviewError = '';
    this.rejectionReasonError = '';
    const reason = (this.rejectionReasonInput || '').trim();
    if (!reason) {
      this.rejectionReasonError = 'Rejection reason is mandatory.';
      this.reviewError = this.rejectionReasonError;
      return;
    }
    if (reason.length < 3) {
      this.rejectionReasonError =
        'Rejection reason must be at least 3 characters.';
      this.reviewError = this.rejectionReasonError;
      return;
    }
    if (reason.length > 500) {
      this.rejectionReasonError =
        'Rejection reason cannot exceed 500 characters.';
      this.reviewError = this.rejectionReasonError;
      return;
    }
    if (/[<>]/.test(reason)) {
      this.rejectionReasonError =
        'Rejection reason cannot contain < or > characters.';
      this.reviewError = this.rejectionReasonError;
      return;
    }

    this.isReviewSubmitting = true;
    this.inventoryService
      .rejectStockAdjustment(this.selectedAdj.id, reason)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isReviewSubmitting = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.notification.show(
            res?.message || 'Stock adjustment request rejected.',
            'success',
            3500,
          );
          this.closeReviewAdjModal();
          this.loadStockAdjustments();
        },
        error: (err: { message?: string; error?: { message?: string } }) => {
          const msg =
            err?.message ||
            err?.error?.message ||
            'Failed to reject stock adjustment.';
          this.reviewError = msg;
        },
      });
  }

  // ── Tab 3: Stock Movement History (UC-INV-06) ──
  movPageSize: number = 10;
  totalStockInKpi: { unitsSummary: string; weightMt: number } = {
    unitsSummary: '0 Units',
    weightMt: 0,
  };
  totalStockOutKpi: { unitsSummary: string; weightMt: number } = {
    unitsSummary: '0 Units',
    weightMt: 0,
  };
  netStockMovementKpi: { unitsSummary: string; weightMt: number } = {
    unitsSummary: '0 Units',
    weightMt: 0,
  };

  updateMovKpis(): void {
    const inMovs = this.filteredMovements.filter(
      (m) => m.movementDirection === 'Stock In',
    );
    const inUomMap = new Map<string, number>();
    let inWeight = 0;
    for (const m of inMovs) {
      const uom = m.packagingUom || 'Units';
      inUomMap.set(uom, (inUomMap.get(uom) || 0) + m.quantity);
      inWeight += m.totalWeightMt;
    }
    const inParts: string[] = [];
    inUomMap.forEach((qty, uom) => {
      inParts.push(`${qty.toLocaleString()} ${uom}${qty > 1 ? 's' : ''}`);
    });
    this.totalStockInKpi = {
      unitsSummary: inParts.length > 0 ? inParts.join(' • ') : '0 Units',
      weightMt: Number(inWeight.toFixed(2)),
    };

    const outMovs = this.filteredMovements.filter(
      (m) => m.movementDirection === 'Stock Out',
    );
    const outUomMap = new Map<string, number>();
    let outWeight = 0;
    for (const m of outMovs) {
      const uom = m.packagingUom || 'Units';
      outUomMap.set(uom, (outUomMap.get(uom) || 0) + m.quantity);
      outWeight += m.totalWeightMt;
    }
    const outParts: string[] = [];
    outUomMap.forEach((qty, uom) => {
      outParts.push(`${qty.toLocaleString()} ${uom}${qty > 1 ? 's' : ''}`);
    });
    this.totalStockOutKpi = {
      unitsSummary: outParts.length > 0 ? outParts.join(' • ') : '0 Units',
      weightMt: Number(outWeight.toFixed(2)),
    };

    const netUomMap = new Map<string, number>();
    let netWeight = 0;
    for (const m of this.filteredMovements) {
      const sign = m.movementDirection === 'Stock In' ? 1 : -1;
      const uom = m.packagingUom || 'Units';
      netUomMap.set(uom, (netUomMap.get(uom) || 0) + sign * m.quantity);
      netWeight += sign * m.totalWeightMt;
    }
    const netParts: string[] = [];
    netUomMap.forEach((qty, uom) => {
      const prefix = qty >= 0 ? '+' : '';
      netParts.push(`${prefix}${qty.toLocaleString()} ${uom}`);
    });
    this.netStockMovementKpi = {
      unitsSummary: netParts.length > 0 ? netParts.join(' • ') : '0 Units',
      weightMt: Number(netWeight.toFixed(2)),
    };
  }

  onMovTableSizeChange(): void {
    this.movPage = 1;
    this.loadStockMovements();
  }

  onMovPageChange(page: number): void {
    this.movPage = page;
    this.loadStockMovements();
  }

  onMovPartyFilterChange(value: string | number | null | undefined): void {
    this.movPartyFilter = value ?? 'All';
    this.onMovSearch();
  }

  onMovSearch(): void {
    if (
      this.movFromDate &&
      this.movToDate &&
      this.movFromDate > this.movToDate
    ) {
      this.notification.show(
        'From Date cannot be later than To Date.',
        'error',
        3000,
      );
      return;
    }
    this.appliedMovSearchTerm = (this.movSearchTerm || '').trim().toLowerCase();
    this.movPage = 1;
    this.showMovReset =
      !!this.appliedMovSearchTerm ||
      this.movWarehouseFilter !== 'All' ||
      this.movCommodityFilter !== 'All' ||
      this.movTypeFilter !== 'All' ||
      this.movDirectionFilter !== 'All' ||
      this.movPartyFilter !== 'All' ||
      !!this.movFromDate ||
      !!this.movToDate ||
      (this.isChecker && this.movFirmFilter !== 'All');
    this.loadStockMovements();
  }

  resetMovFilters(): void {
    this.movSearchTerm = '';
    this.appliedMovSearchTerm = '';
    this.movWarehouseFilter = 'All';
    this.movCommodityFilter = 'All';
    this.movTypeFilter = 'All';
    this.movDirectionFilter = 'All';
    this.movFromDate = '';
    this.movToDate = '';
    this.movPartyFilter = 'All';
    this.movFirmFilter = 'All';
    this.showMovReset = false;
    this.movPage = 1;
    this.loadStockMovements();
  }

  applyMovFilters(): void {
    this.filteredMovements = [...this.stockMovements];
    this.updateMovKpis();
  }

  openMovementDetailModal(mov: StockMovementRecord): void {
    this.selectedMovement = mov;
    this.selectedMovementAdjustment = null;
    this.isMovementDetailLoading = false;
    this.showMovementDetailModal = true;

    const isStockAdj =
      mov.sourceType === 'stock_adjustment' ||
      mov.movementType === 'Stock Adjustment';
    if (isStockAdj && mov.sourceId) {
      this.isMovementDetailLoading = true;
      this.inventoryService
        .getStockAdjustmentById(mov.sourceId)
        .pipe(
          takeUntilDestroyed(this.destroyRef),
          finalize(() => {
            this.isMovementDetailLoading = false;
            this.cdr.detectChanges();
          }),
        )
        .subscribe({
          next: (res: ApiEnvelope) => {
            const resData = res?.data as { adjustment?: StockAdjustmentApiItem } | StockAdjustmentApiItem | undefined;
            const item = (resData && !Array.isArray(resData) && 'adjustment' in resData ? resData.adjustment : resData) ?? null;
            if (item && typeof item === 'object' && !Array.isArray(item)) {
              this.selectedMovementAdjustment =
                this.mapStockAdjustmentItem(item as StockAdjustmentApiItem);
            }
            this.isMovementDetailLoading = false;
            this.cdr.detectChanges();
          },
          error: () => {
            this.isMovementDetailLoading = false;
            this.cdr.detectChanges();
          },
        });
    }
  }

  closeMovementDetailModal(): void {
    this.showMovementDetailModal = false;
    this.selectedMovement = null;
    this.selectedMovementAdjustment = null;
    this.isMovementDetailLoading = false;
  }
}
