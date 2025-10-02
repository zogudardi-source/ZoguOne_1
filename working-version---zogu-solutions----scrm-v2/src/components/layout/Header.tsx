import React, { useState, useRef, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useRefresh } from '../../contexts/RefreshContext';
import { UserCircleIcon, ArrowRightOnRectangleIcon, Bars3Icon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { CubeIcon } from '@heroicons/react/24/solid';
import LanguageSwitcher from '../ui/LanguageSwitcher';

interface HeaderProps {
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
}

const Header: React.FC<HeaderProps> = ({ sidebarOpen, setSidebarOpen }) => {
  const { user, profile, signOut } = useAuth();
  const { triggerRefresh } = useRefresh();
  const location = useLocation();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const isFieldServiceEmployee = profile?.role === 'field_service_employee';
  const isEditorPage = location.pathname.includes('/new') || location.pathname.includes('/edit/');

  const handleRefresh = () => {
    if (isEditorPage) return;
    setIsRefreshing(true);
    triggerRefresh();
    setTimeout(() => setIsRefreshing(false), 1000); // Visual feedback duration
  };

  // Effect to handle closing the dropdown on click outside.
  useEffect(() => {
    const clickHandler = ({ target }: MouseEvent) => {
      if (!dropdownRef.current || !target || dropdownRef.current.contains(target as Node)) {
        return;
      }
      setDropdownOpen(false);
    };
    document.addEventListener('mousedown', clickHandler);
    return () => document.removeEventListener('mousedown', clickHandler);
  }, []);


  return (
    <header className="flex items-center justify-between h-16 px-4 bg-white border-b shrink-0 dark:bg-gray-900 dark:border-gray-700 sm:px-6 lg:px-8">
      <div className="flex items-center space-x-4">
        {/* Mobile sidebar toggle - hide for field service */}
        {!isFieldServiceEmployee && (
            <button
                className="text-gray-500 hover:text-gray-400 lg:hidden"
                onClick={() => setSidebarOpen(!sidebarOpen)}
            >
                <Bars3Icon className="w-6 h-6" />
            </button>
        )}
        
        {/* Brand */}
        <NavLink to="/" className="flex items-center space-x-3">
           <CubeIcon className="w-8 h-8 text-primary-500" />
           <span className="hidden sm:block text-2xl font-bold text-gray-900 dark:text-white">ZOGU Solutions</span>
        </NavLink>
      </div>
      
      <div className="flex items-center space-x-4">
        <button
          onClick={handleRefresh}
          disabled={isEditorPage}
          className="p-2 rounded-full text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
          title="Refresh Data"
          aria-label="Refresh Data"
        >
          <ArrowPathIcon className={`w-5 h-5 ${isRefreshing ? 'animate-spin' : ''}`} />
        </button>

        <LanguageSwitcher />

        <div className="relative" ref={dropdownRef}>
          <button
            className="flex items-center space-x-2 focus:outline-none"
            onClick={() => setDropdownOpen(prev => !prev)}
          >
            <span className="hidden text-sm font-medium text-gray-700 dark:text-gray-200 sm:block">
              {profile?.full_name || user?.email}
            </span>
            <UserCircleIcon className="w-8 h-8 text-gray-500" />
          </button>
          {dropdownOpen && (
            <div 
              className="absolute right-0 w-48 mt-2 py-2 bg-white rounded-md shadow-xl z-20 dark:bg-gray-800"
            >
              <NavLink
                to="/profile"
                onClick={() => setDropdownOpen(false)}
                className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
              >
                Profile
              </NavLink>
              <button
                onClick={() => {
                  setDropdownOpen(false);
                  signOut();
                }}
                className="w-full text-left flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
              >
                <ArrowRightOnRectangleIcon className="w-5 h-5 mr-2" />
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;
