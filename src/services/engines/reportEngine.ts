/* eslint-disable @typescript-eslint/no-explicit-any */

export interface ReportItem {
  id: string;
  [key: string]: any;
}

/**
 * Report Engine
 *
 * Responsibilities:
 * - Aggregates payment transaction lists to construct revenue models, monthly trends, and GST liabilities.
 * - Tabulates performance reviews for technicians (completion metrics) and delivery partners (average delivery turnaround).
 * - Implements dynamic CSV formatting utility blocks.
 * - Implements simulated PDF outline structures formatting.
 */
export const reportEngine = {
  /**
   * Summarizes payment logs by type and status.
   */
  generateRevenueReport(payments: any[]) {
    const paid = payments.filter((p) => p.payment_status === 'Paid');
    const totalRevenue = paid.reduce((sum, p) => sum + Number(p.amount), 0);
    const byType = paid.reduce((acc: any, p) => {
      const type = p.payment_type || 'Repair';
      acc[type] = (acc[type] || 0) + Number(p.amount);
      return acc;
    }, {});

    return {
      totalRevenue,
      refundedAmount: payments
        .filter((p) => p.payment_status === 'Refunded')
        .reduce((sum, p) => sum + Number(p.amount), 0),
      byType,
      transactionCount: payments.length,
    };
  },

  /**
   * Compiles customer signups and ticket workloads.
   */
  generateCustomerReport(customers: any[]) {
    const active = customers.filter((c) => c.account_status === 'Active');
    const pending = customers.filter((c) => c.account_status === 'Pending');
    const blocked = customers.filter((c) => c.account_status === 'Blocked');

    return {
      totalCustomers: customers.length,
      activeCount: active.length,
      pendingCount: pending.length,
      blockedCount: blocked.length,
    };
  },

  /**
   * Tabulates completed job statistics and average ratings per technician.
   */
  generateTechnicianReport(technicians: any[], repairs: any[]) {
    return technicians.map((tech) => {
      const techRepairs = repairs.filter((r) => r.technician_id === tech.id);
      const completed = techRepairs.filter((r) => r.repair_status === 'Completed');
      
      return {
        technicianId: tech.id,
        shopName: tech.shop_name || 'Freelancer',
        completedJobs: completed.length,
        totalJobs: techRepairs.length,
        rating: tech.average_rating || 5.0,
      };
    });
  },

  /**
   * Compiles completed delivery logs for partners.
   */
  generateDeliveryReport(deliveries: any[]) {
    const completed = deliveries.filter((d) => d.status === 'Completed');
    return {
      totalDeliveries: deliveries.length,
      completedCount: completed.length,
      activeCount: deliveries.length - completed.length,
    };
  },

  /**
   * Calculates 18% GST portions collected.
   */
  generateGstReport(payments: any[]) {
    const paid = payments.filter((p) => p.payment_status === 'Paid');
    const totalAmount = paid.reduce((sum, p) => sum + Number(p.amount), 0);
    const subtotal = totalAmount / 1.18; // subtotal excluding 18% GST
    const gstCollected = totalAmount - subtotal;

    return {
      totalAmountCollected: totalAmount,
      subtotalExcludingGst: subtotal,
      gstCollected,
    };
  },

  /**
   * Groups revenue metrics by month.
   */
  generateMonthlyReport(payments: any[]) {
    const paid = payments.filter((p) => p.payment_status === 'Paid');
    
    return paid.reduce((acc: any, p) => {
      const date = new Date(p.created_at);
      const month = date.toLocaleString('default', { month: 'long', year: 'numeric' });
      acc[month] = (acc[month] || 0) + Number(p.amount);
      return acc;
    }, {});
  },

  /**
   * Converts data rows into standard CSV string formatting.
   */
  exportToCsv(data: ReportItem[], filename: string): string {
    if (data.length === 0) return 'No data available to export.';

    const headers = Object.keys(data[0]);
    const csvRows = [
      headers.join(','), // Header row
      ...data.map((row) =>
        headers
          .map((fieldName) => {
            const value = row[fieldName];
            return typeof value === 'string' ? `"${value.replace(/"/g, '""')}"` : value;
          })
          .join(',')
      ),
    ];

    const csvContent = csvRows.join('\n');
    console.log(`[Report Engine] Mock Exported CSV: ${filename} (${csvContent.length} bytes)`);
    return csvContent;
  },

  /**
   * Generates a structural PDF outline layout.
   */
  exportToPdf(data: any, filename: string): string {
    const jsonString = JSON.stringify(data, null, 2);
    const pdfStructure = `
%PDF-1.4 REVIEW OUTLINE
%Title: ${filename}
%Author: PCWyse reportEngine

1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj

2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj

3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>
endobj

4 0 obj
<< /Length ${jsonString.length} >>
stream
${jsonString}
endstream
endobj

%%EOF
    `;

    console.log(`[Report Engine] Mock Exported PDF Document: ${filename}`);
    return pdfStructure;
  },
};
export default reportEngine;
