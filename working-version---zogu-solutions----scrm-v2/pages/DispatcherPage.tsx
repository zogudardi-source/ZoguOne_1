import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '../services/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useRefresh } from '../contexts/RefreshContext';
import { Appointment, Customer, Profile, Task, Visit, VisitStatus } from '../types';
import { useNavigate } from 'react-router-dom';
import AppointmentModal from '../components/modals/AppointmentModal';
import TaskModal from '../components/modals/TaskModal';
import {
  PlusIcon, ChevronLeftIcon, ChevronRightIcon, BriefcaseIcon, CalendarDaysIcon, ClipboardDocumentListIcon, XMarkIcon, FunnelIcon, UserCircleIcon
} from '@heroicons/react/24/outline';

type CalendarView = 'month' | 'week' | 'day';

type ScheduledItem = {
  id: string;
  type: 'visit' | 'task' | 'appointment';
  title: string;
  start: Date;
  end: Date;
  employeeId: string;
  employeeName: string;
  link: string;
  color: string;
  icon: React.ElementType;
};

const CreateItemModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onSelect: (type: 'visit' | 'task' | 'appointment') => void;
  t: (key: any) => string;
}> = ({ isOpen, onClose, onSelect, t }) => {
  if (!isOpen) return null;
  const items = [
    { type: 'visit' as const, label: t('newVisit'), icon: BriefcaseIcon },
    { type: 'appointment' as const, label: t('addAppointment'), icon: CalendarDaysIcon },
    { type: 'task' as const, label: t('addTask'), icon: ClipboardDocumentListIcon },
  ];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-sm p-6">
        <h2 className="text-xl font-bold mb-4">{t('whatToCreate')}</h2>
        <div className="space-y-3">
          {items.map(item => (
            <button key={item.type} onClick={() => onSelect(item.type)} className="w-full flex items-center p-3 text-left bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg">
              <item.icon className="w-6 h-6 mr-4 text-primary-600" />
              <span className="font-medium">{item.label}</span>
            </button>
          ))}
        </div>
        <div className="mt-6 text-right">
          <button onClick={onClose} className="px-4 py-2 bg-gray-200 rounded-md text-sm font-medium">{t('cancel')}</button>
        </div>
      </div>
    </div>
  );
};

