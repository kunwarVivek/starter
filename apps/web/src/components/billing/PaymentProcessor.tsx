import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import {
  CreditCard,
  Shield,
  Lock,
  AlertTriangle,
  CheckCircle,
  Loader2,
  ArrowRight
} from "lucide-react";
import { trpc } from "@/lib/utils";
import { toast } from "sonner";

interface PaymentProcessorProps {
  organizationId: string;
  currentPlan?: {
    id: string;
    name: string;
    price: number;
    currency: string;
    billingCycle: string;
  };
  targetPlan: {
    id: string;
    name: string;
    price: number;
    currency: string;
    billingCycle: string;
    features: string[];
  };
  onSuccess?: () => void;
  onCancel?: () => void;
}

interface PaymentFormData {
  paymentMethodId: string;
  savePaymentMethod: boolean;
  acceptTerms: boolean;
  acceptPrivacy: boolean;
}

export function PaymentProcessor({
  organizationId,
  currentPlan,
  targetPlan,
  onSuccess,
  onCancel
}: PaymentProcessorProps) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>("");
  const [showNewCardForm, setShowNewCardForm] = useState(false);
  const [formData, setFormData] = useState<PaymentFormData>({
    paymentMethodId: "",
    savePaymentMethod: false,
    acceptTerms: false,
    acceptPrivacy: false,
  });

  // Fetch existing payment methods
  const { data: paymentMethods, isLoading: paymentMethodsLoading } = trpc.billing.getPaymentMethods.useQuery({
    organizationId,
  });

  // Process payment mutation
  const processPayment = trpc.subscriptions.update.useMutation();

  const handlePayment = async () => {
    if (!formData.acceptTerms || !formData.acceptPrivacy) {
      toast.error("Please accept the terms and privacy policy");
      return;
    }

    if (!selectedPaymentMethod && !showNewCardForm) {
      toast.error("Please select a payment method");
      return;
    }

    setIsProcessing(true);

    try {
      // Here you would integrate with a payment processor like Stripe, Polar.sh, etc.
      // For now, we'll simulate the payment processing

      // Simulate payment processing delay
      await new Promise(resolve => setTimeout(resolve, 2000));

      // Update subscription
      await processPayment.mutateAsync({
        id: currentPlan?.id || "", // This would be the subscription ID
        planId: targetPlan.id,
        planName: targetPlan.name,
        unitAmount: targetPlan.price,
        billingCycle: targetPlan.billingCycle as any,
      });

      toast.success("Payment processed successfully! Your plan has been upgraded.");
      onSuccess?.();
    } catch (error) {
      toast.error("Payment failed. Please try again.");
      console.error("Payment error:", error);
    } finally {
      setIsProcessing(false);
    }
  };

  const calculateProration = () => {
    if (!currentPlan) return targetPlan.price;

    const currentDailyRate = currentPlan.price / 30; // Approximate monthly rate
    const targetDailyRate = targetPlan.price / 30;
    const daysRemaining = 15; // This would be calculated based on actual billing cycle

    const unusedCredit = currentDailyRate * daysRemaining;
    const newCharges = targetDailyRate * daysRemaining;

    return Math.max(0, newCharges - unusedCredit);
  };

  const formatPrice = (price: number, currency: string = 'USD') => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
    }).format(price / 100);
  };

  const prorationAmount = calculateProration();

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Plan Comparison */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <ArrowRight className="h-5 w-5" />
            <span>Plan Upgrade</span>
          </CardTitle>
          <CardDescription>
            Review your plan change and payment details
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid md:grid-cols-2 gap-6">
            {/* Current Plan */}
            <div className="space-y-3">
              <h3 className="font-medium text-muted-foreground">Current Plan</h3>
              {currentPlan ? (
                <div className="p-4 border rounded-lg">
                  <div className="font-medium">{currentPlan.name}</div>
                  <div className="text-2xl font-bold">
                    {formatPrice(currentPlan.price, currentPlan.currency)}
                    <span className="text-sm font-normal text-muted-foreground">
                      /{currentPlan.billingCycle}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-4 border rounded-lg text-center text-muted-foreground">
                  Free Plan
                </div>
              )}
            </div>

            {/* Target Plan */}
            <div className="space-y-3">
              <h3 className="font-medium text-muted-foreground">New Plan</h3>
              <div className="p-4 border-2 border-primary rounded-lg">
                <div className="font-medium">{targetPlan.name}</div>
                <div className="text-2xl font-bold text-primary">
                  {formatPrice(targetPlan.price, targetPlan.currency)}
                  <span className="text-sm font-normal text-muted-foreground">
                    /{targetPlan.billingCycle}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Features Comparison */}
          <div>
            <h4 className="font-medium mb-3">New Features Included:</h4>
            <div className="grid md:grid-cols-2 gap-2">
              {targetPlan.features.map((feature, index) => (
                <div key={index} className="flex items-center space-x-2 text-sm">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  <span>{feature}</span>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Payment Method Selection */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <CreditCard className="h-5 w-5" />
            <span>Payment Method</span>
          </CardTitle>
          <CardDescription>
            Choose how you'd like to pay for your upgrade
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Existing Payment Methods */}
          {paymentMethods && paymentMethods.length > 0 && (
            <div className="space-y-3">
              <Label>Select Payment Method</Label>
              <div className="space-y-2">
                {paymentMethods.map((method) => (
                  <div
                    key={method.id}
                    className={`flex items-center space-x-3 p-3 border rounded-lg cursor-pointer transition-colors ${
                      selectedPaymentMethod === method.id
                        ? 'border-primary bg-primary/5'
                        : 'hover:border-muted-foreground/50'
                    }`}
                    onClick={() => {
                      setSelectedPaymentMethod(method.id);
                      setShowNewCardForm(false);
                    }}
                  >
                    <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center">
                      <CreditCard className="h-5 w-5" />
                    </div>
                    <div className="flex-1">
                      <div className="font-medium">
                        •••• •••• •••• {method.last4 || '****'}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {method.brand || 'Card'} • Expires {method.expiryMonth || 'MM'}/{method.expiryYear || 'YY'}
                      </div>
                    </div>
                    {selectedPaymentMethod === method.id && (
                      <CheckCircle className="h-5 w-5 text-primary" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Add New Payment Method */}
          <div className="pt-4 border-t">
            <Button
              variant="outline"
              onClick={() => setShowNewCardForm(!showNewCardForm)}
              className="w-full"
            >
              <CreditCard className="h-4 w-4 mr-2" />
              {showNewCardForm ? 'Cancel' : 'Add New Payment Method'}
            </Button>
          </div>

          {/* New Card Form */}
          {showNewCardForm && (
            <div className="space-y-4 p-4 border rounded-lg bg-muted/50">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="cardNumber">Card Number</Label>
                  <Input
                    id="cardNumber"
                    placeholder="1234 5678 9012 3456"
                    className="font-mono"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cardName">Cardholder Name</Label>
                  <Input
                    id="cardName"
                    placeholder="John Doe"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="expiryMonth">Month</Label>
                  <Input
                    id="expiryMonth"
                    placeholder="MM"
                    maxLength={2}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="expiryYear">Year</Label>
                  <Input
                    id="expiryYear"
                    placeholder="YY"
                    maxLength={2}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cvv">CVV</Label>
                  <Input
                    id="cvv"
                    placeholder="123"
                    maxLength={4}
                  />
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox
                  id="savePaymentMethod"
                  checked={formData.savePaymentMethod}
                  onCheckedChange={(checked) =>
                    setFormData(prev => ({ ...prev, savePaymentMethod: checked as boolean }))
                  }
                />
                <Label htmlFor="savePaymentMethod" className="text-sm">
                  Save this payment method for future purchases
                </Label>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Billing Summary */}
      <Card>
        <CardHeader>
          <CardTitle>Billing Summary</CardTitle>
          <CardDescription>
            Review the charges for your plan upgrade
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatPrice(targetPlan.price, targetPlan.currency)}</span>
            </div>
            {prorationAmount !== targetPlan.price && (
              <div className="flex justify-between text-sm text-muted-foreground">
                <span>Prorated credit</span>
                <span>-{formatPrice(targetPlan.price - prorationAmount, targetPlan.currency)}</span>
              </div>
            )}
            <div className="border-t pt-2">
              <div className="flex justify-between font-medium">
                <span>Total</span>
                <span>{formatPrice(prorationAmount, targetPlan.currency)}</span>
              </div>
            </div>
          </div>

          {/* Security Notice */}
          <div className="flex items-start space-x-3 p-4 bg-blue-50 rounded-lg">
            <Shield className="h-5 w-5 text-blue-500 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium text-blue-900">Secure Payment</p>
              <p className="text-blue-700">
                Your payment information is encrypted and secure. We never store your full card details.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Terms and Agreements */}
      <Card>
        <CardContent className="p-6">
          <div className="space-y-4">
            <div className="flex items-start space-x-3">
              <Checkbox
                id="acceptTerms"
                checked={formData.acceptTerms}
                onCheckedChange={(checked) =>
                  setFormData(prev => ({ ...prev, acceptTerms: checked as boolean }))
                }
              />
              <div className="text-sm">
                <Label htmlFor="acceptTerms" className="font-medium">
                  I accept the Terms of Service
                </Label>
                <p className="text-muted-foreground">
                  By proceeding, you agree to our terms of service and billing terms.
                </p>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <Checkbox
                id="acceptPrivacy"
                checked={formData.acceptPrivacy}
                onCheckedChange={(checked) =>
                  setFormData(prev => ({ ...prev, acceptPrivacy: checked as boolean }))
                }
              />
              <div className="text-sm">
                <Label htmlFor="acceptPrivacy" className="font-medium">
                  I accept the Privacy Policy
                </Label>
                <p className="text-muted-foreground">
                  Your information will be handled according to our privacy policy.
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Action Buttons */}
      <div className="flex justify-end space-x-3">
        {onCancel && (
          <Button variant="outline" onClick={onCancel} disabled={isProcessing}>
            Cancel
          </Button>
        )}
        <Button
          onClick={handlePayment}
          disabled={isProcessing || !formData.acceptTerms || !formData.acceptPrivacy}
          className="min-w-[120px]"
        >
          {isProcessing ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Processing...
            </>
          ) : (
            <>
              <Lock className="h-4 w-4 mr-2" />
              Complete Payment
            </>
          )}
        </Button>
      </div>

      {/* Security Footer */}
      <div className="text-center text-sm text-muted-foreground">
        <div className="flex items-center justify-center space-x-4">
          <div className="flex items-center space-x-1">
            <Shield className="h-4 w-4" />
            <span>SSL Encrypted</span>
          </div>
          <div className="flex items-center space-x-1">
            <Lock className="h-4 w-4" />
            <span>PCI Compliant</span>
          </div>
        </div>
      </div>
    </div>
  );
}