import React, { useState } from 'react';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from './Table';
import { Button } from './Button';
import { Input } from './Input';
import { Select } from './Select';

export interface Column<T> {
  key: keyof T | string;
  header: string;
  render?: (item: T) => React.ReactNode;
  sortable?: boolean;
}

export interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  loading?: boolean;
  emptyState?: React.ReactNode;
  searchPlaceholder?: string;
  enableExport?: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function DataTable<T extends Record<string, any>>({
  data,
  columns,
  loading = false,
  emptyState,
  searchPlaceholder = 'Search...',
  enableExport = true,
}: DataTableProps<T>) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<keyof T | string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [visibleColumns, setVisibleColumns] = useState<string[]>(() =>
    columns.map((c) => String(c.key))
  );

  // 1. Column Toggle handler
  const toggleColumn = (key: string) => {
    setVisibleColumns((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  // 2. Sorting handler
  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDirection('asc');
    }
  };

  // 3. Filtering & Searching logic
  const filteredData = data.filter((item) =>
    Object.values(item).some((val) =>
      String(val).toLowerCase().includes(searchQuery.toLowerCase())
    )
  );

  // 4. Sorting logic
  const sortedData = [...filteredData].sort((a, b) => {
    if (!sortKey) return 0;
    const aVal = a[sortKey as keyof T];
    const bVal = b[sortKey as keyof T];

    if (aVal === undefined || bVal === undefined) return 0;

    if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
    if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
    return 0;
  });

  // 5. Pagination logic
  const totalPages = Math.ceil(sortedData.length / pageSize);
  const paginatedData = sortedData.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  // 6. CSV Export logic
  const handleCSVExport = () => {
    if (data.length === 0) return;
    const headers = columns.filter((c) => visibleColumns.includes(String(c.key))).map((c) => c.header);
    const rows = data.map((item) =>
      columns
        .filter((c) => visibleColumns.includes(String(c.key)))
        .map((c) => {
          const val = item[c.key as keyof T];
          return typeof val === 'object' ? JSON.stringify(val) : `"${String(val).replace(/"/g, '""')}"`;
        })
    );

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'exported_data.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-4">
      {/* Top action controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="max-w-xs w-full">
          <Input
            placeholder={searchPlaceholder}
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
          />
        </div>
        
        <div className="flex flex-wrap items-center gap-2">
          {/* Column Toggle Dropdown */}
          <div className="relative group">
            <Button variant="outline" size="sm">
              Columns
            </Button>
            <div className="absolute right-0 mt-1 hidden group-hover:block hover:block w-48 bg-white border border-slate-200 shadow-md rounded-md z-30 p-2 text-xs space-y-1">
              <p className="font-semibold text-slate-500 mb-1 border-b pb-1">Visible Columns</p>
              {columns.map((col) => (
                <label key={String(col.key)} className="flex items-center space-x-2 p-1 hover:bg-slate-50 rounded cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={visibleColumns.includes(String(col.key))}
                    onChange={() => toggleColumn(String(col.key))}
                  />
                  <span>{col.header}</span>
                </label>
              ))}
            </div>
          </div>

          {enableExport && (
            <Button variant="outline" size="sm" onClick={handleCSVExport}>
              Export CSV
            </Button>
          )}
        </div>
      </div>

      {/* Table Element */}
      <div className="border border-slate-200 rounded-lg bg-white overflow-hidden shadow-sm">
        <Table>
          <TableHeader className="sticky top-0 bg-slate-50 z-10 border-b border-slate-200">
            <TableRow>
              {columns
                .filter((col) => visibleColumns.includes(String(col.key)))
                .map((col) => (
                  <TableHead
                    key={String(col.key)}
                    onClick={() => col.sortable && handleSort(String(col.key))}
                    className={col.sortable ? 'cursor-pointer select-none hover:bg-slate-100' : ''}
                  >
                    <div className="flex items-center space-x-1">
                      <span>{col.header}</span>
                      {col.sortable && sortKey === col.key && (
                        <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>
                      )}
                    </div>
                  </TableHead>
                ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array(pageSize)
                .fill(0)
                .map((_, i) => (
                  <TableRow key={i}>
                    {columns
                      .filter((col) => visibleColumns.includes(String(col.key)))
                      .map((col) => (
                        <TableCell key={String(col.key)}>
                          <div className="h-4 bg-slate-100 animate-pulse rounded w-2/3" />
                        </TableCell>
                      ))}
                  </TableRow>
                ))
            ) : paginatedData.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.filter((col) => visibleColumns.includes(String(col.key))).length}
                  className="text-center py-10"
                >
                  {emptyState || <span className="text-slate-500 font-medium">No results found.</span>}
                </TableCell>
              </TableRow>
            ) : (
              paginatedData.map((item, index) => (
                <TableRow key={index}>
                  {columns
                    .filter((col) => visibleColumns.includes(String(col.key)))
                    .map((col) => (
                      <TableCell key={String(col.key)}>
                        {col.render ? col.render(item) : String(item[col.key as keyof T] ?? '')}
                      </TableCell>
                    ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination & Page Sizes */}
      {totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 py-2">
          <div className="flex items-center space-x-2 text-xs font-semibold text-neutral">
            <span>Show</span>
            <Select
              options={[
                { value: '5', label: '5 rows' },
                { value: '10', label: '10 rows' },
                { value: '25', label: '25 rows' },
              ]}
              value={String(pageSize)}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="w-24 h-8 p-1"
            />
          </div>
          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => p - 1)}
            >
              Previous
            </Button>
            <span className="text-xs font-semibold text-slate-700">
              Page {currentPage} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
export default DataTable;
