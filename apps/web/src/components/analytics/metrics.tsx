import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  TrendingUp,
  TrendingDown,
  Users,
  DollarSign,
  Activity,
  AlertTriangle,
  CheckCircle,
  Clock,
  Target,
  Zap,
  Shield,
  Database,
} from "lucide-react";

export interface MetricCardProps {
  title: string;
  value: string | number;
  description?: string;
  icon?: React.ReactNode;
  trend?: {
    value: number;
    label: string;
    type: "positive" | "negative" | "neutral";
  };
  loading?: boolean;
  className?: string;
  onClick?: () => void;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  description,
  icon,
  trend,
  loading = false,
  className = "",
  onClick,
}) => {
  if (loading) {
    return (
      <Card className={className}>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">{title}</CardTitle>
          <Skeleton className="h-4 w-4" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-8 w-20 mb-2" />
          <Skeleton className="h-4 w-32" />
        </CardContent>
      </Card>
    );
  }

  const getTrendIcon = () => {
    if (!trend) return null;

    switch (trend.type) {
      case "positive":
        return <TrendingUp className="h-3 w-3 text-green-500" />;
      case "negative":
        return <TrendingDown className="h-3 w-3 text-red-500" />;
      default:
        return <Activity className="h-3 w-3 text-gray-500" />;
    }
  };

  const getTrendColor = () => {
    if (!trend) return "";

    switch (trend.type) {
      case "positive":
        return "text-green-600 bg-green-100";
      case "negative":
        return "text-red-600 bg-red-100";
      default:
        return "text-gray-600 bg-gray-100";
    }
  };

  return (
    <Card className={`cursor-pointer hover:shadow-md transition-shadow ${className}`} onClick={onClick}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        {icon}
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        <div className="flex items-center justify-between mt-2">
          <p className="text-xs text-muted-foreground">{description}</p>
          {trend && (
            <Badge className={`${getTrendColor()} border-0`}>
              <div className="flex items-center space-x-1">
                {getTrendIcon()}
                <span>{Math.abs(trend.value).toFixed(1)}%</span>
              </div>
            </Badge>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

// Specialized metric cards for different types of data
export const RevenueMetricCard: React.FC<Omit<MetricCardProps, 'icon'>> = (props) => (
  <MetricCard {...props} icon={<DollarSign className="h-4 w-4 text-muted-foreground" />} />
);

export const UserMetricCard: React.FC<Omit<MetricCardProps, 'icon'>> = (props) => (
  <MetricCard {...props} icon={<Users className="h-4 w-4 text-muted-foreground" />} />
);

export const ActivityMetricCard: React.FC<Omit<MetricCardProps, 'icon'>> = (props) => (
  <MetricCard {...props} icon={<Activity className="h-4 w-4 text-muted-foreground" />} />
);

export const SystemMetricCard: React.FC<Omit<MetricCardProps, 'icon'>> = (props) => (
  <MetricCard {...props} icon={<Database className="h-4 w-4 text-muted-foreground" />} />
);

// KPI Overview Component
export interface KPIOverviewProps {
  metrics: Array<{
    key: string;
    title: string;
    value: string | number;
    description: string;
    trend?: MetricCardProps['trend'];
    icon: React.ReactNode;
    color: string;
  }>;
  loading?: boolean;
  title?: string;
  description?: string;
}

export const KPIOverview: React.FC<KPIOverviewProps> = ({
  metrics,
  loading = false,
  title = "Key Performance Indicators",
  description = "Overview of critical business metrics",
}) => {
  if (loading) {
    return (
      <div className="space-y-4">
        <div>
          <Skeleton className="h-8 w-48 mb-2" />
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
        <p className="text-muted-foreground">{description}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {metrics.map((metric) => (
          <MetricCard
            key={metric.key}
            title={metric.title}
            value={metric.value}
            description={metric.description}
            icon={metric.icon}
            trend={metric.trend}
          />
        ))}
      </div>
    </div>
  );
};

// Progress indicator component
export interface ProgressMetricProps {
  label: string;
  value: number;
  max: number;
  format?: (value: number) => string;
  color?: "default" | "success" | "warning" | "destructive";
  showPercentage?: boolean;
  size?: "sm" | "md" | "lg";
}

export const ProgressMetric: React.FC<ProgressMetricProps> = ({
  label,
  value,
  max,
  format = (v) => v.toString(),
  color = "default",
  showPercentage = true,
  size = "md",
}) => {
  const percentage = Math.min((value / max) * 100, 100);

  const getColorClass = () => {
    switch (color) {
      case "success":
        return "bg-green-500";
      case "warning":
        return "bg-yellow-500";
      case "destructive":
        return "bg-red-500";
      default:
        return "bg-blue-500";
    }
  };

  const sizeClasses = {
    sm: "h-2",
    md: "h-3",
    lg: "h-4",
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">{label}</span>
        <div className="flex items-center space-x-2">
          <span className="text-sm text-muted-foreground">
            {format(value)} / {format(max)}
          </span>
          {showPercentage && (
            <span className="text-sm font-medium">{percentage.toFixed(0)}%</span>
          )}
        </div>
      </div>
      <Progress
        value={percentage}
        className={`w-full ${sizeClasses[size]}`}
      />
    </div>
  );
};

// Status indicator component
export interface StatusIndicatorProps {
  status: "operational" | "degraded" | "down" | "maintenance";
  label: string;
  description?: string;
  lastUpdated?: Date;
}

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({
  status,
  label,
  description,
  lastUpdated,
}) => {
  const getStatusConfig = () => {
    switch (status) {
      case "operational":
        return {
          icon: <CheckCircle className="h-4 w-4 text-green-500" />,
          badge: "Operational",
          badgeColor: "bg-green-100 text-green-800",
        };
      case "degraded":
        return {
          icon: <AlertTriangle className="h-4 w-4 text-yellow-500" />,
          badge: "Degraded",
          badgeColor: "bg-yellow-100 text-yellow-800",
        };
      case "down":
        return {
          icon: <AlertTriangle className="h-4 w-4 text-red-500" />,
          badge: "Down",
          badgeColor: "bg-red-100 text-red-800",
        };
      case "maintenance":
        return {
          icon: <Clock className="h-4 w-4 text-blue-500" />,
          badge: "Maintenance",
          badgeColor: "bg-blue-100 text-blue-800",
        };
    }
  };

  const config = getStatusConfig();

  return (
    <div className="flex items-center justify-between p-3 border rounded-lg">
      <div className="flex items-center space-x-3">
        {config.icon}
        <div>
          <p className="font-medium">{label}</p>
          {description && (
            <p className="text-sm text-muted-foreground">{description}</p>
          )}
          {lastUpdated && (
            <p className="text-xs text-muted-foreground">
              Updated {lastUpdated.toLocaleTimeString()}
            </p>
          )}
        </div>
      </div>
      <Badge className={config.badgeColor}>{config.badge}</Badge>
    </div>
  );
};

// Real-time metric component
export interface RealTimeMetricProps {
  value: number;
  label: string;
  format?: (value: number) => string;
  updateInterval?: number;
  trend?: "up" | "down" | "stable";
}

export const RealTimeMetric: React.FC<RealTimeMetricProps> = ({
  value,
  label,
  format = (v) => v.toString(),
  updateInterval = 5000,
  trend = "stable",
}) => {
  const [currentValue, setCurrentValue] = React.useState(value);
  const [previousValue, setPreviousValue] = React.useState(value);

  React.useEffect(() => {
    const interval = setInterval(() => {
      setPreviousValue(currentValue);
      // Simulate real-time updates with small variations
      const variation = (Math.random() - 0.5) * 0.05; // ±2.5% variation
      setCurrentValue(prev => Math.max(0, prev * (1 + variation)));
    }, updateInterval);

    return () => clearInterval(interval);
  }, [currentValue, updateInterval]);

  const change = currentValue - previousValue;
  const changePercentage = previousValue !== 0 ? (change / previousValue) * 100 : 0;

  return (
    <div className="space-y-1">
      <div className="text-2xl font-bold">{format(currentValue)}</div>
      <div className="flex items-center space-x-2">
        <span className="text-sm text-muted-foreground">{label}</span>
        {change !== 0 && (
          <div className={`flex items-center space-x-1 text-xs ${
            change > 0 ? "text-green-600" : "text-red-600"
          }`}>
            {change > 0 ? (
              <TrendingUp className="h-3 w-3" />
            ) : (
              <TrendingDown className="h-3 w-3" />
            )}
            <span>{Math.abs(changePercentage).toFixed(1)}%</span>
          </div>
        )}
      </div>
    </div>
  );
};