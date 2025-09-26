import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Download,
  Eye,
  Filter,
  Search,
  FileText,
  Calendar,
  DollarSign,
  CreditCard
} from "lucide-react";
import { trpc } from "@/lib/utils";
import { format } from "date-fns";
import { toast } from "sonner";

interface InvoiceViewerProps {
  organizationId: string;
}

interface Invoice {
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
  eventDate: Date;
  subscription?: {
    planName: string;
    organization: {
      name: string;
    };
  };
}

export function InvoiceViewer({ organizationId }: InvoiceViewerProps) {
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("all");

  // Fetch invoices
  const { data: invoicesData, isLoading, refetch } = trpc.billing.getInvoices.useQuery({
    organizationId,
    limit: 50,
  });

  // Export invoice
  const exportInvoice = trpc.billing.exportBillingHistory.useMutation();

  const handleExportInvoice = async (invoiceId: string, format: string) => {
    try {
      const result = await exportInvoice.mutateAsync({
        organizationId,
        startDate: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString(),
        endDate: new Date().toISOString(),
        format: format as "csv" | "json" | "pdf",
      });

      // Create download link
      const blob = new Blob([JSON.stringify(result.data, null, 2)], {
        type: format === 'csv' ? 'text/csv' : format === 'json' ? 'application/json' : 'application/pdf'
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.filename || `invoice-export.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast.success("Invoice exported successfully");
    } catch (error) {
      toast.error("Failed to export invoice");
    }
  };

  const filteredInvoices = invoicesData?.invoices?.filter(invoice => {
    const matchesSearch = !searchTerm ||
      invoice.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      invoice.externalId?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === "all" || invoice.externalStatus === statusFilter;

    const matchesDate = dateFilter === "all" ||
      (dateFilter === "thisMonth" &&
        new Date(invoice.eventDate).getMonth() === new Date().getMonth()) ||
      (dateFilter === "last30Days" &&
        new Date(invoice.eventDate) >= new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)) ||
      (dateFilter === "thisYear" &&
        new Date(invoice.eventDate).getFullYear() === new Date().getFullYear());

    return matchesSearch && matchesStatus && matchesDate;
  }) || [];

  const getStatusBadgeVariant = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'paid':
      case 'succeeded':
        return 'default';
      case 'pending':
      case 'draft':
        return 'secondary';
      case 'failed':
      case 'void':
        return 'destructive';
      default:
        return 'outline';
    }
  };

  const getTotalAmount = () => {
    return filteredInvoices.reduce((total, invoice) => total + (invoice.amount / 100), 0);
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
              {[...Array(5)].map((_, i) => (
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
          <h2 className="text-2xl font-bold">Invoices</h2>
          <p className="text-muted-foreground">
            View and manage your billing invoices
          </p>
        </div>
        <Button onClick={() => handleExportInvoice("", "csv")}>
          <Download className="h-4 w-4 mr-2" />
          Export All
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                <Input
                  placeholder="Search invoices..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
              </SelectContent>
            </Select>
            <Select value={dateFilter} onValueChange={setDateFilter}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="Filter by date" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Time</SelectItem>
                <SelectItem value="thisMonth">This Month</SelectItem>
                <SelectItem value="last30Days">Last 30 Days</SelectItem>
                <SelectItem value="thisYear">This Year</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Summary */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Invoices</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{filteredInvoices.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Amount</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${getTotalAmount().toFixed(2)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Paid Invoices</CardTitle>
            <CreditCard className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {filteredInvoices.filter(inv => inv.externalStatus === 'paid').length}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Invoices Table */}
      <Card>
        <CardHeader>
          <CardTitle>Invoice History</CardTitle>
          <CardDescription>
            {filteredInvoices.length} invoice{filteredInvoices.length !== 1 ? 's' : ''} found
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredInvoices.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredInvoices.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableCell className="font-medium">
                      {invoice.externalId || invoice.id.slice(-8)}
                    </TableCell>
                    <TableCell>
                      {format(new Date(invoice.eventDate), "MMM dd, yyyy")}
                    </TableCell>
                    <TableCell>
                      <div>
                        <div className="font-medium">{invoice.description}</div>
                        <div className="text-sm text-muted-foreground">
                          {invoice.subscription?.planName}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      ${(invoice.amount / 100).toFixed(2)} {invoice.currency.toUpperCase()}
                    </TableCell>
                    <TableCell>
                      <Badge variant={getStatusBadgeVariant(invoice.externalStatus || invoice.status)}>
                        {invoice.externalStatus || invoice.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end space-x-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedInvoice(invoice)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleExportInvoice(invoice.id, "pdf")}
                        >
                          <Download className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-12">
              <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-2">No invoices found</h3>
              <p className="text-muted-foreground">
                {searchTerm || statusFilter !== "all" || dateFilter !== "all"
                  ? "Try adjusting your filters to see more results."
                  : "No invoices have been generated yet."
                }
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Invoice Detail Dialog */}
      <Dialog open={!!selectedInvoice} onOpenChange={() => setSelectedInvoice(null)}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Invoice Details</DialogTitle>
            <DialogDescription>
              Detailed information about the selected invoice
            </DialogDescription>
          </DialogHeader>
          {selectedInvoice && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm font-medium">Invoice ID</Label>
                  <p className="text-sm text-muted-foreground">
                    {selectedInvoice.externalId || selectedInvoice.id}
                  </p>
                </div>
                <div>
                  <Label className="text-sm font-medium">Date</Label>
                  <p className="text-sm text-muted-foreground">
                    {format(new Date(selectedInvoice.eventDate), "PPP")}
                  </p>
                </div>
                <div>
                  <Label className="text-sm font-medium">Status</Label>
                  <Badge variant={getStatusBadgeVariant(selectedInvoice.externalStatus || selectedInvoice.status)}>
                    {selectedInvoice.externalStatus || selectedInvoice.status}
                  </Badge>
                </div>
                <div>
                  <Label className="text-sm font-medium">Amount</Label>
                  <p className="text-lg font-semibold">
                    ${(selectedInvoice.amount / 100).toFixed(2)} {selectedInvoice.currency.toUpperCase()}
                  </p>
                </div>
              </div>

              <div>
                <Label className="text-sm font-medium">Description</Label>
                <p className="text-sm text-muted-foreground mt-1">
                  {selectedInvoice.description}
                </p>
              </div>

              {selectedInvoice.subscription && (
                <div>
                  <Label className="text-sm font-medium">Subscription Details</Label>
                  <div className="mt-2 p-3 bg-muted rounded-lg">
                    <p className="text-sm">
                      <span className="font-medium">Plan:</span> {selectedInvoice.subscription.planName}
                    </p>
                    <p className="text-sm">
                      <span className="font-medium">Organization:</span> {selectedInvoice.subscription.organization.name}
                    </p>
                  </div>
                </div>
              )}

              <div className="flex justify-end space-x-2">
                <Button variant="outline" onClick={() => setSelectedInvoice(null)}>
                  Close
                </Button>
                <Button onClick={() => handleExportInvoice(selectedInvoice.id, "pdf")}>
                  <Download className="h-4 w-4 mr-2" />
                  Download PDF
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}