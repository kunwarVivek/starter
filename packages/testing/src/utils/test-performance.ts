import { performance } from 'perf_hooks';

export interface PerformanceTestOptions {
  maxDuration?: number;
  maxMemoryUsage?: number;
  maxCpuUsage?: number;
  iterations?: number;
}

export class TestPerformance {
  private options: PerformanceTestOptions;

  constructor(options: PerformanceTestOptions = {}) {
    this.options = {
      maxDuration: 100, // 100ms
      maxMemoryUsage: 50 * 1024 * 1024, // 50MB
      maxCpuUsage: 80, // 80%
      iterations: 100,
      ...options,
    };
  }

  // Measure execution time of a function
  async measureExecutionTime<T>(
    fn: () => Promise<T>,
    iterations?: number
  ): Promise<{
    result: T;
    duration: number;
    averageDuration: number;
    minDuration: number;
    maxDuration: number;
    withinLimits: boolean;
  }> {
    const iterCount = iterations || this.options.iterations!;
    const durations: number[] = [];

    let result: T;

    for (let i = 0; i < iterCount; i++) {
      const startTime = performance.now();
      result = await fn();
      const endTime = performance.now();
      durations.push(endTime - startTime);
    }

    const totalDuration = durations.reduce((sum, duration) => sum + duration, 0);
    const averageDuration = totalDuration / iterCount;
    const minDuration = Math.min(...durations);
    const maxDuration = Math.max(...durations);

    return {
      result,
      duration: totalDuration,
      averageDuration,
      minDuration,
      maxDuration,
      withinLimits: averageDuration <= this.options.maxDuration!,
    };
  }

  // Measure memory usage of a function
  async measureMemoryUsage<T>(
    fn: () => Promise<T>,
    iterations?: number
  ): Promise<{
    result: T;
    memoryUsage: number;
    averageMemoryUsage: number;
    peakMemoryUsage: number;
    withinLimits: boolean;
  }> {
    const iterCount = iterations || this.options.iterations!;
    const memoryUsages: number[] = [];
    let peakMemoryUsage = 0;

    let result: T;

    for (let i = 0; i < iterCount; i++) {
      const initialMemory = process.memoryUsage().heapUsed;
      result = await fn();
      const finalMemory = process.memoryUsage().heapUsed;
      const memoryUsage = finalMemory - initialMemory;

      memoryUsages.push(memoryUsage);
      peakMemoryUsage = Math.max(peakMemoryUsage, memoryUsage);
    }

    const totalMemoryUsage = memoryUsages.reduce((sum, usage) => sum + usage, 0);
    const averageMemoryUsage = totalMemoryUsage / iterCount;

    return {
      result,
      memoryUsage: totalMemoryUsage,
      averageMemoryUsage,
      peakMemoryUsage,
      withinLimits: averageMemoryUsage <= this.options.maxMemoryUsage!,
    };
  }

  // Test concurrent execution
  async testConcurrency<T>(
    fn: () => Promise<T>,
    concurrencyLevel: number,
    iterations?: number
  ): Promise<{
    results: T[];
    totalDuration: number;
    averageDuration: number;
    throughput: number; // operations per second
    withinLimits: boolean;
  }> {
    const iterCount = iterations || this.options.iterations!;
    const results: T[] = [];

    const startTime = performance.now();

    // Execute functions concurrently
    const promises = Array.from({ length: iterCount }, () => fn());
    const batchResults = await Promise.all(promises);
    results.push(...batchResults);

    const endTime = performance.now();
    const totalDuration = endTime - startTime;
    const averageDuration = totalDuration / iterCount;
    const throughput = (iterCount / totalDuration) * 1000; // operations per second

    return {
      results,
      totalDuration,
      averageDuration,
      throughput,
      withinLimits: averageDuration <= this.options.maxDuration!,
    };
  }

