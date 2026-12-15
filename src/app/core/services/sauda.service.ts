import { HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiEnvelope, ApiService } from './api.service';
import { JwtService } from './jwt.service';

export type SaudaType =
  | 'Brokerage'
  | 'Purchase'
  | 'Sales'
  | 'Forward'
  | 'Direct Sale';
export type SaudaStatus =
  | 'Open'
  | 'Partial'
  | 'Completed'
  | 'Voided'
  | 'On Hold'
  | 'Partly Sold'
  | 'Sold';
export type BrokerageBillingMode =
  | 'PS-1: Split'
  | 'PS-2: Buyer pays all'
  | 'PS-3: Everything together';
export type TruckStatus =
  | 'Scheduled'
  | 'Loaded'
  | 'In Transit'
  | 'Delivered'
  | 'Removed';

export interface RevisionDiff {
  field: string;
  oldValue: string;
  newValue: string;
}

export interface RevisionEntry {
  version: number;
  changedAt: string;
  changedBy: string;
  action: 'Created' | 'Updated' | 'Voided' | 'Removed';
  reason: string;
  changes: RevisionDiff[];
}

export type PackagingUom =
  | 'Bag'
  | 'Crate'
  | 'Box'
  | 'Carton'
  | 'Sack'
  | 'Loose';
export type WeightUom = 'KG' | 'Quintal' | 'MT' | 'QTL';

export interface CommodityLineItem {
  commodity: string;
  packagingUom?: PackagingUom;
  packagingQty?: number;
  weightUom?: WeightUom;
  actualWeight: number;
  rate?: number;
  ratePerKg?: number;
  buyerBrokerage?: number;
  sellerBrokerage?: number;
  lineTotal?: number;
}

export type AmendmentStatus =
  | 'None'
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected';

export interface SaudaRawRevision {
  version?: number;
  revision_number?: number;
  changed_at?: string | null;
  created_at?: string | null;
  changedAt?: string | null;
  changed_by?: { name?: string } | string | null;
  created_by?: { name?: string } | string | null;
  actor?: { name?: string } | null;
  user?: { name?: string } | null;
  changedBy?: string | null;
  action?: string;
  event?: string;
  reason?: string | null;
  remarks?: string | null;
  changes?: unknown;
  diff?: unknown;
  changed_fields?: unknown;
}

export interface SaudaAmendmentApiItem {
  id?: number | string;
  sauda?: { id?: number | string; sauda_no?: string } | null;
  sauda_id?: number | string;
  maker?: { name?: string } | string | null;
  requested_by?: { name?: string } | null;
  created_by?: { name?: string } | string | null;
  maker_name?: string | null;
  checker?: { name?: string } | null;
  reviewed_by?: { name?: string } | null;
  decided_by?: { name?: string } | null;
  checker_name?: string | null;
  submitted_at?: string | null;
  created_at?: string | null;
  decided_at?: string | null;
  reviewed_at?: string | null;
  reason?: string | null;
  rejection_reason?: string | null;
  status?: string;
  payload?: Record<string, unknown>;
  changes?: unknown;
  diff?: unknown;
  changed_fields?: unknown;
}

export interface SaudaAmendmentRecord {
  id: string;
  saudaId: string;
  saudaNo: string;
  maker: string;
  submittedAt: string;
  reason: string;
  proposedPayload: Record<string, unknown>;
  status: 'Pending Approval' | 'Approved' | 'Rejected';
  checker?: string;
  decidedAt?: string;
  rejectionReason?: string;
  changes: RevisionDiff[];
}

export interface SaudaRecord {
  id: string;
  saudaNo: string;
  saudaDate: string;
  saudaType: SaudaType;
  clientFirm: string;
  sellerName: string;
  buyerName: string;
  partyName: string;
  commodityItems: CommodityLineItem[];
  commodity: string;
  quantityMt: number;
  heldQuantityMt?: number;
  soldQuantityMt?: number;
  linkedSalesSaudaIds?: string[];
  totalAmountInr: number;
  expectedDeliveryDate?: string;
  dueDate?: string;
  warehouseId?: string;
  warehouseName?: string;
  godownName?: string;
  chamberName?: string;
  stackNumber?: string;
  brokerageBillingMode?: BrokerageBillingMode;
  linkedPurchaseSaudaId?: string;
  linkedPurchaseSaudaNo?: string;
  buyerBrokerageAmount?: number;
  sellerBrokerageAmount?: number;
  totalBrokerageAmount?: number;
  sellerCreditPeriodDays: number | null;
  sellerCreditStartDate: string;
  sellerDueDate: string;
  buyerCreditPeriodDays: number | null;
  buyerCreditStartDate: string;
  buyerDueDate: string;
  conditions?: string[];
  isUnsold?: boolean;
  remarks: string;
  status: SaudaStatus;
  currentVersion: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  amendmentStatus?: AmendmentStatus;
  pendingAmendment?: SaudaAmendmentRecord;
  voidInfo?: {
    voidedBy: string;
    voidedAt: string;
    reason: string;
  };
  revisions: RevisionEntry[];
  isInvoiced?: boolean;
  invoiceId?: string;
  invoiceNo?: string;
}

