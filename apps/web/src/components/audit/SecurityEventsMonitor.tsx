"use client";

import React, { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { trpc } from "@/utils/trpc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  AlertTriangle,
  Shield,
  Eye,
  Lock,
  Unlock,
  Activity,
  RefreshCw,
  Bell,
  BellOff
} from "lucide-react";
import { format } from "date-fns";
import { AuditSeverity, AuditCategory } from "@/lib/types";

interface SecurityEvent {
  id: string;
  timestamp: Date;
  event: string;
  category: AuditCategory;
  severity: AuditSeverity;
  description: string;
  actorName?: string;
  resourceType: string;
  resourceId: string;
  riskScore: number;
  ipAddress?: string;
  requiresReview: boolean;
}

export function SecurityEventsMonitor() {
  const [isRealTime, setIsRealTime] = useState(true);
  const [selectedSeverity, setSelectedSeverity] = useState<AuditSeverity | "ALL">("ALL");
  const [selectedCategory, setSelectedCategory] = useState<AuditCategory | "ALL">("ALL");

  const { data: securityEvents, isLoading, refetch } = useQuery({
    queryKey: ["securityEvents", selectedSeverity, selectedCategory],
    queryFn: () => trpc.audit.getAuditLogs.query({
      category: selectedCategory === "ALL" ? undefined : selectedCategory,
      severity: selectedSeverity === "ALL" ? undefined : selectedSeverity,
      limit: 100,
      startDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24 hours
    }),
    refetchInterval: isRealTime ? 10000 : false, // Refresh every 10 seconds if real-time
  });

  const { data: alerts } = useQuery({
    queryKey: ["auditAlerts"],
    queryFn: () => trpc.audit.getActiveAlerts.query(),
    refetchInterval: 30000,
  });

  // Filter for security-related events
  const filteredEvents = securityEvents?.logs?.filter(log =>
    log.event.category === "SECURITY" ||
    log.event.category === "AUTHENTICATION" ||
    log.event.category === "AUTHORIZATION"
  ) || [];

  const getSeverityIcon = (severity: AuditSeverity) => {
    switch (severity) {
      case "CRITICAL":
        return <AlertTriangle className="h-4 w-4 text-red-600" />;
      case "ERROR":
        return <AlertTriangle className="h-4 w-4 text-orange-600" />;
      case "WARNING":
        return <AlertTriangle className="h-4 w-4 text-yellow-600" />;
      default:
        return <Eye className="h-4 w-4 text-blue-600" />;
    }
  };

  const getSeverityColor = (severity: AuditSeverity) => {
    switch (severity) {
      case "CRITICAL":
        return "bg-red-100 text-red-800 border-red-200";
      case "ERROR":
        return "bg-orange-100 text-orange-800 border-orange-200";
      case "WARNING":
        return "bg-yellow-100 text-yellow-800 border-yellow-200";
      default:
        return "bg-blue-100 text-blue-800 border-blue-200";
    }
  };

  const getCategoryIcon = (category: AuditCategory) => {
    switch (category) {
      case "SECURITY":
        return <Shield className="h-4 w-4" />;
      case "AUTHENTICATION":
        return <Lock className="h-4 w-4" />;
      case "AUTHORIZATION":
        return <Unlock className="h-4 w-4" />;
      default:
        return <Activity className="h-4 w-4" />;
    }
  };

  const handleAcknowledgeAlert = async (alertId: string) => {
    try {
      await trpc.audit.acknowledgeAlert.mutate({ alertId });
      refetch();
    } catch (error) {
      console.error("Failed to acknowledge alert:", error);
    }
  };

  const criticalEvents = filteredEvents.filter(event => event.event.severity === "CRITICAL");
  const highRiskEvents = filteredEvents.filter(event => event.riskScore >= 8);
  const recentEvents = filteredEvents.slice(0, 10);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Security Events Monitor</h2>
          <p className="text-muted-foreground">
            Real-time monitoring of security events and alerts
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={isRealTime ? "default" : "outline"}
            size="sm"
            onClick={() => setIsRealTime(!isRealTime)}
          >
            {isRealTime ? <Bell className="h-4 w-4 mr-2" /> : <BellOff className="h-4 w-4 mr-2" />}
            {isRealTime ? "Real-time" : "Paused"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isLoading}
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Total Events</p>
                <p className="text-2xl font-bold">{filteredEvents.length}</p>
              </div>
              <div className="h-8 w-8 bg-blue-100 rounded-full flex items-center justify-center">
                <Activity className="h-4 w-4 text-blue-600" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Critical</p>
                <p className="text-2xl font-bold text-red-600">{criticalEvents.length}</p>
              </div>
              <div className="h-8 w-8 bg-red-100 rounded-full flex items-center justify-center">
                <AlertTriangle className="h-4 w-4 text-red-600" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">High Risk</p>
                <p className="text-2xl font-bold text-orange-600">{highRiskEvents.length}</p>
              </div>
              <div className="h-8 w-8 bg-orange-100 rounded-full flex items-center justify-center">
                <Shield className="h-4 w-4 text-orange-600" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Active Alerts</p>
                <p className="text-2xl font-bold text-yellow-600">{alerts?.length || 0}</p>
              </div>
              <div className="h-8 w-8 bg-yellow-100 rounded-full flex items-center justify-center">
                <Bell className="h-4 w-4 text-yellow-600" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Severity</label>
              <div className="flex gap-2">
                {["ALL", "CRITICAL", "ERROR", "WARNING", "INFO"].map((severity) => (
                  <Button
                    key={severity}
                    variant={selectedSeverity === severity ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSelectedSeverity(severity as AuditSeverity | "ALL")}
                  >
                    {severity}
                  </Button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-sm font-medium mb-2 block">Category</label>
              <div className="flex gap-2">
                {["ALL", "SECURITY", "AUTHENTICATION", "AUTHORIZATION"].map((category) => (
                  <Button
                    key={category}
                    variant={selectedCategory === category ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSelectedCategory(category as AuditCategory | "ALL")}
                  >
                    {category}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Active Alerts */}
      {alerts && alerts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-yellow-600" />
              Active Alerts
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {alerts.map((alert) => (
                <Alert key={alert.id} className="border-yellow-200 bg-yellow-50">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle className="flex items-center justify-between">
                    <span>{alert.description}</span>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">
                        {alert.event.severity}
                      </Badge>
                      {alert.requiresReview && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleAcknowledgeAlert(alert.id)}
                        >
                          Acknowledge
                        </Button>
                      )}
                    </div>
                  </AlertTitle>
                  <AlertDescription>
                    <div className="flex items-center justify-between text-sm">
                      <span>
                        {format(new Date(alert.timestamp), "MMM dd, yyyy HH:mm:ss")}
                      </span>
                      <span className="text-muted-foreground">
                        Risk Score: {alert.riskScore}
                      </span>
                    </div>
                  </AlertDescription>
                </Alert>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Security Events */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Security Events</CardTitle>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-96">
            {isLoading ? (
              <div className="space-y-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="animate-pulse">
                    <div className="h-16 bg-gray-200 rounded"></div>
                  </div>
                ))}
              </div>
            ) : recentEvents.length === 0 ? (
              <div className="text-center py-8">
                <Shield className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <p className="text-muted-foreground">No security events found</p>
              </div>
            ) : (
              <div className="space-y-3">
                {recentEvents.map((event) => (
                  <div
                    key={event.id}
                    className="border rounded-lg p-4 hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-3">
                        {getSeverityIcon(event.event.severity)}
                        {getCategoryIcon(event.event.category)}
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <h4 className="font-medium">{event.event.name}</h4>
                            <Badge
                              className={getSeverityColor(event.event.severity)}
                              variant="outline"
                            >
                              {event.event.severity}
                            </Badge>
                            <Badge variant="outline">
                              {event.event.category}
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground mb-2">
                            {event.description}
                          </p>
                          <div className="flex items-center gap-4 text-xs text-muted-foreground">
                            <span>
                              {format(new Date(event.timestamp), "MMM dd, HH:mm:ss")}
                            </span>
                            <span>Actor: {event.actorName || "System"}</span>
                            <span>Resource: {event.resourceType}:{event.resourceId}</span>
                            {event.ipAddress && <span>IP: {event.ipAddress}</span>}
                            <span>Risk: {event.riskScore}</span>
                          </div>
                        </div>
                      </div>
                      {event.requiresReview && (
                        <Button size="sm" variant="outline">
                          Review
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </CardContent>
      </Card>

      {/* Event Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Events by Severity</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {["CRITICAL", "ERROR", "WARNING", "INFO"].map((severity) => {
                const count = filteredEvents.filter(e => e.event.severity === severity).length;
                const percentage = filteredEvents.length > 0 ? (count / filteredEvents.length) * 100 : 0;
                return (
                  <div key={severity} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {getSeverityIcon(severity as AuditSeverity)}
                      <span className="text-sm">{severity}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-20 bg-gray-200 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full ${
                            severity === "CRITICAL" ? "bg-red-500" :
                            severity === "ERROR" ? "bg-orange-500" :
                            severity === "WARNING" ? "bg-yellow-500" : "bg-blue-500"
                          }`}
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                      <Badge variant="outline">{count}</Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Events by Category</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {["SECURITY", "AUTHENTICATION", "AUTHORIZATION"].map((category) => {
                const count = filteredEvents.filter(e => e.event.category === category).length;
                const percentage = filteredEvents.length > 0 ? (count / filteredEvents.length) * 100 : 0;
                return (
                  <div key={category} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {getCategoryIcon(category as AuditCategory)}
                      <span className="text-sm">{category}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-20 bg-gray-200 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full ${
                            category === "SECURITY" ? "bg-red-500" :
                            category === "AUTHENTICATION" ? "bg-blue-500" : "bg-green-500"
                          }`}
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                      <Badge variant="outline">{count}</Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}