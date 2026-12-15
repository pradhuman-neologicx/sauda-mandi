import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  inject,
} from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NgSelectModule } from '@ng-select/ng-select';
import { NgxPaginationModule } from 'ngx-pagination';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  PackagingUom,
  RevisionDiff,
  RevisionEntry,
  TruckCommodityLineItem,
  TruckCreatePayload,
  TruckEntryRecord,
  TruckEntryType,
  TruckItemPayload,
  TruckService,
  TruckStatus,
  TruckUpdatePayload,
  WeightUom,
} from 'src/app/core/services/truck.service';
import {
  GodownApiItem,
  MastersService,
  ProductApiItem,
} from 'src/app/core/services/masters.service';
import { ApiEnvelope } from 'src/app/core/services/api.service';
import { SaudaService } from 'src/app/core/services/sauda.service';

interface TruckCommodityFormRow {
  productId?: number | string | null;
  uomId?: number | string | null;
  packagingUom?: string | null;
  packagingQty?: number | string | null;
  actualWeight?: number | string | null;
  rate?: number | string | null;
}
import { InventoryService } from 'src/app/core/services/inventory.service';
import { NotificationService } from 'src/app/core/services/notificationnew.service';

interface TruckStackOption {
  id: number | null;
  stackNo: string;
}

interface TruckChamberOption {
  id: string;
  name: string;
  stackNumbers: string[];
}

interface TruckGodownOption {
  id: string;
  warehouseId: string;
  warehouseName: string;
  name: string;
  chambers: TruckChamberOption[];
}

interface TruckWarehouseOption {
  id: string;
  name: string;
  city: string;
  displayLabel?: string;
  partyId?: number | null;
  isActive: boolean;
}

interface TruckFirmOption {
  id: number;
  name: string;
}

interface TruckPartyOption {
  id: number;
  name: string;
}

interface TruckProductOption {
  productId: number;
  value: number;
  name: string;
  label: string;
  categoryName: string;
  uoms: Array<{ id: number; name: string }>;
}

interface TruckUomOption {
  id: number;
  name: string;
  bagQuantity: number;
}

interface TruckSaudaOption {
  id: string;
  saudaNo: string;
  saudaDate: string;
  saudaType: string;
  firmId: number | null;
  clientFirm: string;
  partyId: number | null;
  partyName: string;
  sellerId: number | null;
  sellerName: string;
  buyerId: number | null;
  buyerName: string;
  commodity: string;
  isUnsold: boolean;
  status: string;
  quantityMt: number;
  quantityQtl: number;
  dispatchedQtyQtl: number;
  remainingQtyQtl: number;
  commodityItems: TruckCommodityLineItem[];
}

