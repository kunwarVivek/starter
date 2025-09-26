import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DatePickerWithRange } from "@/components/ui/date-range-picker";
import {
  Download,
  Search,
  Filter,
  Calendar,
  DollarSign,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  CheckCircle,
  Clock,
  XCircle
} from "lucide-react";
import { trpc } from "@/lib/utils";
import { format, subDays, startOfMonth, endOfMonth } from "date-fns";
import { toast } from "sonner";
import { DateRange } from "react-day-picker";

interface BillingHistoryProps {
  organizationId: string;
}

interface BillingRecord {
  id: string;
  subscriptionId: string;
  organizationId: string;
  eventType: string;
  amount: number;
  currency: string;
  externalId?: string;
  externalStatus?: string;
  description: string;
  status: string;
  failureReason?: string;
  eventDate: Date;
  subscription?: {
    planName: string;
    organization: {
      name: string;
    };
  };
}

export function BillingHistory({ organizationId }: BillingHistoryProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [eventTypeFilter, setEventTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dateRange, setDateRange] = useState<DateRange | undefined>();

  // Fetch billing history
  const { data: billingData, isLoading, refetch } = trpc.billing.getBillingHistory.useQuery({
    organizationId,
    limit: 100,
  });

  // Export billing history
  const exportHistory = trpc.billing.exportBillingHistory.useMutation();

  const handleExport = async (format: string) => {
    try {
      const startDate = dateRange?.from || subDays(new Date(), 30);
      const endDate = dateRange?.to || new Date();

      const result = await exportHistory.mutateAsync({
        organizationId,
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        format: format as "csv" | "json" | "pdf",
      });

      // Create download link
      const blob = new Blob([JSON.stringify(result.data, null, 2)], {
        type: format === 'csv' ? 'text/csv' : format === 'json' ? 'application/json' : 'application/pdf'
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.filename || `billing-history.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast.success("Billing history exported successfully");
    } catch (error) {
      toast.error("Failed to export billing history");
    }
  };

  const filteredHistory = billingData?.billingHistory?.filter(record => {
    const matchesSearch = !searchTerm ||
      record.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      record.externalId?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesEventType = eventTypeFilter === "all" || record.eventType === eventTypeFilter;

    const matchesStatus = statusFilter === "all" || record.status === statusFilter;

    const matchesDateRange = !dateRange?.from || !dateRange?.to ||
      (new Date(record.eventDate) >= dateRange.from && new Date(record.eventDate) <= dateRange.to);

    return matchesSearch && matchesEventType && matchesStatus && matchesDateRange;
  }) || [];

  const getEventTypeIcon = (eventType: string) => {
    switch (eventType) {
      case "PAYMENT_SUCCEEDED":
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case "PAYMENT_FAILED":
        return <XCircle className="h-4 w-4 text-red-500" />;
      case "INVOICE_CREATED":
        return <Calendar className="h-4 w-4 text-blue-500" />;
      case "INVOICE_PAID":
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case "SUBSCRIPTION_CREATED":
        return <TrendingUp className="h-4 w-4 text-blue-500" />;
      case "SUBSCRIPTION_CANCELED":
        return <TrendingDown className="h-4 w-4 text-orange-500" />;
      default:
        return <Clock className="h-4 w-4 text-gray-500" />;
    }
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'succeeded':
        return 'default';
      case 'failed':
        return 'destructive';
      case 'pending':
      case 'processing':
        return 'secondary';
      default:
        return 'outline';
    }
  };

  const getTotalRevenue = () => {
    return filteredHistory
      .filter(record => record.eventType === "PAYMENT_SUCCEEDED")
      .reduce((total, record) => total + (record.amount / 100), 0);
  };

  const getTotalFailed = () => {
    return filteredHistory
      .filter(record => record.eventType === "PAYMENT_FAILED")
      .reduce((total, record) => total + (record.amount / 100), 0);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="h-8 bg-muted animate-pulse rounded w-48" />
          <div className="h-10 bg-muted animate-pulse rounded w-32" />
        </div>
        <Card>
          <CardContent className="p-6">
            <div className="space-y-4">
              {[...Array(8)].map((_, i) => (
                <div key={i} className="h-16 bg-muted animate-pulse rounded" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Billing History</h2>
          <p className="text-muted-foreground">
            Complete history of all billing transactions and events
          </p>
        </div>
        <Button onClick={() => handleExport("csv")}>
          <Download className="h-4 w-4 mr-2" />
          Export History
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Transactions</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{filteredHistory.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Successful Payments</CardTitle>
            <CheckCircle className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              ${getTotalRevenue().toFixed(2)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Failed Payments</CardTitle>
            <XCircle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">
              ${getTotalFailed().toFixed(2)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Success Rate</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {filteredHistory.length > 0
                ? ((filteredHistory.filter(r => r.eventType === "PAYMENT_SUCCEEDED").length / filteredHistory.length) * 100).toFixed(1)
                : "0.0"
              }%
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col lg:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                <Input
                  placeholder="Search transactions..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
            <Select value={eventTypeFilter} onValueChange={setEventTypeFilter}>
              <SelectTrigger className="w-full lg:w-[200px]">
                <SelectValue placeholder="Event Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Events</SelectItem>
                <SelectItem value="PAYMENT_SUCCEEDED">Successful Payments</SelectItem>
                <SelectItem value="PAYMENT_FAILED">Failed Payments</SelectItem>
                <SelectItem value="INVOICE_CREATED">Invoices Created</SelectItem>
                <SelectItem value="INVOICE_PAID">Invoices Paid</SelectItem>
                <SelectItem value="SUBSCRIPTION_CREATED">Subscriptions</SelectItem>
                <SelectItem value="SUBSCRIPTION_CANCELED">Cancellations</SelectItem>
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full lg:w-[150px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="SUCCEEDED">Succeeded</SelectItem>
                <SelectItem value="FAILED">Failed</SelectItem>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="PROCESSING">Processing</SelectItem>
              </SelectContent>
            </Select>
            <div className="w-full lg:w-[280px]">
              <DatePickerWithRange
                date={dateRange}
                onDateChange={setDateRange}
                placeholder="Select date range"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Transactions Table */}
      <Card>
        <CardHeader>
          <CardTitle>Transaction History</CardTitle>
          <CardDescription>
            {filteredHistory.length} transaction{filteredHistory.length !== 1 ? 's' : ''} found
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredHistory.length > 0 ? (
            <div className="space-y-4">
              {filteredHistory.map((record) => (
                <div key={record.id} className="flex items-center justify-between p-4 border rounded-lg">
                  <div className="flex items-center space-x-4">
                    {getEventTypeIcon(record.eventType)}
                    <div className="flex-1">
                      <div className="flex items-center space-x-2">
                        <h4 className="font-medium">{record.description}</h4>
                        <Badge variant={getStatusBadgeVariant(record.status)}>
                          {record.status}
                        </Badge>
                      </div>
                      <div className="flex items-center space-x-4 text-sm text-muted-foreground">
                        <span>{format(new Date(record.eventDate), "MMM dd, yyyy 'at' HH:mm")}</span>
                        {record.externalId && (
                          <span>ID: {record.externalId}</span>
                        )}
                        {record.subscription && (
                          <span>Plan: {record.subscription.planName}</span>
                        )}
                      </div>
                      {record.failureReason && (
                        <div className="flex items-center space-x-1 mt-1 text-sm text-red-600">
                          <AlertCircle className="h-3 w-3" />
                          <span>{record.failureReason}</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-semibold">
                      {record.eventType.includes("PAYMENT") || record.eventType.includes("INVOICE")
                        ? `${record.amount >= 0 ? '+' : '-'}$${Math.abs(record.amount / 100).toFixed(2)}`
                        : '-'
                      }
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {record.currency.toUpperCase()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12">
              <Clock className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-2">No transactions found</h3>
              <p className="text-muted-foreground">
                {searchTerm || eventTypeFilter !== "all" || statusFilter !== "all" || dateRange
                  ? "Try adjusting your filters to see more results."
                  : "No billing transactions have been recorded yet."
                }
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}