import { Injectable, signal } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class LoaderService {
  private readonly _loading = signal<boolean>(false);
  readonly isLoading = this._loading.asReadonly();

  setLoading(loading: boolean) {
    this._loading.set(loading);
  }

  getLoading(): boolean {
    return this._loading();
  }
}
