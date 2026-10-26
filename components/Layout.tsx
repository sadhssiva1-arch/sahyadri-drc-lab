
import React, { useState, useEffect } from 'react';
import { User, UserRole } from '../types';
import { ICONS, APP_NAME } from '../constants';
import { db } from '../services/mockDb';
import { PWAInstallButton } from './PWAInstallButton';

interface LayoutProps {
  children: React.ReactNode;
  user: User | null;
  onLogout: () => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

const Layout: React.FC<LayoutProps> = ({ children, user, onLogout, activeTab, setActiveTab }) => {
  const [syncState, setSyncState] = useState<{ 
    isSyncing: boolean; 
    type: 'push' | 'pull' | 'idle';
    lastError?: string;
    lastSuccess?: boolean;
  }>({ isSyncing: false, type: 'idle' });

  useEffect(() => {
    db.onSyncStatusChange((status) => {
      setSyncState(status);
    });
  }, []);

  if (!user) return <>{children}</>;

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: ICONS.Dashboard, roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.DATA_ENTRY, UserRole.LAB] },
    { id: 'registry', label: 'Registry', icon: ICONS.Users, roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.DATA_ENTRY] },
    { id: 'lab', label: 'Lab Results', icon: ICONS.Flask, roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.LAB] },
    { id: 'reports', label: 'Reports', icon: ICONS.FileText, roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.DATA_ENTRY, UserRole.LAB] },
    { id: 'customer_report', label: 'Customer Report', icon: ICONS.FileText, roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.DATA_ENTRY, UserRole.LAB, UserRole.CUSTOMER] },
    { id: 'users', label: 'Users & Roles', icon: ICONS.UserCheck, roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN] },
    { id: 'database', label: 'Database', icon: ICONS.Database, roles: [UserRole.SUPER_ADMIN] },
  ].filter(item => {
    // Only Super Admin can ever see the database tab
    if (item.id === 'database' && user.role !== UserRole.SUPER_ADMIN) return false;
    // Must match role
    if (!item.roles.includes(user.role)) return false;
    // If user has custom allowedTabs set, enforce it (Super Admin retains master access)
    if (user.role !== UserRole.SUPER_ADMIN && user.allowedTabs && user.allowedTabs.length > 0) {
      return user.allowedTabs.includes(item.id);
    }
    return true;
  });

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 glass-dark border-r border-white/5 flex flex-col transition-all duration-300">
        <div className="p-6 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-500 flex items-center justify-center shadow-lg shadow-indigo-500/30">
              <span className="font-bold text-white">N</span>
            </div>
            <span className="text-xl font-bold tracking-tight bg-gradient-to-r from-white to-white/60 bg-clip-text text-transparent">
              {APP_NAME}
            </span>
          </div>
        </div>

        {/* Sync Indicator */}
        <div className="px-6 mb-4">
          <button 
            onClick={() => {
              if (user.role === UserRole.SUPER_ADMIN) {
                setActiveTab('database');
              }
            }}
            title={
              user.role === UserRole.SUPER_ADMIN
                ? (syncState.lastError ? `Click to view: ${syncState.lastError}` : 'Click to inspect cloud database')
                : 'Cloud synchronization active'
            }
            className={`w-full flex items-center space-x-2 px-3 py-1.5 rounded-full border transition-all duration-500 ${
              user.role === UserRole.SUPER_ADMIN ? 'cursor-pointer' : 'cursor-default'
            } ${
              syncState.isSyncing 
                ? (syncState.type === 'push' ? 'border-indigo-500/30 bg-indigo-500/10' : 'border-amber-500/30 bg-amber-500/10')
                : syncState.lastError
                  ? 'border-amber-500/40 bg-amber-500/10'
                  : 'border-emerald-500/30 bg-emerald-500/5'
            }`}
          >
             <div className={`w-2 h-2 rounded-full transition-all duration-500 ${
               syncState.isSyncing 
                 ? (syncState.type === 'push' ? 'bg-indigo-400 animate-pulse' : 'bg-amber-400 animate-bounce')
                 : syncState.lastError
                   ? 'bg-amber-400'
                   : 'bg-emerald-400'
             }`} />
             <span className={`text-[10px] font-bold uppercase tracking-widest truncate ${
               syncState.isSyncing 
                 ? (syncState.type === 'push' ? 'text-indigo-400' : 'text-amber-400')
                 : syncState.lastError
                   ? 'text-amber-300'
                   : 'text-emerald-400'
             }`}>
               {syncState.isSyncing 
                 ? (syncState.type === 'push' ? 'Saving to Cloud...' : 'Updating...') 
                 : syncState.lastError
                   ? 'Check Cloud Sync'
                   : 'Cloud Synced'}
             </span>
          </button>
        </div>

        <nav className="flex-1 px-4 py-4 space-y-2">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-200 group ${
                activeTab === item.id 
                  ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 shadow-inner' 
                  : 'text-slate-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <item.icon className={`w-5 h-5 ${activeTab === item.id ? 'text-indigo-400' : 'group-hover:text-white'}`} />
              <span className="font-medium">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-4 mt-auto space-y-3">
          <PWAInstallButton variant="sidebar" />

          <div className="glass rounded-2xl p-4">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center border border-white/10">
                <span className="text-xs font-bold text-indigo-400">{user.username.substring(0,2).toUpperCase()}</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white truncate">{user.name}</p>
                <p className="text-xs text-slate-500 truncate lowercase">{user.role.replace('_', ' ')}</p>
              </div>
            </div>
          </div>
          <button 
            onClick={onLogout}
            className="w-full flex items-center justify-center space-x-2 px-4 py-3 rounded-xl border border-white/5 text-slate-400 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/20 transition-all duration-200"
          >
            <ICONS.LogOut className="w-4 h-4" />
            <span className="text-sm font-medium">Log out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto relative flex flex-col">
        {/* Mobile Header with Install App Button */}
        <div className="md:hidden glass-dark border-b border-white/5 p-3.5 flex items-center justify-between sticky top-0 z-40">
          <div className="flex items-center space-x-2.5">
            <div className="w-7 h-7 rounded-lg bg-indigo-500 flex items-center justify-center font-bold text-white text-xs shadow-md shadow-indigo-500/30">
              S
            </div>
            <span className="font-bold text-sm tracking-tight text-white">{APP_NAME}</span>
          </div>
          <PWAInstallButton />
        </div>

        <div className="p-4 sm:p-8 max-w-7xl mx-auto w-full flex-1">
          {children}
        </div>
      </main>
    </div>
  );
};

export default Layout;
