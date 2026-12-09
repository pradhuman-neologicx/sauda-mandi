import { HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiEnvelope, ApiService } from './api.service';
import { JwtService } from './jwt.service';

export type PackagingUom =
  | 'Bag'
  | 'Crate'
  | 'Box'
  | 'Carton'
  | 'Sack'
  | 'Loose'
  | string;

export interface PackagingUomRecord {
  id: string;
  name: string;
  bagQuantity: number;
  unit: string;
  isActive: boolean;
}

export interface ChamberConfig {
  id: string;
  name: string;
  stackNumbers: string[];
}

export interface GodownRecord {
  id: string;
  warehouseId: string;
  warehouseName: string;
  name: string;
  chambers?: ChamberConfig[];
  isActive: boolean;
}

export interface WarehouseRecord {
  id: string;
  name: string;
  isActive: boolean;
}

export interface CommodityRecord {
  id: string;
  name: string;
  isActive: boolean;
}

export interface FirmRecord {
  id: string;
  name: string;
  isActive: boolean;
}

export interface InventoryRecord {
  id: string;
  warehouseId: string;
  warehouseName: string;
  isActiveWarehouse: boolean;
  godownId?: string;
  godownName?: string;
  chamberId?: string;
  chamberName?: string;
  stackNumber?: string;
  productId: string;
  productName: string;
  categoryId: string;
  categoryName: string;
  subCategoryName: string;
  commodity: string;
  partyName?: string;
  clientFirm: string;
  packagingUom: PackagingUom;
  availableUnits: number;
  availableWeightMt: number;
  averageWeightKg: number;
  minThresholdMt: number;
  lastUpdated: string;
}

export interface StockAdjustmentRecord {
  id: string;
  adjNo: string;
  partyName?: string;
  clientFirm: string;
  warehouseId: string;
  warehouseName: string;
  isActiveWarehouse: boolean;
  godownId?: string;
  godownName?: string;
  chamberId?: string;
  chamberName?: string;
  stackNumber?: string;
  commodity: string;
  productId?: string;
  productName?: string;
  adjustmentType: 'Increase' | 'Decrease';
  packagingUom: PackagingUom;
  quantity: number;
  totalWeightMt: number;
  averageWeightKg: number;
  reason: string;
  adjustmentDate: string;
  submittedAt: string;
  makerRole: string;
  makerName: string;
  status: 'Pending Approval' | 'Approved' | 'Rejected';
  checkerRole?: string;
  checkerName?: string;
  reviewedAt?: string;
  rejectionReason?: string;
}

export interface StockMovementRecord {
  id: string;
  movementNo: string;
  movementType: 'Purchase Receipt' | 'Sales Dispatch' | 'Stock Adjustment';
  movementDirection: 'Stock In' | 'Stock Out';
  partyName?: string;
  clientFirm: string;
  warehouseName: string;
  godownName?: string;
  chamberName?: string;
  stackNumber?: string;
  commodity: string;
  packagingUom: PackagingUom;
  quantity: number;
  totalWeightMt: number;
  averageWeightKg: number;
  sourceRef: string;
  sourceType?: string;
  sourceId?: number | string | null;
  truckNo?: string;
  movementDate: string;
  recordedAt: string;
  recordedBy: string;
  remarks?: string;
  makerCheckerDetails?: string;
  stockBalanceUnitsAfter: number;
  stockBalanceWeightMtAfter: number;
}

interface InventoryStockParams {
  group_by?: 'lot' | 'commodity' | 'product' | string;
  warehouse_id?: number | string;
  product_id?: number | string;
  party_id?: number | string;
  category_id?: number | string;
  sub_category_id?: number | string;
  only_available?: number | boolean | string;
  search?: string;
  page?: number;
  per_page?: number;
}

interface InventoryMovementParams {
  movement_type?: string;
  direction?: string;
  firm_id?: number | string;
  party_id?: number | string;
  warehouse_id?: number | string;
  product_id?: number | string;
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  per_page?: number;
}

interface StockAdjustmentListParams {
  status?: 'Pending Approval' | 'Approved' | 'Rejected' | string;
  adjustment_type?: 'Increase' | 'Decrease' | string;
  firm_id?: number | string;
  party_id?: number | string;
  warehouse_id?: number | string;
  product_id?: number | string;
  maker_id?: number | string;
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  per_page?: number;
}

interface CreateStockAdjustmentPayload {
  firm_id?: number | null;
  party_id: number;
  warehouse_id: number;
  godown_id?: number | null;
  godown_chamber_id?: number | null;
  godown_stack_id?: number | null;
  product_id: number;
  uom_id: number;
  adjustment_type: 'Increase' | 'Decrease';
  units: number;
  weight_qtl: number;
  reason: string;
  adjustment_date: string;
}

