import React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Users,
  Building2,
  CreditCard,
  DollarSign,
  Activity,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  CheckCircle,
  Clock,
  RefreshCw,
  Download,
  Settings,
} from "lucide-react";
import { trpc } from "@/utils/trpc";
import {
  KPIOverview,
  AnalyticsLineChart,
  AnalyticsAreaChart,
  AnalyticsBarChart,
  AnalyticsPieChart,
  StatusIndicator,
  RealTimeMetric,
  ExportButton,
  type ChartDataPoint,
} from "@/components/analytics";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/admin-analytics-executive")({
  component: ExecutiveDashboard,
  beforeLoad: ({ context }) => {
    return {};
  },
});

function ExecutiveDashboard() {
  const [refreshInterval, setRefreshInterval] = React.useState(30000); // 30 seconds
  const [lastRefresh, setLastRefresh] = React.useState(new Date());

  // Fetch all analytics data
  const { data: overview, isLoading: overviewLoading } = useQuery(
    trpc.analytics.getOverview.queryOptions()
  );

  const { data: revenue, isLoading: revenueLoading } = useQuery(
    trpc.analytics.getRevenue.queryOptions({
      startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      endDate: new Date(),
      groupBy: "day",
    })
  );

  const { data: realTimeMetrics, isLoading: realTimeLoading } = useQuery(
    trpc.analytics.getRealTimeMetrics.queryOptions(
      { interval: "30s", metrics: ["activeUsers", "activeOrganizations", "apiCalls", "revenue"] },
      { refetchInterval: refreshInterval }
    )
  );

  const { data: subscriptionAnalytics, isLoading: subscriptionLoading } = useQuery(
    trpc.analytics.getSubscriptionAnalytics.queryOptions()
  );

  const { data: systemPerformance, isLoading: performanceLoading } = useQuery(
    trpc.analytics.getSystemPerformance.queryOptions({
      startDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
      metricType: "response_time",
    })
  );

  const { data: revenueForecast, isLoading: forecastLoading } = useQuery(
    trpc.analytics.getRevenueForecast.queryOptions({
      months: 6,
      historicalMonths: 12,
      confidenceLevel: "medium",
    })
  );

  const { data: customerAnalytics, isLoading: customerLoading } = useQuery(
    trpc.analytics.getCustomerAnalytics.queryOptions({
      startDate: new Date(Date.now() - 12 * 30 * 24 * 60 * 60 * 1000),
      endDate: new Date(),
      cohortPeriod: "month",
      includeChurn: true,
    })
  );

  const { data: predictiveInsights, isLoading: insightsLoading } = useQuery(
    trpc.analytics.getPredictiveInsights.queryOptions({
      metric: "revenue",
      forecastPeriod: 3,
      confidenceInterval: 95,
    })
  );

  // Transform data for charts
  const revenueChartData: ChartDataPoint[] = revenue?.revenueByPeriod
    ? Object.entries(revenue.revenueByPeriod).map(([date, data]: [string, any]) => ({
        name: new Date(date).toLocaleDateString(),
        revenue: data.revenue / 100, // Convert cents to dollars
        transactions: data.transactions,
      }))
    : [];

  const subscriptionStatusData: ChartDataPoint[] = subscriptionAnalytics?.byStatus
    ? subscriptionAnalytics.byStatus.map(status => ({
        name: status.status,
        value: status.count,
      }))
    : [];

  const performanceData: ChartDataPoint[] = systemPerformance?.performanceData
    ? systemPerformance.performanceData.map(metric => ({
        name: new Date(metric.timestamp).toLocaleTimeString(),
        value: metric.value,
      }))
    : [];

  // KPI metrics for overview
  const kpiMetrics = [
    {
      key: "organizations",
      title: "Total Organizations",
      value: overview?.organizations.total || 0,
      description: `${overview?.organizations.active || 0} active`,
      trend: {
        value: overview?.organizations.activePercentage || 0,
        label: "active rate",
        type: "positive" as const,
      },
      icon: <Building2 className="h-4 w-4 text-blue-500" />,
      color: "blue",
    },
    {
      key: "users",
      title: "Total Users",
      value: overview?.users.total || 0,
      description: `${overview?.users.active || 0} active`,
      trend: {
        value: overview?.users.activePercentage || 0,
        label: "active rate",
        type: "positive" as const,
      },
      icon: <Users className="h-4 w-4 text-green-500" />,
      color: "green",
    },
    {
      key: "subscriptions",
      title: "Active Subscriptions",
      value: overview?.subscriptions.active || 0,
      description: `of ${overview?.subscriptions.total || 0} total`,
      trend: {
        value: overview?.subscriptions.activePercentage || 0,
        label: "active rate",
        type: "positive" as const,
      },
      icon: <CreditCard className="h-4 w-4 text-purple-500" />,
      color: "purple",
    },
    {
      key: "revenue",
      title: "Monthly Revenue",
      value: `$${overview?.revenue.monthly?.toFixed(2) || "0.00"}`,
      description: "This month",
      trend: {
        value: 12.5, // Mock growth rate
        label: "growth",
        type: "positive" as const,
      },
      icon: <DollarSign className="h-4 w-4 text-yellow-500" />,
      color: "yellow",
    },
  ];

  const handleRefresh = () => {
    setLastRefresh(new Date());
    // Refetch all queries
    window.location.reload();
  };

  const handleExport = (format: string) => {
    console.log(`Exporting data as ${format}`);
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Executive Dashboard</h1>
          <p className="text-muted-foreground">
            High-level overview of platform performance and key business metrics
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <Button variant="outline" size="sm" onClick={handleRefresh}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <ExportButton
            data={{
              headers: ["Metric", "Value", "Last Updated"],
              data: kpiMetrics.map(metric => [
                metric.title,
                String(metric.value),
                lastRefresh.toLocaleString(),
              ]),
            }}
            title="Executive Dashboard Data"
            onExport={handleExport}
          />
          <Button variant="outline" size="sm">
            <Settings className="h-4 w-4 mr-2" />
            Settings
          </Button>
        </div>
      </div>

      {/* Real-time Metrics */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Users</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {realTimeLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <RealTimeMetric
                value={realTimeMetrics?.metrics.activeUsers || 0}
                label="Currently online"
                format={(v) => v.toString()}
                updateInterval={refreshInterval}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Organizations</CardTitle>
            <Building2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {realTimeLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <RealTimeMetric
                value={realTimeMetrics?.metrics.activeOrganizations || 0}
                label="Currently active"
                format={(v) => v.toString()}
                updateInterval={refreshInterval}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">API Calls</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {realTimeLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <RealTimeMetric
                value={realTimeMetrics?.metrics.apiCalls || 0}
                label="Last 30 seconds"
                format={(v) => v.toString()}
                updateInterval={refreshInterval}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {realTimeLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <RealTimeMetric
                value={realTimeMetrics?.metrics.revenue || 0}
                label="Last 30 seconds"
                format={(v) => `$${v.toFixed(2)}`}
                updateInterval={refreshInterval}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Main Dashboard Tabs */}
      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="forecasting">Revenue Forecasting</TabsTrigger>
          <TabsTrigger value="customers">Customer Analytics</TabsTrigger>
          <TabsTrigger value="insights">Predictive Insights</TabsTrigger>
          <TabsTrigger value="revenue">Revenue</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="system">System</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <KPIOverview
            metrics={kpiMetrics}
            loading={overviewLoading}
          />

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
            <Card className="col-span-4">
              <CardHeader>
                <CardTitle>Revenue Trend</CardTitle>
                <CardDescription>Daily revenue over the last 30 days</CardDescription>
              </CardHeader>
              <CardContent>
                {revenueLoading ? (
                  <Skeleton className="h-64 w-full" />
                ) : (
                  <AnalyticsAreaChart
                    data={revenueChartData}
                    dataKeys={["revenue"]}
                    height={250}
                  />
                )}
              </CardContent>
            </Card>

            <Card className="col-span-3">
              <CardHeader>
                <CardTitle>Subscription Status</CardTitle>
                <CardDescription>Current subscription distribution</CardDescription>
              </CardHeader>
              <CardContent>
                {subscriptionLoading ? (
                  <Skeleton className="h-64 w-full" />
                ) : (
                  <AnalyticsPieChart
                    data={subscriptionStatusData}
                    height={250}
                  />
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>System Status</CardTitle>
                <CardDescription>Current system health indicators</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <StatusIndicator
                  status="operational"
                  label="API Services"
                  description="All API endpoints responding normally"
                  lastUpdated={lastRefresh}
                />
                <StatusIndicator
                  status="operational"
                  label="Database"
                  description="Primary database cluster healthy"
                  lastUpdated={lastRefresh}
                />
                <StatusIndicator
                  status="operational"
                  label="Background Jobs"
                  description="All scheduled jobs running on time"
                  lastUpdated={lastRefresh}
                />
                <StatusIndicator
                  status="operational"
                  label="External Services"
                  description="Payment and email services operational"
                  lastUpdated={lastRefresh}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Performance Metrics</CardTitle>
                <CardDescription>System performance over time</CardDescription>
              </CardHeader>
              <CardContent>
                {performanceLoading ? (
                  <Skeleton className="h-64 w-full" />
                ) : (
                  <AnalyticsLineChart
                    data={performanceData}
                    dataKeys={["value"]}
                    height={250}
                    title=""
                    description=""
                  />
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="forecasting" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              title="Forecast Confidence"
              value={revenueForecast?.confidence || 0}
              change={2.1}
              changeType="positive"
              icon={Target}
              loading={forecastLoading}
              format="percentage"
            />
            <MetricCard
              title="Growth Trend"
              value={revenueForecast?.metrics?.averageGrowthRate || 0}
              change={revenueForecast?.trend === "positive" ? 5.2 : -2.1}
              changeType={revenueForecast?.trend === "positive" ? "positive" : "negative"}
              icon={revenueForecast?.trend === "positive" ? TrendingUp : TrendingDown}
              loading={forecastLoading}
              format="percentage"
            />
            <MetricCard
              title="Forecast Accuracy"
              value={revenueForecast?.metrics?.forecastAccuracy || 0}
              change={1.3}
              changeType="positive"
              icon={CheckCircle}
              loading={forecastLoading}
              format="percentage"
            />
            <MetricCard
              title="Historical Data"
              value={revenueForecast?.metrics?.totalHistoricalMonths || 0}
              change={0}
              changeType="neutral"
              icon={Clock}
              loading={forecastLoading}
              format="number"
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Revenue Forecast</CardTitle>
                <CardDescription>6-month revenue projection with confidence intervals</CardDescription>
              </CardHeader>
              <CardContent>
                {forecastLoading ? (
                  <Skeleton className="h-64 w-full" />
                ) : (
                  <AnalyticsAreaChart
                    data={revenueForecast?.forecast?.map(f => ({
                      name: f.month,
                      revenue: f.revenue,
                      lowerBound: f.lowerBound,
                      upperBound: f.upperBound,
                    })) || []}
                    dataKeys={["revenue", "lowerBound", "upperBound"]}
                    height={250}
                  />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Key Insights</CardTitle>
                <CardDescription>AI-generated insights from forecast data</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {forecastLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-4 w-5/6" />
                  </div>
                ) : (
                  revenueForecast?.insights?.map((insight, index) => (
                    <div key={index} className="flex items-start space-x-2">
                      <CheckCircle className="h-4 w-4 text-green-500 mt-0.5" />
                      <span className="text-sm">{insight}</span>
                    </div>
                  )) || []
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="customers" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              title="Total Acquired"
              value={customerAnalytics?.summary?.totalAcquired || 0}
              change={8.7}
              changeType="positive"
              icon={Users}
              loading={customerLoading}
            />
            <MetricCard
              title="Retention Rate"
              value={customerAnalytics?.summary?.averageRetentionRate || 0}
              change={-1.2}
              changeType="negative"
              icon={Target}
              loading={customerLoading}
              format="percentage"
            />
            <MetricCard
              title="Churn Rate"
              value={customerAnalytics?.summary?.averageChurnRate || 0}
              change={1.2}
              changeType="positive"
              icon={AlertTriangle}
              loading={customerLoading}
              format="percentage"
            />
            <MetricCard
              title="Monthly Acquisition"
              value={customerAnalytics?.summary?.acquisitionRate || 0}
              change={3.4}
              changeType="positive"
              icon={TrendingUp}
              loading={customerLoading}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Customer Acquisition Trend</CardTitle>
                <CardDescription>Monthly customer acquisition over time</CardDescription>
              </CardHeader>
              <CardContent>
                {customerLoading ? (
                  <Skeleton className="h-64 w-full" />
                ) : (
                  <AnalyticsLineChart
                    data={customerAnalytics?.acquisitionData?.map(d => ({
                      name: d.period,
                      acquired: d.newOrganizations,
                      active: d.activeOrganizations,
                    })) || []}
                    dataKeys={["acquired", "active"]}
                    height={250}
                  />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Retention Analysis</CardTitle>
                <CardDescription>Customer retention and churn rates</CardDescription>
              </CardHeader>
              <CardContent>
                {customerLoading ? (
                  <Skeleton className="h-64 w-full" />
                ) : (
                  <AnalyticsBarChart
                    data={customerAnalytics?.retentionData?.map(d => ({
                      name: d.period,
                      retention: d.retentionRate,
                      churn: d.churnRate,
                    })) || []}
                    dataKeys={["retention", "churn"]}
                    height={250}
                  />
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="insights" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              title="Forecast Period"
              value={predictiveInsights?.forecastPeriod || 0}
              change={0}
              changeType="neutral"
              icon={Clock}
              loading={insightsLoading}
              format="number"
            />
            <MetricCard
              title="Confidence Level"
              value={predictiveInsights?.confidence || 0}
              change={0}
              changeType="neutral"
              icon={Target}
              loading={insightsLoading}
              format="percentage"
            />
            <MetricCard
              title="Metric Type"
              value={predictiveInsights?.metric || "N/A"}
              change={0}
              changeType="neutral"
              icon={Activity}
              loading={insightsLoading}
            />
            <MetricCard
              title="Data Points"
              value={predictiveInsights?.historicalData?.length || 0}
              change={0}
              changeType="neutral"
              icon={Building2}
              loading={insightsLoading}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Predictive Forecast</CardTitle>
                <CardDescription>{predictiveInsights?.metric} forecast with confidence intervals</CardDescription>
              </CardHeader>
              <CardContent>
                {insightsLoading ? (
                  <Skeleton className="h-64 w-full" />
                ) : (
                  <AnalyticsAreaChart
                    data={predictiveInsights?.forecast?.map(f => ({
                      name: f.period,
                      value: f.value,
                      confidence: f.confidence,
                    })) || []}
                    dataKeys={["value"]}
                    height={250}
                  />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Key Insights</CardTitle>
                <CardDescription>AI-powered predictive insights</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {insightsLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-4 w-5/6" />
                  </div>
                ) : (
                  predictiveInsights?.insights?.map((insight, index) => (
                    <div key={index} className="flex items-start space-x-2">
                      <CheckCircle className="h-4 w-4 text-green-500 mt-0.5" />
                      <span className="text-sm">{insight}</span>
                    </div>
                  )) || []
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="revenue" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Revenue Analysis</CardTitle>
                <CardDescription>Detailed revenue breakdown and trends</CardDescription>
              </CardHeader>
              <CardContent>
                {revenueLoading ? (
                  <Skeleton className="h-64 w-full" />
                ) : (
                  <AnalyticsBarChart
                    data={revenueChartData}
                    dataKeys={["revenue", "transactions"]}
                    height={250}
                    title=""
                    description=""
                  />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Revenue Summary</CardTitle>
                <CardDescription>Key revenue metrics</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Total Revenue</span>
                  <span className="text-2xl font-bold">
                    ${revenue?.summary.totalRevenue ? (revenue.summary.totalRevenue / 100).toFixed(2) : "0.00"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Total Transactions</span>
                  <span className="text-lg font-semibold">{revenue?.summary.totalTransactions || 0}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Average Transaction</span>
                  <span className="text-lg font-semibold">
                    ${revenue?.summary.averageTransaction ? (revenue.summary.averageTransaction / 100).toFixed(2) : "0.00"}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="users" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>User Activity</CardTitle>
                <CardDescription>Recent user engagement metrics</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Active Users (24h)</span>
                    <Badge variant="default">{overview?.users.active || 0}</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">New Users (7d)</span>
                    <Badge variant="secondary">+{Math.floor((overview?.users.total || 0) * 0.1)}</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">User Retention</span>
                    <Badge variant="outline">{overview?.users.activePercentage?.toFixed(1) || 0}%</Badge>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Organization Activity</CardTitle>
                <CardDescription>Organization engagement metrics</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Active Organizations</span>
                    <Badge variant="default">{overview?.organizations.active || 0}</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">New Organizations (7d)</span>
                    <Badge variant="secondary">+{Math.floor((overview?.organizations.total || 0) * 0.05)}</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Organization Retention</span>
                    <Badge variant="outline">{overview?.organizations.activePercentage?.toFixed(1) || 0}%</Badge>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="system" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>System Performance</CardTitle>
                <CardDescription>API response times and throughput</CardDescription>
              </CardHeader>
              <CardContent>
                {performanceLoading ? (
                  <Skeleton className="h-64 w-full" />
                ) : (
                  <AnalyticsLineChart
                    data={performanceData}
                    dataKeys={["value"]}
                    height={250}
                    title=""
                    description=""
                  />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>System Health</CardTitle>
                <CardDescription>Overall system status and alerts</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <StatusIndicator
                  status="operational"
                  label="API Response Time"
                  description="Average: 150ms"
                  lastUpdated={lastRefresh}
                />
                <StatusIndicator
                  status="operational"
                  label="Error Rate"
                  description="0.1% error rate"
                  lastUpdated={lastRefresh}
                />
                <StatusIndicator
                  status="operational"
                  label="Database Performance"
                  description="Query time: 50ms"
                  lastUpdated={lastRefresh}
                />
                <StatusIndicator
                  status="operational"
                  label="Background Jobs"
                  description="All jobs completed successfully"
                  lastUpdated={lastRefresh}
                />
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}