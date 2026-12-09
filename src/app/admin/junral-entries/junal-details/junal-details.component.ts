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
  JournalEntryApiItem,
  JournalEntryService,
  JournalEntryViewRecord,
  JournalRawRevision,
  JournalRevisionDiff,
  JournalRevisionEntry,
  mapJournalEntryApiToView,
} from 'src/app/core/services/journal-entry.service';
import { ApiEnvelope } from 'src/app/core/services/api.service';
import { JwtService } from 'src/app/core/services/jwt.service';
import { NgxPrintModule, NgxPrintService, PrintOptions } from 'ngx-print';

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, NgxPrintModule],
  selector: 'app-junal-details',
  styleUrl: './junal-details.component.scss',
  templateUrl: './junal-details.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class JunalDetailsComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private journalEntryService = inject(JournalEntryService);
  private jwtService = inject(JwtService);
  private printService = inject(NgxPrintService);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);

  selectedEntry: JournalEntryViewRecord | null = null;
  revisionsList: JournalRevisionEntry[] = [];
  activeTab: 'details' | 'revisions' = 'details';

  isLoading = false;
  isRevisionsLoading = false;
  loadError = '';
  isAdmin = true;

  ngOnInit(): void {
    const role = String(
      this.jwtService.getadmiRole() || this.jwtService.getUser()?.role || '',
    )
      .trim()
      .toLowerCase();
    this.isAdmin = role !== 'operations executive';

    const stateEntry = history.state?.entry as JournalEntryViewRecord | undefined;
    if (stateEntry && stateEntry.id) {
      this.selectedEntry = stateEntry;
    }

    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const id = params.get('id');
        if (!id) {
          this.loadError = 'Invalid Junral Voucher ID.';
          this.cdr.detectChanges();
          return;
        }
        this.fetchDetailsAndRevisions(id);
      });
  }

  private formatAuditTimestamp(value: string | null | undefined): string {
    if (!value) return '—';
    const d = new Date(value);
    return isNaN(d.getTime()) ? String(value) : d.toLocaleString();
  }

  private mapDiffChanges(rawChanges: unknown): JournalRevisionDiff[] {
    if (Array.isArray(rawChanges)) {
      return rawChanges.map((item) => {
        const c = (item ?? {}) as Record<string, unknown>;
        return {
          field: String(c['field'] ?? c['key'] ?? c['attribute'] ?? '—'),
          oldValue:
            c['old_value'] ?? c['oldValue'] ?? c['from'] ?? c['before'] ?? '—',
          newValue:
            c['new_value'] ?? c['newValue'] ?? c['to'] ?? c['after'] ?? '—',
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
          oldValue:
            val?.['old_value'] ?? val?.['oldValue'] ?? val?.['old'] ?? val?.['from'] ?? '—',
          newValue:
            val?.['new_value'] ?? val?.['newValue'] ?? val?.['new'] ?? val?.['to'] ?? String(rawVal ?? '—'),
        };
      });
    }
    return [];
  }

  private mapRevisionEntry(r: JournalRawRevision, idx: number): JournalRevisionEntry {
    const changedBy =
      typeof r?.changed_by === 'object' && r?.changed_by !== null
        ? r.changed_by.name
        : typeof r?.created_by === 'object' && r?.created_by !== null
          ? r.created_by.name
          : String(
              r?.changed_by_name ??
                r?.changed_by ??
                r?.user?.name ??
                r?.created_by ??
                'System',
            );

    const actionRaw = String(r?.action ?? r?.event ?? 'Updated').trim();
    const action = actionRaw
      ? actionRaw.charAt(0).toUpperCase() + actionRaw.slice(1)
      : 'Updated';

    return {
      version: Number(r?.version ?? r?.revision_no ?? idx + 1),
      action,
      changedBy,
      changedAt: this.formatAuditTimestamp(
        r?.changed_at ?? r?.created_at ?? r?.updated_at,
      ),
      reason: String(r?.reason ?? r?.revision_reason ?? '—'),
      changes: this.mapDiffChanges(
        r?.changes ?? r?.diff ?? r?.changed_fields ?? r?.payload,
      ),
    };
  }

  private mapJournalEntry(raw: JournalEntryApiItem): JournalEntryViewRecord {
    const mapped = mapJournalEntryApiToView(raw);
    return {
      ...mapped,
      createdAt: this.formatAuditTimestamp(mapped.createdAt),
      updatedAt: mapped.updatedAt
        ? this.formatAuditTimestamp(mapped.updatedAt)
        : undefined,
    };
  }

  private fetchDetailsAndRevisions(id: string): void {
    this.loadError = '';
    if (!this.selectedEntry || String(this.selectedEntry.id) !== String(id)) {
      this.isLoading = true;
    }
    this.isRevisionsLoading = true;

    forkJoin({
      detail: this.journalEntryService
        .getJournalEntryById(id)
        .pipe(catchError((err: unknown) => of({ __error: err } as { __error: unknown }))),
      revisions: this.journalEntryService
        .getJournalEntryRevisions(id)
        .pipe(catchError(() => of(null))),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isLoading = false;
          this.isRevisionsLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe(({ detail, revisions }) => {
        const detailErr = (detail as { __error?: unknown } | null)?.__error;
        if (detail && !detailErr) {
          const envelope = detail as ApiEnvelope<{ journal_entry?: JournalEntryApiItem } & JournalEntryApiItem>;
          const raw =
            (envelope?.data as { journal_entry?: JournalEntryApiItem } | undefined)?.journal_entry ??
            (envelope?.data as JournalEntryApiItem | undefined) ??
            (detail as unknown as JournalEntryApiItem);
          if (raw && typeof raw === 'object' && !Array.isArray(raw) && raw.id) {
            this.selectedEntry = this.mapJournalEntry(raw);
            if (Array.isArray(raw.revisions) && !revisions) {
              this.revisionsList = raw.revisions.map((r: JournalRawRevision, idx: number) =>
                this.mapRevisionEntry(r, idx),
              );
            }
            this.loadError = '';
          } else if (!this.selectedEntry) {
            this.loadError = `Junral Voucher "${id}" not found.`;
          }
        } else if (!this.selectedEntry) {
          const err = detailErr as { error?: { message?: string }; message?: string } | undefined;
          this.loadError =
            err?.error?.message ||
            err?.message ||
            `Failed to load Junral Voucher "${id}".`;
        }

        if (revisions) {
          const revData = revisions.data as { revisions?: JournalRawRevision[]; items?: JournalRawRevision[] } | JournalRawRevision[] | undefined;
          const rawRevs =
            (!Array.isArray(revData) ? revData?.revisions ?? revData?.items : undefined) ??
            (revisions['revisions'] as JournalRawRevision[] | undefined) ??
            (Array.isArray(revData) ? revData : []) ??
            [];
          this.revisionsList = (Array.isArray(rawRevs) ? rawRevs : []).map(
            (r: JournalRawRevision, idx: number) => this.mapRevisionEntry(r, idx),
          );
        }

        this.isLoading = false;
        this.isRevisionsLoading = false;
        this.cdr.detectChanges();
      });
  }

  switchTab(tab: 'details' | 'revisions'): void {
    this.activeTab = tab;
  }

  editEntry(): void {
    if (!this.selectedEntry) return;
    this.router.navigate(['/admin/journal-entries'], {
      queryParams: { editId: this.selectedEntry.id },
    });
  }

  goBack(): void {
    this.router.navigate(['/admin/journal-entries'], {
      queryParams: { view: 'list' },
    });
  }

  printVoucher(): void {
    if (this.activeTab !== 'details') {
      this.activeTab = 'details';
      this.cdr.detectChanges();
      setTimeout(() => this.executePrint(), 50);
      return;
    }
    this.executePrint();
  }

  private executePrint(): void {
    this.printService.print(
      new PrintOptions({
        printSectionId: 'printableVoucher',
        printTitle: this.selectedEntry
          ? `Junral Voucher - ${this.selectedEntry.voucherNo}`
          : 'Junral Voucher',
        useExistingCss: true,
        bodyClass: 'p-4 bg-white',
        printDelay: 250,
        closeWindow: true,
      }),
    );
  }
}
