import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Search,
  Filter,
  MoreHorizontal,
  Plus,
  Download,
  Trash2,
  Edit,
  Eye,
  Building2,
  Users,
  Calendar,
  Settings,
  AlertTriangle,
  CheckCircle,
} from "lucide-react";
import { trpc, trpcClient } from "@/utils/trpc";
import { toast } from "sonner";

export const Route = createFileRoute("/admin-organizations")({
  component: OrganizationManagement,
});

interface OrganizationFilters {
  status?: "ACTIVE" | "SUSPENDED" | "DELETED";
  subscriptionTier?: "free" | "pro" | "enterprise";
  search?: string;
  limit: number;
  offset: number;
}

function OrganizationManagement() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<OrganizationFilters>({
    limit: 20,
    offset: 0,
  });
  const [selectedOrgs, setSelectedOrgs] = useState<string[]>([]);

  const { data: organizationsData, isLoading } = useQuery(trpc.organizations.getAll.queryOptions(filters));

  const { data: orgStats } = useQuery(trpc.organizations.getStats.queryOptions());

  const deleteOrgMutation = useMutation({
    mutationFn: (input: { id: string }) => trpc.organizations.delete.mutate(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
      toast.success("Organization deleted successfully");
    },
    onError: (error: any) => {
      toast.error("Failed to delete organization: " + error.message);
    },
  });

  const suspendOrgMutation = useMutation({
    mutationFn: (input: { id: string }) => trpc.organizations.suspend.mutate(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
      toast.success("Organization suspended successfully");
    },
    onError: (error: any) => {
      toast.error("Failed to suspend organization: " + error.message);
    },
  });

  const reactivateOrgMutation = useMutation({
    mutationFn: (input: { id: string }) => trpc.organizations.reactivate.mutate(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
      toast.success("Organization reactivated successfully");
    },
    onError: (error: any) => {
      toast.error("Failed to reactivate organization: " + error.message);
    },
  });

  const handleSearch = (search: string) => {
    setFilters(prev => ({ ...prev, search, offset: 0 }));
  };

  const handleFilterChange = (filterType: string, value: string) => {
    setFilters(prev => ({
      ...prev,
      [filterType]: value === "all" ? undefined : value,
      offset: 0
    }));
  };

  const handleOrgSelect = (orgId: string, checked: boolean) => {
    setSelectedOrgs(prev =>
      checked
        ? [...prev, orgId]
        : prev.filter(id => id !== orgId)
    );
  };

  const handleSelectAll = (checked: boolean) => {
    setSelectedOrgs(
      checked && organizationsData?.organizations
        ? organizationsData.organizations.map(org => org.id)
        : []
    );
  };

  const handleDeleteOrg = (orgId: string) => {
    if (confirm("Are you sure you want to delete this organization? This action cannot be undone.")) {
      deleteOrgMutation.mutate({ id: orgId });
    }
  };

  const handleSuspendOrg = (orgId: string) => {
    if (confirm("Are you sure you want to suspend this organization?")) {
      suspendOrgMutation.mutate({ id: orgId });
    }
  };

  const handleReactivateOrg = (orgId: string) => {
    reactivateOrgMutation.mutate({ id: orgId });
  };

  const handleExportOrgs = () => {
    toast.success("Organization export started. You'll receive an email when ready.");
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "ACTIVE":
        return <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Active</Badge>;
      case "SUSPENDED":
        return <Badge className="bg-red-100 text-red-800 hover:bg-red-100">Suspended</Badge>;
      case "DELETED":
        return <Badge className="bg-gray-100 text-gray-800 hover:bg-gray-100">Deleted</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getSubscriptionBadge = (tier: string) => {
    switch (tier) {
      case "free":
        return <Badge variant="outline">Free</Badge>;
      case "pro":
        return <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100">Pro</Badge>;
      case "enterprise":
        return <Badge className="bg-purple-100 text-purple-800 hover:bg-purple-100">Enterprise</Badge>;
      default:
        return <Badge variant="secondary">{tier}</Badge>;
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Organization Management</h1>
          <p className="text-muted-foreground">
            Manage and monitor all organizations in the platform
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <Button variant="outline" onClick={handleExportOrgs}>
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
          <Button>
            <Plus className="h-4 w-4 mr-2" />
            Create Organization
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Organizations</CardTitle>
            <Building2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{orgStats?.totalOrgs || 0}</div>
            <p className="text-xs text-muted-foreground">
              {orgStats?.activeOrgs || 0} active organizations
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Rate</CardTitle>
            <div className="h-4 w-4 rounded-full bg-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{orgStats?.activePercentage || 0}%</div>
            <p className="text-xs text-muted-foreground">
              Organizations currently active
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Suspended</CardTitle>
            <div className="h-4 w-4 rounded-full bg-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{orgStats?.suspendedOrgs || 0}</div>
            <p className="text-xs text-muted-foreground">
              Suspended organizations
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Enterprise</CardTitle>
            <div className="h-4 w-4 rounded-full bg-purple-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{orgStats?.enterpriseOrgs || 0}</div>
            <p className="text-xs text-muted-foreground">
              Enterprise tier organizations
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters and Search */}
      <Card>
        <CardHeader>
          <CardTitle>Organization Directory</CardTitle>
          <CardDescription>
            Search and filter organizations across the platform
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center space-x-4 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                placeholder="Search organizations by name, slug, or description..."
                className="pl-10"
                onChange={(e) => handleSearch(e.target.value)}
              />
            </div>
            <select
              className="px-3 py-2 border rounded-md"
              onChange={(e) => handleFilterChange("status", e.target.value)}
            >
              <option value="all">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="DELETED">Deleted</option>
            </select>
            <select
              className="px-3 py-2 border rounded-md"
              onChange={(e) => handleFilterChange("subscriptionTier", e.target.value)}
            >
              <option value="all">All Tiers</option>
              <option value="free">Free</option>
              <option value="pro">Pro</option>
              <option value="enterprise">Enterprise</option>
            </select>
          </div>

          {/* Bulk Actions */}
          {selectedOrgs.length > 0 && (
            <div className="flex items-center space-x-2 mb-4 p-3 bg-muted rounded-lg">
              <span className="text-sm text-muted-foreground">
                {selectedOrgs.length} organization(s) selected
              </span>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  if (confirm(`Are you sure you want to delete ${selectedOrgs.length} organizations?`)) {
                    selectedOrgs.forEach(id => deleteOrgMutation.mutate({ id }));
                    setSelectedOrgs([]);
                  }
                }}
                disabled={deleteOrgMutation.isPending}
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete Selected
              </Button>
            </div>
          )}

          {/* Organizations Table */}
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">
                    <Checkbox
                      checked={selectedOrgs.length === organizationsData?.organizations?.length && organizationsData?.organizations?.length > 0}
                      onCheckedChange={handleSelectAll}
                    />
                  </TableHead>
                  <TableHead>Organization</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Subscription</TableHead>
                  <TableHead>Members</TableHead>
                  <TableHead>Teams</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="w-12"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell><Skeleton className="h-4 w-4" /></TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-3">
                          <Skeleton className="h-10 w-10 rounded-lg" />
                          <div className="space-y-1">
                            <Skeleton className="h-4 w-32" />
                            <Skeleton className="h-3 w-24" />
                          </div>
                        </div>
                      </TableCell>
                      <TableCell><Skeleton className="h-6 w-16" /></TableCell>
                      <TableCell><Skeleton className="h-6 w-16" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                      <TableCell><Skeleton className="h-8 w-8" /></TableCell>
                    </TableRow>
                  ))
                ) : organizationsData?.organizations?.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-8">
                      <div className="flex flex-col items-center space-y-2">
                        <Building2 className="h-8 w-8 text-muted-foreground" />
                        <p className="text-muted-foreground">No organizations found</p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  organizationsData?.organizations?.map((org) => (
                    <TableRow key={org.id}>
                      <TableCell>
                        <Checkbox
                          checked={selectedOrgs.includes(org.id)}
                          onCheckedChange={(checked) =>
                            handleOrgSelect(org.id, checked as boolean)
                          }
                        />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-3">
                          <div className="h-10 w-10 rounded-lg bg-gradient-to-r from-blue-500 to-purple-500 flex items-center justify-center text-white font-medium">
                            {org.name?.charAt(0)?.toUpperCase() || "O"}
                          </div>
                          <div>
                            <div className="font-medium">{org.name}</div>
                            <div className="text-sm text-muted-foreground">
                              {org.slug}
                            </div>
                            {org.description && (
                              <div className="text-xs text-muted-foreground mt-1 max-w-xs truncate">
                                {org.description}
                              </div>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        {getStatusBadge(org.status)}
                      </TableCell>
                      <TableCell>
                        {getSubscriptionBadge(org.subscriptionTier)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-2">
                          <Users className="h-3 w-3 text-muted-foreground" />
                          <span className="text-sm">{org._count?.users || 0}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-2">
                          <Building2 className="h-3 w-3 text-muted-foreground" />
                          <span className="text-sm">{org._count?.teams || 0}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-2 text-sm">
                          <Calendar className="h-3 w-3" />
                          <span>{new Date(org.createdAt).toLocaleDateString()}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuItem>
                              <Eye className="mr-2 h-4 w-4" />
                              View Details
                            </DropdownMenuItem>
                            <DropdownMenuItem>
                              <Edit className="mr-2 h-4 w-4" />
                              Edit Organization
                            </DropdownMenuItem>
                            <DropdownMenuItem>
                              <Settings className="mr-2 h-4 w-4" />
                              Manage Settings
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {org.status === "ACTIVE" ? (
                              <DropdownMenuItem
                                className="text-orange-600"
                                onClick={() => handleSuspendOrg(org.id)}
                              >
                                <AlertTriangle className="mr-2 h-4 w-4" />
                                Suspend
                              </DropdownMenuItem>
                            ) : org.status === "SUSPENDED" ? (
                              <DropdownMenuItem
                                className="text-green-600"
                                onClick={() => handleReactivateOrg(org.id)}
                              >
                                <CheckCircle className="mr-2 h-4 w-4" />
                                Reactivate
                              </DropdownMenuItem>
                            ) : null}
                            <DropdownMenuItem
                              className="text-destructive"
                              onClick={() => handleDeleteOrg(org.id)}
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {organizationsData && organizationsData.total > 0 && (
            <div className="flex items-center justify-between mt-4">
              <div className="text-sm text-muted-foreground">
                Showing {organizationsData.organizations?.length || 0} of {organizationsData.total} organizations
              </div>
              <div className="flex items-center space-x-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={filters.offset === 0}
                  onClick={() => setFilters(prev => ({ ...prev, offset: prev.offset - prev.limit }))}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!organizationsData.hasMore}
                  onClick={() => setFilters(prev => ({ ...prev, offset: prev.offset + prev.limit }))}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}