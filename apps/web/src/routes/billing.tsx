import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  LayoutDashboard,
  CreditCard,
  FileText,
  History,
  Settings,
  ArrowLeft
} from "lucide-react";
import { Link, useParams, useNavigate } from "@tanstack/react-router";
import {
  BillingDashboard,
  PaymentMethodsManager,
  InvoiceViewer,
  BillingHistory,
  PaymentProcessor
} from "@/components/billing";
import { trpc } from "@/lib/utils";

export default function BillingPage() {
  const { organizationId } = useParams({ from: "/billing" });
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("dashboard");
  const [showPaymentProcessor, setShowPaymentProcessor] = useState(false);
  const [upgradePlan, setUpgradePlan] = useState<any>(null);

  // Fetch organization details
  const { data: organization, isLoading: orgLoading } = trpc.organizations.getById.useQuery(
    organizationId ? { id: organizationId } : undefined
  );

  // Fetch current subscription
  const { data: subscription, isLoading: subLoading } = trpc.subscriptions.getByOrganization.useQuery(
    organizationId ? { organizationId } : undefined
  );

  const handlePlanUpgrade = (plan: any) => {
    setUpgradePlan(plan);
    setShowPaymentProcessor(true);
  };

  const handlePaymentSuccess = () => {
    setShowPaymentProcessor(false);
    setUpgradePlan(null);
    // Refresh data
    window.location.reload();
  };

  const handlePaymentCancel = () => {
    setShowPaymentProcessor(false);
    setUpgradePlan(null);
  };

  if (orgLoading || subLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4" />
          <p className="text-muted-foreground">Loading billing information...</p>
        </div>
      </div>
    );
  }

  if (showPaymentProcessor && upgradePlan) {
    return (
      <div className="container mx-auto py-6">
        <div className="mb-6">
          <Button
            variant="outline"
            onClick={handlePaymentCancel}
            className="mb-4"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Billing
          </Button>
        </div>
        <PaymentProcessor
          organizationId={organizationId}
          currentPlan={subscription?.[0]}
          targetPlan={upgradePlan}
          onSuccess={handlePaymentSuccess}
          onCancel={handlePaymentCancel}
        />
      </div>
    );
  }

  return (
    <div className="container mx-auto py-6">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Billing & Payments</h1>
            <p className="text-muted-foreground mt-1">
              Manage your subscription, payments, and billing history
            </p>
          </div>
          <div className="flex items-center space-x-2">
            <Badge variant="outline">
              {organization?.name || "Organization"}
            </Badge>
            <Badge variant={subscription?.[0]?.status === "ACTIVE" ? "default" : "secondary"}>
              {subscription?.[0]?.planName || "Free Plan"}
            </Badge>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="dashboard" className="flex items-center space-x-2">
            <LayoutDashboard className="h-4 w-4" />
            <span>Dashboard</span>
          </TabsTrigger>
          <TabsTrigger value="payment-methods" className="flex items-center space-x-2">
            <CreditCard className="h-4 w-4" />
            <span>Payment Methods</span>
          </TabsTrigger>
          <TabsTrigger value="invoices" className="flex items-center space-x-2">
            <FileText className="h-4 w-4" />
            <span>Invoices</span>
          </TabsTrigger>
          <TabsTrigger value="history" className="flex items-center space-x-2">
            <History className="h-4 w-4" />
            <span>History</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard">
          <BillingDashboard
            organizationId={organizationId}
            onUpgradePlan={handlePlanUpgrade}
          />
        </TabsContent>

        <TabsContent value="payment-methods">
          <PaymentMethodsManager organizationId={organizationId} />
        </TabsContent>

        <TabsContent value="invoices">
          <InvoiceViewer organizationId={organizationId} />
        </TabsContent>

        <TabsContent value="history">
          <BillingHistory organizationId={organizationId} />
        </TabsContent>
      </Tabs>

      {/* Quick Actions Card */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
          <CardDescription>
            Common billing tasks and shortcuts
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Button
              variant="outline"
              className="h-20 flex-col"
              onClick={() => setActiveTab("payment-methods")}
            >
              <CreditCard className="h-6 w-6 mb-2" />
              Manage Payment Methods
            </Button>
            <Button
              variant="outline"
              className="h-20 flex-col"
              onClick={() => setActiveTab("invoices")}
            >
              <FileText className="h-6 w-6 mb-2" />
              View Invoices
            </Button>
            <Button
              variant="outline"
              className="h-20 flex-col"
              onClick={() => setActiveTab("history")}
            >
              <History className="h-6 w-6 mb-2" />
              Transaction History
            </Button>
            <Button
              variant="outline"
              className="h-20 flex-col"
              onClick={() => navigate({ to: "/dashboard" })}
            >
              <Settings className="h-6 w-6 mb-2" />
              Back to Dashboard
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}