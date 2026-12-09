import { Injectable } from '@angular/core';

interface SaudaUser {
  id: number;
  name: string;
  email: string;
  mobile?: string;
  role: string;
  status?: string;
  password_setup_status?: string;
  firms?: Array<{ id: number; name: string }>;
  last_login_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface SaudaLoginData {
  token: string;
  token_type?: string;
  expires_at?: string;
  must_change_password?: boolean;
  user: SaudaUser;
}

const SAUDA_KEYS = {
  isLoggedIn: 'sauda_is_logged_in',
  token: 'sauda_token',
  tokenType: 'sauda_token_type',
  expiresAt: 'sauda_expires_at',
  user: 'sauda_user',
  userId: 'sauda_user_id',
  userName: 'sauda_user_name',
  userEmail: 'sauda_user_email',
  userMobile: 'sauda_user_mobile',
  userRole: 'sauda_user_role',
  userStatus: 'sauda_user_status',
  passwordSetupStatus: 'sauda_password_setup_status',
  userFirms: 'sauda_user_firms',
  roles: 'sauda_roles',
  loginAs: 'sauda_login_as',
  firstLogin: 'sauda_is_first_login',
  partyId: 'sauda_party_id',
  type: 'sauda_type',
  imageUrl: 'sauda_image_url',
} as const;

@Injectable({
  providedIn: 'root',
})
export class JwtService {
  /** Persist full login response (`data` from `/auth/login`) using `sauda_` keys. */
  saveLoginSession(loginData: SaudaLoginData): void {
    if (!loginData) return;

    if (loginData.token) {
      this.saveToken(loginData.token);
    }
    if (loginData.token_type) {
      window.localStorage.setItem(SAUDA_KEYS.tokenType, loginData.token_type);
    }
    if (loginData.expires_at) {
      window.localStorage.setItem(SAUDA_KEYS.expiresAt, loginData.expires_at);
    }
    if (loginData.user) {
      this.saveUser(loginData.user);
    }
    this.isLoggedIn(true);
  }

  /** Persist user object and derived profile fields using `sauda_` keys. */
  saveUser(user: SaudaUser): void {
    if (!user) return;

    window.localStorage.setItem(SAUDA_KEYS.user, JSON.stringify(user));
    if (user.id !== undefined && user.id !== null) {
      this.savepanelUserId(user.id);
    }
    if (user.name) {
      this.saveadminame(user.name);
    }
    if (user.email) {
      window.localStorage.setItem(SAUDA_KEYS.userEmail, user.email);
    }
    if (user.mobile) {
      window.localStorage.setItem(SAUDA_KEYS.userMobile, user.mobile);
    }
    if (user.role) {
      this.saveAdminRole(user.role);
    }
    if (user.status) {
      window.localStorage.setItem(SAUDA_KEYS.userStatus, user.status);
    }
    if (user.password_setup_status) {
      window.localStorage.setItem(
        SAUDA_KEYS.passwordSetupStatus,
        user.password_setup_status,
      );
    }
    if (Array.isArray(user.firms)) {
      window.localStorage.setItem(
        SAUDA_KEYS.userFirms,
        JSON.stringify(user.firms),
      );
    }
  }

  getUser(): SaudaUser | null {
    const raw = window.localStorage.getItem(SAUDA_KEYS.user);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as SaudaUser;
    } catch {
      return null;
    }
  }

  getisLoggedIn(): boolean {
    return window.localStorage.getItem(SAUDA_KEYS.isLoggedIn) === 'true';
  }

  isLoggedIn(isloggedIn: boolean): void {
    window.localStorage.setItem(
      SAUDA_KEYS.isLoggedIn,
      String(isloggedIn === true),
    );
  }

  getToken(): string {
    return window.localStorage.getItem(SAUDA_KEYS.token) || '';
  }

  saveToken(token: string): void {
    window.localStorage.setItem(SAUDA_KEYS.token, token);
  }

  saveAdminToken(token: string): void {
    this.saveToken(token);
  }

  getTokenType(): string {
    return window.localStorage.getItem(SAUDA_KEYS.tokenType) || 'Bearer';
  }

  getTokenExpiresAt(): string {
    return window.localStorage.getItem(SAUDA_KEYS.expiresAt) || '';
  }

  getpanelUserId(): number {
    const raw = window.localStorage.getItem(SAUDA_KEYS.userId);
    return raw ? Number(raw) : 0;
  }

