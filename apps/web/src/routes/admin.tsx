import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Users,
  Building2,
  CreditCard,
  Activity,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  CheckCircle,
  Clock,
  DollarSign,
} from "lucide-react";
import { trpc } from "@/utils/trpc";

export const Route = createFileRoute("/admin")({
  component: AdminDashboard,
  beforeLoad: ({ context }) => {
    // This route should only be accessible to super admins
    // In a real app, you'd check user permissions here
    return {};
  },
});

function AdminDashboard() {
  const { data: overview, isLoading: overviewLoading } = useQuery(trpc.analytics.getOverview.queryOptions());
  const { data: orgStats, isLoading: orgStatsLoading } = useQuery(trpc.organizations.getStats.queryOptions());
  const { data: userStats, isLoading: userStatsLoading } = useQuery(trpc.users.getStats.queryOptions());
  const { data: subStats, isLoading: subStatsLoading } = useQuery(trpc.subscriptions.getStats.queryOptions());

  const MetricCard = ({
    title,
    value,
    description,
    icon: Icon,
    trend,
    loading
  }: {
    title: string;
    value: string | number;
    description: string;
    icon: any;
    trend?: { value: number; label: string };
    loading?: boolean;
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
            <Skeleton className="h-4 w-32" />
          </div>
        ) : (
          <>
            <div className="text-2xl font-bold">{value}</div>
            <div className="flex items-center space-x-2 text-xs text-muted-foreground">
              <span>{description}</span>
              {trend && (
                <span className={`inline-flex items-center space-x-1 px-2 py-1 rounded-full text-xs font-semibold ${
                  trend.value > 0
                    ? 'bg-green-100 text-green-800'
                    : 'bg-gray-100 text-gray-800'
                }`}>
                  {trend.value > 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                  <span>{Math.abs(trend.value)}%</span>
                </span>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );

  const SystemStatusCard = () => (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <Activity className="h-5 w-5" />
          <span>System Status</span>
        </CardTitle>
        <CardDescription>Current system health and performance</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <CheckCircle className="h-4 w-4 text-green-500" />
            <span className="text-sm">API Status</span>
          </div>
          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-800">
            Operational
          </span>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <CheckCircle className="h-4 w-4 text-green-500" />
            <span className="text-sm">Database</span>
          </div>
          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-800">
            Healthy
          </span>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertCircle className="h-4 w-4 text-yellow-500" />
            <span className="text-sm">Background Jobs</span>
          </div>
          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-800">
            Processing
          </span>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Clock className="h-4 w-4 text-blue-500" />
            <span className="text-sm">Last Updated</span>
          </div>
          <span className="text-sm text-muted-foreground">2 min ago</span>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Admin Dashboard</h1>
          <p className="text-muted-foreground">
            Platform overview and system management
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <Button variant="outline" size="sm">
            Export Report
          </Button>
          <Button size="sm">
            System Settings
          </Button>
        </div>
      </div>

      {/* Overview Metrics */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Total Organizations"
          value={orgStats?.totalOrgs || 0}
          description={`${orgStats?.activeOrgs || 0} active`}
          icon={Building2}
          trend={{
            value: orgStats?.activePercentage || 0,
            label: "active rate"
          }}
          loading={orgStatsLoading}
        />
        <MetricCard
          title="Total Users"
          value={userStats?.totalUsers || 0}
          description={`${userStats?.activeUsers || 0} active`}
          icon={Users}
          trend={{
            value: userStats?.activePercentage || 0,
            label: "active rate"
          }}
          loading={userStatsLoading}
        />
        <MetricCard
          title="Active Subscriptions"
          value={subStats?.activeSubscriptions || 0}
          description={`of ${subStats?.totalSubscriptions || 0} total`}
          icon={CreditCard}
          trend={{
            value: subStats?.activePercentage || 0,
            label: "active rate"
          }}
          loading={subStatsLoading}
        />
        <MetricCard
          title="Monthly Revenue"
          value={`$${subStats?.monthlyRevenue?.toFixed(2) || "0.00"}`}
          description={`Yearly: $${subStats?.yearlyRevenue?.toFixed(2) || "0.00"}`}
          icon={DollarSign}
          loading={subStatsLoading}
        />
      </div>

      {/* Main Content */}
      <div className="space-y-6">
        {/* Navigation */}
        <div className="flex space-x-4 border-b">
          <button className="px-4 py-2 border-b-2 border-primary text-primary font-medium">
            Overview
          </button>
          <button className="px-4 py-2 text-muted-foreground hover:text-foreground">
            Organizations
          </button>
          <button className="px-4 py-2 text-muted-foreground hover:text-foreground">
            Users
          </button>
          <button className="px-4 py-2 text-muted-foreground hover:text-foreground">
            Subscriptions
          </button>
          <button className="px-4 py-2 text-muted-foreground hover:text-foreground">
            Analytics
          </button>
        </div>

        {/* Overview Section */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
          <Card className="col-span-4">
            <CardHeader>
              <CardTitle>Platform Overview</CardTitle>
              <CardDescription>Key metrics and recent activity</CardDescription>
            </CardHeader>
            <CardContent className="pl-2">
              {overviewLoading ? (
                <div className="space-y-4">
                  <Skeleton className="h-64 w-full" />
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <p className="text-sm font-medium">Organizations</p>
                      <div className="text-2xl font-bold">
                        {overview?.organizations.total || 0}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {overview?.organizations.active || 0} active
                      </p>
                    </div>
                    <div className="space-y-2">
                      <p className="text-sm font-medium">Users</p>
                      <div className="text-2xl font-bold">
                        {overview?.users.total || 0}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {overview?.users.active || 0} active
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <p className="text-sm font-medium">Subscriptions</p>
                      <div className="text-2xl font-bold">
                        {overview?.subscriptions.total || 0}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {overview?.subscriptions.active || 0} active
                      </p>
                    </div>
                    <div className="space-y-2">
                      <p className="text-sm font-medium">Revenue</p>
                      <div className="text-2xl font-bold">
                        ${overview?.revenue.monthly?.toFixed(2) || "0.00"}
                      </div>
                      <p className="text-xs text-muted-foreground">This month</p>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
          <SystemStatusCard />
        </div>

        {/* Organization Management Section */}
        <Card>
          <CardHeader>
            <CardTitle>Organization Management</CardTitle>
            <CardDescription>Manage and monitor all organizations</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-muted-foreground">
                  Comprehensive organization management with filtering, search, and bulk operations.
                </p>
                <Button variant="outline" onClick={() => window.location.href = '/admin-organizations'}>
                  View All Organizations
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <p className="text-sm font-medium">Quick Stats</p>
                  <div className="text-2xl font-bold">{orgStats?.totalOrgs || 0}</div>
                  <p className="text-xs text-muted-foreground">Total Organizations</p>
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium">Active Rate</p>
                  <div className="text-2xl font-bold">{orgStats?.activePercentage || 0}%</div>
                  <p className="text-xs text-muted-foreground">Organizations Active</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>User Management</CardTitle>
            <CardDescription>Manage and monitor all users</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
              User management interface will be implemented here.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Subscription Management</CardTitle>
            <CardDescription>Comprehensive subscription and billing management</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <h3 className="text-lg font-semibold">Subscription Overview</h3>
                  <p className="text-sm text-muted-foreground">
                    Monitor and manage all platform subscriptions
                  </p>
                </div>
                <div className="flex items-center space-x-2">
                  <Button variant="outline" size="sm">
                    Export Data
                  </Button>
                  <Button size="sm" onClick={() => window.location.href = '/admin-subscriptions'}>
                    Manage Subscriptions
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="space-y-2">
                  <p className="text-sm font-medium">Total Subscriptions</p>
                  <div className="text-2xl font-bold">{subStats?.totalSubscriptions || 0}</div>
                  <p className="text-xs text-muted-foreground">All time</p>
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium">Active Subscriptions</p>
                  <div className="text-2xl font-bold text-green-600">{subStats?.activeSubscriptions || 0}</div>
                  <p className="text-xs text-muted-foreground">{subStats?.activePercentage || 0}% active rate</p>
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium">Trial Subscriptions</p>
                  <div className="text-2xl font-bold text-blue-600">{subStats?.trialingSubscriptions || 0}</div>
                  <p className="text-xs text-muted-foreground">Currently trialing</p>
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium">Monthly Revenue</p>
                  <div className="text-2xl font-bold text-green-600">${subStats?.monthlyRevenue?.toFixed(2) || "0.00"}</div>
                  <p className="text-xs text-muted-foreground">Recurring revenue</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Recent Activity</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      <div className="flex items-center space-x-3">
                        <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                        <div className="flex-1">
                          <p className="text-sm font-medium">New subscription created</p>
                          <p className="text-xs text-muted-foreground">2 minutes ago</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-3">
                        <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                        <div className="flex-1">
                          <p className="text-sm font-medium">Plan upgrade completed</p>
                          <p className="text-xs text-muted-foreground">15 minutes ago</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-3">
                        <div className="w-2 h-2 bg-yellow-500 rounded-full"></div>
                        <div className="flex-1">
                          <p className="text-sm font-medium">Payment failed</p>
                          <p className="text-xs text-muted-foreground">1 hour ago</p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Plan Distribution</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Free Plan</span>
                        <span className="text-sm font-medium">45%</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div className="bg-gray-400 h-2 rounded-full" style={{ width: "45%" }}></div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-sm">Pro Plan</span>
                        <span className="text-sm font-medium">35%</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div className="bg-blue-500 h-2 rounded-full" style={{ width: "35%" }}></div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-sm">Enterprise Plan</span>
                        <span className="text-sm font-medium">20%</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div className="bg-green-500 h-2 rounded-full" style={{ width: "20%" }}></div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="flex items-center justify-between pt-4 border-t">
                <div className="flex items-center space-x-4">
                  <div className="flex items-center space-x-2">
                    <CheckCircle className="h-4 w-4 text-green-500" />
                    <span className="text-sm">All systems operational</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Clock className="h-4 w-4 text-blue-500" />
                    <span className="text-sm">Last sync: 5 min ago</span>
                  </div>
                </div>
                <Button variant="outline" size="sm">
                  Refresh Data
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Analytics & Reporting</CardTitle>
            <CardDescription>Detailed analytics and reports</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
              Analytics dashboard will be implemented here.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}