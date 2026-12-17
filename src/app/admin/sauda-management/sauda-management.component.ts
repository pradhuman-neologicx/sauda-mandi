import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  WritableSignal,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { NgSelectModule } from '@ng-select/ng-select';
import { NgxPaginationModule } from 'ngx-pagination';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AmendmentStatus,
  BrokerageBillingMode,
  BuyerRecord,
  ChamberConfig,
  CommodityLineItem,
  FirmRecord,
  GodownRecord,
  PackagingUom,
  PackagingUomRecord,
  RevisionDiff,
  RevisionEntry,
  SaudaAmendmentApiItem,
  SaudaApiItem,
  SaudaApiType,
  SaudaCreateItemPayload,
  SaudaCreatePayload,
  SaudaRawRevision,
  SaudaRecord,
  SaudaService,
  SaudaStatus,
  SaudaType,
  SaudaUpdatePayload,
  SellerRecord,
  TruckEntryRecord,
  TruckStatus,
  WarehouseRecord,
  WeightUom,
} from 'src/app/core/services/sauda.service';
import {
  MastersService,
  ProductApiItem,
} from 'src/app/core/services/masters.service';
import { JwtService } from 'src/app/core/services/jwt.service';
import { ApiEnvelope } from 'src/app/core/services/api.service';
import { NotificationService } from 'src/app/core/services/notificationnew.service';

export interface SaudaAmendmentHistoryItem {
  id: number;
  status: string;
  reason: string;
  makerName: string;
  submittedAt: string;
  checkerName?: string;
  decidedAt?: string;
  rejectionReason?: string;
  changes: RevisionDiff[];
}

interface LookupFirmOption {
  id: number;
  name: string;
}

interface LookupPartyOption {
  id: number;
  name: string;
  default_credit_days?: number | null;
}

interface InventoryCommodityOption {
  productId: number;
  value: number;
  name: string;
  label: string;
  categoryName: string;
  packagingUom: PackagingUom;
  weightUom: WeightUom;
}

export interface SaudaCommodityViewItem extends CommodityLineItem {
  productId?: number | null;
}

export interface SaudaViewRecord extends SaudaRecord {
  firmId?: number | null;
  sellerId?: number | null;
  buyerId?: number | null;
  pendingAmendmentId?: number | null;
  totalWeightQtl?: number;
  dispatchedQtyQtl?: number;
  remainingQtyQtl?: number;
  activeTruckCount?: number;
  commodityItems: SaudaCommodityViewItem[];
}

