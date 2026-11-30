import { Component, DestroyRef, OnInit, inject } from '@angular/core';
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
import { combineLatest } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ChamberConfig,
  CommodityLineItem,
  FirmRecord,
  GodownRecord,
  InvCategoryRecord,
  InvProductRecord,
  InvSubCategoryRecord,
  PackagingUom,
  PackagingUomRecord,
  SaudaErpMockService,
  SaudaRecord,
  TruckEntryRecord,
  TruckEntryType,
  TruckStatus,
  WarehouseRecord,
  WeightUom,
} from 'src/app/core/services/sauda-erp-mock.service';
import { NotificationService } from 'src/app/core/services/notificationnew.service';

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
})
export class TruckManagementComponent implements OnInit {
  private fb = inject(FormBuilder);
  public erpService = inject(SaudaErpMockService);
  private notificationService = inject(NotificationService);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);

  viewMode: 'listing' | 'details' | 'form' = 'listing';
  activeDetailTab: 'details' | 'commodities' | 'revisions' = 'details';

  allTrucks: TruckEntryRecord[] = [];
  filteredTrucks: TruckEntryRecord[] = [];
  allSaudas: SaudaRecord[] = [];
  allWarehouses: WarehouseRecord[] = [];
  godowns: GodownRecord[] = [];
  activeFirms: FirmRecord[] = [];

  // 4-Level Location Cascades for Form
  availableGodowns: GodownRecord[] = [];
  availableChambers: ChamberConfig[] = [];
  availableStacks: string[] = [];

  // Party, Commodity & Sauda Options
  allPartyOptions: string[] = [];
  allSellerBuyerParties: string[] = [];
  allCommodityOptions: Array<{ value: string; label: string }> = [];
  selectedParty: string | null = null;
  saudaSearchTerm: string = '';
  saudaUnsoldFilter: 'all' | 'unsold' | 'regular' = 'all';

  // Listing Filters (applied on Search click)
  searchTerm = '';
  linkedSaudaFilter = 'All';
  saudaTypeFilter: 'All' | TruckEntryType = 'All';
  warehouseFilter = 'All';
  entryDateFilter = '';

  appliedSearchTerm = '';
  appliedLinkedSaudaFilter = 'All';
  appliedSaudaTypeFilter: 'All' | TruckEntryType = 'All';
  appliedWarehouseFilter = 'All';
  appliedEntryDateFilter = '';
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
  dynamicPackagingUoms: PackagingUomRecord[] = [];
  readonly packagingUoms: PackagingUom[] = [
    'Bag',
    'Crate',
    'Box',
    'Carton',
    'Sack',
    'Loose',
  ];
  readonly weightUoms: WeightUom[] = ['KG', 'QTL', 'MT'];

  getPackagingCapacity(name: string): number {
    const pkg = this.dynamicPackagingUoms.find(
      (p) => p.name.toLowerCase() === (name || '').toLowerCase(),
    );
    return pkg?.bagQuantity ?? 50;
  }

  // Summary & Pagination properties
  activeTrucksList: TruckEntryRecord[] = [];
  purchaseLinkedCount: number = 0;
  salesLinkedCount: number = 0;
  deliveredCount: number = 0;
  inTransitCount: number = 0;
  brokerageLinkedCount: number = 0;
  unlinkedInwardCount: number = 0;

  itemsPerPageCount: number = 10;
  showingStart: number = 0;
  showingEnd: number = 0;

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
  eligibleSaudasForForm: SaudaRecord[] = [];
  selectedWarehouse: string = '';
  availableWarehouseStockMt: number = 0;
  selectedLinkedSauda: SaudaRecord | undefined = undefined;
  selectedSaudaCommodities: CommodityLineItem[] = [];
  selectedSaudaRemainingMt: number = 0;
  formTotalWeightMt: number = 0;

  // Post-Save Visibility Modal State
  showSaveSuccessModal = false;
  saveSuccessData: {
    entryNo: string;
    vehicleNo: string;
    loadedQtyMt: number;
    saudaNo: string;
    saudaId: string;
    partyName: string;
    totalSaudaQtyMt: number;
    dispatchedSoFarMt: number;
    remainingBalanceMt: number;
    isFinal: boolean;
    saudaStatus: string;
  } | null = null;

  get isSaudaLinkedMode(): boolean {
    return (
      this.targetEntryType === 'Purchase' || this.targetEntryType === 'Sales'
    );
  }

  get selectedTruckSauda(): SaudaRecord | undefined {
    return this.selectedTruck && this.selectedTruck.saudaId
      ? this.getSaudaById(this.selectedTruck.saudaId)
      : undefined;
  }

  getEntryType(truck: TruckEntryRecord): TruckEntryType {
    if (truck.entryType) return truck.entryType;
    if (truck.saudaType === 'Direct Sale') return 'Brokerage';
    return truck.saudaType as TruckEntryType;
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
    }
  }

  getSaudaFulfilledQty(saudaId: string): number {
    return Number(
      this.allTrucks
        .filter((t) => t.saudaId === saudaId && t.status !== 'Removed')
        .reduce((sum, t) => sum + Number(t.loadedQtyMt || 0), 0)
        .toFixed(3),
    );
  }

  getSaudaRemainingQty(saudaId: string): number {
    const s = this.getSaudaById(saudaId);
    if (!s) return 0;
    return Math.max(
      0,
      Number((s.quantityMt - this.getSaudaFulfilledQty(saudaId)).toFixed(3)),
    );
  }

  getSaudaRemainingQtl(saudaId: string): number {
    return Number((this.getSaudaRemainingQty(saudaId) * 10).toFixed(3));
  }

  getItemQuantityQtl(item: CommodityLineItem): number {
    const wt = Number(item.actualWeight || 0);
    if (item.weightUom === 'KG') return Number((wt / 100).toFixed(3));
    if (item.weightUom === 'Quintal') return Number(wt.toFixed(3));
    return Number((wt * 10).toFixed(3));
  }

  getRowLineTotal(row: AbstractControl): number {
    const qty = Number(row.get('actualWeight')?.value) || 0;
    const rate = Number(row.get('rate')?.value) || 0;
    return Number((qty * rate).toFixed(2));
  }

  getItemLineTotal(item: CommodityLineItem): number {
    if (item.lineTotal !== undefined && item.lineTotal !== null) {
      return Number(item.lineTotal);
    }
    return Number(
      (this.getItemQuantityQtl(item) * (Number(item.rate) || 0)).toFixed(2),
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
    return Number(
      (this.selectedTruck.commodityItems || [])
        .reduce((sum, item) => sum + this.getItemLineTotal(item), 0)
        .toFixed(2),
    );
  }

  closeSuccessModalAndGoToListing(): void {
    this.showSaveSuccessModal = false;
    this.saveSuccessData = null;
    this.viewMode = 'listing';
  }

  closeSuccessModalAndViewTruck(): void {
    const id = this.saveSuccessData?.entryNo;
    this.showSaveSuccessModal = false;
    this.saveSuccessData = null;
    if (id) {
      const truck = this.allTrucks.find((t) => t.entryNo === id || t.id === id);
      if (truck) {
        this.openDetailsView(truck);
        return;
      }
    }
    this.viewMode = 'listing';
  }

  closeSuccessModalAndAddNext(): void {
    const saudaId = this.saveSuccessData?.saudaId;
    this.showSaveSuccessModal = false;
    this.saveSuccessData = null;
    if (saudaId) {
      this.openCreateForm(saudaId);
    } else {
      this.openCreateForm();
    }
  }

  // ── Live Quantity Tracking Getters (QTL) ──
  get totalSaudaQtyMt(): number {
    return this.selectedLinkedSauda?.quantityMt || 0;
  }

  get dispatchedSoFarMt(): number {
    if (!this.selectedLinkedSauda) return 0;
    return Number(
      this.allTrucks
        .filter(
          (t) =>
            t.saudaId === this.selectedLinkedSauda?.id &&
            t.status !== 'Removed' &&
            (!this.isEditMode || t.id !== this.selectedTruck?.id),
        )
        .reduce((sum, t) => sum + Number(t.loadedQtyMt || 0), 0)
        .toFixed(3),
    );
  }

  get remainingBalanceMt(): number {
    return Number(
      Math.max(0, this.totalSaudaQtyMt - this.dispatchedSoFarMt).toFixed(3),
    );
  }

  get remainingBalanceQtl(): number {
    return Number((this.remainingBalanceMt * 10).toFixed(3));
  }

  get currentTruckWeightMt(): number {
    return this.formTotalWeightMt;
  }

  get currentTruckWeightQtl(): number {
    return Number((this.formTotalWeightMt * 10).toFixed(3));
  }

  get availableWarehouseStockQtl(): number {
    return Number((this.availableWarehouseStockMt * 10).toFixed(3));
  }

  get projectedTotalMt(): number {
    return Number(
      (this.dispatchedSoFarMt + this.currentTruckWeightMt).toFixed(3),
    );
  }

  get projectedTotalQtl(): number {
    return Number((this.projectedTotalMt * 10).toFixed(3));
  }

  get totalSaudaQtyQtl(): number {
    return Number((this.totalSaudaQtyMt * 10).toFixed(3));
  }

  get filteredSaudasForParty(): SaudaRecord[] {
    let list = this.allSaudas.filter((s) => {
      if (
        s.status === 'Voided' ||
        s.saudaType === 'Brokerage' ||
        s.saudaType === 'Forward'
      ) {
        return false;
      }
      if (this.isSaudaLinkedMode && s.saudaType !== this.targetEntryType) {
        return false;
      }
      if (this.isEditMode && s.id === this.selectedTruck?.saudaId) return true;
      if (s.status === 'Completed') return false;
      return true;
    });

    if (this.selectedParty) {
      const p = this.selectedParty.trim().toLowerCase();
      list = list.filter(
        (s) =>
          (s.partyName && s.partyName.trim().toLowerCase() === p) ||
          (s.sellerName && s.sellerName.trim().toLowerCase() === p) ||
          (s.buyerName && s.buyerName.trim().toLowerCase() === p),
      );
    }

    if (this.saudaUnsoldFilter === 'unsold') {
      list = list.filter((s) => Boolean(s.isUnsold));
    } else if (this.saudaUnsoldFilter === 'regular') {
      list = list.filter((s) => !s.isUnsold);
    }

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

  getCommodityOptionsForRow(
    currentCommodity?: string,
  ): Array<{ value: string; label: string }> {
    const base = this.isSaudaLinkedMode
      ? this.selectedSaudaCommodities.map((c) => ({
          value: c.commodity,
          label: c.commodity,
        }))
      : this.allCommodityOptions;

    if (currentCommodity && !base.some((o) => o.value === currentCommodity)) {
      return [...base, { value: currentCommodity, label: currentCommodity }];
    }
    return base;
  }

  ngOnInit(): void {
    this.initForms();

    combineLatest([
      this.erpService.trucks$,
      this.erpService.saudas$,
      this.erpService.warehouses$,
      this.erpService.packagingUoms$,
      this.erpService.godowns$,
      this.erpService.sellers$,
      this.erpService.buyers$,
      this.erpService.firms$,
      this.erpService.invProducts$,
      this.erpService.invSubCategories$,
      this.erpService.invCategories$,
    ])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(
        ([
          trucks,
          saudas,
          warehouses,
          pkgs,
          godowns,
          sellers,
          buyers,
          firms,
          invProducts,
          invSubCategories,
          invCategories,
        ]) => {
          this.allTrucks = trucks;
          this.allSaudas = saudas;
          this.allWarehouses = warehouses.filter((w) => w.isActive);
          this.dynamicPackagingUoms = (pkgs || []).filter((p) => p.isActive);
          this.godowns = godowns || [];
          this.activeFirms = (firms || []).filter((f) => f.isActive);

          const partySet = new Set<string>();
          (sellers || [])
            .filter((s) => s.isActive)
            .forEach((s) => partySet.add(s.name.trim()));
          (buyers || [])
            .filter((b) => b.isActive)
            .forEach((b) => partySet.add(b.name.trim()));
          this.allSellerBuyerParties = Array.from(partySet)
            .filter((p) => p.length > 0)
            .sort();

          this.buildCommodityOptions(
            invProducts,
            invSubCategories,
            invCategories,
          );
          this.updatePartyOptions();
          this.applyFilters();
          if (this.selectedTruck) {
            this.selectedTruck =
              trucks.find((t) => t.id === this.selectedTruck!.id) || null;
          }
        },
      );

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

  private buildCommodityOptions(
    invProducts: InvProductRecord[],
    invSubCategories: InvSubCategoryRecord[],
    invCategories: InvCategoryRecord[],
  ): void {
    const subMap = new Map(invSubCategories.map((s) => [s.id, s]));
    const catMap = new Map(invCategories.map((c) => [c.id, c]));
    const options: Array<{ value: string; label: string }> = [];
    const seen = new Set<string>();

    for (const prod of invProducts) {
      if (!prod.isActive) continue;
      const sub = subMap.get(prod.subCategoryId);
      const cat = sub ? catMap.get(sub.categoryId) : undefined;
      if (cat && !cat.isActive) continue;
      if (cat && cat.name.toLowerCase().includes('packaging')) continue;

      const value = (prod.commodityName || prod.name).trim();
      if (!value || seen.has(value)) continue;
      seen.add(value);
      const catName = cat?.name || 'Inventory';
      const label =
        prod.commodityName && prod.commodityName !== prod.name
          ? `${prod.commodityName} — ${prod.name} (${catName})`
          : `${prod.name} (${catName})`;
      options.push({ value, label });
    }
    this.allCommodityOptions = options;
  }

  updatePartyOptions(): void {
    const set = new Set<string>();
    for (const s of this.allSaudas) {
      if (
        s.status !== 'Voided' &&
        s.saudaType !== 'Brokerage' &&
        s.saudaType !== 'Forward'
      ) {
        if (s.partyName) set.add(s.partyName.trim());
        if (s.sellerName) set.add(s.sellerName.trim());
        if (s.buyerName) set.add(s.buyerName.trim());
      }
    }
    this.allPartyOptions = Array.from(set)
      .filter((p) => p.length > 0)
      .sort();
  }

  private initForms(): void {
    const today = new Date().toISOString().slice(0, 10);
    this.truckForm = this.fb.group({
      saudaId: [''],
      clientFirm: [''],
      sellerName: [null as string | null],
      buyerName: [null as string | null],
      partyName: [null as string | null],
      warehouse: ['', Validators.required],
      warehouseId: [''],
      godownName: [''],
      chamberName: [''],
      stackNumber: [''],
      dispatchDate: [today, Validators.required],
      vehicleNo: [
        '',
        [
          Validators.required,
          Validators.pattern(
            /^[A-Za-z]{2}[-\s]?\d{1,2}[-\s]?[A-Za-z]{1,3}[-\s]?\d{4}$/,
          ),
        ],
      ],
      invoiceNo: [''],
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
          this.onLinkedSaudaChanged(saudaId as string);
        }
      });

    this.truckForm.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.updateFormCalculations();
      });

    this.removeForm = this.fb.group({
      reason: ['', [Validators.required, Validators.minLength(10)]],
      confirmed: [false, Validators.requiredTrue],
    });
  }

  private updateEntryTypeValidators(): void {
    const saudaCtrl = this.truckForm.get('saudaId');
    const sellerCtrl = this.truckForm.get('sellerName');
    const buyerCtrl = this.truckForm.get('buyerName');
    const whCtrl = this.truckForm.get('warehouse');
    const firmCtrl = this.truckForm.get('clientFirm');

    saudaCtrl?.clearValidators();
    sellerCtrl?.clearValidators();
    buyerCtrl?.clearValidators();
    whCtrl?.clearValidators();
    firmCtrl?.clearValidators();

    if (this.isSaudaLinkedMode) {
      saudaCtrl?.setValidators([Validators.required]);
      whCtrl?.setValidators([Validators.required]);
    } else if (this.targetEntryType === 'Brokerage') {
      sellerCtrl?.setValidators([Validators.required]);
      buyerCtrl?.setValidators([Validators.required]);
    } else {
      // Unsold Sauda & Direct Entry
      whCtrl?.setValidators([Validators.required]);
      firmCtrl?.setValidators([Validators.required]);
    }

    saudaCtrl?.updateValueAndValidity({ emitEvent: false });
    sellerCtrl?.updateValueAndValidity({ emitEvent: false });
    buyerCtrl?.updateValueAndValidity({ emitEvent: false });
    whCtrl?.updateValueAndValidity({ emitEvent: false });
    firmCtrl?.updateValueAndValidity({ emitEvent: false });
  }

  private createCommodityRow(item?: CommodityLineItem): FormGroup {
    let initialQtl: number | null = null;
    if (item && item.actualWeight != null && item.actualWeight > 0) {
      if (item.weightUom === 'KG')
        initialQtl = Number((item.actualWeight / 100).toFixed(3));
      else if (item.weightUom === 'Quintal')
        initialQtl = Number(item.actualWeight);
      else initialQtl = Number((item.actualWeight * 10).toFixed(3));
    }

    const initialRate = item?.rate ?? null;
    const initialLineTotal =
      initialQtl && initialRate
        ? Number((initialQtl * Number(initialRate)).toFixed(2))
        : 0;

    const row = this.fb.group({
      commodity: [item?.commodity || '', Validators.required],
      packagingUom: [item?.packagingUom || 'Bag'],
      packagingQty: [
        item?.packagingQty ?? null,
        [Validators.required, Validators.min(1)],
      ],
      weightUom: ['Quintal'],
      actualWeight: [initialQtl, [Validators.required, Validators.min(0.001)]],
      rate: [initialRate, [Validators.required, Validators.min(0.01)]],
      lineTotal: [{ value: initialLineTotal, disabled: true }],
    });

    const syncRowTotal = () => {
      const qty = Number(row.get('actualWeight')?.value) || 0;
      const rate = Number(row.get('rate')?.value) || 0;
      row
        .get('lineTotal')
        ?.setValue(Number((qty * rate).toFixed(2)), { emitEvent: false });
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

  onPartyChanged(value?: string | null): void {
    if (value !== undefined) {
      this.selectedParty = value || null;
    }
    const currentSaudaId = this.truckForm.get('saudaId')?.value;
    if (currentSaudaId) {
      const s = this.getSaudaById(currentSaudaId);
      if (
        s &&
        this.selectedParty &&
        s.partyName !== this.selectedParty &&
        s.sellerName !== this.selectedParty &&
        s.buyerName !== this.selectedParty
      ) {
        this.truckForm.patchValue({ saudaId: '' });
      }
    }
  }

  onUnsoldFilterChanged(value: 'all' | 'unsold' | 'regular'): void {
    this.saudaUnsoldFilter = value;
    const curId = this.truckForm.get('saudaId')?.value;
    if (curId && !this.filteredSaudasForParty.some((s) => s.id === curId)) {
      const next = this.filteredSaudasForParty[0];
      this.truckForm.patchValue({ saudaId: next?.id || '' });
    }
  }

  private onLinkedSaudaChanged(saudaId: string): void {
    if (!saudaId) {
      this.selectedLinkedSauda = undefined;
      this.selectedSaudaCommodities = [];
      this.commodityRows.clear();
      this.commodityRows.push(this.createCommodityRow());
      this.updateFormCalculations();
      return;
    }
    const sauda = this.getSaudaById(saudaId);
    if (!sauda) return;
    this.selectedLinkedSauda = sauda;
    if (!this.selectedParty) {
      this.selectedParty = sauda.partyName;
    }
    this.targetEntryType = sauda.saudaType as TruckEntryType;
    this.selectedSaudaCommodities = sauda.commodityItems || [];

    if (!this.isEditMode) {
      this.commodityRows.clear();
      const remainingMt = this.erpService.getRemainingQtyMt(sauda.id);
      const remainingQtl = Number((remainingMt * 10).toFixed(3));
      for (const ci of sauda.commodityItems) {
        const ciQtl = this.getItemQuantityQtl(ci);
        this.commodityRows.push(
          this.createCommodityRow({
            commodity: ci.commodity,
            packagingUom: ci.packagingUom || 'Bag',
            packagingQty: ci.packagingQty || undefined,
            weightUom: 'Quintal',
            actualWeight: remainingQtl > 0 ? remainingQtl : ciQtl,
            rate: ci.rate ?? ci.ratePerKg,
          }),
        );
      }
      if (this.commodityRows.length === 0) {
        this.commodityRows.push(this.createCommodityRow());
      }
    }
    this.updateFormCalculations();
  }

  onWarehouseChanged(): void {
    const whName = this.truckForm.get('warehouse')?.value;
    const wh = this.allWarehouses.find(
      (w) => w.name === whName || w.id === whName,
    );
    this.truckForm.patchValue({
      warehouseId: wh?.id || '',
      godownName: '',
      chamberName: '',
      stackNumber: '',
    });
    if (wh) {
      this.availableGodowns = this.godowns.filter(
        (g) =>
          g.warehouseId === wh.id ||
          g.warehouseName.toLowerCase() === wh.name.toLowerCase(),
      );
    } else {
      this.availableGodowns = [];
    }
    this.availableChambers = [];
    this.availableStacks = [];
    this.updateFormCalculations();
  }

  onGodownChanged(): void {
    const gdName = this.truckForm.get('godownName')?.value;
    const gd = this.availableGodowns.find((g) => g.name === gdName);
    this.truckForm.patchValue({
      chamberName: '',
      stackNumber: '',
    });
    this.availableChambers = gd?.chambers || [];
    this.availableStacks = [];
  }

  onChamberChanged(): void {
    const chName = this.truckForm.get('chamberName')?.value;
    const ch = this.availableChambers.find((c) => c.name === chName);
    this.truckForm.patchValue({
      stackNumber: '',
    });
    this.availableStacks = ch?.stackNumbers || [];
  }

  // ── Search, Filters & Pagination ──
  onSearch(): void {
    this.appliedSearchTerm = this.searchTerm.trim();
    this.appliedLinkedSaudaFilter = this.linkedSaudaFilter;
    this.appliedSaudaTypeFilter = this.saudaTypeFilter;
    this.appliedWarehouseFilter = this.warehouseFilter;
    this.appliedEntryDateFilter = this.entryDateFilter;
    this.showReset =
      this.appliedSearchTerm.length > 0 ||
      this.appliedLinkedSaudaFilter !== 'All' ||
      this.appliedSaudaTypeFilter !== 'All' ||
      this.appliedWarehouseFilter !== 'All' ||
      this.appliedEntryDateFilter.length > 0;
    this.page = 1;
    this.applyFilters();
  }

  applyFilters(): void {
    const q = this.appliedSearchTerm.toLowerCase();
    this.filteredTrucks = this.allTrucks.filter((t) => {
      const matchesQuery =
        !q ||
        t.entryNo.toLowerCase().includes(q) ||
        t.vehicleNo.toLowerCase().includes(q) ||
        t.commodities.toLowerCase().includes(q) ||
        (t.invoiceNo && t.invoiceNo.toLowerCase().includes(q)) ||
        (t.partyName && t.partyName.toLowerCase().includes(q)) ||
        (t.warehouse && t.warehouse.toLowerCase().includes(q));
      const matchesSauda =
        this.appliedLinkedSaudaFilter === 'All' ||
        t.saudaId === this.appliedLinkedSaudaFilter;
      const matchesType =
        this.appliedSaudaTypeFilter === 'All' ||
        (this.appliedSaudaTypeFilter === 'Unsold Sauda'
          ? this.getEntryType(t) === 'Unsold Sauda' ||
            Boolean(this.getSaudaById(t.saudaId)?.isUnsold)
          : this.getEntryType(t) === this.appliedSaudaTypeFilter);
      const matchesWarehouse =
        this.appliedWarehouseFilter === 'All' ||
        t.warehouse === this.appliedWarehouseFilter;
      const matchesDate =
        !this.appliedEntryDateFilter ||
        t.dispatchDate === this.appliedEntryDateFilter;
      return (
        matchesQuery &&
        matchesSauda &&
        matchesType &&
        matchesWarehouse &&
        matchesDate
      );
    });
    this.updateSummaryAndPagination();
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.linkedSaudaFilter = 'All';
    this.saudaTypeFilter = 'All';
    this.warehouseFilter = 'All';
    this.entryDateFilter = '';
    this.appliedSearchTerm = '';
    this.appliedLinkedSaudaFilter = 'All';
    this.appliedSaudaTypeFilter = 'All';
    this.appliedWarehouseFilter = 'All';
    this.appliedEntryDateFilter = '';
    this.showReset = false;
    this.page = 1;
    this.applyFilters();
  }

  updateSummaryAndPagination(): void {
    this.activeTrucksList = this.allTrucks.filter(
      (t) => t.status !== 'Removed',
    );
    this.purchaseLinkedCount = this.activeTrucksList.filter(
      (t) => this.getEntryType(t) === 'Purchase',
    ).length;
    this.salesLinkedCount = this.activeTrucksList.filter(
      (t) => this.getEntryType(t) === 'Sales',
    ).length;
    this.deliveredCount = this.activeTrucksList.filter(
      (t) => t.status === 'Delivered',
    ).length;
    this.inTransitCount = this.activeTrucksList.filter(
      (t) => t.status === 'In Transit' || t.status === 'Loaded',
    ).length;
    this.brokerageLinkedCount = this.activeTrucksList.filter(
      (t) => this.getEntryType(t) === 'Brokerage',
    ).length;
    this.unlinkedInwardCount = this.activeTrucksList.filter(
      (t) =>
        this.getEntryType(t) === 'Unsold Sauda' ||
        this.getEntryType(t) === 'Direct Entry',
    ).length;

    this.itemsPerPageCount =
      this.tableSize === 'all'
        ? Math.max(1, this.filteredTrucks.length)
        : Number(this.tableSize);
    if (this.filteredTrucks.length === 0) {
      this.showingStart = 0;
      this.showingEnd = 0;
    } else {
      this.showingStart = (this.page - 1) * this.itemsPerPageCount + 1;
      this.showingEnd = Math.min(
        this.page * this.itemsPerPageCount,
        this.filteredTrucks.length,
      );
    }
  }

  onTableSizeChange(): void {
    this.page = 1;
    this.updateSummaryAndPagination();
  }

  onTableDataChange(pageNumber: number): void {
    this.page = pageNumber;
    this.updateSummaryAndPagination();
  }

  // ── Helpers for Form ──
  updateFormCalculations(): void {
    if (this.isSaudaLinkedMode) {
      this.eligibleSaudasForForm = this.allSaudas.filter((s) => {
        if (
          s.status === 'Voided' ||
          s.saudaType === 'Brokerage' ||
          s.saudaType === 'Direct Sale' ||
          s.saudaType === 'Forward'
        ) {
          return false;
        }
        if (s.saudaType !== this.targetEntryType) return false;
        const available = this.erpService.getRemainingQtyMt(
          s.id,
          this.isEditMode ? this.selectedTruck?.id : undefined,
        );
        return available > 0 || s.id === this.truckForm?.get('saudaId')?.value;
      });
    } else {
      this.eligibleSaudasForForm = [];
    }

    const saudaId = this.isSaudaLinkedMode
      ? this.truckForm?.get('saudaId')?.value
      : '';
    this.selectedLinkedSauda = saudaId ? this.getSaudaById(saudaId) : undefined;
    this.selectedWarehouse = this.truckForm?.get('warehouse')?.value || '';
    this.selectedSaudaCommodities =
      this.selectedLinkedSauda?.commodityItems || [];

    this.selectedSaudaRemainingMt = saudaId
      ? this.erpService.getRemainingQtyMt(
          saudaId,
          this.isEditMode ? this.selectedTruck?.id : undefined,
        )
      : 0;

    const rows = (this.truckForm?.getRawValue()?.commodityItems ||
      []) as CommodityLineItem[];
    this.formTotalWeightMt = this.erpService.computeTotalWeightMt(rows);

    const sauda = this.selectedLinkedSauda;
    const wh = this.selectedWarehouse;
    if (!sauda || !wh || rows.length === 0) {
      this.availableWarehouseStockMt = 0;
    } else {
      let totalAvail = 0;
      for (const item of rows) {
        if (!item.commodity) continue;
        let avail = this.erpService.getWarehouseCommodityStock(
          sauda.clientFirm,
          wh,
          item.commodity,
        );
        if (
          this.isEditMode &&
          this.selectedTruck &&
          (this.selectedTruck.warehouse || '').trim().toLowerCase() ===
            wh.trim().toLowerCase()
        ) {
          const prev = this.selectedTruck.commodityItems.find(
            (ci) =>
              ci.commodity.trim().toLowerCase() ===
              item.commodity.trim().toLowerCase(),
          );
          if (prev) {
            avail += this.erpService.convertItemToMt(prev);
          }
        }
        totalAvail += avail;
      }
      this.availableWarehouseStockMt = Number(totalAvail.toFixed(3));
    }
  }

  setEntryType(type: TruckEntryType): void {
    if (this.isEditMode || this.targetEntryType === type) return;
    this.targetEntryType = type;
    this.saudaUnsoldFilter = 'all';
    this.formError = '';
    this.updateEntryTypeValidators();

    if (type === 'Purchase' || type === 'Sales') {
      this.selectedParty = null;
      const firstAvailable = this.allSaudas.find(
        (s) =>
          s.status !== 'Voided' &&
          s.status !== 'On Hold' &&
          s.saudaType === type &&
          this.erpService.getRemainingQtyMt(s.id) > 0,
      );
      this.truckForm.patchValue({
        saudaId: firstAvailable?.id || '',
        sellerName: null,
        buyerName: null,
        partyName: null,
      });
      if (firstAvailable) {
        this.onLinkedSaudaChanged(firstAvailable.id);
      } else {
        this.selectedLinkedSauda = undefined;
        this.selectedSaudaCommodities = [];
        this.commodityRows.clear();
        this.commodityRows.push(this.createCommodityRow());
      }
      if (!this.truckForm.get('warehouse')?.value && this.allWarehouses[0]) {
        this.truckForm.patchValue({
          warehouse: this.allWarehouses[0].name,
          warehouseId: this.allWarehouses[0].id,
        });
        this.onWarehouseChanged();
      }
    } else {
      this.selectedLinkedSauda = undefined;
      this.selectedSaudaCommodities = [];
      this.selectedParty = null;
      this.truckForm.patchValue({
        saudaId: '',
        sellerName: null,
        buyerName: null,
        partyName: null,
        clientFirm:
          this.truckForm.get('clientFirm')?.value ||
          this.activeFirms[0]?.name ||
          '',
      });
      if (type === 'Brokerage') {
        this.truckForm.patchValue({
          warehouse: '',
          warehouseId: '',
          godownName: '',
          chamberName: '',
          stackNumber: '',
        });
        this.availableGodowns = [];
        this.availableChambers = [];
        this.availableStacks = [];
      } else if (
        !this.truckForm.get('warehouse')?.value &&
        this.allWarehouses[0]
      ) {
        this.truckForm.patchValue({
          warehouse: this.allWarehouses[0].name,
          warehouseId: this.allWarehouses[0].id,
        });
        this.onWarehouseChanged();
      }
      this.commodityRows.clear();
      this.commodityRows.push(this.createCommodityRow());
    }
    this.truckForm.markAsUntouched();
    this.truckForm.markAsPristine();
    this.updateFormCalculations();
  }

  getSaudaById(saudaId: string): SaudaRecord | undefined {
    return this.allSaudas.find((s) => s.id === saudaId);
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
  }

  openCreateForm(
    preselectedSaudaId?: string,
    forceType?: TruckEntryType,
  ): void {
    const today = new Date().toISOString().slice(0, 10);
    this.isEditMode = false;
    this.selectedTruck = null;
    this.formError = '';
    this.selectedParty = null;
    this.saudaSearchTerm = '';
    this.saudaUnsoldFilter = 'all';
    this.availableGodowns = [];
    this.availableChambers = [];
    this.availableStacks = [];

    let targetSauda: SaudaRecord | undefined;
    if (preselectedSaudaId) {
      targetSauda = this.allSaudas.find((s) => s.id === preselectedSaudaId);
      if (
        targetSauda &&
        (targetSauda.saudaType === 'Brokerage' ||
          targetSauda.saudaType === 'Direct Sale' ||
          targetSauda.saudaType === 'Forward')
      ) {
        this.notificationService.show(
          'Selected Sauda type is not eligible for truck fulfilment.',
          'error',
          4000,
        );
        targetSauda = undefined;
      }
    }

    if (targetSauda) {
      this.targetEntryType = targetSauda.saudaType as TruckEntryType;
      this.selectedParty = targetSauda.partyName;
    } else if (forceType) {
      this.targetEntryType = forceType;
    } else {
      this.targetEntryType = 'Purchase';
    }

    if (!targetSauda && this.isSaudaLinkedMode) {
      targetSauda = this.allSaudas.find(
        (s) =>
          s.status !== 'Voided' &&
          s.status !== 'On Hold' &&
          s.saudaType === this.targetEntryType &&
          this.erpService.getRemainingQtyMt(s.id) > 0,
      );
      if (targetSauda) {
        this.selectedParty = targetSauda.partyName;
      }
    }

    const defaultWhRec =
      this.targetEntryType === 'Brokerage' ? undefined : this.allWarehouses[0];
    const defaultWh = defaultWhRec?.name || '';
    if (defaultWhRec) {
      this.availableGodowns = this.godowns.filter(
        (g) =>
          g.warehouseId === defaultWhRec.id ||
          g.warehouseName.toLowerCase() === defaultWhRec.name.toLowerCase(),
      );
    }

    this.truckForm.reset({
      saudaId: targetSauda?.id || '',
      clientFirm: this.activeFirms[0]?.name || '',
      sellerName: null,
      buyerName: null,
      partyName: null,
      warehouse: defaultWh,
      warehouseId: defaultWhRec?.id || '',
      godownName: '',
      chamberName: '',
      stackNumber: '',
      dispatchDate: today,
      vehicleNo: '',
      invoiceNo: '',
      dueDate: '',
      remarks: '',
      revisionReason: '',
    });

    this.commodityRows.clear();
    if (targetSauda && targetSauda.commodityItems.length > 0) {
      const remainingQtl = Number(
        (this.erpService.getRemainingQtyMt(targetSauda.id) * 10).toFixed(3),
      );
      for (const ci of targetSauda.commodityItems) {
        this.commodityRows.push(
          this.createCommodityRow({
            commodity: ci.commodity,
            packagingUom: ci.packagingUom || 'Bag',
            packagingQty: ci.packagingQty || undefined,
            weightUom: 'Quintal',
            actualWeight:
              remainingQtl > 0 ? remainingQtl : this.getItemQuantityQtl(ci),
            rate: ci.rate ?? ci.ratePerKg,
          }),
        );
      }
    } else {
      this.commodityRows.push(this.createCommodityRow());
    }

    this.updateEntryTypeValidators();
    this.truckForm.get('revisionReason')?.clearValidators();
    this.truckForm.get('revisionReason')?.updateValueAndValidity();
    this.truckForm.markAsUntouched();
    this.truckForm.markAsPristine();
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
    this.targetEntryType = this.getEntryType(truck);
    this.selectedParty = truck.partyName || null;
    this.saudaSearchTerm = '';
    this.saudaUnsoldFilter = 'all';
    this.formError = '';

    const wh = this.allWarehouses.find(
      (w) => w.name === truck.warehouse || w.id === truck.warehouseId,
    );
    if (wh) {
      this.availableGodowns = this.godowns.filter(
        (g) =>
          g.warehouseId === wh.id ||
          g.warehouseName.toLowerCase() === wh.name.toLowerCase(),
      );
      const gd = this.availableGodowns.find((g) => g.name === truck.godownName);
      this.availableChambers = gd?.chambers || [];
      const ch = this.availableChambers.find(
        (c) => c.name === truck.chamberName,
      );
      this.availableStacks = ch?.stackNumbers || [];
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

    this.truckForm.patchValue({
      saudaId: truck.saudaId || '',
      clientFirm: truck.clientFirm || this.activeFirms[0]?.name || '',
      sellerName: truck.sellerName || null,
      buyerName: truck.buyerName || null,
      partyName:
        this.targetEntryType === 'Unsold Sauda' ||
        this.targetEntryType === 'Direct Entry'
          ? truck.partyName || null
          : null,
      warehouse: truck.warehouse || '',
      warehouseId: truck.warehouseId || '',
      godownName: truck.godownName || '',
      chamberName: truck.chamberName || '',
      stackNumber: truck.stackNumber || '',
      dispatchDate: truck.dispatchDate,
      vehicleNo: truck.vehicleNo,
      invoiceNo: truck.invoiceNo || '',
      dueDate: truck.dueDate || '',
      remarks: truck.remarks,
      revisionReason: '',
    });

    this.updateEntryTypeValidators();
    this.truckForm
      .get('revisionReason')
      ?.setValidators([Validators.required, Validators.minLength(5)]);
    this.truckForm.get('revisionReason')?.updateValueAndValidity();
    this.updateFormCalculations();
    this.viewMode = 'form';
  }

  submitTruckForm(isFinal: boolean = false): void {
    this.formError = '';
    if (this.truckForm.invalid) {
      this.truckForm.markAllAsTouched();
      this.formError =
        'Please complete all required fields cleanly (Commodity, Quantity in QTL, Rate, Number of Bags, Truck Number & Date).';
      return;
    }

    const v = this.truckForm.getRawValue();

    if (this.targetEntryType === 'Brokerage') {
      if (!v.sellerName || !v.buyerName) {
        this.formError =
          'Both Seller Party and Buyer Party are required for Brokerage Entry.';
        return;
      }
      if (
        v.sellerName.trim().toLowerCase() === v.buyerName.trim().toLowerCase()
      ) {
        this.formError = 'Seller Party and Buyer Party cannot be the same.';
        return;
      }
    }

    const sauda = this.isSaudaLinkedMode ? this.selectedLinkedSauda : undefined;
    const currentTotalQtl = this.currentTruckWeightQtl;

    if (this.isSaudaLinkedMode && !isFinal && sauda) {
      const remainingQtl = Number(
        (
          this.erpService.getRemainingQtyMt(
            sauda.id,
            this.isEditMode ? this.selectedTruck?.id : undefined,
          ) * 10
        ).toFixed(3),
      );
      if (currentTotalQtl > remainingQtl) {
        this.formError = `Current truck weight (${currentTotalQtl} QTL) exceeds remaining Sauda balance (${remainingQtl} QTL). If this completes the deal, click "Final Submit & Complete Sauda".`;
        return;
      }
    }

    if (this.isSaudaLinkedMode && isFinal && sauda) {
      const confirmed = window.confirm(
        `Are you sure you want to Final Submit?\n\nThis will adjust Sauda ${sauda.saudaNo} to the actual total fulfilled quantity of ${this.projectedTotalQtl} QTL (Original was ${this.totalSaudaQtyQtl} QTL) and mark the Sauda as Completed.`,
      );
      if (!confirmed) return;
    }

    const payload = {
      entryType: this.targetEntryType,
      saudaId: this.isSaudaLinkedMode ? v.saudaId : '',
      clientFirm: v.clientFirm || this.activeFirms[0]?.name || '',
      sellerName:
        this.targetEntryType === 'Brokerage'
          ? (v.sellerName || '').trim()
          : (v.partyName || '').trim(),
      buyerName:
        this.targetEntryType === 'Brokerage' ? (v.buyerName || '').trim() : '',
      partyName:
        this.targetEntryType === 'Brokerage'
          ? `${(v.sellerName || '').trim()} / ${(v.buyerName || '').trim()}`
          : this.isSaudaLinkedMode
            ? this.selectedParty || sauda?.partyName
            : (v.partyName || '').trim(),
      warehouse: (v.warehouse || '').trim(),
      warehouseId: v.warehouseId || '',
      godownName: (v.godownName || '').trim(),
      chamberName: (v.chamberName || '').trim(),
      stackNumber: (v.stackNumber || '').trim(),
      dispatchDate: v.dispatchDate,
      expectedArrivalDate: v.dispatchDate,
      vehicleNo: v.vehicleNo.trim().toUpperCase(),
      invoiceNo: (v.invoiceNo || '').trim(),
      dueDate: v.dueDate || '',
      status: (this.isSaudaLinkedMode && isFinal
        ? 'Delivered'
        : 'In Transit') as TruckStatus,
      freightRatePerMt: this.selectedTruck?.freightRatePerMt || 1100,
      advancePaid: this.selectedTruck?.advancePaid || 0,
      isFinalSubmit: this.isSaudaLinkedMode ? isFinal : false,
      commodityItems: (v.commodityItems || []).map((c: any) => {
        const actualWeight = Number(c.actualWeight);
        const rate = Number(c.rate) || 0;
        return {
          commodity: c.commodity,
          packagingUom: (c.packagingUom || 'Bag') as PackagingUom,
          packagingQty: Number(c.packagingQty) || 0,
          weightUom: 'Quintal' as WeightUom,
          actualWeight,
          rate,
          lineTotal: Number((actualWeight * rate).toFixed(2)),
        };
      }),
      remarks: (v.remarks || '').trim(),
    };

    const result =
      this.isEditMode && this.selectedTruck
        ? this.erpService.updateTruck(
            this.selectedTruck.id,
            payload,
            v.revisionReason,
          )
        : this.erpService.createTruck(payload);

    if (!result.ok) {
      this.formError = result.message;
      this.notificationService.show(result.message, 'error', 3500);
      return;
    }

    this.notificationService.show(result.message, 'success', 3000);
    if (this.isEditMode && this.selectedTruck) {
      this.viewMode = 'details';
    } else {
      this.viewMode = 'listing';
    }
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
    if (!this.selectedTruck) return;

    if (this.selectedTruck.status === 'Delivered') {
      this.removeError = 'Delivered truck entries cannot be removed.';
      return;
    }

    if (this.removeForm.invalid) {
      this.removeForm.markAllAsTouched();
      this.removeError =
        'Enter a removal reason (min 10 characters) and check the confirmation box.';
      return;
    }

    const result = this.erpService.removeTruck(
      this.selectedTruck.id,
      this.removeForm.value.reason,
    );

    if (!result.ok) {
      this.removeError = result.message;
      this.notificationService.show(result.message, 'error', 3500);
      return;
    }

    this.notificationService.show(result.message, 'success', 3000);
    this.closeRemoveModal();
  }

  getRecordBadgeClass(status: string): string {
    return status === 'Removed' ? 'badge-red' : 'badge-green';
  }
}
