import React, { useState, useCallback, useEffect } from 'react';
import Header from './Header';
import BottomNavBar from './BottomNavBar';
import Chatbot from '../Chatbot';
import TraceMonitor from '../TraceMonitor';
import { useAuth } from '../../contexts/AuthContext';
import TaskModal from '../modals/TaskModal';
import ExpenseModal from '../modals/ExpenseModal';
import AppointmentModal from '../modals/AppointmentModal';
import { supabase } from '../../services/supabase';
import { generateNextNumber } from '../../lib/numberGenerator';
import { Customer } from '../../types';


const MobileLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile } = useAuth();

  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [isAppointmentModalOpen, setIsAppointmentModalOpen] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  
  // Fetch customers once for all modals that might need them
  useEffect(() => {
    const fetchCustomers = async () => {
      if (!profile?.org_id) return;
      const { data } = await supabase.from('customers').select('*').eq('org_id', profile.org_id);
      setCustomers(data || []);
    };
    fetchCustomers();
  }, [profile?.org_id]);
  
  const handleSaveTask = async (taskData: any) => {
    if (!user || !profile?.org_id) return;
    const dataToUpsert = {
        ...taskData,
        user_id: user.id,
        org_id: profile.org_id,
    };
    if (!dataToUpsert.id) {
        const newNumber = await generateNextNumber(profile.org_id, 'task');
        dataToUpsert.task_number = newNumber;
    }
    await supabase.from('tasks').upsert(dataToUpsert);
    setIsTaskModalOpen(false);
  };
  
  const handleSaveExpense = async (expenseData: any) => {
     if (!user || !profile?.org_id) return;
    await supabase.from('expenses').upsert(expenseData);
    setIsExpenseModalOpen(false);
  };
  
  const handleSaveAppointment = async (appointmentData: any) => {
    if (!user || !profile?.org_id) return;
    await supabase.from('appointments').upsert(appointmentData);
    setIsAppointmentModalOpen(false);
    // TODO: Consider a global state/context to trigger refetches in pages
    // For now, the user must navigate away and back to see the new appointment on the dashboard
  };


  return (
    <>
      <div className="flex flex-col h-screen bg-gray-100 dark:bg-gray-800">
        <Header sidebarOpen={false} setSidebarOpen={() => {}} />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 pb-32">
          {children}
        </main>
        <BottomNavBar 
          onOpenTaskModal={() => setIsTaskModalOpen(true)}
          onOpenExpenseModal={() => setIsExpenseModalOpen(true)}
          onOpenAppointmentModal={() => setIsAppointmentModalOpen(true)}
        />
        {/* Only show Chatbot for Super Admins */}
        {profile?.role === 'super_admin' && <Chatbot />}
        {user?.email === 'dardan.zogu@hotmail.com' && <TraceMonitor />}
      </div>
      
      {isTaskModalOpen && (
        <TaskModal 
          task={null} 
          onClose={() => setIsTaskModalOpen(false)} 
          onSave={handleSaveTask} 
        />
      )}
      
      {isExpenseModalOpen && (
        <ExpenseModal 
          expense={null} 
          closeModal={() => setIsExpenseModalOpen(false)} 
          onSave={handleSaveExpense}
        />
      )}

      {isAppointmentModalOpen && (
        <AppointmentModal
          appointment={null}
          customers={customers}
          onClose={() => setIsAppointmentModalOpen(false)}
          onSave={handleSaveAppointment}
          defaultDate={new Date()}
        />
      )}
    </>
  );
};

export default MobileLayout;
