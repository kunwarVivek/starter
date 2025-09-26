"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { trpc } from "@/utils/trpc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertTriangle, CheckCircle, Clock, FileText, Shield, TrendingUp } from "lucide-react";
import { format } from "date-fns";

export function ComplianceDashboard() {
  const [selectedPeriod, setSelectedPeriod] = useState<"7d" | "30d" | "90d">("30d");

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["auditStats", selectedPeriod],
    queryFn: () => trpc.audit.getAuditStats.query({
      startDate: new Date(Date.now() - (selectedPeriod === "7d" ? 7 : selectedPeriod === "30d" ? 30 : 90) * 24 * 60 * 60 * 1000),
      endDate: new Date(),
    }),
    refetchInterval: 60000, // Refresh every minute
  });

  const { data: complianceReport, isLoading: reportLoading } = useQuery({
    queryKey: ["complianceReport", selectedPeriod],
    queryFn: () => trpc.audit.generateComplianceReport.mutate({
      reportType: "COMPLIANCE",
      startDate: new Date(Date.now() - (selectedPeriod === "7d" ? 7 : selectedPeriod === "30d" ? 30 : 90) * 24 * 60 * 60 * 1000),
      endDate: new Date(),
      includeDetails: false,
    }),
    refetchInterval: 300000, // Refresh every 5 minutes
  });

  const { data: alerts, isLoading: alertsLoading } = useQuery({
    queryKey: ["auditAlerts"],
    queryFn: () => trpc.audit.getActiveAlerts.query(),
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  const getComplianceScore = () => {
    if (!stats) return 0;
    const score = stats.successRate * 0.6 + (1 - (stats.errorLogs / Math.max(stats.totalLogs, 1))) * 0.4;
    return Math.round(score * 100);
  };

  const getRiskLevel = (score: number) => {
    if (score >= 90) return { level: "Low", color: "text-green-600", bgColor: "bg-green-100" };
    if (score >= 70) return { level: "Medium", color: "text-yellow-600", bgColor: "bg-yellow-100" };
    return { level: "High", color: "text-red-600", bgColor: "bg-red-100" };
  };

  const complianceScore = getComplianceScore();
  const riskLevel = getRiskLevel(complianceScore);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Compliance Dashboard</h2>
          <p className="text-muted-foreground">
            Monitor compliance status and audit metrics
          </p>
        </div>
        <div className="flex gap-2">
          {(["7d", "30d", "90d"] as const).map((period) => (
            <Button
              key={period}
              variant={selectedPeriod === period ? "default" : "outline"}
              size="sm"
              onClick={() => setSelectedPeriod(period)}
            >
              {period === "7d" ? "7 Days" : period === "30d" ? "30 Days" : "90 Days"}
            </Button>
          ))}
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Compliance Score</p>
                <p className="text-2xl font-bold">{complianceScore}%</p>
                <Badge className={`${riskLevel.bgColor} ${riskLevel.color} mt-1`}>
                  {riskLevel.level} Risk
                </Badge>
              </div>
              <div className="h-8 w-8 bg-blue-100 rounded-full flex items-center justify-center">
                <Shield className="h-4 w-4 text-blue-600" />
              </div>
            </div>
            <Progress value={complianceScore} className="mt-2" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Total Events</p>
                <p className="text-2xl font-bold">{stats?.totalLogs || 0}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  +{stats?.userActions || 0} user actions
                </p>
              </div>
              <div className="h-8 w-8 bg-green-100 rounded-full flex items-center justify-center">
                <TrendingUp className="h-4 w-4 text-green-600" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Security Events</p>
                <p className="text-2xl font-bold">{stats?.securityEvents || 0}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {complianceReport?.metrics?.securityEvents || 0} flagged
                </p>
              </div>
              <div className="h-8 w-8 bg-orange-100 rounded-full flex items-center justify-center">
                <AlertTriangle className="h-4 w-4 text-orange-600" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Active Alerts</p>
                <p className="text-2xl font-bold">{alerts?.length || 0}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {alerts?.filter(a => !a.requiresReview).length || 0} acknowledged
                </p>
              </div>
              <div className="h-8 w-8 bg-red-100 rounded-full flex items-center justify-center">
                <Clock className="h-4 w-4 text-red-600" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Detailed Analytics */}
      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
          <TabsTrigger value="alerts">Alerts</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Event Categories */}
            <Card>
              <CardHeader>
                <CardTitle>Event Categories</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {stats?.categoryBreakdown?.slice(0, 5).map((category) => (
                    <div key={category.eventId} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 bg-blue-500 rounded-full" />
                        <span className="text-sm">{category.eventId}</span>
                      </div>
                      <Badge variant="outline">{category._count.id}</Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Status Breakdown */}
            <Card>
              <CardHeader>
                <CardTitle>Status Breakdown</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {stats?.severityBreakdown?.map((status) => (
                    <div key={status.status} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className={`w-3 h-3 rounded-full ${
                          status.status === "SUCCESS" ? "bg-green-500" :
                          status.status === "ERROR" ? "bg-red-500" :
                          status.status === "WARNING" ? "bg-yellow-500" : "bg-gray-500"
                        }`} />
                        <span className="text-sm">{status.status}</span>
                      </div>
                      <Badge variant="outline">{status._count.id}</Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Compliance Metrics */}
          {complianceReport && (
            <Card>
              <CardHeader>
                <CardTitle>Compliance Metrics</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="text-center">
                    <p className="text-2xl font-bold text-green-600">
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

                <div className="mt-4">
                  <h4 className="font-medium mb-2">Compliance Flags</h4>
                  <div className="flex flex-wrap gap-2">
                    {complianceReport.metrics.complianceFlags.map((flag, index) => (
                      <Badge key={index} variant="outline">
                        {flag}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="mt-4">
                  <h4 className="font-medium mb-2">Top Resources</h4>
                  <div className="space-y-2">
                    {Object.entries(complianceReport.metrics.topResources)
                      .slice(0, 5)
                      .map(([resource, count]) => (
                        <div key={resource} className="flex items-center justify-between">
                          <span className="text-sm">{resource}</span>
                          <Badge variant="outline">{count}</Badge>
                        </div>
                      ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="security" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Security Overview</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <h4 className="font-medium mb-2">Risk Score Distribution</h4>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Low Risk (0-2)</span>
                        <Badge variant="outline">85%</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Medium Risk (3-7)</span>
                        <Badge variant="outline">12%</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">High Risk (8+)</span>
                        <Badge variant="outline">3%</Badge>
                      </div>
                    </div>
                  </div>
                  <div>
                    <h4 className="font-medium mb-2">Security Categories</h4>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Authentication</span>
                        <Badge variant="outline">45</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Authorization</span>
                        <Badge variant="outline">23</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Data Access</span>
                        <Badge variant="outline">12</Badge>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reports" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Generated Reports</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {reportLoading ? (
                  <p className="text-muted-foreground">Loading reports...</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="border rounded-lg p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <FileText className="h-4 w-4 text-blue-600" />
                        <h4 className="font-medium">Compliance Report</h4>
                      </div>
                      <p className="text-sm text-muted-foreground mb-2">
                        Generated {format(new Date(), "MMM dd, yyyy")}
                      </p>
                      <Button size="sm" variant="outline">
                        Download
                      </Button>
                    </div>
                    <div className="border rounded-lg p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <FileText className="h-4 w-4 text-green-600" />
                        <h4 className="font-medium">Security Summary</h4>
                      </div>
                      <p className="text-sm text-muted-foreground mb-2">
                        Generated {format(new Date(), "MMM dd, yyyy")}
                      </p>
                      <Button size="sm" variant="outline">
                        Download
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="alerts" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Active Alerts</CardTitle>
            </CardHeader>
            <CardContent>
              {alertsLoading ? (
                <p className="text-muted-foreground">Loading alerts...</p>
              ) : alerts?.length === 0 ? (
                <div className="text-center py-8">
                  <CheckCircle className="h-12 w-12 text-green-500 mx-auto mb-4" />
                  <p className="text-muted-foreground">No active alerts</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {alerts?.map((alert) => (
                    <div key={alert.id} className="border rounded-lg p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="h-4 w-4 text-orange-600" />
                          <div>
                            <h4 className="font-medium">{alert.description}</h4>
                            <p className="text-sm text-muted-foreground">
                              {format(new Date(alert.timestamp), "MMM dd, HH:mm:ss")}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={alert.requiresReview ? "destructive" : "secondary"}>
                            {alert.requiresReview ? "Pending" : "Acknowledged"}
                          </Badge>
                          {alert.requiresReview && (
                            <Button size="sm" variant="outline">
                              Acknowledge
                            </Button>
                          )}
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