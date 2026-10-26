
import React from 'react';

export const APP_NAME = "Sahyadri DRC";
export const APP_FULL_NAME = "Sahyadri Rubber Board Approved DRC Testing Laboratory";
export const LAB_APPROVAL_TITLE = "Rubber Board Approved DRC Testing Laboratory";
export const LAB_APPROVAL_CERT_NO = "Rubber Board Lab Approval Certificate No. P/1-2/2020-21/E & P";
export const MANAGING_ENTITY_FULL = "Managed by M/s. Sahyadri Rubbers Pvt Ltd, a Company jointly promoted by the Rubber board and RPSs)";
export const MANAGING_COMPANY = "M/s. Sahyadri Rubbers Pvt Ltd";
export const PROMOTED_BY = "Jointly promoted by the Rubber Board & RPSs";
export const APP_VERSION = "2.1.0-PROD";

// Strict official header format required for ALL reports across the system
export const OFFICIAL_REPORT_HEADER = {
  line1: "RUBBER BOARD APPROVED DRC TESTING LABORATORY",
  line2: "Rubber Board Lab Approval Certificate No. P/1-2/2020-21/E & P",
  line3: "Managed by M/s. Sahyadri Rubbers Pvt Ltd, a Company jointly promoted by the Rubber board and RPSs)",
  line4: "Sahyadri Towers, Near krishnan Kovil, Tholicodu Po,Punalur",
  line5: "GST NO. 32AACCS7085A1ZO,CIN.U25199KL1993PTC007524,PH NO. 0475 2222945"
};

export interface ReportMetaItem {
  label: string;
  value: string;
}

