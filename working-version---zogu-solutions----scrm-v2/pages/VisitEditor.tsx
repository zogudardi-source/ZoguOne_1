import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../services/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { Customer, Product, Expense, Profile, Visit, VisitCategory, VisitStatus, VisitProduct, VisitExpense } from '../types';
import { generateNextNumber } from '../lib/numberGenerator';
import { PlusIcon, TrashIcon, ArrowLeftIcon } from '@heroicons/react/24/outline';
import ProductSelectionModal from '../components/modals/ProductSelectionModal';
import ExpenseSelectionModal from '../components/modals/ExpenseSelectionModal';

// Helper to format a Date object for a datetime-local input
const formatDateTimeLocal = (date: Date) => {
  const timezoneOffset = date.getTimezoneOffset() * 60000;
  const localDate = new Date(date.getTime() - timezoneOffset);
  return localDate.toISOString().slice(0, 16); // YYYY-MM-DDTHH:mm
};

const VisitEditor: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { t } = useLanguage();

  const [visit, setVisit] = useState<Partial<Visit>>({
    visit_date: formatDateTimeLocal(new Date()),
    status: 'planned',
    category: 'Maintenance',
  });
  const [productsUsed, setProductsUsed] = useState<Partial<VisitProduct>[]>([]);
  const [relatedExpenses, setRelatedExpenses] = useState<Partial<VisitExpense>[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(!!id);
  const [isSaving, setIsSaving] = useState(false);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);

  const canManageAssignee = profile?.role !== 'field_service_employee';

  const fetchVisitData = useCallback(async () => {
    if (!id || !profile?.org_id) return;
    setLoading(true);

    const { data: visitData, error } = await supabase.from('visits').select('*').eq('id', id).eq('org_id', profile.org_id).single();
    if (error || !visitData) {
      alert('Error fetching visit data or unauthorized.');
      navigate('/visits');
      return;
    }
    
    // Fix: Format the full timestamp from the database to the YYYY-MM-DDTHH:mm
    // format required by the <input type="datetime-local"> field.
    if (visitData.visit_date) {
      visitData.visit_date = formatDateTimeLocal(new Date(visitData.visit_date));
    }
    
    setVisit(visitData);

    const { data: productsData } = await supabase.from('visit_products').select('*, products(*)').eq('visit_id', id);
    setProductsUsed(productsData || []);

    const { data: expensesData } = await supabase.from('visit_expenses').select('*, expenses(*)').eq('visit_id', id);
    setRelatedExpenses(expensesData || []);

    setLoading(false);
  }, [id, profile, navigate]);

  const fetchDataForDropdowns = useCallback(async () => {
    if (!profile?.org_id) return;
    const { data: customerData } = await supabase.from('customers').select('*').eq('org_id', profile.org_id);
    setCustomers(customerData || []);

    if (canManageAssignee) {
        const { data: employeeData } = await supabase.from('profiles').select('id, full_name, email').eq('org_id', profile.org_id);
        setEmployees(employeeData || []);
    }
  }, [profile, canManageAssignee]);

  useEffect(() => {
    fetchDataForDropdowns();
    if (id) {
      fetchVisitData();
    } else {
        // Default assignee to current user for new visits
        setVisit(v => ({...v, assigned_employee_id: user?.id}));
    }
  }, [id, fetchDataForDropdowns, fetchVisitData, user]);

  const handleVisitChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setVisit({ ...visit, [e.target.name]: e.target.value });
  };
  
  const addProductsFromModal = (selectedProducts: Product[]) => {
    // Fix: Assign the full product object `p` to the `products` property to satisfy the `Product` type.
    const newItems: Partial<VisitProduct>[] = selectedProducts.map(p => ({
        product_id: p.id,
        quantity: 1,
        unit_price: p.selling_price,
        products: p
    }));
    
    // Avoid duplicates
    const existingProductIds = new Set(productsUsed.map(p => p.product_id));
    const uniqueNewItems = newItems.filter(item => !existingProductIds.has(item.product_id));
    
    setProductsUsed(prev => [...prev, ...uniqueNewItems]);
    setIsProductModalOpen(false);
  };
  
  const removeProduct = (index: number) => {
      setProductsUsed(productsUsed.filter((_, i) => i !== index));
  };
  
  const addExpensesFromModal = (selectedExpenses: Expense[]) => {
    // Fix: Assign the full expense object `e` to the `expenses` property to satisfy the `Expense` type.
    const newItems: Partial<VisitExpense>[] = selectedExpenses.map(e => ({
        expense_id: e.id,
        expenses: e
    }));
    const existingExpenseIds = new Set(relatedExpenses.map(e => e.expense_id));
    const uniqueNewItems = newItems.filter(item => !existingExpenseIds.has(item.expense_id));
    setRelatedExpenses(prev => [...prev, ...uniqueNewItems]);
    setIsExpenseModalOpen(false);
  };
  
  const removeExpense = (index: number) => {
      setRelatedExpenses(relatedExpenses.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    if (!user || !profile?.org_id || !visit.customer_id) {
      alert("Please select a customer.");
      return;
    }
    setIsSaving(true);
    
    let visitId = id ? parseInt(id) : undefined;
    
    // Prepare data for saving, ensuring date is in full ISO format
    const dataToSave = {
        ...visit,
        visit_date: visit.visit_date ? new Date(visit.visit_date).toISOString() : new Date().toISOString()
    };
    
    try {
      if (!visitId) {
        const visitNumber = await generateNextNumber(profile.org_id, 'visit');
        const { data, error } = await supabase.from('visits').insert({ ...dataToSave, user_id: user.id, org_id: profile.org_id, visit_number: visitNumber }).select().single();
        if (error) throw error;
        visitId = data.id;
        navigate(`/visits/edit/${data.id}`, { replace: true });
      } else {
        const { error } = await supabase.from('visits').update(dataToSave).eq('id', visitId);
        if (error) throw error;
      }
      
      // Upsert products used
      await supabase.from('visit_products').delete().eq('visit_id', visitId);
      if (productsUsed.length > 0) {
          const productsToSave = productsUsed.map(p => ({ visit_id: visitId, product_id: p.product_id, quantity: p.quantity, unit_price: p.unit_price }));
          const { error } = await supabase.from('visit_products').insert(productsToSave);
          if (error) throw new Error('Failed to save products: ' + error.message);
      }
      
      // Upsert related expenses
      await supabase.from('visit_expenses').delete().eq('visit_id', visitId);
      if (relatedExpenses.length > 0) {
          const expensesToSave = relatedExpenses.map(e => ({ visit_id: visitId, expense_id: e.expense_id }));
          const { error } = await supabase.from('visit_expenses').insert(expensesToSave);
          if (error) throw new Error('Failed to save expenses: ' + error.message);
      }

      alert('Visit saved successfully!');
      if(id) {
        fetchVisitData();
      }
    } catch (error: any) {
      alert('Error saving visit: ' + error.message);
    } finally {
      setIsSaving(false);
    }
  };
  
  if (loading) return <div className="text-center p-8">Loading...</div>;
  
  const visitCategories: VisitCategory[] = ['Maintenance', 'Repair', 'Consulting', 'Training'];
  const visitStatuses: VisitStatus[] = ['planned', 'completed', 'cancelled'];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <button onClick={() => navigate(-1)} className="flex items-center text-sm text-gray-500 hover:text-gray-700 mb-2">
            <ArrowLeftIcon className="w-4 h-4 mr-2" /> Back
          </button>
          <h1 className="text-3xl font-bold">{id ? `${t('visitDetails')} ${visit.visit_number || ''}` : t('newVisit')}</h1>
        </div>
        <button onClick={handleSave} disabled={isSaving} className="px-6 py-2 text-white bg-primary-600 rounded-md font-medium hover:bg-primary-700 disabled:bg-primary-300">
          {isSaving ? 'Saving...' : t('save')}
        </button>
      </div>

      <div className="p-6 bg-white rounded-lg shadow-md dark:bg-gray-800 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
             <div>
                <label className="block text-sm font-medium">{t('customers')}</label>
                <select name="customer_id" value={visit.customer_id || ''} onChange={handleVisitChange} required className="mt-1 w-full p-2 border rounded-md dark:bg-gray-700 dark:border-gray-600">
                  <option value="">Select a customer</option>
                  {customers.map(c => <option key={c.id} value={c.id}>{c.name} ({c.customer_number})</option>)}
                </select>
            </div>
             <div>
                <label className="block text-sm font-medium">{t('visit_date')}</label>
                <input type="datetime-local" name="visit_date" value={visit.visit_date || ''} onChange={handleVisitChange} className="mt-1 w-full p-2 border rounded-md dark:bg-gray-700 dark:border-gray-600"/>
            </div>
             <div>
                <label className="block text-sm font-medium">{t('location')}</label>
                <input type="text" name="location" value={visit.location || ''} onChange={handleVisitChange} required placeholder="e.g., Customer Address" className="mt-1 w-full p-2 border rounded-md dark:bg-gray-700 dark:border-gray-600"/>
            </div>
            <div>
                <label className="block text-sm font-medium">{t('category')}</label>
                <select name="category" value={visit.category} onChange={handleVisitChange} className="mt-1 w-full p-2 border rounded-md dark:bg-gray-700 dark:border-gray-600 capitalize">
                    {visitCategories.map(c => <option key={c} value={c}>{t(c.toLowerCase() as any)}</option>)}
                </select>
            </div>
            <div>
                <label className="block text-sm font-medium">{t('assignedEmployee')}</label>
                <select name="assigned_employee_id" value={visit.assigned_employee_id || ''} onChange={handleVisitChange} disabled={!canManageAssignee} className="mt-1 w-full p-2 border rounded-md dark:bg-gray-700 dark:border-gray-600 disabled:bg-gray-100 dark:disabled:bg-gray-700/50">
                    <option value="">Unassigned</option>
                    {canManageAssignee ? employees.map(e => <option key={e.id} value={e.id}>{e.full_name || e.email}</option>) : <option value={user?.id}>Me</option>}
                </select>
            </div>
            <div>
                <label className="block text-sm font-medium">{t('status')}</label>
                <select name="status" value={visit.status} onChange={handleVisitChange} className="mt-1 w-full p-2 border rounded-md dark:bg-gray-700 dark:border-gray-600 capitalize">
                    {visitStatuses.map(s => <option key={s} value={s}>{t(s)}</option>)}
                </select>
            </div>
             <div className="md:col-span-2 lg:col-span-3">
                <label className="block text-sm font-medium">{t('purpose')}</label>
                <textarea name="purpose" value={visit.purpose || ''} onChange={handleVisitChange} rows={3} className="mt-1 w-full p-2 border rounded-md dark:bg-gray-700 dark:border-gray-600"></textarea>
            </div>
          </div>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 bg-white rounded-lg shadow-md dark:bg-gray-800">
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">{t('productsUsed')}</h2>
                <button onClick={() => setIsProductModalOpen(true)} className="px-3 py-1.5 bg-blue-200 text-blue-800 rounded-md dark:bg-blue-900 dark:text-blue-200 text-sm">{t('addProducts')}</button>
            </div>
            <div className="space-y-2">{productsUsed.map((p, i) => (<div key={i} className="flex justify-between items-center p-2 bg-gray-50 dark:bg-gray-700 rounded-md"><p>{p.products?.name} ({p.products?.product_number})</p><button onClick={() => removeProduct(i)}><TrashIcon className="w-5 h-5 text-red-500"/></button></div>))}</div>
        </div>
        <div className="p-6 bg-white rounded-lg shadow-md dark:bg-gray-800">
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">{t('relatedExpenses')}</h2>
                <button onClick={() => setIsExpenseModalOpen(true)} className="px-3 py-1.5 bg-yellow-200 text-yellow-800 rounded-md dark:bg-yellow-900 dark:text-yellow-200 text-sm">{t('addExpenses')}</button>
            </div>
            <div className="space-y-2">{relatedExpenses.map((e, i) => (<div key={i} className="flex justify-between items-center p-2 bg-gray-50 dark:bg-gray-700 rounded-md"><p>{e.expenses?.description} - €{e.expenses?.amount?.toFixed(2)}</p><button onClick={() => removeExpense(i)}><TrashIcon className="w-5 h-5 text-red-500"/></button></div>))}</div>
        </div>
      </div>
      
      {isProductModalOpen && <ProductSelectionModal isOpen={isProductModalOpen} onClose={() => setIsProductModalOpen(false)} onAdd={addProductsFromModal} />}
      {isExpenseModalOpen && <ExpenseSelectionModal isOpen={isExpenseModalOpen} onClose={() => setIsExpenseModalOpen(false)} onAdd={addExpensesFromModal} />}
    </div>
  );
};

export default VisitEditor;
