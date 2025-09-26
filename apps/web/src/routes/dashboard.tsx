import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Users,
  Building2,
  Activity,
  TrendingUp,
  TrendingDown,
  Clock,
  CheckCircle,
  AlertCircle,
  Plus,
  Settings,
  Bell,
  Mail,
  Calendar,
  FileText,
  BarChart3,
  Shield,
  Zap,
} from "lucide-react";
import { trpc } from "@/utils/trpc";
import { TeamDashboard } from "@/components/teams/TeamDashboard";

export const Route = createFileRoute("/dashboard")({
  component: EnterpriseDashboard,
});

function EnterpriseDashboard() {
  const { data: organization, isLoading: orgLoading } = useQuery(
    trpc.organizations.getById.queryOptions({ id: "current" }) // This would need to get current org from context
  );

  const { data: orgStats, isLoading: orgStatsLoading } = useQuery(
    trpc.organizations.getStats.queryOptions()
  );

  // Mock data for team stats - this would come from a proper endpoint
  const teamStats = {
    activeUsers: 12,
    totalUsers: 15,
    userGrowth: 8,
    activeTeams: 3,
    totalTeams: 4,
    teamGrowth: 12,
    apiCalls: 1247,
    apiGrowth: 15,
    storageUsed: 45,
    storageLimit: 100,
  };

  // Mock data for activity - this would come from a proper endpoint
  const activityData = {
    activities: [
      {
        type: "user_joined",
        description: "Sarah Johnson joined the Engineering team",
        user: "John Doe",
        timestamp: "2 hours ago",
        priority: "medium"
      },
      {
        type: "team_created",
        description: "New Marketing team was created",
        user: "Jane Smith",
        timestamp: "4 hours ago",
        priority: "low"
      },
      {
        type: "settings_updated",
        description: "Organization settings were updated",
        user: "Admin User",
        timestamp: "1 day ago",
        priority: "low"
      },
      {
        type: "login",
        description: "Security: Multiple failed login attempts detected",
        user: "System",
        timestamp: "2 days ago",
        priority: "high"
      }
    ]
  };

  const MetricCard = ({
    title,
    value,
    description,
    icon: Icon,
    trend,
    loading,
    color = "default"
  }: {
    title: string;
    value: string | number;
    description: string;
    icon: any;
    trend?: { value: number; label: string };
    loading?: boolean;
    color?: "default" | "success" | "warning" | "destructive";
  }) => (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className={`h-4 w-4 ${
          color === "success" ? "text-green-500" :
          color === "warning" ? "text-yellow-500" :
          color === "destructive" ? "text-red-500" :
          "text-muted-foreground"
        }`} />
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
                    ? 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400'
                    : 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-400'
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

  const ActivityItem = ({ activity }: { activity: any }) => (
    <div className="flex items-center space-x-4 p-4 rounded-lg border">
      <div className={`p-2 rounded-full ${
        activity.type === "user_joined" ? "bg-green-100 text-green-600" :
        activity.type === "team_created" ? "bg-blue-100 text-blue-600" :
        activity.type === "settings_updated" ? "bg-yellow-100 text-yellow-600" :
        "bg-gray-100 text-gray-600"
      }`}>
        {activity.type === "user_joined" && <Users className="h-4 w-4" />}
        {activity.type === "team_created" && <Building2 className="h-4 w-4" />}
        {activity.type === "settings_updated" && <Settings className="h-4 w-4" />}
        {activity.type === "login" && <Shield className="h-4 w-4" />}
      </div>
      <div className="flex-1 space-y-1">
        <p className="text-sm font-medium">{activity.description}</p>
        <div className="flex items-center space-x-2 text-xs text-muted-foreground">
          <span>{activity.user}</span>
          <span>•</span>
          <span>{activity.timestamp}</span>
        </div>
      </div>
      <Badge variant={activity.priority === "high" ? "destructive" : "secondary"}>
        {activity.priority}
      </Badge>
    </div>
  );

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            {orgLoading ? <Skeleton className="h-8 w-48" /> : `${organization?.name} Dashboard`}
          </h1>
          <p className="text-muted-foreground">
            {orgLoading ? <Skeleton className="h-4 w-64" /> : "Organization overview and team management"}
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <Button variant="outline" size="sm">
            <Bell className="h-4 w-4 mr-2" />
            Notifications
          </Button>
          <Button variant="outline" size="sm">
            <Settings className="h-4 w-4 mr-2" />
            Settings
          </Button>
          <Button size="sm">
            <Plus className="h-4 w-4 mr-2" />
            Invite Team
          </Button>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Active Users"
          value={teamStats?.activeUsers || 0}
          description={`${teamStats?.totalUsers || 0} total users`}
          icon={Users}
          trend={{
            value: teamStats?.userGrowth || 0,
            label: "this month"
          }}
          loading={orgStatsLoading}
          color="success"
        />
        <MetricCard
          title="Active Teams"
          value={teamStats?.activeTeams || 0}
          description={`${teamStats?.totalTeams || 0} total teams`}
          icon={Building2}
          trend={{
            value: teamStats?.teamGrowth || 0,
            label: "this month"
          }}
          loading={orgStatsLoading}
          color="default"
        />
        <MetricCard
          title="API Usage"
          value={`${teamStats?.apiCalls || 0}`}
          description="This month"
          icon={Activity}
          trend={{
            value: teamStats?.apiGrowth || 0,
            label: "vs last month"
          }}
          loading={orgStatsLoading}
          color="default"
        />
        <MetricCard
          title="Storage Used"
          value={`${teamStats?.storageUsed || 0}GB`}
          description={`of ${teamStats?.storageLimit || 100}GB`}
          icon={BarChart3}
          loading={orgStatsLoading}
          color={teamStats?.storageUsed && teamStats?.storageLimit && teamStats.storageUsed > teamStats.storageLimit * 0.8 ? "warning" : "default"}
        />
      </div>

      {/* Main Content */}
      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="teams">Teams</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
            {/* Recent Activity */}
            <Card className="col-span-4">
              <CardHeader>
                <CardTitle>Recent Activity</CardTitle>
                <CardDescription>Latest updates from your organization</CardDescription>
              </CardHeader>
              <CardContent>
                {false ? (
                  <div className="space-y-4">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="flex items-center space-x-4 p-4 rounded-lg border">
                        <Skeleton className="h-10 w-10 rounded-full" />
                        <div className="flex-1 space-y-2">
                          <Skeleton className="h-4 w-48" />
                          <Skeleton className="h-3 w-32" />
                        </div>
                        <Skeleton className="h-6 w-16" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {activityData?.activities?.map((activity, index) => (
                      <ActivityItem key={index} activity={activity} />
                    )) || (
                      <div className="text-center py-8 text-muted-foreground">
                        <Activity className="h-8 w-8 mx-auto mb-2" />
                        <p>No recent activity</p>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Quick Actions & Status */}
            <div className="col-span-3 space-y-4">
              {/* System Status */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Shield className="h-5 w-5" />
                    <span>System Status</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="h-4 w-4 text-green-500" />
                      <span className="text-sm">API Services</span>
                    </div>
                    <Badge variant="secondary" className="bg-green-100 text-green-800">
                      Operational
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="h-4 w-4 text-green-500" />
                      <span className="text-sm">Database</span>
                    </div>
                    <Badge variant="secondary" className="bg-green-100 text-green-800">
                      Healthy
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <AlertCircle className="h-4 w-4 text-yellow-500" />
                      <span className="text-sm">Background Jobs</span>
                    </div>
                    <Badge variant="secondary" className="bg-yellow-100 text-yellow-800">
                      Processing
                    </Badge>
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

              {/* Quick Actions */}
              <Card>
                <CardHeader>
                  <CardTitle>Quick Actions</CardTitle>
                  <CardDescription>Common tasks and shortcuts</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Button variant="outline" className="w-full justify-start">
                    <Users className="h-4 w-4 mr-2" />
                    Invite Team Members
                  </Button>
                  <Button variant="outline" className="w-full justify-start">
                    <Settings className="h-4 w-4 mr-2" />
                    Organization Settings
                  </Button>
                  <Button variant="outline" className="w-full justify-start">
                    <FileText className="h-4 w-4 mr-2" />
                    Export Data
                  </Button>
                  <Button variant="outline" className="w-full justify-start">
                    <BarChart3 className="h-4 w-4 mr-2" />
                    View Analytics
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="teams" className="space-y-4">
          <TeamDashboard organizationId="default-org" />
        </TabsContent>

        <TabsContent value="activity" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Activity Log</CardTitle>
              <CardDescription>Detailed activity history</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-center py-8 text-muted-foreground">
                <Activity className="h-8 w-8 mx-auto mb-2" />
                <p>Activity log viewer will be implemented here</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analytics" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Analytics Dashboard</CardTitle>
              <CardDescription>Usage metrics and insights</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-center py-8 text-muted-foreground">
                <BarChart3 className="h-8 w-8 mx-auto mb-2" />
                <p>Analytics dashboard will be implemented here</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
