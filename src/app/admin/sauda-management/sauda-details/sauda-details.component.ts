import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import {
  AmendmentStatus,
  RevisionDiff,
  RevisionEntry,
  SaudaAmendmentApiItem,
  SaudaApiItem,
  SaudaRawRevision,
  SaudaService,
  SaudaStatus,
  SaudaType,
  WeightUom,
} from 'src/app/core/services/sauda.service';
import { ApiEnvelope } from 'src/app/core/services/api.service';
import { JwtService } from 'src/app/core/services/jwt.service';
import { NotificationService } from 'src/app/core/services/notificationnew.service';
import type {
  SaudaAmendmentHistoryItem,
  SaudaCommodityViewItem,
  SaudaViewRecord,
} from '../sauda-management.component';

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule],
  selector: 'app-sauda-details',
  styleUrl: './sauda-details.component.scss',
  templateUrl: './sauda-details.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class SaudaDetailsComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private saudaService = inject(SaudaService);
  private jwtService = inject(JwtService);
  private notificationService = inject(NotificationService);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);

  selectedSauda: SaudaViewRecord | null = null;
  isLoading = false;
  loadError = '';

  isChecker = true;
  isExecutingForward = false;

  activeTab: 'details' | 'history' = 'details';
  historySubTab: 'revisions' | 'amendments' = 'revisions';
  isHistoryLoading = false;
  historyLoaded = false;
  revisionsList: RevisionEntry[] = [];
  amendmentHistoryList: SaudaAmendmentHistoryItem[] = [];

  ngOnInit(): void {
    const role =
      this.jwtService.getadmiRole() || this.jwtService.getUser()?.role || '';
    const isOperationsExecutive =
      String(role).trim().toLowerCase() === 'operations executive';
    this.isChecker = !isOperationsExecutive;

    const stateSauda = history.state?.sauda as SaudaViewRecord | undefined;
    if (stateSauda && stateSauda.id) {
      this.selectedSauda = stateSauda;
    }

    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const id = params.get('id');
        if (!id) {
          this.loadError = 'Invalid Sauda ID.';
          return;
        }
        this.historyLoaded = false;
        this.revisionsList = [];
        this.amendmentHistoryList = [];
        this.fetchSaudaDetails(id);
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

  private mapSauda(item: SaudaApiItem): SaudaViewRecord {
    const rawType = (item.sauda_type || 'Brokerage') as SaudaType;
    const firmId =
      item.firm_id !== undefined && item.firm_id !== null
        ? Number(item.firm_id)
        : item.firm?.id
          ? Number(item.firm.id)
          : null;
    const clientFirm = item.firm?.name || item.firm_name || '—';

    const sellerId =
      item.seller_id !== undefined && item.seller_id !== null
        ? Number(item.seller_id)
        : item.seller?.id
          ? Number(item.seller.id)
          : null;
    const sellerName = item.seller?.name || item.seller_name || '';

    const buyerId =
      item.buyer_id !== undefined && item.buyer_id !== null
        ? Number(item.buyer_id)
        : item.buyer?.id
          ? Number(item.buyer.id)
          : null;
    const buyerName = item.buyer?.name || item.buyer_name || '';

    let partyName = item.party_label || item.party_name || '';
    if (!partyName) {
      if (rawType === 'Purchase') {
        partyName = sellerName || '—';
      } else if (rawType === 'Sales') {
        partyName = buyerName || '—';
      } else {
        partyName = [sellerName, buyerName].filter(Boolean).join(' → ') || '—';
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
        it.product?.name || it.product_name || it.commodity || '';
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

    const commodityNames = commodityItems.map((c) => c.commodity).filter(Boolean);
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
      ? this.mapPendingAmendmentRecord(
          item.pending_amendment,
          String(item.id),
          item.sauda_no || `SAUDA-${item.id}`,
        )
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
      linkedPurchaseSaudaId: item.linked_purchase_sauda_id
        ? String(item.linked_purchase_sauda_id)
        : undefined,
      linkedPurchaseSaudaNo:
        item.linked_purchase_sauda_no || undefined,
    };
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
      rejectionReason: a?.rejection_reason
        ? String(a.rejection_reason)
        : undefined,
      changes: this.mapDiffChanges(a?.changes || a?.diff || a?.changed_fields),
    };
  }

  private fetchSaudaDetails(id: string): void {
    this.loadError = '';
    if (!this.selectedSauda || String(this.selectedSauda.id) !== String(id)) {
      this.isLoading = true;
    }

    this.saudaService
      .getSaudaById(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          const raw = (res?.data ?? res) as SaudaApiItem | undefined;
          if (raw && raw.id) {
            this.selectedSauda = this.mapSauda(raw);
          } else if (!this.selectedSauda) {
            this.loadError = 'Sauda details not found.';
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.isLoading = false;
          if (!this.selectedSauda) {
            this.loadError = 'Failed to load Sauda details.';
          }
          this.cdr.detectChanges();
        },
      });
  }

  switchTab(tab: 'details' | 'history'): void {
    this.activeTab = tab;
    if (tab === 'history' && this.selectedSauda && !this.historyLoaded) {
      this.loadHistory(this.selectedSauda.id);
    }
  }

  private loadHistory(saudaId: string): void {
    this.isHistoryLoading = true;
    forkJoin({
      revisions: this.saudaService
        .getSaudaRevisions(saudaId)
        .pipe(catchError(() => of(null))),
      amendments: this.saudaService
        .getSaudaAmendments(saudaId)
        .pipe(catchError(() => of(null))),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isHistoryLoading = false;
          this.historyLoaded = true;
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

        const amendData = amendments?.data as { items?: SaudaAmendmentApiItem[]; amendments?: SaudaAmendmentApiItem[] } | SaudaAmendmentApiItem[] | undefined;
        const rawAmends =
          (!Array.isArray(amendData) ? amendData?.items || amendData?.amendments : undefined) ||
          (Array.isArray(amendData) ? amendData : []) ||
          [];
        this.amendmentHistoryList = (
          Array.isArray(rawAmends) ? rawAmends : []
        ).map((a: SaudaAmendmentApiItem, idx: number) => this.mapAmendmentHistoryItem(a, idx));

        this.isHistoryLoading = false;
        this.historyLoaded = true;
        this.cdr.detectChanges();
      });
  }

  executeForwardSauda(): void {
    if (!this.selectedSauda || this.isExecutingForward) return;
    const saudaId = this.selectedSauda.id;
    this.isExecutingForward = true;

    this.saudaService
      .executeForwardSauda(saudaId)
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
          const raw = res?.data as SaudaApiItem | undefined;
          if (raw && raw.id) {
            this.selectedSauda = this.mapSauda(raw);
          } else {
            this.fetchSaudaDetails(saudaId);
          }
        },
        error: (err: unknown) => {
          const httpErr = err as { error?: { message?: string }; message?: string } | undefined;
          this.notificationService.show(
            httpErr?.error?.message || httpErr?.message || 'Failed to execute Forward Sauda.',
            'error',
            3500,
          );
        },
      });
  }

  getItemQuantityQtl(item: SaudaCommodityViewItem): number {
    const wt = Number(item.actualWeight || 0);
    if (item.weightUom === 'KG') return Number((wt / 100).toFixed(3));
    if (item.weightUom === 'MT') return Number((wt * 10).toFixed(3));
    return Number(wt.toFixed(3));
  }

  getItemQuantityMt(item: SaudaCommodityViewItem): number {
    return Number((this.getItemQuantityQtl(item) / 10).toFixed(3));
  }

  getRecordBadgeClass(status: string): string {
    switch (status) {
      case 'Completed':
        return 'badge-green';
      case 'Partial':
        return 'badge-amber';
      case 'On Hold':
        return 'badge-purple';
      case 'Voided':
        return 'badge-slate';
      default:
        return 'badge-blue';
    }
  }

  goBack(): void {
    this.router.navigate(['/admin/sauda-management']);
  }

  editSauda(): void {
    if (!this.selectedSauda) return;
    this.router.navigate(['/admin/sauda-management'], {
      queryParams: { editId: this.selectedSauda.id },
    });
  }

  reviewAmendment(): void {
    if (!this.selectedSauda) return;
    this.router.navigate(['/admin/sauda-management'], {
      queryParams: { reviewId: this.selectedSauda.id },
    });
  }
}
