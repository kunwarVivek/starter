import React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Plus,
  Save,
  Download,
  Calendar as CalendarIcon,
  Clock,
  Mail,
  Settings,
  Trash2,
  Edit,
  Play,
  Pause,
} from "lucide-react";
import { trpc } from "@/utils/trpc";
import { toast } from "sonner";
import { format } from "date-fns";

interface ReportBuilderProps {
  onClose?: () => void;
}

export function ReportBuilder({ onClose }: ReportBuilderProps) {
  const [selectedDataSource, setSelectedDataSource] = React.useState<string>("");
  const [reportName, setReportName] = React.useState<string>("");
  const [reportDescription, setReportDescription] = React.useState<string>("");
  const [chartType, setChartType] = React.useState<string>("table");
  const [filters, setFilters] = React.useState<Record<string, any>>({});
  const [aggregations, setAggregations] = React.useState<any[]>([]);
  const [groupBy, setGroupBy] = React.useState<string[]>([]);
  const [scheduleEnabled, setScheduleEnabled] = React.useState<boolean>(false);
  const [scheduleFrequency, setScheduleFrequency] = React.useState<string>("monthly");
  const [scheduleTime, setScheduleTime] = React.useState<string>("09:00");
  const [scheduleDate, setScheduleDate] = React.useState<Date>();
  const [recipients, setRecipients] = React.useState<string[]>([]);
  const [newRecipient, setNewRecipient] = React.useState<string>("");

  const queryClient = useQueryClient();

  // Get existing custom reports
  const { data: existingReports, isLoading: reportsLoading } = useQuery(
    trpc.analytics.getCustomReports.queryOptions()
  );

  // Create report mutation
  const createReportMutation = useMutation({
    mutationFn: (data: any) => trpc.analytics.createCustomReport.mutate(data),
    onSuccess: () => {
      toast.success("Report created successfully");
      queryClient.invalidateQueries({ queryKey: ["analytics.getCustomReports"] });
      resetForm();
    },
    onError: (error) => {
      toast.error("Failed to create report: " + error.message);
    },
  });

  const resetForm = () => {
    setSelectedDataSource("");
    setReportName("");
    setReportDescription("");
    setChartType("table");
    setFilters({});
    setAggregations([]);
    setGroupBy([]);
    setScheduleEnabled(false);
    setScheduleFrequency("monthly");
    setScheduleTime("09:00");
    setScheduleDate(undefined);
    setRecipients([]);
    setNewRecipient("");
  };

  const handleAddRecipient = () => {
    if (newRecipient && !recipients.includes(newRecipient)) {
      setRecipients([...recipients, newRecipient]);
      setNewRecipient("");
    }
  };

  const handleRemoveRecipient = (email: string) => {
    setRecipients(recipients.filter(r => r !== email));
  };

  const handleSaveReport = () => {
    if (!reportName || !selectedDataSource) {
      toast.error("Please fill in required fields");
      return;
    }

    const reportData = {
      name: reportName,
      description: reportDescription,
      dataSource: selectedDataSource,
      filters,
      aggregations,
      groupBy,
      chartType,
      schedule: scheduleEnabled ? {
        frequency: scheduleFrequency,
        time: scheduleTime,
        recipients,
      } : undefined,
    };

    createReportMutation.mutate(reportData);
  };

  const handleExportReport = (reportId: string, format: string) => {
    toast.success(`Exporting report as ${format}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Report Builder</h2>
          <p className="text-muted-foreground">
            Create custom reports and schedule automated delivery
          </p>
        </div>
        <Button onClick={onClose} variant="outline">
          Close
        </Button>
      </div>

      <Tabs defaultValue="create" className="space-y-4">
        <TabsList>
          <TabsTrigger value="create">Create Report</TabsTrigger>
          <TabsTrigger value="scheduled">Scheduled Reports</TabsTrigger>
          <TabsTrigger value="history">Report History</TabsTrigger>
        </TabsList>

        <TabsContent value="create" className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Report Configuration</CardTitle>
                <CardDescription>Basic report settings and data source</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="reportName">Report Name *</Label>
                  <Input
                    id="reportName"
                    value={reportName}
                    onChange={(e) => setReportName(e.target.value)}
                    placeholder="Enter report name"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="reportDescription">Description</Label>
                  <Textarea
                    id="reportDescription"
                    value={reportDescription}
                    onChange={(e) => setReportDescription(e.target.value)}
                    placeholder="Describe what this report shows"
                    rows={3}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="dataSource">Data Source *</Label>
                  <Select value={selectedDataSource} onValueChange={setSelectedDataSource}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select data source" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="users">User Analytics</SelectItem>
                      <SelectItem value="organizations">Organization Analytics</SelectItem>
                      <SelectItem value="subscriptions">Subscription Analytics</SelectItem>
                      <SelectItem value="revenue">Revenue Analytics</SelectItem>
                      <SelectItem value="usage">Usage Analytics</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="chartType">Chart Type</Label>
                  <Select value={chartType} onValueChange={setChartType}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="table">Table</SelectItem>
                      <SelectItem value="line">Line Chart</SelectItem>
                      <SelectItem value="bar">Bar Chart</SelectItem>
                      <SelectItem value="pie">Pie Chart</SelectItem>
                      <SelectItem value="area">Area Chart</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Data Configuration</CardTitle>
                <CardDescription>Configure filters, aggregations, and grouping</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Filters</Label>
                  <div className="text-sm text-muted-foreground">
                    Configure date ranges, organization filters, and other criteria
                  </div>
                  <Button variant="outline" size="sm">
                    <Settings className="h-4 w-4 mr-2" />
                    Configure Filters
                  </Button>
                </div>

                <div className="space-y-2">
                  <Label>Aggregations</Label>
                  <div className="text-sm text-muted-foreground">
                    Define how data should be aggregated (sum, count, average, etc.)
                  </div>
                  <Button variant="outline" size="sm">
                    <Plus className="h-4 w-4 mr-2" />
                    Add Aggregation
                  </Button>
                </div>

                <div className="space-y-2">
                  <Label>Group By</Label>
                  <div className="text-sm text-muted-foreground">
                    Group data by specific fields (date, organization, feature, etc.)
                  </div>
                  <Button variant="outline" size="sm">
                    <Plus className="h-4 w-4 mr-2" />
                    Add Grouping
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                Schedule & Delivery
                <Switch
                  checked={scheduleEnabled}
                  onCheckedChange={setScheduleEnabled}
                />
              </CardTitle>
              <CardDescription>
                Configure automated report generation and delivery
              </CardDescription>
            </CardHeader>
            {scheduleEnabled && (
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-2">
                    <Label>Frequency</Label>
                    <Select value={scheduleFrequency} onValueChange={setScheduleFrequency}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="daily">Daily</SelectItem>
                        <SelectItem value="weekly">Weekly</SelectItem>
                        <SelectItem value="monthly">Monthly</SelectItem>
                        <SelectItem value="quarterly">Quarterly</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>Time</Label>
                    <Input
                      type="time"
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Next Run</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button variant="outline" className="w-full justify-start text-left font-normal">
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {scheduleDate ? format(scheduleDate, "PPP") : "Pick a date"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0">
                        <Calendar
                          mode="single"
                          selected={scheduleDate}
                          onSelect={setScheduleDate}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Recipients</Label>
                  <div className="flex space-x-2">
                    <Input
                      value={newRecipient}
                      onChange={(e) => setNewRecipient(e.target.value)}
                      placeholder="Enter email address"
                      onKeyPress={(e) => e.key === "Enter" && handleAddRecipient()}
                    />
                    <Button onClick={handleAddRecipient} size="sm">
                      Add
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {recipients.map((email) => (
                      <Badge key={email} variant="secondary" className="flex items-center gap-1">
                        {email}
                        <button
                          onClick={() => handleRemoveRecipient(email)}
                          className="ml-1 hover:text-destructive"
                        >
                          ×
                        </button>
                      </Badge>
                    ))}
                  </div>
                </div>
              </CardContent>
            )}
          </Card>

          <div className="flex justify-end space-x-2">
            <Button variant="outline" onClick={resetForm}>
              Reset
            </Button>
            <Button onClick={handleSaveReport} disabled={createReportMutation.isPending}>
              <Save className="h-4 w-4 mr-2" />
              {createReportMutation.isPending ? "Creating..." : "Create Report"}
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="scheduled" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Scheduled Reports</CardTitle>
              <CardDescription>Manage automated report generation and delivery</CardDescription>
            </CardHeader>
            <CardContent>
              {reportsLoading ? (
                <div className="space-y-2">
                  <div className="h-4 bg-muted rounded animate-pulse" />
                  <div className="h-4 bg-muted rounded animate-pulse w-3/4" />
                </div>
              ) : existingReports?.reports?.length ? (
                <div className="space-y-4">
                  {existingReports.reports.map((report: any) => (
                    <div key={report.id} className="flex items-center justify-between p-4 border rounded-lg">
                      <div className="space-y-1">
                        <h4 className="font-medium">{report.name}</h4>
                        <p className="text-sm text-muted-foreground">{report.description}</p>
                        <div className="flex items-center space-x-4 text-xs text-muted-foreground">
                          <span className="flex items-center">
                            <Clock className="h-3 w-3 mr-1" />
                            {report.schedule?.frequency || "One-time"}
                          </span>
                          <span className="flex items-center">
                            <Mail className="h-3 w-3 mr-1" />
                            {report.schedule?.recipients?.length || 0} recipients
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Button size="sm" variant="outline">
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="outline">
                          <Play className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="outline">
                          <Pause className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleExportReport(report.id, "PDF")}>
                          <Download className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <p>No scheduled reports found</p>
                  <p className="text-sm">Create your first scheduled report to get started</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Report History</CardTitle>
              <CardDescription>View past report executions and downloads</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-center py-8 text-muted-foreground">
                <p>Report history will be displayed here</p>
                <p className="text-sm">This feature tracks all report generations and deliveries</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}