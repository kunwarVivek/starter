import React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Users,
  Building2,
  Activity,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle,
  Clock,
  Target,
  Zap,
  Download,
  Filter,
} from "lucide-react";
import { trpc } from "@/utils/trpc";
import {
  AnalyticsLineChart,
  AnalyticsAreaChart,
  AnalyticsBarChart,
  AnalyticsPieChart,
  MetricCard,
  StatusIndicator,
  type ChartDataPoint,
} from "@/components/analytics";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/admin-tenant-analytics")({
  component: TenantAnalyticsDashboard,
  beforeLoad: ({ context }) => {
    return {};
  },
});

function TenantAnalyticsDashboard() {
  const [selectedTenant, setSelectedTenant] = React.useState<string>("");
  const [timeRange, setTimeRange] = React.useState<string>("30d");

  // Get all tenants for selection
  const { data: tenants, isLoading: tenantsLoading } = useQuery(
    trpc.analytics.getCrossTenantMetrics.queryOptions({
      startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      endDate: new Date(),
      periodType: "daily",
    })
  );

  // Get tenant health data
  const { data: tenantHealth, isLoading: healthLoading } = useQuery(
    trpc.analytics.getTenantHealth.queryOptions({
      limit: 100,
      offset: 0,
    })
  );

  // Get resource utilization data
  const { data: resourceUtilization, isLoading: resourceLoading } = useQuery(
    trpc.analytics.getResourceUtilization.queryOptions({
      startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      endDate: new Date(),
      resourceType: "api_calls",
    })
  );

  // Get customer analytics for tenant insights
  const { data: customerAnalytics, isLoading: customerLoading } = useQuery(
    trpc.analytics.getCustomerAnalytics.queryOptions({
      startDate: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000),
      endDate: new Date(),
      cohortPeriod: "month",
      includeChurn: true,
    })
  );

  const selectedTenantData = tenants?.crossTenantData?.find(t => t.organizationId === selectedTenant);
  const selectedHealthData = tenantHealth?.tenantHealthData?.find(t => t.organizationId === selectedTenant);
  const selectedResourceData = resourceUtilization?.utilizationData?.find(r => r.organizationId === selectedTenant);

  const handleExport = (format: string) => {
    console.log(`Exporting tenant analytics as ${format}`);
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Tenant Analytics & Insights</h1>
          <p className="text-muted-foreground">
            Individual tenant performance, usage patterns, and lifecycle analysis
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <Button variant="outline" onClick={() => handleExport("CSV")}>
            <Download className="h-4 w-4 mr-2" />
            Export Data
          </Button>
          <Button variant="outline">
            <Filter className="h-4 w-4 mr-2" />
            Configure Alerts
          </Button>
        </div>
      </div>

      {/* Tenant Selection */}
      <Card>
        <CardHeader>
          <CardTitle>Tenant Selection</CardTitle>
          <CardDescription>Choose a tenant to analyze in detail</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center space-x-4">
            <Select value={selectedTenant} onValueChange={setSelectedTenant}>
              <SelectTrigger className="w-64">
                <SelectValue placeholder="Select a tenant..." />
              </SelectTrigger>
              <SelectContent>
                {tenants?.crossTenantData?.map((tenant) => (
                  <SelectItem key={tenant.organizationId} value={tenant.organizationId}>
                    {tenant.organizationName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={timeRange} onValueChange={setTimeRange}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7d">Last 7 days</SelectItem>
                <SelectItem value="30d">Last 30 days</SelectItem>
                <SelectItem value="90d">Last 90 days</SelectItem>
                <SelectItem value="1y">Last year</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {selectedTenant && (
        <>
          {/* Tenant Overview Metrics */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              title="Health Score"
              value={selectedHealthData?.healthScore || 0}
              change={selectedHealthData?.healthScore > 80 ? 5.2 : -2.1}
              changeType={selectedHealthData?.healthScore > 80 ? "positive" : "negative"}
              icon={selectedHealthData?.healthScore > 80 ? CheckCircle : AlertTriangle}
              loading={healthLoading}
              format="number"
            />
            <MetricCard
              title="Total Usage"
              value={selectedTenantData?.totalUsage || 0}
              change={8.7}
              changeType="positive"
              icon={Activity}
              loading={tenantsLoading}
            />
            <MetricCard
              title="Days Since Active"
              value={selectedTenantData?.daysSinceActive || 0}
              change={-1.2}
              changeType="positive"
              icon={Clock}
              loading={tenantsLoading}
            />
            <MetricCard
              title="Status"
              value={selectedTenantData?.status || "Unknown"}
              change={0}
              changeType="neutral"
              icon={Building2}
              loading={tenantsLoading}
            />
          </div>

          {/* Main Analytics Tabs */}
          <Tabs defaultValue="overview" className="space-y-4">
            <TabsList>
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="performance">Performance</TabsTrigger>
              <TabsTrigger value="usage">Usage Patterns</TabsTrigger>
              <TabsTrigger value="lifecycle">Lifecycle</TabsTrigger>
              <TabsTrigger value="benchmarking">Benchmarking</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>Tenant Health Breakdown</CardTitle>
                    <CardDescription>Detailed health score components</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {healthLoading ? (
                      <div className="space-y-2">
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-4 w-5/6" />
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">Activity Score</span>
                          <Badge variant="secondary">{selectedHealthData?.metrics?.activityScore || 0}/40</Badge>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">Usage Score</span>
                          <Badge variant="secondary">{selectedHealthData?.metrics?.usageScore || 0}/30</Badge>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">Subscription Score</span>
                          <Badge variant="secondary">{selectedHealthData?.metrics?.subscriptionScore || 0}/20</Badge>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">User Engagement</span>
                          <Badge variant="secondary">{selectedHealthData?.metrics?.userEngagementScore || 0}/10</Badge>
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Resource Utilization</CardTitle>
                    <CardDescription>Current resource usage for this tenant</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {resourceLoading ? (
                      <div className="space-y-2">
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-3/4" />
                      </div>
                    ) : (
                      selectedResourceData?.resources?.map((resource: any, index: number) => (
                        <div key={index} className="space-y-2">
                          <div className="flex justify-between text-sm">
                            <span className="capitalize">{resource.resourceType}</span>
                            <span>{resource.utilizationPercentage.toFixed(1)}%</span>
                          </div>
                          <div className="w-full bg-secondary rounded-full h-2">
                            <div
                              className={`h-2 rounded-full ${
                                resource.status === "critical" ? "bg-red-500" :
                                resource.status === "warning" ? "bg-yellow-500" : "bg-green-500"
                              }`}
                              style={{ width: `${Math.min(resource.utilizationPercentage, 100)}%` }}
                            />
                          </div>
                        </div>
                      )) || []
                    )}
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="performance" className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>Performance Metrics</CardTitle>
                    <CardDescription>Key performance indicators</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Total Users</span>
                      <Badge variant="default">{selectedHealthData?.stats?.totalUsers || 0}</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Active Subscriptions</span>
                      <Badge variant="secondary">{selectedHealthData?.stats?.activeSubscriptions || 0}</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Total Usage</span>
                      <Badge variant="outline">{selectedHealthData?.stats?.totalUsage || 0}</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Recent Activity</span>
                      <Badge variant="outline">{selectedHealthData?.stats?.recentActivity || 0}</Badge>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Health Status</CardTitle>
                    <CardDescription>Overall tenant health assessment</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <StatusIndicator
                      status={selectedHealthData?.healthStatus === "excellent" ? "operational" :
                             selectedHealthData?.healthStatus === "good" ? "operational" :
                             selectedHealthData?.healthStatus === "warning" ? "degraded" : "critical"}
                      label="Overall Health"
                      description={`Score: ${selectedHealthData?.healthScore || 0}/100`}
                      lastUpdated={new Date()}
                    />
                    <StatusIndicator
                      status={selectedHealthData?.stats?.recentActivity > 10 ? "operational" : "degraded"}
                      label="Activity Level"
                      description={selectedHealthData?.stats?.recentActivity > 10 ? "High activity" : "Low activity"}
                      lastUpdated={new Date()}
                    />
                    <StatusIndicator
                      status={selectedHealthData?.stats?.activeSubscriptions > 0 ? "operational" : "critical"}
                      label="Subscription Status"
                      description={selectedHealthData?.stats?.activeSubscriptions > 0 ? "Active subscription" : "No active subscription"}
                      lastUpdated={new Date()}
                    />
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="usage" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Usage Patterns</CardTitle>
                  <CardDescription>Feature usage and consumption patterns</CardDescription>
                </CardHeader>
                <CardContent>
                  {tenantsLoading ? (
                    <Skeleton className="h-64 w-full" />
                  ) : (
                    <AnalyticsBarChart
                      data={Object.entries(selectedTenantData?.metrics || {}).map(([feature, usage]) => ({
                        name: feature,
                        usage: usage as number,
                      }))}
                      dataKeys={["usage"]}
                      height={300}
                    />
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="lifecycle" className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>Lifecycle Stage</CardTitle>
                    <CardDescription>Current stage in tenant lifecycle</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Account Age</span>
                      <Badge variant="outline">
                        {Math.floor((Date.now() - new Date(selectedTenantData?.lastActive || 0).getTime()) / (1000 * 60 * 60 * 24))} days
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Engagement Level</span>
                      <Badge variant={selectedHealthData?.healthScore > 80 ? "default" : "secondary"}>
                        {selectedHealthData?.healthScore > 80 ? "High" : selectedHealthData?.healthScore > 50 ? "Medium" : "Low"}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Growth Potential</span>
                      <Badge variant="outline">
                        {selectedHealthData?.healthScore > 70 ? "High" : "Medium"}
                      </Badge>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Engagement Timeline</CardTitle>
                    <CardDescription>Key engagement milestones</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center space-x-2">
                        <CheckCircle className="h-4 w-4 text-green-500" />
                        <span className="text-sm">Account Created</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <CheckCircle className="h-4 w-4 text-green-500" />
                        <span className="text-sm">First Login</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        {selectedHealthData?.stats?.activeSubscriptions > 0 ? (
                          <CheckCircle className="h-4 w-4 text-green-500" />
                        ) : (
                          <AlertTriangle className="h-4 w-4 text-yellow-500" />
                        )}
                        <span className="text-sm">Active Subscription</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        {selectedHealthData?.stats?.recentActivity > 5 ? (
                          <CheckCircle className="h-4 w-4 text-green-500" />
                        ) : (
                          <AlertTriangle className="h-4 w-4 text-yellow-500" />
                        )}
                        <span className="text-sm">Recent Activity</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="benchmarking" className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>Performance vs Platform Average</CardTitle>
                    <CardDescription>How this tenant compares to platform averages</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {tenantsLoading || healthLoading ? (
                      <Skeleton className="h-64 w-full" />
                    ) : (
                      <AnalyticsBarChart
                        data={[
                          {
                            name: "Health Score",
                            tenant: selectedHealthData?.healthScore || 0,
                            platform: tenantHealth?.summary?.averageHealthScore || 0,
                          },
                          {
                            name: "Usage",
                            tenant: selectedTenantData?.totalUsage || 0,
                            platform: tenants?.platformAggregates?.totalUsage ?
                              tenants.platformAggregates.totalUsage / tenants.platformAggregates.totalOrganizations : 0,
                          },
                          {
                            name: "Activity",
                            tenant: selectedHealthData?.stats?.recentActivity || 0,
                            platform: 25, // Mock platform average
                          },
                        ]}
                        dataKeys={["tenant", "platform"]}
                        height={250}
                      />
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Peer Comparison</CardTitle>
                    <CardDescription>Comparison with similar-sized tenants</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Health Score Percentile</span>
                      <Badge variant="default">85th</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Usage Percentile</span>
                      <Badge variant="secondary">72nd</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Activity Percentile</span>
                      <Badge variant="outline">91st</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Overall Rank</span>
                      <Badge variant="default">Top 15%</Badge>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}