export const getOfficialReportHeaderHtml = (
  reportTitle?: string,
  extraMeta?: string | ReportMetaItem[] | any
) => {
  let extraMetaContent = '';

  if (Array.isArray(extraMeta)) {
    extraMetaContent = `
      <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px 12px; margin-top: 8px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 6px 12px; text-align: left;">
        ${extraMeta.map(item => {
          if (!item || typeof item !== 'object') return '';
          const label = item.label || '';
          const val = item.value !== undefined ? String(item.value) : '';
          return `
            <div>
              <span style="color: #64748b; font-size: 8.5px; text-transform: uppercase; font-weight: 700; display: block;">${label}</span>
              <strong style="color: #0f172a; font-size: 11px;">${val}</strong>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else if (typeof extraMeta === 'string') {
    extraMetaContent = extraMeta;
  } else if (extraMeta && typeof extraMeta === 'object') {
    extraMetaContent = `
      <div style="margin-top: 6px; font-size: 10px; color: #334155;">
        ${Object.entries(extraMeta).map(([k, v]) => `<span><strong>${k}:</strong> ${String(v)}</span>`).join(' • ')}
      </div>
    `;
  }

  return `
    <div class="official-report-header" style="text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; width: 100%;">
      <h1 style="font-size: 15px; font-weight: 900; text-transform: uppercase; color: #0f172a; margin: 0 0 2px 0; letter-spacing: 0.3px; line-height: 1.2;">${OFFICIAL_REPORT_HEADER.line1}</h1>
      <div style="font-size: 11px; font-weight: 700; color: #1e293b; margin-bottom: 2px;">${OFFICIAL_REPORT_HEADER.line2}</div>
      <div style="font-size: 10px; font-weight: 600; color: #334155; font-style: italic; margin-bottom: 2px;">${OFFICIAL_REPORT_HEADER.line3}</div>
      <div style="font-size: 9.5px; font-weight: 500; color: #475569; margin-bottom: 2px;">${OFFICIAL_REPORT_HEADER.line4}</div>
      <div style="font-size: 9px; font-family: monospace; font-weight: 700; color: #64748b; margin-bottom: 4px;">${OFFICIAL_REPORT_HEADER.line5}</div>
      ${reportTitle ? `<div style="display: inline-block; font-size: 11.5px; font-weight: 800; color: #4338ca; text-transform: uppercase; letter-spacing: 0.5px; border-top: 1px dashed #cbd5e1; padding-top: 3px; margin-top: 2px;">${reportTitle}</div>` : ''}
      ${extraMetaContent}
    </div>
  `;
};

export const OfficialReportHeader: React.FC<{ 
  subtitle?: string; 
  extraInfo?: React.ReactNode;
  metaItems?: ReportMetaItem[];
  compact?: boolean;
}> = ({ subtitle, extraInfo, metaItems, compact }) => (
  <div className="text-center border-b-2 border-slate-900 pb-3 mb-3 w-full select-none">
    <h1 className={`${compact ? 'text-xs' : 'text-base sm:text-lg'} font-black uppercase text-slate-900 tracking-tight leading-snug`}>
      {OFFICIAL_REPORT_HEADER.line1}
    </h1>
    <p className={`${compact ? 'text-[9px]' : 'text-xs'} font-bold text-slate-800 tracking-wide mt-0.5`}>
      {OFFICIAL_REPORT_HEADER.line2}
    </p>
    <p className={`${compact ? 'text-[8.5px]' : 'text-[11px]'} font-semibold text-slate-700 italic mt-0.5`}>
      {OFFICIAL_REPORT_HEADER.line3}
    </p>
    <p className={`${compact ? 'text-[8px]' : 'text-[10px]'} text-slate-600 font-medium mt-0.5`}>
      {OFFICIAL_REPORT_HEADER.line4}
    </p>
    <p className={`${compact ? 'text-[8px]' : 'text-[10px]'} font-mono text-slate-600 font-bold mt-0.5`}>
      {OFFICIAL_REPORT_HEADER.line5}
    </p>
    {subtitle && (
      <div className="mt-2 pt-1 border-t border-dashed border-slate-300">
        <span className={`${compact ? 'text-[10px]' : 'text-xs'} font-bold text-indigo-700 uppercase tracking-wider`}>
          {subtitle}
        </span>
      </div>
    )}
    {metaItems && metaItems.length > 0 && (
      <div className={`grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2 bg-slate-50 border border-slate-200 rounded-lg ${compact ? 'p-1.5 text-[9px]' : 'p-2 text-xs'} text-left`}>
        {metaItems.map(item => (
          <div key={item.label}>
            <span className="text-[9px] uppercase font-bold text-slate-500 block">{item.label}</span>
            <strong className="text-slate-900 font-semibold">{item.value}</strong>
          </div>
        ))}
      </div>
    )}
    {extraInfo}
  </div>
);

export const COLORS = {
  primary: '#6366f1', // indigo-500
  secondary: '#d946ef', // pink-500
  success: '#10b981', // emerald-500
  danger: '#ef4444', // red-500
  warning: '#f59e0b', // amber-500
  info: '#3b82f6', // blue-500
};

export const ICONS = {
  Dashboard: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/></svg>
  ),
  Database: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/></svg>
  ),
  Users: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
  ),
  Flask: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M10 2v7.5"/><path d="M14 2v7.5"/><path d="M8.5 13a4 4 0 0 0 7 0"/><path d="M5 20a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2 10 10 0 0 0-20 0"/><path d="M3 20h18"/><path d="M14 2h-4"/></svg>
  ),
  Box: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>
  ),
  Plus: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M5 12h14"/><path d="M12 5v14"/></svg>
  ),
  LogOut: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/></svg>
  ),
  Search: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
  ),
  Send: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>
  ),
  Check: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M20 6 9 17l-5-5"/></svg>
  ),
  Trash: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>
  ),
  MapPin: (props: any) => (
     <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
  ),
  FileText: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/><line x1="10" x2="8" y1="9" y2="9"/></svg>
  ),
  Printer: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/></svg>
  ),
  WhatsApp: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" {...props}><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
  ),
  Shield: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
  ),
  UserCheck: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/></svg>
  ),
  Key: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="m21 2-2 2m-1.5 1.5L14 9l-2-2-4 4 2 2-3 3 1.5 1.5-2 2 1.5 1.5-2 2 3.5 3.5a5 5 0 0 0 7-7l2-2 2-2"/></svg>
  ),
  Eye: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
  ),
  Sliders: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/><line x1="1" x2="7" y1="14" y2="14"/><line x1="9" x2="15" y1="8" y2="8"/><line x1="17" x2="23" y1="16" y2="16"/></svg>
  ),
  Columns: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M12 3v18"/></svg>
  ),
  Lock: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
  ),
  Edit: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
  ),
  Filter: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>
  ),
  Clock: (props: any) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
  )
};

