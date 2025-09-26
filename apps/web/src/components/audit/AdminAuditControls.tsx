"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { trpc } from "@/utils/trpc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Settings,
  Save,
  RefreshCw,
  AlertTriangle,
  Shield,
  Database,
  Clock,
  Trash2
} from "lucide-react";
import { AuditCategory, AuditSeverity } from "@/lib/types";

interface AuditConfig {
  organizationId: string;
  retentionDays: number;
  enableRealTimeAlerts: boolean;
  alertThresholds: Record<string, number>;
  complianceFlags: string[];
  autoExport: {
    enabled: boolean;
    frequency: "DAILY" | "WEEKLY" | "MONTHLY";
    format: "JSON" | "CSV" | "PDF";
  };
}

interface AlertRule {
  id: string;
  name: string;
  description: string;
  category: AuditCategory;
  severity: AuditSeverity;
  threshold: number;
  timeWindow: number;
  enabled: boolean;
  actions: string[];
}

export function AdminAuditControls() {
  const [activeTab, setActiveTab] = useState("general");
  const [config, setConfig] = useState<AuditConfig>({
    organizationId: "org-1",
    retentionDays: 365,
    enableRealTimeAlerts: true,
    alertThresholds: {
      ERROR: 5,
      CRITICAL: 1,
      SECURITY: 3,
    },
    complianceFlags: ["GDPR", "SOX", "HIPAA"],
    autoExport: {
      enabled: false,
      frequency: "WEEKLY",
      format: "JSON",
    },
  });

  const [newAlertRule, setNewAlertRule] = useState<Partial<AlertRule>>({
    name: "",
    description: "",
    category: "SECURITY",
    severity: "WARNING",
    threshold: 1,
    timeWindow: 5,
    enabled: true,
    actions: ["email"],
  });

  const queryClient = useQueryClient();

  const { data: currentConfig, isLoading: configLoading } = useQuery({
    queryKey: ["auditConfig"],
    queryFn: () => trpc.audit.getAuditConfig.query({ organizationId: config.organizationId }),
  });

  const { data: alertRules, isLoading: rulesLoading } = useQuery({
    queryKey: ["alertRules"],
    queryFn: () => trpc.audit.getAlertRules.query(),
  });

  const updateConfigMutation = useMutation({
    mutationFn: (newConfig: AuditConfig) => trpc.audit.updateAuditConfig.mutate(newConfig),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["auditConfig"] });
    },
  });

  const createAlertRuleMutation = useMutation({
    mutationFn: (rule: Omit<AlertRule, "id">) => trpc.audit.createAlertRule.mutate(rule),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["alertRules"] });
      setNewAlertRule({
        name: "",
        description: "",
        category: "SECURITY",
        severity: "WARNING",
        threshold: 1,
        timeWindow: 5,
        enabled: true,
        actions: ["email"],
      });
    },
  });

  const updateAlertRuleMutation = useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: Partial<AlertRule> }) =>
      trpc.audit.updateAlertRule.mutate(id, updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["alertRules"] });
    },
  });

  const handleSaveConfig = () => {
    updateConfigMutation.mutate(config);
  };

  const handleCreateAlertRule = () => {
    if (newAlertRule.name && newAlertRule.category && newAlertRule.severity) {
      createAlertRuleMutation.mutate(newAlertRule as Omit<AlertRule, "id">);
    }
  };

  const handleToggleRule = (ruleId: string, enabled: boolean) => {
    updateAlertRuleMutation.mutate({
      id: ruleId,
      updates: { enabled },
    });
  };

  const handleDeleteRule = (ruleId: string) => {
    // In a real implementation, this would call a delete mutation
    console.log("Delete rule:", ruleId);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Audit Administration</h2>
          <p className="text-muted-foreground">
            Configure audit settings, retention policies, and alert rules
          </p>
        </div>
        <Button onClick={handleSaveConfig} disabled={updateConfigMutation.isPending}>
          <Save className="h-4 w-4 mr-2" />
          Save Changes
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="general">General Settings</TabsTrigger>
          <TabsTrigger value="retention">Data Retention</TabsTrigger>
          <TabsTrigger value="alerts">Alert Rules</TabsTrigger>
          <TabsTrigger value="export">Auto Export</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Settings className="h-5 w-5" />
                General Settings
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="organizationId">Organization ID</Label>
                  <Input
                    id="organizationId"
                    value={config.organizationId}
                    onChange={(e) => setConfig(prev => ({ ...prev, organizationId: e.target.value }))}
                  />
                </div>
                <div>
                  <Label htmlFor="retentionDays">Default Retention (Days)</Label>
                  <Input
                    id="retentionDays"
                    type="number"
                    value={config.retentionDays}
                    onChange={(e) => setConfig(prev => ({ ...prev, retentionDays: parseInt(e.target.value) }))}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="realTimeAlerts">Enable Real-time Alerts</Label>
                  <p className="text-sm text-muted-foreground">
                    Receive alerts for critical events in real-time
                  </p>
                </div>
                <Switch
                  id="realTimeAlerts"
                  checked={config.enableRealTimeAlerts}
                  onCheckedChange={(checked) => setConfig(prev => ({ ...prev, enableRealTimeAlerts: checked }))}
                />
              </div>

              <div>
                <Label>Alert Thresholds</Label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-2">
                  {Object.entries(config.alertThresholds).map(([severity, threshold]) => (
                    <div key={severity}>
                      <Label htmlFor={`threshold-${severity}`}>{severity} Events</Label>
                      <Input
                        id={`threshold-${severity}`}
                        type="number"
                        value={threshold}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          alertThresholds: {
                            ...prev.alertThresholds,
                            [severity]: parseInt(e.target.value)
                          }
                        }))}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <Label>Compliance Flags</Label>
                <div className="flex flex-wrap gap-2 mt-2">
                  {config.complianceFlags.map((flag, index) => (
                    <Badge key={index} variant="outline">
                      {flag}
                    </Badge>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="retention" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-5 w-5" />
                Data Retention Policies
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Alert>
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  Data retention policies determine how long audit logs are kept before being automatically archived or deleted.
                </AlertDescription>
              </Alert>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="auditRetention">Audit Logs Retention (Days)</Label>
                  <Input
                    id="auditRetention"
                    type="number"
                    value={config.retentionDays}
                    onChange={(e) => setConfig(prev => ({ ...prev, retentionDays: parseInt(e.target.value) }))}
                  />
                  <p className="text-sm text-muted-foreground mt-1">
                    Default: 365 days
                  </p>
                </div>
                <div>
                  <Label htmlFor="securityRetention">Security Events Retention (Days)</Label>
                  <Input
                    id="securityRetention"
                    type="number"
                    value={config.retentionDays * 2}
                    onChange={(e) => {
                      // Security events are typically kept longer
                    }}
                  />
                  <p className="text-sm text-muted-foreground mt-1">
                    Default: 730 days (2 years)
                  </p>
                </div>
              </div>

              <div>
                <Label>Retention by Category</Label>
                <div className="space-y-2 mt-2">
                  {["AUTHENTICATION", "SECURITY", "DATA_ACCESS", "SYSTEM"].map((category) => (
                    <div key={category} className="flex items-center justify-between">
                      <span className="text-sm">{category}</span>
                      <Input
                        type="number"
                        defaultValue={config.retentionDays}
                        className="w-24"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="alerts" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5" />
                Alert Rules
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Create New Rule */}
              <div className="border rounded-lg p-4 space-y-4">
                <h4 className="font-medium">Create New Alert Rule</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <Label htmlFor="ruleName">Rule Name</Label>
                    <Input
                      id="ruleName"
                      value={newAlertRule.name}
                      onChange={(e) => setNewAlertRule(prev => ({ ...prev, name: e.target.value }))}
                      placeholder="Enter rule name"
                    />
                  </div>
                  <div>
                    <Label htmlFor="ruleCategory">Category</Label>
                    <Select
                      value={newAlertRule.category}
                      onValueChange={(value) => setNewAlertRule(prev => ({ ...prev, category: value as AuditCategory }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="SECURITY">Security</SelectItem>
                        <SelectItem value="AUTHENTICATION">Authentication</SelectItem>
                        <SelectItem value="AUTHORIZATION">Authorization</SelectItem>
                        <SelectItem value="DATA_ACCESS">Data Access</SelectItem>
                        <SelectItem value="SYSTEM">System</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="ruleSeverity">Severity</Label>
                    <Select
                      value={newAlertRule.severity}
                      onValueChange={(value) => setNewAlertRule(prev => ({ ...prev, severity: value as AuditSeverity }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="INFO">Info</SelectItem>
                        <SelectItem value="WARNING">Warning</SelectItem>
                        <SelectItem value="ERROR">Error</SelectItem>
                        <SelectItem value="CRITICAL">Critical</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="ruleThreshold">Threshold</Label>
                    <Input
                      id="ruleThreshold"
                      type="number"
                      value={newAlertRule.threshold}
                      onChange={(e) => setNewAlertRule(prev => ({ ...prev, threshold: parseInt(e.target.value) }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="ruleTimeWindow">Time Window (minutes)</Label>
                    <Input
                      id="ruleTimeWindow"
                      type="number"
                      value={newAlertRule.timeWindow}
                      onChange={(e) => setNewAlertRule(prev => ({ ...prev, timeWindow: parseInt(e.target.value) }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="ruleActions">Actions</Label>
                    <Select
                      value={newAlertRule.actions?.[0] || ""}
                      onValueChange={(value) => setNewAlertRule(prev => ({ ...prev, actions: [value] }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="email">Email</SelectItem>
                        <SelectItem value="webhook">Webhook</SelectItem>
                        <SelectItem value="sms">SMS</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label htmlFor="ruleDescription">Description</Label>
                  <Textarea
                    id="ruleDescription"
                    value={newAlertRule.description}
                    onChange={(e) => setNewAlertRule(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="Enter rule description"
                    rows={2}
                  />
                </div>
                <Button onClick={handleCreateAlertRule} disabled={createAlertRuleMutation.isPending}>
                  Create Rule
                </Button>
              </div>

              {/* Existing Rules */}
              <div className="space-y-3">
                <h4 className="font-medium">Existing Rules</h4>
                {rulesLoading ? (
                  <p className="text-muted-foreground">Loading rules...</p>
                ) : (
                  alertRules?.map((rule) => (
                    <div key={rule.id} className="border rounded-lg p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Switch
                            checked={rule.enabled}
                            onCheckedChange={(checked) => handleToggleRule(rule.id, checked)}
                          />
                          <div>
                            <h5 className="font-medium">{rule.name}</h5>
                            <p className="text-sm text-muted-foreground">{rule.description}</p>
                            <div className="flex items-center gap-2 mt-1">
                              <Badge variant="outline">{rule.category}</Badge>
                              <Badge variant="outline">{rule.severity}</Badge>
                              <span className="text-xs text-muted-foreground">
                                {rule.threshold} events in {rule.timeWindow}min
                              </span>
                            </div>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDeleteRule(rule.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="export" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5" />
                Automatic Export Settings
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="autoExport">Enable Automatic Export</Label>
                  <p className="text-sm text-muted-foreground">
                    Automatically export audit logs on a schedule
                  </p>
                </div>
                <Switch
                  id="autoExport"
                  checked={config.autoExport.enabled}
                  onCheckedChange={(checked) => setConfig(prev => ({
                    ...prev,
                    autoExport: { ...prev.autoExport, enabled: checked }
                  }))}
                />
              </div>

              {config.autoExport.enabled && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="exportFrequency">Export Frequency</Label>
                    <Select
                      value={config.autoExport.frequency}
                      onValueChange={(value) => setConfig(prev => ({
                        ...prev,
                        autoExport: { ...prev.autoExport, frequency: value as any }
                      }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DAILY">Daily</SelectItem>
                        <SelectItem value="WEEKLY">Weekly</SelectItem>
                        <SelectItem value="MONTHLY">Monthly</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="exportFormat">Export Format</Label>
                    <Select
                      value={config.autoExport.format}
                      onValueChange={(value) => setConfig(prev => ({
                        ...prev,
                        autoExport: { ...prev.autoExport, format: value as any }
                      }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="JSON">JSON</SelectItem>
                        <SelectItem value="CSV">CSV</SelectItem>
                        <SelectItem value="PDF">PDF</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}