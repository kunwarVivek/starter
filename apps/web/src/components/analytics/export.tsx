import React from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Download, FileText, Image, Table } from "lucide-react";
import { toast } from "sonner";

export interface ExportData {
  headers: string[];
  data: (string | number)[][];
  filename?: string;
}

export interface ExportOptions {
  format: "csv" | "json" | "pdf" | "excel" | "png" | "svg";
  includeCharts?: boolean;
  dateRange?: {
    start: Date;
    end: Date;
  };
}

export interface ExportComponentProps {
  data: ExportData;
  title?: string;
  chartRef?: React.RefObject<any>;
  onExport?: (format: ExportOptions['format']) => void;
}

export const ExportButton: React.FC<ExportComponentProps> = ({
  data,
  title = "Export Data",
  chartRef,
  onExport,
}) => {
  const handleExport = async (format: ExportOptions['format']) => {
    try {
      switch (format) {
        case "csv":
          exportToCSV(data);
          break;
        case "json":
          exportToJSON(data);
          break;
        case "excel":
          exportToExcel(data);
          break;
        case "pdf":
          await exportToPDF(data, title, chartRef);
          break;
        case "png":
          await exportChartAsImage("png", chartRef);
          break;
        case "svg":
          await exportChartAsImage("svg", chartRef);
          break;
      }

      if (onExport) {
        onExport(format);
      }

      toast.success(`Data exported as ${format.toUpperCase()}`);
    } catch (error) {
      console.error("Export failed:", error);
      toast.error("Export failed. Please try again.");
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm">
          <Download className="h-4 w-4 mr-2" />
          Export
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => handleExport("csv")}>
          <Table className="h-4 w-4 mr-2" />
          Export as CSV
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleExport("excel")}>
          <Table className="h-4 w-4 mr-2" />
          Export as Excel
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleExport("json")}>
          <FileText className="h-4 w-4 mr-2" />
          Export as JSON
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => handleExport("pdf")}>
          <FileText className="h-4 w-4 mr-2" />
          Export as PDF
        </DropdownMenuItem>
        {chartRef && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => handleExport("png")}>
              <Image className="h-4 w-4 mr-2" />
              Export Chart as PNG
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleExport("svg")}>
              <Image className="h-4 w-4 mr-2" />
              Export Chart as SVG
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

// CSV Export
export const exportToCSV = (data: ExportData) => {
  const csvContent = [
    data.headers.join(","),
    ...data.data.map(row =>
      row.map(cell => {
        const cellStr = String(cell);
        // Escape cells that contain commas or quotes
        if (cellStr.includes(",") || cellStr.includes('"')) {
          return `"${cellStr.replace(/"/g, '""')}"`;
        }
        return cellStr;
      }).join(",")
    ),
  ].join("\n");

  downloadFile(csvContent, "text/csv", `${data.filename || "export"}.csv`);
};

// JSON Export
export const exportToJSON = (data: ExportData) => {
  const jsonData = {
    title: data.filename || "Export",
    exportedAt: new Date().toISOString(),
    headers: data.headers,
    data: data.data,
  };

  const jsonContent = JSON.stringify(jsonData, null, 2);
  downloadFile(jsonContent, "application/json", `${data.filename || "export"}.json`);
};

// Excel Export (CSV with Excel formatting)
export const exportToExcel = (data: ExportData) => {
  // Create Excel-compatible CSV with proper formatting
  const csvContent = [
    data.headers.join(","),
    ...data.data.map(row =>
      row.map(cell => {
        const cellStr = String(cell);
        // Excel-specific escaping
        if (cellStr.includes(",") || cellStr.includes('"') || cellStr.includes("\n")) {
          return `"${cellStr.replace(/"/g, '""')}"`;
        }
        return cellStr;
      }).join(",")
    ),
  ].join("\n");

  // Add BOM for Excel UTF-8 recognition
  const BOM = "\uFEFF";
  downloadFile(BOM + csvContent, "text/csv;charset=utf-8;", `${data.filename || "export"}.csv`);
};

