import { createFileRoute } from "@tanstack/react-router";
import { AdvancedAnalyticsDashboard } from "@/components/analytics/AdvancedAnalyticsDashboard";

export const Route = createFileRoute("/admin-analytics-advanced")({
  component: AdvancedAnalyticsDashboard,
  beforeLoad: ({ context }) => {
    // This route should only be accessible to super admins
    // In a real app, you'd check user permissions here
    return {};
  },
});