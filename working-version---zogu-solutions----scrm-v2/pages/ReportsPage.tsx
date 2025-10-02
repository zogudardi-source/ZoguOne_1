import React, { useState, useCallback, useEffect } from 'react';
import { supabase } from '../services/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useRefresh } from '../contexts/RefreshContext';
import { Customer, Visit, VisitExpense, VisitProduct } from '../types';

interface SalesByCustomer {
  customerName: string;
  totalSales: number;
}

interface VisitSpendingByCustomer {
    customerName: string;
    totalSpending: number;
}

interface UsedProduct {
    productName: string;
    totalQuantity: number;
}

interface ReportData {
  profitLoss: {
    revenue: number;
    expenses: number;
    profit: number;
  };
  salesByCustomer: SalesByCustomer[];
  taxSummary: {
    collected: number;
  };
  visitSpendingByCustomer: VisitSpendingByCustomer[];
  mostUsedProducts: UsedProduct[];
}

const ReportsPage: React.FC = () => {
  const { user, profile } = useAuth();
  const { t } = useLanguage();
  const { refreshKey } = useRefresh();
  const [loading, setLoading] = useState(false);
  const [reportData, setReportData] = useState<ReportData | null>(null);

  const today = new Date();
  const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];
  const lastDayOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().split('T')[0];

  const [startDate, setStartDate] = useState(firstDayOfMonth);
  const [endDate, setEndDate] = useState(lastDayOfMonth);

  const generateReport = useCallback(async () => {
    if (!user || !profile) return;
    setLoading(true);
    setReportData(null);
    
    const isSuperAdmin = profile.role === 'super_admin';
    const orgFilter = (query: any) => !isSuperAdmin ? query.eq('org_id', profile.org_id) : query;

    // --- FINANCIAL REPORTS ---
    const { data: invoices } = await orgFilter(supabase
      .from('invoices')
      .select('id, total_amount, customer_id, customers(name)')
      .eq('status', 'paid')
      .gte('issue_date', startDate)
      .lte('issue_date', endDate)
    );
    const { data: expenses } = await orgFilter(supabase
      .from('expenses')
      .select('amount')
      .gte('expense_date', startDate)
      .lte('expense_date', endDate)
    );

    const totalRevenue = (invoices || []).reduce((sum, inv) => sum + inv.total_amount, 0);
    const totalExpenses = (expenses || []).reduce((sum, exp) => sum + exp.amount, 0);
    const profit = totalRevenue - totalExpenses;

    const customerSales: { [key: string]: number } = {};
    (invoices || []).forEach(inv => {
      const customerName = inv.customers?.name || 'Unknown Customer';
      customerSales[customerName] = (customerSales[customerName] || 0) + inv.total_amount;
    });
    const salesByCustomer = Object.entries(customerSales)
      .map(([customerName, totalSales]) => ({ customerName, totalSales }))
      .sort((a, b) => b.totalSales - a.totalSales);

    let totalVatCollected = 0;
    if (invoices && invoices.length > 0) {
      const { data: items } = await supabase.from('invoice_items').select('quantity, unit_price, vat_rate').in('invoice_id', invoices.map(i => i.id));
      totalVatCollected = (items || []).reduce((sum, item) => sum + (item.quantity * item.unit_price * (item.vat_rate / 100)), 0);
    }
    
    // --- VISIT REPORTS ---
    const { data: visits } = await orgFilter(supabase
        .from('visits')
        .select('id, customer_id, customers(name)')
        .gte('visit_date', startDate)
        .lte('visit_date', endDate)
    );

    let visitSpendingByCustomer: VisitSpendingByCustomer[] = [];
    let mostUsedProducts: UsedProduct[] = [];
    
    if (visits && visits.length > 0) {
        const visitIds = visits.map(v => v.id);
        // Fix: Select all columns from related tables to ensure correct TypeScript inference.
        const { data: visitExpenses } = await supabase.from('visit_expenses').select('*, expenses(*)').in('visit_id', visitIds);
        const { data: visitProducts } = await supabase.from('visit_products').select('*, products(*)').in('visit_id', visitIds);
        
        const customerSpendMap: { [key: string]: number } = {};
        const productUsageMap: { [key: string]: number } = {};

        (visitExpenses || []).forEach(ve => {
            const visit = visits.find(v => v.id === ve.visit_id);
            if (visit && ve.expenses) {
                const customerName = visit.customers?.name || 'Unknown';
                customerSpendMap[customerName] = (customerSpendMap[customerName] || 0) + ve.expenses.amount;
            }
        });
        visitSpendingByCustomer = Object.entries(customerSpendMap).map(([customerName, totalSpending]) => ({ customerName, totalSpending })).sort((a,b) => b.totalSpending - a.totalSpending);

        (visitProducts || []).forEach(vp => {
            if (vp.products) {
                const productName = vp.products.name;
                productUsageMap[productName] = (productUsageMap[productName] || 0) + vp.quantity;
            }
        });
        mostUsedProducts = Object.entries(productUsageMap).map(([productName, totalQuantity]) => ({ productName, totalQuantity })).sort((a,b) => b.totalQuantity - a.totalQuantity);
    }


    setReportData({
      profitLoss: { revenue: totalRevenue, expenses: totalExpenses, profit },
      salesByCustomer,
      taxSummary: { collected: totalVatCollected },
      visitSpendingByCustomer,
      mostUsedProducts,
    });

    setLoading(false);
  }, [user, profile, startDate, endDate]);

  useEffect(() => {
    // If a refresh is triggered and a report is already displayed, re-generate it.
    if (refreshKey > 0 && reportData) {
      generateReport();
    }
  }, [refreshKey]);


  const ReportCard: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
      <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">{title}</h2>
      {children}
    </div>
  );

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{t('reports')}</h1>
      
      {/* Date Range Selector */}
      <div className="p-6 bg-white rounded-lg shadow-md dark:bg-gray-800 flex flex-col md:flex-row items-center gap-4">
        <div className="flex-1 w-full">
          <label htmlFor="start_date" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Start Date</label>
          <input type="date" id="start_date" value={startDate} onChange={e => setStartDate(e.target.value)} className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm dark:bg-gray-700 dark:border-gray-600"/>
        </div>
        <div className="flex-1 w-full">
          <label htmlFor="end_date" className="block text-sm font-medium text-gray-700 dark:text-gray-300">End Date</label>
          <input type="date" id="end_date" value={endDate} onChange={e => setEndDate(e.target.value)} className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm dark:bg-gray-700 dark:border-gray-600"/>
        </div>
        <button
          onClick={generateReport}
          disabled={loading}
          className="w-full md:w-auto mt-4 md:mt-0 px-6 py-2.5 text-sm font-medium text-white bg-primary-600 border border-transparent rounded-md shadow-sm hover:bg-primary-700 disabled:bg-primary-300"
        >
          {loading ? 'Generating...' : 'Generate Report'}
        </button>
      </div>

      {loading && <div className="text-center p-8">Generating report...</div>}

      {reportData && (
        <div className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <ReportCard title="Profit & Loss">
                    <div className="space-y-3">
                    <div className="flex justify-between items-baseline">
                        <p className="text-gray-600 dark:text-gray-400">Total Revenue</p>
                        <p className="text-2xl font-semibold text-green-600">€{reportData.profitLoss.revenue.toFixed(2)}</p>
                    </div>
                    <div className="flex justify-between items-baseline">
                        <p className="text-gray-600 dark:text-gray-400">Total Expenses</p>
                        <p className="text-2xl font-semibold text-red-600">- €{reportData.profitLoss.expenses.toFixed(2)}</p>
                    </div>
                    <hr className="border-gray-200 dark:border-gray-600 my-2" />
                    <div className="flex justify-between items-baseline">
                        <p className="font-bold text-gray-800 dark:text-gray-200">Net Profit</p>
                        <p className={`text-3xl font-bold ${reportData.profitLoss.profit >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                        €{reportData.profitLoss.profit.toFixed(2)}
                        </p>
                    </div>
                    </div>
                </ReportCard>
                 <ReportCard title="Tax Summary">
                    <div className="space-y-3">
                    <div className="flex justify-between items-baseline">
                        <p className="text-gray-600 dark:text-gray-400">VAT Collected</p>
                        <p className="text-2xl font-semibold text-blue-600">€{reportData.taxSummary.collected.toFixed(2)}</p>
                    </div>
                    <p className="text-xs text-gray-400 italic pt-4">VAT Paid from expenses is not yet tracked.</p>
                    </div>
                </ReportCard>
                 <ReportCard title="Sales by Customer">
                    <div className="overflow-auto max-h-60">
                        <table className="min-w-full">
                            <tbody>
                                {reportData.salesByCustomer.length > 0 ? reportData.salesByCustomer.map(item => (
                                    <tr key={item.customerName} className="border-b border-gray-100 dark:border-gray-700">
                                        <td className="py-2 pr-4 text-gray-900 dark:text-gray-100">{item.customerName}</td>
                                        <td className="py-2 pl-4 text-right text-gray-600 dark:text-gray-300">€{item.totalSales.toFixed(2)}</td>
                                    </tr>
                                )) : (
                                    <tr><td colSpan={2} className="py-4 text-center text-gray-500">No sales data.</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                 </ReportCard>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <ReportCard title={t('totalVisitSpendingByCustomer')}>
                     <div className="overflow-auto max-h-60">
                        <table className="min-w-full">
                            <tbody>
                                {reportData.visitSpendingByCustomer.length > 0 ? reportData.visitSpendingByCustomer.map(item => (
                                    <tr key={item.customerName} className="border-b border-gray-100 dark:border-gray-700">
                                        <td className="py-2 pr-4 text-gray-900 dark:text-gray-100">{item.customerName}</td>
                                        <td className="py-2 pl-4 text-right text-gray-600 dark:text-gray-300">€{item.totalSpending.toFixed(2)}</td>
                                    </tr>
                                )) : (
                                    <tr><td colSpan={2} className="py-4 text-center text-gray-500">No visit spending data.</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </ReportCard>
                 <ReportCard title={t('mostUsedProductsInVisits')}>
                     <div className="overflow-auto max-h-60">
                        <table className="min-w-full">
                            <tbody>
                                {reportData.mostUsedProducts.length > 0 ? reportData.mostUsedProducts.map(item => (
                                    <tr key={item.productName} className="border-b border-gray-100 dark:border-gray-700">
                                        <td className="py-2 pr-4 text-gray-900 dark:text-gray-100">{item.productName}</td>
                                        <td className="py-2 pl-4 text-right text-gray-600 dark:text-gray-300">{item.totalQuantity} units</td>
                                    </tr>
                                )) : (
                                    <tr><td colSpan={2} className="py-4 text-center text-gray-500">No product usage data.</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </ReportCard>
            </div>
        </div>
      )}

    </div>
  );
};

export default ReportsPage;