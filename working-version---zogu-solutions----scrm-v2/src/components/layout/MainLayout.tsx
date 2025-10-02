import React from 'react';
import Sidebar from './Sidebar';
import Header from './Header';
import Chatbot from '../Chatbot';
import TraceMonitor from '../TraceMonitor';
import { useAuth } from '../../contexts/AuthContext';
import { Bars3Icon } from '@heroicons/react/24/outline';

const MainLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile } = useAuth();
  // Set initial state based on screen size for a better default experience.
  // Visible on desktop (>=1024px), hidden on mobile by default.
  const [sidebarOpen, setSidebarOpen] = React.useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 1024;
    }
    return false;
  });

  return (
    <div className="relative flex h-screen bg-gray-100 dark:bg-gray-800">
      {/* Sidebar backdrop (mobile), now part of MainLayout */}
      <div
        className={`fixed inset-0 bg-gray-900 bg-opacity-30 z-30 lg:hidden transition-opacity duration-200 ${
          sidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden="true"
        onClick={() => setSidebarOpen(false)}
      ></div>

      <Sidebar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-gray-100 dark:bg-gray-800 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
      
      {/* Desktop toggle button, now part of MainLayout for proper positioning */}
      <button
          className="hidden lg:block absolute top-4 z-50 text-gray-500 bg-white dark:bg-gray-900 p-1.5 rounded-full shadow-md hover:bg-gray-100 dark:hover:bg-gray-700"
          style={{ 
            transition: 'left 0.3s ease-in-out', 
            left: sidebarOpen ? '16rem' : '0.5rem' // w-64 is 16rem
           }}
          onClick={() => setSidebarOpen(!sidebarOpen)}
           aria-label="Toggle sidebar"
        >
          <Bars3Icon className="w-6 h-6" />
        </button>
      
      {/* Only show Chatbot for Super Admins */}
      {profile?.role === 'super_admin' && <Chatbot />}
      {/* Only show Trace Monitor for the specified admin user */}
      {user?.email === 'dardan.zogu@hotmail.com' && <TraceMonitor />}
    </div>
  );
};

export default MainLayout;