export const AVAILABLE_SYSTEM_TABS = [
  { id: 'dashboard', label: 'Dashboard', description: 'Executive analytics and collection center reports', icon: 'Dashboard', defaultFor: ['SUPER_ADMIN', 'ADMIN', 'DATA_ENTRY', 'LAB'] },
  { id: 'registry', label: 'Registry', description: 'Sample intake, barcodes, and entry point registration', icon: 'Users', defaultFor: ['SUPER_ADMIN', 'ADMIN', 'DATA_ENTRY'] },
  { id: 'lab', label: 'Lab Results', description: 'DRC testing, batch certification, and verification', icon: 'Flask', defaultFor: ['SUPER_ADMIN', 'ADMIN', 'LAB'] },
  { id: 'reports', label: 'Reports', description: 'Comprehensive ledger, certificates, and WhatsApp dispatches', icon: 'FileText', defaultFor: ['SUPER_ADMIN', 'ADMIN', 'DATA_ENTRY', 'LAB', 'CUSTOMER'] },
  { id: 'customer_report', label: 'Customer Report', description: 'Party mobile-authenticated DRC report, date filtering & statement printing', icon: 'FileText', defaultFor: ['SUPER_ADMIN', 'ADMIN', 'DATA_ENTRY', 'LAB', 'CUSTOMER'] },
  { id: 'users', label: 'Users & Roles', description: 'Add users, role assignment, tab and column access', icon: 'UserCheck', defaultFor: ['SUPER_ADMIN', 'ADMIN'] },
  { id: 'database', label: 'Database', description: 'Google Sheets sync, cloud database setup (Super Admin Only)', icon: 'Database', defaultFor: ['SUPER_ADMIN'], superAdminOnly: true }
];

export const AVAILABLE_SYSTEM_COLUMNS = [
  { id: 'code', label: 'Sample Code', category: 'Identification', description: 'Unique sample ID (e.g., A101, B202)' },
  { id: 'entryPoint', label: 'Collection Center', category: 'Logistics', description: 'Intake hub or collection center location' },
  { id: 'supplierName', label: 'Supplier Name', category: 'Supplier Info', description: 'Name of the rubber supplier or firm' },
  { id: 'supplierType', label: 'Supplier Category', category: 'Supplier Info', description: 'Individual, RPS Company, or Sub-Supplier' },
  { id: 'mobile', label: 'Supplier Mobile', category: 'Supplier Info', description: 'Contact phone number for communication' },
  { id: 'barrels', label: 'Barrels Count', category: 'Metrics', description: 'Number of barrels delivered' },
  { id: 'drc', label: 'DRC (%) Result', category: 'Lab Analysis', description: 'Certified Dry Rubber Content percentage' },
  { id: 'status', label: 'Sample Status', category: 'Workflow', description: 'Collection, Lab Queue, or Result Ready' },
  { id: 'sampleDate', label: 'Sample Date', category: 'Timestamps', description: 'Date the latex was sampled' },
  { id: 'liftingDate', label: 'Lifting Date', category: 'Timestamps', description: 'Date the batch was lifted from source' },
  { id: 'remark', label: 'Quality Remarks', category: 'Lab Analysis', description: 'Notes on latex grade, purity or condition' }
];

export const ALL_COLUMN_IDS = AVAILABLE_SYSTEM_COLUMNS.map(c => c.id);
export const ALL_TAB_IDS = AVAILABLE_SYSTEM_TABS.map(t => t.id);
