// Fix: Created missing AppointmentsPage.tsx component to manage appointments.
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '../services/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useRefresh } from '../contexts/RefreshContext';
import { Appointment, Customer } from '../types';
import AppointmentModal from '../components/modals/AppointmentModal';
import { PlusIcon, ChevronLeftIcon, ChevronRightIcon, DocumentDuplicateIcon } from '@heroicons/react/24/outline';

type CalendarView = 'month' | 'week' | 'day';

const AppointmentsPage: React.FC = () => {
  const { user, profile } = useAuth();
  const { t } = useLanguage();
  const { refreshKey } = useRefresh();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [modalDefaultDate, setModalDefaultDate] = useState<Date | null>(null);

  const [view, setView] = useState<CalendarView>('week');
  const [currentDate, setCurrentDate] = useState(new Date());

  const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
  const endOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0);
  const startOfWeek = (date: Date) => {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); // adjust when day is sunday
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
        end = addDays(start, 41); // 6 weeks view
    } else if (view === 'week') {
        start = startOfWeek(currentDate);
        end = addDays(start, 6);
    }
    
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);

    return { start, end };
  }, [currentDate, view]);

  const fetchAppointments = useCallback(async () => {
    if (!user || !profile) return;
    setLoading(true);

    let query = supabase
      .from('appointments')
      .select('*, customers(name), organizations(name)')
      .gte('start_time', visibleDateRange.start.toISOString())
      .lte('start_time', visibleDateRange.end.toISOString());

    if (profile.role !== 'super_admin') {
      query = query.eq('org_id', profile.org_id);
    }

    const { data, error } = await query.order('start_time', { ascending: true });

    if (error) {
      console.error('Error fetching appointments:', error);
    } else {
      setAppointments(data as any || []);
    }
    setLoading(false);
  }, [user, profile, visibleDateRange]);

  const fetchCustomers = useCallback(async () => {
      if (!user || !profile) return;
      let query = supabase.from('customers').select('*');
      if (profile.role !== 'super_admin') {
          query = query.eq('org_id', profile.org_id);
      }
      const { data, error } = await query;
      if (error) console.error("Error fetching customers", error);
      else setCustomers(data || []);
  }, [user, profile]);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments, refreshKey]);
  
  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers, refreshKey]);

  const handleOpenModal = (appointment: Appointment | null = null, defaultDate: Date | null = null) => {
    setSelectedAppointment(appointment);
    setModalDefaultDate(defaultDate);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedAppointment(null);
    setModalDefaultDate(null);
  };

  const handleSaveAppointment = async () => {
    await fetchAppointments();
    handleCloseModal();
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

  const handleCopyAppointment = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (profile?.role === 'super_admin' || !profile?.org_id) return;
    const apptToCopy = appointments.find(a => a.id === id);
    if (!apptToCopy) return;
  
    if (window.confirm(`Are you sure you want to duplicate "${apptToCopy.title}"?`)) {
      // Manually construct the new object to ensure only valid fields are inserted.
      const newAppointment = {
        user_id: user?.id,
        org_id: apptToCopy.org_id,
        // A new appointment number will be generated on save by the modal logic
        customer_id: apptToCopy.customer_id,
        title: `COPY OF ${apptToCopy.title}`,
        start_time: apptToCopy.start_time,
        end_time: apptToCopy.end_time,
        notes: apptToCopy.notes,
      };
  
      const { error } = await supabase.from('appointments').insert(newAppointment);
  
      if (error) {
        alert('Error duplicating appointment: ' + error.message);
      } else {
        fetchAppointments();
      }
    }
  };


  const renderHeader = () => (
    <div className="flex items-center justify-between p-4 bg-white dark:bg-gray-800 rounded-t-lg shadow">
      <div className="flex items-center space-x-4">
        <button onClick={handleToday} className="px-4 py-2 text-sm font-medium border rounded-md dark:border-gray-600">{t('today')}</button>
        <div className="flex items-center space-x-1">
          <button onClick={handlePrev} className="p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700"><ChevronLeftIcon className="w-5 h-5"/></button>
          <button onClick={handleNext} className="p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700"><ChevronRightIcon className="w-5 h-5"/></button>
        </div>
        <h2 className="text-xl font-bold">
          {currentDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
        </h2>
      </div>
      <div className="flex items-center space-x-2">
        {(['day', 'week', 'month'] as CalendarView[]).map(v => (
          <button key={v} onClick={() => setView(v)} className={`px-3 py-1.5 text-sm font-medium rounded-md capitalize ${view === v ? 'bg-primary-600 text-white' : 'hover:bg-gray-200 dark:hover:bg-gray-700'}`}>{t(v as any)}</button>
        ))}
      </div>
    </div>
  );

  const renderMonthView = () => {
      const days = [];
      let day = startOfWeek(startOfMonth(currentDate));
      for (let i = 0; i < 42; i++) {
        days.push(new Date(day));
        day = addDays(day, 1);
      }
      
      const isToday = (d: Date) => new Date().toDateString() === d.toDateString();

      return (
        <div className="grid grid-cols-7 flex-1">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => (
                <div key={day} className="text-center font-semibold text-xs py-2 border-b dark:border-gray-700">{day}</div>
            ))}
            {days.map((d, i) => {
                const appointmentsForDay = appointments.filter(a => new Date(a.start_time).toDateString() === d.toDateString());
                const isCurrentMonth = d.getMonth() === currentDate.getMonth();
                return (
                    <div 
                        key={i} 
                        className={`border-t border-l dark:border-gray-700 p-2 ${isCurrentMonth ? 'bg-white dark:bg-gray-800' : 'bg-gray-50 dark:bg-gray-800/50'} relative min-h-[100px] flex flex-col cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700`}
                        onClick={() => { setView('day'); setCurrentDate(d); }}
                    >
                        <span className={`absolute top-2 right-2 text-xs w-6 h-6 flex items-center justify-center rounded-full ${isToday(d) ? 'bg-primary-600 text-white' : ''} ${!isCurrentMonth ? 'text-gray-400' : ''}`}>{d.getDate()}</span>
                        <div className="mt-6 space-y-1 overflow-y-auto">
                            {appointmentsForDay.map(appt => (
                                <div key={appt.id} className="bg-primary-100 text-primary-800 text-xs p-1 rounded-md truncate">
                                    <span className="font-mono text-xs">{appt.appointment_number.split('-').pop()}</span> {appt.title}
                                </div>
                            ))}
                        </div>
                    </div>
                )
            })}
        </div>
    );
  };
  
  const renderWeekView = () => {
    const weekDays = [];
    let day = startOfWeek(currentDate);
    for (let i = 0; i < 7; i++) {
        weekDays.push(new Date(day));
        day = addDays(day, 1);
    }

    const isToday = (d: Date) => new Date().toDateString() === d.toDateString();

    return (
        <div className="grid grid-cols-7 flex-1 border-t dark:border-gray-700">
            {weekDays.map((d, i) => {
                const appointmentsForDay = appointments.filter(a => new Date(a.start_time).toDateString() === d.toDateString());
                return (
                    <div key={i} className="border-l dark:border-gray-700 p-2 flex flex-col">
                        <div className="text-center mb-2">
                            <p className="text-xs">{d.toLocaleDateString('default', { weekday: 'short' })}</p>
                            <span className={`text-lg font-bold w-8 h-8 flex items-center justify-center rounded-full mx-auto ${isToday(d) ? 'bg-primary-600 text-white' : ''}`}>{d.getDate()}</span>
                        </div>
                        <div className="flex-1 space-y-2 overflow-y-auto">
                           {appointmentsForDay.length > 0 ? appointmentsForDay.map(appt => (
                                <div key={appt.id} className="bg-primary-100 dark:bg-primary-900/50 p-2 rounded-lg group relative">
                                    <div onClick={() => handleOpenModal(appt)} className="cursor-pointer">
                                        <p className="font-semibold text-sm text-primary-800 dark:text-primary-200 truncate">{appt.title}</p>
                                        <p className="text-xs font-mono text-gray-500">{appt.appointment_number}</p>
                                        <p className="text-xs text-gray-600 dark:text-gray-400">{new Date(appt.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                        <p className="text-xs text-gray-500 dark:text-gray-300 truncate">{appt.customers?.name}</p>
                                        {profile?.role === 'super_admin' && <p className="text-xs text-yellow-600 dark:text-yellow-400 truncate">{(appt as any).organizations?.name}</p>}
                                    </div>
                                    {profile?.role !== 'super_admin' && (
                                        <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button onClick={(e) => handleCopyAppointment(appt.id, e)} className="p-1 rounded-full bg-white/50 hover:bg-white/80 dark:bg-gray-800/50 dark:hover:bg-gray-800/80" title="Duplicate Appointment">
                                                <DocumentDuplicateIcon className="w-4 h-4 text-gray-600 dark:text-gray-300"/>
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )) : (
                                <div className="text-center text-xs text-gray-400 mt-4">No appointments</div>
                            )}
                             <div className="pt-2">
                                <button onClick={() => handleOpenModal(null, d)} className="w-full text-center text-xs text-gray-400 hover:text-primary-600 p-1 rounded-md border border-dashed hover:border-primary-600 disabled:cursor-not-allowed disabled:hover:text-gray-400 disabled:hover:border-gray-400">
                                    + Add
                                </button>
                            </div>
                        </div>
                    </div>
                )
            })}
        </div>
    );
  };
  
  const renderDayView = () => {
      const appointmentsForDay = appointments.filter(a => new Date(a.start_time).toDateString() === currentDate.toDateString());
      return (
        <div className="p-4 flex-1 overflow-y-auto bg-white dark:bg-gray-800">
            {appointmentsForDay.length > 0 ? (
                <ul className="space-y-4">
                    {appointmentsForDay.map(appt => (
                        <li key={appt.id} className="p-4 rounded-lg shadow flex items-center justify-between hover:shadow-lg bg-gray-50 dark:bg-gray-700/50">
                            <div onClick={() => handleOpenModal(appt)} className="flex-1 cursor-pointer flex items-start space-x-4">
                                <div className="text-center font-semibold text-primary-600 dark:text-primary-400">
                                    <p>{new Date(appt.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                    <p className="text-xs text-gray-400">to</p>
                                    <p>{new Date(appt.end_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                </div>
                                <div className="flex-1">
                                    <h3 className="font-bold text-lg">{appt.title}</h3>
                                    <p className="font-mono text-xs text-gray-500">{appt.appointment_number}</p>
                                    <p className="text-sm text-gray-600 dark:text-gray-300">{appt.customers?.name}</p>
                                    {profile?.role === 'super_admin' && <p className="text-sm text-yellow-600 dark:text-yellow-400">{(appt as any).organizations?.name}</p>}
                                    {appt.notes && <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 italic">"{appt.notes}"</p>}
                                </div>
                            </div>
                            {profile?.role !== 'super_admin' && (
                                <div className="pl-4 flex-shrink-0">
                                    <button onClick={(e) => handleCopyAppointment(appt.id, e)} className="p-2 rounded-full hover:bg-gray-200 dark:hover:bg-gray-600" title="Duplicate Appointment">
                                        <DocumentDuplicateIcon className="w-5 h-5 text-gray-500 dark:text-gray-400" />
                                    </button>
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            ) : (
                <div className="text-center py-16 text-gray-500">{t('noAppointmentsFound')} for this day.</div>
            )}
        </div>
      );
  };

  return (
    <>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{t('appointments')}</h1>
          <button
            onClick={() => handleOpenModal(null, currentDate)}
            className="inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-primary-600 border border-transparent rounded-md shadow-sm hover:bg-primary-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
          >
            <PlusIcon className="w-5 h-5 mr-2" />
            {t('addAppointment')}
          </button>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md flex flex-col h-[calc(100vh-12rem)]">
          {renderHeader()}
          {loading ? (
            <div className="flex-1 flex items-center justify-center">Loading...</div>
          ) : (
            <>
              {view === 'month' && renderMonthView()}
              {view === 'week' && renderWeekView()}
              {view === 'day' && renderDayView()}
            </>
          )}
        </div>
      </div>
      {isModalOpen && (
        <AppointmentModal 
            appointment={selectedAppointment} 
            customers={customers}
            onClose={handleCloseModal} 
            onSave={handleSaveAppointment}
            defaultDate={modalDefaultDate}
        />
      )}
    </>
  );
};

export default AppointmentsPage;