const DispatcherPage: React.FC = () => {
  const { profile } = useAuth();
  const { t } = useLanguage();
  const { refreshKey, triggerRefresh } = useRefresh();
  const navigate = useNavigate();
  
  const [view, setView] = useState<CalendarView>('week');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<Set<string>>(new Set());
  const [scheduledItems, setScheduledItems] = useState<ScheduledItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  
  // Modal states
  const [modalState, setModalState] = useState<{ type: 'create' | 'task' | 'appointment'; date: Date | null }>({ type: 'create', date: null });
  
  const startOfWeek = (date: Date) => { const d = new Date(date); const day = d.getDay(); const diff = d.getDate() - day + (day === 0 ? -6 : 1); return new Date(d.setDate(diff)); };
  const addDays = (date: Date, days: number) => { const d = new Date(date); d.setDate(d.getDate() + days); return d; };

  const visibleDateRange = useMemo(() => {
    let start = new Date(currentDate); let end = new Date(currentDate);
    if (view === 'month') { const monthStart = new Date(start.getFullYear(), start.getMonth(), 1); start = startOfWeek(monthStart); end = addDays(start, 41); } 
    else if (view === 'week') { start = startOfWeek(currentDate); end = addDays(start, 6); }
    start.setHours(0, 0, 0, 0); end.setHours(23, 59, 59, 999);
    return { start, end };
  }, [currentDate, view]);

  const fetchInitialData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);

    let employeesQuery = supabase.from('profiles').select('*').eq('role', 'field_service_employee');
    if (profile.role !== 'super_admin') employeesQuery = employeesQuery.eq('org_id', profile.org_id);
    const { data: empData } = await employeesQuery;
    setEmployees(empData || []);
    setSelectedEmployeeIds(new Set((empData || []).map(e => e.id)));

    let customersQuery = supabase.from('customers').select('*');
    if (profile.role !== 'super_admin') customersQuery = customersQuery.eq('org_id', profile.org_id);
    const { data: custData } = await customersQuery;
    setCustomers(custData || []);

    setLoading(false);
  }, [profile]);

  useEffect(() => { fetchInitialData(); }, [fetchInitialData, refreshKey]);

  const fetchScheduledItems = useCallback(async () => {
    if (selectedEmployeeIds.size === 0) { setScheduledItems([]); return; }

    const employeeIds = Array.from(selectedEmployeeIds);
    const { start, end } = visibleDateRange;

    const [ {data: visits}, {data: appointments}, {data: tasks} ] = await Promise.all([
        supabase.from('visits').select('*, profiles!inner(full_name, email)').in('assigned_employee_id', employeeIds).gte('visit_date', start.toISOString()).lte('visit_date', end.toISOString()),
        supabase.from('appointments').select('*, profiles!inner(full_name, email)').in('user_id', employeeIds).gte('start_time', start.toISOString()).lte('start_time', end.toISOString()),
        supabase.from('tasks').select('*, profiles!inner(full_name, email)').in('user_id', employeeIds).gte('due_date', start.toISOString()).lte('due_date', end.toISOString())
    ]);

    const combined: ScheduledItem[] = [];
    (visits as (Visit & {profiles: Profile})[] || []).forEach(v => v.assigned_employee_id && combined.push({ id: `v-${v.id}`, type: 'visit', title: v.purpose || v.category, start: new Date(v.visit_date), end: new Date(v.visit_date), employeeId: v.assigned_employee_id, employeeName: v.profiles.full_name || v.profiles.email, link: `/visits/edit/${v.id}`, color: 'bg-purple-200 text-purple-800', icon: BriefcaseIcon }));
    (appointments as (Appointment & {profiles: Profile})[] || []).forEach(a => combined.push({ id: `a-${a.id}`, type: 'appointment', title: a.title, start: new Date(a.start_time), end: new Date(a.end_time), employeeId: a.user_id, employeeName: a.profiles.full_name || a.profiles.email, link: `/appointments`, color: 'bg-teal-200 text-teal-800', icon: CalendarDaysIcon }));
    (tasks as (Task & {profiles: Profile})[] || []).forEach(t => t.due_date && combined.push({ id: `t-${t.id}`, type: 'task', title: t.title, start: new Date(t.due_date), end: new Date(t.due_date), employeeId: t.user_id, employeeName: t.profiles.full_name || t.profiles.email, link: `/tasks`, color: 'bg-amber-200 text-amber-800', icon: ClipboardDocumentListIcon }));
    
    setScheduledItems(combined);
  }, [selectedEmployeeIds, visibleDateRange]);

  useEffect(() => { fetchScheduledItems(); }, [fetchScheduledItems]);
  
  const handleToggleEmployee = (id: string) => {
    setSelectedEmployeeIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      return newSet;
    });
  };

  const handleOpenCreateModal = (date: Date) => setModalState({ type: 'create', date });
  const handleCloseModals = () => setModalState({ type: 'create', date: null });
  
  const handleCreateSelection = (type: 'visit' | 'task' | 'appointment') => {
    if (type === 'visit') {
      navigate('/visits/new', { state: { defaultDate: modalState.date, defaultAssigneeId: selectedEmployeeIds.size === 1 ? Array.from(selectedEmployeeIds)[0] : null } });
      handleCloseModals();
    } else {
      setModalState(prev => ({ ...prev, type }));
    }
  };
  
  const renderCalendarGrid = () => {
    const isToday = (d: Date) => new Date().toDateString() === d.toDateString();
    const days: Date[] = [];
    let day = view === 'month' ? startOfWeek(new Date(currentDate.getFullYear(), currentDate.getMonth(), 1)) : startOfWeek(currentDate);
    const dayCount = view === 'month' ? 42 : 7;
    for (let i = 0; i < dayCount; i++) { days.push(new Date(day)); day = addDays(day, 1); }

    return (
        <div className={`grid ${view === 'month' ? 'grid-cols-7' : 'grid-cols-1 md:grid-cols-7'} flex-1`}>
            {days.map((d, i) => {
                const itemsForDay = scheduledItems.filter(item => new Date(item.start).toDateString() === d.toDateString());
                const isCurrentMonth = view === 'month' && d.getMonth() !== currentDate.getMonth();
                return (
                    <div key={i} className={`border-t border-l dark:border-gray-700 p-2 ${isCurrentMonth ? 'bg-gray-50 dark:bg-gray-800/50' : 'bg-white dark:bg-gray-800'} relative min-h-[120px] flex flex-col`}>
                        <div className="flex justify-between items-center">
                            <span className={`text-sm w-7 h-7 flex items-center justify-center rounded-full ${isToday(d) ? 'bg-primary-600 text-white font-bold' : ''} ${isCurrentMonth ? 'text-gray-400' : ''}`}>
                                {d.getDate()}
                            </span>
                             {view !== 'month' && <span className="text-xs font-bold uppercase text-gray-500">{d.toLocaleDateString(t('dashboard') === 'Dashboard' ? 'en-US' : 'de-DE', { weekday: 'short' })}</span>}
                            <button onClick={() => handleOpenCreateModal(d)} className="p-1 rounded-full hover:bg-gray-200 dark:hover:bg-gray-600"><PlusIcon className="w-4 h-4 text-gray-500"/></button>
                        </div>
                        <div className="mt-2 space-y-1 overflow-y-auto text-xs">
                            {itemsForDay.map(item => (
                                <div key={item.id} onClick={() => navigate(item.link)} className={`p-1 rounded-md cursor-pointer ${item.color}`}>
                                    <p className="font-bold truncate">{item.title}</p>
                                    <p className="truncate opacity-70 flex items-center"><UserCircleIcon className="w-3 h-3 mr-1 inline-block"/>{item.employeeName}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                )
            })}
        </div>
    );
  };
  
  if (loading) return <div className="p-8 text-center">Loading Dispatcher...</div>;

  return (
    <div className="space-y-6 h-full flex flex-col">
        <div className="flex flex-col sm:flex-row justify-between items-center">
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{t('dispatcher')}</h1>
            <button onClick={() => setIsFilterOpen(!isFilterOpen)} className="sm:hidden mt-4 px-4 py-2 bg-white dark:bg-gray-700 rounded-md shadow-sm flex items-center gap-2">
                <FunnelIcon className="w-5 h-5"/> {t('filterByEmployee')}
            </button>
        </div>

        <div className="p-4 bg-white rounded-lg shadow-md dark:bg-gray-800 flex flex-col sm:flex-row items-center gap-4">
            <div className="flex items-center space-x-2">
                <button onClick={() => setCurrentDate(new Date())} className="px-4 py-2 text-sm font-medium border rounded-md dark:border-gray-600">{t('today')}</button>
                <button onClick={() => setCurrentDate(addDays(currentDate, view === 'month' ? -30 : view === 'week' ? -7 : -1))} className="p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700"><ChevronLeftIcon className="w-5 h-5"/></button>
                <button onClick={() => setCurrentDate(addDays(currentDate, view === 'month' ? 30 : view === 'week' ? 7 : 1))} className="p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700"><ChevronRightIcon className="w-5 h-5"/></button>
            </div>
            <h2 className="text-lg font-bold flex-1">{currentDate.toLocaleString('default', { month: 'long', year: 'numeric', day: view === 'day' ? 'numeric' : undefined })}</h2>
            <div className="flex items-center space-x-1 bg-gray-100 dark:bg-gray-700 p-1 rounded-lg">
                {(['day', 'week', 'month'] as CalendarView[]).map(v => (
                    <button key={v} onClick={() => setView(v)} className={`px-3 py-1.5 text-sm font-medium rounded-md capitalize ${view === v ? 'bg-white dark:bg-gray-900 shadow' : 'hover:bg-gray-200 dark:hover:bg-gray-600'}`}>{t(v as any)}</button>
                ))}
            </div>
        </div>
        
        <div className="flex-1 flex flex-col md:flex-row gap-6 overflow-hidden">
            {/* Employee Filter Sidebar */}
            <div className={`shrink-0 md:w-64 bg-white dark:bg-gray-800 rounded-lg shadow-md p-4 flex-col ${isFilterOpen ? 'flex' : 'hidden md:flex'}`}>
                <h3 className="font-bold mb-2">{t('filterByEmployee')}</h3>
                <div className="flex items-center gap-2 mb-2 text-sm">
                    <button onClick={() => setSelectedEmployeeIds(new Set(employees.map(e => e.id)))} className="flex-1 text-primary-600">Select All</button>
                    <button onClick={() => setSelectedEmployeeIds(new Set())} className="flex-1 text-primary-600">Deselect All</button>
                </div>
                <div className="flex-1 space-y-2 overflow-y-auto">
                    {employees.map(emp => (
                        <label key={emp.id} className="flex items-center space-x-2 p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer">
                            <input type="checkbox" checked={selectedEmployeeIds.has(emp.id)} onChange={() => handleToggleEmployee(emp.id)} className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"/>
                            <span>{emp.full_name || emp.email}</span>
                        </label>
                    ))}
                </div>
            </div>
            
            {/* Calendar */}
            <div className="flex-1 bg-white dark:bg-gray-800 rounded-lg shadow-md flex flex-col overflow-hidden">
                {view === 'month' && <div className="grid grid-cols-7 text-center font-semibold text-xs py-2 border-b dark:border-gray-700">
                    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <div key={day}>{day}</div>)}
                </div>}
                {renderCalendarGrid()}
            </div>
        </div>
        
        {/* Modals */}
        <CreateItemModal isOpen={modalState.type === 'create' && modalState.date !== null} onClose={handleCloseModals} onSelect={handleCreateSelection} t={t} />
        {modalState.type === 'task' && modalState.date && <TaskModal task={null} onClose={handleCloseModals} onSave={(task) => { handleCloseModals(); triggerRefresh(); }} assignableEmployees={employees} defaultAssigneeId={selectedEmployeeIds.size === 1 ? Array.from(selectedEmployeeIds)[0] : null} defaultDate={modalState.date.toISOString().split('T')[0]}/>}
        {modalState.type === 'appointment' && modalState.date && <AppointmentModal appointment={null} customers={customers} onClose={handleCloseModals} onSave={() => { handleCloseModals(); triggerRefresh(); }} defaultDate={modalState.date} />}
    </div>
  );
};

export default DispatcherPage;
