import React, { useRef, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { useLanguage } from '../../contexts/LanguageContext';
import { useAuth } from '../../contexts/AuthContext';
import {
  HomeIcon,
  ArchiveBoxIcon,
  DocumentTextIcon,
  UsersIcon,
  CurrencyDollarIcon,
  UserCircleIcon,
  ChartBarIcon,
  ClipboardDocumentListIcon, // Import new icon for Tasks
  DocumentPlusIcon,
  CalendarDaysIcon,
  UserGroupIcon,
  BriefcaseIcon,
  MapIcon,
} from '@heroicons/react/24/outline';


interface SidebarProps {
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
}

const Sidebar: React.FC<SidebarProps> = ({ sidebarOpen, setSidebarOpen }) => {
  const { t } = useLanguage();
  const { profile } = useAuth();
  const sidebar = useRef<HTMLDivElement>(null);

  // Effect to handle closing the sidebar on click outside on mobile.
  useEffect(() => {
    if (!sidebarOpen) return;

    const clickHandler = ({ target }: MouseEvent) => {
      if (!sidebar.current || !target || sidebar.current.contains(target as Node)) return;
      if (window.innerWidth < 1024) { // Only on mobile where it's an overlay
        setSidebarOpen(false);
      }
    };

    const keyHandler = ({ keyCode }: KeyboardEvent) => {
      if (keyCode === 27 && window.innerWidth < 1024) { // ESC key on mobile
        setSidebarOpen(false);
      }
    };

    document.addEventListener('mousedown', clickHandler);
    document.addEventListener('keydown', keyHandler);
    return () => {
      document.removeEventListener('mousedown', clickHandler);
      document.removeEventListener('keydown', keyHandler);
    };
  }, [sidebarOpen, setSidebarOpen]);
  
  const allNavLinks = [
    { to: '/', label: t('dashboard'), icon: HomeIcon, roles: ['super_admin', 'admin', 'key_user', 'field_service_employee'] },
    { to: '/dispatcher', label: t('dispatcher'), icon: MapIcon, roles: ['super_admin', 'admin', 'key_user'] },
    { to: '/customers', label: t('customers'), icon: UsersIcon, roles: ['super_admin', 'admin', 'key_user', 'field_service_employee'] },
    { to: '/appointments', label: t('appointments'), icon: CalendarDaysIcon, roles: ['super_admin', 'admin', 'key_user', 'field_service_employee'] },
    { to: '/visits', label: t('visits'), icon: BriefcaseIcon, roles: ['super_admin', 'admin', 'key_user', 'field_service_employee'] },
    { to: '/quotes', label: t('quotes'), icon: DocumentPlusIcon, roles: ['super_admin', 'admin', 'key_user', 'field_service_employee'] },
    { to: '/invoices', label: t('invoices'), icon: DocumentTextIcon, roles: ['super_admin', 'admin', 'key_user', 'field_service_employee'] },
    { to: '/inventory', label: t('inventory'), icon: ArchiveBoxIcon, roles: ['super_admin', 'admin', 'key_user', 'field_service_employee'] },
    { to: '/expenses', label: t('expenses'), icon: CurrencyDollarIcon, roles: ['super_admin', 'admin', 'key_user', 'field_service_employee'] },
    { to: '/tasks', label: t('tasks'), icon: ClipboardDocumentListIcon, roles: ['super_admin', 'admin', 'key_user', 'field_service_employee'] },
    { to: '/reports', label: t('reports'), icon: ChartBarIcon, roles: ['super_admin', 'admin', 'key_user'] },
    { to: '/team', label: t('team'), icon: UserGroupIcon, roles: ['super_admin', 'admin', 'key_user'] },
    { to: '/profile', label: t('profile'), icon: UserCircleIcon, roles: ['super_admin', 'admin', 'key_user', 'field_service_employee'] },
  ];

  const visibleNavLinks = allNavLinks.filter(link => profile?.role && link.roles.includes(profile.role));

  return (
      <div
        ref={sidebar}
        className={`flex flex-col z-40 left-0 top-0 h-screen bg-gray-900 shrink-0 transition-all duration-300 ease-in-out
          absolute lg:static overflow-y-auto no-scrollbar p-4 pt-8
          ${ sidebarOpen ? 'w-64 translate-x-0' : 'w-64 -translate-x-full lg:w-0 lg:translate-x-0' }
        `}
      >
        {/* Links */}
        <div className={`space-y-2 transition-opacity duration-200 ${!sidebarOpen && 'lg:opacity-0 lg:invisible'}`}>
          {visibleNavLinks.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                `flex items-center px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-primary-600 text-white'
                    : 'text-gray-400 hover:bg-gray-800 hover:text-white'
                }`
              }
              end={link.to === '/'} // to match only the dashboard route exactly
            >
              <link.icon className="w-5 h-5 mr-3" />
              <span>{link.label}</span>
            </NavLink>
          ))}
        </div>
      </div>
  );
};

export default Sidebar;