// PDF Export (requires jsPDF)
export const exportToPDF = async (
  data: ExportData,
  title: string,
  chartRef?: React.RefObject<any>
) => {
  try {
    // Dynamic import to avoid bundling issues
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF();

    // Add title
    pdf.setFontSize(16);
    pdf.text(title, 20, 20);

    // Add export info
    pdf.setFontSize(10);
    pdf.text(`Exported on: ${new Date().toLocaleString()}`, 20, 30);

    // Add table
    let yPosition = 50;

    // Headers
    pdf.setFontSize(12);
    pdf.setFont("helvetica", "bold");
    data.headers.forEach((header, index) => {
      pdf.text(header, 20 + index * 40, yPosition);
    });

    yPosition += 10;

    // Data rows
    pdf.setFont("helvetica", "normal");
    data.data.slice(0, 20).forEach((row) => { // Limit to 20 rows for PDF
      if (yPosition > 270) { // New page if needed
        pdf.addPage();
        yPosition = 20;
      }

      row.forEach((cell, index) => {
        const cellText = String(cell);
        pdf.text(cellText.substring(0, 15), 20 + index * 40, yPosition); // Truncate long text
      });

      yPosition += 8;
    });

    // Add chart if available
    if (chartRef?.current) {
      try {
        const canvas = await html2canvas(chartRef.current.container);
        const imgData = canvas.toDataURL("image/png");

        if (yPosition > 200) {
          pdf.addPage();
          yPosition = 20;
        }

        pdf.addImage(imgData, "PNG", 20, yPosition, 170, 100);
      } catch (chartError) {
        console.warn("Could not export chart:", chartError);
      }
    }

    pdf.save(`${data.filename || "export"}.pdf`);
  } catch (error) {
    console.error("PDF export failed:", error);
    throw new Error("PDF export requires jsPDF. Please install it: npm install jspdf");
  }
};

// Chart Image Export
export const exportChartAsImage = async (
  format: "png" | "svg",
  chartRef?: React.RefObject<any>
) => {
  if (!chartRef?.current) {
    throw new Error("Chart reference not provided");
  }

  try {
    const { default: html2canvas } = await import("html2canvas");

    if (format === "png") {
      const canvas = await html2canvas(chartRef.current.container);
      const link = document.createElement("a");
      link.download = "chart.png";
      link.href = canvas.toDataURL();
      link.click();
    } else if (format === "svg") {
      // For SVG export, we'd need to use the chart's SVG export functionality
      // This is a simplified version - in practice, you'd use the charting library's export
      const svgElement = chartRef.current.container.querySelector("svg");
      if (svgElement) {
        const svgData = new XMLSerializer().serializeToString(svgElement);
        const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
        const svgUrl = URL.createObjectURL(svgBlob);
        const downloadLink = document.createElement("a");
        downloadLink.href = svgUrl;
        downloadLink.download = "chart.svg";
        downloadLink.click();
        URL.revokeObjectURL(svgUrl);
      }
    }
  } catch (error) {
    console.error("Chart export failed:", error);
    throw new Error("Chart export requires html2canvas. Please install it: npm install html2canvas");
  }
};

// Utility function to download files
const downloadFile = (content: string, mimeType: string, filename: string) => {
  const blob = new Blob([content], { type: mimeType });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.URL.revokeObjectURL(url);
};

// Bulk export component for multiple datasets
export interface BulkExportProps {
  datasets: Array<{
    data: ExportData;
    title: string;
    chartRef?: React.RefObject<any>;
  }>;
  onComplete?: () => void;
}

export const BulkExportButton: React.FC<BulkExportProps> = ({
  datasets,
  onComplete,
}) => {
  const handleBulkExport = async (format: ExportOptions['format']) => {
    try {
      for (const dataset of datasets) {
        const exportData = { ...dataset.data, filename: dataset.title };

        switch (format) {
          case "csv":
            exportToCSV(exportData);
            break;
          case "excel":
            exportToExcel(exportData);
            break;
          case "json":
            exportToJSON(exportData);
            break;
          case "pdf":
            await exportToPDF(exportData, dataset.title, dataset.chartRef);
            break;
        }

        // Small delay between exports to avoid overwhelming the browser
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      toast.success(`All ${datasets.length} datasets exported as ${format.toUpperCase()}`);
      onComplete?.();
    } catch (error) {
      console.error("Bulk export failed:", error);
      toast.error("Bulk export failed. Please try again.");
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm">
          <Download className="h-4 w-4 mr-2" />
          Bulk Export
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => handleBulkExport("csv")}>
          <Table className="h-4 w-4 mr-2" />
          Export All as CSV
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleBulkExport("excel")}>
          <Table className="h-4 w-4 mr-2" />
          Export All as Excel
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleBulkExport("json")}>
          <FileText className="h-4 w-4 mr-2" />
          Export All as JSON
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleBulkExport("pdf")}>
          <FileText className="h-4 w-4 mr-2" />
          Export All as PDF
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};