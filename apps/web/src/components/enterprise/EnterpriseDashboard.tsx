"use client";

import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Shield,
  Users,
  Settings,
  BarChart3,
  Key,
  AlertTriangle,
  CheckCircle,
  Clock,
  TrendingUp,
  Activity,
  Database,
  Lock,
  Globe,
  Zap,
} from "lucide-react";

interface EnterpriseDashboardProps {
  organizationId: string;
}

export function EnterpriseDashboard({ organizationId }: EnterpriseDashboardProps) {
  const [activeTab, setActiveTab] = useState("overview");
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");

  // Mock data - in real app, this would come from tRPC queries
  const mockData = {
    organization: {
      name: "Acme Corporation",
      tier: "enterprise",
      status: "active",
      users: 245,
      teams: 18,
      quota: {
        maxUsers: 300,
        maxTeams: 25,
        maxStorage: 1000000000, // 1GB
        maxApiCalls: 1000000,
      },
      currentUsage: {
        users: 245,
        teams: 18,
        storage: 450000000, // 450MB
        apiCalls: 125000,
      },
    },
    ssoConfigs: [
      {
        id: "1",
        provider: "GOOGLE",
        name: "Google Workspace",
        enabled: true,
        status: "ENABLED",
        lastSyncAt: new Date("2024-01-15T10:30:00Z"),
        userCount: 180,
      },
      {
        id: "2",
        provider: "MICROSOFT",
        name: "Azure AD",
        enabled: false,
        status: "DISABLED",
        lastSyncAt: null,
        userCount: 0,
      },
    ],
    teamTemplates: [
      {
        id: "1",
        name: "Engineering Team",
        category: "DEPARTMENT",
        usageCount: 12,
        description: "Standard engineering team setup with roles and permissions",
      },
      {
        id: "2",
        name: "Project Alpha",
        category: "PROJECT",
        usageCount: 3,
        description: "Project-specific team template",
      },
    ],
    recentActivity: [
      {
        id: "1",
        type: "sso_login",
        description: "User john.doe@acme.com logged in via Google SSO",
        timestamp: new Date("2024-01-15T14:30:00Z"),
        status: "success",
      },
      {
        id: "2",
        type: "team_created",
        description: "New team 'Marketing Q1' created from template",
        timestamp: new Date("2024-01-15T13:15:00Z"),
        status: "success",
      },
      {
        id: "3",
        type: "quota_warning",
        description: "API calls quota at 85% (850,000/1,000,000)",
        timestamp: new Date("2024-01-15T12:00:00Z"),
        status: "warning",
      },
    ],
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "ENABLED":
      case "success":
        return "bg-green-500";
      case "DISABLED":
        return "bg-gray-500";
      case "warning":
        return "bg-yellow-500";
      case "ERROR":
        return "bg-red-500";
      default:
        return "bg-gray-500";
    }
  };

  const getProviderIcon = (provider: string) => {
    switch (provider) {
      case "GOOGLE":
        return <Globe className="h-4 w-4" />;
      case "MICROSOFT":
        return <Lock className="h-4 w-4" />;
      default:
        return <Key className="h-4 w-4" />;
    }
  };

  const getUsagePercentage = (current: number, max: number) => {
    return Math.min((current / max) * 100, 100);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Enterprise Dashboard</h1>
          <p className="text-muted-foreground">
            Manage your organization's enterprise features and settings
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <Badge variant="secondary" className="px-3 py-1">
            {mockData.organization.tier} Plan
          </Badge>
          <Button>
            <Settings className="h-4 w-4 mr-2" />
            Settings
          </Button>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Users</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{mockData.organization.users}</div>
            <p className="text-xs text-muted-foreground">
              {mockData.organization.quota.maxUsers - mockData.organization.users} remaining
            </p>
            <Progress
              value={getUsagePercentage(mockData.organization.users, mockData.organization.quota.maxUsers)}
              className="mt-2"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Teams</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{mockData.organization.teams}</div>
            <p className="text-xs text-muted-foreground">
              {mockData.organization.quota.maxTeams - mockData.organization.teams} remaining
            </p>
            <Progress
              value={getUsagePercentage(mockData.organization.teams, mockData.organization.quota.maxTeams)}
              className="mt-2"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Storage Used</CardTitle>
            <Database className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {Math.round(mockData.organization.currentUsage.storage / 1000000)}MB
            </div>
            <p className="text-xs text-muted-foreground">
              {Math.round((mockData.organization.quota.maxStorage - mockData.organization.currentUsage.storage) / 1000000)}MB remaining
            </p>
            <Progress
              value={getUsagePercentage(mockData.organization.currentUsage.storage, mockData.organization.quota.maxStorage)}
              className="mt-2"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">API Calls</CardTitle>
            <Zap className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {mockData.organization.currentUsage.apiCalls.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">
              {mockData.organization.quota.maxApiCalls - mockData.organization.currentUsage.apiCalls} remaining
            </p>
            <Progress
              value={getUsagePercentage(mockData.organization.currentUsage.apiCalls, mockData.organization.quota.maxApiCalls)}
              className="mt-2"
            />
          </CardContent>
        </Card>
      </div>

      {/* Main Content Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="sso">SSO & Security</TabsTrigger>
          <TabsTrigger value="teams">Team Templates</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>SSO Configurations</CardTitle>
                <CardDescription>Manage single sign-on providers</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {mockData.ssoConfigs.map((config) => (
                  <div key={config.id} className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      {getProviderIcon(config.provider)}
                      <div>
                        <p className="text-sm font-medium">{config.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {config.userCount} users • {config.status}
                        </p>
                      </div>
                    </div>
                    <Badge variant={config.enabled ? "default" : "secondary"}>
                      {config.enabled ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                ))}
                <Button variant="outline" className="w-full">
                  <Key className="h-4 w-4 mr-2" />
                  Configure SSO
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Recent Activity</CardTitle>
                <CardDescription>Latest enterprise management activities</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {mockData.recentActivity.map((activity) => (
                  <div key={activity.id} className="flex items-start space-x-3">
                    <div className={`w-2 h-2 rounded-full mt-2 ${getStatusColor(activity.status)}`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm">{activity.description}</p>
                      <p className="text-xs text-muted-foreground">
                        {activity.timestamp.toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="sso" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Single Sign-On Configuration</CardTitle>
              <CardDescription>Manage authentication providers for your organization</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Provider</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Users</TableHead>
                    <TableHead>Last Sync</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mockData.ssoConfigs.map((config) => (
                    <TableRow key={config.id}>
                      <TableCell className="flex items-center space-x-2">
                        {getProviderIcon(config.provider)}
                        <span>{config.name}</span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={config.enabled ? "default" : "secondary"}>
                          {config.status}
                        </Badge>
                      </TableCell>
                      <TableCell>{config.userCount}</TableCell>
                      <TableCell>
                        {config.lastSyncAt ? config.lastSyncAt.toLocaleString() : "Never"}
                      </TableCell>
                      <TableCell>
                        <Button variant="outline" size="sm">
                          Configure
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Button className="w-full">
                <Shield className="h-4 w-4 mr-2" />
                Add SSO Provider
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="teams" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Team Templates</CardTitle>
              <CardDescription>Create and manage team templates for automated provisioning</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Usage</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mockData.teamTemplates.map((template) => (
                    <TableRow key={template.id}>
                      <TableCell className="font-medium">{template.name}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{template.category}</Badge>
                      </TableCell>
                      <TableCell>{template.usageCount} teams</TableCell>
                      <TableCell className="max-w-xs truncate">{template.description}</TableCell>
                      <TableCell>
                        <Button variant="outline" size="sm">
                          Use Template
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Button className="w-full">
                <Users className="h-4 w-4 mr-2" />
                Create Team Template
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analytics" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Usage Analytics</CardTitle>
              <CardDescription>Monitor your organization's resource usage</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>Time Period</Label>
                  <Select defaultValue="30d">
                    <SelectTrigger>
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
                <div className="space-y-2">
                  <Label>Metric Type</Label>
                  <Select defaultValue="all">
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Metrics</SelectItem>
                      <SelectItem value="users">Users</SelectItem>
                      <SelectItem value="teams">Teams</SelectItem>
                      <SelectItem value="api">API Calls</SelectItem>
                      <SelectItem value="storage">Storage</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button className="w-full">
                <BarChart3 className="h-4 w-4 mr-2" />
                Generate Report
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settings" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Organization Settings</CardTitle>
              <CardDescription>Configure enterprise-specific settings and policies</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="maxUsers">Maximum Users</Label>
                  <Input
                    id="maxUsers"
                    type="number"
                    defaultValue={mockData.organization.quota.maxUsers}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="maxTeams">Maximum Teams</Label>
                  <Input
                    id="maxTeams"
                    type="number"
                    defaultValue={mockData.organization.quota.maxTeams}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="maxStorage">Storage Limit (MB)</Label>
                  <Input
                    id="maxStorage"
                    type="number"
                    defaultValue={Math.round(mockData.organization.quota.maxStorage / 1000000)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="maxApiCalls">API Call Limit</Label>
                  <Input
                    id="maxApiCalls"
                    type="number"
                    defaultValue={mockData.organization.quota.maxApiCalls}
                  />
                </div>
              </div>
              <Button className="w-full">
                <Settings className="h-4 w-4 mr-2" />
                Save Settings
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}