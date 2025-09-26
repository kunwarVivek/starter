import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  CreditCard,
  Plus,
  MoreHorizontal,
  Trash2,
  Star,
  StarOff
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { trpc } from "@/lib/utils";
import { toast } from "sonner";

interface PaymentMethodsManagerProps {
  organizationId: string;
}

interface PaymentMethod {
  id: string;
  type: 'card' | 'bank_account' | 'paypal' | 'apple_pay' | 'google_pay';
  last4?: string;
  brand?: string;
  expiryMonth?: number;
  expiryYear?: number;
  metadata?: any;
}

export function PaymentMethodsManager({ organizationId }: PaymentMethodsManagerProps) {
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod | null>(null);

  // Fetch payment methods
  const { data: paymentMethods, refetch } = trpc.billing.getPaymentMethods.useQuery({
    organizationId,
  });

  // Mutations
  const addPaymentMethod = trpc.billing.addPaymentMethod.useMutation();
  const deletePaymentMethod = trpc.billing.deletePaymentMethod.useMutation();
  const setDefaultPaymentMethod = trpc.billing.setDefaultPaymentMethod.useMutation();

  const handleAddPaymentMethod = async (formData: FormData) => {
    try {
      const type = formData.get('type') as string;
      const cardNumber = formData.get('cardNumber') as string;
      const expiryMonth = formData.get('expiryMonth') as string;
      const expiryYear = formData.get('expiryYear') as string;
      const cvv = formData.get('cvv') as string;
      const name = formData.get('name') as string;
      const email = formData.get('email') as string;
      const addressLine1 = formData.get('addressLine1') as string;
      const city = formData.get('city') as string;
      const state = formData.get('state') as string;
      const postalCode = formData.get('postalCode') as string;
      const country = formData.get('country') as string;

      await addPaymentMethod.mutateAsync({
        organizationId,
        type: type as any,
        billingDetails: {
          name,
          email,
          address: {
            line1: addressLine1,
            city,
            state,
            postalCode,
            country,
          },
        },
      });

      toast.success("Payment method added successfully");
      setIsAddDialogOpen(false);
      refetch();
    } catch (error) {
      toast.error("Failed to add payment method");
    }
  };

  const handleDeletePaymentMethod = async (paymentMethodId: string) => {
    try {
      await deletePaymentMethod.mutateAsync({ paymentMethodId, organizationId });
      toast.success("Payment method deleted successfully");
      refetch();
    } catch (error) {
      toast.error("Failed to delete payment method");
    }
  };

  const handleSetDefault = async (paymentMethodId: string) => {
    try {
      await setDefaultPaymentMethod.mutateAsync({ paymentMethodId, organizationId });
      toast.success("Default payment method updated");
      refetch();
    } catch (error) {
      toast.error("Failed to update default payment method");
    }
  };

  const getPaymentMethodIcon = (type: string) => {
    switch (type) {
      case 'card':
        return <CreditCard className="h-5 w-5" />;
      default:
        return <CreditCard className="h-5 w-5" />;
    }
  };

  const getPaymentMethodDisplayName = (method: PaymentMethod) => {
    if (method.type === 'card') {
      return `${method.brand || 'Card'} •••• ${method.last4 || '****'}`;
    }
    return method.type.replace('_', ' ').toUpperCase();
  };

  const defaultPaymentMethod = paymentMethods?.find(pm =>
    (paymentMethods.find(m => m.id === pm.id)?.metadata as any)?.isDefault
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Payment Methods</h2>
          <p className="text-muted-foreground">
            Manage your payment methods for billing
          </p>
        </div>
        <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Add Payment Method
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Add Payment Method</DialogTitle>
              <DialogDescription>
                Add a new payment method for your organization billing.
              </DialogDescription>
            </DialogHeader>
            <form action={handleAddPaymentMethod} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="type">Type</Label>
                  <Select name="type" required>
                    <SelectTrigger>
                      <SelectValue placeholder="Select type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="card">Credit Card</SelectItem>
                      <SelectItem value="bank_account">Bank Account</SelectItem>
                      <SelectItem value="paypal">PayPal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="cardNumber">Card Number</Label>
                <Input
                  id="cardNumber"
                  name="cardNumber"
                  placeholder="1234 5678 9012 3456"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="expiryMonth">Month</Label>
                  <Input
                    id="expiryMonth"
                    name="expiryMonth"
                    placeholder="MM"
                    maxLength={2}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="expiryYear">Year</Label>
                  <Input
                    id="expiryYear"
                    name="expiryYear"
                    placeholder="YY"
                    maxLength={2}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cvv">CVV</Label>
                  <Input
                    id="cvv"
                    name="cvv"
                    placeholder="123"
                    maxLength={4}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="name">Cardholder Name</Label>
                <Input
                  id="name"
                  name="name"
                  placeholder="John Doe"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="john@example.com"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="addressLine1">Address</Label>
                <Input
                  id="addressLine1"
                  name="addressLine1"
                  placeholder="123 Main St"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="city">City</Label>
                  <Input
                    id="city"
                    name="city"
                    placeholder="New York"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="state">State</Label>
                  <Input
                    id="state"
                    name="state"
                    placeholder="NY"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="postalCode">Postal Code</Label>
                  <Input
                    id="postalCode"
                    name="postalCode"
                    placeholder="10001"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="country">Country</Label>
                  <Input
                    id="country"
                    name="country"
                    placeholder="US"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAddDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={addPaymentMethod.isPending}>
                  {addPaymentMethod.isPending ? "Adding..." : "Add Payment Method"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Payment Methods List */}
      <div className="grid gap-4">
        {paymentMethods?.map((method) => (
          <Card key={method.id}>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  <div className="h-12 w-12 rounded-lg bg-muted flex items-center justify-center">
                    {getPaymentMethodIcon(method.type)}
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <h3 className="font-medium">
                        {getPaymentMethodDisplayName(method)}
                      </h3>
                      {method.id === defaultPaymentMethod?.id && (
                        <Badge variant="outline">Default</Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {method.type === 'card' && method.expiryMonth && method.expiryYear &&
                        `Expires ${method.expiryMonth}/${method.expiryYear}`
                      }
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleSetDefault(method.id)}
                    disabled={method.id === defaultPaymentMethod?.id}
                  >
                    {method.id === defaultPaymentMethod?.id ? (
                      <>
                        <Star className="h-4 w-4 mr-1 fill-current" />
                        Default
                      </>
                    ) : (
                      <>
                        <StarOff className="h-4 w-4 mr-1" />
                        Set Default
                      </>
                    )}
                  </Button>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onClick={() => handleDeletePaymentMethod(method.id)}
                        className="text-destructive"
                      >
                        <Trash2 className="h-4 w-4 mr-2" />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}

        {(!paymentMethods || paymentMethods.length === 0) && (
          <Card>
            <CardContent className="p-12 text-center">
              <CreditCard className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-2">No payment methods</h3>
              <p className="text-muted-foreground mb-4">
                Add a payment method to manage your billing
              </p>
              <Button onClick={() => setIsAddDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-2" />
                Add Payment Method
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}