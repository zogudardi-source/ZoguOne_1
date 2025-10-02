import React, { useState, useEffect } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { Task, Customer, Profile } from '../../types';
import { supabase } from '../../services/supabase';
import { useAuth } from '../../contexts/AuthContext';

interface TaskModalProps {
  task: Task | null;
  onClose: () => void;
  onSave: (task: Partial<Task>) => void;
  assignableEmployees?: Profile[];
  defaultAssigneeId?: string | null;
  defaultDate?: string;
}

const TaskModal: React.FC<TaskModalProps> = ({ task, onClose, onSave, assignableEmployees, defaultAssigneeId, defaultDate }) => {
  const { t } = useLanguage();
  const { user, profile } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [formData, setFormData] = useState({
    title: '',
    due_date: '',
    customer_id: '',
  });
  const [assignedUserId, setAssignedUserId] = useState(defaultAssigneeId || user?.id || '');

  const canAssign = assignableEmployees && assignableEmployees.length > 0;

  useEffect(() => {
    const fetchCustomers = async () => {
      if (!user || !profile?.org_id) return;
      const { data } = await supabase
        .from('customers')
        .select('id, name')
        .eq('org_id', profile.org_id)
        .order('name');
      if (data) setCustomers(data);
    };
    fetchCustomers();
  }, [user, profile]);

  useEffect(() => {
    if (task) {
      setFormData({
        title: task.title,
        due_date: task.due_date || '',
        customer_id: task.customer_id?.toString() || '',
      });
      setAssignedUserId(task.user_id);
    } else {
      setFormData({ title: '', due_date: defaultDate || '', customer_id: '' });
      setAssignedUserId(defaultAssigneeId || user?.id || '');
    }
  }, [task, defaultDate, defaultAssigneeId, user]);
  
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({...prev, [name]: value }));
  };
  
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim()) {
        alert('Title cannot be empty.');
        return;
    }

    onSave({
      id: task?.id,
      title: formData.title,
      due_date: formData.due_date || null,
      is_complete: task?.is_complete || false,
      customer_id: formData.customer_id ? parseInt(formData.customer_id) : null,
      user_id: assignedUserId, // Assign the task to the selected user
    });
  };
  
  return (
     <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50" role="dialog" aria-modal="true" aria-labelledby="task-modal-title">
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-lg p-6">
            <h2 id="task-modal-title" className="text-xl font-bold mb-4">{task ? t('editTask') : t('addTask')}</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">{t('title')}</label>
                    <input 
                        name="title" 
                        value={formData.title} 
                        onChange={handleChange} 
                        placeholder="e.g., Follow up with customer" 
                        required 
                        className="mt-1 w-full p-2 border rounded dark:bg-gray-700 dark:border-gray-600"
                    />
                </div>
                {canAssign && (
                     <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">{t('assignTo')}</label>
                        <select
                            value={assignedUserId}
                            onChange={(e) => setAssignedUserId(e.target.value)}
                            className="mt-1 w-full p-2 border rounded dark:bg-gray-700 dark:border-gray-600"
                        >
                           {assignableEmployees.map(e => (
                                <option key={e.id} value={e.id}>{e.full_name || e.email}</option>
                            ))}
                        </select>
                    </div>
                )}
                 <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">{t('dueDate')} (Optional)</label>
                    <input 
                        name="due_date" 
                        type="date"
                        value={formData.due_date || ''} 
                        onChange={handleChange} 
                        className="mt-1 w-full p-2 border rounded dark:bg-gray-700 dark:border-gray-600"
                    />
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Customer (Optional)</label>
                    <select
                        name="customer_id"
                        value={formData.customer_id}
                        onChange={handleChange}
                        className="mt-1 w-full p-2 border rounded dark:bg-gray-700 dark:border-gray-600"
                    >
                        <option value="">No Customer</option>
                        {customers.map(c => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                    </select>
                </div>
                <div className="flex justify-end space-x-2 pt-2">
                    <button type="button" onClick={onClose} className="px-4 py-2 bg-gray-200 rounded text-sm font-medium dark:bg-gray-600">{t('cancel')}</button>
                    <button type="submit" className="px-4 py-2 text-white bg-primary-600 rounded text-sm font-medium hover:bg-primary-700">{t('save')}</button>
                </div>
            </form>
        </div>
    </div>
  )
}

export default TaskModal;