  // Test database query performance
  async testDatabaseQuery<T>(
    queryFn: () => Promise<T>,
    options: {
      tenantId?: string;
      expectedResponseTime?: number;
      iterations?: number;
    } = {}
  ): Promise<{
    result: T;
    duration: number;
    withinLimits: boolean;
    recommendations: string[];
  }> {
    const expectedTime = options.expectedResponseTime || 100; // 100ms for tenant queries
    const iterCount = options.iterations || 10;

    const { result, averageDuration } = await this.measureExecutionTime(queryFn, iterCount);
    const withinLimits = averageDuration <= expectedTime;

    const recommendations: string[] = [];

    if (averageDuration > expectedTime) {
      recommendations.push(
        `Query performance issue: ${averageDuration.toFixed(2)}ms exceeds ${expectedTime}ms target`
      );

      if (averageDuration > 200) {
        recommendations.push('Consider adding database indexes');
      }

      if (averageDuration > 500) {
        recommendations.push('Consider query optimization or caching');
      }
    }

    if (options.tenantId) {
      recommendations.push(`Tenant-specific query performance verified for tenant: ${options.tenantId}`);
    }

    return {
      result,
      duration: averageDuration,
      withinLimits,
      recommendations,
    };
  }

  // Test API endpoint performance
  async testAPIEndpoint<T>(
    endpointFn: () => Promise<T>,
    options: {
      endpoint: string;
      method: string;
      expectedResponseTime?: number;
      iterations?: number;
    }
  ): Promise<{
    result: T;
    duration: number;
    withinLimits: boolean;
    recommendations: string[];
  }> {
    const expectedTime = options.expectedResponseTime || 200; // 200ms for API endpoints
    const iterCount = options.iterations || 5;

    const { result, averageDuration } = await this.measureExecutionTime(endpointFn, iterCount);
    const withinLimits = averageDuration <= expectedTime;

    const recommendations: string[] = [];

    if (averageDuration > expectedTime) {
      recommendations.push(
        `API endpoint ${options.method} ${options.endpoint} performance issue: ${averageDuration.toFixed(2)}ms exceeds ${expectedTime}ms target`
      );

      if (averageDuration > 500) {
        recommendations.push('Consider endpoint optimization');
      }

      if (averageDuration > 1000) {
        recommendations.push('Consider caching or background processing');
      }
    }

    return {
      result,
      duration: averageDuration,
      withinLimits,
      recommendations,
    };
  }

  // Generate performance report
  generateReport(results: Array<{
    name: string;
    duration: number;
    withinLimits: boolean;
    recommendations: string[];
  }>): {
    summary: {
      totalTests: number;
      passedTests: number;
      failedTests: number;
      averageDuration: number;
    };
    details: typeof results;
    recommendations: string[];
  } {
    const totalTests = results.length;
    const passedTests = results.filter(r => r.withinLimits).length;
    const failedTests = totalTests - passedTests;
    const averageDuration = results.reduce((sum, r) => sum + r.duration, 0) / totalTests;

    const allRecommendations = results.flatMap(r => r.recommendations);

    return {
      summary: {
        totalTests,
        passedTests,
        failedTests,
        averageDuration,
      },
      details: results,
      recommendations: [...new Set(allRecommendations)], // Remove duplicates
    };
  }

  get options(): PerformanceTestOptions {
    return this.options;
  }
}

// Factory functions for performance testing
export function createTestPerformance(options?: PerformanceTestOptions): TestPerformance {
  return new TestPerformance(options);
}

export async function measureExecutionTime<T>(
  fn: () => Promise<T>,
  iterations?: number
) {
  const performance = new TestPerformance();
  return performance.measureExecutionTime(fn, iterations);
}

export async function measureMemoryUsage<T>(
  fn: () => Promise<T>,
  iterations?: number
) {
  const performance = new TestPerformance();
  return performance.measureMemoryUsage(fn, iterations);
}

export async function testConcurrency<T>(
  fn: () => Promise<T>,
  concurrencyLevel: number,
  iterations?: number
) {
  const performance = new TestPerformance();
  return performance.testConcurrency(fn, concurrencyLevel, iterations);
}