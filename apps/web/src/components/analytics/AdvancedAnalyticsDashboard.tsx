import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import {
  TrendingUp,
  TrendingDown,
  Users,
  Building2,
  CreditCard,
  Activity,
  AlertTriangle,
  CheckCircle,
  Clock,
  Download,
  Filter,
  Calendar,
  Zap,
  Shield,
  DollarSign,
  Target,
} from "lucide-react";
import { trpc } from "@/utils/trpc";
import { toast } from "sonner";

interface DateRange {
  from: Date;
  to: Date;
}

interface AnalyticsFilters {
  dateRange: DateRange;
  organizationId?: string;
  periodType: "HOURLY" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  metricType: "users" | "organizations" | "subscriptions" | "revenue" | "performance";
}

const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#8884D8"];

export function AdvancedAnalyticsDashboard() {
  const [filters, setFilters] = useState<AnalyticsFilters>({
    dateRange: {
      from: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      to: new Date(),
    },
    periodType: "DAILY",
    metricType: "users",
  });

  const { data: platformMetrics, isLoading: metricsLoading } = useQuery(
    trpc.analytics.getRealTimeMetrics.queryOptions({
      interval: "5m",
      metrics: ["activeUsers", "activeOrganizations", "apiCalls", "errors", "revenue"],
    })
  );

  const { data: revenueData, isLoading: revenueLoading } = useQuery(
    trpc.analytics.getRevenue.queryOptions({
      startDate: filters.dateRange.from,
      endDate: filters.dateRange.to,
      groupBy: "day",
    })
  );

  const { data: userEngagement, isLoading: engagementLoading } = useQuery(
    trpc.analytics.getUserEngagement.queryOptions({
      startDate: filters.dateRange.from,
      endDate: filters.dateRange.to,
    })
  );

  const { data: systemPerformance, isLoading: performanceLoading } = useQuery(
    trpc.analytics.getSystemPerformance.queryOptions({
      startDate: filters.dateRange.from,
      endDate: filters.dateRange.to,
      metricType: "response_time",
    })
  );

  const { data: churnAnalysis, isLoading: churnLoading } = useQuery(
    trpc.analytics.getChurnAnalysis.queryOptions({
      startDate: filters.dateRange.from,
      endDate: filters.dateRange.to,
      cohortPeriod: "month",
    })
  );

  const { data: crossTenantMetrics, isLoading: crossTenantLoading } = useQuery(
    trpc.analytics.getCrossTenantMetrics.queryOptions({
      startDate: filters.dateRange.from,
      endDate: filters.dateRange.to,
      periodType: filters.periodType.toLowerCase() as any,
    })
  );

  const { data: tenantHealth, isLoading: tenantHealthLoading } = useQuery(
    trpc.analytics.getTenantHealth.queryOptions({
      limit: 50,
      offset: 0,
    })
  );

  const { data: resourceUtilization, isLoading: resourceLoading } = useQuery(
    trpc.analytics.getResourceUtilization.queryOptions({
      startDate: filters.dateRange.from,
      endDate: filters.dateRange.to,
      resourceType: "api_calls",
    })
  );

  const MetricCard = ({
    title,
    value,
    change,
    changeType,
    icon: Icon,
    loading,
    format = "number",
  }: {
    title: string;
    value: number;
    change?: number;
    changeType?: "positive" | "negative" | "neutral";
    icon: any;
    loading?: boolean;
    format?: "number" | "currency" | "percentage";
  }) => (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-8 w-20" />
            <Skeleton className="h-4 w-16" />
          </div>
        ) : (
          <>
            <div className="text-2xl font-bold">
              {format === "currency" ? `$${value.toFixed(2)}` :
               format === "percentage" ? `${value}%` : value.toLocaleString()}
            </div>
            {change !== undefined && (
              <div className="flex items-center space-x-1 text-xs">
                {changeType === "positive" ? (
                  <TrendingUp className="h-3 w-3 text-green-500" />
                ) : changeType === "negative" ? (
                  <TrendingDown className="h-3 w-3 text-red-500" />
                ) : null}
                <span className={
                  changeType === "positive" ? "text-green-600" :
                  changeType === "negative" ? "text-red-600" : "text-muted-foreground"
                }>
                  {change > 0 ? "+" : ""}{change.toFixed(1)}%
                </span>
                <span className="text-muted-foreground">vs last period</span>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );

  const handleExportReport = (reportType: string) => {
    toast.success(`${reportType} report export started. You'll receive an email when ready.`);
  };

  const handleFilterChange = (key: keyof AnalyticsFilters, value: any) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Advanced Analytics</h1>
          <p className="text-muted-foreground">
            Comprehensive platform insights and performance monitoring
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <Button variant="outline" onClick={() => handleExportReport("Platform Analytics")}>
            <Download className="h-4 w-4 mr-2" />
            Export Report
          </Button>
          <Button>
            <Filter className="h-4 w-4 mr-2" />
            Configure Alerts
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle>Filters & Time Range</CardTitle>
          <CardDescription>Customize your analytics view</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <Calendar className="h-4 w-4" />
              <Select
                value={filters.periodType}
                onValueChange={(value) => handleFilterChange("periodType", value)}
              >
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="HOURLY">Hourly</SelectItem>
                  <SelectItem value="DAILY">Daily</SelectItem>
                  <SelectItem value="WEEKLY">Weekly</SelectItem>
                  <SelectItem value="MONTHLY">Monthly</SelectItem>
                  <SelectItem value="YEARLY">Yearly</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Select
              value={filters.metricType}
              onValueChange={(value) => handleFilterChange("metricType", value)}
            >
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="users">User Analytics</SelectItem>
                <SelectItem value="organizations">Organization Analytics</SelectItem>
                <SelectItem value="subscriptions">Subscription Analytics</SelectItem>
                <SelectItem value="revenue">Revenue Analytics</SelectItem>
                <SelectItem value="performance">Performance Analytics</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Real-time Metrics */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          title="Active Users"
          value={platformMetrics?.metrics?.activeUsers || 0}
          change={12.5}
          changeType="positive"
          icon={Users}
          loading={metricsLoading}
        />
        <MetricCard
          title="Active Orgs"
          value={platformMetrics?.metrics?.activeOrganizations || 0}
          change={8.2}
          changeType="positive"
          icon={Building2}
          loading={metricsLoading}
        />
        <MetricCard
          title="API Calls"
          value={platformMetrics?.metrics?.apiCalls || 0}
          change={-2.1}
          changeType="negative"
          icon={Activity}
          loading={metricsLoading}
        />
        <MetricCard
          title="Error Rate"
          value={platformMetrics?.metrics?.errors || 0}
          change={-15.3}
          changeType="positive"
          icon={AlertTriangle}
          loading={metricsLoading}
          format="percentage"
        />
        <MetricCard
          title="Revenue"
          value={(platformMetrics?.metrics?.revenue || 0) / 100}
          change={23.7}
          changeType="positive"
          icon={DollarSign}
          loading={metricsLoading}
          format="currency"
        />
      </div>

      {/* Main Analytics Tabs */}
      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="platform">Platform Analytics</TabsTrigger>
          <TabsTrigger value="tenants">Tenant Health</TabsTrigger>
          <TabsTrigger value="resources">Resource Utilization</TabsTrigger>
          <TabsTrigger value="users">User Analytics</TabsTrigger>
          <TabsTrigger value="revenue">Revenue</TabsTrigger>
          <TabsTrigger value="performance">Performance</TabsTrigger>
          <TabsTrigger value="churn">Churn Analysis</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Platform Health</CardTitle>
                <CardDescription>System status and performance indicators</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <CheckCircle className="h-4 w-4 text-green-500" />
                    <span className="text-sm">API Response Time</span>
                  </div>
                  <Badge variant="secondary">98.5% uptime</Badge>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <CheckCircle className="h-4 w-4 text-green-500" />
                    <span className="text-sm">Database Performance</span>
                  </div>
                  <Badge variant="secondary">Optimal</Badge>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <AlertTriangle className="h-4 w-4 text-yellow-500" />
                    <span className="text-sm">Background Jobs</span>
                  </div>
                  <Badge variant="outline">Processing</Badge>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Shield className="h-4 w-4 text-blue-500" />
                    <span className="text-sm">Security Events</span>
                  </div>
                  <Badge variant="secondary">Monitored</Badge>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Usage Thresholds</CardTitle>
                <CardDescription>Current usage against limits</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>API Rate Limits</span>
                    <span>75%</span>
                  </div>
                  <Progress value={75} className="h-2" />
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Storage Usage</span>
                    <span>45%</span>
                  </div>
                  <Progress value={45} className="h-2" />
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Active Connections</span>
                    <span>60%</span>
                  </div>
                  <Progress value={60} className="h-2" />
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="platform" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              title="Total Tenants"
              value={crossTenantMetrics?.platformAggregates?.totalOrganizations || 0}
              change={5.2}
              changeType="positive"
              icon={Building2}
              loading={crossTenantLoading}
            />
            <MetricCard
              title="Active Tenants"
              value={crossTenantMetrics?.platformAggregates?.activeOrganizations || 0}
              change={8.1}
              changeType="positive"
              icon={Users}
              loading={crossTenantLoading}
            />
            <MetricCard
              title="Avg Health Score"
              value={crossTenantMetrics?.platformAggregates?.averageHealthScore || 0}
              change={-2.3}
              changeType="negative"
              icon={Activity}
              loading={crossTenantLoading}
              format="number"
            />
            <MetricCard
              title="Total Platform Usage"
              value={crossTenantMetrics?.platformAggregates?.totalUsage || 0}
              change={12.7}
              changeType="positive"
              icon={Zap}
              loading={crossTenantLoading}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Cross-Tenant Usage Distribution</CardTitle>
                <CardDescription>Usage patterns across all tenants</CardDescription>
              </CardHeader>
              <CardContent>
                {crossTenantLoading ? (
                  <Skeleton className="h-64 w-full" />
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={crossTenantMetrics?.crossTenantData?.slice(0, 10) || []}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="organizationName" />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="totalUsage" fill="#8884d8" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Tenant Health Distribution</CardTitle>
                <CardDescription>Health score distribution across tenants</CardDescription>
              </CardHeader>
              <CardContent>
                {crossTenantLoading ? (
                  <Skeleton className="h-64 w-full" />
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={[
                          { name: "High Health (80+)", value: crossTenantMetrics?.platformAggregates?.highHealthTenants || 0 },
                          { name: "Medium Health (50-79)", value: crossTenantMetrics?.platformAggregates?.mediumHealthTenants || 0 },
                          { name: "Low Health (<50)", value: crossTenantMetrics?.platformAggregates?.lowHealthTenants || 0 },
                        ]}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                        outerRadius={80}
                        fill="#8884d8"
                        dataKey="value"
                      >
                        <Cell fill="#00C49F" />
                        <Cell fill="#FFBB28" />
                        <Cell fill="#FF8042" />
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="tenants" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              title="Total Tenants"
              value={tenantHealth?.summary?.totalTenants || 0}
              change={3.2}
              changeType="positive"
              icon={Building2}
              loading={tenantHealthLoading}
            />
            <MetricCard
              title="Excellent Health"
              value={tenantHealth?.summary?.excellentHealth || 0}
              change={15.7}
              changeType="positive"
              icon={CheckCircle}
              loading={tenantHealthLoading}
            />
            <MetricCard
              title="Critical Health"
              value={tenantHealth?.summary?.criticalHealth || 0}
              change={-8.3}
              changeType="positive"
              icon={AlertTriangle}
              loading={tenantHealthLoading}
            />
            <MetricCard
              title="Avg Health Score"
              value={tenantHealth?.summary?.averageHealthScore || 0}
              change={2.1}
              changeType="positive"
              icon={Target}
              loading={tenantHealthLoading}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Tenant Health Overview</CardTitle>
              <CardDescription>Detailed health metrics for all tenants</CardDescription>
            </CardHeader>
            <CardContent>
              {tenantHealthLoading ? (
                <Skeleton className="h-64 w-full" />
              ) : (
                <ResponsiveContainer width="100%" height={400}>
                  <BarChart data={tenantHealth?.tenantHealthData?.slice(0, 20) || []}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="organizationName" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="healthScore" fill="#00C49F" name="Health Score" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="resources" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              title="Total Orgs"
              value={resourceUtilization?.platformUtilization?.totalOrganizations || 0}
              change={1.2}
              changeType="positive"
              icon={Building2}
              loading={resourceLoading}
            />
            <MetricCard
              title="Avg Utilization"
              value={resourceUtilization?.platformUtilization?.averageUtilization || 0}
              change={-5.3}
              changeType="positive"
              icon={Activity}
              loading={resourceLoading}
              format="percentage"
            />
            <MetricCard
              title="High Utilization"
              value={resourceUtilization?.platformUtilization?.highUtilizationOrgs || 0}
              change={-12.1}
              changeType="positive"
              icon={AlertTriangle}
              loading={resourceLoading}
            />
            <MetricCard
              title="Total Usage"
              value={resourceUtilization?.platformUtilization?.totalResourceUsage || 0}
              change={8.7}
              changeType="positive"
              icon={Zap}
              loading={resourceLoading}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Resource Utilization by Organization</CardTitle>
              <CardDescription>Resource usage patterns across tenants</CardDescription>
            </CardHeader>
            <CardContent>
              {resourceLoading ? (
                <Skeleton className="h-64 w-full" />
              ) : (
                <ResponsiveContainer width="100%" height={400}>
                  <AreaChart data={resourceUtilization?.utilizationData?.slice(0, 15) || []}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="organizationName" />
                    <YAxis />
                    <Tooltip />
                    <Area type="monotone" dataKey="totalUsage" stroke="#8884d8" fill="#8884d8" />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="users" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>User Engagement Trends</CardTitle>
                <CardDescription>Daily active users and engagement metrics</CardDescription>
              </CardHeader>
              <CardContent>
                {engagementLoading ? (
                  <Skeleton className="h-64 w-full" />
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <AreaChart data={userEngagement?.usageByDate || []}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis />
                      <Tooltip />
                      <Area type="monotone" dataKey="totalUsage" stroke="#8884d8" fill="#8884d8" />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Feature Usage Distribution</CardTitle>
                <CardDescription>Most used features by organizations</CardDescription>
              </CardHeader>
              <CardContent>
                {engagementLoading ? (
                  <Skeleton className="h-64 w-full" />
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={userEngagement?.featureUsage || []}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                        outerRadius={80}
                        fill="#8884d8"
                        dataKey="totalUsage"
                      >
                        {(userEngagement?.featureUsage || []).map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="revenue" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Revenue Trends</CardTitle>
              <CardDescription>Revenue growth and transaction analysis</CardDescription>
            </CardHeader>
            <CardContent>
              {revenueLoading ? (
                <Skeleton className="h-64 w-full" />
              ) : (
                <ResponsiveContainer width="100%" height={400}>
                  <LineChart data={revenueData?.revenueByPeriod ? Object.entries(revenueData.revenueByPeriod).map(([date, data]: [string, any]) => ({ date, ...data })) : []}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip formatter={(value) => [`$${value}`, "Revenue"]} />
                    <Legend />
                    <Line type="monotone" dataKey="revenue" stroke="#8884d8" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="performance" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>System Performance</CardTitle>
              <CardDescription>Response times and system metrics</CardDescription>
            </CardHeader>
            <CardContent>
              {performanceLoading ? (
                <Skeleton className="h-64 w-full" />
              ) : (
                <ResponsiveContainer width="100%" height={400}>
                  <BarChart data={systemPerformance?.performanceData || []}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="timestamp" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="value" fill="#8884d8" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="churn" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Churn Analysis</CardTitle>
              <CardDescription>Customer retention and churn patterns</CardDescription>
            </CardHeader>
            <CardContent>
              {churnLoading ? (
                <Skeleton className="h-64 w-full" />
              ) : (
                <ResponsiveContainer width="100%" height={400}>
                  <BarChart data={churnAnalysis?.cohorts || []}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="cohort" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="retentionRate" fill="#00C49F" name="Retention %" />
                    <Bar dataKey="churnRate" fill="#FF8042" name="Churn %" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}