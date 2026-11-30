import { CommonModule, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { NgxPaginationModule } from 'ngx-pagination';
import { combineLatest } from 'rxjs';
import {
  ChamberConfig,
  CommodityRecord,
  FirmRecord,
  GodownRecord,
  InvCategoryRecord,
  InvProductRecord,
  InvSubCategoryRecord,
  InventoryRecord,
  PackagingUom,
  PackagingUomRecord,
  SaudaErpMockService,
  StockAdjustmentRecord,
  StockMovementRecord,
  WarehouseRecord,
} from '../../../core/services/sauda-erp-mock.service';
import { NotificationService } from '../../../core/services/notificationnew.service';

export interface CommodityWarehouseLot {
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

export interface CommodityPartyShare {
  partyName: string;
  warehouses: string[];
  totalUnits: number;
  totalWeightMt: number;
  percentage: number;
}

export interface CommodityGroupedRecord {
  commodity: string;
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
})
export class InventoryComponent implements OnInit {
  protected readonly Math = Math;
  private readonly erp = inject(SaudaErpMockService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notification = inject(NotificationService);

  // Active Tab
  activeTab: 'current-stock' | 'adjustments' | 'history' = 'current-stock';

  // Role Switcher & Access Scope (UC-INV-01, UC-INV-06, Cross-Use-Case Rules)
  currentActorRole:
    | 'Operations Executive (Maker)'
    | 'Business Owner / Admin (Checker)' = 'Business Owner / Admin (Checker)';
  currentActorName = 'Rajesh Sharma';
  readonly assignedPrimaryFirm = 'Desert Fresh Traders';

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

  stockAdjustments: StockAdjustmentRecord[] = [];
  filteredAdjustments: StockAdjustmentRecord[] = [];

  stockMovements: StockMovementRecord[] = [];
  filteredMovements: StockMovementRecord[] = [];

  warehouses: WarehouseRecord[] = [];
  godowns: GodownRecord[] = [];
  parties: string[] = [];
  commodities: CommodityRecord[] = [];
  commodityFilterOptions: Array<{ label: string; value: string }> = [
    { label: 'All Commodities', value: 'All' },
  ];
  partyFilterOptions: Array<{ label: string; value: string }> = [
    { label: 'All Parties', value: 'All' },
  ];
  firms: FirmRecord[] = [];
  products: InvProductRecord[] = [];
  categories: InvCategoryRecord[] = [];
  subCategories: InvSubCategoryRecord[] = [];
  packagingUomRecords: PackagingUomRecord[] = [
    {
      id: 'PUOM-001',
      name: 'Bag',
      bagQuantity: 50,
      unit: 'Kg',
      isActive: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'PUOM-002',
      name: 'Crate',
      bagQuantity: 20,
      unit: 'Kg',
      isActive: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'PUOM-003',
      name: 'Box',
      bagQuantity: 25,
      unit: 'Kg',
      isActive: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'PUOM-004',
      name: 'Carton',
      bagQuantity: 30,
      unit: 'Kg',
      isActive: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'PUOM-005',
      name: 'Sack',
      bagQuantity: 100,
      unit: 'Kg',
      isActive: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'PUOM-006',
      name: 'Loose',
      bagQuantity: 1,
      unit: 'Kg',
      isActive: true,
      createdAt: '',
      updatedAt: '',
    },
  ];

  readonly packagingUoms: PackagingUom[] = [
    'Bag',
    'Crate',
    'Box',
    'Carton',
    'Sack',
    'Loose',
  ];
  readonly tableSizes: Array<number | 'all'> = [10, 25, 50, 'all'];

  // ── Tab 1: Current Stock Filters & State (UC-INV-01) ──
  stockSearchTerm = '';
  appliedStockSearchTerm = '';
  stockWarehouseFilter = 'All';
  stockCommodityFilter = 'All';
  stockUomFilter = 'All';
  stockAvailabilityFilter: 'All' | 'Available Stock' | 'Zero Stock' = 'All';
  stockFirmFilter = 'All';
  stockPartyFilter = 'All';
  showStockReset = false;
  stockPage = 1;
  stockTableSize: number | 'all' = 10;

  // ── Tab 2: Adjustments State (UC-INV-04 & UC-INV-05) ──
  adjSubView: 'pending' | 'history' = 'pending';
  adjSearchTerm = '';
  appliedAdjSearchTerm = '';
  adjWarehouseFilter = 'All';
  adjFirmFilter = 'All';
  adjPartyFilter = 'All';
  showAdjReset = false;
  adjPage = 1;
  adjTableSize: number | 'all' = 10;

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
  availableGodowns: GodownRecord[] = [];
  availableChambers: ChamberConfig[] = [];
  availableStacks: string[] = [];

  createAdjForm = {
    clientFirm: '',
    partyName: '',
    warehouseId: '',
    godownId: '',
    chamberId: '',
    stackNumber: '',
    commodity: '',
    productId: '',
    adjustmentType: 'Increase' as 'Increase' | 'Decrease',
    packagingUom: 'Bag' as PackagingUom,
    quantity: null as number | null,
    totalWeightMt: null as number | null,
    reason: '',
    adjustmentDate: '',
  };

  // Review Adjustment Modal (UC-INV-05)
  showReviewAdjModal = false;
  selectedAdj: StockAdjustmentRecord | null = null;
  reviewError = '';
  isRejecting = false;
  rejectionReasonInput = '';

  // ── Tab 3: Movement History Filters & State (UC-INV-06) ──
  movSearchTerm = '';
  appliedMovSearchTerm = '';
  movFirmFilter = 'All';
  movPartyFilter = 'All';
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

  ngOnInit(): void {
    // Inventory stream
    this.erp.inventory$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => {
        this.inventoryList = list;
        this.applyStockFilters();
      });

    // Stock Adjustments stream
    this.erp.stockAdjustments$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => {
        this.stockAdjustments = list;
        this.applyAdjFilters();
      });

    // Stock Movements stream
    this.erp.stockMovements$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => {
        this.stockMovements = list;
        this.applyMovFilters();
      });

    // Warehouses stream
    this.erp.warehouses$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => {
        this.warehouses = list;
      });

    // Godowns stream
    this.erp.godowns$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => {
        this.godowns = list.filter((g) => g.isActive);
      });

    // Parties stream
    combineLatest([this.erp.sellers$, this.erp.buyers$])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([sellers, buyers]) => {
        const set = new Set<string>();
        sellers.filter((s) => s.isActive).forEach((s) => set.add(s.name));
        buyers.filter((b) => b.isActive).forEach((b) => set.add(b.name));
        this.parties = Array.from(set).sort();
        if (this.parties.length === 0) {
          this.parties = [
            'Sharma Grain Traders',
            'Desert Fresh Traders',
            'Rajasthan Agro Traders',
            'Kota Grain Mandi Agency',
          ];
        }
        this.partyFilterOptions = [
          { label: 'All Parties', value: 'All' },
          ...this.parties.map((p) => ({ label: p, value: p })),
        ];
      });

    // Commodities stream
    this.erp.commodities$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => {
        this.commodities = list.filter((c) => c.isActive);
        this.commodityFilterOptions = [
          { label: 'All Commodities', value: 'All' },
          ...this.commodities.map((c) => ({ label: c.name, value: c.name })),
        ];
      });

    // Firms stream
    this.erp.firms$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => {
        this.firms = list.filter((f) => f.isActive);
      });

    // Products stream
    this.erp.invProducts$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => {
        this.products = list;
      });

    // Categories & sub-categories
    this.erp.invCategories$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => {
        this.categories = list;
      });

    this.erp.invSubCategories$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => {
        this.subCategories = list;
      });

    this.erp.packagingUoms$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => {
        this.packagingUomRecords = list.filter((u) => u.isActive);
      });
  }

  // ── Actor Role Toggle ──
  switchActorRole(
    role: 'Operations Executive (Maker)' | 'Business Owner / Admin (Checker)',
  ): void {
    this.currentActorRole = role;
    this.isChecker =
      this.currentActorRole === 'Business Owner / Admin (Checker)';
    this.isMaker = this.currentActorRole === 'Operations Executive (Maker)';
    if (this.isMaker) {
      this.currentActorName = 'Amit Patel';
      this.stockFirmFilter = this.assignedPrimaryFirm;
      this.adjFirmFilter = this.assignedPrimaryFirm;
      this.movFirmFilter = this.assignedPrimaryFirm;
    } else {
      this.currentActorName = 'Rajesh Sharma';
    }
    this.notification.show(`Switched active role to: ${role}`, 'info', 2500);
    this.applyStockFilters();
    this.applyAdjFilters();
    this.applyMovFilters();
  }

  setActiveTab(tab: 'current-stock' | 'adjustments' | 'history'): void {
    this.activeTab = tab;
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
      (i) => i.availableUnits <= 0 || i.availableWeightMt <= 0,
    ).length;
  }

  onStockTableSizeChange(): void {
    this.stockPage = 1;
    this.updateStockKpis();
  }

  onStockFilterSelect(
    field: 'stockCommodityFilter' | 'stockPartyFilter',
    value: string | null | undefined,
  ): void {
    this[field] = value || 'All';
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
    this.applyStockFilters();
  }

  resetStockFilters(): void {
    this.stockSearchTerm = '';
    this.appliedStockSearchTerm = '';
    this.stockWarehouseFilter = 'All';
    this.stockCommodityFilter = 'All';
    this.stockUomFilter = 'All';
    this.stockAvailabilityFilter = 'All';
    this.stockPartyFilter = 'All';
    this.stockFirmFilter = this.isMaker ? this.assignedPrimaryFirm : 'All';
    this.showStockReset = false;
    this.stockPage = 1;
    this.applyStockFilters();
  }

  applyStockFilters(): void {
    const term = this.appliedStockSearchTerm;
    this.filteredInventory = this.inventoryList.filter((item) => {
      // Role scope: Maker restricted to primary firm
      if (this.isMaker && item.clientFirm !== this.assignedPrimaryFirm) {
        return false;
      }
      if (
        this.isChecker &&
        this.stockFirmFilter !== 'All' &&
        item.clientFirm !== this.stockFirmFilter
      ) {
        return false;
      }
      if (this.stockPartyFilter !== 'All') {
        const partyLower = this.stockPartyFilter.toLowerCase();
        const matchesParty =
          (item.partyName && item.partyName.toLowerCase() === partyLower) ||
          item.clientFirm.toLowerCase() === partyLower;
        if (!matchesParty) return false;
      }

      // Warehouse filter
      if (
        this.stockWarehouseFilter !== 'All' &&
        item.warehouseId !== this.stockWarehouseFilter &&
        item.warehouseName !== this.stockWarehouseFilter
      ) {
        return false;
      }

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
      const isZero = item.availableUnits <= 0 || item.availableWeightMt <= 0;
      if (this.stockAvailabilityFilter === 'Available Stock' && isZero) {
        return false;
      }
      if (this.stockAvailabilityFilter === 'Zero Stock' && !isZero) {
        return false;
      }

      // Text search
      if (!term) return true;
      return (
        item.warehouseName.toLowerCase().includes(term) ||
        (item.godownName || '').toLowerCase().includes(term) ||
        (item.chamberName || '').toLowerCase().includes(term) ||
        (item.stackNumber || '').toLowerCase().includes(term) ||
        (item.partyName || '').toLowerCase().includes(term) ||
        item.clientFirm.toLowerCase().includes(term) ||
        item.commodity.toLowerCase().includes(term) ||
        (item.productName || '').toLowerCase().includes(term) ||
        (item.categoryName || '').toLowerCase().includes(term)
      );
    });
    this.updateStockKpis();
  }

  // ── Tab 2: Stock Adjustments Helpers & Workflow (UC-INV-04 & UC-INV-05) ──
  pendingAdjustmentsCount: number = 0;
  adjPageSize: number = 10;

  updateAdjKpis(): void {
    this.pendingAdjustmentsCount = this.stockAdjustments.filter(
      (a) => a.status === 'Pending Approval',
    ).length;
    this.adjPageSize =
      this.adjTableSize === 'all'
        ? Math.max(this.filteredAdjustments.length, 1)
        : this.adjTableSize;
  }

  onAdjTableSizeChange(): void {
    this.adjPage = 1;
    this.updateAdjKpis();
  }

  setAdjSubView(view: 'pending' | 'history'): void {
    this.adjSubView = view;
    this.adjPage = 1;
    this.applyAdjFilters();
  }

  onAdjSearch(): void {
    this.appliedAdjSearchTerm = (this.adjSearchTerm || '').trim().toLowerCase();
    this.adjPage = 1;
    this.showAdjReset =
      !!this.appliedAdjSearchTerm ||
      this.adjWarehouseFilter !== 'All' ||
      this.adjPartyFilter !== 'All' ||
      (this.isChecker && this.adjFirmFilter !== 'All');
    this.applyAdjFilters();
  }

  resetAdjFilters(): void {
    this.adjSearchTerm = '';
    this.appliedAdjSearchTerm = '';
    this.adjWarehouseFilter = 'All';
    this.adjPartyFilter = 'All';
    this.adjFirmFilter = this.isMaker ? this.assignedPrimaryFirm : 'All';
    this.showAdjReset = false;
    this.adjPage = 1;
    this.applyAdjFilters();
  }

  applyAdjFilters(): void {
    const term = this.appliedAdjSearchTerm;
    this.filteredAdjustments = this.stockAdjustments.filter((adj) => {
      // Sub-view: Pending vs History
      if (this.adjSubView === 'pending' && adj.status !== 'Pending Approval') {
        return false;
      }
      if (this.adjSubView === 'history' && adj.status === 'Pending Approval') {
        return false;
      }

      // Role scope
      if (this.isMaker && adj.clientFirm !== this.assignedPrimaryFirm) {
        return false;
      }
      if (
        this.isChecker &&
        this.adjFirmFilter !== 'All' &&
        adj.clientFirm !== this.adjFirmFilter
      ) {
        return false;
      }
      if (this.adjPartyFilter !== 'All') {
        const partyLower = this.adjPartyFilter.toLowerCase();
        const matchesParty =
          (adj.partyName && adj.partyName.toLowerCase() === partyLower) ||
          adj.clientFirm.toLowerCase() === partyLower;
        if (!matchesParty) return false;
      }

      // Warehouse
      if (
        this.adjWarehouseFilter !== 'All' &&
        adj.warehouseId !== this.adjWarehouseFilter &&
        adj.warehouseName !== this.adjWarehouseFilter
      ) {
        return false;
      }

      // Text search
      if (!term) return true;
      return (
        adj.adjNo.toLowerCase().includes(term) ||
        adj.commodity.toLowerCase().includes(term) ||
        adj.warehouseName.toLowerCase().includes(term) ||
        (adj.godownName || '').toLowerCase().includes(term) ||
        (adj.chamberName || '').toLowerCase().includes(term) ||
        (adj.stackNumber || '').toLowerCase().includes(term) ||
        (adj.partyName || '').toLowerCase().includes(term) ||
        adj.clientFirm.toLowerCase().includes(term) ||
        adj.makerName.toLowerCase().includes(term) ||
        adj.reason.toLowerCase().includes(term)
      );
    });
    this.updateAdjKpis();
  }

  // 4-Level Location cascade handlers
  onWarehouseChange(): void {
    const whId = this.createAdjForm.warehouseId;
    this.availableGodowns = this.godowns.filter((g) => g.warehouseId === whId);
    this.createAdjForm.godownId = '';
    this.availableChambers = [];
    this.createAdjForm.chamberId = '';
    this.availableStacks = [];
    this.createAdjForm.stackNumber = '';
  }

  onGodownChange(): void {
    const gdId = this.createAdjForm.godownId;
    const gd = this.availableGodowns.find((g) => g.id === gdId);
    this.availableChambers = gd?.chambers || [];
    this.createAdjForm.chamberId = '';
    this.availableStacks = [];
    this.createAdjForm.stackNumber = '';
  }

  onChamberChange(): void {
    const chId = this.createAdjForm.chamberId;
    const ch = this.availableChambers.find((c) => c.id === chId);
    this.availableStacks = ch?.stackNumbers || [];
    this.createAdjForm.stackNumber = '';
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

    // Get movement history for this commodity
    const commLower = group.commodity.trim().toLowerCase();
    this.selectedCommodityMovements = this.stockMovements
      .filter((m) => (m.commodity || '').trim().toLowerCase() === commLower)
      .sort((a, b) =>
        (b.movementDate || '').localeCompare(a.movementDate || ''),
      );

    this.showCommodityModal = true;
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

  // Create Adjustment Modal (UC-INV-04)
  openCreateAdjModal(preset?: InventoryRecord): void {
    this.createAdjError = '';
    const today = new Date().toISOString().slice(0, 10);
    const defaultParty =
      preset?.partyName ||
      preset?.clientFirm ||
      this.parties[0] ||
      'Sharma Grain Traders';
    const defaultWh = preset?.warehouseId || this.warehouses[0]?.id || '';
    const defaultComm =
      preset?.commodity || this.commodities[0]?.name || 'Bajra';
    const defaultUom = preset?.packagingUom || 'Bag';

    this.createAdjForm = {
      clientFirm: defaultParty,
      partyName: defaultParty,
      warehouseId: defaultWh,
      godownId: preset?.godownId || '',
      chamberId: preset?.chamberId || '',
      stackNumber: preset?.stackNumber || '',
      commodity: defaultComm,
      productId: preset?.productId || '',
      adjustmentType: 'Increase',
      packagingUom: defaultUom,
      quantity: null,
      totalWeightMt: null,
      reason: '',
      adjustmentDate: today,
    };

    this.availableGodowns = this.godowns.filter(
      (g) => g.warehouseId === defaultWh,
    );
    if (this.createAdjForm.godownId) {
      const gd = this.availableGodowns.find(
        (g) => g.id === this.createAdjForm.godownId,
      );
      this.availableChambers = gd?.chambers || [];
      if (this.createAdjForm.chamberId) {
        const ch = this.availableChambers.find(
          (c) => c.id === this.createAdjForm.chamberId,
        );
        this.availableStacks = ch?.stackNumbers || [];
      }
    }

    this.updateAdjCalculations();
    this.showCreateAdjModal = true;
  }

  closeCreateAdjModal(): void {
    this.showCreateAdjModal = false;
    this.createAdjError = '';
  }

  liveSelectedStock: InventoryRecord | undefined = undefined;
  computedAverageWeightKg: number = 0;

  updateAdjCalculations(): void {
    const form = this.createAdjForm;
    const effectiveParty = form.partyName || form.clientFirm;
    if (!effectiveParty || !form.warehouseId || !form.commodity) {
      this.liveSelectedStock = undefined;
    } else {
      this.liveSelectedStock = this.inventoryList.find(
        (i) =>
          ((i.partyName &&
            i.partyName.toLowerCase() === effectiveParty.toLowerCase()) ||
            i.clientFirm.toLowerCase() === effectiveParty.toLowerCase()) &&
          (i.warehouseId === form.warehouseId ||
            i.warehouseName.toLowerCase() === form.warehouseId.toLowerCase()) &&
          i.commodity.toLowerCase() === form.commodity.toLowerCase(),
      );
    }

    const wt = Number(form.totalWeightMt);
    const qty =
      Number(form.quantity) ||
      (wt > 0 ? Math.max(1, Math.round((wt * 1000) / 50)) : 0);
    if (!qty || qty <= 0 || !wt || wt <= 0) {
      this.computedAverageWeightKg = 0;
    } else {
      this.computedAverageWeightKg = Number(((wt * 1000) / qty).toFixed(2));
    }
  }

  submitCreateAdjustment(): void {
    this.createAdjError = '';
    const form = this.createAdjForm;
    const effectiveParty = form.partyName || form.clientFirm;
    if (!effectiveParty || !form.warehouseId || !form.commodity) {
      this.createAdjError = 'Party, Warehouse and Commodity are mandatory.';
      return;
    }
    const wt = Number(form.totalWeightMt);
    if (!wt || wt <= 0) {
      this.createAdjError = 'Quantity (QTL) must be greater than zero.';
      return;
    }
    const qty =
      Number(form.quantity) ||
      (wt > 0 ? Math.max(1, Math.round((wt * 1000) / 50)) : 1);
    if (!form.reason?.trim()) {
      this.createAdjError = 'Reason for adjustment is mandatory.';
      return;
    }

    const selectedGodown = this.availableGodowns.find(
      (g) => g.id === form.godownId,
    );
    const selectedChamber = this.availableChambers.find(
      (c) => c.id === form.chamberId,
    );

    // Call mock service (UC-INV-04)
    const res = this.erp.createStockAdjustment(
      {
        clientFirm: effectiveParty,
        partyName: effectiveParty,
        warehouseId: form.warehouseId,
        godownId: form.godownId || undefined,
        godownName: selectedGodown?.name || undefined,
        chamberId: form.chamberId || undefined,
        chamberName: selectedChamber?.name || undefined,
        stackNumber: form.stackNumber || undefined,
        commodity: form.commodity,
        productId: form.productId || undefined,
        adjustmentType: form.adjustmentType,
        packagingUom: form.packagingUom,
        quantity: qty,
        totalWeightMt: wt,
        reason: form.reason.trim(),
        adjustmentDate: form.adjustmentDate,
      },
      this.currentActorRole,
      this.currentActorName,
    );

    if (!res.ok) {
      this.createAdjError = res.message;
      return;
    }

    this.notification.show(res.message, 'success', 3500);
    this.closeCreateAdjModal();
    this.activeTab = 'adjustments';
    this.adjSubView = 'pending';
    this.applyAdjFilters();
  }

  // Review / Decision Modal (UC-INV-05)
  openReviewAdjModal(adj: StockAdjustmentRecord): void {
    this.selectedAdj = adj;
    this.reviewError = '';
    this.isRejecting = false;
    this.rejectionReasonInput = '';
    this.showReviewAdjModal = true;
  }

  closeReviewAdjModal(): void {
    this.showReviewAdjModal = false;
    this.selectedAdj = null;
    this.reviewError = '';
    this.isRejecting = false;
    this.rejectionReasonInput = '';
  }

  approveAdjustment(adj: StockAdjustmentRecord): void {
    this.reviewError = '';
    const res = this.erp.approveStockAdjustment(
      adj.id,
      this.currentActorRole,
      this.currentActorName,
    );
    if (!res.ok) {
      this.reviewError = res.message;
      this.notification.show(res.message, 'error', 3500);
      return;
    }

    this.notification.show(res.message, 'success', 3500);
    this.closeReviewAdjModal();
    this.applyStockFilters();
    this.applyAdjFilters();
    this.applyMovFilters();
  }

  startRejectFlow(): void {
    this.isRejecting = true;
    this.reviewError = '';
  }

  cancelRejectFlow(): void {
    this.isRejecting = false;
    this.rejectionReasonInput = '';
  }

  confirmRejectAdjustment(): void {
    if (!this.selectedAdj) return;
    this.reviewError = '';
    const reason = (this.rejectionReasonInput || '').trim();
    if (!reason) {
      this.reviewError = 'Rejection reason is mandatory.';
      return;
    }

    const res = this.erp.rejectStockAdjustment(
      this.selectedAdj.id,
      reason,
      this.currentActorRole,
      this.currentActorName,
    );

    if (!res.ok) {
      this.reviewError = res.message;
      this.notification.show(res.message, 'error', 3500);
      return;
    }

    this.notification.show(res.message, 'success', 3500);
    this.closeReviewAdjModal();
    this.applyAdjFilters();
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
    this.movPageSize =
      this.movTableSize === 'all'
        ? Math.max(this.filteredMovements.length, 1)
        : this.movTableSize;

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
    this.updateMovKpis();
  }

  onMovSearch(): void {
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
    this.applyMovFilters();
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
    this.movFirmFilter = this.isMaker ? this.assignedPrimaryFirm : 'All';
    this.showMovReset = false;
    this.movPage = 1;
    this.applyMovFilters();
  }

  applyMovFilters(): void {
    const term = this.appliedMovSearchTerm;
    this.filteredMovements = this.stockMovements.filter((m) => {
      // Role scope
      if (this.isMaker && m.clientFirm !== this.assignedPrimaryFirm) {
        return false;
      }
      if (
        this.isChecker &&
        this.movFirmFilter !== 'All' &&
        m.clientFirm !== this.movFirmFilter
      ) {
        return false;
      }
      if (this.movPartyFilter !== 'All') {
        const partyLower = this.movPartyFilter.toLowerCase();
        const matchesParty =
          (m.partyName && m.partyName.toLowerCase() === partyLower) ||
          m.clientFirm.toLowerCase() === partyLower;
        if (!matchesParty) return false;
      }

      // Warehouse
      if (
        this.movWarehouseFilter !== 'All' &&
        m.warehouseName !== this.movWarehouseFilter
      ) {
        return false;
      }

      // Commodity
      if (
        this.movCommodityFilter !== 'All' &&
        m.commodity !== this.movCommodityFilter
      ) {
        return false;
      }

      // Type
      if (
        this.movTypeFilter !== 'All' &&
        m.movementType !== this.movTypeFilter
      ) {
        return false;
      }

      // Direction
      if (
        this.movDirectionFilter !== 'All' &&
        m.movementDirection !== this.movDirectionFilter
      ) {
        return false;
      }

      // Date Range
      if (this.movFromDate && m.movementDate < this.movFromDate) {
        return false;
      }
      if (this.movToDate && m.movementDate > this.movToDate) {
        return false;
      }

      // Text search
      if (!term) return true;
      return (
        m.movementNo.toLowerCase().includes(term) ||
        m.commodity.toLowerCase().includes(term) ||
        m.warehouseName.toLowerCase().includes(term) ||
        (m.godownName || '').toLowerCase().includes(term) ||
        (m.chamberName || '').toLowerCase().includes(term) ||
        (m.stackNumber || '').toLowerCase().includes(term) ||
        (m.partyName || '').toLowerCase().includes(term) ||
        m.clientFirm.toLowerCase().includes(term) ||
        m.sourceRef.toLowerCase().includes(term) ||
        (m.truckNo || '').toLowerCase().includes(term)
      );
    });
    this.updateMovKpis();
  }
}
