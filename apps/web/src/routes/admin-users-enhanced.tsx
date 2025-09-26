import { createFileRoute } from "@tanstack/react-router";
import { EnhancedUserManagement } from "@/components/admin/EnhancedUserManagement";

export const Route = createFileRoute("/admin-users-enhanced")({
  component: EnhancedUserManagement,
  beforeLoad: ({ context }) => {
    // This route should only be accessible to super admins
    // In a real app, you'd check user permissions here
    return {};
  },
});