@Component({
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    DecimalPipe,
    NgxPaginationModule,
    NgSelectModule,
  ],
  selector: 'app-truck-management',
  templateUrl: './truck-management.component.html',
  styleUrl: './truck-management.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class TruckManagementComponent implements OnInit {
  private fb = inject(FormBuilder);
  private truckService = inject(TruckService);
  private saudaService = inject(SaudaService);
  private mastersService = inject(MastersService);
  private inventoryService = inject(InventoryService);
  private notificationService = inject(NotificationService);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);

  viewMode: 'listing' | 'details' | 'form' = 'listing';
  activeDetailTab: 'details' | 'commodities' | 'revisions' = 'details';

  // Loading states
  isLoadingList = false;
  isDetailsLoading = false;
  isRevisionsLoading = false;
  isEligibleSaudasLoading = false;
  isBrokerageSaudasLoading = false;
  isSubmitting = false;
  isRemoving = false;
  isChangingStatus = false;

  allTrucks: TruckEntryRecord[] = [];
  filteredTrucks: TruckEntryRecord[] = [];
  totalTrucks = 0;

  allSaudas: TruckSaudaOption[] = [];
  eligibleSaudasForForm: TruckSaudaOption[] = [];
  brokerageSaudaOptions: TruckSaudaOption[] = [];
  saudaDropdownItems: TruckSaudaOption[] = [];
  allWarehouses: TruckWarehouseOption[] = [];
  partyWarehouses: TruckWarehouseOption[] = [];
  godowns: TruckGodownOption[] = [];
  chamberStacksMap: Record<string, TruckStackOption[]> = {};
  activeFirms: TruckFirmOption[] = [];
  lookupParties: TruckPartyOption[] = [];
  lookupProducts: TruckProductOption[] = [];
  dynamicPackagingUoms: TruckUomOption[] = [];

  // 4-Level Location Cascades for Form
  availableGodowns: TruckGodownOption[] = [];
  availableChambers: TruckChamberOption[] = [];
  availableStacks: TruckStackOption[] = [];

  // Party, Commodity & Sauda Options
  allPartyOptions: TruckPartyOption[] = [];
  allSellerBuyerParties: TruckPartyOption[] = [];
  allCommodityOptions: Array<{ value: number; label: string; name: string }> = [];
  formCommodityOptions: Array<{ value: number; label: string; name: string }> = [];
  selectedParty: number | null = null;
  saudaSearchTerm = '';

  // Listing Filters
  searchTerm = '';
  linkedSaudaFilter = 'All';
  saudaTypeFilter: 'All' | TruckEntryType = 'All';
  warehouseFilter = 'All';
  fromDateFilter = '';
  toDateFilter = '';

  saudaFilterSelectOptions: Array<{ label: string; value: string }> = [
    { label: 'All Saudas', value: 'All' },
  ];
  readonly entryTypeFilterOptions: Array<{
    label: string;
    value: 'All' | TruckEntryType;
  }> = [
    { label: 'All Types', value: 'All' },
    { label: 'Purchase (Inward)', value: 'Purchase' },
    { label: 'Sales (Outward)', value: 'Sales' },
    { label: 'Brokerage Entry', value: 'Brokerage' },
    { label: 'Unsold Sauda', value: 'Unsold Sauda' },
    { label: 'Direct Entry', value: 'Direct Entry' },
  ];
  warehouseFilterSelectOptions: Array<{ label: string; value: string }> = [
    { label: 'All Warehouses', value: 'All' },
  ];

  appliedSearchTerm = '';
  appliedLinkedSaudaFilter = 'All';
  appliedSaudaTypeFilter: 'All' | TruckEntryType = 'All';
  appliedWarehouseFilter = 'All';
  appliedFromDateFilter = '';
  appliedToDateFilter = '';
  showReset = false;

  // Pagination
  page = 1;
  tableSize: number | 'all' = 10;
  tableSizes: (number | 'all')[] = [10, 25, 50, 'all'];

  readonly entryTypes: TruckEntryType[] = [
    'Purchase',
    'Sales',
    'Brokerage',
    'Direct Entry',
  ];
  readonly activeTruckStatuses: TruckStatus[] = [
    'Scheduled',
    'Loaded',
    'In Transit',
    'Delivered',
  ];

  // Summary & Pagination properties
  itemsPerPageCount = 10;
  showingStart = 0;
  showingEnd = 0;

  // Form / Modal states
  isEditMode = false;
  isRemoveOpen = false;
  selectedTruck: TruckEntryRecord | null = null;
  targetEntryType: TruckEntryType = 'Purchase';

  truckForm!: FormGroup;
  removeForm!: FormGroup;
  formError = '';
  removeError = '';

  commodityRows!: FormArray;
  selectedWarehouse = '';
  availableWarehouseStockQtl = 0;
  selectedLinkedSauda: TruckSaudaOption | undefined = undefined;
  selectedSaudaCommodities: TruckCommodityLineItem[] = [];
  selectedSaudaRemainingQtl = 0;
  formTotalWeightQtl = 0;

  get isSaudaLinkedMode(): boolean {
    return (
      this.targetEntryType === 'Purchase' || this.targetEntryType === 'Sales'
    );
  }

  getEntryType(truck: TruckEntryRecord): TruckEntryType {
    if (truck.entryType) return truck.entryType;
    if (truck.saudaType === 'Direct Sale') return 'Brokerage';
    return (truck.saudaType as TruckEntryType) || 'Purchase';
  }

  getEntryTypeLabel(type: TruckEntryType): string {
    switch (type) {
      case 'Purchase':
        return 'Inward (Purchase)';
      case 'Sales':
        return 'Outward (Sales)';
      case 'Brokerage':
        return 'Brokerage Entry';
      case 'Unsold Sauda':
        return 'Unsold Sauda';
      case 'Direct Entry':
        return 'Direct Entry';
      default:
        return type;
    }
  }

  getEntryTypePillClass(type: TruckEntryType): string {
    switch (type) {
      case 'Purchase':
        return 'type-purchase';
      case 'Sales':
        return 'type-sales';
      case 'Brokerage':
        return 'type-brokerage';
      case 'Unsold Sauda':
        return 'type-unsold';
      case 'Direct Entry':
        return 'type-direct';
      default:
        return 'type-purchase';
    }
  }

  getItemQuantityQtl(item: TruckCommodityLineItem): number {
    const wt = Number(item.actualWeight || 0);
    if (item.weightUom === 'KG') return Number((wt / 100).toFixed(3));
    if (item.weightUom === 'MT') return Number((wt * 10).toFixed(3));
    return Number(wt.toFixed(3));
  }

  getRowLineTotal(row: AbstractControl): number {
    const qtyQtl = Number(row.get('actualWeight')?.value) || 0;
    const ratePerKg = Number(row.get('rate')?.value) || 0;
    return Number((qtyQtl * 100 * ratePerKg).toFixed(2));
  }

  getItemLineTotal(item: TruckCommodityLineItem): number {
    if (item.lineTotal !== undefined && item.lineTotal !== null) {
      return Number(item.lineTotal);
    }
    return Number(
      (this.getItemQuantityQtl(item) * 100 * (Number(item.rate) || 0)).toFixed(
        2,
      ),
    );
  }

  get totalTruckAmountInr(): number {
    if (!this.commodityRows) return 0;
    return Number(
      this.commodityRows.controls
        .reduce((sum, row) => sum + this.getRowLineTotal(row), 0)
        .toFixed(2),
    );
  }

  get selectedTruckTotalAmountInr(): number {
    if (!this.selectedTruck) return 0;
    if (
      this.selectedTruck.totalAmountInr !== undefined &&
      this.selectedTruck.totalAmountInr !== null &&
      this.selectedTruck.totalAmountInr > 0
    ) {
      return Number(this.selectedTruck.totalAmountInr);
    }
    return Number(
      (this.selectedTruck.commodityItems || [])
        .reduce((sum, item) => sum + this.getItemLineTotal(item), 0)
        .toFixed(2),
    );
  }

  // ── Live Quantity Tracking Getters (QTL) ──
  get totalSaudaQtyQtl(): number {
    return this.selectedLinkedSauda?.quantityQtl || 0;
  }

  get remainingBalanceQtl(): number {
    return Number(
      Math.max(0, this.selectedLinkedSauda?.remainingQtyQtl || 0).toFixed(3),
    );
  }

  get currentTruckWeightQtl(): number {
    return Number(this.formTotalWeightQtl.toFixed(3));
  }

  private sumSelectedSaudaItemsValue(
    pickQtyQtl: (item: TruckCommodityLineItem) => number,
  ): number {
    const items = this.selectedLinkedSauda?.commodityItems || [];
    return Number(
      items
        .reduce((sum, item) => {
          const qtyQtl = Number(pickQtyQtl(item) || 0);
          const ratePerKg = Number(item.ratePerKg ?? item.rate ?? 0);
          return sum + qtyQtl * 100 * ratePerKg;
        }, 0)
        .toFixed(2),
    );
  }

  get selectedSaudaTotalValueInr(): number {
    return this.sumSelectedSaudaItemsValue(
      (item) => item.originalWeightQtl ?? item.actualWeight ?? 0,
    );
  }

  get selectedSaudaRemainingValueInr(): number {
    return this.sumSelectedSaudaItemsValue(
      (item) => item.remainingQtl ?? item.actualWeight ?? 0,
    );
  }

  searchSaudaOption = (term: string, item: TruckSaudaOption): boolean => {
    const q = (term || '').trim().toLowerCase();
    if (!q) return true;
    return (
      item.saudaNo.toLowerCase().includes(q) ||
      item.commodity.toLowerCase().includes(q) ||
      item.partyName.toLowerCase().includes(q) ||
      item.sellerName.toLowerCase().includes(q) ||
      item.buyerName.toLowerCase().includes(q) ||
      item.clientFirm.toLowerCase().includes(q) ||
      (item.saudaDate || '').toLowerCase().includes(q)
    );
  };

  private updateSaudaDropdownItems(): void {
    if (!this.selectedParty && !this.isEditMode) {
      this.saudaDropdownItems = [];
      return;
    }

    this.saudaDropdownItems = [...this.eligibleSaudasForForm];
  }

  get filteredSaudasForParty(): TruckSaudaOption[] {
    let list = [...this.saudaDropdownItems];

    if (this.saudaSearchTerm.trim()) {
      const q = this.saudaSearchTerm.trim().toLowerCase();
      list = list.filter(
        (s) =>
          s.saudaNo.toLowerCase().includes(q) ||
          s.commodity.toLowerCase().includes(q) ||
          s.partyName.toLowerCase().includes(q),
      );
    }
    return list;
  }

  get activeFormPartyId(): number | null {
    if (this.isSaudaLinkedMode) {
      return this.selectedParty ?? this.selectedLinkedSauda?.partyId ?? null;
    }
    if (
      this.targetEntryType === 'Unsold Sauda' ||
      this.targetEntryType === 'Direct Entry'
    ) {
      const pid = this.truckForm?.get('partyId')?.value;
      return pid ? Number(pid) : null;
    }
    return null;
  }

  private updatePartyWarehouses(): void {
    if (this.allWarehouses.length === 0) {
      this.partyWarehouses = [];
      return;
    }

    this.partyWarehouses = [...this.allWarehouses];

    const currentWhId = this.truckForm?.get('warehouseId')?.value;
    if (
      currentWhId &&
      !this.partyWarehouses.some((w) => w.id === String(currentWhId))
    ) {
      this.truckForm.patchValue(
        {
          warehouseId: null,
          godownId: null,
          chamberId: null,
          stackId: null,
        },
        { emitEvent: false },
      );
      this.availableGodowns = [];
      this.availableChambers = [];
      this.availableStacks = [];
      this.availableWarehouseStockQtl = 0;
    }
  }

  private updateFormCommodityOptions(): void {
    const base =
      this.isSaudaLinkedMode && this.selectedSaudaCommodities.length > 0
        ? this.selectedSaudaCommodities
            .filter((c) => c.productId)
            .map((c) => ({
              value: Number(c.productId),
              name: c.commodity,
              label: c.commodity,
            }))
        : [...this.allCommodityOptions];

    const rows = (this.commodityRows?.getRawValue() || []) as TruckCommodityFormRow[];
    for (const r of rows) {
      const pidNum = r?.productId ? Number(r.productId) : null;
      if (pidNum && !base.some((o) => o.value === pidNum)) {
        const fromLookup = this.allCommodityOptions.find(
          (o) => o.value === pidNum,
        );
        if (fromLookup) {
          base.push(fromLookup);
        } else {
          const fromSauda = this.selectedSaudaCommodities.find(
            (c) => Number(c.productId) === pidNum && c.commodity,
          );
          if (fromSauda) {
            base.push({
              value: pidNum,
              name: fromSauda.commodity,
              label: fromSauda.commodity,
            });
          }
        }
      }
    }
    this.formCommodityOptions = base;
  }

  getCommodityOptionsForRow(
    currentProductId?: number | string | null,
  ): Array<{ value: number; label: string; name: string }> {
    const base =
      this.isSaudaLinkedMode && this.selectedSaudaCommodities.length > 0
        ? this.selectedSaudaCommodities
            .filter((c) => c.productId)
            .map((c) => ({
              value: Number(c.productId),
              name: c.commodity,
              label: c.commodity,
            }))
        : this.allCommodityOptions;

    const pidNum = currentProductId ? Number(currentProductId) : null;
    if (pidNum && !base.some((o) => o.value === pidNum)) {
      const fromLookup = this.allCommodityOptions.find(
        (o) => o.value === pidNum,
      );
      if (fromLookup) return [...base, fromLookup];
    }
    return base;
  }

  ngOnInit(): void {
    this.initForms();
    this.loadLookups();
    this.loadListingSaudas();
    this.loadTrucks();

    this.route.queryParams
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        if (params['action'] === 'create' || params['saudaId']) {
          const rawType = params['type'] as TruckEntryType | undefined;
          const forceType = this.entryTypes.includes(rawType as TruckEntryType)
            ? rawType
            : undefined;
          this.openCreateForm(params['saudaId'], forceType);
        }
      });
  }

  private getLocalTodayDate(): string {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  private extractArrayFromResponse<T = Record<string, unknown>>(
    res: unknown,
    fallbackKeys: string[] = [],
  ): T[] {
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

  private formatAuditTimestamp(value?: string | null): string {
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

          const rawFirms = Array.isArray(data.firms) ? data.firms : [];
          this.activeFirms = rawFirms
            .map((f) => ({
              id: Number(f.id),
              name: String(f.name || '').trim(),
            }))
            .filter((f: TruckFirmOption) => f.id && f.name);

          const rawParties = Array.isArray(data.parties) ? data.parties : [];
          this.lookupParties = rawParties
            .map((p) => ({
              id: Number(p.id),
              name: String(p.name || '').trim(),
            }))
            .filter((p: TruckPartyOption) => p.id && p.name);
          this.allPartyOptions = this.lookupParties;
          this.allSellerBuyerParties = this.lookupParties;

          const rawWarehouses = Array.isArray(data.warehouses)
            ? data.warehouses
            : [];
          this.allWarehouses = rawWarehouses
            .filter((w) => w.is_active !== false)
            .map((w) => {
              const name = String(w.name || '').trim();
              const city = String(w.city || '').trim();
              return {
                id: String(w.id),
                name,
                city,
                displayLabel: city ? `${name} (${city})` : name,
                partyId:
                  w.party_id != null
                    ? Number(w.party_id)
                    : w.party?.id != null
                      ? Number(w.party.id)
                      : null,
                isActive: w.is_active !== false,
              };
            });
          this.warehouseFilterSelectOptions = [
            { label: 'All Warehouses', value: 'All' },
            ...this.allWarehouses.map((w) => ({
              label: w.displayLabel || w.name,
              value: w.id,
            })),
          ];
          this.updatePartyWarehouses();

          const rawUoms = Array.isArray(data.uoms) ? data.uoms : [];
          this.dynamicPackagingUoms = rawUoms
            .filter((u) => u.is_active !== false)
            .map((u) => ({
              id: Number(u.id),
              name: String(u.name || '').trim(),
              bagQuantity: Number(u.bag_quantity ?? 50) || 50,
            }))
            .filter((u: TruckUomOption) => u.id && u.name);

          const rawProducts = Array.isArray(data.products) ? data.products : [];
          this.setProductOptions(rawProducts);

          if (Array.isArray(data.godowns) && data.godowns.length > 0) {
            this.setGodownsFromApi(data.godowns);
          } else {
            this.loadGodownsFallback();
          }

          this.cdr.detectChanges();
        },
        error: () => {
          this.loadGodownsFallback();
        },
      });
  }

  private setProductOptions(rawProducts: ProductApiItem[]): void {
    const mapped: TruckProductOption[] = [];
    for (const p of rawProducts) {
      if (p.is_active === false) continue;
      const id = Number(p.id);
      const name = String(p.name || '').trim();
      if (!id || !name) continue;
      const categoryName = String(
        p.sub_category?.name || p.category?.name || p.category_name || '',
      ).trim();
      if (categoryName.toLowerCase().includes('packaging')) continue;

      const label = categoryName ? `${name} (${categoryName})` : name;
      mapped.push({
        productId: id,
        value: id,
        name,
        label,
        categoryName,
        uoms: Array.isArray(p.uoms) ? p.uoms : [],
      });
    }
    this.lookupProducts = mapped;
    this.allCommodityOptions = mapped.map((o) => ({
      value: o.productId,
      name: o.name,
      label: o.label,
    }));
    this.updateFormCommodityOptions();
  }

  private loadGodownsFallback(): void {
    this.mastersService
      .getGodowns({ per_page: 200 })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(() => of(null)),
      )
      .subscribe((res) => {
        const rawGodowns = this.extractArrayFromResponse<GodownApiItem>(res, [
          'godowns',
        ]);
        if (rawGodowns.length > 0) {
          this.setGodownsFromApi(rawGodowns);
          this.cdr.detectChanges();
        }
      });
  }

  private setGodownsFromApi(rawGodowns: GodownApiItem[]): void {
    const stacksMap: Record<string, TruckStackOption[]> = {};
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
              const stackOpts: TruckStackOption[] = Array.isArray(c.stacks)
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
      }));
    this.chamberStacksMap = stacksMap;
  }

  private loadListingSaudas(): void {
    this.saudaService
      .getSaudas({ per_page: 200 })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(() => of(null)),
      )
      .subscribe((res) => {
        if (!res) return;
        const rawItems = this.extractArrayFromResponse<Record<string, unknown>>(res, [
          'saudas',
        ]);
        this.allSaudas = rawItems.map((s) => this.mapSaudaOption(s));
        this.saudaFilterSelectOptions = [
          { label: 'All Saudas', value: 'All' },
          ...this.allSaudas.map((s) => ({
            label: `${s.saudaNo} (${s.partyName})`,
            value: s.id,
          })),
        ];
        this.cdr.detectChanges();
      });
  }

  private mapSaudaOption(raw: Record<string, unknown>): TruckSaudaOption {
    const s = raw as unknown as {
      id: number | string;
      sauda_no?: string;
      sauda_number?: string;
      sauda_date?: string;
      sauda_type?: string;
      firm_id?: number | null;
      firm?: { id?: number; name?: string } | null;
      firm_name?: string | null;
      seller_id?: number | null;
      seller?: { id?: number; name?: string } | null;
      seller_name?: string | null;
      buyer_id?: number | null;
      buyer?: { id?: number; name?: string } | null;
      buyer_name?: string | null;
      party_id?: number | null;
      party?: { id?: number; name?: string } | null;
      party_label?: string | null;
      party_name?: string | null;
      commodities?: string | null;
      is_unsold?: boolean;
      status?: string | null;
      total_qty_qtl?: number | string | null;
      total_weight_qtl?: number | string | null;
      quantity_qtl?: number | string | null;
      qtl?: number | string | null;
      dispatched_qtl?: number | string | null;
      dispatched_qty_qtl?: number | string | null;
      remaining_qtl?: number | string | null;
      remaining_qty_qtl?: number | string | null;
      items?: Array<{
        product_id?: number | string | null;
        product?: { id?: number | string; name?: string } | null;
        product_name?: string | null;
        commodity?: string | null;
        uom_id?: number | string | null;
        uom?: { id?: number | string; name?: string } | null;
        uoms?: Array<{ id?: number | string; name?: string }> | null;
        uom_name?: string | null;
        packaging_qty?: number | string | null;
        weight_qtl?: number | string | null;
        qtl?: number | string | null;
        quantity_qtl?: number | string | null;
        dispatched_qtl?: number | string | null;
        dispatched_qty_qtl?: number | string | null;
        remaining_qtl?: number | string | null;
        remaining_qty_qtl?: number | string | null;
        rate_per_kg?: number | string | null;
        rate?: number | string | null;
      }>;
    };
    const saudaType = String(s.sauda_type || 'Purchase');
    const sellerId =
      s.seller_id != null
        ? Number(s.seller_id)
        : s.seller?.id != null
          ? Number(s.seller.id)
          : null;
    const buyerId =
      s.buyer_id != null
        ? Number(s.buyer_id)
        : s.buyer?.id != null
          ? Number(s.buyer.id)
          : null;
    const sellerName = String(s.seller?.name ?? s.seller_name ?? '').trim();
    const buyerName = String(s.buyer?.name ?? s.buyer_name ?? '').trim();

    let partyId: number | null =
      s.party_id != null
        ? Number(s.party_id)
        : s.party?.id != null
          ? Number(s.party.id)
          : null;
    let partyName = String(
      s.party_label ?? s.party_name ?? s.party?.name ?? '',
    ).trim();

    if (!partyId) {
      partyId = saudaType === 'Sales' ? buyerId : sellerId;
    }
    if (!partyName) {
      partyName =
        saudaType === 'Sales'
          ? buyerName
          : saudaType === 'Purchase'
            ? sellerName
            : [sellerName, buyerName].filter(Boolean).join(' → ') || '—';
    }

    const rawItems = Array.isArray(s.items) ? s.items : [];
    const commodityItems: TruckCommodityLineItem[] = rawItems.map((it) => {
      const productId =
        it.product_id != null
          ? Number(it.product_id)
          : it.product?.id != null
            ? Number(it.product.id)
            : null;
      const itemUoms = Array.isArray(it.uoms)
        ? it.uoms
            .map((u) => ({
              id: Number(u.id),
              name: String(u.name || '').trim(),
            }))
            .filter((u) => u.id && u.name)
        : [];
      const uomId =
        it.uom_id != null
          ? Number(it.uom_id)
          : it.uom?.id != null
            ? Number(it.uom.id)
            : itemUoms[0]?.id ?? null;
      const uomNames = itemUoms.map((u) => u.name).filter(Boolean);
      const packagingUom = String(
        it.uom?.name ??
          it.uom_name ??
          (uomNames.length > 0 ? uomNames.join(', ') : ''),
      ).trim();
      const originalWeightQtl =
        Number(it.weight_qtl ?? it.qtl ?? it.quantity_qtl ?? 0) || 0;
      const dispatchedQtl =
        Number(it.dispatched_qtl ?? it.dispatched_qty_qtl ?? 0) || 0;
      const remainingQtl =
        it.remaining_qtl !== undefined && it.remaining_qtl !== null
          ? Number(it.remaining_qtl)
          : it.remaining_qty_qtl !== undefined && it.remaining_qty_qtl !== null
            ? Number(it.remaining_qty_qtl)
            : originalWeightQtl;
      const rate = Number(it.rate_per_kg ?? it.rate ?? 0) || 0;
      return {
        productId,
        uomId,
        uoms: itemUoms,
        commodity: String(
          it.product?.name ?? it.product_name ?? it.commodity ?? '',
        ).trim(),
        packagingUom: packagingUom as PackagingUom,
        packagingQty: Number(it.packaging_qty ?? 0) || undefined,
        weightUom: 'Quintal' as WeightUom,
        actualWeight: remainingQtl,
        originalWeightQtl,
        dispatchedQtl,
        remainingQtl,
        rate,
        ratePerKg: rate,
      };
    });

    const totalQtyQtl =
      Number(s.quantity_qtl ?? s.total_weight_qtl ?? s.qtl ?? 0) ||
      commodityItems.reduce(
        (sum, c) => sum + (Number(c.originalWeightQtl ?? c.actualWeight) || 0),
        0,
      );
    const dispatchedQtyQtl = Number(s.dispatched_qty_qtl ?? 0) || 0;
    const remainingQtyQtl =
      s.remaining_qty_qtl !== undefined && s.remaining_qty_qtl !== null
        ? Number(s.remaining_qty_qtl)
        : totalQtyQtl;

    const commNames = commodityItems.map((c) => c.commodity).filter(Boolean);
    const commodity =
      String(s.commodities || '').trim() ||
      (commNames.length > 1
        ? `${commNames[0]} (+${commNames.length - 1})`
        : commNames[0] || '—');

    return {
      id: String(s.id),
      saudaNo: String(s.sauda_no ?? s.sauda_number ?? `SAUDA-${s.id}`),
      saudaDate: String(s.sauda_date ?? '').trim(),
      saudaType,
      firmId:
        s.firm_id != null
          ? Number(s.firm_id)
          : s.firm?.id != null
            ? Number(s.firm.id)
            : null,
      clientFirm: String(s.firm?.name ?? s.firm_name ?? '').trim(),
      partyId,
      partyName,
      sellerId,
      sellerName,
      buyerId,
      buyerName,
      commodity,
      isUnsold: Boolean(s.is_unsold),
      status: String(s.status ?? 'Open'),
      quantityMt: Number((totalQtyQtl / 10).toFixed(3)),
      quantityQtl: totalQtyQtl,
      dispatchedQtyQtl,
      remainingQtyQtl,
      commodityItems,
    };
  }

  private mapTruckItem(raw: Record<string, unknown>): TruckEntryRecord {
    const t = raw as {
      id: number | string;
      entry_no?: string;
      truck_entry_no?: string;
      truck_no?: string;
      entry_type?: string;
      sauda_id?: number | string | null;
      sauda_no?: string | null;
      sauda_type?: string | null;
      sauda?: {
        id?: number | string;
        sauda_no?: string;
        sauda_type?: string;
        party_name?: string;
        remaining_qty_qtl?: number | string | null;
        total_weight_qtl?: number | string | null;
        quantity_qtl?: number | string | null;
        status?: string | null;
      } | null;
      firm_id?: number | string | null;
      firm_name?: string | null;
      firm?: { id?: number | string; name?: string } | null;
      seller_id?: number | string | null;
      seller_name?: string | null;
      seller?: { id?: number | string; name?: string } | null;
      buyer_id?: number | string | null;
      buyer_name?: string | null;
      buyer?: { id?: number | string; name?: string } | null;
      party_id?: number | string | null;
      party_name?: string | null;
      party_label?: string | null;
      party?: { id?: number | string; name?: string } | null;
      warehouse_id?: number | string | null;
      warehouse_name?: string | null;
      warehouse?: { id?: number | string; name?: string } | null;
      godown_id?: number | string | null;
      godown_name?: string | null;
      godown?: { id?: number | string; name?: string } | null;
      godown_chamber_id?: number | string | null;
      godown_chamber?: { id?: number | string; name?: string } | null;
      chamber_id?: number | string | null;
      chamber_name?: string | null;
      chamber?: { id?: number | string; name?: string } | null;
      godown_stack_id?: number | string | null;
      godown_stack?: { id?: number | string; stack_no?: string } | null;
      stack_id?: number | string | null;
      stack_no?: string | null;
      stack_number?: string | null;
      stack?: { id?: number | string; stack_no?: string } | null;
      entry_date?: string | null;
      dispatch_date?: string | null;
      expected_arrival_date?: string | null;
      vehicle_no?: string | null;
      invoice_no?: string | null;
      due_date?: string | null;
      status?: string | null;
      is_final_submit?: boolean;
      total_weight_qtl?: number | string | null;
      weight_qtl?: number | string | null;
      loaded_qty_qtl?: number | string | null;
      qtl?: number | string | null;
      loaded_qty_mt?: number | string | null;
      freight_rate_per_mt?: number | string | null;
      advance_paid?: number | string | null;
      commodities?: string | null;
      total_amount?: number | string | null;
      total_amount_inr?: number | string | null;
      remarks?: string | null;
      version?: number | string | null;
      current_version?: number | string | null;
      sauda_remaining_qty_qtl?: number | string | null;
      sauda_total_qty_qtl?: number | string | null;
      sauda_status?: string | null;
      removal?: {
        reason?: string | null;
        removed_at?: string | null;
        removed_by?: { name?: string } | string | null;
      } | null;
      removed?: {
        reason?: string | null;
        removed_at?: string | null;
        removed_by?: { name?: string } | string | null;
      } | null;
      removal_reason?: string | null;
      removed_at?: string | null;
      removed_by_name?: string | null;
      revisions?: Record<string, unknown>[];
      created_by?: { name?: string } | string | null;
      created_by_name?: string | null;
      created_at?: string | null;
      items?: Array<{
        id?: number | string;
        product_id?: number | string | null;
        product?: { id?: number | string; name?: string } | null;
        product_name?: string | null;
        commodity?: string | null;
        uom_id?: number | string | null;
        uom?: { id?: number | string; name?: string } | null;
        uoms?: Array<{ id?: number | string; name?: string }> | null;
        uom_name?: string | null;
        packaging_uom?: string | null;
        packaging_qty?: number | string | null;
        units?: number | string | null;
        weight_qtl?: number | string | null;
        qtl?: number | string | null;
        actual_weight?: number | string | null;
        rate_per_kg?: number | string | null;
        rate?: number | string | null;
        line_total?: number | string | null;
        total_amount?: number | string | null;
      }>;
    };
    const entryType = (t.entry_type ?? t.sauda?.sauda_type ?? t.sauda_type ?? 'Purchase') as TruckEntryType;
    const sellerId =
      t.seller_id != null
        ? Number(t.seller_id)
        : t.seller?.id != null
          ? Number(t.seller.id)
          : null;
    const buyerId =
      t.buyer_id != null
        ? Number(t.buyer_id)
        : t.buyer?.id != null
          ? Number(t.buyer.id)
          : null;
    const sellerName = String(t.seller?.name ?? t.seller_name ?? '').trim();
    const buyerName = String(t.buyer?.name ?? t.buyer_name ?? '').trim();
    const partyId =
      t.party_id != null
        ? Number(t.party_id)
        : t.party?.id != null
          ? Number(t.party.id)
          : null;
    const partyName =
      String(
        t.party?.name ??
          t.party_name ??
          t.party_label ??
          t.sauda?.party_name ??
          '',
      ).trim() ||
      (entryType === 'Brokerage'
        ? [sellerName, buyerName].filter(Boolean).join(' / ')
        : '');

    const rawItems = Array.isArray(t.items) ? t.items : [];
    const commodityItems: TruckCommodityLineItem[] = rawItems.map((it) => {
      const productId =
        it.product_id != null
          ? Number(it.product_id)
          : it.product?.id != null
            ? Number(it.product.id)
            : null;
      const itemUoms = Array.isArray(it.uoms)
        ? it.uoms
            .map((u) => ({
              id: Number(u.id),
              name: String(u.name || '').trim(),
            }))
            .filter((u) => u.id && u.name)
        : [];
      const uomId =
        it.uom_id != null
          ? Number(it.uom_id)
          : it.uom?.id != null
            ? Number(it.uom.id)
            : itemUoms[0]?.id ?? null;
      const uomNames = itemUoms.map((u) => u.name).filter(Boolean);
      const weightQtl =
        Number(it.weight_qtl ?? it.qtl ?? it.actual_weight ?? 0) || 0;
      const rate = Number(it.rate_per_kg ?? it.rate ?? 0) || 0;
      const lineTotal =
        it.line_total !== undefined && it.line_total !== null
          ? Number(it.line_total)
          : it.total_amount !== undefined && it.total_amount !== null
            ? Number(it.total_amount)
            : Number((weightQtl * 100 * rate).toFixed(2));
      return {
        id: it.id ? Number(it.id) : undefined,
        productId,
        uomId,
        uoms: itemUoms,
        commodity: String(
          it.product?.name ?? it.product_name ?? it.commodity ?? '—',
        ).trim(),
        packagingUom: (it.uom?.name ??
          it.uom_name ??
          it.packaging_uom ??
          (uomNames.length > 0 ? uomNames.join(', ') : '')) as PackagingUom,
        packagingQty: Number(it.packaging_qty ?? it.units ?? 0) || 0,
        weightUom: 'Quintal' as WeightUom,
        actualWeight: weightQtl,
        rate,
        ratePerKg: rate,
        lineTotal,
      };
    });

    const itemsSumQtl = commodityItems.reduce(
      (sum, c) => sum + (Number(c.actualWeight) || 0),
      0,
    );
    const totalWeightQtl =
      Number(
        t.total_weight_qtl ??
          t.weight_qtl ??
          t.loaded_qty_qtl ??
          t.qtl ??
          itemsSumQtl,
      ) || 0;
    const loadedQtyMt =
      t.loaded_qty_mt !== undefined && t.loaded_qty_mt !== null
        ? Number(t.loaded_qty_mt)
        : Number((totalWeightQtl / 10).toFixed(3));

    const commNames = commodityItems.map((c) => c.commodity).filter(Boolean);
    const commodities =
      String(t.commodities || '').trim() ||
      (commNames.length > 0 ? commNames.join(', ') : '—');

    const totalAmountInr =
      Number(t.total_amount ?? t.total_amount_inr ?? 0) ||
      commodityItems.reduce((sum, c) => sum + (Number(c.lineTotal) || 0), 0);

    const rawRemoval = t.removal ?? t.removed ?? null;
    const removalInfo =
      rawRemoval || t.status === 'Removed'
        ? {
            reason: String(
              rawRemoval?.reason ?? t.removal_reason ?? '—',
            ),
            removedAt: this.formatAuditTimestamp(
              rawRemoval?.removed_at ?? t.removed_at,
            ),
            removedBy:
              typeof rawRemoval?.removed_by === 'object' &&
              rawRemoval?.removed_by !== null
                ? (rawRemoval.removed_by.name ?? 'System')
                : String(rawRemoval?.removed_by ?? t.removed_by_name ?? 'System'),
          }
        : undefined;

    const rawRevs = Array.isArray(t.revisions) ? t.revisions : [];
    const revisions: RevisionEntry[] = rawRevs.map((r, idx: number) =>
      this.mapRevisionItem(r, idx),
    );

    const createdBy =
      typeof t.created_by === 'object' && t.created_by !== null
        ? t.created_by.name
        : String(t.created_by_name ?? t.created_by ?? 'System');

    return {
      id: String(t.id),
      entryNo: String(
        t.entry_no ?? t.truck_entry_no ?? t.truck_no ?? `TRK-${t.id}`,
      ),
      entryType,
      saudaId:
        t.sauda_id != null
          ? String(t.sauda_id)
          : t.sauda?.id != null
            ? String(t.sauda.id)
            : '',
      saudaNo: String(t.sauda?.sauda_no ?? t.sauda_no ?? ''),
      saudaType: String(t.sauda?.sauda_type ?? t.sauda_type ?? entryType),
      firmId:
        t.firm_id != null
          ? Number(t.firm_id)
          : t.firm?.id != null
            ? Number(t.firm.id)
            : null,
      clientFirm: String(t.firm?.name ?? t.firm_name ?? '').trim(),
      partyId,
      sellerId,
      buyerId,
      sellerName,
      buyerName,
      partyName,
      warehouseId:
        t.warehouse_id != null
          ? String(t.warehouse_id)
          : t.warehouse?.id != null
            ? String(t.warehouse.id)
            : '',
      warehouse: String(t.warehouse?.name ?? t.warehouse_name ?? '').trim(),
      godownId:
        t.godown_id != null
          ? String(t.godown_id)
          : t.godown?.id != null
            ? String(t.godown.id)
            : undefined,
      godownName: String(t.godown?.name ?? t.godown_name ?? '').trim() || undefined,
      chamberId:
        t.godown_chamber_id != null
          ? String(t.godown_chamber_id)
          : t.chamber_id != null
            ? String(t.chamber_id)
            : t.chamber?.id != null
              ? String(t.chamber.id)
              : undefined,
      chamberName:
        String(
          t.chamber?.name ?? t.godown_chamber?.name ?? t.chamber_name ?? '',
        ).trim() || undefined,
      stackId:
        t.godown_stack_id != null
          ? Number(t.godown_stack_id)
          : t.stack?.id != null
            ? Number(t.stack.id)
            : null,
      stackNumber:
        String(
          t.stack?.stack_no ??
            t.godown_stack?.stack_no ??
            t.stack_no ??
            t.stack_number ??
            '',
        ).trim() || undefined,
      dispatchDate: String(
        t.dispatch_date ?? t.entry_date ?? t.created_at ?? '',
      ).slice(0, 10),
      expectedArrivalDate: String(
        t.expected_arrival_date ?? t.dispatch_date ?? '',
      ).slice(0, 10),
      vehicleNo: String(t.vehicle_no ?? t.truck_no ?? '').toUpperCase(),
      invoiceNo: String(t.invoice_no ?? '').trim(),
      dueDate: t.due_date ? String(t.due_date).slice(0, 10) : '',
      status: (t.status ?? 'In Transit') as TruckStatus,
      loadedQtyMt,
      totalWeightQtl,
      freightRatePerMt: Number(t.freight_rate_per_mt ?? 0) || 0,
      advancePaid: Number(t.advance_paid ?? 0) || 0,
      isFinalSubmit: Boolean(t.is_final_submit),
      commodityItems,
      commodities,
      totalAmountInr,
      remarks: String(t.remarks ?? '').trim(),
      version: Number(t.version ?? t.current_version ?? 1),
      saudaRemainingQtyQtl:
        t.sauda?.remaining_qty_qtl !== undefined &&
        t.sauda?.remaining_qty_qtl !== null
          ? Number(t.sauda.remaining_qty_qtl)
          : t.sauda_remaining_qty_qtl !== undefined &&
              t.sauda_remaining_qty_qtl !== null
            ? Number(t.sauda_remaining_qty_qtl)
            : null,
      saudaTotalQtyQtl:
        t.sauda?.quantity_qtl !== undefined && t.sauda?.quantity_qtl !== null
          ? Number(t.sauda.quantity_qtl)
          : t.sauda?.total_weight_qtl !== undefined &&
              t.sauda?.total_weight_qtl !== null
            ? Number(t.sauda.total_weight_qtl)
            : null,
      saudaStatus: t.sauda?.status ? String(t.sauda.status) : null,
      removalInfo,
      revisions,
      createdAt: this.formatAuditTimestamp(t.created_at),
      createdBy: String(createdBy || 'System'),
    };
  }

  private mapRevisionItem(raw: Record<string, unknown>, idx: number): RevisionEntry {
    const r = raw as {
      changed_by?: { name?: string } | string | null;
      user?: { name?: string } | null;
      changed_by_name?: string | null;
      changes?: Array<Record<string, unknown>>;
      version?: number | string;
      revision_no?: number | string;
      changed_at?: string | null;
      created_at?: string | null;
      action?: string | null;
      reason?: string | null;
    };
    const changedBy =
      typeof r.changed_by === 'object' && r.changed_by !== null
        ? r.changed_by.name
        : typeof r.user === 'object' && r.user !== null
          ? r.user.name
          : String(r.changed_by_name ?? r.changed_by ?? 'System');
    const rawChanges = Array.isArray(r.changes) ? r.changes : [];
    const changes: RevisionDiff[] = rawChanges.map((d) => ({
      field: String(d['field'] ?? d['label'] ?? ''),
      oldValue: String(d['old_value'] ?? d['oldValue'] ?? '—'),
      newValue: String(d['new_value'] ?? d['newValue'] ?? '—'),
    }));
    return {
      version: Number(r.version ?? r.revision_no ?? idx + 1),
      changedAt: this.formatAuditTimestamp(r.changed_at ?? r.created_at),
      changedBy: String(changedBy || 'System'),
      action: String(r.action ?? 'Updated'),
      reason: String(r.reason ?? '—'),
      changes,
    };
  }

  loadTrucks(): void {
    this.isLoadingList = true;
    const perPage = this.tableSize === 'all' ? 100 : Number(this.tableSize);
    this.itemsPerPageCount = perPage;

    this.truckService
      .getTrucks({
        search: this.appliedSearchTerm || undefined,
        sauda_id:
          this.appliedLinkedSaudaFilter !== 'All'
            ? this.appliedLinkedSaudaFilter
            : undefined,
        entry_type:
          this.appliedSaudaTypeFilter !== 'All'
            ? this.appliedSaudaTypeFilter
            : undefined,
        warehouse_id:
          this.appliedWarehouseFilter !== 'All'
            ? this.appliedWarehouseFilter
            : undefined,
        from: this.appliedFromDateFilter || undefined,
        to: this.appliedToDateFilter || undefined,
        page: this.page,
        per_page: perPage,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isLoadingList = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          const rawItems = this.extractArrayFromResponse(res, ['trucks']);
          const mapped = rawItems.map((t) => this.mapTruckItem(t));
          this.allTrucks = mapped;
          this.filteredTrucks = mapped;

          const dataObj = (res?.data ?? {}) as Record<string, unknown>;
          const pagination = (
            dataObj['pagination'] ?? res?.['meta'] ?? dataObj['meta'] ?? null
          ) as { total?: number; current_page?: number; per_page?: number } | null;
          this.totalTrucks = Number(
            pagination?.total ?? res?.['total'] ?? mapped.length,
          );
          this.page = Number(pagination?.current_page ?? this.page);
          this.itemsPerPageCount = Number(pagination?.per_page ?? perPage);

          this.updatePaginationSummary();
          this.isLoadingList = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.allTrucks = [];
          this.filteredTrucks = [];
          this.totalTrucks = 0;
          this.updatePaginationSummary();
          this.isLoadingList = false;
          this.cdr.detectChanges();
        },
      });
  }

  loadEligibleSaudasForForm(preselectSaudaId?: string): void {
    if (!this.isSaudaLinkedMode) {
      this.eligibleSaudasForForm = [];
      this.updateSaudaDropdownItems();
      return;
    }

    if (!this.selectedParty && !preselectSaudaId && !this.isEditMode) {
      this.eligibleSaudasForForm = [];
      this.updateSaudaDropdownItems();
      return;
    }

    this.isEligibleSaudasLoading = true;
    const entryType = this.targetEntryType as 'Purchase' | 'Sales';
    const requestedPartyId = this.selectedParty;

    this.truckService
      .getEligibleSaudas({
        entry_type: entryType,
        party_id: requestedPartyId || undefined,
        exclude_truck_id:
          this.isEditMode && this.selectedTruck ? this.selectedTruck.id : undefined,
        include_sauda_id:
          this.isEditMode && this.selectedTruck?.saudaId
            ? this.selectedTruck.saudaId
            : preselectSaudaId || undefined,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isEligibleSaudasLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          // Ignore stale response if party was cleared while request was in flight
          if (!this.selectedParty && !preselectSaudaId && !this.isEditMode) {
            this.eligibleSaudasForForm = [];
            this.updateSaudaDropdownItems();
            this.isEligibleSaudasLoading = false;
            this.cdr.detectChanges();
            return;
          }

          const rawItems = this.extractArrayFromResponse(res, ['saudas']);
          this.eligibleSaudasForForm = rawItems.map((s) =>
            this.mapSaudaOption(s),
          );

          const targetId =
            preselectSaudaId || this.truckForm?.get('saudaId')?.value || '';
          if (targetId) {
            const matched = this.eligibleSaudasForForm.find(
              (s) => s.id === String(targetId),
            );
            if (matched) {
              if (!this.selectedParty && matched.partyId) {
                this.selectedParty = matched.partyId;
              }
              this.selectedLinkedSauda = matched;
              this.selectedSaudaCommodities = matched.commodityItems || [];
              this.selectedSaudaRemainingQtl = matched.remainingQtyQtl;
              if (!this.isEditMode && preselectSaudaId) {
                this.populateRowsFromSauda(matched);
              }
            }
          }

          this.updateSaudaDropdownItems();
          this.updatePartyWarehouses();
          this.updateFormCommodityOptions();
          this.isEligibleSaudasLoading = false;
          this.updateFormCalculations();
          this.cdr.detectChanges();
        },
        error: () => {
          this.eligibleSaudasForForm = [];
          this.updateSaudaDropdownItems();
          this.isEligibleSaudasLoading = false;
          this.cdr.detectChanges();
        },
      });
  }

  private initForms(): void {
    const today = this.getLocalTodayDate();
    this.truckForm = this.fb.group({
      saudaId: [null as string | null],
      firmId: [null as number | null],
      sellerId: [null as number | null],
      buyerId: [null as number | null],
      partyId: [null as number | null],
      warehouseId: [null as string | null],
      godownId: [null as string | null],
      chamberId: [null as string | null],
      stackId: [null as number | null],
      dispatchDate: [today, Validators.required],
      vehicleNo: [
        '',
        [
          Validators.required,
          Validators.pattern(/^\s*[A-Za-z0-9][A-Za-z0-9\-\s]{2,19}\s*$/),
        ],
      ],
      invoiceNo: ['', [Validators.required, Validators.pattern(/.*\S.*/)]],
      dueDate: [''],
      commodityItems: this.fb.array([this.createCommodityRow()]),
      remarks: [''],
      revisionReason: [''],
    });

    this.commodityRows = this.truckForm.get('commodityItems') as FormArray;

    this.truckForm
      .get('saudaId')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saudaId) => {
        if (this.isSaudaLinkedMode) {
          this.onLinkedSaudaChanged((saudaId as string | null) || '');
        } else if (this.targetEntryType === 'Brokerage') {
          this.onBrokerageSaudaChanged((saudaId as string | null) || '');
        }
      });

    this.truckForm
      .get('partyId')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (!this.isSaudaLinkedMode) {
          this.updatePartyWarehouses();
        }
      });

    this.truckForm.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.updateFormCalculations();
      });

    this.removeForm = this.fb.group({
      reason: ['', [Validators.required, Validators.minLength(5)]],
      confirmed: [false, Validators.requiredTrue],
    });
  }

  private updateEntryTypeValidators(): void {
    const saudaCtrl = this.truckForm.get('saudaId');
    const sellerCtrl = this.truckForm.get('sellerId');
    const buyerCtrl = this.truckForm.get('buyerId');
    const partyCtrl = this.truckForm.get('partyId');
    const whCtrl = this.truckForm.get('warehouseId');
    const firmCtrl = this.truckForm.get('firmId');

    saudaCtrl?.clearValidators();
    sellerCtrl?.clearValidators();
    buyerCtrl?.clearValidators();
    partyCtrl?.clearValidators();
    whCtrl?.clearValidators();
    firmCtrl?.clearValidators();

    if (this.isSaudaLinkedMode) {
      saudaCtrl?.setValidators([Validators.required]);
      whCtrl?.setValidators([Validators.required]);
    } else if (this.targetEntryType === 'Brokerage') {
      saudaCtrl?.setValidators([Validators.required]);
      firmCtrl?.setValidators([Validators.required]);
      sellerCtrl?.setValidators([Validators.required]);
      buyerCtrl?.setValidators([Validators.required]);
    } else if (this.targetEntryType === 'Unsold Sauda') {
      partyCtrl?.setValidators([Validators.required]);
      whCtrl?.setValidators([Validators.required]);
    } else {
      // Direct Entry
      firmCtrl?.setValidators([Validators.required]);
      partyCtrl?.setValidators([Validators.required]);
      whCtrl?.setValidators([Validators.required]);
    }

    saudaCtrl?.updateValueAndValidity({ emitEvent: false });
    sellerCtrl?.updateValueAndValidity({ emitEvent: false });
    buyerCtrl?.updateValueAndValidity({ emitEvent: false });
    partyCtrl?.updateValueAndValidity({ emitEvent: false });
    whCtrl?.updateValueAndValidity({ emitEvent: false });
    firmCtrl?.updateValueAndValidity({ emitEvent: false });
  }

  private createCommodityRow(item?: TruckCommodityLineItem): FormGroup {
    const initialQtl =
      item && item.actualWeight != null && item.actualWeight > 0
        ? this.getItemQuantityQtl(item)
        : null;
    const initialRate = item?.rate ?? item?.ratePerKg ?? null;
    const initialLineTotal =
      initialQtl && initialRate
        ? Number((initialQtl * 100 * Number(initialRate)).toFixed(2))
        : 0;

    const initialUoms =
      item?.uoms && item.uoms.length > 0
        ? item.uoms
        : item?.productId != null
          ? this.lookupProducts.find((p) => p.productId === Number(item.productId))
              ?.uoms || []
          : [];
    const initialUomId = item?.uomId ?? initialUoms[0]?.id ?? null;
    const initialPackagingUom =
      item?.packagingUom ||
      initialUoms
        .map((u) => u.name)
        .filter(Boolean)
        .join(', ') ||
      '';

    const row = this.fb.group({
      productId: [item?.productId ?? null, Validators.required],
      uomId: [initialUomId],
      packagingUom: [initialPackagingUom],
      packagingQty: [item?.packagingQty ?? null, [Validators.min(1)]],
      weightUom: ['Quintal'],
      actualWeight: [initialQtl, [Validators.required, Validators.min(0.001)]],
      rate: [initialRate, [Validators.required, Validators.min(0.01)]],
      lineTotal: [{ value: initialLineTotal, disabled: true }],
    });

    row
      .get('productId')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((prodId) => {
        const numProdId = prodId != null ? Number(prodId) : null;
        const saudaItem = numProdId
          ? this.selectedLinkedSauda?.commodityItems?.find(
              (c) => Number(c.productId) === numProdId,
            )
          : undefined;
        const prod = numProdId
          ? this.lookupProducts.find((p) => p.productId === numProdId)
          : undefined;
        const uomsList = saudaItem?.uoms?.length
          ? saudaItem.uoms
          : prod?.uoms || [];
        const nextUomId = saudaItem?.uomId ?? uomsList[0]?.id ?? null;
        const nextPackagingUom =
          saudaItem?.packagingUom ||
          uomsList
            .map((u) => u.name)
            .filter(Boolean)
            .join(', ') ||
          '';
        row.patchValue(
          { uomId: nextUomId, packagingUom: nextPackagingUom },
          { emitEvent: false },
        );
      });

    const syncRowTotal = () => {
      const qty = Number(row.get('actualWeight')?.value) || 0;
      const rate = Number(row.get('rate')?.value) || 0;
      row
        .get('lineTotal')
        ?.setValue(Number((qty * 100 * rate).toFixed(2)), { emitEvent: false });
      this.updateFormCalculations();
    };

    row
      .get('actualWeight')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(syncRowTotal);

    row
      .get('rate')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(syncRowTotal);

    return row;
  }

  getRowPackagingUomLabel(row: AbstractControl): string {
    const explicit = String(row.get('packagingUom')?.value || '').trim();
    if (explicit) return explicit;
    const prodId = row.get('productId')?.value;
    if (prodId != null) {
      const numProdId = Number(prodId);
      const saudaItem = this.selectedLinkedSauda?.commodityItems?.find(
        (c) => Number(c.productId) === numProdId,
      );
      if (saudaItem?.packagingUom) return saudaItem.packagingUom;
      if (saudaItem?.uoms?.length) {
        return saudaItem.uoms.map((u) => u.name).filter(Boolean).join(', ');
      }
      const prod = this.lookupProducts.find((p) => p.productId === numProdId);
      if (prod?.uoms?.length) {
        return prod.uoms.map((u) => u.name).filter(Boolean).join(', ');
      }
    }
    const uomId = row.get('uomId')?.value;
    if (uomId != null) {
      return (
        this.dynamicPackagingUoms.find((u) => u.id === Number(uomId))?.name || ''
      );
    }
    return '';
  }

  addCommodityRow(): void {
    this.commodityRows.push(this.createCommodityRow());
    this.updateFormCalculations();
  }

  removeCommodityRow(index: number): void {
    if (this.commodityRows.length > 1) {
      this.commodityRows.removeAt(index);
      this.updateFormCalculations();
    }
  }

  onPartyChanged(value?: number | null): void {
    this.selectedParty = value ?? null;
    this.truckForm.patchValue({ saudaId: null }, { emitEvent: false });
    this.selectedLinkedSauda = undefined;
    this.selectedSaudaCommodities = [];
    this.saudaSearchTerm = '';
    if (!this.isEditMode) {
      this.commodityRows.clear();
      this.commodityRows.push(this.createCommodityRow());
    }
    this.updatePartyWarehouses();
    this.updateFormCommodityOptions();
    this.updateFormCalculations();

    if (!this.selectedParty) {
      this.eligibleSaudasForForm = [];
      this.updateSaudaDropdownItems();
      return;
    }

    this.loadEligibleSaudasForForm();
  }

  private isBrokerageSaudaType(saudaType?: string | null): boolean {
    return saudaType === 'Brokerage' || saudaType === 'Direct Sale';
  }

  private loadBrokerageSaudas(includeSaudaId?: string): void {
    const targetIncludeId = includeSaudaId ? String(includeSaudaId) : '';
    const filterBrokerage = (list: TruckSaudaOption[]): TruckSaudaOption[] =>
      list.filter(
        (s) =>
          this.isBrokerageSaudaType(s.saudaType) &&
          (s.status !== 'Voided' || (targetIncludeId !== '' && s.id === targetIncludeId)),
      );

    this.brokerageSaudaOptions = filterBrokerage(this.allSaudas);
    this.isBrokerageSaudasLoading = true;

    this.truckService
      .getEligibleSaudas({
        entry_type: 'Brokerage',
        exclude_truck_id:
          this.isEditMode && this.selectedTruck ? this.selectedTruck.id : undefined,
        include_sauda_id: targetIncludeId || undefined,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isBrokerageSaudasLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          const rawItems = this.extractArrayFromResponse<Record<string, unknown>>(
            res,
            ['saudas'],
          );
          const mapped = rawItems.map((s) => this.mapSaudaOption(s));
          this.brokerageSaudaOptions = filterBrokerage(mapped);

          if (targetIncludeId) {
            const matched = this.brokerageSaudaOptions.find(
              (s) => s.id === targetIncludeId,
            );
            if (matched && !this.isEditMode) {
              this.applyBrokerageSaudaPrefill(matched);
            } else if (matched && this.isEditMode) {
              this.selectedLinkedSauda = matched;
            }
          }

          this.isBrokerageSaudasLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.isBrokerageSaudasLoading = false;
          this.cdr.detectChanges();
        },
      });
  }

  private applyBrokerageSaudaPrefill(sauda: TruckSaudaOption): void {
    const resolvedFirmId =
      sauda.firmId ??
      this.activeFirms.find(
        (f) => f.name.toLowerCase() === (sauda.clientFirm || '').toLowerCase(),
      )?.id ??
      null;

    if (
      resolvedFirmId &&
      sauda.clientFirm &&
      !this.activeFirms.some((f) => f.id === resolvedFirmId)
    ) {
      this.activeFirms = [
        ...this.activeFirms,
        { id: resolvedFirmId, name: sauda.clientFirm },
      ];
    }

    const resolvedSellerId =
      sauda.sellerId ??
      this.allSellerBuyerParties.find(
        (p) => p.name.toLowerCase() === (sauda.sellerName || '').toLowerCase(),
      )?.id ??
      null;

    if (
      resolvedSellerId &&
      sauda.sellerName &&
      !this.allSellerBuyerParties.some((p) => p.id === resolvedSellerId)
    ) {
      this.allSellerBuyerParties = [
        ...this.allSellerBuyerParties,
        { id: resolvedSellerId, name: sauda.sellerName },
      ];
    }

    const resolvedBuyerId =
      sauda.buyerId ??
      this.allSellerBuyerParties.find(
        (p) => p.name.toLowerCase() === (sauda.buyerName || '').toLowerCase(),
      )?.id ??
      null;

    if (
      resolvedBuyerId &&
      sauda.buyerName &&
      !this.allSellerBuyerParties.some((p) => p.id === resolvedBuyerId)
    ) {
      this.allSellerBuyerParties = [
        ...this.allSellerBuyerParties,
        { id: resolvedBuyerId, name: sauda.buyerName },
      ];
    }

    this.truckForm.patchValue(
      {
        firmId: resolvedFirmId,
        sellerId: resolvedSellerId,
        buyerId: resolvedBuyerId,
      },
      { emitEvent: false },
    );

    this.selectedLinkedSauda = sauda;
    this.selectedSaudaCommodities = sauda.commodityItems || [];
    this.selectedSaudaRemainingQtl = sauda.remainingQtyQtl;

    this.populateRowsFromSauda(sauda);
    this.updateFormCommodityOptions();
    this.updateFormCalculations();
    this.cdr.detectChanges();
  }

  get brokerageFirmDisplay(): string {
    if (this.selectedLinkedSauda?.clientFirm) {
      return this.selectedLinkedSauda.clientFirm;
    }
    const firmId = this.truckForm?.get('firmId')?.value;
    if (firmId == null) return '';
    return (
      this.activeFirms.find((f) => f.id === Number(firmId))?.name ||
      (this.isEditMode ? this.selectedTruck?.clientFirm || '' : '')
    );
  }

  get brokerageParty1Display(): string {
    if (this.selectedLinkedSauda?.sellerName) {
      return this.selectedLinkedSauda.sellerName;
    }
    const sellerId = this.truckForm?.get('sellerId')?.value;
    if (sellerId == null) return '';
    return (
      this.allSellerBuyerParties.find((p) => p.id === Number(sellerId))?.name ||
      (this.isEditMode ? this.selectedTruck?.sellerName || '' : '')
    );
  }

  get brokerageParty2Display(): string {
    if (this.selectedLinkedSauda?.buyerName) {
      return this.selectedLinkedSauda.buyerName;
    }
    const buyerId = this.truckForm?.get('buyerId')?.value;
    if (buyerId == null) return '';
    return (
      this.allSellerBuyerParties.find((p) => p.id === Number(buyerId))?.name ||
      (this.isEditMode ? this.selectedTruck?.buyerName || '' : '')
    );
  }

  private onBrokerageSaudaChanged(saudaId: string): void {
    const cleanId = saudaId ? String(saudaId) : '';
    if (!cleanId) {
      this.selectedLinkedSauda = undefined;
      this.selectedSaudaCommodities = [];
      this.truckForm.patchValue(
        { firmId: null, sellerId: null, buyerId: null },
        { emitEvent: false },
      );
      if (!this.isEditMode) {
        this.commodityRows.clear();
        this.commodityRows.push(this.createCommodityRow());
      }
      this.updateFormCommodityOptions();
      this.updateFormCalculations();
      return;
    }

    const sauda = this.getSaudaById(cleanId);
    if (sauda) {
      this.applyBrokerageSaudaPrefill(sauda);
    }

    if (
      !sauda ||
      !sauda.commodityItems?.length ||
      !sauda.firmId ||
      !sauda.sellerId ||
      !sauda.buyerId
    ) {
      this.saudaService
        .getSaudaById(cleanId)
        .pipe(
          takeUntilDestroyed(this.destroyRef),
          catchError(() => of(null)),
        )
        .subscribe((res) => {
          if (!res) return;
          const raw = (res?.data ?? res) as Record<string, unknown> | undefined;
          if (!raw || !raw['id']) return;
          const enriched = this.mapSaudaOption(raw);
          const idx = this.brokerageSaudaOptions.findIndex(
            (s) => s.id === enriched.id,
          );
          if (idx >= 0) {
            this.brokerageSaudaOptions = this.brokerageSaudaOptions.map((s) =>
              s.id === enriched.id ? enriched : s,
            );
          }
          if (
            this.targetEntryType === 'Brokerage' &&
            String(this.truckForm.get('saudaId')?.value || '') === cleanId
          ) {
            this.applyBrokerageSaudaPrefill(enriched);
          }
        });
    }
  }

  private populateRowsFromSauda(sauda: TruckSaudaOption): void {
    this.commodityRows.clear();
    for (const ci of sauda.commodityItems) {
      const ciQtl = this.getItemQuantityQtl(ci);
      const resolvedProductId =
        ci.productId ??
        this.allCommodityOptions.find(
          (o) => o.name.toLowerCase() === (ci.commodity || '').toLowerCase(),
        )?.value ??
        null;
      const prodUoms =
        resolvedProductId != null
          ? this.lookupProducts.find((p) => p.productId === resolvedProductId)
              ?.uoms || []
          : [];
      const uoms = ci.uoms?.length ? ci.uoms : prodUoms;
      const resolvedUomId = ci.uomId ?? uoms[0]?.id ?? null;
      const resolvedPackagingUom =
        ci.packagingUom ||
        uoms
          .map((u) => u.name)
          .filter(Boolean)
          .join(', ') ||
        '';
      const fallbackOriginalQtl = Number(ci.originalWeightQtl ?? 0) || 0;
      const weightForRow =
        this.targetEntryType === 'Brokerage'
          ? ciQtl > 0
            ? ciQtl
            : fallbackOriginalQtl
          : sauda.remainingQtyQtl > 0 && sauda.commodityItems.length === 1
            ? sauda.remainingQtyQtl
            : ciQtl;

      this.commodityRows.push(
        this.createCommodityRow({
          productId: resolvedProductId,
          uomId: resolvedUomId,
          uoms,
          commodity: ci.commodity,
          packagingUom: resolvedPackagingUom,
          packagingQty: ci.packagingQty || undefined,
          weightUom: 'Quintal',
          actualWeight: weightForRow,
          rate: ci.rate ?? ci.ratePerKg,
        }),
      );
    }
    if (this.commodityRows.length === 0) {
      this.commodityRows.push(this.createCommodityRow());
    }
  }

  private onLinkedSaudaChanged(saudaId: string): void {
    if (!saudaId) {
      this.selectedLinkedSauda = undefined;
      this.selectedSaudaCommodities = [];
      if (!this.isEditMode) {
        this.commodityRows.clear();
        this.commodityRows.push(this.createCommodityRow());
      }
      this.updatePartyWarehouses();
      this.updateFormCommodityOptions();
      this.updateFormCalculations();
      return;
    }

    const sauda = this.getSaudaById(saudaId);
    if (!sauda) return;

    this.selectedLinkedSauda = sauda;
    this.selectedSaudaCommodities = sauda.commodityItems || [];
    this.selectedSaudaRemainingQtl = sauda.remainingQtyQtl;

    if (!this.isEditMode) {
      this.populateRowsFromSauda(sauda);
    }
    this.updatePartyWarehouses();
    this.updateFormCommodityOptions();
    this.updateFormCalculations();
    this.refreshWarehouseStockCheck();
  }

  onWarehouseChanged(): void {
    const whId = String(this.truckForm.get('warehouseId')?.value || '');
    this.truckForm.patchValue({
      godownId: null,
      chamberId: null,
      stackId: null,
    });
    this.availableGodowns = whId
      ? this.godowns.filter((g) => g.warehouseId === whId)
      : [];
    this.availableChambers = [];
    this.availableStacks = [];
    this.updateFormCalculations();
    this.refreshWarehouseStockCheck();
  }

  onGodownChanged(): void {
    const gdId = String(this.truckForm.get('godownId')?.value || '');
    const gd = this.availableGodowns.find((g) => g.id === gdId);
    this.truckForm.patchValue({
      chamberId: null,
      stackId: null,
    });
    this.availableChambers = gd?.chambers || [];
    this.availableStacks = [];
  }

  onChamberChanged(): void {
    const chId = String(this.truckForm.get('chamberId')?.value || '');
    const ch = this.availableChambers.find((c) => c.id === chId);
    this.truckForm.patchValue({
      stackId: null,
    });
    this.availableStacks =
      this.chamberStacksMap[chId] ||
      (ch?.stackNumbers || []).map((sn) => ({ id: null, stackNo: sn }));
  }

  refreshWarehouseStockCheck(): void {
    const whId = String(this.truckForm?.get('warehouseId')?.value || '');
    if (this.targetEntryType !== 'Sales' || !whId) {
      this.availableWarehouseStockQtl = 0;
      return;
    }
    const rows = (this.commodityRows?.getRawValue() || []) as TruckCommodityFormRow[];
    const productIds = rows
      .map((r) => Number(r.productId))
      .filter((id) => id > 0);
    if (productIds.length === 0) {
      this.availableWarehouseStockQtl = 0;
      return;
    }

    const requests = productIds.map((pid) =>
      this.inventoryService
        .getStock({
          group_by: 'lot',
          warehouse_id: whId,
          product_id: pid,
          only_available: 1,
          per_page: 50,
        })
        .pipe(catchError(() => of(null))),
    );

    forkJoin(requests)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((responses) => {
        let totalQtl = 0;
        for (const res of responses) {
          if (!res) continue;
          const items = this.extractArrayFromResponse(res, ['lots', 'stock']);
          for (const it of items) {
            totalQtl +=
              Number(
                it['available_qtl'] ??
                  it['available_weight_qtl'] ??
                  it['quantity_qtl'] ??
                  it['qtl'] ??
                  0,
              ) || 0;
          }
        }
        this.availableWarehouseStockQtl = Number(totalQtl.toFixed(3));
        this.cdr.detectChanges();
      });
  }

  // ── Search, Filters & Pagination ──
  onLinkedSaudaFilterChange(value: string | null | undefined): void {
    this.linkedSaudaFilter = value || 'All';
    this.onSearch();
  }

  onSaudaTypeFilterChange(
    value: 'All' | TruckEntryType | null | undefined,
  ): void {
    this.saudaTypeFilter = value || 'All';
    this.onSearch();
  }

  onWarehouseFilterChange(value: string | null | undefined): void {
    this.warehouseFilter = value || 'All';
    this.onSearch();
  }

  onSearch(): void {
    if (this.fromDateFilter && this.toDateFilter && this.fromDateFilter > this.toDateFilter) {
      this.notificationService.show(
        'From Date cannot be later than To Date.',
        'error',
        3000,
      );
      return;
    }
    this.appliedSearchTerm = this.searchTerm.trim();
    this.appliedLinkedSaudaFilter = this.linkedSaudaFilter;
    this.appliedSaudaTypeFilter = this.saudaTypeFilter;
    this.appliedWarehouseFilter = this.warehouseFilter;
    this.appliedFromDateFilter = this.fromDateFilter;
    this.appliedToDateFilter = this.toDateFilter;
    this.showReset =
      this.appliedSearchTerm.length > 0 ||
      this.appliedLinkedSaudaFilter !== 'All' ||
      this.appliedSaudaTypeFilter !== 'All' ||
      this.appliedWarehouseFilter !== 'All' ||
      this.appliedFromDateFilter.length > 0 ||
      this.appliedToDateFilter.length > 0;
    this.page = 1;
    this.loadTrucks();
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.linkedSaudaFilter = 'All';
    this.saudaTypeFilter = 'All';
    this.warehouseFilter = 'All';
    this.fromDateFilter = '';
    this.toDateFilter = '';
    this.appliedSearchTerm = '';
    this.appliedLinkedSaudaFilter = 'All';
    this.appliedSaudaTypeFilter = 'All';
    this.appliedWarehouseFilter = 'All';
    this.appliedFromDateFilter = '';
    this.appliedToDateFilter = '';
    this.showReset = false;
    this.page = 1;
    this.loadTrucks();
  }

  updatePaginationSummary(): void {
    this.itemsPerPageCount =
      this.tableSize === 'all'
        ? Math.max(1, this.totalTrucks)
        : Number(this.tableSize);
    if (this.totalTrucks === 0) {
      this.showingStart = 0;
      this.showingEnd = 0;
    } else {
      this.showingStart = (this.page - 1) * this.itemsPerPageCount + 1;
      this.showingEnd = Math.min(
        this.page * this.itemsPerPageCount,
        this.totalTrucks,
      );
    }
  }

  onTableSizeChange(): void {
    this.page = 1;
    this.loadTrucks();
  }

  onTableDataChange(pageNumber: number): void {
    this.page = pageNumber;
    this.loadTrucks();
  }

  // ── Helpers for Form ──
  updateFormCalculations(): void {
    const saudaId =
      this.isSaudaLinkedMode || this.targetEntryType === 'Brokerage'
        ? this.truckForm?.get('saudaId')?.value
        : '';
    this.selectedLinkedSauda = saudaId ? this.getSaudaById(saudaId) : undefined;
    const whId = String(this.truckForm?.get('warehouseId')?.value || '');
    const whObj = this.allWarehouses.find((w) => w.id === whId);
    this.selectedWarehouse = whObj?.name || '';
    this.selectedSaudaCommodities =
      this.selectedLinkedSauda?.commodityItems || [];
    this.selectedSaudaRemainingQtl =
      this.selectedLinkedSauda?.remainingQtyQtl || 0;

    const rows = (this.truckForm?.getRawValue()?.commodityItems || []) as TruckCommodityFormRow[];
    this.formTotalWeightQtl = Number(
      rows
        .reduce((sum, r) => sum + (Number(r.actualWeight) || 0), 0)
        .toFixed(3),
    );
  }

  setEntryType(type: TruckEntryType): void {
    if (this.isEditMode || this.targetEntryType === type) return;
    this.targetEntryType = type;
    this.formError = '';
    this.selectedParty = null;
    this.selectedLinkedSauda = undefined;
    this.selectedSaudaCommodities = [];
    this.availableGodowns = [];
    this.availableChambers = [];
    this.availableStacks = [];
    this.updateEntryTypeValidators();

    this.truckForm.patchValue({
      saudaId: null,
      firmId: null,
      sellerId: null,
      buyerId: null,
      partyId: null,
      warehouseId: null,
      godownId: null,
      chamberId: null,
      stackId: null,
    });

    this.commodityRows.clear();
    this.commodityRows.push(this.createCommodityRow());

    this.eligibleSaudasForForm = [];
    this.updateSaudaDropdownItems();
    if (type === 'Brokerage') {
      this.loadBrokerageSaudas();
    }
    this.updatePartyWarehouses();
    this.updateFormCommodityOptions();

    this.truckForm.markAsUntouched();
    this.truckForm.markAsPristine();
    this.updateFormCalculations();
  }

  getSaudaById(saudaId: string): TruckSaudaOption | undefined {
    const idStr = String(saudaId);
    return (
      this.eligibleSaudasForForm.find((s) => s.id === idStr) ||
      this.brokerageSaudaOptions.find((s) => s.id === idStr) ||
      this.allSaudas.find((s) => s.id === idStr)
    );
  }

  // ── Navigation Between Listing / Details / Form ──
  backToListing(): void {
    this.viewMode = 'listing';
    this.formError = '';
  }

  openDetailsView(truck: TruckEntryRecord): void {
    this.selectedTruck = truck;
    this.activeDetailTab = 'details';
    this.viewMode = 'details';
    this.isDetailsLoading = true;

    this.truckService
      .getTruckById(truck.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isDetailsLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          const resData = res?.data as { truck?: Record<string, unknown> } | Record<string, unknown> | undefined;
          const item = (resData && !Array.isArray(resData) && 'truck' in resData ? resData['truck'] : resData) ?? res ?? null;
          if (item && typeof item === 'object' && !Array.isArray(item)) {
            this.selectedTruck = this.mapTruckItem(item as Record<string, unknown>);
          }
          this.isDetailsLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.isDetailsLoading = false;
          this.cdr.detectChanges();
        },
      });
  }

  openRevisionsTab(): void {
    this.activeDetailTab = 'revisions';
    if (!this.selectedTruck) return;

    this.isRevisionsLoading = true;
    this.truckService
      .getTruckRevisions(this.selectedTruck.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isRevisionsLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          const rawRevs = this.extractArrayFromResponse(res, ['revisions']);
          if (this.selectedTruck) {
            this.selectedTruck = {
              ...this.selectedTruck,
              revisions: rawRevs.map((r, idx) => this.mapRevisionItem(r, idx)),
            };
          }
          this.isRevisionsLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.isRevisionsLoading = false;
          this.cdr.detectChanges();
        },
      });
  }

  changeTruckStatus(truck: TruckEntryRecord, status: TruckStatus): void {
    if (this.isChangingStatus) return;
    this.isChangingStatus = true;

    this.truckService
      .changeTruckStatus(truck.id, status)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isChangingStatus = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.notificationService.show(
            res?.message || `Truck status updated to ${status}.`,
            'success',
            3000,
          );
          this.openDetailsView(truck);
          this.loadTrucks();
        },
        error: (err: { message?: string }) => {
          this.notificationService.show(
            err?.message || 'Failed to update truck status.',
            'error',
            3500,
          );
        },
      });
  }

  openCreateForm(
    preselectedSaudaId?: string,
    forceType?: TruckEntryType,
  ): void {
    const today = this.getLocalTodayDate();
    this.isEditMode = false;
    this.selectedTruck = null;
    this.formError = '';
    this.selectedParty = null;
    this.selectedLinkedSauda = undefined;
    this.selectedSaudaCommodities = [];
    this.saudaSearchTerm = '';
    this.availableGodowns = [];
    this.availableChambers = [];
    this.availableStacks = [];
    this.availableWarehouseStockQtl = 0;

    if (forceType) {
      this.targetEntryType = forceType;
    } else if (preselectedSaudaId) {
      const matched = this.getSaudaById(preselectedSaudaId);
      if (
        matched &&
        (matched.saudaType === 'Purchase' || matched.saudaType === 'Sales')
      ) {
        this.targetEntryType = matched.saudaType as TruckEntryType;
        this.selectedParty = matched.partyId;
      } else if (matched && this.isBrokerageSaudaType(matched.saudaType)) {
        this.targetEntryType = 'Brokerage';
      } else {
        this.targetEntryType = 'Purchase';
      }
    } else {
      this.targetEntryType = 'Purchase';
    }

    this.truckForm.reset({
      saudaId: preselectedSaudaId ? String(preselectedSaudaId) : null,
      firmId: null,
      sellerId: null,
      buyerId: null,
      partyId: null,
      warehouseId: null,
      godownId: null,
      chamberId: null,
      stackId: null,
      dispatchDate: today,
      vehicleNo: '',
      invoiceNo: '',
      dueDate: '',
      remarks: '',
      revisionReason: '',
    });

    this.commodityRows.clear();
    this.commodityRows.push(this.createCommodityRow());

    this.updateEntryTypeValidators();
    this.truckForm.get('revisionReason')?.clearValidators();
    this.truckForm.get('revisionReason')?.updateValueAndValidity();
    this.truckForm.markAsUntouched();
    this.truckForm.markAsPristine();

    if (this.isSaudaLinkedMode && (this.selectedParty || preselectedSaudaId)) {
      this.loadEligibleSaudasForForm(preselectedSaudaId);
    } else if (this.targetEntryType === 'Brokerage') {
      this.eligibleSaudasForForm = [];
      this.updateSaudaDropdownItems();
      this.loadBrokerageSaudas(preselectedSaudaId);
      if (preselectedSaudaId) {
        this.onBrokerageSaudaChanged(String(preselectedSaudaId));
      }
    } else {
      this.eligibleSaudasForForm = [];
      this.updateSaudaDropdownItems();
    }
    this.updatePartyWarehouses();
    this.updateFormCommodityOptions();

    this.updateFormCalculations();
    this.viewMode = 'form';
  }

  openEditForm(truck: TruckEntryRecord): void {
    if (truck.status === 'Removed') {
      this.notificationService.show(
        'Removed truck entries cannot be edited.',
        'error',
        3000,
      );
      return;
    }

    this.isEditMode = true;
    this.selectedTruck = truck;
    this.formError = '';
    this.saudaSearchTerm = '';
    this.viewMode = 'form';

    this.applyTruckToEditForm(truck);

    // Fetch latest truck detail from Show API before editing
    this.isDetailsLoading = true;
    this.truckService
      .getTruckById(truck.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isDetailsLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          const resData = res?.data as { truck?: Record<string, unknown> } | Record<string, unknown> | undefined;
          const item = (resData && !Array.isArray(resData) && 'truck' in resData ? resData['truck'] : resData) ?? res ?? null;
          if (item && typeof item === 'object' && !Array.isArray(item)) {
            const detailed = this.mapTruckItem(item as Record<string, unknown>);
            this.selectedTruck = detailed;
            this.applyTruckToEditForm(detailed);
          }
          this.isDetailsLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.isDetailsLoading = false;
          this.cdr.detectChanges();
        },
      });
  }

  private applyTruckToEditForm(truck: TruckEntryRecord): void {
    this.targetEntryType = this.getEntryType(truck);
    this.selectedParty = truck.partyId ?? null;

    const whId = String(truck.warehouseId || '');
    if (whId) {
      this.availableGodowns = this.godowns.filter((g) => g.warehouseId === whId);
      const gd = this.availableGodowns.find(
        (g) => g.id === String(truck.godownId || '') || g.name === truck.godownName,
      );
      this.availableChambers = gd?.chambers || [];
      const ch = this.availableChambers.find(
        (c) => c.id === String(truck.chamberId || '') || c.name === truck.chamberName,
      );
      const chId = ch?.id || String(truck.chamberId || '');
      this.availableStacks =
        this.chamberStacksMap[chId] ||
        (ch?.stackNumbers || []).map((sn) => ({ id: null, stackNo: sn }));
    } else {
      this.availableGodowns = [];
      this.availableChambers = [];
      this.availableStacks = [];
    }

    this.commodityRows.clear();
    for (const item of truck.commodityItems) {
      this.commodityRows.push(this.createCommodityRow(item));
    }
    if (this.commodityRows.length === 0) {
      this.commodityRows.push(this.createCommodityRow());
    }

    this.truckForm.patchValue(
      {
        saudaId: truck.saudaId ? String(truck.saudaId) : null,
        firmId: truck.firmId ?? null,
        sellerId: truck.sellerId ?? null,
        buyerId: truck.buyerId ?? null,
        partyId: truck.partyId ?? null,
        warehouseId: whId || null,
        godownId: truck.godownId ? String(truck.godownId) : null,
        chamberId: truck.chamberId ? String(truck.chamberId) : null,
        stackId: truck.stackId ?? null,
        dispatchDate: truck.dispatchDate,
        vehicleNo: truck.vehicleNo,
        invoiceNo: truck.invoiceNo || '',
        dueDate: truck.dueDate || '',
        remarks: truck.remarks || '',
        revisionReason: '',
      },
      { emitEvent: false },
    );

    this.updateEntryTypeValidators();
    this.truckForm
      .get('revisionReason')
      ?.setValidators([Validators.required, Validators.minLength(5)]);
    this.truckForm.get('revisionReason')?.updateValueAndValidity();

    if (this.isSaudaLinkedMode) {
      this.loadEligibleSaudasForForm(truck.saudaId);
    } else if (this.targetEntryType === 'Brokerage') {
      this.eligibleSaudasForForm = [];
      this.updateSaudaDropdownItems();
      this.loadBrokerageSaudas(truck.saudaId || undefined);
    } else {
      this.eligibleSaudasForForm = [];
      this.updateSaudaDropdownItems();
    }

    this.updatePartyWarehouses();
    this.updateFormCommodityOptions();
    this.updateFormCalculations();
    this.refreshWarehouseStockCheck();
  }

  private getInvalidFormFieldLabels(): string[] {
    const missing: string[] = [];
    if (this.truckForm.get('saudaId')?.invalid) {
      missing.push(this.targetEntryType === 'Brokerage' ? 'Sauda' : 'Linked Sauda');
    }
    if (this.truckForm.get('firmId')?.invalid) missing.push('Firm');
    if (this.truckForm.get('sellerId')?.invalid) missing.push('Party 1');
    if (this.truckForm.get('buyerId')?.invalid) missing.push('Party 2');
    if (this.truckForm.get('partyId')?.invalid) missing.push('Party');
    if (this.truckForm.get('dispatchDate')?.invalid) {
      missing.push('Truck Entry Date');
    }
    if (this.truckForm.get('vehicleNo')?.invalid) {
      missing.push('Truck Number (Vehicle No.)');
    }
    if (this.truckForm.get('invoiceNo')?.invalid) {
      missing.push('Invoice Number (Bill Number)');
    }
    if (this.truckForm.get('warehouseId')?.invalid) missing.push('Warehouse');
    if (this.truckForm.get('revisionReason')?.invalid) {
      missing.push('Reason for Revision (min 5 chars)');
    }

    this.commodityRows.controls.forEach((row, idx) => {
      const prefix =
        this.commodityRows.length > 1 ? `Row ${idx + 1} ` : '';
      if (row.get('productId')?.invalid) missing.push(`${prefix}Commodity`);
      if (row.get('uomId')?.invalid) missing.push(`${prefix}Packaging UOM`);
      if (row.get('actualWeight')?.invalid) {
        missing.push(`${prefix}Quantity (QTL)`);
      }
      if (row.get('rate')?.invalid) missing.push(`${prefix}Rate (₹/Kg)`);
      if (row.get('packagingQty')?.invalid) {
        missing.push(`${prefix}No. of Bags`);
      }
    });

    return missing;
  }

  submitTruckForm(isFinal: boolean = false): void {
    this.formError = '';
    if (this.isSubmitting) return;

    if (this.truckForm.invalid) {
      this.truckForm.markAllAsTouched();
      const missingFields = this.getInvalidFormFieldLabels();
      this.formError = missingFields.length
        ? `Please complete/fix required fields: ${missingFields.join(', ')}.`
        : 'Please complete all required fields cleanly before saving.';
      this.cdr.detectChanges();
      return;
    }

    const v = this.truckForm.getRawValue();

    if (this.targetEntryType === 'Brokerage') {
      if (!v.saudaId) {
        this.formError = 'Sauda is required for Brokerage Entry.';
        return;
      }
      if (!v.firmId) {
        this.formError = 'Firm is required for Brokerage Entry.';
        return;
      }
      if (!v.sellerId || !v.buyerId) {
        this.formError =
          'Both Party 1 and Party 2 are required for Brokerage Entry.';
        return;
      }
      if (Number(v.sellerId) === Number(v.buyerId)) {
        this.formError = 'Party 1 and Party 2 cannot be the same.';
        return;
      }
    }

    const sauda = this.isSaudaLinkedMode ? this.selectedLinkedSauda : undefined;
    const currentTotalQtl = this.currentTruckWeightQtl;

    if (this.isSaudaLinkedMode && !isFinal && sauda) {
      const remainingQtl = this.remainingBalanceQtl;
      if (currentTotalQtl > remainingQtl) {
        this.formError = `Current truck weight (${currentTotalQtl} QTL) exceeds remaining Sauda balance (${remainingQtl} QTL). If this completes the deal, click "Final Submit & Complete Sauda".`;
        return;
      }
    }

    if (this.isSaudaLinkedMode && isFinal && sauda) {
      const confirmed = window.confirm(
        `Are you sure you want to Final Submit?\n\nThis will mark Sauda ${sauda.saudaNo} as Completed with this truck load (${currentTotalQtl} QTL).`,
      );
      if (!confirmed) return;
    }

    const items: TruckItemPayload[] = ((v.commodityItems || []) as TruckCommodityFormRow[]).map((c) => ({
      product_id: Number(c.productId),
      uom_id: c.uomId ? Number(c.uomId) : null,
      packaging_qty:
        c.packagingQty != null && c.packagingQty !== ''
          ? Number(c.packagingQty)
          : null,
      weight_qtl: Number(c.actualWeight),
      rate_per_kg: Number(c.rate),
    }));

    const basePayload: TruckCreatePayload = {
      entry_type: this.targetEntryType,
      vehicle_no: String(v.vehicleNo || '')
        .trim()
        .toUpperCase(),
      invoice_no: String(v.invoiceNo || '').trim() || '',
      due_date: v.dueDate || '',
      dispatch_date: v.dispatchDate,
      remarks: String(v.remarks || '').trim() || '',
      warehouse_id: v.warehouseId ? Number(v.warehouseId) : null,
      godown_id: v.godownId ? Number(v.godownId) : null,
      godown_chamber_id: v.chamberId ? Number(v.chamberId) : null,
      godown_stack_id: v.stackId ? Number(v.stackId) : null,
      items,
    };

    if (this.isSaudaLinkedMode) {
      basePayload.sauda_id = v.saudaId ? Number(v.saudaId) : null;
      basePayload.party_id =
        sauda?.partyId ??
        (this.targetEntryType === 'Sales' ? sauda?.buyerId : sauda?.sellerId) ??
        this.selectedParty ??
        null;
      if (isFinal) {
        basePayload.is_final_submit = true;
      }
    } else if (this.targetEntryType === 'Brokerage') {
      basePayload.sauda_id = v.saudaId ? Number(v.saudaId) : null;
      basePayload.firm_id = v.firmId ? Number(v.firmId) : null;
      basePayload.seller_id = v.sellerId ? Number(v.sellerId) : null;
      basePayload.buyer_id = v.buyerId ? Number(v.buyerId) : null;
    } else if (this.targetEntryType === 'Unsold Sauda') {
      basePayload.party_id = v.partyId ? Number(v.partyId) : null;
    } else {
      // Direct Entry
      basePayload.firm_id = v.firmId ? Number(v.firmId) : null;
      basePayload.party_id = v.partyId ? Number(v.partyId) : null;
    }

    this.isSubmitting = true;
    const request$ =
      this.isEditMode && this.selectedTruck
        ? this.truckService.updateTruck(this.selectedTruck.id, {
            ...basePayload,
            reason: String(v.revisionReason || '').trim(),
            version: this.selectedTruck.version || 1,
          } as TruckUpdatePayload)
        : this.truckService.createTruck(basePayload);

    request$
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isSubmitting = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.notificationService.show(
            res?.message ||
              (this.isEditMode
                ? 'Truck entry updated successfully.'
                : 'Truck entry created successfully.'),
            'success',
            3000,
          );
          this.loadTrucks();
          if (this.isEditMode && this.selectedTruck) {
            this.openDetailsView(this.selectedTruck);
          } else {
            this.viewMode = 'listing';
          }
        },
        error: (err: { message?: string; error?: { message?: string } }) => {
          this.formError =
            err?.message ||
            err?.error?.message ||
            'Failed to save truck entry.';
        },
      });
  }

  // ── Screen 5: Removal Confirmation ──
  openRemoveModal(truck: TruckEntryRecord): void {
    this.selectedTruck = truck;
    this.removeError = '';
    this.removeForm.reset({ reason: '', confirmed: false });
    this.isRemoveOpen = true;
  }

  closeRemoveModal(): void {
    this.isRemoveOpen = false;
    this.removeError = '';
  }

  confirmRemoval(): void {
    this.removeError = '';
    if (!this.selectedTruck || this.isRemoving) return;

    if (this.selectedTruck.status === 'Delivered') {
      this.removeError = 'Delivered truck entries cannot be removed.';
      return;
    }

    if (this.removeForm.invalid) {
      this.removeForm.markAllAsTouched();
      this.removeError =
        'Enter a removal reason (min 5 characters) and check the confirmation box.';
      return;
    }

    const reason = String(this.removeForm.value.reason || '').trim();
    this.isRemoving = true;

    this.truckService
      .removeTruck(this.selectedTruck.id, reason)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isRemoving = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.notificationService.show(
            res?.message || 'Truck entry removed successfully.',
            'success',
            3000,
          );
          const truck = this.selectedTruck!;
          this.closeRemoveModal();
          this.loadTrucks();
          this.openDetailsView(truck);
        },
        error: (err: { message?: string; error?: { message?: string } }) => {
          this.removeError =
            err?.message ||
            err?.error?.message ||
            'Failed to remove truck entry.';
        },
      });
  }

  getRecordBadgeClass(status: string): string {
    return status === 'Removed' ? 'badge-red' : 'badge-green';
  }
}
