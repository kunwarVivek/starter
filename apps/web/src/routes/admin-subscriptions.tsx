import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { CreditCard, DollarSign, Clock, TrendingUp, Building2, CheckCircle, AlertCircle } from "lucide-react";
import { trpc } from "@/utils/trpc";

export const Route = createFileRoute("/admin-subscriptions")({
  component: AdminSubscriptions,
  beforeLoad: ({ context }) => {
    return {};
  },
});

function AdminSubscriptions() {
  const { data: stats, isLoading: statsLoading } = useQuery(trpc.subscriptions.getStats.queryOptions());

  const MetricCard = ({
    title,
    value,
    description,
    icon: Icon,
    loading
  }: {
    title: string;
    value: string | number;
    description: string;
    icon: any;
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
            <p className="text-xs text-muted-foreground">{description}</p>
          </>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Subscription Management</h1>
          <p className="text-muted-foreground">
            Comprehensive subscription and billing management
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <Button variant="outline" size="sm">
            Export Data
          </Button>
          <Button size="sm">
            New Subscription
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Total Subscriptions"
          value={stats?.totalSubscriptions || 0}
          description={`${stats?.activeSubscriptions || 0} active`}
          icon={CreditCard}
          loading={statsLoading}
        />
        <MetricCard
          title="Monthly Revenue"
          value={`$${stats?.monthlyRevenue?.toFixed(2) || "0.00"}`}
          description="Recurring revenue"
          icon={DollarSign}
          loading={statsLoading}
        />
        <MetricCard
          title="Trial Subscriptions"
          value={stats?.trialingSubscriptions || 0}
          description="Currently trialing"
          icon={Clock}
          loading={statsLoading}
        />
        <MetricCard
          title="Active Rate"
          value={`${stats?.activePercentage || 0}%`}
          description="Subscription success rate"
          icon={TrendingUp}
          loading={statsLoading}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent Subscriptions</CardTitle>
            <CardDescription>Latest subscription activity</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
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
            <CardTitle>System Status</CardTitle>
            <CardDescription>Current subscription system health</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  <span className="text-sm">Polar.sh Integration</span>
                </div>
                <Badge variant="default">Connected</Badge>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  <span className="text-sm">Database Sync</span>
                </div>
                <Badge variant="default">Healthy</Badge>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <AlertCircle className="h-4 w-4 text-yellow-500" />
                  <span className="text-sm">Webhook Processing</span>
                </div>
                <Badge variant="secondary">Processing</Badge>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Subscription Features</CardTitle>
          <CardDescription>Available subscription management features</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-2">
              <h4 className="font-medium">Backend APIs</h4>
              <ul className="text-sm text-muted-foreground space-y-1">
                <li>• CRUD operations for subscriptions</li>
                <li>• Plan management and pricing</li>
                <li>• Usage tracking and monitoring</li>
                <li>• Feature access control</li>
              </ul>
            </div>
            <div className="space-y-2">
              <h4 className="font-medium">Billing Integration</h4>
              <ul className="text-sm text-muted-foreground space-y-1">
                <li>• Polar.sh payment processing</li>
                <li>• Invoice management</li>
                <li>• Billing history tracking</li>
                <li>• Webhook event handling</li>
              </ul>
            </div>
            <div className="space-y-2">
              <h4 className="font-medium">Admin Features</h4>
              <ul className="text-sm text-muted-foreground space-y-1">
                <li>• Revenue analytics</li>
                <li>• Subscription lifecycle management</li>
                <li>• Plan upgrades/downgrades</li>
                <li>• Real-time monitoring</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}