export interface TruckEntryRecord {
  id: string;
  entryNo: string;
  entryType?: string;
  saudaId: string;
  saudaNo: string;
  saudaType: SaudaType;
  clientFirm?: string;
  sellerName?: string;
  buyerName?: string;
  partyName?: string;
  invoiceNo?: string;
  dueDate?: string;
  warehouse?: string;
  warehouseId?: string;
  godownName?: string;
  chamberName?: string;
  stackNumber?: string;
  vehicleNo: string;
  driverName?: string;
  driverPhone?: string;
  transporterName?: string;
  lrNo?: string;
  commodityItems: CommodityLineItem[];
  commodities: string;
  loadedQtyMt: number;
  freightRatePerMt: number;
  advancePaid: number;
  dispatchDate: string;
  expectedArrivalDate: string;
  status: TruckStatus;
  isFinalSubmit?: boolean;
  remarks: string;
  currentVersion: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  removalInfo?: {
    removedBy: string;
    removedAt: string;
    reason: string;
  };
  revisions: RevisionEntry[];
}

export interface FirmRecord {
  id: string;
  name: string;
  email?: string;
  whatsappNumber?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SellerRecord {
  id: string;
  name: string;
  phone: string;
  email?: string;
  defaultCreditDays: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BuyerRecord {
  id: string;
  name: string;
  phone: string;
  email?: string;
  defaultCreditDays: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PackagingUomRecord {
  id: string;
  name: string;
  bagQuantity?: number;
  unit?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WarehouseRecord {
  id: string;
  name: string;
  partyName?: string;
  clientFirm?: string;
  address: string;
  city: string;
  contactPerson?: string;
  contactPhone?: string;
  remarks?: string;
  isActive: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface ChamberConfig {
  id: string;
  name: string;
  capacityMt?: number;
  stackNumbers: string[];
}

export interface GodownRecord {
  id: string;
  warehouseId: string;
  warehouseName: string;
  partyName?: string;
  name: string;
  supervisor?: string;
  supervisorPhone?: string;
  capacityMt?: number;
  remarks?: string;
  chambers: ChamberConfig[];
  isActive: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export type SaudaApiType = 'Purchase' | 'Sales' | 'Brokerage' | 'Forward';

export interface SaudaCreateItemPayload {
  product_id: number;
  weight_qtl: number;
  rate_per_kg: number;
}

export interface SaudaCreatePayload {
  sauda_type: SaudaApiType;
  sauda_date: string;
  due_date?: string | null;
  firm_id: number;
  seller_id?: number | null;
  buyer_id?: number | null;
  is_unsold?: boolean;
  items: SaudaCreateItemPayload[];
  conditions: string[];
  remarks: string | null;
}

export interface SaudaUpdatePayload extends SaudaCreatePayload {
  reason: string;
}

interface SaudaVoidPayload {
  reason: string;
  confirm: boolean;
}

interface SaudaListParams {
  search?: string;
  sauda_type?: string;
  status?: string;
  amendment_status?: string;
  firm_id?: number | string;
  party_id?: number | string;
  product_id?: number | string;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

export interface SaudaApiLineItem {
  id?: number;
  product_id?: number;
  product?: { id: number; name: string } | null;
  product_name?: string | null;
  commodity?: string | null;
  weight_qtl?: number | string;
  rate_per_kg?: number | string;
  line_total?: number | string;
  total_amount?: number | string;
  amount?: number | string;
}

export interface SaudaRelatedTruckLineItem {
  id?: number;
  product?: { id: number; name: string } | null;
  uom?: { id: number; name: string } | null;
  packaging_qty?: number | string | null;
  weight_qtl?: number | string | null;
  rate_per_kg?: number | string | null;
  line_total?: number | string | null;
}

export interface SaudaRelatedTruckItem {
  id: number;
  entry_no?: string;
  entry_type?: string;
  firm?: { id: number; name: string } | null;
  party?: { id: number; name: string } | null;
  seller?: { id: number; name: string } | null;
  buyer?: { id: number; name: string } | null;
  party_label?: string | null;
  invoice_no?: string | null;
  due_date?: string | null;
  warehouse?: { id: number; name: string } | null;
  godown?: { id: number; name: string } | null;
  chamber?: { id: number; name: string } | null;
  stack?: { id: number; stack_no: string } | null;
  vehicle_no?: string | null;
  loaded_qty_qtl?: number | string | null;
  total_amount?: number | string | null;
  dispatch_date?: string | null;
  status?: string;
  is_final_submit?: boolean;
  stock_impact?: string | null;
  remarks?: string | null;
  commodities?: string | null;
  items?: SaudaRelatedTruckLineItem[];
}

export interface SaudaRelatedJournalVoucher {
  id: number;
  voucher_no?: string;
  entry_date?: string | null;
  firm?: { id: number; name: string } | null;
  sauda?: { id: number; sauda_no: string } | null;
  truck?: { id: number; entry_no: string } | null;
  buyer?: { id: number; name: string } | null;
  seller?: { id: number; name: string } | null;
  invoice_no?: string | null;
  is_brokerage?: boolean;
  party_scope?: string | null;
  party?: { id: number; name: string } | null;
  heads?: Record<string, number | string | null> | null;
  total_adjustments?: number | string | null;
  narration?: string | null;
  settlement?: {
    voucher_amount?: number | string | null;
    settled_amount?: number | string | null;
    pending_amount?: number | string | null;
  } | null;
  payment_entry_ids?: number[];
}

export interface SaudaRelatedPaymentEntry {
  id: number;
  entry_no?: string;
  entry_date?: string | null;
  party?: { id: number; name: string } | null;
  journal_entry?: { id: number; voucher_no: string } | null;
  voucher_details?: string | null;
  received_amount?: number | string | null;
  payment_amount?: number | string | null;
  balance_after?: number | string | null;
  narration?: string | null;
  source?: string | null;
}

export interface SaudaRelatedLinkedSale {
  id: number;
  sauda_no?: string;
  sauda_date?: string | null;
  sauda_type?: string | null;
  buyer?: { id: number; name: string } | null;
  buyer_name?: string | null;
  party_label?: string | null;
  commodities?: string | null;
  quantity_qtl?: number | string | null;
  total_amount?: number | string | null;
  status?: string | null;
  due_date?: string | null;
}

export interface SaudaRelatedData {
  trucks?: SaudaRelatedTruckItem[];
  journal_vouchers?: SaudaRelatedJournalVoucher[];
  payment_entries?: SaudaRelatedPaymentEntry[];
  linked_sales?: SaudaRelatedLinkedSale[];
}

export interface SaudaApiItem {
  id: number;
  sauda_no?: string;
  sauda_number?: string;
  sauda_date?: string;
  due_date?: string | null;
  sauda_type: SaudaApiType | string;
  firm_id?: number | null;
  firm?: { id: number; name: string } | null;
  firm_name?: string | null;
  seller_id?: number | null;
  seller?: { id: number; name: string } | null;
  seller_name?: string | null;
  buyer_id?: number | null;
  buyer?: { id: number; name: string } | null;
  buyer_name?: string | null;
  party_label?: string | null;
  party_name?: string | null;
  is_unsold?: boolean;
  status?: string;
  amendment_status?: string | null;
  pending_amendment_id?: number | null;
  pending_amendment?: SaudaAmendmentApiItem | null;
  linked_purchase_sauda_id?: number | string | null;
  linked_purchase_sauda_no?: string | null;
  remarks?: string | null;
  conditions?: string[] | null;
  commodities?: string | null;
  items?: SaudaApiLineItem[];
  quantity_qtl?: number | string | null;
  total_weight_qtl?: number | string | null;
  total_weight_mt?: number | string | null;
  held_qty_qtl?: number | string | null;
  sold_qty_qtl?: number | string | null;
  dispatched_qty_qtl?: number | string | null;
  remaining_qty_qtl?: number | string | null;
  active_truck_count?: number | null;
  total_amount?: number | string | null;
  total_amount_inr?: number | string | null;
  total_value?: number | string | null;
  version?: number;
  current_version?: number;
  void?: {
    reason?: string;
    voided_at?: string;
    voided_by?: string | { id: number; name: string };
  } | null;
  related?: SaudaRelatedData | null;
  created_by?: number | string | { id: number; name: string } | null;
  created_at?: string;
  updated_at?: string;
}

@Injectable({
  providedIn: 'root',
})
export class SaudaService {
  private apiservice = inject(ApiService);
  private jwtService = inject(JwtService);

  private authHeaders(): HttpHeaders {
    const token = this.jwtService.getToken();
    return new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });
  }

  private buildListParams(params?: SaudaListParams): HttpParams {
    let httpParams = new HttpParams();
    if (!params) return httpParams;

    if (params.search && params.search.trim()) {
      httpParams = httpParams.set('search', params.search.trim());
    }
    if (params.sauda_type) {
      httpParams = httpParams.set('sauda_type', params.sauda_type);
    }
    if (params.status) {
      httpParams = httpParams.set('status', params.status);
    }
    if (params.amendment_status) {
      httpParams = httpParams.set('amendment_status', params.amendment_status);
    }
    if (params.firm_id !== undefined && params.firm_id !== null && params.firm_id !== '') {
      httpParams = httpParams.set('firm_id', String(params.firm_id));
    }
    if (params.party_id !== undefined && params.party_id !== null && params.party_id !== '') {
      httpParams = httpParams.set('party_id', String(params.party_id));
    }
    if (params.product_id !== undefined && params.product_id !== null && params.product_id !== '') {
      httpParams = httpParams.set('product_id', String(params.product_id));
    }
    if (params.from) {
      httpParams = httpParams.set('from', params.from);
    }
    if (params.to) {
      httpParams = httpParams.set('to', params.to);
    }
    if (params.page) {
      httpParams = httpParams.set('page', String(params.page));
    }
    if (params.per_page) {
      httpParams = httpParams.set('per_page', String(params.per_page));
    }
    return httpParams;
  }

  getSaudas(params?: SaudaListParams): Observable<ApiEnvelope> {
    return this.apiservice.get('saudas', {
      headers: this.authHeaders(),
      params: this.buildListParams(params),
    });
  }

  createSauda(body: SaudaCreatePayload): Observable<ApiEnvelope> {
    return this.apiservice.post('saudas', body, {
      headers: this.authHeaders(),
    });
  }

  getSaudaById(id: number | string): Observable<ApiEnvelope> {
    return this.apiservice.get(`saudas/${id}`, {
      headers: this.authHeaders(),
    });
  }

  updateSauda(id: number | string, body: SaudaUpdatePayload): Observable<ApiEnvelope> {
    return this.apiservice.put(`saudas/${id}`, body, {
      headers: this.authHeaders(),
    });
  }

  requestAmendment(
    id: number | string,
    body: SaudaUpdatePayload,
  ): Observable<ApiEnvelope> {
    return this.apiservice.post(`saudas/${id}/amendments`, body, {
      headers: this.authHeaders(),
    });
  }

  getSaudaRevisions(id: number | string): Observable<ApiEnvelope> {
    return this.apiservice.get(`saudas/${id}/revisions`, {
      headers: this.authHeaders(),
    });
  }

  getSaudaAmendments(id: number | string): Observable<ApiEnvelope> {
    return this.apiservice.get(`saudas/${id}/amendments`, {
      headers: this.authHeaders(),
    });
  }

  getAmendmentById(amendmentId: number | string): Observable<ApiEnvelope> {
    return this.apiservice.get(`amendments/${amendmentId}`, {
      headers: this.authHeaders(),
    });
  }

  approveAmendment(amendmentId: number | string): Observable<ApiEnvelope> {
    return this.apiservice.post(
      `amendments/${amendmentId}/approve`,
      {},
      {
        headers: this.authHeaders(),
      },
    );
  }

  rejectAmendment(
    amendmentId: number | string,
    reason: string,
  ): Observable<ApiEnvelope> {
    return this.apiservice.post(
      `amendments/${amendmentId}/reject`,
      { reason },
      {
        headers: this.authHeaders(),
      },
    );
  }

  executeForwardSauda(id: number | string): Observable<ApiEnvelope> {
    return this.apiservice.post(
      `saudas/${id}/execute-forward`,
      {},
      {
        headers: this.authHeaders(),
      },
    );
  }

  voidSauda(id: number | string, body: SaudaVoidPayload): Observable<ApiEnvelope> {
    return this.apiservice.post(`saudas/${id}/void`, body, {
      headers: this.authHeaders(),
    });
  }
}
