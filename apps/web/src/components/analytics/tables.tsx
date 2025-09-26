import React from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  Download,
  Filter,
  MoreHorizontal,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface TableColumn<T = any> {
  key: keyof T;
  label: string;
  sortable?: boolean;
  filterable?: boolean;
  render?: (value: any, row: T) => React.ReactNode;
  width?: string;
}

export interface TableProps<T = any> {
  data: T[];
  columns: TableColumn<T>[];
  title?: string;
  description?: string;
  loading?: boolean;
  searchable?: boolean;
  filterable?: boolean;
  exportable?: boolean;
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (pageSize: number) => void;
  };
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
}

type SortDirection = "asc" | "desc" | null;

export function AnalyticsDataTable<T extends Record<string, any>>({
  data,
  columns,
  title,
  description,
  loading = false,
  searchable = false,
  filterable = false,
  exportable = false,
  pagination,
  onRowClick,
  emptyMessage = "No data available",
}: TableProps<T>) {
  const [sortColumn, setSortColumn] = React.useState<keyof T | null>(null);
  const [sortDirection, setSortDirection] = React.useState<SortDirection>(null);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [filters, setFilters] = React.useState<Record<string, any>>({});

  // Filter and sort data
  const processedData = React.useMemo(() => {
    let filtered = [...data];

    // Apply search filter
    if (searchTerm) {
      filtered = filtered.filter((row) =>
        columns.some((column) => {
          const value = row[column.key];
          return String(value).toLowerCase().includes(searchTerm.toLowerCase());
        })
      );
    }

    // Apply column filters
    Object.entries(filters).forEach(([columnKey, filterValue]) => {
      if (filterValue) {
        filtered = filtered.filter((row) => {
          const value = row[columnKey];
          return String(value).toLowerCase().includes(String(filterValue).toLowerCase());
        });
      }
    });

    // Apply sorting
    if (sortColumn && sortDirection) {
      filtered.sort((a, b) => {
        const aVal = a[sortColumn];
        const bVal = b[sortColumn];

        let comparison = 0;
        if (aVal < bVal) comparison = -1;
        if (aVal > bVal) comparison = 1;

        return sortDirection === "asc" ? comparison : -comparison;
      });
    }

    return filtered;
  }, [data, searchTerm, filters, sortColumn, sortDirection, columns]);

  // Paginated data
  const paginatedData = React.useMemo(() => {
    if (!pagination) return processedData;

    const startIndex = (pagination.page - 1) * pagination.pageSize;
    const endIndex = startIndex + pagination.pageSize;
    return processedData.slice(startIndex, endIndex);
  }, [processedData, pagination]);

  const handleSort = (column: TableColumn<T>) => {
    if (!column.sortable) return;

    const columnKey = column.key;
    let newDirection: SortDirection = "asc";

    if (sortColumn === columnKey) {
      if (sortDirection === "asc") {
        newDirection = "desc";
      } else if (sortDirection === "desc") {
        newDirection = null;
      }
    }

    setSortColumn(newDirection ? columnKey : null);
    setSortDirection(newDirection);
  };

  const handleFilterChange = (columnKey: string, value: string) => {
    setFilters(prev => ({
      ...prev,
      [columnKey]: value,
    }));
  };

  const handleExport = () => {
    const csvContent = [
      columns.map(col => col.label).join(","),
      ...processedData.map(row =>
        columns.map(col => {
          const value = row[col.key];
          return typeof value === "string" && value.includes(",") ? `"${value}"` : String(value);
        }).join(",")
      ),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title || "data"}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const getSortIcon = (column: TableColumn<T>) => {
    if (!column.sortable || sortColumn !== column.key) {
      return <ArrowUpDown className="h-4 w-4" />;
    }

    if (sortDirection === "asc") {
      return <ArrowUp className="h-4 w-4" />;
    }

    if (sortDirection === "desc") {
      return <ArrowDown className="h-4 w-4" />;
    }

    return <ArrowUpDown className="h-4 w-4" />;
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          <div className="flex items-center space-x-2">
            {searchable && (
              <div className="relative">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 w-[250px]"
                />
              </div>
            )}
            {filterable && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm">
                    <Filter className="h-4 w-4 mr-2" />
                    Filters
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  {columns
                    .filter(col => col.filterable)
                    .map((column) => (
                      <DropdownMenuItem key={String(column.key)}>
                        <div className="flex flex-col space-y-1 w-full">
                          <label className="text-sm font-medium">{column.label}</label>
                          <Input
                            placeholder={`Filter ${column.label.toLowerCase()}...`}
                            value={filters[String(column.key)] || ""}
                            onChange={(e) => handleFilterChange(String(column.key), e.target.value)}
                            className="h-8"
                          />
                        </div>
                      </DropdownMenuItem>
                    ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {exportable && (
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Download className="h-4 w-4 mr-2" />
                Export
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                {columns.map((column) => (
                  <TableHead
                    key={String(column.key)}
                    style={{ width: column.width }}
                    className={column.sortable ? "cursor-pointer select-none" : ""}
                    onClick={() => handleSort(column)}
                  >
                    <div className="flex items-center space-x-2">
                      <span>{column.label}</span>
                      {column.sortable && getSortIcon(column)}
                    </div>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="text-center py-8 text-muted-foreground">
                    {emptyMessage}
                  </TableCell>
                </TableRow>
              ) : (
                paginatedData.map((row, index) => (
                  <TableRow
                    key={index}
                    className={onRowClick ? "cursor-pointer hover:bg-muted/50" : ""}
                    onClick={() => onRowClick?.(row)}
                  >
                    {columns.map((column) => (
                      <TableCell key={String(column.key)}>
                        {column.render
                          ? column.render(row[column.key], row)
                          : String(row[column.key] || "")
                        }
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {pagination && (
          <div className="flex items-center justify-between pt-4">
            <div className="text-sm text-muted-foreground">
              Showing {((pagination.page - 1) * pagination.pageSize) + 1} to{" "}
              {Math.min(pagination.page * pagination.pageSize, pagination.total)} of{" "}
              {pagination.total} results
            </div>
            <div className="flex items-center space-x-2">
              <Select
                value={String(pagination.pageSize)}
                onValueChange={(value) => pagination.onPageSizeChange(Number(value))}
              >
                <SelectTrigger className="w-[70px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="25">25</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                </SelectContent>
              </Select>
              <div className="flex items-center space-x-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => pagination.onPageChange(pagination.page - 1)}
                  disabled={pagination.page <= 1}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => pagination.onPageChange(pagination.page + 1)}
                  disabled={pagination.page * pagination.pageSize >= pagination.total}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Specialized components for common analytics data types
export const RevenueTable: React.FC<Omit<TableProps, 'columns'>> = (props) => {
  const columns: TableColumn[] = [
    { key: "date", label: "Date", sortable: true },
    { key: "revenue", label: "Revenue", sortable: true, render: (value) => `$${Number(value).toFixed(2)}` },
    { key: "transactions", label: "Transactions", sortable: true },
    { key: "averageOrderValue", label: "Avg Order Value", sortable: true, render: (value) => `$${Number(value).toFixed(2)}` },
    { key: "growth", label: "Growth", sortable: true, render: (value) => (
      <Badge variant={value >= 0 ? "default" : "destructive"}>
        {value >= 0 ? "+" : ""}{value.toFixed(1)}%
      </Badge>
    )},
  ];

  return <AnalyticsDataTable columns={columns} {...props} />;
};

export const UserActivityTable: React.FC<Omit<TableProps, 'columns'>> = (props) => {
  const columns: TableColumn[] = [
    { key: "timestamp", label: "Timestamp", sortable: true },
    { key: "user", label: "User", sortable: true },
    { key: "action", label: "Action", sortable: true },
    { key: "resource", label: "Resource", sortable: true },
    { key: "status", label: "Status", sortable: true, render: (value) => (
      <Badge variant={value === "SUCCESS" ? "default" : value === "ERROR" ? "destructive" : "secondary"}>
        {value}
      </Badge>
    )},
  ];

  return <AnalyticsDataTable columns={columns} {...props} />;
};

export const PerformanceTable: React.FC<Omit<TableProps, 'columns'>> = (props) => {
  const columns: TableColumn[] = [
    { key: "timestamp", label: "Timestamp", sortable: true },
    { key: "metric", label: "Metric", sortable: true },
    { key: "value", label: "Value", sortable: true },
    { key: "unit", label: "Unit", sortable: true },
    { key: "status", label: "Status", sortable: true, render: (value) => (
      <Badge variant={value === "OK" ? "default" : value === "WARNING" ? "secondary" : "destructive"}>
        {value}
      </Badge>
    )},
  ];

  return <AnalyticsDataTable columns={columns} {...props} />;
};