@Injectable({
  providedIn: 'root',
})
export class InventoryService {
  private apiservice = inject(ApiService);
  private jwtService = inject(JwtService);

  private authHeaders(): HttpHeaders {
    const token = this.jwtService.getToken();
    return new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });
  }

  getStock(params?: InventoryStockParams): Observable<ApiEnvelope> {
    let httpParams = new HttpParams();
    if (params) {
      if (params.group_by) {
        httpParams = httpParams.set('group_by', params.group_by);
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
      if (
        params.party_id !== undefined &&
        params.party_id !== null &&
        params.party_id !== ''
      ) {
        httpParams = httpParams.set('party_id', String(params.party_id));
      }
      if (
        params.category_id !== undefined &&
        params.category_id !== null &&
        params.category_id !== ''
      ) {
        httpParams = httpParams.set('category_id', String(params.category_id));
      }
      if (
        params.sub_category_id !== undefined &&
        params.sub_category_id !== null &&
        params.sub_category_id !== ''
      ) {
        httpParams = httpParams.set(
          'sub_category_id',
          String(params.sub_category_id),
        );
      }
      if (
        params.only_available !== undefined &&
        params.only_available !== null &&
        params.only_available !== ''
      ) {
        const val =
          typeof params.only_available === 'boolean'
            ? params.only_available
              ? '1'
              : '0'
            : String(params.only_available);
        httpParams = httpParams.set('only_available', val);
      }
      if (params.search && params.search.trim()) {
        httpParams = httpParams.set('search', params.search.trim());
      }
      if (params.page) {
        httpParams = httpParams.set('page', String(params.page));
      }
      if (params.per_page) {
        httpParams = httpParams.set('per_page', String(params.per_page));
      }
    }

    return this.apiservice.get('inventory/stock', {
      headers: this.authHeaders(),
      params: httpParams,
    });
  }

  getStockMovements(params?: InventoryMovementParams): Observable<ApiEnvelope> {
    let httpParams = new HttpParams();
    if (params) {
      if (params.movement_type) {
        httpParams = httpParams.set('movement_type', params.movement_type);
      }
      if (params.direction) {
        httpParams = httpParams.set('direction', params.direction);
      }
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
      if (params.search && params.search.trim()) {
        httpParams = httpParams.set('search', params.search.trim());
      }
      if (params.page) {
        httpParams = httpParams.set('page', String(params.page));
      }
      if (params.per_page) {
        httpParams = httpParams.set('per_page', String(params.per_page));
      }
    }

    return this.apiservice.get('inventory/movements', {
      headers: this.authHeaders(),
      params: httpParams,
    });
  }

  getStockAdjustments(params?: StockAdjustmentListParams): Observable<ApiEnvelope> {
    let httpParams = new HttpParams();
    if (params) {
      if (params.status) {
        httpParams = httpParams.set('status', params.status);
      }
      if (params.adjustment_type) {
        httpParams = httpParams.set('adjustment_type', params.adjustment_type);
      }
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
      if (
        params.maker_id !== undefined &&
        params.maker_id !== null &&
        params.maker_id !== ''
      ) {
        httpParams = httpParams.set('maker_id', String(params.maker_id));
      }
      if (params.from) {
        httpParams = httpParams.set('from', params.from);
      }
      if (params.to) {
        httpParams = httpParams.set('to', params.to);
      }
      if (params.search && params.search.trim()) {
        httpParams = httpParams.set('search', params.search.trim());
      }
      if (params.page) {
        httpParams = httpParams.set('page', String(params.page));
      }
      if (params.per_page) {
        httpParams = httpParams.set('per_page', String(params.per_page));
      }
    }

    return this.apiservice.get('stock-adjustments', {
      headers: this.authHeaders(),
      params: httpParams,
    });
  }

  getStockAdjustmentById(id: number | string): Observable<ApiEnvelope> {
    return this.apiservice.get(`stock-adjustments/${id}`, {
      headers: this.authHeaders(),
    });
  }

  createStockAdjustment(body: CreateStockAdjustmentPayload): Observable<ApiEnvelope> {
    return this.apiservice.post('stock-adjustments', body, {
      headers: this.authHeaders(),
    });
  }

  approveStockAdjustment(id: number | string): Observable<ApiEnvelope> {
    return this.apiservice.post(
      `stock-adjustments/${id}/approve`,
      {},
      { headers: this.authHeaders() },
    );
  }

  rejectStockAdjustment(
    id: number | string,
    reason: string,
  ): Observable<ApiEnvelope> {
    return this.apiservice.post(
      `stock-adjustments/${id}/reject`,
      { reason },
      { headers: this.authHeaders() },
    );
  }
}
