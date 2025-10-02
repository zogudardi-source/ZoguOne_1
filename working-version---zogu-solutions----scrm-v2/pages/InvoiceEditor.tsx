import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../services/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { Customer, Product, Invoice, InvoiceItem, InvoiceStatus } from '../types';
import { GERMAN_VAT_RATES } from '../constants';
import { generateNextNumber } from '../lib/numberGenerator';
import generateDocumentPDF from '../lib/pdfGenerator';
import { PlusIcon, TrashIcon, ArrowDownTrayIcon, EllipsisVerticalIcon, ArrowLeftIcon, EnvelopeIcon, DocumentDuplicateIcon } from '@heroicons/react/24/outline';
import CustomerModal from '../components/modals/CustomerModal';
import ProductSelectionModal from '../components/modals/ProductSelectionModal';

const InvoiceEditor: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { t, language } = useLanguage();

  const [invoice, setInvoice] = useState<Partial<Invoice>>({
    issue_date: new Date().toISOString().split('T')[0],
    due_date: new Date(new Date().setDate(new Date().getDate() + 14)).toISOString().split('T')[0],
    status: 'draft',
    customer_id: undefined,
  });
  const [items, setItems] = useState<Partial<InvoiceItem>[]>([{ description: '', quantity: 1, unit_price: 0, vat_rate: 19 }]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(!!id);
  const [isSaving, setIsSaving] = useState(false);
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const isReadOnly = profile?.role === 'field_service_employee';
  const canSave = !isReadOnly;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuRef]);

  const fetchData = useCallback(async () => {
    if (!id || !profile) return;
    setLoading(true);

    const { data, error } = await supabase
      .from('invoices')
      .select('*, invoice_items(*)')
      .eq('id', id)
      .single();

    if (error || !data) {
      console.error('Error fetching invoice:', error);
      alert('Failed to fetch invoice data or you do not have permission.');
      navigate('/invoices');
      return;
    }

    // Explicitly handle data to avoid destructuring issues
    const { invoice_items, ...invoiceData } = data;
    setInvoice(invoiceData);
    setItems(invoice_items || []);
    setLoading(false);
  }, [id, profile, navigate]);


  const fetchCustomersAndProducts = useCallback(async () => {
    if (!profile?.org_id) return;
    const { data: customerData } = await supabase.from('customers').select('*').eq('org_id', profile.org_id);
    setCustomers(customerData || []);
  }, [profile]);

  useEffect(() => {
    fetchCustomersAndProducts();
    if (id) {
      fetchData();
    }
  }, [id, fetchCustomersAndProducts, fetchData]);

  useEffect(() => {
    if (!isReadOnly) {
        const newTotal = items.reduce((acc, item) => {
            const itemTotal = (item.quantity || 0) * (item.unit_price || 0);
            const vatAmount = itemTotal * ((item.vat_rate || 0) / 100);
            return acc + itemTotal + vatAmount;
        }, 0);
        setInvoice(inv => ({...inv, total_amount: newTotal }));
    }
  }, [items, isReadOnly]);


  const handleInvoiceChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setInvoice({ ...invoice, [e.target.name]: e.target.value });
  };

  const handleItemChange = (index: number, field: keyof InvoiceItem, value: any) => {
    const newItems = [...items];
    const item = { ...newItems[index] };
    (item as any)[field] = value;
    newItems[index] = item;
    setItems(newItems);
  };

  const addItem = () => setItems([...items, { description: '', quantity: 1, unit_price: 0, vat_rate: 19 }]);
  const removeItem = (index: number) => setItems(items.filter((_, i) => i !== index));
  
  const addProductsFromModal = (selectedProducts: Product[]) => {
    const newItems = selectedProducts.map(p => ({
      product_id: p.id, description: p.name, quantity: 1, unit_price: p.selling_price, vat_rate: 19,
    }));
    setItems(prev => [...prev.filter(i => i.description), ...newItems]);
    setIsProductModalOpen(false);
  };

  const handleSave = async () => {
    if (!canSave || !user || !profile?.org_id || !invoice.customer_id) {
      alert("Please select a customer.");
      return;
    }
    setIsSaving(true);
    
    let invoiceId = id ? parseInt(id) : undefined;
    
    try {
      if (!invoiceId) {
        const invoiceNumber = await generateNextNumber(profile.org_id, 'invoice');
        const { data, error } = await supabase.from('invoices').insert({
          ...invoice, user_id: user.id, org_id: profile.org_id, invoice_number: invoiceNumber,
        }).select().single();
        if (error) throw error;
        invoiceId = data.id;
        navigate(`/invoices/edit/${data.id}`, { replace: true });
      } else {
        const { error } = await supabase.from('invoices').update(invoice).eq('id', invoiceId);
        if (error) throw error;
      }
      
      const itemsToSave = items.map(item => ({ ...item, invoice_id: invoiceId }));
      await supabase.from('invoice_items').delete().eq('invoice_id', invoiceId);
      const { error: itemsError } = await supabase.from('invoice_items').upsert(itemsToSave.map(({ id, ...rest }) => rest));
      if (itemsError) throw itemsError;

      alert('Invoice saved successfully!');
      if (id) fetchData();
    } catch (error: any) {
      alert('Error saving invoice: ' + error.message);
    } finally {
      setIsSaving(false);
    }
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    const vatTotals: { [key: number]: number } = {};
    items.forEach(item => {
      const itemTotal = (item.quantity || 0) * (item.unit_price || 0);
      subtotal += itemTotal;
      const vatRate = item.vat_rate || 0;
      const vatAmount = itemTotal * (vatRate / 100);
      vatTotals[vatRate] = (vatTotals[vatRate] || 0) + vatAmount;
    });
    const totalVat = Object.values(vatTotals).reduce((a, b) => a + b, 0);
    const grandTotal = subtotal + totalVat;
    return { subtotal, vatTotals, totalVat, grandTotal };
  }, [items]);

  const handleDownloadPdf = async () => {
    if (!id) return;
    // Fix: Pass language to pdf generator
    await generateDocumentPDF(parseInt(id, 10), 'invoice', language);
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-start">
        <div>
          <button onClick={() => navigate(-1)} className="flex items-center text-sm text-gray-500 hover:text-gray-700 mb-2">
            <ArrowLeftIcon className="w-4 h-4 mr-2" /> Back
          </button>
          <h1 className="text-3xl font-bold">{id ? `${isReadOnly ? 'View' : 'Edit'} Invoice ${invoice.invoice_number || ''}` : t('newInvoice')}</h1>
        </div>
        <div className="flex items-center gap-x-2">
            {!isReadOnly && <button onClick={handleSave} disabled={isSaving} className="px-6 py-2 text-white bg-primary-600 rounded-md font-medium hover:bg-primary-700 disabled:bg-primary-300">
                {isSaving ? 'Saving...' : t('save')}
            </button>}
             <button onClick={() => navigate('/invoices')} className="px-6 py-2 bg-gray-200 rounded-md font-medium hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600">
                {isReadOnly ? 'Close' : 'Cancel'}
            </button>
            {id && (
              <div className="relative" ref={menuRef}>
                  <button onClick={() => setIsMenuOpen(p => !p)} className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700">
                      <EllipsisVerticalIcon className="w-6 h-6"/>
                  </button>
                  {isMenuOpen && (
                      <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-gray-800 rounded-md shadow-lg z-10">
                         <button onClick={handleDownloadPdf} className="w-full text-left flex items-center gap-x-3 px-4 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-700"><ArrowDownTrayIcon className="w-5 h-5"/> Download PDF</button>
                      </div>
                  )}
              </div>
            )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 p-6 bg-white rounded-lg shadow-md dark:bg-gray-800">
        <div>
          <label className="block text-sm font-medium">{t('customers')}</label>
          <div className="flex items-center space-x-2">
            <select name="customer_id" value={invoice.customer_id || ''} onChange={handleInvoiceChange} required disabled={isReadOnly} className="mt-1 w-full p-2 border rounded-md dark:bg-gray-700 dark:border-gray-600 disabled:bg-gray-100 dark:disabled:bg-gray-700/50">
              <option value="">Select a customer</option>
              {customers.map(c => <option key={c.id} value={c.id}>{c.name} ({c.customer_number})</option>)}
            </select>
             {!isReadOnly && <button onClick={() => setIsCustomerModalOpen(true)} className="mt-1 p-2 bg-gray-200 rounded-md dark:bg-gray-600"><PlusIcon className="w-5 h-5"/></button>}
          </div>
        </div>
        <div><label className="block text-sm font-medium">Issue Date</label><input type="date" name="issue_date" value={invoice.issue_date || ''} onChange={handleInvoiceChange} disabled={isReadOnly} className="mt-1 w-full p-2 border rounded-md dark:bg-gray-700 dark:border-gray-600 disabled:bg-gray-100 dark:disabled:bg-gray-700/50"/></div>
        <div><label className="block text-sm font-medium">{t('dueDate')}</label><input type="date" name="due_date" value={invoice.due_date || ''} onChange={handleInvoiceChange} disabled={isReadOnly} className="mt-1 w-full p-2 border rounded-md dark:bg-gray-700 dark:border-gray-600 disabled:bg-gray-100 dark:disabled:bg-gray-700/50"/></div>
        <div>
          <label className="block text-sm font-medium">Status</label>
          <select name="status" value={invoice.status} onChange={handleInvoiceChange} disabled={isReadOnly} className="mt-1 w-full p-2 border rounded-md dark:bg-gray-700 dark:border-gray-600 capitalize disabled:bg-gray-100 dark:disabled:bg-gray-700/50">
            {(['draft', 'sent', 'paid', 'overdue'] as InvoiceStatus[]).map(s => <option key={s} value={s}>{t(s as any)}</option>)}
          </select>
        </div>
      </div>
      
      <div className="p-6 bg-white rounded-lg shadow-md dark:bg-gray-800">
        <h2 className="text-xl font-bold mb-4">Items</h2>
        <div className="overflow-x-auto -mx-6">
            <table className="min-w-full">
            <thead className="border-b dark:border-gray-700"><tr className="text-left text-sm text-gray-500 dark:text-gray-400">
                <th className="px-6 py-2">Description</th><th className="px-6 py-2 w-24">Qty</th><th className="px-6 py-2 w-32">Unit Price</th><th className="px-6 py-2 w-28">VAT %</th><th className="px-6 py-2 w-32">Total</th><th className="w-10 px-6"></th>
            </tr></thead>
            <tbody>{items.map((item, index) => {
                const itemTotal = (item.quantity || 0) * (item.unit_price || 0);
                const vatAmount = itemTotal * ((item.vat_rate || 0) / 100);
                return (
                    <tr key={index} className="border-b dark:border-gray-700">
                        <td className="px-6 py-2"><input type="text" value={item.description || ''} onChange={(e) => handleItemChange(index, 'description', e.target.value)} readOnly={isReadOnly} className="w-full p-1 border rounded-md dark:bg-gray-700 dark:border-gray-600 read-only:bg-gray-100 dark:read-only:bg-gray-700/50"/></td>
                        <td className="px-6 py-2"><input type="number" value={item.quantity || ''} onChange={(e) => handleItemChange(index, 'quantity', parseFloat(e.target.value))} readOnly={isReadOnly} className="w-full p-1 border rounded-md dark:bg-gray-700 dark:border-gray-600 read-only:bg-gray-100 dark:read-only:bg-gray-700/50"/></td>
                        <td className="px-6 py-2"><input type="number" step="0.01" value={item.unit_price || ''} onChange={(e) => handleItemChange(index, 'unit_price', parseFloat(e.target.value))} readOnly={isReadOnly} className="w-full p-1 border rounded-md dark:bg-gray-700 dark:border-gray-600 read-only:bg-gray-100 dark:read-only:bg-gray-700/50"/></td>
                        <td className="px-6 py-2"><select value={item.vat_rate} onChange={(e) => handleItemChange(index, 'vat_rate', parseInt(e.target.value))} disabled={isReadOnly} className="w-full p-1 border rounded-md dark:bg-gray-700 dark:border-gray-600 disabled:bg-gray-100 dark:disabled:bg-gray-700/50">{GERMAN_VAT_RATES.map(rate => <option key={rate} value={rate}>{rate}%</option>)}</select></td>
                        <td className="px-6 py-2 text-right font-medium">€{(itemTotal + vatAmount).toFixed(2)}</td>
                        <td className="px-6">{!isReadOnly && <button onClick={() => removeItem(index)}><TrashIcon className="w-5 h-5 text-red-500"/></button>}</td>
                    </tr>
                );
            })}</tbody>
            </table>
        </div>
        {!isReadOnly && <div className="flex space-x-2 mt-4">
            <button onClick={addItem} className="px-4 py-2 bg-gray-200 rounded-md dark:bg-gray-600 text-sm">Add Item</button>
            <button onClick={() => setIsProductModalOpen(true)} className="px-4 py-2 bg-blue-200 text-blue-800 rounded-md dark:bg-blue-900 dark:text-blue-200 text-sm">Add Product</button>
        </div>}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 bg-white rounded-lg shadow-md dark:bg-gray-800"><h3 className="font-bold mb-2">Notes</h3><textarea name="notes" value={invoice.notes || ''} onChange={handleInvoiceChange} rows={4} readOnly={isReadOnly} className="w-full p-2 border rounded-md dark:bg-gray-700 dark:border-gray-600 read-only:bg-gray-100 dark:read-only:bg-gray-700/50"></textarea></div>
          <div className="p-6 bg-white rounded-lg shadow-md dark:bg-gray-800 space-y-2"><div className="flex justify-between"><span>Subtotal:</span><span>€{totals.subtotal.toFixed(2)}</span></div>
              {Object.entries(totals.vatTotals).map(([rate, amount]) => (<div key={rate} className="flex justify-between text-sm text-gray-600 dark:text-gray-400"><span>VAT ({rate}%):</span><span>€{(amount as number).toFixed(2)}</span></div>))}
              <hr className="dark:border-gray-600"/><div className="flex justify-between text-xl font-bold"><span >Total:</span><span>€{invoice.total_amount?.toFixed(2) || '0.00'}</span></div>
          </div>
      </div>
      
      {isCustomerModalOpen && <CustomerModal customer={null} closeModal={() => setIsCustomerModalOpen(false)} onSave={() => { fetchCustomersAndProducts(); setIsCustomerModalOpen(false); }} />}
      {isProductModalOpen && <ProductSelectionModal isOpen={isProductModalOpen} onClose={() => setIsProductModalOpen(false)} onAdd={addProductsFromModal} />}
    </div>
  );
};

export default InvoiceEditor;