"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { trpc } from "@/utils/trpc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  FileText,
  Download,
  Calendar as CalendarIcon,
  Filter,
  Plus,
  Trash2,
  Eye,
  Edit
} from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

interface ReportTemplate {
  id: string;
  name: string;
  description: string;
  type: "COMPLIANCE" | "SECURITY" | "OPERATIONAL" | "CUSTOM";
  filters: {
    category?: string;
    severity?: string;
    status?: string;
    dateRange?: {
      start: Date;
      end: Date;
    };
  };
  schedule?: {
    frequency: "DAILY" | "WEEKLY" | "MONTHLY";
    enabled: boolean;
  };
  createdAt: Date;
  updatedAt: Date;
}

export function AuditReports() {
  const [selectedTemplate, setSelectedTemplate] = useState<ReportTemplate | null>(null);
  const [isCreatingReport, setIsCreatingReport] = useState(false);
  const [reportForm, setReportForm] = useState({
    name: "",
    description: "",
    type: "COMPLIANCE" as const,
    startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // 30 days ago
    endDate: new Date(),
    includeDetails: true,
  });

  const { data: reports, isLoading: reportsLoading } = useQuery({
    queryKey: ["auditReports"],
    queryFn: () => trpc.audit.getAuditLogs.query({
      limit: 100,
      startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      endDate: new Date(),
    }),
  });

  const { data: complianceReport, isLoading: reportLoading } = useQuery({
    queryKey: ["complianceReport", reportForm],
    queryFn: () => trpc.audit.generateComplianceReport.mutate({
      reportType: reportForm.type,
      startDate: reportForm.startDate,
      endDate: reportForm.endDate,
      includeDetails: reportForm.includeDetails,
    }),
    enabled: isCreatingReport,
  });

  const handleGenerateReport = async () => {
    if (!reportForm.name || !reportForm.startDate || !reportForm.endDate) {
      return;
    }

    setIsCreatingReport(true);
    // The query will automatically run due to the enabled condition
  };

  const handleExportReport = async (format: "JSON" | "CSV" | "PDF") => {
    try {
      const exportData = await trpc.audit.exportAuditLogs.mutate({
        format,
        startDate: reportForm.startDate,
        endDate: reportForm.endDate,
        filters: {
          category: reportForm.type === "SECURITY" ? "SECURITY" : undefined,
        },
      });

      // Create and download file
      const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: format === "JSON" ? "application/json" : "text/csv",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${reportForm.name.toLowerCase().replace(/\s+/g, "-")}-${format.toLowerCase()}-${new Date().toISOString().split("T")[0]}.${format.toLowerCase()}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Export failed:", error);
    }
  };

  const reportTemplates: ReportTemplate[] = [
    {
      id: "1",
      name: "Monthly Compliance Report",
      description: "Comprehensive compliance report for the current month",
      type: "COMPLIANCE",
      filters: {
        dateRange: {
          start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
          end: new Date(),
        },
      },
      schedule: {
        frequency: "MONTHLY",
        enabled: true,
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: "2",
      name: "Security Events Summary",
      description: "Summary of all security-related events",
      type: "SECURITY",
      filters: {
        category: "SECURITY",
      },
      schedule: {
        frequency: "WEEKLY",
        enabled: true,
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: "3",
      name: "Operational Audit Trail",
      description: "Complete operational audit trail",
      type: "OPERATIONAL",
      filters: {},
      schedule: {
        frequency: "DAILY",
        enabled: false,
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Audit Reports</h2>
          <p className="text-muted-foreground">
            Generate and manage compliance and audit reports
          </p>
        </div>
        <Button onClick={() => setIsCreatingReport(true)}>
          <Plus className="h-4 w-4 mr-2" />
          New Report
        </Button>
      </div>

      <Tabs defaultValue="templates" className="space-y-4">
        <TabsList>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="generate">Generate Report</TabsTrigger>
          <TabsTrigger value="history">Report History</TabsTrigger>
        </TabsList>

        <TabsContent value="templates" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {reportTemplates.map((template) => (
              <Card key={template.id} className="cursor-pointer hover:shadow-md transition-shadow">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg">{template.name}</CardTitle>
                    <Badge variant="outline">{template.type}</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground mb-4">
                    {template.description}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      onClick={() => {
                        setReportForm({
                          name: template.name,
                          description: template.description,
                          type: template.type,
                          startDate: template.filters.dateRange?.start || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
                          endDate: template.filters.dateRange?.end || new Date(),
                          includeDetails: true,
                        });
                        setIsCreatingReport(true);
                      }}
                    >
                      <FileText className="h-4 w-4 mr-2" />
                      Use Template
                    </Button>
                    <Button size="sm" variant="outline">
                      <Edit className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="generate" className="space-y-4">
          {isCreatingReport ? (
            <Card>
              <CardHeader>
                <CardTitle>Generate New Report</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="name">Report Name</Label>
                    <Input
                      id="name"
                      value={reportForm.name}
                      onChange={(e) => setReportForm(prev => ({ ...prev, name: e.target.value }))}
                      placeholder="Enter report name"
                    />
                  </div>
                  <div>
                    <Label htmlFor="type">Report Type</Label>
                    <Select
                      value={reportForm.type}
                      onValueChange={(value) => setReportForm(prev => ({ ...prev, type: value as any }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="COMPLIANCE">Compliance</SelectItem>
                        <SelectItem value="SECURITY">Security</SelectItem>
                        <SelectItem value="OPERATIONAL">Operational</SelectItem>
                        <SelectItem value="CUSTOM">Custom</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div>
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    value={reportForm.description}
                    onChange={(e) => setReportForm(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="Enter report description"
                    rows={3}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label>Start Date</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full justify-start text-left font-normal",
                            !reportForm.startDate && "text-muted-foreground"
                          )}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {reportForm.startDate ? (
                            format(reportForm.startDate, "PPP")
                          ) : (
                            <span>Pick a date</span>
                          )}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={reportForm.startDate}
                          onSelect={(date) => date && setReportForm(prev => ({ ...prev, startDate: date }))}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                  <div>
                    <Label>End Date</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full justify-start text-left font-normal",
                            !reportForm.endDate && "text-muted-foreground"
                          )}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {reportForm.endDate ? (
                            format(reportForm.endDate, "PPP")
                          ) : (
                            <span>Pick a date</span>
                          )}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={reportForm.endDate}
                          onSelect={(date) => date && setReportForm(prev => ({ ...prev, endDate: date }))}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button onClick={handleGenerateReport} disabled={reportLoading}>
                    {reportLoading ? "Generating..." : "Generate Report"}
                  </Button>
                  <Button variant="outline" onClick={() => setIsCreatingReport(false)}>
                    Cancel
                  </Button>
                </div>

                {complianceReport && (
                  <Card>
                    <CardHeader>
                      <CardTitle>Report Generated</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div className="text-center">
                            <p className="text-2xl font-bold text-blue-600">
                              {complianceReport.metrics.totalEvents}
                            </p>
                            <p className="text-sm text-muted-foreground">Total Events</p>
                          </div>
                          <div className="text-center">
                            <p className="text-2xl font-bold text-orange-600">
                              {complianceReport.metrics.securityEvents}
                            </p>
                            <p className="text-sm text-muted-foreground">Security Events</p>
                          </div>
                          <div className="text-center">
                            <p className="text-2xl font-bold text-red-600">
                              {complianceReport.metrics.errorEvents}
                            </p>
                            <p className="text-sm text-muted-foreground">Error Events</p>
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <Button onClick={() => handleExportReport("JSON")}>
                            <Download className="h-4 w-4 mr-2" />
                            Export JSON
                          </Button>
                          <Button variant="outline" onClick={() => handleExportReport("CSV")}>
                            <Download className="h-4 w-4 mr-2" />
                            Export CSV
                          </Button>
                          <Button variant="outline" onClick={() => handleExportReport("PDF")}>
                            <Download className="h-4 w-4 mr-2" />
                            Export PDF
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-8 text-center">
                <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium mb-2">No Report Selected</h3>
                <p className="text-muted-foreground mb-4">
                  Choose a template or create a new report to get started
                </p>
                <Button onClick={() => setIsCreatingReport(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  Create Report
                </Button>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Report History</CardTitle>
            </CardHeader>
            <CardContent>
              {reportsLoading ? (
                <p className="text-muted-foreground">Loading reports...</p>
              ) : reports?.logs?.length === 0 ? (
                <div className="text-center py-8">
                  <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-muted-foreground">No reports found</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {reports?.logs?.slice(0, 10).map((report) => (
                    <div key={report.id} className="border rounded-lg p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <FileText className="h-5 w-5 text-blue-600" />
                          <div>
                            <h4 className="font-medium">{report.event.name}</h4>
                            <p className="text-sm text-muted-foreground">
                              {format(new Date(report.timestamp), "MMM dd, yyyy HH:mm:ss")}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{report.event.category}</Badge>
                          <Button size="sm" variant="outline">
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button size="sm" variant="outline">
                            <Download className="h-4 w-4" />
                          </Button>
                          <Button size="sm" variant="outline">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}