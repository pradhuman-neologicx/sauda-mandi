import { HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiEnvelope, ApiService } from './api.service';
import { JwtService } from './jwt.service';

export interface UserApiItem {
  id: number;
  name: string;
  email: string;
  mobile: string;
  role: 'Admin' | 'Operations Executive';
  status: 'Active' | 'Inactive';
  password_setup_status: 'Pending' | 'Completed';
  firms?: Array<{ id: number; name: string }>;
  last_login_at?: string | null;
  created_by?: { id: number; name: string } | null;
  updated_by?: { id: number; name: string } | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface UserPayload {
  name: string;
  email: string;
  mobile: string;
  role: 'Admin' | 'Operations Executive';
  firm_ids: number[];
}

interface UserListParams {
  search?: string;
  role?: 'Admin' | 'Operations Executive' | '';
  status?: 'Active' | 'Inactive' | '';
  firm_id?: number | string;
  page?: number;
  per_page?: number;
}

interface UsersListResponse {
  status?: number;
  message?: string;
  data?: {
    items?: UserApiItem[];
    pagination?: {
      current_page?: number;
      per_page?: number;
      total?: number;
    };
    counters?: {
      admins?: number;
      ops_executives?: number;
      pending_setup?: number;
    };
  };
}

interface UserItemResponse {
  status?: number;
  message?: string;
  data?: UserApiItem;
}

@Injectable({
  providedIn: 'root',
})
export class UsersService {
  private apiservice = inject(ApiService);
  private jwtService = inject(JwtService);

  private authHeaders(): HttpHeaders {
    const token = this.jwtService.getToken();
    return new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });
  }

  // ==================== USERS API ====================
  getUsers(params?: UserListParams): Observable<UsersListResponse> {
    let httpParams = new HttpParams();
    if (params?.search && params.search.trim()) {
      httpParams = httpParams.set('search', params.search.trim());
    }
    if (params?.role) {
      httpParams = httpParams.set('role', params.role);
    }
    if (params?.status) {
      httpParams = httpParams.set('status', params.status);
    }
    if (params?.firm_id) {
      httpParams = httpParams.set('firm_id', String(params.firm_id));
    }
    if (params?.page) {
      httpParams = httpParams.set('page', String(params.page));
    }
    if (params?.per_page) {
      httpParams = httpParams.set('per_page', String(params.per_page));
    }

    return this.apiservice.get<UsersListResponse>('users', {
      headers: this.authHeaders(),
      params: httpParams,
    });
  }

  getUserById(id: number | string): Observable<UserItemResponse> {
    return this.apiservice.get<UserItemResponse>(`users/${id}`, { headers: this.authHeaders() });
  }

  createUser(body: UserPayload): Observable<UserItemResponse> {
    return this.apiservice.post<UserItemResponse>('users', body, { headers: this.authHeaders() });
  }

  updateUser(id: number | string, body: UserPayload): Observable<UserItemResponse> {
    return this.apiservice.put<UserItemResponse>(`users/${id}`, body, { headers: this.authHeaders() });
  }

  updateUserStatus(
    id: number | string,
    status: 'Active' | 'Inactive',
  ): Observable<ApiEnvelope> {
    return this.apiservice.patch(
      `users/${id}/status`,
      { status },
      { headers: this.authHeaders() },
    );
  }

  resendInvite(id: number | string): Observable<ApiEnvelope> {
    return this.apiservice.post(
      `users/${id}/resend-invite`,
      {},
      { headers: this.authHeaders() },
    );
  }
}
