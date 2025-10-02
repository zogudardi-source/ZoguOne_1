import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate, NavLink } from 'react-router-dom';
import { supabase } from '../services/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useRefresh } from '../contexts/RefreshContext';
import { Customer, Visit, VisitStatus, Invoice, Quote, Appointment } from '../types';
import { ArrowLeftIcon, BuildingOffice2Icon, EnvelopeIcon, PhoneIcon, DocumentTextIcon, DocumentPlusIcon, BriefcaseIcon, CalendarDaysIcon } from '@heroicons/react/24/outline';

type TimelineItem = {
    id: string;
    type: 'invoice' | 'quote' | 'visit' | 'appointment';
    date: Date;
    title: string;
    details: string | React.ReactNode;
    link: string;
    status?: string;
    statusColor?: string;
    icon: React.ElementType;
};

type ActiveTab = 'all' | 'invoices' | 'quotes' | 'visits' | 'appointments';

const CustomerDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { t } = useLanguage();
  const { refreshKey } = useRefresh();

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [timelineItems, setTimelineItems] = useState<TimelineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('all');
  const [notesContent, setNotesContent] = useState('');
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  
  const canEditNotes = useMemo(() => {
    if (!profile) return false;
    // Super admin is read-only for org data.
    if (profile.role === 'super_admin') return false;
    // All other roles in an org can edit notes.
    return ['admin', 'key_user', 'field_service_employee'].includes(profile.role);
  }, [profile]);


  const fetchData = useCallback(async () => {
    if (!profile || !id) return;
    setLoading(true);

    // 1. Fetch and validate the customer against the user's organization. This is the primary security check.
    const { data: customerData, error: customerError } = await supabase
      .from('customers')
      .select('*')
      .eq('id', id)
      .eq('org_id', profile.org_id) // Security check
      .single();

    if (customerError || !customerData) {
      console.error('Error fetching customer or unauthorized:', customerError);
      alert('Could not load customer details or you do not have permission.');
      navigate('/customers');
      return;
    }
    setCustomer(customerData);
    setNotesContent(customerData.notes || '');

    // 2. Fetch all related activities for this validated customer.
    const [
        { data: visitsData }, 
        { data: invoicesData },
        { data: quotesData },
        { data: appointmentsData }
    ] = await Promise.all([
        supabase.from('visits').select('*').eq('customer_id', id),
        supabase.from('invoices').select('*').eq('customer_id', id),
        supabase.from('quotes').select('*').eq('customer_id', id),
        supabase.from('appointments').select('*').eq('customer_id', id)
    ]);

    // 3. Process and combine all data into a unified timeline.
    const combinedItems: TimelineItem[] = [];
    
    const visitStatusColors: { [key in VisitStatus]: string } = { planned: 'blue', completed: 'green', cancelled: 'red' };
    (visitsData as Visit[] | null)?.forEach(v => combinedItems.push({
        id: `vis-${v.id}`, type: 'visit', date: new Date(v.visit_date),
        title: `${t('visits')} #${v.visit_number}`,
        details: `${t(v.category.toLowerCase() as any)} at ${v.location}`,
        link: `/visits/edit/${v.id}`, status: t(v.status),
        statusColor: visitStatusColors[v.status], icon: BriefcaseIcon
    }));

    const docStatusColors = { draft: 'yellow', sent: 'blue', accepted: 'green', declined: 'red', paid: 'green', overdue: 'red' };
    (invoicesData as Invoice[] | null)?.forEach(i => combinedItems.push({
        id: `inv-${i.id}`, type: 'invoice', date: new Date(i.issue_date),
        title: `Invoice #${i.invoice_number}`,
        details: `Total: €${i.total_amount.toFixed(2)}`,
        link: `/invoices/edit/${i.id}`, status: t(i.status as any),
        statusColor: docStatusColors[i.status], icon: DocumentTextIcon
    }));

    (quotesData as Quote[] | null)?.forEach(q => combinedItems.push({
        id: `quo-${q.id}`, type: 'quote', date: new Date(q.issue_date),
        title: `Quote #${q.quote_number}`,
        details: `Total: €${q.total_amount.toFixed(2)}`,
        link: `/quotes/edit/${q.id}`, status: t(q.status as any),
        statusColor: docStatusColors[q.status], icon: DocumentPlusIcon
    }));
    
    (appointmentsData as Appointment[] | null)?.forEach(a => combinedItems.push({
        id: `apt-${a.id}`, type: 'appointment', date: new Date(a.start_time),
        title: `Appointment: ${a.title}`,
        details: `Starts at ${new Date(a.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        link: '/appointments', status: undefined, icon: CalendarDaysIcon
    }));
    
    // 4. Sort by date, most recent first.
    combinedItems.sort((a, b) => b.date.getTime() - a.date.getTime());
    setTimelineItems(combinedItems);

    setLoading(false);
  }, [id, profile, navigate, t]);

  useEffect(() => {
    fetchData();
  }, [fetchData, refreshKey]);
  
  const handleSaveNotes = async () => {
    if (!customer || !canEditNotes) return;
    setIsSavingNotes(true);
    const { error } = await supabase
      .from('customers')
      .update({ notes: notesContent })
      .eq('id', customer.id);
    
    if (error) {
      alert('Error saving notes: ' + error.message);
    } else {
      alert('Notes saved successfully!');
      // Update local state to match saved data
      setCustomer(c => c ? { ...c, notes: notesContent } : null);
    }
    setIsSavingNotes(false);
  };
  
  const filteredTimelineItems = useMemo(() => {
    if (activeTab === 'all') return timelineItems;
    // Map tab name to type (e.g., 'invoices' -> 'invoice')
    const type = activeTab.slice(0, -1) as TimelineItem['type'];
    return timelineItems.filter(item => item.type === type);
  }, [activeTab, timelineItems]);


  if (loading) {
    return <div className="text-center p-8">Loading customer details...</div>;
  }
  if (!customer) {
    return <div className="text-center p-8">Customer not found.</div>;
  }
  
  const TABS: { id: ActiveTab, label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'invoices', label: t('invoices') },
    { id: 'quotes', label: t('quotes') },
    { id: 'visits', label: t('visits') },
    { id: 'appointments', label: t('appointments') },
  ];

  return (
    <div className="space-y-8">
      <div>
        <button onClick={() => navigate(-1)} className="flex items-center text-sm text-gray-500 hover:text-gray-700 mb-4">
            <ArrowLeftIcon className="w-4 h-4 mr-2" /> Back
        </button>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{t('customerDetails')}</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          <div className="p-6 bg-white rounded-lg shadow-md dark:bg-gray-800">
            <div className="flex flex-col md:flex-row justify-between items-start">
                <div>
                    <h2 className="text-2xl font-bold text-primary-600">{customer.name}</h2>
                    <p className="text-sm font-mono text-gray-500">{customer.customer_number}</p>
                </div>
                <div className="mt-4 md:mt-0 md:text-right space-y-1 text-sm text-gray-600 dark:text-gray-300">
                   {customer.email && <div className="flex items-center md:justify-end"><EnvelopeIcon className="w-4 h-4 mr-2"/><span>{customer.email}</span></div>}
                   {customer.phone && <div className="flex items-center md:justify-end"><PhoneIcon className="w-4 h-4 mr-2"/><span>{customer.phone}</span></div>}
                   {customer.address && <div className="flex items-center md:justify-end"><BuildingOffice2Icon className="w-4 h-4 mr-2"/><span>{customer.address}</span></div>}
                </div>
            </div>
          </div>
          
          {/* Timeline Section */}
          <div className="bg-white rounded-lg shadow-md dark:bg-gray-800">
            <div className="border-b border-gray-200 dark:border-gray-700">
                <div className="overflow-x-auto">
                    <nav className="-mb-px flex space-x-6 px-6" aria-label="Tabs">
                        {TABS.map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${
                                    activeTab === tab.id
                                        ? 'border-primary-500 text-primary-600'
                                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </nav>
                </div>
            </div>
            
            <div className="p-6">
                {filteredTimelineItems.length > 0 ? (
                    <div className="flow-root">
                        <ul role="list" className="-mb-8">
                            {filteredTimelineItems.map((item, index) => (
                                <li key={item.id}>
                                    <div className="relative pb-8">
                                        {index !== filteredTimelineItems.length - 1 && (
                                            <span className="absolute left-5 top-5 -ml-px h-full w-0.5 bg-gray-200 dark:bg-gray-700" aria-hidden="true" />
                                        )}
                                        <div className="relative flex items-start space-x-4">
                                            <div>
                                                <span className="h-10 w-10 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center ring-8 ring-white dark:ring-gray-800">
                                                    <item.icon className="h-5 w-5 text-gray-500 dark:text-gray-400" aria-hidden="true" />
                                                </span>
                                            </div>
                                            <div className="min-w-0 flex-1 pt-1.5">
                                                <div className="flex items-center justify-between">
                                                    <p className="text-sm text-gray-500 dark:text-gray-400">
                                                       <NavLink to={item.link} className="font-medium text-gray-900 dark:text-white hover:underline">{item.title}</NavLink>
                                                    </p>
                                                    <time dateTime={item.date.toISOString()} className="whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                                                        {item.date.toLocaleDateString()}
                                                    </time>
                                                </div>
                                                 <div className="mt-1 flex items-center gap-x-4">
                                                    <p className="text-sm text-gray-600 dark:text-gray-300">{item.details}</p>
                                                    {item.status && (
                                                        <span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset bg-${item.statusColor}-50 text-${item.statusColor}-700 ring-${item.statusColor}-600/20 capitalize`}>
                                                            {item.status}
                                                        </span>
                                                    )}
                                                 </div>
                                            </div>
                                        </div>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </div>
                ) : (
                     <div className="text-center py-10 text-gray-500">
                        <p>No activities found for this filter.</p>
                    </div>
                )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-1">
          <div className="p-6 bg-white rounded-lg shadow-md dark:bg-gray-800">
            <h3 className="text-lg font-bold mb-3">{t('notes')}</h3>
            <textarea
              value={notesContent}
              onChange={(e) => setNotesContent(e.target.value)}
              readOnly={!canEditNotes}
              rows={10}
              placeholder={canEditNotes ? "Add important notes about this customer..." : "No notes available."}
              className="w-full p-2 border rounded-md dark:bg-gray-700 dark:border-gray-600 read-only:bg-gray-100 dark:read-only:bg-gray-700/50"
            />
            {canEditNotes && (
              <div className="mt-4 flex justify-end">
                <button
                  onClick={handleSaveNotes}
                  disabled={isSavingNotes || notesContent === (customer.notes || '')}
                  className="px-4 py-2 text-white bg-primary-600 rounded-md font-medium hover:bg-primary-700 disabled:bg-primary-300"
                >
                  {isSavingNotes ? "Saving..." : "Save Notes"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomerDetailPage;
