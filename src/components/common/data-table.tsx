"use client";

import type { ReactNode } from "react";
import { createColumnHelper, tableFeatures, useTable, type ColumnDef } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useI18n } from "@/lib/i18n";

import { EmptyState, ErrorState, TableSkeleton } from "./states";

/** Core-only table: pagination, sorting and filtering are server-side (owned by TanStack Query keys). */
export const tableCore = tableFeatures({});
export type Feature = typeof tableCore;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Columns<T extends object> = ColumnDef<Feature, T, any>[];
export const columnHelper = <T extends object>() => createColumnHelper<Feature, T>();

export type SortState = { field: string; dir: "asc" | "desc" } | null;

type Props<T extends object> = {
  columns: Columns<T>;
  data: T[] | undefined;
  getRowId: (row: T) => string;
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  emptyText: string;
  /** Column ids that can be sorted server-side. */
  sortable?: string[];
  sort?: SortState;
  onSortChange?: (s: SortState) => void;
  selectable?: boolean;
  selected?: Set<string>;
  onSelectedChange?: (s: Set<string>) => void;
  rowTestId?: string;
};

const EMPTY: never[] = [];

export function DataTable<T extends object>(props: Props<T>) {
  const { columns, data, getRowId, sortable = [], sort, onSortChange, selectable, selected, onSelectedChange } = props;
  const table = useTable({ features: tableCore, columns, data: data ?? (EMPTY as T[]), getRowId: (r: T) => getRowId(r) });

  if (props.error) return <ErrorState error={props.error} onRetry={props.onRetry} />;
  if (props.isLoading) return <TableSkeleton cols={Math.min(columns.length, 6)} />;
  const rows = table.getRowModel().rows;
  if (rows.length === 0) return <EmptyState title={props.emptyText} />;

  const allIds = rows.map((r) => r.id);
  const allChecked = selectable && allIds.length > 0 && allIds.every((id) => selected?.has(id));

  const toggleSort = (id: string) => {
    if (!onSortChange) return;
    if (!sort || sort.field !== id) onSortChange({ field: id, dir: "asc" });
    else if (sort.dir === "asc") onSortChange({ field: id, dir: "desc" });
    else onSortChange(null);
  };

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {selectable && (
                <TableHead className="w-10">
                  <Checkbox
                    aria-label="Select all"
                    checked={allChecked}
                    onCheckedChange={(v) => onSelectedChange?.(v ? new Set(allIds) : new Set())}
                  />
                </TableHead>
              )}
              {group.headers.map((header) => {
                const canSort = sortable.includes(header.column.id);
                const active = sort?.field === header.column.id;
                let icon: ReactNode = <ArrowUpDown className="size-3.5 opacity-40" />;
                if (active) icon = sort!.dir === "asc" ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />;
                return (
                  <TableHead key={header.id} aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined}>
                    {header.isPlaceholder ? null : canSort ? (
                      <button type="button" className="inline-flex items-center gap-1" onClick={() => toggleSort(header.column.id)}>
                        <table.FlexRender header={header} />
                        {icon}
                      </button>
                    ) : (
                      <table.FlexRender header={header} />
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id} data-testid={props.rowTestId} data-state={selected?.has(row.id) ? "selected" : undefined}>
              {selectable && (
                <TableCell>
                  <Checkbox
                    aria-label="Select row"
                    checked={selected?.has(row.id) ?? false}
                    onCheckedChange={(v) => {
                      const next = new Set(selected);
                      if (v) next.add(row.id);
                      else next.delete(row.id);
                      onSelectedChange?.(next);
                    }}
                  />
                </TableCell>
              )}
              {row.getAllCells().map((cell) => (
                <TableCell key={cell.id}>
                  <table.FlexRender cell={cell} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  totalElements,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalElements: number;
  onPageChange: (p: number) => void;
}) {
  const { t } = useI18n();
  if (totalElements === 0) return null;
  return (
    <div className="flex items-center justify-between gap-2 border-t px-4 py-3 text-sm text-muted-foreground">
      <span>{t("common.rows", { count: totalElements })}</span>
      <div className="flex items-center gap-2">
        <span>{t("common.page", { page: page + 1, total: Math.max(totalPages, 1) })}</span>
        <Button variant="outline" size="icon" className="size-8" disabled={page <= 0} onClick={() => onPageChange(page - 1)} aria-label={t("common.previous")}>
          <ChevronLeft className="size-4" />
        </Button>
        <Button variant="outline" size="icon" className="size-8" disabled={page + 1 >= totalPages} onClick={() => onPageChange(page + 1)} aria-label={t("common.next")}>
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}

export function sortParam(sort: SortState): string | undefined {
  return sort ? `${sort.field},${sort.dir}` : undefined;
}
