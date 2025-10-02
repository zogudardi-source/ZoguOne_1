import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '../services/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useRefresh } from '../contexts/RefreshContext';
import { Appointment, Customer, Invoice, InvoiceStatus, Task, Visit, VisitStatus, Quote, QuoteStatus, Product, Expense } from '../types';
// Fix: Replaced non-existent CalendarPlusIcon with CalendarDaysIcon.
import { DocumentTextIcon, BanknotesIcon, PlusIcon, EnvelopeIcon, ArrowDownTrayIcon, EyeIcon, DocumentPlusIcon, ChevronLeftIcon, ChevronRightIcon, DocumentDuplicateIcon, CalendarIcon, ClipboardDocumentListIcon, BriefcaseIcon, MapPinIcon, UserIcon, PencilIcon, ArchiveBoxIcon, CurrencyDollarIcon, UserPlusIcon, CalendarDaysIcon } from '@heroicons/react/24/outline';
import { useNavigate, NavLink } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import generateDocumentPDF from '../lib/pdfGenerator';
import UpgradeBanner from '../components/ui/UpgradeBanner';
import AppointmentModal from '../components/modals/AppointmentModal';
import { CubeIcon } from '@heroicons/react/24/solid';
import { generateNextNumber } from '../lib/numberGenerator';
import TaskModal from '../components/modals/TaskModal';
import ExpenseModal from '../components/modals/ExpenseModal';

// Fix: Define missing Calendar types.
type CalendarView = 'day' | 'week' | 'month';
type AgendaView = 'today' | 'week';
type AgendaFilter = 'visits' | 'appointments' | 'tasks' | 'quotes';


// Modal component for Product, copied from InventoryPage to keep changes minimal
const ProductModal: React.FC<{ product: Product | null; closeModal: () => void; onSave: (product: Partial<Product>) => void; }> = ({ product, closeModal, onSave }) => {
  const { user, profile } = useAuth();
  const [formData, setFormData] = useState({
    name: product?.name || '',
    description: product?.description || '',
    selling_price: product?.selling_price || 0,
    stock_level: product?.stock_level || null,
  });
  const [loading, setLoading] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({ ...prev, [name]: type === 'number' ? (value === '' ? null : parseFloat(value)) : value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile?.org_id) {
        alert("Cannot save product: User or Organization information is missing.");
        return;
    }
    setLoading(true);

    try {
        let productData: Partial<Product> = { ...formData };

        if (product?.id) { // Editing
            productData.id = product.id;
        } else { // Creating
            const newNumber = await generateNextNumber(profile.org_id, 'product');
            productData = {
                ...productData,
                user_id: user.id,
                org_id: profile.org_id,
                product_number: newNumber,
            };
        }
        onSave(productData);
    } catch (error: any) {
        alert('Error saving product: ' + error.message);
    }
    setLoading(false);
  };
  
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50" role="dialog" aria-modal="true">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-lg p-6">
        <h2 className="text-xl font-bold mb-4">{product ? 'Edit Product' : 'Add New Product'}</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <input name="name" value={formData.name} onChange={handleChange} placeholder="Product Name" required className="w-full p-2 border rounded dark:bg-gray-700 dark:border-gray-600" />
          <textarea name="description" value={formData.description} onChange={handleChange} placeholder="Description" className="w-full p-2 border rounded dark:bg-gray-700 dark:border-gray-600" />
          <div className="grid grid-cols-2 gap-4">
            <input name="selling_price" type="number" step="0.01" value={formData.selling_price} onChange={handleChange} placeholder="Selling Price (€)" required className="w-full p-2 border rounded dark:bg-gray-700 dark:border-gray-600" />
            <input name="stock_level" type="number" value={formData.stock_level ?? ''} onChange={handleChange} placeholder="Stock Level (optional)" className="w-full p-2 border rounded dark:bg-gray-700 dark:border-gray-600" />
          </div>
          <div className="flex justify-end space-x-2">
            <button type="button" onClick={closeModal} className="px-4 py-2 bg-gray-200 rounded">Cancel</button>
            <button type="submit" disabled={loading} className="px-4 py-2 text-white bg-primary-600 rounded disabled:bg-primary-300">{loading ? 'Saving...' : 'Save'}</button>
          </div>
        </form>
      </div>
    </div>
  );
};


