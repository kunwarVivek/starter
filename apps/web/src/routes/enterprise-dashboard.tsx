import { createFileRoute } from '@tanstack/react-router'
import { EnterpriseDashboard } from '@/components/enterprise/EnterpriseDashboard'

export const Route = createFileRoute('/enterprise-dashboard')({
  component: EnterpriseDashboardRoute,
  validateSearch: (search: Record<string, unknown>) => ({
    organizationId: (search.organizationId as string) || '',
  }),
})

function EnterpriseDashboardRoute() {
  const { organizationId } = Route.useSearch()

  if (!organizationId) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <h2 className="text-2xl font-semibold mb-2">Enterprise Dashboard</h2>
          <p className="text-muted-foreground mb-4">
            Please select an organization to view the enterprise dashboard.
          </p>
        </div>
      </div>
    )
  }

  return <EnterpriseDashboard organizationId={organizationId} />
}