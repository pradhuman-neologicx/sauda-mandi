import { HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiEnvelope, ApiService } from './api.service';
import { JwtService } from './jwt.service';

export type TruckEntryType =
  | 'Purchase'
  | 'Sales'
  | 'Brokerage'
  | 'Unsold Sauda'
  | 'Direct Entry';

export type TruckStatus =
  | 'Scheduled'
  | 'Loaded'
  | 'In Transit'
  | 'Delivered'
  | 'Removed';

export type PackagingUom =
  | 'Bag'
  | 'Crate'
  | 'Box'
  | 'Carton'
  | 'Sack'
  | 'Loose'
  | string;

export type WeightUom = 'KG' | 'Quintal' | 'MT' | 'QTL';

export interface RevisionDiff {
  field: string;
  oldValue: string;
  newValue: string;
}

export interface RevisionEntry {
  version: number;
  changedAt: string;
  changedBy: string;
  action: 'Created' | 'Updated' | 'Voided' | 'Removed' | string;
  reason: string;
  changes: RevisionDiff[];
}

export interface TruckCommodityLineItem {
  id?: number;
  productId?: number | null;
  uomId?: number | null;
  commodity: string;
  packagingUom?: PackagingUom;
  uoms?: Array<{ id: number; name: string }>;
  packagingQty?: number;
  weightUom?: WeightUom;
  actualWeight: number;
  originalWeightQtl?: number;
  dispatchedQtl?: number;
  remainingQtl?: number;
  rate?: number;
  ratePerKg?: number;
  lineTotal?: number;
}

export interface TruckEntryRecord {
  id: string;
  entryNo: string;
  entryType?: TruckEntryType;
  saudaId: string;
  saudaNo: string;
  saudaType: string;
  clientFirm: string;
  firmId?: number | null;
  partyId?: number | null;
  sellerId?: number | null;
  buyerId?: number | null;
  sellerName?: string;
  buyerName?: string;
  partyName?: string;
  warehouseId?: string;
  warehouse?: string;
  godownId?: string;
  godownName?: string;
  chamberId?: string;
  chamberName?: string;
  stackId?: number | null;
  stackNumber?: string;
  dispatchDate: string;
  expectedArrivalDate: string;
  vehicleNo: string;
  invoiceNo?: string;
  dueDate?: string;
  status: TruckStatus;
  loadedQtyMt: number;
  totalWeightQtl: number;
  freightRatePerMt: number;
  advancePaid: number;
  isFinalSubmit?: boolean;
  commodityItems: TruckCommodityLineItem[];
  commodities: string;
  totalAmountInr?: number;
  remarks: string;
  version: number;
  saudaRemainingQtyQtl?: number | null;
  saudaTotalQtyQtl?: number | null;
  saudaStatus?: string | null;
  removalInfo?: {
    reason: string;
    removedAt: string;
    removedBy: string;
  };
  revisions: RevisionEntry[];
  createdAt: string;
  createdBy: string;
}

interface TruckListParams {
  search?: string;
  entry_type?: string;
  status?: string;
  firm_id?: number | string;
  sauda_id?: number | string;
  party_id?: number | string;
  warehouse_id?: number | string;
  product_id?: number | string;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

interface EligibleSaudaParams {
  entry_type: 'Purchase' | 'Sales' | 'Brokerage';
  firm_id?: number | string;
  party_id?: number | string;
  exclude_truck_id?: number | string;
  include_sauda_id?: number | string;
}

export interface TruckItemPayload {
  product_id: number;
  uom_id?: number | null;
  packaging_qty?: number | null;
  weight_qtl: number;
  rate_per_kg: number;
}

export interface TruckCreatePayload {
  entry_type: TruckEntryType;
  sauda_id?: number | null;
  firm_id?: number | null;
  party_id?: number | null;
  seller_id?: number | null;
  buyer_id?: number | null;
  warehouse_id?: number | null;
  godown_id?: number | null;
  godown_chamber_id?: number | null;
  godown_stack_id?: number | null;
  vehicle_no: string;
  invoice_no?: string | null;
  due_date?: string | null;
  dispatch_date: string;
  is_final_submit?: boolean;
  remarks?: string | null;
  items: TruckItemPayload[];
}

export interface TruckUpdatePayload extends TruckCreatePayload {
  reason: string;
  version: number;
}

@Injectable({
  providedIn: 'root',
})
export class TruckService {
  private apiservice = inject(ApiService);
  private jwtService = inject(JwtService);

