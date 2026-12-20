
import React, { useState, useEffect } from 'react';
import { User, UserRole } from './types';
import Layout from './components/Layout';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Registry from './pages/Registry';
import Lab from './pages/Lab';
import Database from './pages/Database';
import Reports from './pages/Reports';
import CustomerReport from './pages/CustomerReport';
import UserManagement from './pages/UserManagement';
import { db } from './services/mockDb';
import { OfflineIndicator } from './components/OfflineIndicator';

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [currentRoute, setCurrentRoute] = useState<'LOGIN' | 'REGISTER' | 'DASHBOARD'>('LOGIN');
  const [activeTab, setActiveTab] = useState<'dashboard' | 'registry' | 'lab' | 'reports' | 'customer_report' | 'users' | 'database'>('dashboard');

  useEffect(() => {
    // Proactively pull users and data from Google Sheets cloud so new mobile devices have all accounts
    db.syncWithSpreadsheet().catch(() => {});

    const saved = localStorage.getItem('nexus_session');
    if (saved) {
      try {
        const u: User = JSON.parse(saved);
        setUser(u);
        setCurrentRoute('DASHBOARD');
        if (u.role === UserRole.CUSTOMER) {
          setActiveTab('customer_report');
        }
      } catch (e) {
        console.error('Failed to parse saved session', e);
      }
      db.startAutoPull(); // Start syncing when session exists
    }
    return () => db.stopAutoPull();
  }, []);

  const handleLogin = (u: User) => {
    setUser(u);
    localStorage.setItem('nexus_session', JSON.stringify(u));
    setCurrentRoute('DASHBOARD');
    if (u.role === UserRole.CUSTOMER) {
      setActiveTab('customer_report');
    } else {
      setActiveTab('dashboard');
    }
    db.startAutoPull(); // Start syncing on login
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('nexus_session');
    setCurrentRoute('LOGIN');
    setActiveTab('dashboard');
    db.stopAutoPull(); // Stop syncing on logout
  };

  const renderContent = () => {
    if (currentRoute === 'LOGIN') return <Login onLogin={handleLogin} onNavigateToRegister={() => setCurrentRoute('REGISTER')} />;
    if (currentRoute === 'REGISTER') return <Register onNavigateToLogin={() => setCurrentRoute('LOGIN')} />;
    
    if (user) {
      // Direct customer role straight to customer_report
      if (user.role === UserRole.CUSTOMER) {
        return <CustomerReport currentUser={user} onLogout={handleLogout} />;
      }

      // Permission guards
      if (activeTab === 'database' && user.role !== UserRole.SUPER_ADMIN) {
        return <Dashboard user={user} onNavigate={setActiveTab} />;
      }

      if (activeTab === 'users' && user.role !== UserRole.SUPER_ADMIN && user.role !== UserRole.ADMIN) {
        return <Dashboard user={user} onNavigate={setActiveTab} />;
      }

      // If user has specific allowedTabs configured, ensure current activeTab is permitted
      if (user.role !== UserRole.SUPER_ADMIN && user.allowedTabs && user.allowedTabs.length > 0) {
        if (!user.allowedTabs.includes(activeTab)) {
          return <Dashboard user={user} onNavigate={setActiveTab} />;
        }
      }

      switch(activeTab) {
        case 'dashboard': return <Dashboard user={user} onNavigate={setActiveTab} />;
        case 'registry': return <Registry />;
        case 'lab': return <Lab currentUser={user} />;
        case 'reports': return <Reports currentUser={user} />;
        case 'customer_report': return <CustomerReport currentUser={user} onLogout={handleLogout} />;
        case 'users': return <UserManagement currentUser={user} />;
        case 'database': return <Database />;
        default: return <Dashboard user={user} onNavigate={setActiveTab} />;
      }
    }
    return null;
  };

  return (
    <>
      <OfflineIndicator />
      <Layout 
        user={user} 
        onLogout={handleLogout} 
        activeTab={activeTab} 
        setActiveTab={setActiveTab}
      >
        <div className="h-full">
          {renderContent()}
        </div>
      </Layout>
    </>
  );
};

export default App;