// Modern, custom tooltip for the sales chart
const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="p-3 bg-white dark:bg-gray-700 rounded-lg shadow-lg border border-gray-200 dark:border-gray-600">
        <p className="font-bold text-gray-900 dark:text-white mb-2">{label}</p>
        {payload.slice().reverse().map((pld: any) => (
          pld.value > 0 && (
            <div key={pld.dataKey} className="flex items-center justify-between space-x-4">
              <div className="flex items-center">
                <span className="w-2.5 h-2.5 rounded-full mr-2" style={{ backgroundColor: pld.fill }}></span>
                <span className="text-sm text-gray-600 dark:text-gray-300 capitalize">{pld.name}:</span>
              </div>
              <span className="text-sm font-semibold text-gray-800 dark:text-gray-100">€{pld.value.toFixed(2)}</span>
            </div>
          )
        ))}
      </div>
    );
  }
  return null;
};

const yAxisTickFormatter = (value: number) => {
  if (value >= 1000) {
    return `€${(value / 1000).toFixed(1)}k`;
  }
  return `€${value}`;
};


const DashboardPage: React.FC = () => {
  const { user, profile } = useAuth();
  const { t, language } = useLanguage();
  const { refreshKey, triggerRefresh } = useRefresh();
  const navigate = useNavigate();
  const [stats, setStats] = useState({ totalRevenue: 0, unpaidInvoices: 0, pendingQuotes: 0 });
  const [recentInvoices, setRecentInvoices] = useState<Invoice[]>([]);
  const [salesData, setSalesData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [invoiceCount, setInvoiceCount] = useState(0);
  const [quoteCount, setQuoteCount] = useState(0);
  const [showUpgradeBanner, setShowUpgradeBanner] = useState(false);
  const [bannerMessage, setBannerMessage] = useState('');
  
  // State for Modals
  const [isAppointmentModalOpen, setIsAppointmentModalOpen] = useState(false);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);

  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [modalDefaultDate, setModalDefaultDate] = useState<Date | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [appointmentsLoading, setAppointmentsLoading] = useState(true);
  const [view, setView] = useState<CalendarView>('week');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [agendaView, setAgendaView] = useState<AgendaView>('today');
  const [activeFilters, setActiveFilters] = useState<Record<AgendaFilter, boolean>>({
    visits: true,
    appointments: true,
    tasks: true,
    quotes: false, // Default to hidden as per request
  });


  const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
  const startOfWeek = (date: Date) => {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff));
  };
  const addDays = (date: Date, days: number) => {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
  };

  const visibleDateRange = useMemo(() => {
    let start = new Date(currentDate);
    let end = new Date(currentDate);

    if (view === 'month') {
        const monthStart = startOfMonth(currentDate);
        start = startOfWeek(monthStart);
        end = addDays(start, 41);
    } else if (view === 'week') {
        start = startOfWeek(currentDate);
        end = addDays(start, 6);
    }
    
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);

    return { start, end };
  }, [currentDate, view]);

  const fetchDashboardData = useCallback(async () => {
    if (!user || !profile) return;
    setLoading(true);

    const applyOrgFilter = (query: any) => {
      if (profile?.role !== 'super_admin' && profile?.org_id) {
        return query.eq('org_id', profile.org_id);
      }
      return query;
    };
    
    if (profile.role === 'field_service_employee') {
        let startDate: Date;
        let endDate: Date;

        if (agendaView === 'week') {
            startDate = startOfWeek(new Date());
            startDate.setHours(0, 0, 0, 0);
            endDate = addDays(startDate, 6);
            endDate.setHours(23, 59, 59, 999);
        } else { // 'today'
            startDate = new Date();
            startDate.setHours(0, 0, 0, 0);
            endDate = new Date();
            endDate.setHours(23, 59, 59, 999);
        }

        const { data: weekVisits } = await applyOrgFilter(supabase.from('visits').select('*, customers(name, address)').eq('assigned_employee_id', profile.id).gte('visit_date', startDate.toISOString()).lte('visit_date', endDate.toISOString()));
        setVisits(weekVisits as any || []);

        const { data: weekAppointments } = await applyOrgFilter(supabase.from('appointments').select('*, customers(name, address)').eq('user_id', profile.id).gte('start_time', startDate.toISOString()).lte('start_time', endDate.toISOString()));
        setAppointments(weekAppointments as any || []);

        const { data: weekTasks } = await applyOrgFilter(supabase.from('tasks').select('*, customers(name, address)').eq('user_id', profile.id).gte('due_date', startDate.toISOString()).lte('due_date', endDate.toISOString()).order('due_date', { ascending: true }));
        setTasks(weekTasks as any || []);

        const { data: weekQuotes } = await applyOrgFilter(supabase.from('quotes').select('*, customers(name)').eq('user_id', profile.id).gte('issue_date', startDate.toISOString()).lte('issue_date', endDate.toISOString()));
        setQuotes(weekQuotes as any || []);

        setLoading(false);
        return;
    }


    const currentYear = new Date().getFullYear();
    const { data: invoicesData } = await applyOrgFilter(
      supabase.from('invoices').select('total_amount, issue_date, status')
        .gte('issue_date', `${currentYear}-01-01`).lte('issue_date', `${currentYear}-12-31`)
    );
        
    const { data: quotesData } = await applyOrgFilter(supabase.from('quotes').select('id').eq('status', 'sent'));
        
    if (invoicesData) {
      const totalRevenue = invoicesData.filter(inv => inv.status === 'paid').reduce((acc, inv) => acc + inv.total_amount, 0);
      const unpaidInvoices = invoicesData.filter(inv => ['sent', 'overdue'].includes(inv.status)).length;
      setStats({ totalRevenue, unpaidInvoices, pendingQuotes: quotesData?.length || 0 });

      const monthlySales = Array(12).fill(0).map((_, i) => ({
          name: new Date(0, i).toLocaleString(language, { month: 'short' }),
          paid: 0, sent: 0, overdue: 0, draft: 0,
      }));
      invoicesData.forEach(inv => {
          const month = new Date(inv.issue_date).getMonth();
          if (['paid', 'sent', 'overdue', 'draft'].includes(inv.status)) {
            monthlySales[month][inv.status as InvoiceStatus] += inv.total_amount;
          }
      });
      setSalesData(monthlySales);
    }
    
    const { data: recentInvoicesData } = await applyOrgFilter(
        supabase.from('invoices').select('*, customers(name, email), organizations(name)')
        .order('issue_date', { ascending: false }).limit(5)
    );
    setRecentInvoices(recentInvoicesData as any);
    
    if (profile?.current_plan === 'free') {
        const firstDayOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
        const { count: invCount } = await supabase.from('invoices').select('*', { count: 'exact', head: true })
            .eq('user_id', user.id).gte('issue_date', firstDayOfMonth);
        if (invCount !== null) setInvoiceCount(invCount);
        const { count: qCount } = await supabase.from('quotes').select('*', { count: 'exact', head: true })
            .eq('user_id', user.id).gte('issue_date', firstDayOfMonth);
        if (qCount !== null) setQuoteCount(qCount);
    }
    setLoading(false);
  }, [user, profile, language, agendaView]);

  const fetchAppointmentsForCalendar = useCallback(async () => {
    if (!user || !profile || profile.role === 'field_service_employee') return;
    setAppointmentsLoading(true);

    let query = supabase.from('appointments').select('*, customers(name), organizations(name)')
      .gte('start_time', visibleDateRange.start.toISOString()).lte('start_time', visibleDateRange.end.toISOString());
    if (profile.role !== 'super_admin') query = query.eq('org_id', profile.org_id);
    const { data } = await query.order('start_time', { ascending: true });
    setAppointments(data as any || []);
    setAppointmentsLoading(false);
  }, [user, profile, visibleDateRange]);

  const fetchCustomers = useCallback(async () => {
    if (!user || !profile || profile.role === 'field_service_employee') return;
      let query = supabase.from('customers').select('*');
      if (profile.role !== 'super_admin') query = query.eq('org_id', profile.org_id);
      const { data } = await query;
      setCustomers(data || []);
  }, [user, profile]);

  useEffect(() => {
    fetchDashboardData();
    if(profile?.role !== 'field_service_employee'){
        fetchCustomers();
    }
  }, [fetchDashboardData, fetchCustomers, profile, agendaView, refreshKey]);

  useEffect(() => {
    if(profile?.role !== 'field_service_employee'){
     fetchAppointmentsForCalendar();
    }
  }, [fetchAppointmentsForCalendar, profile, refreshKey]);

  const handleDownloadPDF = async (invoiceId: number) => {
    // Fix: Pass language to pdf generator
    await generateDocumentPDF(invoiceId, 'invoice', language);
  };

  const handleSendEmail = async (invoice: Invoice) => {
    if (!invoice.customers?.email) {
      alert("This customer does not have an email address saved.");
      return;
    }
    // Fix: Pass language to pdf generator
    await generateDocumentPDF(invoice.id, 'invoice', language);
    const subject = `Invoice ${invoice.invoice_number} from your company`;
    const body = `Dear ${invoice.customers?.name},\n\nPlease find attached the invoice for your recent transaction.\n\n(Remember to attach the PDF you just downloaded!)\n\nBest regards,\nYour Company`;
    window.location.href = `mailto:${invoice.customers.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const StatCard: React.FC<{ icon: React.ElementType, title: string, value: string | number, color: string, onClick?: () => void }> = ({ icon: Icon, title, value, color, onClick }) => (
    <div onClick={onClick} className={`p-6 bg-white rounded-lg shadow-md dark:bg-gray-800 flex items-center space-x-4 ${onClick ? 'cursor-pointer hover:shadow-lg transition-shadow duration-200' : ''}`}>
      <div className={`p-3 rounded-full ${color}`}><Icon className="w-6 h-6 text-white"/></div>
      <div>
        <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{title}</p>
        <p className="text-2xl font-bold text-gray-900 dark:text-white">{value}</p>
      </div>
    </div>
  );
  
  const handleNewInvoiceClick = () => {
    if (profile?.current_plan === 'free' && invoiceCount >= 3) {
        setBannerMessage("You've reached your monthly limit of 3 invoices on the Starter plan.");
        setShowUpgradeBanner(true);
    } else {
        navigate('/invoices/new');
    }
  };

  const handleNewQuoteClick = () => {
    if (profile?.current_plan === 'free' && quoteCount >= 3) {
        setBannerMessage("You've reached your monthly limit of 3 quotes on the Starter plan.");
        setShowUpgradeBanner(true);
    } else {
        navigate('/quotes/new');
    }
  };

  const handleOpenAppointmentModal = (appointment: Appointment | null = null, defaultDate: Date | null = null) => {
    setSelectedAppointment(appointment);
    setModalDefaultDate(defaultDate);
    setIsAppointmentModalOpen(true);
  };

  const handleCloseAppointmentModal = () => setIsAppointmentModalOpen(false);
  const handleSaveAppointment = () => { 
      if (profile?.role === 'field_service_employee') {
          fetchDashboardData();
      } else {
          fetchAppointmentsForCalendar();
      }
      handleCloseAppointmentModal(); 
  };
    
  const handleSaveProduct = async (productData: Partial<Product>) => {
    const { error } = await supabase.from('products').upsert(productData).select().single();
    if (error) alert('Error saving product: ' + error.message);
    else {
      triggerRefresh();
      setIsProductModalOpen(false);
    }
  };
  
  const handleSaveTask = async (taskData: Partial<Task>) => {
    if (!user || !profile?.org_id) return;
    const dataToUpsert = { ...taskData, user_id: taskData.user_id || user.id, org_id: taskData.org_id || profile.org_id };
    const { error } = await supabase.from('tasks').upsert(dataToUpsert);
    if (error) alert('Error saving task: ' + error.message);
    else {
        triggerRefresh();
        setIsTaskModalOpen(false);
    }
  };

  const handleSaveExpense = () => {
    triggerRefresh();
    setIsExpenseModalOpen(false);
  };

  const handlePrev = () => {
    if (view === 'month') setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
    else if (view === 'week') setCurrentDate(prev => addDays(prev, -7));
    else setCurrentDate(prev => addDays(prev, -1));
  };
  const handleNext = () => {
    if (view === 'month') setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
    else if (view === 'week') setCurrentDate(prev => addDays(prev, 7));
    else setCurrentDate(prev => addDays(prev, 1));
  };
  const handleToday = () => setCurrentDate(new Date());
  
  const renderHeader = () => (
    <div className="flex items-center justify-between p-4 border-b dark:border-gray-700">
      <div className="flex items-center space-x-4">
        <button onClick={handleToday} className="px-4 py-2 text-sm font-medium border rounded-md dark:border-gray-600">{t('today')}</button>
        <div className="flex items-center space-x-1">
          <button onClick={handlePrev} className="p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700"><ChevronLeftIcon className="w-5 h-5"/></button>
          <button onClick={handleNext} className="p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700"><ChevronRightIcon className="w-5 h-5"/></button>
        </div>
        <h2 className="text-xl font-bold">{currentDate.toLocaleString('default', { month: 'long', year: 'numeric' })}</h2>
      </div>
      <div className="flex items-center space-x-2">
        {(['day', 'week', 'month'] as CalendarView[]).map(v => (
          <button key={v} onClick={() => setView(v)} className={`px-3 py-1.5 text-sm font-medium rounded-md capitalize ${view === v ? 'bg-primary-600 text-white' : 'hover:bg-gray-200 dark:hover:bg-gray-700'}`}>{t(v as any)}</button>
        ))}
      </div>
    </div>
  );

  const renderMonthView = () => { return <div>Month View</div> };
  const renderWeekView = () => { return <div>Week View</div> };
  const renderDayView = () => { return <div>Day View</div> };

  const renderFieldServiceDashboard = () => {
    const toggleFilter = (filter: AgendaFilter) => {
      setActiveFilters(prev => ({ ...prev, [filter]: !prev[filter] }));
    };

    const agendaItems = useMemo(() => {
        const visitStatusColors: { [key in VisitStatus]: string } = { planned: 'blue', completed: 'green', cancelled: 'red' };
        const quoteStatusColors: { [key in QuoteStatus]: string } = { draft: 'yellow', sent: 'blue', accepted: 'green', declined: 'red' };

        const combined = [
            ...(activeFilters.visits ? visits.map(v => ({ id: `visit-${v.id}`, type: 'visit' as const, date: new Date(v.visit_date), title: v.purpose || v.category, customerDetails: `Customer: ${v.customers?.name || 'N/A'}`, locationDetails: v.location || v.customers?.address, link: `/visits/edit/${v.id}`, icon: BriefcaseIcon, status: v.status, statusColor: visitStatusColors[v.status] })) : []),
            ...(activeFilters.appointments ? appointments.map(a => ({ id: `appt-${a.id}`, type: 'appointment' as const, date: new Date(a.start_time), title: a.title, customerDetails: `Customer: ${a.customers?.name || 'N/A'}`, locationDetails: a.customers?.address, link: `/appointments`, icon: CalendarIcon, status: undefined, statusColor: undefined })) : []),
            ...(activeFilters.tasks ? tasks.filter(t => t.due_date).map(t => ({ id: `task-${t.id}`, type: 'task' as const, date: new Date(t.due_date!), title: t.title, customerDetails: `Task for ${t.customers?.name || 'internal task'}`, locationDetails: t.customers?.address, link: `/tasks`, icon: ClipboardDocumentListIcon, status: t.is_complete ? 'completed' : 'pending', statusColor: t.is_complete ? 'green' : 'yellow' })) : []),
            // Fix: Property 'created_at' does not exist on type 'Quote'. Use 'issue_date' instead.
            ...(activeFilters.quotes ? quotes.map(q => ({ id: `quote-${q.id}`, type: 'quote' as const, date: new Date(q.issue_date), title: `Quote #${q.quote_number}`, customerDetails: `For: ${q.customers?.name}`, locationDetails: `Total: €${q.total_amount.toFixed(2)}`, link: `/quotes/edit/${q.id}`, icon: DocumentPlusIcon, status: q.status, statusColor: quoteStatusColors[q.status] })) : [])
        ];
        return combined.sort((a, b) => a.date.getTime() - b.date.getTime());
    }, [visits, appointments, tasks, quotes, activeFilters]);

    const filterOptions: { id: AgendaFilter, label: string }[] = [
        { id: 'visits', label: t('visits') },
        { id: 'appointments', label: t('appointments') },
        { id: 'tasks', label: t('tasks') },
        { id: 'quotes', label: t('quotes') },
    ];

    const AgendaItemCard: React.FC<{item: (typeof agendaItems)[0]}> = ({ item }) => (
      <li key={item.id}>
        <div className="relative pb-8">
            <span className="absolute left-5 top-5 -ml-px h-full w-0.5 bg-gray-200 dark:bg-gray-700" aria-hidden="true" />
            <div className="relative flex items-start space-x-3">
                <div><span className="h-10 w-10 rounded-full bg-white dark:bg-gray-700 flex items-center justify-center ring-8 ring-gray-100 dark:ring-gray-800"><item.icon className="h-5 w-5 text-gray-500 dark:text-gray-400" aria-hidden="true" /></span></div>
                <div className="min-w-0 flex-1 pt-1.5 bg-white dark:bg-gray-800 rounded-lg shadow-sm p-3 -mt-1 cursor-pointer hover:shadow-md" onClick={() => navigate(item.link)}>
                    <div className="flex items-start justify-between">
                        <p className="text-sm font-medium text-gray-900 dark:text-white flex-1 truncate pr-2">{item.title}</p>
                        <time dateTime={item.date.toISOString()} className="whitespace-nowrap text-sm font-mono bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200 px-2 py-1 rounded">
                            {item.date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </time>
                    </div>
                    <div className="mt-2 space-y-2">
                        <p className="text-sm text-gray-600 dark:text-gray-300 flex items-center"><UserIcon className="w-4 h-4 mr-2 text-gray-400 shrink-0"/><span>{item.customerDetails}</span></p>
                        {item.locationDetails && <p className="text-sm text-gray-600 dark:text-gray-300 flex items-center"><MapPinIcon className="w-4 h-4 mr-2 text-gray-400 shrink-0"/><span>{item.locationDetails}</span></p>}
                        {item.status && <div className="pt-1"><span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset bg-${item.statusColor}-50 text-${item.statusColor}-700 ring-${item.statusColor}-600/20 capitalize`}>{t(item.status as any)}</span></div>}
                    </div>
                </div>
            </div>
        </div>
      </li>
    );

    const groupedByDay = agendaItems.reduce((acc, item) => {
        const day = item.date.toISOString().split('T')[0];
        if (!acc[day]) acc[day] = [];
        acc[day].push(item);
        return acc;
    }, {} as Record<string, typeof agendaItems>);
    
    const sortedDays = Object.keys(groupedByDay).sort();

    return (
        <div className="space-y-6">
            <div className="space-y-4">
                <div className="flex justify-between items-center"><h1 className="text-2xl font-bold text-gray-900 dark:text-white">Agenda</h1><div className="flex items-center space-x-1 bg-gray-200 dark:bg-gray-700 rounded-lg p-1"><button onClick={() => setAgendaView('today')} className={`px-3 py-1 text-sm font-medium rounded-md ${agendaView === 'today' ? 'bg-white dark:bg-gray-800 shadow' : 'text-gray-600 dark:text-gray-300'}`}>{t('today')}</button><button onClick={() => setAgendaView('week')} className={`px-3 py-1 text-sm font-medium rounded-md ${agendaView === 'week' ? 'bg-white dark:bg-gray-800 shadow' : 'text-gray-600 dark:text-gray-300'}`}>{t('week')}</button></div></div>
                <div className="flex items-center space-x-2 overflow-x-auto pb-2">{filterOptions.map(option => (<button key={option.id} onClick={() => toggleFilter(option.id)} className={`px-3 py-1 text-xs font-medium rounded-full whitespace-nowrap transition-colors ${activeFilters[option.id] ? 'bg-primary-600 text-white' : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-300 dark:hover:bg-gray-600'}`}>{option.label}</button>))}</div>
            </div>
            
            {loading ? <div className="text-center p-8 text-gray-500">Loading agenda...</div> : agendaItems.length > 0 ? (agendaView === 'today' ? (<div className="flow-root"><ul role="list" className="-mb-8">{agendaItems.map(item => <AgendaItemCard key={item.id} item={item}/>)}</ul></div>) : (<div className="space-y-6">{sortedDays.map(day => (<div key={day}><h2 className="font-bold text-lg mb-2 text-gray-800 dark:text-gray-200">{new Date(day).toLocaleDateString(language, { weekday: 'long', month: 'long', day: 'numeric' })}</h2><div className="flow-root"><ul role="list" className="-mb-8">{groupedByDay[day].map(item => <AgendaItemCard key={item.id} item={item}/>)}</ul></div></div>))}</div>)) : (<div className="text-center py-16 bg-white dark:bg-gray-800 rounded-lg shadow-sm"><CalendarIcon className="mx-auto h-12 w-12 text-gray-400" /><h3 className="mt-2 text-sm font-medium text-gray-900 dark:text-white">No activities found</h3><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Your agenda for this period is clear.</p></div>)}
        </div>
      );
  }

  const hasChartData = salesData.some(month => month.paid > 0 || month.sent > 0 || month.overdue > 0 || month.draft > 0);

  if (profile?.role === 'field_service_employee') return renderFieldServiceDashboard();
  if (loading) return <div className="text-center p-8 text-gray-500">Loading dashboard...</div>;

  const statusColors: { [key in InvoiceStatus]: string } = { draft: 'bg-yellow-100 text-yellow-800', sent: 'bg-blue-100 text-blue-800', paid: 'bg-green-100 text-green-800', overdue: 'bg-red-100 text-red-800' };

  return (
    <div className="space-y-8">
      <UpgradeBanner isOpen={showUpgradeBanner} onClose={() => setShowUpgradeBanner(false)} message={bannerMessage} />
      {profile?.role === 'super_admin' && <div className="p-4 mb-6 bg-yellow-100 border-l-4 border-yellow-500 rounded-r-lg dark:bg-yellow-900/50"><div className="flex"><div className="flex-shrink-0"><CubeIcon className="w-5 h-5 text-yellow-600" /></div><div className="ml-3"><p className="text-sm text-yellow-700 dark:text-yellow-200">You are in Super Admin mode.</p></div></div></div>}
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{t('dashboard')}</h1>
      <div className="bg-white p-6 rounded-lg shadow-md dark:bg-gray-800">
        <h2 className="text-lg font-semibold mb-4">{t('quickCreate')}</h2>
        <div className="flex flex-nowrap gap-3 overflow-x-auto pb-2">
            {/* Fix: This component is not rendered for 'field_service_employee', so the check is redundant. */}
            <button onClick={handleNewInvoiceClick} disabled={profile?.role === 'super_admin'} className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-500 rounded-md disabled:bg-gray-400 hover:bg-blue-600"><PlusIcon className="w-5 h-5 mr-2" />{t('newInvoice')}</button>
            <button onClick={handleNewQuoteClick} disabled={profile?.role === 'super_admin'} className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-sky-500 rounded-md disabled:bg-gray-400 hover:bg-sky-600"><DocumentDuplicateIcon className="w-5 h-5 mr-2" />{t('newQuote')}</button>
            <button onClick={() => navigate('/customers')} disabled={profile?.role === 'super_admin'} className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-indigo-500 rounded-md disabled:bg-gray-400 hover:bg-indigo-600"><UserPlusIcon className="w-5 h-5 mr-2" />{t('newCustomer')}</button>
            <button onClick={() => navigate('/visits/new')} disabled={profile?.role === 'super_admin'} className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-purple-500 rounded-md disabled:bg-gray-400 hover:bg-purple-600"><BriefcaseIcon className="w-5 h-5 mr-2" />{t('newVisit')}</button>
            {/* Fix: This component is not rendered for 'field_service_employee', so the check is redundant. */}
            <button onClick={() => setIsProductModalOpen(true)} disabled={profile?.role === 'super_admin'} className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-pink-500 rounded-md disabled:bg-gray-400 hover:bg-pink-600"><ArchiveBoxIcon className="w-5 h-5 mr-2" />{t('newProduct')}</button>
            <button onClick={() => setIsTaskModalOpen(true)} disabled={profile?.role === 'super_admin'} className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-amber-500 rounded-md disabled:bg-gray-400 hover:bg-amber-600"><ClipboardDocumentListIcon className="w-5 h-5 mr-2" />{t('addTask')}</button>
            <button onClick={() => setIsExpenseModalOpen(true)} disabled={profile?.role === 'super_admin'} className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-red-500 rounded-md disabled:bg-gray-400 hover:bg-red-600"><CurrencyDollarIcon className="w-5 h-5 mr-2" />{t('addExpense')}</button>
            <button onClick={() => handleOpenAppointmentModal(null, new Date())} className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-teal-600 rounded-md hover:bg-teal-700"><CalendarDaysIcon className="w-5 h-5 mr-2" />{t('addAppointment')}</button>
        </div>
      </div>
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md flex flex-col">{renderHeader()}{appointmentsLoading ? <div className="flex-1 flex items-center justify-center min-h-[400px]">Loading appointments...</div> : <>{view === 'month' && renderMonthView()}{view === 'week' && renderWeekView()}{view === 'day' && renderDayView()}</>}</div>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-3"><StatCard icon={BanknotesIcon} title="Total Revenue (This Year)" value={`€${stats.totalRevenue.toFixed(2)}`} color="bg-green-500" /><StatCard icon={DocumentTextIcon} title="Unpaid Invoices" value={stats.unpaidInvoices} color="bg-yellow-500" onClick={() => navigate('/invoices')} /><StatCard icon={DocumentPlusIcon} title={t('pending_quotes')} value={stats.pendingQuotes} color="bg-blue-500" onClick={() => navigate('/quotes')} /></div>
      <div className="grid grid-cols-1 gap-8">
        <div className="bg-white p-6 rounded-lg shadow-md dark:bg-gray-800"><h2 className="text-lg font-semibold mb-4">{t('sales_overview')}</h2>{hasChartData ? <ResponsiveContainer width="100%" height={300}><BarChart data={salesData} margin={{ top: 5, right: 20, left: -5, bottom: 5 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(200, 200, 200, 0.2)"/><XAxis dataKey="name" tick={{ fontSize: 12 }} stroke="#9ca3af" axisLine={false} tickLine={false} /><YAxis tickFormatter={yAxisTickFormatter} tick={{ fontSize: 12 }} stroke="#9ca3af" axisLine={false} tickLine={false} /><Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(107, 114, 128, 0.1)' }} /><Legend iconType="circle" iconSize={10} wrapperStyle={{ paddingTop: '20px' }} /><Bar dataKey="paid" stackId="sales" name={t('paid')} fill="#22c55e" radius={[4, 4, 0, 0]} /><Bar dataKey="draft" stackId="sales" name={t('draft')} fill="#eab308" radius={[4, 4, 0, 0]} /><Bar dataKey="sent" stackId="sales" name={t('sent')} fill="#3b82f6" radius={[4, 4, 0, 0]} /><Bar dataKey="overdue" stackId="sales" name={t('overdue')} fill="#ef4444" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer> : <div className="flex items-center justify-center h-[300px] text-gray-500 dark:text-gray-400">No sales data for this year.</div>}</div>
        <div className="bg-white rounded-lg shadow-md dark:bg-gray-800 overflow-hidden"><h2 className="p-4 text-lg font-semibold border-b dark:border-gray-700">{t('recent_invoices')}</h2><div className="overflow-x-auto"><table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700"><thead className="bg-gray-50 dark:bg-gray-700/50"><tr><th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Invoice #</th><th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Customer</th>{profile?.role === 'super_admin' && <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Organization</th>}<th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Total</th><th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Status</th><th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">{t('actions')}</th></tr></thead><tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">{recentInvoices.length > 0 ? recentInvoices.map(invoice => (<tr key={invoice.id} className="hover:bg-gray-50 dark:hover:bg-gray-700"><td className="px-6 py-4"><NavLink to={`/invoices/edit/${invoice.id}`} className="font-medium text-primary-600 hover:underline">{invoice.invoice_number}</NavLink></td><td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-200">{invoice.customers?.name || 'N/A'}</td>{profile?.role === 'super_admin' && <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{(invoice as any).organizations?.name || 'N/A'}</td>}<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-200">€{invoice.total_amount.toFixed(2)}</td><td className="px-6 py-4"><span className={`px-2 py-1 text-xs font-semibold rounded-full ${statusColors[invoice.status]} capitalize`}>{t(invoice.status as any)}</span></td><td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2"><button onClick={() => navigate(`/invoices/edit/${invoice.id}`)} title="Edit / View"><PencilIcon className="w-5 h-5 inline-block text-primary-600 hover:text-primary-800"/></button><button onClick={() => handleSendEmail(invoice)} title="Send Email"><EnvelopeIcon className="w-5 h-5 inline-block"/></button><button onClick={() => handleDownloadPDF(invoice.id)} title="Download PDF"><ArrowDownTrayIcon className="w-5 h-5 inline-block"/></button></td></tr>)) : (<tr><td colSpan={profile?.role === 'super_admin' ? 6 : 5} className="p-4 text-center text-gray-500">No recent invoices.</td></tr>)}</tbody></table></div></div>
      </div>
      {isAppointmentModalOpen && <AppointmentModal appointment={selectedAppointment} customers={customers} onClose={handleCloseAppointmentModal} onSave={handleSaveAppointment} defaultDate={modalDefaultDate} />}
      {isProductModalOpen && <ProductModal product={null} closeModal={() => setIsProductModalOpen(false)} onSave={handleSaveProduct} />}
      {isTaskModalOpen && <TaskModal task={null} onClose={() => setIsTaskModalOpen(false)} onSave={handleSaveTask} />}
      {isExpenseModalOpen && <ExpenseModal expense={null} closeModal={() => setIsExpenseModalOpen(false)} onSave={handleSaveExpense} />}
    </div>
  );
};

export default DashboardPage;