@Component({
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    NgxPaginationModule,
    NgSelectModule,
  ],
  selector: 'app-sauda-management',
  templateUrl: './sauda-management.component.html',
  styleUrl: './sauda-management.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class SaudaManagementComponent implements OnInit {
  private fb = inject(FormBuilder);
  private saudaService = inject(SaudaService);
  private mastersService = inject(MastersService);
  private jwtService = inject(JwtService);
  private notificationService = inject(NotificationService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);
  private rowMtSignalMap = new WeakMap<AbstractControl, WritableSignal<number>>();

  viewMode: 'listing' | 'form' = 'listing';

  allSaudas: SaudaViewRecord[] = [];
  filteredSaudas: SaudaViewRecord[] = [];
  totalSaudas = 0;

  lookupFirms: LookupFirmOption[] = [];
  firmFormSelectOptions: LookupFirmOption[] = [];
  lookupParties: LookupPartyOption[] = [];
  lookupProducts: Array<{ id: number; name: string; categoryName?: string }> = [];

  activeFirms: FirmRecord[] = [];
  activeSellers: SellerRecord[] = [];
  activeBuyers: BuyerRecord[] = [];
  inventoryCommodityOptions: InventoryCommodityOption[] = [];
  commodityFormSelectOptions: InventoryCommodityOption[] = [];

  // Listing Filters (applied on Search click / dropdown change)
  searchTerm = '';
  typeFilter: 'All' | SaudaType = 'All';
  firmFilter: 'All' | number = 'All';
  partyFilter: 'All' | number = 'All';
  voidFilter: 'exclude' | 'all' | 'only' = 'exclude';

  appliedSearchTerm = '';
  appliedTypeFilter: 'All' | SaudaType = 'All';
  appliedFirmFilter: 'All' | number = 'All';
  appliedPartyFilter: 'All' | number = 'All';
  appliedVoidFilter: 'exclude' | 'all' | 'only' = 'exclude';
  showReset = false;
  partyFilterOptions: string[] = [];
  partyFilterSelectOptions: Array<{ label: string; value: 'All' | number }> = [
    { label: 'All Parties', value: 'All' },
  ];
  typeFilterSelectOptions: Array<{ label: string; value: 'All' | SaudaType }> = [
    { label: 'All Types', value: 'All' },
    { label: 'Brokerage', value: 'Brokerage' },
    { label: 'Purchase', value: 'Purchase' },
    { label: 'Sales', value: 'Sales' },
    { label: 'Forward', value: 'Forward' },
  ];
  firmFilterSelectOptions: Array<{ label: string; value: 'All' | number }> = [
    { label: 'All Firms', value: 'All' },
  ];

  // Pagination
  page = 1;
  tableSize: number | 'all' = 10;
  tableSizes: (number | 'all')[] = [10, 25, 50, 'all'];

  readonly saudaTypes: SaudaType[] = [
    'Brokerage',
    'Purchase',
    'Sales',
    'Forward',
  ];
  readonly billingModes: BrokerageBillingMode[] = [
    'PS-1: Split',
    'PS-2: Buyer pays all',
    'PS-3: Everything together',
  ];
  commodities: string[] = [];
  dynamicPackagingUoms: PackagingUomRecord[] = [];
  readonly packagingUoms: PackagingUom[] = [
    'Bag',
    'Crate',
    'Box',
    'Carton',
    'Sack',
    'Loose',
  ];
  readonly weightUoms: WeightUom[] = ['KG', 'Quintal', 'MT'];
  readonly activeTruckStatuses: TruckStatus[] = [
    'Scheduled',
    'Loaded',
    'In Transit',
    'Delivered',
  ];
  readonly maxSaudaConditions = 10;
  readonly defaultSaudaConditions: string[] = [
    'Goods must match agreed quality, moisture, and cleanliness standards at delivery.',
    'Dharam kanta weighment slip at delivery point will be final and binding.',
  ];

  warehouses: WarehouseRecord[] = [];
  godowns: GodownRecord[] = [];
  filteredGodowns: GodownRecord[] = [];
  availableChambers: ChamberConfig[] = [];
  availableStacks: string[] = [];

  allPartyOptions: string[] = [];
  heldPurchaseSaudas: SaudaRecord[] = [];
  sellerOptions: string[] = [];
  buyerOptions: string[] = [];

  // Active Role for testing Maker-Checker Amendment Workflow
  currentActorRole:
    | 'Operations Executive (Maker)'
    | 'Business Owner / Admin (Checker)' = 'Business Owner / Admin (Checker)';
  isChecker: boolean = true;
  isMaker: boolean = false;

  totalActiveCount: number = 0;
  purchaseCount: number = 0;
  salesCount: number = 0;
  brokerageCount: number = 0;
  forwardCount: number = 0;
  firmFilterOptions: string[] = [];

  itemsPerPageCount: number = 10;
  showingStart: number = 0;
  showingEnd: number = 0;

  // Screen states
  isEditMode = false;
  isLoadingList = false;
  isRevisionLoading = false;
  isReviewLoading = false;
  isSubmittingReview = false;
  isExecutingForward = false;
  isSubmittingVoid = false;
  isAddingParty = false;
  isSubmitting = false;
  isRevisionOpen = false;
  revisionActiveTab: 'revisions' | 'amendments' = 'revisions';
  revisionsList: RevisionEntry[] = [];
  amendmentHistoryList: SaudaAmendmentHistoryItem[] = [];
  isVoidOpen = false;
  isReviewOpen = false;
  showAddPartyModal = false;
  partyError = '';
  newPartyForm: {
    name: string;
    phone: string;
    email: string;
    defaultCreditDays: number | null;
  } = {
    name: '',
    phone: '',
    email: '',
    defaultCreditDays: 15,
  };

  selectedSauda: SaudaViewRecord | null = null;
  linkedTrucks: TruckEntryRecord[] = [];

  saudaForm!: FormGroup;
  commodityRows!: FormArray;
  voidForm!: FormGroup;
  formError = '';
  voidError = '';
  reviewError = '';
  rejectionReason = '';
  showRejectionInput = false;

  private initUserRole(): void {
    const role =
      this.jwtService.getadmiRole() || this.jwtService.getUser()?.role || '';
    const isOperationsExecutive =
      String(role).trim().toLowerCase() === 'operations executive';
    this.isMaker = isOperationsExecutive;
    this.isChecker = !isOperationsExecutive;
    this.currentActorRole = isOperationsExecutive
      ? 'Operations Executive (Maker)'
      : 'Business Owner / Admin (Checker)';
  }

  ngOnInit(): void {
    this.initUserRole();
    this.initForms();
    this.loadLookups();
    this.loadSaudas();

    this.route.queryParams
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        if (params['action'] === 'create') {
          this.openCreateForm();
        } else if (params['editId']) {
          this.openSaudaActionById(String(params['editId']), 'edit');
        } else if (params['reviewId']) {
          this.openSaudaActionById(String(params['reviewId']), 'review');
        }
      });
  }

  loadLookups(): void {
    this.mastersService
      .getLookups(['firms', 'parties', 'products'])
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.cdr.detectChanges()),
      )
      .subscribe({
        next: (res) => {
          const data = res?.data ?? res ?? {};
          const rawFirms = Array.isArray(data.firms) ? data.firms : [];
          const rawParties = Array.isArray(data.parties) ? data.parties : [];

          this.lookupFirms = rawFirms.map((f) => ({
            id: Number(f.id),
            name: f.name || '',
          }));
          this.activeFirms = this.lookupFirms.map((f) => ({
            id: String(f.id),
            name: f.name,
            isActive: true,
            createdAt: '',
            updatedAt: '',
          }));
          this.firmFilterOptions = this.lookupFirms.map((f) => f.name);
          this.firmFilterSelectOptions = [
            { label: 'All Firms', value: 'All' },
            ...this.lookupFirms.map((f) => ({
              label: f.name,
              value: f.id,
            })),
          ];
          this.syncFormSelectOptions(this.isEditMode ? this.selectedSauda : null);

          this.lookupParties = rawParties.map((p) => ({
            id: Number(p.id),
            name: p.name || '',
            default_credit_days: (p as { default_credit_days?: number | null }).default_credit_days ?? null,
          }));
          this.allPartyOptions = this.lookupParties.map((p) => p.name);
          this.sellerOptions = this.allPartyOptions;
          this.buyerOptions = this.allPartyOptions;
          this.partyFilterSelectOptions = [
            { label: 'All Parties', value: 'All' },
            ...this.lookupParties.map((p) => ({
              label: p.name,
              value: p.id,
            })),
          ];

          if (Array.isArray(data.products)) {
            this.setProductOptionsFromApi(data.products);
          } else {
            this.loadProductsFallback();
          }

          if (
            !this.isEditMode &&
            this.viewMode === 'form' &&
            this.saudaForm &&
            !this.saudaForm.get('firmId')?.value &&
            this.lookupFirms.length > 0
          ) {
            this.saudaForm.patchValue({ firmId: this.lookupFirms[0].id });
          }
        },
        error: () => {
          this.loadProductsFallback();
        },
      });
  }

  private loadProductsFallback(): void {
    this.mastersService
      .getProducts({ status: 'active', per_page: 200 })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.cdr.detectChanges()),
      )
      .subscribe({
        next: (res) => {
          const items: ProductApiItem[] =
            res?.data?.items || (Array.isArray(res?.data) ? (res.data as unknown as ProductApiItem[]) : []);
          this.setProductOptionsFromApi(items);
        },
      });
  }

  private setProductOptionsFromApi(items: ProductApiItem[]): void {
    const mapped: InventoryCommodityOption[] = [];
    this.lookupProducts = [];

    for (const p of items) {
      if (p.is_active === false) continue;
      const id = Number(p.id);
      const name = (p.name || '').trim();
      if (!id || !name) continue;
      const categoryName =
        p.sub_category?.name || p.category?.name || p.category_name || '';
      const label = categoryName ? `${name} (${categoryName})` : name;

      this.lookupProducts.push({ id, name, categoryName });
      mapped.push({
        productId: id,
        value: id,
        name,
        label,
        categoryName: categoryName || 'Inventory',
        packagingUom: 'Bag',
        weightUom: 'Quintal',
      });
    }

    this.inventoryCommodityOptions = mapped;
    this.commodities = mapped.map((o) => o.name);
    this.syncFormSelectOptions(this.isEditMode ? this.selectedSauda : null);
  }

  private syncFormSelectOptions(sauda?: SaudaViewRecord | null): void {
    const firms: LookupFirmOption[] = [...this.lookupFirms];
    const targetFirmId = sauda?.firmId ?? this.saudaForm?.get('firmId')?.value;
    if (
      targetFirmId &&
      !firms.some((f) => f.id === Number(targetFirmId))
    ) {
      firms.push({
        id: Number(targetFirmId),
        name: `${sauda?.clientFirm || `Firm #${targetFirmId}`} (Inactive)`,
      });
    }
    this.firmFormSelectOptions = firms;

    const comms: InventoryCommodityOption[] = [...this.inventoryCommodityOptions];
    for (const item of sauda?.commodityItems || []) {
      const pid = item.productId ? Number(item.productId) : null;
      if (pid && !comms.some((c) => c.productId === pid)) {
        const labelName = item.commodity || `Product #${pid}`;
        comms.push({
          productId: pid,
          value: pid,
          name: labelName,
          label: labelName,
          categoryName: 'Inventory',
          packagingUom: item.packagingUom || 'Bag',
          weightUom: item.weightUom || 'Quintal',
        });
      }
    }
    this.commodityFormSelectOptions = comms;
  }

  loadSaudas(): void {
    const perPage = this.tableSize === 'all' ? 100 : Number(this.tableSize);
    this.itemsPerPageCount = perPage;
    this.isLoadingList = true;

    this.saudaService
      .getSaudas({
        search: this.appliedSearchTerm || undefined,
        sauda_type:
          this.appliedTypeFilter !== 'All' ? this.appliedTypeFilter : undefined,
        firm_id:
          this.appliedFirmFilter !== 'All' ? this.appliedFirmFilter : undefined,
        party_id:
          this.appliedPartyFilter !== 'All'
            ? this.appliedPartyFilter
            : undefined,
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
          const resData = res?.data as {
            items?: SaudaApiItem[];
            pagination?: { total?: number; current_page?: number; per_page?: number };
            kpis?: {
              total_saudas?: number;
              brokerage_deals?: number;
              purchase?: number;
              sales?: number;
              forward?: number;
            };
          } | SaudaApiItem[] | undefined;
          if (res?.status === 200 && resData) {
            const rawItems: SaudaApiItem[] =
              (!Array.isArray(resData) ? resData.items : undefined) || (Array.isArray(resData) ? resData : []);
            const mapped = rawItems.map((item) => this.mapSauda(item));
            this.allSaudas = mapped;
            this.filteredSaudas = mapped;

            const pagination = !Array.isArray(resData) ? resData.pagination : undefined;
            this.totalSaudas = pagination?.total ?? mapped.length;
            this.page = pagination?.current_page ?? this.page;
            this.itemsPerPageCount = pagination?.per_page ?? perPage;

            const kpis = !Array.isArray(resData) ? resData.kpis : undefined;
            this.totalActiveCount = kpis?.total_saudas ?? 0;
            this.brokerageCount = kpis?.brokerage_deals ?? 0;
            this.purchaseCount = kpis?.purchase ?? 0;
            this.salesCount = kpis?.sales ?? 0;
            this.forwardCount = kpis?.forward ?? 0;

            this.updateSummaryAndPagination();
          }
        },
        error: () => {
          this.allSaudas = [];
          this.filteredSaudas = [];
          this.totalSaudas = 0;
          this.totalActiveCount = 0;
          this.brokerageCount = 0;
          this.purchaseCount = 0;
          this.salesCount = 0;
          this.forwardCount = 0;
          this.updateSummaryAndPagination();
        },
      });
  }

  private mapSauda(item: SaudaApiItem): SaudaViewRecord {
    const rawType = (item.sauda_type || 'Brokerage') as SaudaType;
    const firmId =
      item.firm_id !== undefined && item.firm_id !== null
        ? Number(item.firm_id)
        : item.firm?.id
          ? Number(item.firm.id)
          : null;
    const clientFirm =
      item.firm?.name ||
      item.firm_name ||
      this.lookupFirms.find((f) => f.id === firmId)?.name ||
      '—';

    const sellerId =
      item.seller_id !== undefined && item.seller_id !== null
        ? Number(item.seller_id)
        : item.seller?.id
          ? Number(item.seller.id)
          : null;
    const sellerName =
      item.seller?.name ||
      item.seller_name ||
      this.lookupParties.find((p) => p.id === sellerId)?.name ||
      '';

    const buyerId =
      item.buyer_id !== undefined && item.buyer_id !== null
        ? Number(item.buyer_id)
        : item.buyer?.id
          ? Number(item.buyer.id)
          : null;
    const buyerName =
      item.buyer?.name ||
      item.buyer_name ||
      this.lookupParties.find((p) => p.id === buyerId)?.name ||
      '';

    let partyName = item.party_label || item.party_name || '';
    if (!partyName) {
      if (rawType === 'Purchase') {
        partyName = sellerName || '—';
      } else if (rawType === 'Sales') {
        partyName = buyerName || '—';
      } else {
        partyName =
          [sellerName, buyerName].filter(Boolean).join(' → ') || '—';
      }
    }

    const rawItems = Array.isArray(item.items) ? item.items : [];
    const commodityItems: SaudaCommodityViewItem[] = rawItems.map((it) => {
      const productId =
        it.product_id !== undefined && it.product_id !== null
          ? Number(it.product_id)
          : it.product?.id
            ? Number(it.product.id)
            : null;
      const weightQtl = Number(it.weight_qtl ?? 0) || 0;
      const ratePerKg = Number(it.rate_per_kg ?? 0) || 0;
      const productName =
        it.product?.name ||
        it.product_name ||
        it.commodity ||
        this.lookupProducts.find((p) => p.id === productId)?.name ||
        '';
      const lineTotal =
        Number(it.line_total ?? it.total_amount ?? it.amount ?? 0) ||
        Number((weightQtl * 100 * ratePerKg).toFixed(2));

      return {
        productId,
        commodity: productName,
        weightUom: 'Quintal' as WeightUom,
        actualWeight: weightQtl,
        rate: ratePerKg,
        ratePerKg,
        lineTotal,
      };
    });

    const commodityNames = commodityItems
      .map((c) => c.commodity)
      .filter(Boolean);
    const commoditySummary =
      item.commodities ||
      (commodityNames.length > 1
        ? `${commodityNames[0]} (+${commodityNames.length - 1})`
        : commodityNames[0] || '—');

    const itemsTotalQtl = commodityItems.reduce(
      (sum, c) => sum + (Number(c.actualWeight) || 0),
      0,
    );
    const totalWeightQtl =
      item.quantity_qtl !== undefined && item.quantity_qtl !== null
        ? Number(item.quantity_qtl)
        : item.total_weight_qtl !== undefined && item.total_weight_qtl !== null
          ? Number(item.total_weight_qtl)
          : itemsTotalQtl;
    const quantityMt =
      item.total_weight_mt !== undefined && item.total_weight_mt !== null
        ? Number(item.total_weight_mt)
        : Number((totalWeightQtl / 10).toFixed(3));
    const dispatchedQtyQtl = Number(item.dispatched_qty_qtl ?? 0) || 0;
    const remainingQtyQtl =
      item.remaining_qty_qtl !== undefined && item.remaining_qty_qtl !== null
        ? Number(item.remaining_qty_qtl)
        : Math.max(0, totalWeightQtl - dispatchedQtyQtl);

    const itemsTotalInr = commodityItems.reduce(
      (sum, c) => sum + (Number(c.lineTotal) || 0),
      0,
    );
    const totalAmountInr =
      Number(
        item.total_amount ?? item.total_amount_inr ?? item.total_value ?? 0,
      ) || itemsTotalInr;

    const createdBy =
      typeof item.created_by === 'object' && item.created_by !== null
        ? item.created_by.name
        : item.created_by
          ? String(item.created_by)
          : 'System';

    const voidInfo = item.void
      ? {
          reason: item.void.reason || '—',
          voidedAt: this.formatAuditTimestamp(item.void.voided_at),
          voidedBy:
            typeof item.void.voided_by === 'object' &&
            item.void.voided_by !== null
              ? item.void.voided_by.name
              : String(item.void.voided_by || 'System'),
        }
      : undefined;

    const pendingAmendment = item.pending_amendment
      ? this.mapPendingAmendmentRecord(item.pending_amendment, String(item.id), item.sauda_no || `SAUDA-${item.id}`)
      : undefined;

    return {
      id: String(item.id),
      saudaNo: item.sauda_no || item.sauda_number || `SAUDA-${item.id}`,
      saudaDate: (item.sauda_date || '').slice(0, 10),
      dueDate: item.due_date ? String(item.due_date).slice(0, 10) : '',
      saudaType: rawType,
      firmId,
      clientFirm,
      sellerId,
      sellerName,
      buyerId,
      buyerName,
      partyName,
      commodityItems,
      commodity: commoditySummary,
      totalWeightQtl,
      dispatchedQtyQtl,
      remainingQtyQtl,
      activeTruckCount: item.active_truck_count ?? 0,
      heldQuantityMt:
        item.held_qty_qtl !== undefined && item.held_qty_qtl !== null
          ? Number(item.held_qty_qtl)
          : undefined,
      soldQuantityMt:
        item.sold_qty_qtl !== undefined && item.sold_qty_qtl !== null
          ? Number(item.sold_qty_qtl)
          : undefined,
      quantityMt,
      totalAmountInr,
      sellerCreditPeriodDays: null,
      sellerCreditStartDate: '',
      sellerDueDate: '',
      buyerCreditPeriodDays: null,
      buyerCreditStartDate: '',
      buyerDueDate: '',
      conditions: Array.isArray(item.conditions) ? item.conditions : [],
      isUnsold: Boolean(item.is_unsold),
      remarks: item.remarks || '',
      status: (item.status || 'Open') as SaudaStatus,
      currentVersion: item.version ?? item.current_version ?? 1,
      createdBy,
      createdAt: item.created_at || '',
      updatedAt: item.updated_at || '',
      amendmentStatus: (item.amendment_status || 'None') as AmendmentStatus,
      pendingAmendmentId:
        item.pending_amendment_id ??
        (item.pending_amendment?.id ? Number(item.pending_amendment.id) : null),
      pendingAmendment,
      voidInfo,
      revisions: [],
    };
  }

  private initForms(): void {
    const today = new Date().toISOString().slice(0, 10);
    this.saudaForm = this.fb.group({
      saudaType: ['Brokerage', Validators.required],
      saudaDate: [today, Validators.required],
      dueDate: [''],
      firmId: [null as number | null, Validators.required],
      warehouseId: [''],
      warehouseName: [''],
      godownName: [''],
      chamberName: [''],
      stackNumber: [''],
      brokerageBillingMode: ['PS-1: Split'],
      linkedPurchaseSaudaId: [''],
      linkedPurchaseSaudaNo: [''],
      sellerId: [null as number | null, Validators.required],
      buyerId: [null as number | null, Validators.required],
      expectedDeliveryDate: [''],
      commodityItems: this.fb.array([this.createCommodityRow()]),
      truckReceiptDate: [today],
      truckVehicleNo: [''],
      truckStatus: ['In Transit'],
      truckTransporterName: [''],
      truckDriverName: [''],
      truckDriverPhone: [''],
      truckExpectedArrivalDate: [''],
      totalAmountInr: [null],
      buyerBrokerageAmount: [null, Validators.min(0)],
      sellerBrokerageAmount: [null, Validators.min(0)],
      totalBrokerageAmount: [{ value: null, disabled: true }],
      sellerCreditPeriodDays: [null, Validators.min(0)],
      sellerCreditStartDate: [''],
      sellerDueDate: [{ value: '', disabled: true }],
      buyerCreditPeriodDays: [null, Validators.min(0)],
      buyerCreditStartDate: [''],
      buyerDueDate: [{ value: '', disabled: true }],
      conditions: this.fb.array([]),
      isUnsold: [false],
      remarks: [''],
      revisionReason: [''],
    });
    this.commodityRows = this.saudaForm.get('commodityItems') as FormArray;

    this.saudaForm
      .get('saudaType')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((type: SaudaType) => {
        this.updatePartyValidators(type);
        this.recomputeBrokerageAmounts();
      });

    this.saudaForm
      .get('brokerageBillingMode')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.recomputeBrokerageAmounts());

    this.saudaForm
      .get('buyerBrokerageAmount')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.recomputeBrokerageAmounts());

    this.saudaForm
      .get('sellerBrokerageAmount')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.recomputeBrokerageAmounts());

    this.saudaForm
      .get('warehouseId')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((whId: string) => {
        if (!whId) {
          this.filteredGodowns = [];
          this.availableChambers = [];
          this.availableStacks = [];
          return;
        }
        const wh = this.warehouses.find((w) => w.id === whId);
        this.saudaForm.patchValue(
          { warehouseName: wh?.name || '' },
          { emitEvent: false },
        );
        this.filteredGodowns = this.godowns.filter(
          (g) => g.warehouseId === whId,
        );
      });

    this.saudaForm
      .get('linkedPurchaseSaudaId')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((pId: string) => {
        if (pId) {
          this.onLinkedPurchaseSaudaSelected(pId);
        }
      });

    // Auto-calculate Seller & Buyer Due Dates using calendar days
    this.saudaForm
      .get('sellerCreditPeriodDays')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.recomputeDueDate('seller'));
    this.saudaForm
      .get('sellerCreditStartDate')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.recomputeDueDate('seller'));

    this.saudaForm
      .get('buyerCreditPeriodDays')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.recomputeDueDate('buyer'));
    this.saudaForm
      .get('buyerCreditStartDate')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.recomputeDueDate('buyer'));

    this.voidForm = this.fb.group({
      reason: ['', [Validators.required, Validators.minLength(10)]],
      confirmed: [false, Validators.requiredTrue],
    });
  }

  getPackagingCapacity(name: string): number {
    const pkg = this.dynamicPackagingUoms.find(
      (p) => p.name.toLowerCase() === (name || '').toLowerCase(),
    );
    return pkg?.bagQuantity ?? 50;
  }

  hasDynamicPkg(name: string): boolean {
    return this.dynamicPackagingUoms.some(
      (p) => p.name.toLowerCase() === (name || '').toLowerCase(),
    );
  }

  private createCommodityRow(item?: SaudaCommodityViewItem): FormGroup {
    const defaultPkg =
      item?.packagingUom || this.dynamicPackagingUoms[0]?.name || 'Bag';

    let initialQtl: number | null = null;
    if (item) {
      if (item.actualWeight && item.weightUom) {
        if (item.weightUom === 'KG')
          initialQtl = Number((item.actualWeight / 100).toFixed(3));
        else if (item.weightUom === 'Quintal')
          initialQtl = Number(item.actualWeight);
        else initialQtl = Number((item.actualWeight * 10).toFixed(3));
      } else if (item.actualWeight) {
        initialQtl = Number(item.actualWeight);
      } else if (item.packagingQty) {
        const bagKg = this.getPackagingCapacity(defaultPkg);
        initialQtl = Number(((item.packagingQty * bagKg) / 100).toFixed(3));
      }
    }

    let resolvedProductId: number | null =
      item?.productId !== undefined && item?.productId !== null
        ? Number(item.productId)
        : null;
    if (!resolvedProductId && item?.commodity) {
      const matched = this.inventoryCommodityOptions.find(
        (o) =>
          o.name.toLowerCase() === item.commodity.trim().toLowerCase(),
      );
      if (matched) resolvedProductId = matched.productId;
    }

    const row = this.fb.group({
      productId: [resolvedProductId, Validators.required],
      commodity: [item?.commodity || ''],
      actualWeight: [initialQtl, [Validators.required, Validators.min(0.001)]],
      rate: [
        item?.rate ?? item?.ratePerKg ?? null,
        [Validators.required, Validators.min(0.01)],
      ],
      buyerBrokerage: [item?.buyerBrokerage ?? null, Validators.min(0)],
      sellerBrokerage: [item?.sellerBrokerage ?? null, Validators.min(0)],
      packagingUom: [defaultPkg],
      packagingQty: [item?.packagingQty ?? null],
      weightUom: ['Quintal'],
      lineTotal: [{ value: item?.lineTotal ?? null, disabled: true }],
    });

    const initialMt = initialQtl ? Number((initialQtl / 10).toFixed(3)) : 0;
    this.rowMtSignalMap.set(row, signal<number>(initialMt));

    const effectiveRate = item?.rate ?? item?.ratePerKg;
    if (initialQtl && effectiveRate) {
      const calculated = Number((initialQtl * 100 * effectiveRate).toFixed(2));
      row.patchValue(
        { lineTotal: item?.lineTotal || calculated },
        { emitEvent: false },
      );
    }

    row
      .get('actualWeight')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => {
        const qtyQtl = Number(val) || 0;
        this.getRowMtSignal(row).set(Number((qtyQtl / 10).toFixed(3)));
        this.recomputeRowWeightAndTotal(row);
      });

    row
      .get('rate')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.recomputeRowWeightAndTotal(row);
      });

    row
      .get('buyerBrokerage')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.recomputeTotalAmountFromLines();
      });

    row
      .get('sellerBrokerage')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.recomputeTotalAmountFromLines();
      });

    return row;
  }

  getRowMtSignal(row: AbstractControl): WritableSignal<number> {
    let sig = this.rowMtSignalMap.get(row);
    if (!sig) {
      const qtyQtl = Number(row.get('actualWeight')?.value) || 0;
      sig = signal<number>(Number((qtyQtl / 10).toFixed(3)));
      this.rowMtSignalMap.set(row, sig);
    }
    return sig;
  }

  onRowQuantityInput(row: FormGroup | AbstractControl, event: Event): void {
    const raw = (event.target as HTMLInputElement | null)?.value ?? '';
    const qtyQtl = raw === '' ? 0 : Number(raw) || 0;
    const mt = Number((qtyQtl / 10).toFixed(3));
    this.getRowMtSignal(row).set(mt);
    const rateKg = Number(row.get('rate')?.value) || 0;
    const total =
      qtyQtl > 0 && rateKg > 0 ? Number((qtyQtl * 100 * rateKg).toFixed(2)) : 0;
    row
      .get('lineTotal')
      ?.setValue(total > 0 ? total : null, { emitEvent: false });
    this.recomputeTotalAmountFromLines();
  }

  recomputeRowWeightAndTotal(row: FormGroup | AbstractControl): void {
    const qtyQtl = Number(row.get('actualWeight')?.value) || 0;
    const rateKg = Number(row.get('rate')?.value) || 0;
    this.getRowMtSignal(row).set(Number((qtyQtl / 10).toFixed(3)));
    // 1 QTL = 100 Kg -> total = qtyQtl * 100 * rateKg
    const total =
      qtyQtl > 0 && rateKg > 0 ? Number((qtyQtl * 100 * rateKg).toFixed(2)) : 0;
    row
      .get('lineTotal')
      ?.setValue(total > 0 ? total : null, { emitEvent: false });
    this.recomputeTotalAmountFromLines();
    this.cdr.markForCheck();
  }

  getRowQuantityMt(row: FormGroup | AbstractControl): number {
    const qtyQtl = Number(row.get('actualWeight')?.value) || 0;
    return Number((qtyQtl / 10).toFixed(3));
  }

  getItemQuantityQtl(item: CommodityLineItem): number {
    const wt = Number(item.actualWeight || 0);
    if (item.weightUom === 'KG') return Number((wt / 100).toFixed(3));
    if (item.weightUom === 'Quintal') return Number(wt.toFixed(3));
    return Number((wt * 10).toFixed(3));
  }

  getItemQuantityMt(item: CommodityLineItem): number {
    const wt = Number(item.actualWeight || 0);
    if (item.weightUom === 'KG') return Number((wt / 1000).toFixed(3));
    if (item.weightUom === 'Quintal') return Number((wt / 10).toFixed(3));
    return Number(wt.toFixed(3));
  }

  private recomputeRowLineTotal(row: FormGroup): void {
    this.recomputeRowWeightAndTotal(row);
  }

  private recomputeTotalAmountFromLines(): void {
    let sum = 0;
    let bBrokerage = 0;
    let sBrokerage = 0;
    for (const ctrl of this.commodityRows.controls) {
      const lineTotal = Number(ctrl.get('lineTotal')?.value) || 0;
      sum += lineTotal;
      bBrokerage += Number(ctrl.get('buyerBrokerage')?.value) || 0;
      sBrokerage += Number(ctrl.get('sellerBrokerage')?.value) || 0;
    }
    this.saudaForm.patchValue(
      {
        totalAmountInr: sum > 0 ? sum : null,
        buyerBrokerageAmount: bBrokerage > 0 ? bBrokerage : null,
        sellerBrokerageAmount: sBrokerage > 0 ? sBrokerage : null,
        totalBrokerageAmount:
          bBrokerage + sBrokerage > 0 ? bBrokerage + sBrokerage : null,
      },
      { emitEvent: false },
    );
  }

  private recomputeBrokerageAmounts(): void {
    const mode = this.saudaForm.get('brokerageBillingMode')
      ?.value as BrokerageBillingMode;
    const b = Number(this.saudaForm.get('buyerBrokerageAmount')?.value) || 0;
    const s = Number(this.saudaForm.get('sellerBrokerageAmount')?.value) || 0;
    let total = 0;
    if (mode === 'PS-2: Buyer pays all') {
      total = b;
    } else {
      total = b + s;
    }
    this.saudaForm
      .get('totalBrokerageAmount')
      ?.setValue(total > 0 ? total : null, { emitEvent: false });
  }

  onWarehouseSelected(): void {
    const whId = this.saudaForm.get('warehouseId')?.value;
    const wh = this.warehouses.find((w) => w.id === whId);
    this.saudaForm.patchValue({
      warehouseName: wh?.name || '',
      godownName: '',
      chamberName: '',
      stackNumber: '',
    });
    this.filteredGodowns = this.godowns.filter((g) => g.warehouseId === whId);
    this.availableChambers = [];
    this.availableStacks = [];
  }

  onGodownSelected(): void {
    const gName = this.saudaForm.get('godownName')?.value;
    const gd = this.filteredGodowns.find((g) => g.name === gName);
    this.availableChambers = gd?.chambers || [];
    this.availableStacks = [];
    this.saudaForm.patchValue({
      chamberName: '',
      stackNumber: '',
    });
  }

  onChamberSelected(): void {
    const chName = this.saudaForm.get('chamberName')?.value;
    const ch = this.availableChambers.find((c) => c.name === chName);
    this.availableStacks = ch?.stackNumbers || [];
    this.saudaForm.patchValue({
      stackNumber: '',
    });
  }

  onLinkedPurchaseSaudaSelected(purchaseSaudaId?: string): void {
    const id =
      purchaseSaudaId || this.saudaForm.get('linkedPurchaseSaudaId')?.value;
    if (!id) return;
    const purchaseSauda = this.allSaudas.find((s) => s.id === id);
    if (!purchaseSauda) return;

    this.saudaForm.patchValue({
      linkedPurchaseSaudaId: purchaseSauda.id,
      linkedPurchaseSaudaNo: purchaseSauda.saudaNo,
      sellerId: purchaseSauda.sellerId ?? null,
      warehouseId: purchaseSauda.warehouseId || this.warehouses[0]?.id || '',
      warehouseName:
        purchaseSauda.warehouseName || this.warehouses[0]?.name || '',
      godownName: purchaseSauda.godownName || '',
      chamberName: purchaseSauda.chamberName || '',
      stackNumber: purchaseSauda.stackNumber || '',
    });

    if (purchaseSauda.warehouseId) {
      this.filteredGodowns = this.godowns.filter(
        (g) => g.warehouseId === purchaseSauda.warehouseId,
      );
      if (purchaseSauda.godownName) {
        const gd = this.filteredGodowns.find(
          (g) => g.name === purchaseSauda.godownName,
        );
        this.availableChambers = gd?.chambers || [];
        if (purchaseSauda.chamberName) {
          const ch = this.availableChambers.find(
            (c) => c.name === purchaseSauda.chamberName,
          );
          this.availableStacks = ch?.stackNumbers || [];
        }
      }
    }

    if (
      purchaseSauda.commodityItems &&
      purchaseSauda.commodityItems.length > 0
    ) {
      this.commodityRows.clear();
      for (const item of purchaseSauda.commodityItems) {
        this.commodityRows.push(this.createCommodityRow(item));
      }
    }
  }

  getLinkedPurchaseSauda(id?: string): SaudaRecord | undefined {
    if (!id) return undefined;
    return this.allSaudas.find((s) => s.id === id);
  }

  onSellerSelected(): void {
    const sellerId = this.saudaForm.get('sellerId')?.value;
    const seller = this.lookupParties.find((s) => s.id === Number(sellerId));
    if (
      seller &&
      seller.default_credit_days !== null &&
      seller.default_credit_days !== undefined
    ) {
      const startDate =
        this.saudaForm.get('sellerCreditStartDate')?.value ||
        this.saudaForm.get('saudaDate')?.value ||
        new Date().toISOString().slice(0, 10);
      this.saudaForm.patchValue({
        sellerCreditPeriodDays: seller.default_credit_days,
        sellerCreditStartDate: startDate,
      });
      this.recomputeDueDate('seller');
    }
  }

  onBuyerSelected(): void {
    const buyerId = this.saudaForm.get('buyerId')?.value;
    const buyer = this.lookupParties.find((b) => b.id === Number(buyerId));
    if (
      buyer &&
      buyer.default_credit_days !== null &&
      buyer.default_credit_days !== undefined
    ) {
      const startDate =
        this.saudaForm.get('buyerCreditStartDate')?.value ||
        this.saudaForm.get('saudaDate')?.value ||
        new Date().toISOString().slice(0, 10);
      this.saudaForm.patchValue({
        buyerCreditPeriodDays: buyer.default_credit_days,
        buyerCreditStartDate: startDate,
      });
      this.recomputeDueDate('buyer');
    }
  }

  onCommoditySelected(index: number): void {
    const row = this.commodityRows.at(index) as FormGroup;
    if (!row) return;
    const selectedId = row.get('productId')?.value;
    if (!selectedId) {
      row.patchValue({ commodity: '' }, { emitEvent: false });
      return;
    }

    const match = this.inventoryCommodityOptions.find(
      (o) => o.productId === Number(selectedId),
    );
    const labelName = match?.name || `Product #${selectedId}`;

    // BR-SA-07, EX-03: Duplicate commodity in single Sauda prevented
    const isDuplicate = this.commodityRows.controls.some(
      (ctrl, idx) =>
        idx !== index && Number(ctrl.get('productId')?.value) === Number(selectedId),
    );
    if (isDuplicate) {
      this.notificationService.show(
        `Commodity "${labelName}" is already added to this Sauda. Duplicate commodities are not permitted (BR-SA-07).`,
        'error',
        3500,
      );
      row.patchValue({ productId: null, commodity: '' });
      return;
    }

    if (match) {
      row.patchValue(
        {
          commodity: match.name,
          packagingUom: match.packagingUom,
          weightUom: 'Quintal',
        },
        { emitEvent: false },
      );
      this.recomputeRowWeightAndTotal(row);
    }
  }

  onPackagingUomChanged(index: number): void {
    const row = this.commodityRows.at(index) as FormGroup;
    if (row) {
      this.recomputeRowWeightAndTotal(row);
    }
  }

  hasOptionForCommodity(productId: number | string | null | undefined): boolean {
    if (!productId) return true;
    return this.inventoryCommodityOptions.some(
      (o) => o.productId === Number(productId),
    );
  }

  hasOptionForFirm(firmId: number | string | null | undefined): boolean {
    if (!firmId) return true;
    return this.lookupFirms.some((f) => f.id === Number(firmId));
  }

  addCommodityRow(): void {
    this.commodityRows.push(this.createCommodityRow());
  }

  removeCommodityRow(index: number): void {
    if (this.commodityRows.length > 1) {
      this.commodityRows.removeAt(index);
    }
  }

  get conditionsArray(): FormArray {
    return this.saudaForm.get('conditions') as FormArray;
  }

  get conditionControls(): FormControl<string>[] {
    return this.conditionsArray.controls as FormControl<string>[];
  }

  private createConditionControl(value = ''): FormControl<string> {
    return this.fb.control(value, { nonNullable: true });
  }

  private resetConditions(conditions: string[]): void {
    this.conditionsArray.clear();
    for (const cond of conditions) {
      this.conditionsArray.push(this.createConditionControl(cond));
    }
  }

  addConditionRow(preset = ''): void {
    if (this.conditionsArray.length >= this.maxSaudaConditions) {
      this.notificationService.show(
        `Maximum ${this.maxSaudaConditions} conditions can be added.`,
        'error',
        3000,
      );
      return;
    }
    this.conditionsArray.push(this.createConditionControl(preset));
  }

  removeConditionRow(index: number): void {
    this.conditionsArray.removeAt(index);
  }

  restoreDefaultConditions(): void {
    this.resetConditions(this.defaultSaudaConditions);
  }

  private updatePartyValidators(type: SaudaType): void {
    const sellerCtrl = this.saudaForm.get('sellerId');
    const buyerCtrl = this.saudaForm.get('buyerId');
    const dueDateCtrl = this.saudaForm.get('dueDate');
    const remarksCtrl = this.saudaForm.get('remarks');
    const totalAmountCtrl = this.saudaForm.get('totalAmountInr');
    const linkedSaudaCtrl = this.saudaForm.get('linkedPurchaseSaudaId');
    const billingModeCtrl = this.saudaForm.get('brokerageBillingMode');
    const whCtrl = this.saudaForm.get('warehouseId');
    const truckVehicleCtrl = this.saudaForm.get('truckVehicleNo');
    const truckDateCtrl = this.saudaForm.get('truckReceiptDate');

    // Storage and truck are NOT required at Sauda Creation stage
    whCtrl?.clearValidators();
    truckVehicleCtrl?.clearValidators();
    truckDateCtrl?.clearValidators();
    linkedSaudaCtrl?.clearValidators();
    billingModeCtrl?.clearValidators();
    totalAmountCtrl?.clearValidators();

    if (type === 'Purchase') {
      sellerCtrl?.setValidators([Validators.required]);
      buyerCtrl?.clearValidators();
      buyerCtrl?.setValue(null, { emitEvent: false });
      dueDateCtrl?.clearValidators();
      dueDateCtrl?.setValue('', { emitEvent: false });
    } else if (type === 'Sales') {
      buyerCtrl?.setValidators([Validators.required]);
      sellerCtrl?.clearValidators();
      sellerCtrl?.setValue(null, { emitEvent: false });
      dueDateCtrl?.clearValidators();
      dueDateCtrl?.setValue('', { emitEvent: false });
    } else if (type === 'Brokerage') {
      sellerCtrl?.setValidators([Validators.required]);
      buyerCtrl?.setValidators([Validators.required]);
      dueDateCtrl?.clearValidators();
      dueDateCtrl?.setValue('', { emitEvent: false });
    } else if (type === 'Forward') {
      dueDateCtrl?.setValidators([Validators.required]);
      sellerCtrl?.setValidators([Validators.required]);
      buyerCtrl?.clearValidators();
    }

    if (type !== 'Purchase' && type !== 'Sales') {
      this.saudaForm.get('isUnsold')?.setValue(false, { emitEvent: false });
    }

    sellerCtrl?.updateValueAndValidity({ emitEvent: false });
    buyerCtrl?.updateValueAndValidity({ emitEvent: false });
    dueDateCtrl?.updateValueAndValidity({ emitEvent: false });
    remarksCtrl?.updateValueAndValidity({ emitEvent: false });
    totalAmountCtrl?.updateValueAndValidity({ emitEvent: false });
    linkedSaudaCtrl?.updateValueAndValidity({ emitEvent: false });
    billingModeCtrl?.updateValueAndValidity({ emitEvent: false });
    whCtrl?.updateValueAndValidity({ emitEvent: false });
    truckVehicleCtrl?.updateValueAndValidity({ emitEvent: false });
    truckDateCtrl?.updateValueAndValidity({ emitEvent: false });

    if (this.commodityRows) {
      for (const ctrl of this.commodityRows.controls) {
        this.recomputeRowWeightAndTotal(ctrl);
      }
    }
  }

  addTruckEntryForSauda(sauda: SaudaRecord): void {
    this.closeAllModals();
    this.router.navigate(['/admin/truck-management'], {
      queryParams: { action: 'create', saudaId: sauda.id },
    });
  }

  private recomputeDueDate(side: 'seller' | 'buyer'): void {
    const daysCtrl = this.saudaForm.get(`${side}CreditPeriodDays`);
    const startCtrl = this.saudaForm.get(`${side}CreditStartDate`);
    const dueCtrl = this.saudaForm.get(`${side}DueDate`);
    if (!daysCtrl || !startCtrl || !dueCtrl) return;

    const days = Number(daysCtrl.value);
    const start = startCtrl.value as string;
    if (
      !start ||
      isNaN(days) ||
      daysCtrl.value === null ||
      daysCtrl.value === ''
    ) {
      dueCtrl.setValue('', { emitEvent: false });
      return;
    }

    const dt = new Date(`${start}T00:00:00`);
    if (isNaN(dt.getTime())) {
      dueCtrl.setValue('', { emitEvent: false });
      return;
    }
    dt.setDate(dt.getDate() + days);
    const iso = dt.toISOString().slice(0, 10);
    dueCtrl.setValue(iso, { emitEvent: false });
  }

  // ── Listing Search, Filter & Pagination ──
  onPartyFilterChange(value: 'All' | number | null | undefined): void {
    this.partyFilter = value ?? 'All';
    this.onSearch();
  }

  onTypeFilterChange(value: 'All' | SaudaType | null | undefined): void {
    this.typeFilter = value ?? 'All';
    this.onSearch();
  }

  onFirmFilterChange(value: 'All' | number | null | undefined): void {
    this.firmFilter = value ?? 'All';
    this.onSearch();
  }

  onSearch(): void {
    this.appliedSearchTerm = this.searchTerm.trim();
    this.appliedTypeFilter = this.typeFilter;
    this.appliedFirmFilter = this.firmFilter;
    this.appliedPartyFilter = this.partyFilter;
    this.appliedVoidFilter = this.voidFilter;
    this.showReset =
      this.appliedSearchTerm.length > 0 ||
      this.appliedTypeFilter !== 'All' ||
      this.appliedFirmFilter !== 'All' ||
      this.appliedPartyFilter !== 'All' ||
      this.appliedVoidFilter !== 'exclude';
    this.page = 1;
    this.loadSaudas();
  }

  applyFilters(): void {
    this.updateSummaryAndPagination();
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.typeFilter = 'All';
    this.firmFilter = 'All';
    this.partyFilter = 'All';
    this.voidFilter = 'exclude';
    this.appliedSearchTerm = '';
    this.appliedTypeFilter = 'All';
    this.appliedFirmFilter = 'All';
    this.appliedPartyFilter = 'All';
    this.appliedVoidFilter = 'exclude';
    this.showReset = false;
    this.page = 1;
    this.loadSaudas();
  }

  updateSummaryAndPagination(): void {
    this.itemsPerPageCount =
      this.tableSize === 'all' ? 100 : Number(this.tableSize);
    if (this.totalSaudas === 0 || this.filteredSaudas.length === 0) {
      this.showingStart = 0;
      this.showingEnd = 0;
    } else {
      this.showingStart = (this.page - 1) * this.itemsPerPageCount + 1;
      this.showingEnd = Math.min(
        this.showingStart + this.filteredSaudas.length - 1,
        this.totalSaudas,
      );
    }
  }

  onTableSizeChange(): void {
    this.page = 1;
    this.loadSaudas();
  }

  onTableDataChange(pageNumber: number): void {
    this.page = pageNumber;
    this.loadSaudas();
  }

  // ── Screen 2: Create / Edit Sauda View ──

  openCreateForm(): void {
    const today = new Date().toISOString().slice(0, 10);
    this.closeAllModals();
    this.isEditMode = false;
    this.selectedSauda = null;
    this.syncFormSelectOptions();
    this.formError = '';

    this.saudaForm.reset({
      saudaType: 'Brokerage',
      saudaDate: today,
      dueDate: '',
      firmId: this.lookupFirms[0]?.id ?? null,
      warehouseId: '',
      warehouseName: '',
      godownName: '',
      chamberName: '',
      stackNumber: '',
      brokerageBillingMode: 'PS-1: Split',
      linkedPurchaseSaudaId: '',
      linkedPurchaseSaudaNo: '',
      sellerId: null,
      buyerId: null,
      expectedDeliveryDate: '',
      truckReceiptDate: today,
      truckVehicleNo: '',
      truckStatus: 'In Transit',
      truckTransporterName: '',
      truckDriverName: '',
      truckDriverPhone: '',
      truckExpectedArrivalDate: '',
      totalAmountInr: null,
      buyerBrokerageAmount: null,
      sellerBrokerageAmount: null,
      totalBrokerageAmount: null,
      sellerCreditPeriodDays: null,
      sellerCreditStartDate: '',
      sellerDueDate: '',
      buyerCreditPeriodDays: null,
      buyerCreditStartDate: '',
      buyerDueDate: '',
      isUnsold: false,
      remarks: '',
      revisionReason: '',
    });

    this.commodityRows.clear();
    this.commodityRows.push(this.createCommodityRow());
    this.resetConditions(this.defaultSaudaConditions);

    this.filteredGodowns = [];
    this.availableChambers = [];
    this.availableStacks = [];

    this.updatePartyValidators('Brokerage');
    this.saudaForm.get('revisionReason')?.clearValidators();
    this.saudaForm.get('revisionReason')?.updateValueAndValidity();
    this.viewMode = 'form';
  }

  openEditForm(sauda: SaudaViewRecord): void {
    if (sauda.status === 'Voided') {
      this.notificationService.show(
        'Voided Sauda contracts cannot be edited.',
        'error',
        3000,
      );
      return;
    }

    if (sauda.status === 'Completed') {
      this.notificationService.show(
        'Completed Sauda contracts cannot be edited.',
        'error',
        3000,
      );
      return;
    }

    // AF-07: Second amendment blocked while one is pending
    if (sauda.amendmentStatus === 'Pending Approval') {
      this.notificationService.show(
        `An amendment is already pending Checker approval for ${sauda.saudaNo} (AF-07). Resolve it before submitting a new amendment.`,
        'error',
        4000,
      );
      return;
    }

    this.closeAllModals();
    this.isEditMode = true;
    this.selectedSauda = sauda;
    this.formError = '';

    this.prefillSaudaForm(sauda);
    this.viewMode = 'form';

    this.saudaService
      .getSaudaById(sauda.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.cdr.detectChanges()),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          const raw = (res?.data ?? res) as SaudaApiItem | undefined;
          if (res?.status === 200 && raw && raw.id) {
            const latest = this.mapSauda(raw);
            if (latest.status === 'Completed' || latest.status === 'Voided') {
              this.viewMode = 'listing';
              this.isEditMode = false;
              this.notificationService.show(
                `${latest.status} Sauda contracts cannot be edited.`,
                'error',
                3000,
              );
              return;
            }
            this.selectedSauda = latest;
            this.prefillSaudaForm(latest);
          }
        },
      });
  }

  private prefillSaudaForm(sauda: SaudaViewRecord): void {
    this.syncFormSelectOptions(sauda);
    this.commodityRows.clear();
    for (const item of sauda.commodityItems || []) {
      this.commodityRows.push(this.createCommodityRow(item));
    }
    if (this.commodityRows.length === 0) {
      this.commodityRows.push(this.createCommodityRow());
    }
    this.resetConditions(
      sauda.conditions && sauda.conditions.length > 0 ? sauda.conditions : [],
    );

    const initialType =
      sauda.saudaType === 'Direct Sale' ? 'Brokerage' : sauda.saudaType;

    const resolvedFirmId =
      sauda.firmId ??
      this.lookupFirms.find(
        (f) => f.name.toLowerCase() === (sauda.clientFirm || '').toLowerCase(),
      )?.id ??
      null;
    const resolvedSellerId =
      sauda.sellerId ??
      this.lookupParties.find(
        (p) => p.name.toLowerCase() === (sauda.sellerName || '').toLowerCase(),
      )?.id ??
      null;
    const resolvedBuyerId =
      sauda.buyerId ??
      this.lookupParties.find(
        (p) => p.name.toLowerCase() === (sauda.buyerName || '').toLowerCase(),
      )?.id ??
      null;

    this.saudaForm.patchValue({
      saudaType: initialType,
      saudaDate: sauda.saudaDate,
      dueDate: sauda.dueDate || '',
      firmId: resolvedFirmId,
      warehouseId: sauda.warehouseId || this.warehouses[0]?.id || '',
      warehouseName: sauda.warehouseName || this.warehouses[0]?.name || '',
      godownName: sauda.godownName || '',
      chamberName: sauda.chamberName || '',
      stackNumber: sauda.stackNumber || '',
      brokerageBillingMode: sauda.brokerageBillingMode || 'PS-1: Split',
      linkedPurchaseSaudaId: sauda.linkedPurchaseSaudaId || '',
      linkedPurchaseSaudaNo: sauda.linkedPurchaseSaudaNo || '',
      sellerId: resolvedSellerId,
      buyerId: resolvedBuyerId,
      expectedDeliveryDate: sauda.expectedDeliveryDate || '',
      totalAmountInr: sauda.totalAmountInr,
      buyerBrokerageAmount: sauda.buyerBrokerageAmount ?? null,
      sellerBrokerageAmount: sauda.sellerBrokerageAmount ?? null,
      sellerCreditPeriodDays: sauda.sellerCreditPeriodDays,
      sellerCreditStartDate: sauda.sellerCreditStartDate,
      sellerDueDate: sauda.sellerDueDate,
      buyerCreditPeriodDays: sauda.buyerCreditPeriodDays,
      buyerCreditStartDate: sauda.buyerCreditStartDate,
      buyerDueDate: sauda.buyerDueDate,
      isUnsold: Boolean(sauda.isUnsold),
      remarks: sauda.remarks || '',
      revisionReason: '',
    });

    this.recomputeBrokerageAmounts();
    this.updatePartyValidators(initialType);

    this.saudaForm.get('revisionReason')?.clearValidators();
    this.saudaForm.get('revisionReason')?.updateValueAndValidity();
  }

  private formatApiError(err: unknown, fallback: string): string {
    const httpErr = err as {
      validationErrors?: Record<string, string[] | string>;
      error?: { errors?: Record<string, string[] | string>; message?: string };
      message?: string;
    } | undefined;
    const fieldErrors = httpErr?.validationErrors || httpErr?.error?.errors;
    if (fieldErrors && typeof fieldErrors === 'object') {
      const messages = Object.entries(fieldErrors).flatMap(([field, msgs]) => {
        const list = Array.isArray(msgs) ? msgs : [msgs];
        return list
          .filter(
            (m): m is string => typeof m === 'string' && m.trim().length > 0,
          )
          .map((m) => `${field.replace(/_/g, ' ')}: ${m}`);
      });
      if (messages.length > 0) {
        return messages.join(' | ');
      }
    }
    return httpErr?.error?.message || httpErr?.message || fallback;
  }

  private scrollToTopOfForm(): void {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  backToListing(): void {
    this.viewMode = 'listing';
    this.formError = '';
  }

  submitSaudaForm(): void {
    this.formError = '';
    if (this.saudaForm.invalid) {
      this.saudaForm.markAllAsTouched();
      this.formError = 'Please complete all required fields cleanly.';
      this.scrollToTopOfForm();
      return;
    }

    const v = this.saudaForm.getRawValue();

    if (v.saudaType === 'Forward' && !v.dueDate) {
      this.formError = 'Due Date is mandatory for Forward Saudas.';
      this.notificationService.show(this.formError, 'error', 3500);
      this.scrollToTopOfForm();
      return;
    }

    if (v.saudaType === 'Brokerage' && (!v.sellerId || !v.buyerId)) {
      this.formError =
        'Both Seller and Buyer parties must be selected for Brokerage deals.';
      this.notificationService.show(this.formError, 'error', 3500);
      this.scrollToTopOfForm();
      return;
    }

    // Check party duplication: same party cannot be both Seller and Buyer in one deal
    if (
      v.sellerId &&
      v.buyerId &&
      Number(v.sellerId) === Number(v.buyerId)
    ) {
      this.formError =
        'The same party cannot be both Seller and Buyer in one deal.';
      this.notificationService.show(this.formError, 'error', 3500);
      this.scrollToTopOfForm();
      return;
    }

    const saudaType = v.saudaType as SaudaApiType;
    const items: SaudaCreateItemPayload[] = (v.commodityItems || []).map(
      (c: { productId?: unknown; actualWeight?: unknown; rate?: unknown }) => ({
        product_id: Number(c.productId),
        weight_qtl: Number(c.actualWeight),
        rate_per_kg: Number(c.rate),
      }),
    );
    const conditions: string[] = (v.conditions || [])
      .map((c: string) => (c || '').trim())
      .filter(Boolean);
    if (conditions.length > this.maxSaudaConditions) {
      this.formError = `Maximum ${this.maxSaudaConditions} Sauda conditions are allowed.`;
      this.notificationService.show(this.formError, 'error', 3500);
      this.scrollToTopOfForm();
      return;
    }
    const remarksTrimmed = (v.remarks || '').trim();

    const basePayload: SaudaCreatePayload = {
      sauda_type: saudaType,
      sauda_date: v.saudaDate,
      firm_id: Number(v.firmId),
      items,
      conditions,
      remarks: remarksTrimmed ? remarksTrimmed : null,
    };

    if (saudaType === 'Purchase') {
      basePayload.seller_id = Number(v.sellerId);
      basePayload.is_unsold = Boolean(v.isUnsold);
    } else if (saudaType === 'Sales') {
      basePayload.buyer_id = Number(v.buyerId);
      basePayload.is_unsold = Boolean(v.isUnsold);
    } else if (saudaType === 'Brokerage') {
      basePayload.seller_id = Number(v.sellerId);
      basePayload.buyer_id = Number(v.buyerId);
    } else if (saudaType === 'Forward') {
      basePayload.due_date = v.dueDate;
      basePayload.seller_id = Number(v.sellerId);
      if (v.buyerId) {
        basePayload.buyer_id = Number(v.buyerId);
      }
    }

    this.isSubmitting = true;

    if (this.isEditMode && this.selectedSauda) {
      const updatePayload: SaudaUpdatePayload = {
        ...basePayload,
        reason:
          (v.revisionReason || '').trim() ||
          (conditions.length > 0 ? conditions.join(' | ') : 'Updated Sauda'),
      };
      const isOpsExecutive = this.isMaker;
      const request$ = isOpsExecutive
        ? this.saudaService.requestAmendment(
            this.selectedSauda.id,
            updatePayload,
          )
        : this.saudaService.updateSauda(this.selectedSauda.id, updatePayload);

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
                (isOpsExecutive
                  ? 'Amendment request submitted for Admin approval.'
                  : 'Sauda updated successfully.'),
              'success',
              3500,
            );
            this.viewMode = 'listing';
            this.loadSaudas();
          },
          error: (err: unknown) => {
            this.formError = this.formatApiError(
              err,
              isOpsExecutive
                ? 'Failed to submit amendment request.'
                : 'Failed to update Sauda.',
            );
            this.scrollToTopOfForm();
          },
        });
      return;
    }

    this.saudaService
      .createSauda(basePayload)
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
            res?.message || 'Sauda created successfully.',
            'success',
            3500,
          );
          this.viewMode = 'listing';
          this.page = 1;
          this.loadSaudas();
        },
        error: (err: unknown) => {
          this.formError = this.formatApiError(err, 'Failed to create Sauda.');
          this.scrollToTopOfForm();
        },
      });
  }

  executeForwardSauda(sauda: SaudaViewRecord): void {
    if (this.isExecutingForward) return;
    this.isExecutingForward = true;

    this.saudaService
      .executeForwardSauda(sauda.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isExecutingForward = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.notificationService.show(
            res?.message || 'Forward Sauda executed successfully.',
            'success',
            3500,
          );
          this.loadSaudas();
          if (this.selectedSauda && this.selectedSauda.id === sauda.id) {
            const raw = res?.data as SaudaApiItem | undefined;
            if (raw && raw.id) {
              this.selectedSauda = this.mapSauda(raw);
            } else {
              this.saudaService
                .getSaudaById(sauda.id)
                .pipe(
                  takeUntilDestroyed(this.destroyRef),
                  finalize(() => this.cdr.detectChanges()),
                )
                .subscribe({
                  next: (detailRes: ApiEnvelope) => {
                    const detailRaw = (detailRes?.data ?? detailRes) as SaudaApiItem | undefined;
                    if (detailRes?.status === 200 && detailRaw?.id) {
                      this.selectedSauda = this.mapSauda(detailRaw);
                    }
                  },
                });
            }
          }
        },
      });
  }

  get totalCommodityQuantityTon(): number {
    if (!this.commodityRows) return 0;
    return Number(
      this.commodityRows.controls
        .reduce((sum, ctrl) => sum + this.getRowQuantityMt(ctrl), 0)
        .toFixed(3),
    );
  }

  get totalCommodityQuantityQtl(): number {
    if (!this.commodityRows) return 0;
    return Number(
      this.commodityRows.controls
        .reduce(
          (sum, ctrl) => sum + (Number(ctrl.get('actualWeight')?.value) || 0),
          0,
        )
        .toFixed(3),
    );
  }

  get totalCommodityValue(): number {
    if (!this.commodityRows) return 0;
    return this.commodityRows.controls.reduce((sum, ctrl) => {
      return sum + (Number(ctrl.get('lineTotal')?.value) || 0);
    }, 0);
  }

  get totalCommodityBrokerage(): number {
    if (!this.commodityRows) return 0;
    return this.commodityRows.controls.reduce((sum, ctrl) => {
      const b = Number(ctrl.get('buyerBrokerage')?.value) || 0;
      const s = Number(ctrl.get('sellerBrokerage')?.value) || 0;
      return sum + b + s;
    }, 0);
  }

  // ── Screen 3: Sauda Details Page ──
  openDetailsPage(sauda: SaudaViewRecord): void {
    this.router.navigate(['/admin/sauda-management', sauda.id], {
      state: { sauda },
    });
  }

  private openSaudaActionById(id: string, mode: 'edit' | 'review'): void {
    const existing = this.allSaudas.find((s) => s.id === id);
    if (existing) {
      if (mode === 'edit') {
        this.openEditForm(existing);
      } else {
        this.openReviewModal(existing);
      }
      return;
    }

    this.saudaService
      .getSaudaById(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.cdr.detectChanges()),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          const raw = (res?.data ?? res) as SaudaApiItem | undefined;
          if (raw && raw.id) {
            const mapped = this.mapSauda(raw);
            if (mode === 'edit') {
              this.openEditForm(mapped);
            } else {
              this.openReviewModal(mapped);
            }
          }
        },
      });
  }

  // ── Screen 4: Revision History & Amendment History ──
  openRevisionModal(sauda: SaudaViewRecord): void {
    this.closeAllModals();
    this.selectedSauda = sauda;
    this.revisionsList = [];
    this.amendmentHistoryList = [];
    this.revisionActiveTab = 'revisions';
    this.isRevisionOpen = true;
    this.isRevisionLoading = true;

    forkJoin({
      revisions: this.saudaService
        .getSaudaRevisions(sauda.id)
        .pipe(catchError(() => of(null))),
      amendments: this.saudaService
        .getSaudaAmendments(sauda.id)
        .pipe(catchError(() => of(null))),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isRevisionLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe(({ revisions, amendments }) => {
        const revData = revisions?.data as { items?: SaudaRawRevision[]; revisions?: SaudaRawRevision[] } | SaudaRawRevision[] | undefined;
        const rawRevs =
          (!Array.isArray(revData) ? revData?.items || revData?.revisions : undefined) ||
          (Array.isArray(revData) ? revData : []) ||
          [];
        this.revisionsList = (Array.isArray(rawRevs) ? rawRevs : []).map(
          (r: SaudaRawRevision, idx: number) => this.mapRevisionEntry(r, idx),
        );
        if (this.selectedSauda) {
          this.selectedSauda.revisions = this.revisionsList;
        }

        const amendData = amendments?.data as { items?: SaudaAmendmentApiItem[]; amendments?: SaudaAmendmentApiItem[] } | SaudaAmendmentApiItem[] | undefined;
        const rawAmends =
          (!Array.isArray(amendData) ? amendData?.items || amendData?.amendments : undefined) ||
          (Array.isArray(amendData) ? amendData : []) ||
          [];
        this.amendmentHistoryList = (
          Array.isArray(rawAmends) ? rawAmends : []
        ).map((a: SaudaAmendmentApiItem, idx: number) => this.mapAmendmentHistoryItem(a, idx));
        this.isRevisionLoading = false;
        this.cdr.detectChanges();
      });
  }

  private formatAuditTimestamp(value: string | null | undefined): string {
    if (!value) return '—';
    const d = new Date(value);
    return isNaN(d.getTime()) ? String(value) : d.toLocaleString();
  }

  private mapDiffChanges(rawChanges: unknown): RevisionDiff[] {
    if (Array.isArray(rawChanges)) {
      return rawChanges.map((item) => {
        const c = (item ?? {}) as Record<string, unknown>;
        return {
          field: String(c['field'] ?? c['key'] ?? c['attribute'] ?? '—'),
          oldValue:
            c['oldValue'] !== undefined
              ? String(c['oldValue'] ?? '—')
              : c['old_value'] !== undefined
                ? String(c['old_value'] ?? '—')
                : String(c['old'] ?? '—'),
          newValue:
            c['newValue'] !== undefined
              ? String(c['newValue'] ?? '—')
              : c['new_value'] !== undefined
                ? String(c['new_value'] ?? '—')
                : String(c['new'] ?? '—'),
        };
      });
    }
    if (rawChanges && typeof rawChanges === 'object') {
      return Object.entries(rawChanges as Record<string, unknown>).map(([field, rawVal]) => {
        const val = (typeof rawVal === 'object' && rawVal !== null
          ? rawVal
          : null) as Record<string, unknown> | null;
        return {
          field,
          oldValue: val ? String(val['old'] ?? val['old_value'] ?? val['from'] ?? '—') : '—',
          newValue: val
            ? String(val['new'] ?? val['new_value'] ?? val['to'] ?? '—')
            : String(rawVal ?? '—'),
        };
      });
    }
    return [];
  }

  private mapRevisionEntry(r: SaudaRawRevision, idx: number): RevisionEntry {
    const version = Number(r?.version ?? r?.revision_number ?? idx + 1);
    const changedBy =
      (typeof r?.changed_by === 'object' ? r.changed_by?.name : r?.changed_by) ||
      (typeof r?.created_by === 'object' ? r.created_by?.name : r?.created_by) ||
      r?.actor?.name ||
      r?.user?.name ||
      r?.changedBy ||
      'System';
    return {
      version,
      changedAt: this.formatAuditTimestamp(
        r?.changed_at || r?.created_at || r?.changedAt,
      ),
      changedBy: String(changedBy),
      action: (r?.action ||
        r?.event ||
        (version === 1 ? 'Created' : 'Updated')) as RevisionEntry['action'],
      reason: String(r?.reason || r?.remarks || '—'),
      changes: this.mapDiffChanges(
        r?.changes || r?.diff || r?.changed_fields,
      ),
    };
  }

  private mapAmendmentHistoryItem(
    a: SaudaAmendmentApiItem,
    idx: number,
  ): SaudaAmendmentHistoryItem {
    const makerName =
      (typeof a?.maker === 'object' ? a.maker?.name : a?.maker) ||
      a?.requested_by?.name ||
      (typeof a?.created_by === 'object'
        ? a.created_by?.name
        : a?.created_by) ||
      a?.maker_name ||
      'Operations Executive';
    const checkerName =
      a?.checker?.name ||
      a?.reviewed_by?.name ||
      a?.decided_by?.name ||
      a?.checker_name ||
      '';
    return {
      id: Number(a?.id ?? idx + 1),
      status: String(a?.status || 'Pending Approval'),
      reason: String(a?.reason || '—'),
      makerName: String(makerName),
      submittedAt: this.formatAuditTimestamp(a?.submitted_at || a?.created_at),
      checkerName: checkerName ? String(checkerName) : undefined,
      decidedAt:
        a?.decided_at || a?.reviewed_at
          ? this.formatAuditTimestamp(a?.decided_at || a?.reviewed_at)
          : undefined,
      rejectionReason: a?.rejection_reason ? String(a.rejection_reason) : undefined,
      changes: this.mapDiffChanges(a?.changes || a?.diff || a?.changed_fields),
    };
  }

  private mapPendingAmendmentRecord(
    raw: SaudaAmendmentApiItem,
    fallbackSaudaId: string,
    fallbackSaudaNo: string,
  ) {
    return {
      id: String(raw?.id ?? ''),
      saudaId: String(raw?.sauda?.id ?? raw?.sauda_id ?? fallbackSaudaId),
      saudaNo: String(raw?.sauda?.sauda_no || fallbackSaudaNo),
      maker: String(
        (typeof raw?.maker === 'object' ? raw.maker?.name : raw?.maker) ||
          'Operations Executive',
      ),
      submittedAt: this.formatAuditTimestamp(
        raw?.submitted_at || raw?.created_at,
      ),
      reason: String(raw?.reason || '—'),
      proposedPayload: raw?.payload || (raw as unknown as Record<string, unknown>),
      status: (raw?.status || 'Pending Approval') as
        | 'Pending Approval'
        | 'Approved'
        | 'Rejected',
      checker: raw?.checker?.name || undefined,
      decidedAt: raw?.decided_at
        ? this.formatAuditTimestamp(raw.decided_at)
        : undefined,
      rejectionReason: raw?.rejection_reason || undefined,
      changes: this.mapDiffChanges(raw?.changes || raw?.diff),
    };
  }

  // ── Screen 5: Checker Review Amendment Modal (AF-05, AF-06) ──
  openReviewModal(sauda: SaudaViewRecord): void {
    const amendmentId =
      sauda.pendingAmendmentId ??
      (sauda.pendingAmendment?.id ? Number(sauda.pendingAmendment.id) : null);

    if (!amendmentId && !sauda.pendingAmendment) {
      this.notificationService.show(
        'No pending amendment found for this Sauda.',
        'info',
        2500,
      );
      return;
    }

    this.closeAllModals();
    this.selectedSauda = sauda;
    this.reviewError = '';
    this.rejectionReason = '';
    this.showRejectionInput = false;
    this.isReviewOpen = true;

    if (amendmentId) {
      this.isReviewLoading = true;
      this.saudaService
        .getAmendmentById(amendmentId)
        .pipe(
          takeUntilDestroyed(this.destroyRef),
          finalize(() => {
            this.isReviewLoading = false;
            this.cdr.detectChanges();
          }),
        )
        .subscribe({
          next: (res: ApiEnvelope) => {
            const raw = (res?.data ?? res) as SaudaAmendmentApiItem | undefined;
            if (res?.status === 200 && raw && raw.id && this.selectedSauda) {
              this.selectedSauda = {
                ...this.selectedSauda,
                pendingAmendmentId: Number(raw.id),
                pendingAmendment: this.mapPendingAmendmentRecord(
                  raw,
                  this.selectedSauda.id,
                  this.selectedSauda.saudaNo,
                ),
              };
            }
            this.isReviewLoading = false;
            this.cdr.detectChanges();
          },
          error: (err: unknown) => {
            this.reviewError = this.formatApiError(
              err,
              'Failed to load amendment details.',
            );
          },
        });
    }
  }

  approvePendingAmendment(): void {
    if (!this.selectedSauda || this.isSubmittingReview) return;
    const amendmentId =
      this.selectedSauda.pendingAmendmentId ??
      (this.selectedSauda.pendingAmendment?.id
        ? Number(this.selectedSauda.pendingAmendment.id)
        : null);
    if (!amendmentId) return;

    this.reviewError = '';
    this.isSubmittingReview = true;

    this.saudaService
      .approveAmendment(amendmentId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isSubmittingReview = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.notificationService.show(
            res?.message || 'Amendment approved successfully.',
            'success',
            3000,
          );
          this.closeAllModals();
          this.loadSaudas();
        },
        error: (err: unknown) => {
          this.reviewError = this.formatApiError(
            err,
            'Failed to approve amendment.',
          );
        },
      });
  }

  startRejection(): void {
    this.showRejectionInput = true;
    this.reviewError = '';
  }

  confirmRejection(): void {
    if (!this.selectedSauda || this.isSubmittingReview) return;
    const amendmentId =
      this.selectedSauda.pendingAmendmentId ??
      (this.selectedSauda.pendingAmendment?.id
        ? Number(this.selectedSauda.pendingAmendment.id)
        : null);
    if (!amendmentId) return;

    this.reviewError = '';
    const trimmedReason = (this.rejectionReason || '').trim();
    if (trimmedReason.length < 5) {
      this.reviewError =
        'Rejection reason (minimum 5 characters) is mandatory (BR-SA-30).';
      return;
    }

    this.isSubmittingReview = true;
    this.saudaService
      .rejectAmendment(amendmentId, trimmedReason)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isSubmittingReview = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.notificationService.show(
            res?.message || 'Amendment rejected successfully.',
            'success',
            3000,
          );
          this.closeAllModals();
          this.loadSaudas();
        },
        error: (err: unknown) => {
          this.reviewError = this.formatApiError(
            err,
            'Failed to reject amendment.',
          );
        },
      });
  }

  // ── Screen 6: Void Confirmation ──
  openVoidModal(sauda: SaudaViewRecord): void {
    this.closeAllModals();
    this.selectedSauda = sauda;
    this.linkedTrucks = [];
    this.voidError = '';
    this.voidForm.reset({ reason: '', confirmed: false });
    this.isVoidOpen = true;
  }

  confirmVoid(): void {
    this.voidError = '';
    if (!this.selectedSauda || this.isSubmittingVoid) return;

    if (this.linkedTrucks.length > 0) {
      this.voidError = `Cannot void ${this.selectedSauda.saudaNo} because ${this.linkedTrucks.length} active truck entry(s) are still linked.`;
      return;
    }

    if (this.voidForm.invalid) {
      this.voidForm.markAllAsTouched();
      this.voidError =
        'Enter a void reason (min 10 characters) and check the confirmation box.';
      return;
    }

    this.isSubmittingVoid = true;
    this.saudaService
      .voidSauda(this.selectedSauda.id, {
        reason: String(this.voidForm.value.reason || '').trim(),
        confirm: Boolean(this.voidForm.value.confirmed),
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isSubmittingVoid = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.notificationService.show(
            res?.message || 'Sauda voided successfully.',
            'success',
            3000,
          );
          this.closeAllModals();
          this.loadSaudas();
        },
        error: (err: unknown) => {
          const httpErr = err as { error?: { message?: string } } | undefined;
          this.voidError = httpErr?.error?.message || 'Failed to void Sauda.';
        },
      });
  }

  closeAllModals(): void {
    this.isRevisionOpen = false;
    this.isVoidOpen = false;
    this.isReviewOpen = false;
    this.showAddPartyModal = false;
    this.partyError = '';
    this.voidError = '';
    this.reviewError = '';
    this.showRejectionInput = false;
    this.rejectionReason = '';
  }

  // ── Add Party Modal (UC-FIN-03 & Sauda Quick Party Creation) ──

  openAddPartyModal(): void {
    this.partyError = '';
    this.newPartyForm = {
      name: '',
      phone: '',
      email: '',
      defaultCreditDays: 15,
    };
    this.showAddPartyModal = true;
  }

  closeAddPartyModal(): void {
    this.showAddPartyModal = false;
    this.partyError = '';
  }

  submitNewParty(): void {
    this.partyError = '';
    if (this.isAddingParty) return;

    const name = (this.newPartyForm.name || '').trim();
    if (name.length < 2 || name.length > 150) {
      this.partyError = 'Party name must be between 2 and 150 characters.';
      return;
    }

    const phone = (this.newPartyForm.phone || '').trim();
    if (!/^\d{10}$/.test(phone)) {
      this.partyError = 'Contact phone must be a valid 10-digit mobile number.';
      return;
    }

    const email = (this.newPartyForm.email || '').trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.partyError = 'Please enter a valid email address.';
      return;
    }

    const rawCredit = this.newPartyForm.defaultCreditDays;
    const creditDays =
      rawCredit !== null &&
      rawCredit !== undefined &&
      String(rawCredit) !== ''
        ? Number(rawCredit)
        : null;
    if (
      creditDays !== null &&
      (isNaN(creditDays) || !Number.isInteger(creditDays) || creditDays < 0 || creditDays > 365)
    ) {
      this.partyError = 'Default credit days must be an integer between 0 and 365.';
      return;
    }

    this.isAddingParty = true;
    this.mastersService
      .createParty({
        name,
        phone,
        email: email || null,
        default_credit_days: creditDays,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isAddingParty = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res) => {
          if (res?.status === 200 || res?.status === 201) {
            const createdId = res?.data?.id ? Number(res.data.id) : null;
            this.loadLookups();

            if (this.viewMode === 'form' && this.saudaForm && createdId) {
              const currentType = this.saudaForm.get('saudaType')?.value;
              if (currentType === 'Purchase') {
                this.saudaForm.patchValue({ sellerId: createdId });
                this.onSellerSelected();
              } else {
                this.saudaForm.patchValue({ buyerId: createdId });
                this.onBuyerSelected();
              }
            }

            this.closeAddPartyModal();
            this.notificationService.show(
              res?.message || `Party "${name}" added successfully.`,
              'success',
              3000,
            );
          } else {
            this.partyError = res?.message || 'Failed to add party.';
          }
        },
        error: (err: { error?: { message?: string }; message?: string }) => {
          this.partyError =
            err?.error?.message || err?.message || 'Failed to add party.';
        },
      });
  }

  getRecordBadgeClass(status: string): string {
    if (status === 'Voided') return 'badge-red';
    if (status === 'On Hold') return 'badge-purple';
    if (status === 'Completed') return 'badge-green';
    return 'badge-blue';
  }

  getAmendmentBadgeClass(status?: string): string {
    if (status === 'Pending Approval') return 'badge-amber';
    if (status === 'Approved') return 'badge-green';
    if (status === 'Rejected') return 'badge-red';
    return '';
  }
}