  private authHeaders(): HttpHeaders {
    const token = this.jwtService.getToken();
    return new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });
  }

  getEligibleSaudas(params: EligibleSaudaParams): Observable<ApiEnvelope> {
    let httpParams = new HttpParams().set('entry_type', params.entry_type);
    if (
      params.firm_id !== undefined &&
      params.firm_id !== null &&
      params.firm_id !== ''
    ) {
      httpParams = httpParams.set('firm_id', String(params.firm_id));
    }
    if (
      params.party_id !== undefined &&
      params.party_id !== null &&
      params.party_id !== ''
    ) {
      httpParams = httpParams.set('party_id', String(params.party_id));
    }
    if (
      params.exclude_truck_id !== undefined &&
      params.exclude_truck_id !== null &&
      params.exclude_truck_id !== ''
    ) {
      httpParams = httpParams.set(
        'exclude_truck_id',
        String(params.exclude_truck_id),
      );
    }
    if (
      params.include_sauda_id !== undefined &&
      params.include_sauda_id !== null &&
      params.include_sauda_id !== ''
    ) {
      httpParams = httpParams.set(
        'include_sauda_id',
        String(params.include_sauda_id),
      );
    }

    return this.apiservice.get('saudas/eligible-for-truck', {
      headers: this.authHeaders(),
      params: httpParams,
    });
  }

  getTrucks(params?: TruckListParams): Observable<ApiEnvelope> {
    let httpParams = new HttpParams();
    if (params) {
      if (params.search && params.search.trim()) {
        httpParams = httpParams.set('search', params.search.trim());
      }
      if (params.entry_type) {
        httpParams = httpParams.set('entry_type', params.entry_type);
      }
      if (params.status) {
        httpParams = httpParams.set('status', params.status);
      }
      if (
        params.firm_id !== undefined &&
        params.firm_id !== null &&
        params.firm_id !== ''
      ) {
        httpParams = httpParams.set('firm_id', String(params.firm_id));
      }
      if (
        params.sauda_id !== undefined &&
        params.sauda_id !== null &&
        params.sauda_id !== ''
      ) {
        httpParams = httpParams.set('sauda_id', String(params.sauda_id));
      }
      if (
        params.party_id !== undefined &&
        params.party_id !== null &&
        params.party_id !== ''
      ) {
        httpParams = httpParams.set('party_id', String(params.party_id));
      }
      if (
        params.warehouse_id !== undefined &&
        params.warehouse_id !== null &&
        params.warehouse_id !== ''
      ) {
        httpParams = httpParams.set('warehouse_id', String(params.warehouse_id));
      }
      if (
        params.product_id !== undefined &&
        params.product_id !== null &&
        params.product_id !== ''
      ) {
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
    }

    return this.apiservice.get('trucks', {
      headers: this.authHeaders(),
      params: httpParams,
    });
  }

  getTruckById(id: number | string): Observable<ApiEnvelope> {
    return this.apiservice.get(`trucks/${id}`, {
      headers: this.authHeaders(),
    });
  }

  createTruck(body: TruckCreatePayload): Observable<ApiEnvelope> {
    return this.apiservice.post('trucks', body, {
      headers: this.authHeaders(),
    });
  }

  updateTruck(id: number | string, body: TruckUpdatePayload): Observable<ApiEnvelope> {
    return this.apiservice.put(`trucks/${id}`, body, {
      headers: this.authHeaders(),
    });
  }

  changeTruckStatus(
    id: number | string,
    status: TruckStatus | string,
  ): Observable<ApiEnvelope> {
    return this.apiservice.post(
      `trucks/${id}/status`,
      { status },
      { headers: this.authHeaders() },
    );
  }

  removeTruck(id: number | string, reason: string): Observable<ApiEnvelope> {
    return this.apiservice.post(
      `trucks/${id}/remove`,
      { reason },
      { headers: this.authHeaders() },
    );
  }

  getTruckRevisions(id: number | string): Observable<ApiEnvelope> {
    return this.apiservice.get(`trucks/${id}/revisions`, {
      headers: this.authHeaders(),
    });
  }
}
