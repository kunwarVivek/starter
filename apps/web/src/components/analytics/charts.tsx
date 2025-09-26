import React from "react";
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export interface ChartDataPoint {
  name: string;
  value: number;
  [key: string]: any;
}

export interface ChartProps {
  data: ChartDataPoint[];
  title?: string;
  description?: string;
  loading?: boolean;
  height?: number;
  colors?: string[];
}

const DEFAULT_COLORS = [
  "#8884d8",
  "#82ca9d",
  "#ffc658",
  "#ff7300",
  "#00ff00",
  "#ff00ff",
  "#00ffff",
  "#ff0000",
  "#0000ff",
  "#ffff00",
];

// Line Chart Component
export const AnalyticsLineChart: React.FC<ChartProps & {
  dataKeys: string[];
  showDots?: boolean;
}> = ({
  data,
  title,
  description,
  loading = false,
  height = 300,
  colors = DEFAULT_COLORS,
  dataKeys,
  showDots = true,
}) => {
  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <Skeleton className={`h-[${height}px] w-full`} />
        </CardContent>
      </Card>
    );
  }

  const chartContent = (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="name" />
        <YAxis />
        <Tooltip />
        <Legend />
        {dataKeys.map((key, index) => (
          <Line
            key={key}
            type="monotone"
            dataKey={key}
            stroke={colors[index % colors.length]}
            strokeWidth={2}
            dot={showDots ? { r: 4 } : false}
            activeDot={{ r: 6 }}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );

  if (title || description) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          {chartContent}
        </CardContent>
      </Card>
    );
  }

  return <div style={{ height }}>{chartContent}</div>;
};

// Area Chart Component
export const AnalyticsAreaChart: React.FC<ChartProps & {
  dataKeys: string[];
  stacked?: boolean;
}> = ({
  data,
  title,
  description,
  loading = false,
  height = 300,
  colors = DEFAULT_COLORS,
  dataKeys,
  stacked = false,
}) => {
  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <Skeleton className={`h-[${height}px] w-full`} />
        </CardContent>
      </Card>
    );
  }

  const chartContent = (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="name" />
        <YAxis />
        <Tooltip />
        <Legend />
        {dataKeys.map((key, index) => (
          <Area
            key={key}
            type="monotone"
            dataKey={key}
            stackId={stacked ? "1" : undefined}
            stroke={colors[index % colors.length]}
            fill={colors[index % colors.length]}
            fillOpacity={stacked ? 0.6 : 0.3}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );

  if (title || description) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          {chartContent}
        </CardContent>
      </Card>
    );
  }

  return <div style={{ height }}>{chartContent}</div>;
};

// Bar Chart Component
export const AnalyticsBarChart: React.FC<ChartProps & {
  dataKeys: string[];
  stacked?: boolean;
}> = ({
  data,
  title,
  description,
  loading = false,
  height = 300,
  colors = DEFAULT_COLORS,
  dataKeys,
  stacked = false,
}) => {
  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <Skeleton className={`h-[${height}px] w-full`} />
        </CardContent>
      </Card>
    );
  }

  const chartContent = (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="name" />
        <YAxis />
        <Tooltip />
        <Legend />
        {dataKeys.map((key, index) => (
          <Bar
            key={key}
            dataKey={key}
            stackId={stacked ? "1" : undefined}
            fill={colors[index % colors.length]}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );

  if (title || description) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          {chartContent}
        </CardContent>
      </Card>
    );
  }

  return <div style={{ height }}>{chartContent}</div>;
};

// Pie Chart Component
export const AnalyticsPieChart: React.FC<ChartProps & {
  dataKey?: string;
  showLabels?: boolean;
}> = ({
  data,
  title,
  description,
  loading = false,
  height = 300,
  colors = DEFAULT_COLORS,
  dataKey = "value",
  showLabels = true,
}) => {
  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <Skeleton className={`h-[${height}px] w-full`} />
        </CardContent>
      </Card>
    );
  }

  const chartContent = (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie
          data={data}
          cx="50%"
          cy="50%"
          labelLine={false}
          label={showLabels ? ({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%` : false}
          outerRadius={80}
          fill="#8884d8"
          dataKey={dataKey}
        >
          {data.map((entry, index) => (
            <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
          ))}
        </Pie>
        <Tooltip />
      </PieChart>
    </ResponsiveContainer>
  );

  if (title || description) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          {chartContent}
        </CardContent>
      </Card>
    );
  }

  return <div style={{ height }}>{chartContent}</div>;
};

// Real-time Chart Component
export const AnalyticsRealTimeChart: React.FC<ChartProps & {
  dataKeys: string[];
  maxDataPoints?: number;
  updateInterval?: number;
}> = ({
  data,
  title,
  description,
  loading = false,
  height = 300,
  colors = DEFAULT_COLORS,
  dataKeys,
  maxDataPoints = 50,
  updateInterval = 5000,
}) => {
  const [chartData, setChartData] = React.useState(data.slice(-maxDataPoints));

  React.useEffect(() => {
    const interval = setInterval(() => {
      setChartData(prevData => {
        const newData = [...prevData];
        // Simulate real-time data updates
        dataKeys.forEach(key => {
          if (newData.length > 0) {
            const lastPoint = newData[newData.length - 1];
            const variation = (Math.random() - 0.5) * 0.1; // ±5% variation
            const newValue = Math.max(0, lastPoint[key] * (1 + variation));
            newData[newData.length - 1] = {
              ...lastPoint,
              [key]: newValue,
            };
          }
        });
        return newData.slice(-maxDataPoints);
      });
    }, updateInterval);

    return () => clearInterval(interval);
  }, [dataKeys, maxDataPoints, updateInterval]);

  return (
    <AnalyticsLineChart
      data={chartData}
      title={title}
      description={description}
      loading={loading}
      height={height}
      colors={colors}
      dataKeys={dataKeys}
      showDots={false}
    />
  );
};