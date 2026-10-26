import React, { useState, useEffect, useMemo } from 'react';
import { User, UserRole, UserStatus, EntryPoint } from '../types';
import { db } from '../services/mockDb';
import GlassCard from '../components/GlassCard';
import { 
  ICONS, 
  AVAILABLE_SYSTEM_TABS, 
  AVAILABLE_SYSTEM_COLUMNS, 
  ALL_COLUMN_IDS, 
  ALL_TAB_IDS 
} from '../constants';

interface UserManagementProps {
  currentUser: User;
}

const UserManagement: React.FC<UserManagementProps> = ({ currentUser }) => {
  const [users, setUsers] = useState<User[]>([]);
  const [entryPoints, setEntryPoints] = useState<EntryPoint[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);

  // Form State
  const [formData, setFormData] = useState<{
    name: string;
    username: string;
    mobile: string;
    email: string;
    password: string;
    role: UserRole;
    status: UserStatus;
    assignedEntryPointId: string;
    allowedTabs: string[];
    allowedColumns: string[];
  }>({
    name: '',
    username: '',
    mobile: '',
    email: '',
    password: '',
    role: UserRole.DATA_ENTRY,
    status: UserStatus.APPROVED,
    assignedEntryPointId: '',
    allowedTabs: ['dashboard', 'registry', 'reports'],
    allowedColumns: [...ALL_COLUMN_IDS]
  });

  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  const isSuperAdmin = currentUser.role === UserRole.SUPER_ADMIN;
  const isAdmin = currentUser.role === UserRole.ADMIN || isSuperAdmin;

  const loadData = () => {
    setUsers(db.getUsers());
    setEntryPoints(db.getEntryPoints());
  };

  useEffect(() => {
    loadData();
    const unsub = () => {};
    db.onDataChange(loadData);
    return unsub;
  }, []);

  // Compute default tabs for a given role
  const getDefaultTabsForRole = (role: UserRole): string[] => {
    return AVAILABLE_SYSTEM_TABS
      .filter(t => {
        if (t.superAdminOnly && role !== UserRole.SUPER_ADMIN) return false;
        return t.defaultFor.includes(role);
      })
      .map(t => t.id);
  };

  // Compute default columns for a given role
  const getDefaultColumnsForRole = (role: UserRole): string[] => {
    if (role === UserRole.CUSTOMER) {
      return ['code', 'supplierName', 'barrels', 'drc', 'status', 'sampleDate'];
    }
    if (role === UserRole.LAB) {
      // Blind testing QA standards: lab technicians do not see supplier identity, quantity, or dates
      return ['code', 'entryPoint', 'drc', 'status', 'remark'];
    }
    return [...ALL_COLUMN_IDS];
  };

  // When changing role in modal, prompt or auto-fill default tabs and columns
  const handleRoleChange = (newRole: UserRole) => {
    setFormData(prev => ({
      ...prev,
      role: newRole,
      allowedTabs: getDefaultTabsForRole(newRole),
      allowedColumns: getDefaultColumnsForRole(newRole)
    }));
  };

  // Open modal for new user
  const handleOpenAddModal = () => {
    setEditingUserId(null);
    setFormError('');
    setFormSuccess('');
    const initialRole = isSuperAdmin ? UserRole.ADMIN : UserRole.DATA_ENTRY;
    setFormData({
      name: '',
      username: '',
      mobile: '',
      email: '',
      password: '',
      role: initialRole,
      status: UserStatus.APPROVED,
      assignedEntryPointId: '',
      allowedTabs: getDefaultTabsForRole(initialRole),
      allowedColumns: getDefaultColumnsForRole(initialRole)
    });
    setIsModalOpen(true);
  };

  // Open modal for editing user
  const handleOpenEditModal = (targetUser: User) => {
    // Permission check: Admin cannot edit Super Admin or another Admin unless Super Admin
    if (!isSuperAdmin && (targetUser.role === UserRole.SUPER_ADMIN || targetUser.role === UserRole.ADMIN)) {
      alert('Only Super Admin can modify Administrator accounts.');
      return;
    }

    setEditingUserId(targetUser.id);
    setFormError('');
    setFormSuccess('');
    setFormData({
      name: targetUser.name,
      username: targetUser.username,
      mobile: targetUser.mobile,
      email: targetUser.email || '',
      password: targetUser.password || '',
      role: targetUser.role,
      status: targetUser.status,
      assignedEntryPointId: targetUser.assignedEntryPointId || '',
      allowedTabs: targetUser.allowedTabs && targetUser.allowedTabs.length > 0 
        ? targetUser.allowedTabs 
        : getDefaultTabsForRole(targetUser.role),
      allowedColumns: targetUser.allowedColumns && targetUser.allowedColumns.length > 0 
        ? targetUser.allowedColumns 
        : getDefaultColumnsForRole(targetUser.role)
    });
    setIsModalOpen(true);
  };

  // Toggle allowed tab
  const handleToggleTab = (tabId: string) => {
    // If not super admin, cannot grant database tab
    if (tabId === 'database' && !isSuperAdmin) return;

    setFormData(prev => {
      const exists = prev.allowedTabs.includes(tabId);
      const updated = exists 
        ? prev.allowedTabs.filter(id => id !== tabId)
        : [...prev.allowedTabs, tabId];
      return { ...prev, allowedTabs: updated };
    });
  };

  // Toggle allowed column
  const handleToggleColumn = (colId: string) => {
    setFormData(prev => {
      const exists = prev.allowedColumns.includes(colId);
      const updated = exists 
        ? prev.allowedColumns.filter(id => id !== colId)
        : [...prev.allowedColumns, colId];
      return { ...prev, allowedColumns: updated };
    });
  };

  // Select/Deselect all columns
  const handleSelectAllColumns = (select: boolean) => {
    setFormData(prev => ({
      ...prev,
      allowedColumns: select ? [...ALL_COLUMN_IDS] : []
    }));
  };

  // Select/Deselect all tabs
  const handleSelectAllTabs = (select: boolean) => {
    setFormData(prev => {
      if (select) {
        const tabs = AVAILABLE_SYSTEM_TABS
          .filter(t => !t.superAdminOnly || (isSuperAdmin && prev.role === UserRole.SUPER_ADMIN))
          .map(t => t.id);
        return { ...prev, allowedTabs: tabs };
      } else {
        return { ...prev, allowedTabs: [] };
      }
    });
  };

  // Save form
  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formData.name.trim()) {
      setFormError('Please enter full name.');
      return;
    }
    if (!formData.username.trim()) {
      setFormError('Please enter a username.');
      return;
    }
    if (!formData.mobile.trim()) {
      setFormError('Please enter a mobile phone number.');
      return;
    }
    if (!editingUserId && !formData.password.trim()) {
      setFormError('Please set a password for the new account.');
      return;
    }

    // Role check: Only Super Admin can add Admin or Super Admin
    if (!isSuperAdmin) {
      if (formData.role === UserRole.ADMIN || formData.role === UserRole.SUPER_ADMIN) {
        setFormError('Only Super Admin is authorized to create Administrator accounts.');
        return;
      }
    }

    // Ensure database tab is not assigned if not super admin
    let finalTabs = [...formData.allowedTabs];
    if (formData.role !== UserRole.SUPER_ADMIN) {
      finalTabs = finalTabs.filter(t => t !== 'database');
    }

    // Find assigned entry point name
    let assignedEpName = '';
    if (formData.assignedEntryPointId) {
      const ep = entryPoints.find(e => e.id === formData.assignedEntryPointId);
      if (ep) assignedEpName = `${ep.name} (${ep.code})`;
    }

    // Check duplicate username if new
    const existing = users.find(u => u.username.toLowerCase() === formData.username.toLowerCase() && u.id !== editingUserId);
    if (existing) {
      setFormError(`Username "${formData.username}" is already in use.`);
      return;
    }

    const targetId = editingUserId || `user-${Date.now()}`;
    const targetUser: User = {
      id: targetId,
      name: formData.name.trim(),
      username: formData.username.trim().toLowerCase(),
      mobile: formData.mobile.trim(),
      email: formData.email.trim(),
      password: formData.password || (editingUserId ? users.find(u => u.id === editingUserId)?.password || '123456' : '123456'),
      role: formData.role,
      status: formData.status,
      assignedEntryPointId: formData.assignedEntryPointId || undefined,
      assignedEntryPointName: assignedEpName || undefined,
      allowedTabs: finalTabs,
      allowedColumns: formData.allowedColumns,
      createdAt: editingUserId ? (users.find(u => u.id === editingUserId)?.createdAt || Date.now()) : Date.now()
    };

    db.saveUser(targetUser);

    setFormSuccess(editingUserId ? 'User permissions updated successfully!' : 'New user created and permissions granted!');
    setTimeout(() => {
      setIsModalOpen(false);
      setFormSuccess('');
    }, 900);
  };

  // Delete user
  const handleDeleteUser = (target: User) => {
    if (target.id === currentUser.id) {
      alert('You cannot delete your own logged-in account.');
      return;
    }
    if (target.role === UserRole.SUPER_ADMIN) {
      alert('Super Admin accounts cannot be deleted.');
      return;
    }
    if (!isSuperAdmin && target.role === UserRole.ADMIN) {
      alert('Only Super Admin can delete Administrator accounts.');
      return;
    }

    if (confirm(`Are you sure you want to remove user "${target.name}" (@${target.username})?`)) {
      db.deleteUser(target.id);
    }
  };

  // Direct status update
  const handleUpdateStatus = (userId: string, newStatus: UserStatus) => {
    const u = users.find(x => x.id === userId);
    if (u) {
      db.saveUser({ ...u, status: newStatus });
    }
  };

  // Filtered list
  const filteredUsers = useMemo(() => {
    return users.filter(u => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return (
          u.name.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          u.mobile.toLowerCase().includes(q) ||
          (u.email && u.email.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [users, roleFilter, statusFilter, searchQuery]);

  // Allowed roles to create
  const creatableRoles = useMemo(() => {
    if (isSuperAdmin) {
      return [
        { role: UserRole.ADMIN, label: 'Administrator (Admin)', desc: 'Can manage operators, lab staff & roles' },
        { role: UserRole.DATA_ENTRY, label: 'Data Entry Operator', desc: 'Sample intake & collection center registration' },
        { role: UserRole.LAB, label: 'Lab Technician', desc: 'Performs DRC testing, batch publishing & certification' },
        { role: UserRole.CUSTOMER, label: 'Customer / Supplier Viewer', desc: 'View certificates and report results' },
        { role: UserRole.SUPER_ADMIN, label: 'Super Administrator', desc: 'Full root access including cloud database sync' }
      ];
    } else {
      // Admin can only add other users (DATA_ENTRY, LAB, CUSTOMER), CANNOT add Admin or Super Admin
      return [
        { role: UserRole.DATA_ENTRY, label: 'Data Entry Operator', desc: 'Sample intake & collection center registration' },
        { role: UserRole.LAB, label: 'Lab Technician', desc: 'Performs DRC testing, batch publishing & certification' },
        { role: UserRole.CUSTOMER, label: 'Customer / Supplier Viewer', desc: 'View certificates and report results' }
      ];
    }
  }, [isSuperAdmin]);

  if (!isAdmin) {
    return (
      <div className="p-8 text-center">
        <GlassCard className="max-w-md mx-auto p-8">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto mb-4 border border-amber-500/30">
            <ICONS.Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">Access Restricted</h2>
          <p className="text-slate-400 text-sm">
            Only Super Administrators and Administrators have permission to manage system users and role permissions.
          </p>
        </GlassCard>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-400 animate-pulse"></span>
            <span className="text-xs uppercase tracking-widest text-indigo-400 font-bold">
              Access Governance & Role-Based Access Control
            </span>
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight flex items-center gap-2">
            <span>User & Permissions Management</span>
            {isSuperAdmin ? (
              <span className="px-2.5 py-0.5 rounded-lg text-xs font-mono font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                Super Admin Mode
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-lg text-xs font-mono font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                Admin Mode
              </span>
            )}
          </h1>
          <p className="text-slate-400 text-sm mt-0.5">
            {isSuperAdmin 
              ? 'Super Admin can add Administrators, operators, set granular tab access, column visibility, and manage the database.'
              : 'Admin can add operational users, assign roles, and customize tab access and column visibility.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-indigo-600/30 flex items-center space-x-2 cursor-pointer group"
          >
            <ICONS.Plus className="w-4 h-4 group-hover:rotate-90 transition-transform" />
            <span>+ Add New User</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <GlassCard className="p-4">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
            Total System Users
          </span>
          <p className="text-2xl font-bold text-white font-mono mt-1">
            {users.length} <span className="text-xs text-slate-500 font-sans">Registered</span>
          </p>
        </GlassCard>

        <GlassCard className="p-4">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
            Admins & Super Admins
          </span>
          <p className="text-2xl font-bold text-purple-400 font-mono mt-1">
            {users.filter(u => u.role === UserRole.SUPER_ADMIN || u.role === UserRole.ADMIN).length} <span className="text-xs text-slate-500 font-sans">Accounts</span>
          </p>
        </GlassCard>

        <GlassCard className="p-4">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
            Operational Staff
          </span>
          <p className="text-2xl font-bold text-emerald-400 font-mono mt-1">
            {users.filter(u => u.role === UserRole.DATA_ENTRY || u.role === UserRole.LAB).length} <span className="text-xs text-slate-500 font-sans">Lab & Entry</span>
          </p>
        </GlassCard>

        <GlassCard className="p-4">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
            Pending Approvals
          </span>
          <p className="text-2xl font-bold text-amber-400 font-mono mt-1">
            {users.filter(u => u.status === UserStatus.PENDING).length} <span className="text-xs text-slate-500 font-sans">Action Needed</span>
          </p>
        </GlassCard>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row items-center gap-3 bg-black/20 p-2 rounded-2xl border border-white/5">
        <div className="relative flex-1 w-full sm:w-auto">
          <ICONS.Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, username, mobile, email..."
            className="w-full bg-slate-900/80 border border-white/10 rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-300 outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="ALL">All Roles</option>
            <option value={UserRole.SUPER_ADMIN}>Super Admin</option>
            <option value={UserRole.ADMIN}>Admin</option>
            <option value={UserRole.DATA_ENTRY}>Data Entry</option>
            <option value={UserRole.LAB}>Lab Technician</option>
            <option value={UserRole.CUSTOMER}>Customer</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-300 outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="ALL">All Status</option>
            <option value={UserStatus.APPROVED}>Approved</option>
            <option value={UserStatus.PENDING}>Pending</option>
            <option value={UserStatus.REJECTED}>Rejected</option>
          </select>
        </div>
      </div>

      {/* Users Table */}
      <GlassCard title={`System Users Directory (${filteredUsers.length})`} subtitle="Manage active credentials, tab navigation rights, and data column visibility">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-white/[0.02]">
                <th className="px-4 py-3">User & Identity</th>
                <th className="px-4 py-3">Assigned Role</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Intake Hub</th>
                <th className="px-4 py-3">Access Tabs</th>
                <th className="px-4 py-3">Visible Columns</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs">
              {filteredUsers.map(u => {
                const isSuper = u.role === UserRole.SUPER_ADMIN;
                const isAdminRole = u.role === UserRole.ADMIN;
                const allowedTabsList = u.allowedTabs && u.allowedTabs.length > 0 
                  ? u.allowedTabs 
                  : getDefaultTabsForRole(u.role);
                const allowedColsList = u.allowedColumns && u.allowedColumns.length > 0 
                  ? u.allowedColumns 
                  : getDefaultColumnsForRole(u.role);

                return (
                  <tr key={u.id} className="hover:bg-white/5 transition-colors">
                    {/* User & Identity */}
                    <td className="px-4 py-3">
                      <div className="flex items-center space-x-3">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs font-mono border ${
                          isSuper 
                            ? 'bg-purple-500/20 text-purple-300 border-purple-500/30' 
                            : isAdminRole 
                              ? 'bg-blue-500/20 text-blue-300 border-blue-500/30'
                              : u.role === UserRole.LAB
                                ? 'bg-pink-500/20 text-pink-300 border-pink-500/30'
                                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        }`}>
                          {u.name.substring(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-semibold text-white flex items-center gap-1.5">
                            <span>{u.name}</span>
                            {u.id === currentUser.id && (
                              <span className="text-[9px] px-1.5 py-0.2 bg-white/10 text-slate-300 rounded-md">You</span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono">@{u.username}</p>
                        </div>
                      </div>
                    </td>

                    {/* Role */}
                    <td className="px-4 py-3">
                      <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider font-mono ${
                        isSuper 
                          ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30' 
                          : isAdminRole 
                            ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                            : u.role === UserRole.LAB
                              ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      }`}>
                        {u.role.replace('_', ' ')}
                      </span>
                    </td>

                    {/* Contact */}
                    <td className="px-4 py-3 text-slate-300 font-mono text-[11px]">
                      <div>{u.mobile}</div>
                      {u.email && <div className="text-[10px] text-slate-500 font-sans">{u.email}</div>}
                    </td>

                    {/* Intake Hub */}
                    <td className="px-4 py-3 text-slate-400 text-[11px]">
                      {u.assignedEntryPointName ? (
                        <span className="text-indigo-300 font-medium">📍 {u.assignedEntryPointName}</span>
                      ) : (
                        <span className="text-slate-600 italic">None</span>
                      )}
                    </td>

                    {/* Allowed Tabs */}
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1 max-w-[200px]">
                        {allowedTabsList.map(tabId => {
                          const tabMeta = AVAILABLE_SYSTEM_TABS.find(t => t.id === tabId);
                          return (
                            <span 
                              key={tabId} 
                              className={`px-1.5 py-0.5 rounded text-[9px] font-mono ${
                                tabId === 'database' 
                                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30 font-bold' 
                                  : 'bg-white/5 text-slate-300 border border-white/5'
                              }`}
                            >
                              {tabMeta ? tabMeta.label : tabId}
                            </span>
                          );
                        })}
                      </div>
                    </td>

                    {/* Allowed Columns */}
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 font-mono text-[11px] font-bold">
                        {allowedColsList.length} / {ALL_COLUMN_IDS.length} Columns
                      </span>
                    </td>

                    {/* Status */}
                    <td className="px-4 py-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider font-mono ${
                        u.status === UserStatus.APPROVED 
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' 
                          : u.status === UserStatus.PENDING 
                            ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30' 
                            : 'bg-red-500/15 text-red-400 border border-red-500/30'
                      }`}>
                        {u.status}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end space-x-1.5">
                        {/* Edit Role & Access Permissions */}
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(u)}
                          title="Edit User Role, Tab Access & Column Visibility"
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-indigo-600/20 text-slate-300 hover:text-indigo-300 transition-colors border border-white/10 cursor-pointer"
                        >
                          <ICONS.Sliders className="w-3.5 h-3.5" />
                        </button>

                        {/* Quick Approve / Reject if Pending */}
                        {u.status === UserStatus.PENDING && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleUpdateStatus(u.id, UserStatus.APPROVED)}
                              title="Approve User"
                              className="p-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 transition-colors border border-emerald-500/20 cursor-pointer"
                            >
                              <ICONS.Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateStatus(u.id, UserStatus.REJECTED)}
                              title="Reject User"
                              className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 transition-colors border border-red-500/20 cursor-pointer"
                            >
                              <ICONS.Trash className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}

                        {/* Delete User */}
                        {u.id !== currentUser.id && u.role !== UserRole.SUPER_ADMIN && (isSuperAdmin || u.role !== UserRole.ADMIN) && (
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u)}
                            title="Delete User"
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition-colors border border-white/5 cursor-pointer"
                          >
                            <ICONS.Trash className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500 italic">
                    No users found matching your search or filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </GlassCard>

      {/* ADD / EDIT USER MODAL WITH TAB & COLUMN SELECTION */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
          <div className="relative w-full max-w-3xl bg-slate-900 border border-white/10 rounded-2xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-6">
              <div>
                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                  <ICONS.UserCheck className="w-5 h-5 text-indigo-400" />
                  <span>{editingUserId ? 'Edit User Role & Access Permissions' : 'Add New User & Set Permissions'}</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Configure role assignment, accessible navigation tabs, and visible table columns.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center text-sm transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-xs flex items-center gap-2">
                <span>⚠️</span>
                <span>{formError}</span>
              </div>
            )}

            {formSuccess && (
              <div className="mb-4 p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400 text-xs flex items-center gap-2">
                <span>✓</span>
                <span>{formSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSaveUser} className="space-y-6">
              
              {/* Basic Credentials Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Full Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. John Doe"
                    className="w-full bg-slate-950/80 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Username <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.username}
                    onChange={(e) => setFormData(prev => ({ ...prev, username: e.target.value.toLowerCase().replace(/\s+/g, '') }))}
                    placeholder="e.g. jdoe"
                    className="w-full bg-slate-950/80 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Mobile Phone Number <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.mobile}
                    onChange={(e) => setFormData(prev => ({ ...prev, mobile: e.target.value }))}
                    placeholder="e.g. 9876543210"
                    className="w-full bg-slate-950/80 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Email Address (Optional)
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                    placeholder="e.g. user@nexus.com"
                    className="w-full bg-slate-950/80 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    {editingUserId ? 'Password (Leave blank to keep current)' : 'Password'} <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.password}
                    onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                    placeholder={editingUserId ? '••••••••' : 'Set login password'}
                    className="w-full bg-slate-950/80 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Account Status
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData(prev => ({ ...prev, status: e.target.value as UserStatus }))}
                    className="w-full bg-slate-950/80 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value={UserStatus.APPROVED}>Approved (Active Access)</option>
                    <option value={UserStatus.PENDING}>Pending Approval</option>
                    <option value={UserStatus.REJECTED}>Rejected (Access Blocked)</option>
                  </select>
                </div>
              </div>

              {/* Role Selection */}
              <div className="bg-slate-950/40 p-4 rounded-xl border border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-white uppercase tracking-wider block">
                    Assign User Role
                  </label>
                  {!isSuperAdmin && (
                    <span className="text-[10px] text-slate-400 bg-white/5 px-2 py-0.5 rounded border border-white/10">
                      Super Admin creates Admins; Admin creates Operational Staff
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {creatableRoles.map(item => {
                    const isSelected = formData.role === item.role;
                    return (
                      <div
                        key={item.role}
                        onClick={() => handleRoleChange(item.role)}
                        className={`p-3 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-600/20 border-indigo-500/50 shadow-sm'
                            : 'bg-black/30 border-white/5 hover:border-white/15'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-xs font-bold ${isSelected ? 'text-indigo-300' : 'text-slate-200'}`}>
                            {item.label}
                          </span>
                          <span className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                            isSelected ? 'border-indigo-400 bg-indigo-500' : 'border-slate-600'
                          }`}>
                            {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white"></span>}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                          {item.desc}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Optional Entry Point Assignment for Data Entry role */}
                {formData.role === UserRole.DATA_ENTRY && (
                  <div className="pt-2 border-t border-white/5">
                    <label className="text-xs font-semibold text-slate-300 block mb-1">
                      Assigned Collection Center / Entry Point
                    </label>
                    <select
                      value={formData.assignedEntryPointId}
                      onChange={(e) => setFormData(prev => ({ ...prev, assignedEntryPointId: e.target.value }))}
                      className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:ring-1 focus:ring-indigo-500"
                    >
                      <option value="">No Specific Center (Global Access)</option>
                      {entryPoints.map(ep => (
                        <option key={ep.id} value={ep.id}>{ep.name} ({ep.code})</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* 1. SELECT ACCESS TABS */}
              <div className="bg-slate-950/40 p-4 rounded-xl border border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-xs font-bold text-white uppercase tracking-wider block flex items-center gap-1.5">
                      <ICONS.Shield className="w-4 h-4 text-indigo-400" />
                      <span>Select Accessible Tabs ({formData.allowedTabs.length} Selected)</span>
                    </label>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Determine which navigation sections this user can view and interact with.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectAllTabs(true)}
                      className="text-[10px] text-indigo-400 hover:text-indigo-300 font-bold px-2 py-1 rounded bg-indigo-500/10 border border-indigo-500/20 cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectAllTabs(false)}
                      className="text-[10px] text-slate-400 hover:text-slate-300 font-bold px-2 py-1 rounded bg-white/5 border border-white/10 cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {AVAILABLE_SYSTEM_TABS.map(tab => {
                    const isChecked = formData.allowedTabs.includes(tab.id);
                    const isDbTab = tab.id === 'database';
                    const isTabDisabled = isDbTab && (!isSuperAdmin || formData.role !== UserRole.SUPER_ADMIN);

                    return (
                      <div
                        key={tab.id}
                        onClick={() => {
                          if (!isTabDisabled) handleToggleTab(tab.id);
                        }}
                        className={`p-3 rounded-xl border transition-all ${
                          isTabDisabled
                            ? 'opacity-40 cursor-not-allowed bg-black/20 border-white/5'
                            : isChecked 
                              ? 'bg-indigo-600/15 border-indigo-500/40 cursor-pointer' 
                              : 'bg-black/30 border-white/5 hover:border-white/15 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex items-center space-x-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={isTabDisabled}
                              onChange={() => {}}
                              className="rounded text-indigo-600 focus:ring-0 cursor-pointer"
                            />
                            <span className={`text-xs font-bold ${isChecked ? 'text-white' : 'text-slate-300'}`}>
                              {tab.label}
                            </span>
                          </div>

                          {isDbTab && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 font-mono">
                              Super Admin Only
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-400 mt-1 pl-5">
                          {tab.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2. SELECT ACCESSIBLE COLUMNS */}
              <div className="bg-slate-950/40 p-4 rounded-xl border border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-xs font-bold text-white uppercase tracking-wider block flex items-center gap-1.5">
                      <ICONS.Columns className="w-4 h-4 text-emerald-400" />
                      <span>Select Accessible Table Columns ({formData.allowedColumns.length} of {ALL_COLUMN_IDS.length} Visible)</span>
                    </label>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Control which data fields (e.g. DRC %, Barrels, Phone Numbers) this user is authorized to see.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectAllColumns(true)}
                      className="text-[10px] text-emerald-400 hover:text-emerald-300 font-bold px-2 py-1 rounded bg-emerald-500/10 border border-emerald-500/20 cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectAllColumns(false)}
                      className="text-[10px] text-slate-400 hover:text-slate-300 font-bold px-2 py-1 rounded bg-white/5 border border-white/10 cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                  {AVAILABLE_SYSTEM_COLUMNS.map(col => {
                    const isChecked = formData.allowedColumns.includes(col.id);
                    return (
                      <div
                        key={col.id}
                        onClick={() => handleToggleColumn(col.id)}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer ${
                          isChecked 
                            ? 'bg-emerald-500/15 border-emerald-500/30' 
                            : 'bg-black/30 border-white/5 hover:border-white/10'
                        }`}
                      >
                        <div className="flex items-center space-x-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {}}
                            className="rounded text-emerald-500 focus:ring-0 cursor-pointer"
                          />
                          <span className={`text-xs font-semibold ${isChecked ? 'text-white' : 'text-slate-400'}`}>
                            {col.label}
                          </span>
                        </div>
                        <span className="text-[9px] text-slate-500 block pl-5 mt-0.5 font-mono">
                          {col.category}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Submit / Cancel Buttons */}
              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white hover:bg-white/5 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-indigo-600/30 flex items-center space-x-2 cursor-pointer"
                >
                  <ICONS.Check className="w-4 h-4" />
                  <span>{editingUserId ? 'Save User & Update Permissions' : 'Create User & Grant Access'}</span>
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default UserManagement;