  savepanelUserId(userid: number): void {
    window.localStorage.setItem(SAUDA_KEYS.userId, String(userid));
  }

  getUserId(): string {
    return window.localStorage.getItem(SAUDA_KEYS.userId) || '';
  }

  saveUserId(user_id: string): void {
    window.localStorage.setItem(SAUDA_KEYS.userId, user_id);
  }

  getadminame(): string {
    return window.localStorage.getItem(SAUDA_KEYS.userName) || '';
  }

  saveadminame(adminname: string): void {
    window.localStorage.setItem(SAUDA_KEYS.userName, adminname);
  }

  getName(): string {
    return this.getadminame();
  }

  saveName(name: string): void {
    this.saveadminame(name);
  }

  getUserEmail(): string {
    return window.localStorage.getItem(SAUDA_KEYS.userEmail) || '';
  }

  getUserMobile(): string {
    return window.localStorage.getItem(SAUDA_KEYS.userMobile) || '';
  }

  getUserStatus(): string {
    return window.localStorage.getItem(SAUDA_KEYS.userStatus) || '';
  }

  getPasswordSetupStatus(): string {
    return window.localStorage.getItem(SAUDA_KEYS.passwordSetupStatus) || '';
  }

  getUserFirms(): Array<{ id: number; name: string }> {
    const raw = window.localStorage.getItem(SAUDA_KEYS.userFirms);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }

  saveAdminRole(role: string): void {
    window.localStorage.setItem(SAUDA_KEYS.userRole, role);
  }

  getadmiRole(): string {
    return window.localStorage.getItem(SAUDA_KEYS.userRole) || '';
  }

  saveRoles(roles: string[]): void {
    window.localStorage.setItem(SAUDA_KEYS.roles, JSON.stringify(roles));
  }

  getRoles(): string[] {
    try {
      const parsed: unknown = JSON.parse(
        window.localStorage.getItem(SAUDA_KEYS.roles) || '[]',
      );
      return Array.isArray(parsed) ? (parsed as string[]) : [];
    } catch {
      return [];
    }
  }

  getLoginAs(): number | undefined {
    const raw = window.localStorage.getItem(SAUDA_KEYS.loginAs);
    if (raw === null || raw === '') return undefined;
    const parsed = Number(raw);
    return Number.isNaN(parsed) ? undefined : parsed;
  }

  saveLoginAs(loginAs: number): void {
    window.localStorage.setItem(SAUDA_KEYS.loginAs, String(loginAs));
  }

  getfirstLoggedIn(): boolean {
    return window.localStorage.getItem(SAUDA_KEYS.firstLogin) === 'true';
  }

  firstLoggedIn(isfirstlogin: boolean): void {
    window.localStorage.setItem(
      SAUDA_KEYS.firstLogin,
      String(isfirstlogin === true),
    );
  }

  getpanelPartyId(): number {
    return Number(window.localStorage.getItem(SAUDA_KEYS.partyId) || 0);
  }

  savePartyId(partyId: number): void {
    window.localStorage.setItem(SAUDA_KEYS.partyId, String(partyId));
  }

  getType(): string {
    return window.localStorage.getItem(SAUDA_KEYS.type) || '';
  }

  saveType(type: string): void {
    window.localStorage.setItem(SAUDA_KEYS.type, type);
  }

  getImageUrl(): string {
    return window.localStorage.getItem(SAUDA_KEYS.imageUrl) || '';
  }

  saveImageUrl(imageUrl: string): void {
    window.localStorage.setItem(SAUDA_KEYS.imageUrl, imageUrl);
  }

  /** Clear all `sauda_` auth keys (and legacy unprefixed keys) on logout / 401. */
  clearStorage(): void {
    Object.values(SAUDA_KEYS).forEach((key) => {
      window.localStorage.removeItem(key);
    });

    // Also remove any other dynamic `sauda_*` keys
    Object.keys(window.localStorage).forEach((key) => {
      if (key.startsWith('sauda_')) {
        window.localStorage.removeItem(key);
      }
    });

    // Clean up legacy unprefixed keys if present
    [
      'isloggedIn',
      'panel_user_id',
      'Token',
      'Role',
      'adminname',
      'isfirstlogin',
      'roles',
      'LoginAs',
    ].forEach((legacyKey) => window.localStorage.removeItem(legacyKey));
  }
}
