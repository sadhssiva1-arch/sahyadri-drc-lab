import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../services/mockDb';
import { Sample, SampleStatus, EntryPoint, RPS, Individual, RPSIndividual, User, UserRole } from '../types';
import GlassCard from '../components/GlassCard';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { 
  ICONS, 
  APP_NAME, 
  OFFICIAL_REPORT_HEADER, 
  OfficialReportHeader, 
  getOfficialReportHeaderHtml 
} from '../constants';

interface CustomerReportProps {
  currentUser?: User | null;
  onLogout?: () => void;
}

interface AuthenticatedParty {
  id: string;
  name: string;
  mobile: string;
  supplierType: 'INDIVIDUAL' | 'RPS' | 'RPS_INDIVIDUAL';
  parentRps?: string;
  username?: string;
}

export const CustomerReport: React.FC<CustomerReportProps> = ({ currentUser, onLogout }) => {
  // Static reference data
  const [samples, setSamples] = useState<Sample[]>([]);
  const [individuals, setIndividuals] = useState<Individual[]>([]);
  const [rpsList, setRpsList] = useState<RPS[]>([]);
  const [subSuppliers, setSubSuppliers] = useState<RPSIndividual[]>([]);
  const [entryPoints, setEntryPoints] = useState<EntryPoint[]>([]);

  // Authentication State for Party Portal
  const [authInput, setAuthInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [authenticatedParty, setAuthenticatedParty] = useState<AuthenticatedParty | null>(() => {
    if (currentUser && currentUser.role === UserRole.CUSTOMER) {
      return {
        id: currentUser.id,
        name: currentUser.name,
        mobile: currentUser.mobile || currentUser.username,
        supplierType: 'INDIVIDUAL',
        username: currentUser.username
      };
    }
    return null;
  });

  // Admin Tools State
  const [isAdminSwitcherOpen, setIsAdminSwitcherOpen] = useState(false);
  const [isPasswordManagerOpen, setIsPasswordManagerOpen] = useState(false);
  const [manageMobile, setManageMobile] = useState('');
  const [manageNewPassword, setManageNewPassword] = useState('');
  const [manageSuccessMsg, setManageSuccessMsg] = useState('');

  // Date Filtering State
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [activeDatePreset, setActiveDatePreset] = useState<string>('ALL');

  // Search & Filter within party's records
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'CERTIFIED' | 'PENDING'>('ALL');
  const [sortBy, setSortBy] = useState<'DATE_DESC' | 'DATE_ASC' | 'DRC_DESC' | 'DRC_ASC'>('DATE_DESC');

  // Print & Modal State
  const [printPaperSize, setPrintPaperSize] = useState<'a4' | 'half_a4'>('a4');
  const [isPrintPreviewOpen, setIsPrintPreviewOpen] = useState(false);
  const [selectedSingleCert, setSelectedSingleCert] = useState<Sample | null>(null);

  // Load and subscribe to database
  const loadDbData = () => {
    setSamples(db.getSamples());
    setIndividuals(db.getIndividuals());
    setRpsList(db.getRPS());
    setSubSuppliers(db.getSubSuppliers());
    setEntryPoints(db.getEntryPoints());
  };

  useEffect(() => {
    loadDbData();
    db.onDataChange(loadDbData);
  }, []);

  // Utility to clean phone number to standard 10 digits
  const cleanPhone = (p: any): string => {
    if (!p) return '';
    return String(p).replace(/\D/g, '').slice(-10);
  };

  // Helper to find mobile number and metadata for any sample
  const getSupplierInfoForSample = (sample: Sample) => {
    const sName = sample.supplierName || '';
    if (sample.supplierType === 'INDIVIDUAL') {
      const ind = individuals.find(i => i.id === sample.supplierId || (i.name && sName && i.name.toLowerCase() === sName.toLowerCase()));
      return {
        id: ind?.id || sample.supplierId,
        name: ind?.name || sName || 'Individual Planter',
        mobile: ind?.mobile || '',
        supplierType: 'INDIVIDUAL' as const,
        parentRps: undefined
      };
    } else if (sample.supplierType === 'RPS_INDIVIDUAL') {
      const sub = subSuppliers.find(s => s.id === sample.supplierId || (sName && s.name && sName.includes(s.name)));
      const parentRps = sub ? rpsList.find(r => r.id === sub.rpsId) : undefined;
      return {
        id: sub?.id || sample.supplierId,
        name: sub?.name || sName || 'Sub-Supplier',
        mobile: sub?.mobile || parentRps?.mobile || '',
        supplierType: 'RPS_INDIVIDUAL' as const,
        parentRps: parentRps?.name || (sName ? sName.split('/')[0]?.trim() : undefined)
      };
    } else {
      const rps = rpsList.find(r => r.id === sample.supplierId || (r.name && sName && r.name.toLowerCase() === sName.toLowerCase()));
      return {
        id: rps?.id || sample.supplierId,
        name: rps?.name || sName || 'RPS Company',
        mobile: rps?.mobile || '',
        supplierType: 'RPS' as const,
        parentRps: undefined
      };
    }
  };

  // All distinct registered parties in the system
  const allRegisteredParties = useMemo<AuthenticatedParty[]>(() => {
    const list: AuthenticatedParty[] = [];
    const seen = new Set<string>();

    individuals.forEach(ind => {
      const p = cleanPhone(ind.mobile);
      if (p && !seen.has(p)) {
        seen.add(p);
        list.push({
          id: ind.id,
          name: ind.name,
          mobile: ind.mobile,
          supplierType: 'INDIVIDUAL'
        });
      }
    });

    rpsList.forEach(rps => {
      const p = cleanPhone(rps.mobile);
      if (p && !seen.has(p)) {
        seen.add(p);
        list.push({
          id: rps.id,
          name: rps.name,
          mobile: rps.mobile,
          supplierType: 'RPS'
        });
      }
    });

    subSuppliers.forEach(sub => {
      const p = cleanPhone(sub.mobile);
      if (p && !seen.has(p)) {
        seen.add(p);
        const parent = rpsList.find(r => r.id === sub.rpsId);
        list.push({
          id: sub.id,
          name: sub.name,
          mobile: sub.mobile,
          supplierType: 'RPS_INDIVIDUAL',
          parentRps: parent?.name
        });
      }
    });

    return list;
  }, [individuals, rpsList, subSuppliers]);

  // Auto-connect if currently logged-in user is a customer
  useEffect(() => {
    if (currentUser && currentUser.role === UserRole.CUSTOMER) {
      const userPhone = cleanPhone(currentUser.mobile) || cleanPhone(currentUser.username);
      const match = allRegisteredParties.find(p => cleanPhone(p.mobile) === userPhone);
      if (match) {
        setAuthenticatedParty({ ...match, username: currentUser.username });
      } else {
        setAuthenticatedParty({
          id: currentUser.id,
          name: currentUser.name,
          mobile: currentUser.mobile || currentUser.username,
          supplierType: 'INDIVIDUAL',
          username: currentUser.username
        });
      }
    }
  }, [currentUser, allRegisteredParties]);

  // Authenticate Party via Username and Password
  const handlePartyLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');

    const query = authInput.trim();
    const enteredPassword = passwordInput.trim();

    if (!query) {
      setLoginError('Please enter your username or registered mobile number.');
      return;
    }
    if (!enteredPassword) {
      setLoginError('Please enter your party password.');
      return;
    }

    const cleanInput = cleanPhone(query);

    // 1. Check if input matches a user in the Users collection
    const systemUsers = db.getUsers();
    const matchedUser = systemUsers.find(u => 
      (u.username.toLowerCase() === query.toLowerCase() || (cleanInput && cleanPhone(u.mobile) === cleanInput)) &&
      u.password === enteredPassword
    );

    if (matchedUser) {
      const userPhone = cleanPhone(matchedUser.mobile);
      if (!userPhone) {
        setLoginError('This user account does not have a registered mobile number associated.');
        return;
      }
      const matchingParty = allRegisteredParties.find(p => cleanPhone(p.mobile) === userPhone);
      setAuthenticatedParty({
        id: matchingParty?.id || matchedUser.id,
        name: matchingParty?.name || matchedUser.name,
        mobile: matchedUser.mobile,
        supplierType: matchingParty?.supplierType || 'INDIVIDUAL',
        parentRps: matchingParty?.parentRps,
        username: matchedUser.username
      });
      return;
    }

    // 2. Check if input matches a registered Party by phone number or name
    const party = allRegisteredParties.find(p => 
      (cleanInput && cleanPhone(p.mobile) === cleanInput) ||
      p.name.toLowerCase() === query.toLowerCase()
    );

    if (party) {
      const partyPassword = db.getPartyPassword(party.mobile);
      if (partyPassword === enteredPassword) {
        setAuthenticatedParty(party);
        return;
      } else {
        setLoginError('Invalid password for this party account. Please check with the laboratory.');
        return;
      }
    }

    setLoginError('No registered party found matching this username or mobile number.');
  };

  // Staff / Admin Direct Party Selection
  const handleAdminSelectParty = (party: AuthenticatedParty) => {
    setAuthenticatedParty(party);
    setIsAdminSwitcherOpen(false);
  };

  // Date Preset Handlers
  const handleApplyPreset = (preset: 'ALL' | 'TODAY' | 'WEEK' | 'MONTH' | 'LAST30' | 'LAST90') => {
    setActiveDatePreset(preset);
    const now = new Date();
    const toStr = now.toISOString().split('T')[0];

    if (preset === 'ALL') {
      setDateFrom('');
      setDateTo('');
      return;
    }

    if (preset === 'TODAY') {
      setDateFrom(toStr);
      setDateTo(toStr);
      return;
    }

    if (preset === 'WEEK') {
      const past = new Date(now.getTime() - 7 * 86400000);
      setDateFrom(past.toISOString().split('T')[0]);
      setDateTo(toStr);
      return;
    }

    if (preset === 'MONTH') {
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      setDateFrom(`${year}-${month}-01`);
      setDateTo(toStr);
      return;
    }

    if (preset === 'LAST30') {
      const past = new Date(now.getTime() - 30 * 86400000);
      setDateFrom(past.toISOString().split('T')[0]);
      setDateTo(toStr);
      return;
    }

    if (preset === 'LAST90') {
      const past = new Date(now.getTime() - 90 * 86400000);
      setDateFrom(past.toISOString().split('T')[0]);
      setDateTo(toStr);
      return;
    }
  };

  // STRICT PARTY DATA FILTER: Only samples matching this party's mobile number!
  const partyRawSamples = useMemo(() => {
    if (!authenticatedParty) return [];
    const partyPhone = cleanPhone(authenticatedParty.mobile);
    if (!partyPhone) return [];

    return samples.filter(sample => {
      const info = getSupplierInfoForSample(sample);
      const samplePhone = cleanPhone(info.mobile);
      return samplePhone === partyPhone;
    });
  }, [samples, authenticatedParty, individuals, rpsList, subSuppliers]);

  // Date filtered & user searched samples
  const filteredSamples = useMemo(() => {
    return partyRawSamples.filter(s => {
      // Date range filtering
      const sampleDateVal = s.sampleDate || (s.createdAt ? new Date(s.createdAt).toISOString().split('T')[0] : '');

      if (dateFrom && sampleDateVal && sampleDateVal < dateFrom) return false;
      if (dateTo && sampleDateVal && sampleDateVal > dateTo) return false;

      // Status Filter
      if (statusFilter === 'CERTIFIED' && s.status !== SampleStatus.RESULT_READY) return false;
      if (statusFilter === 'PENDING' && s.status === SampleStatus.RESULT_READY) return false;

      // Text search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const codeMatch = (s.code || '').toLowerCase().includes(q);
        const centerMatch = (s.entryPoint || '').toLowerCase().includes(q);
        const remarkMatch = (s.remark || '').toLowerCase().includes(q);
        const drcMatch = s.drc !== undefined && String(s.drc).includes(q);
        if (!codeMatch && !centerMatch && !remarkMatch && !drcMatch) return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === 'DATE_DESC') {
        return (b.sampleDate || '').localeCompare(a.sampleDate || '') || (b.createdAt || 0) - (a.createdAt || 0);
      }
      if (sortBy === 'DATE_ASC') {
        return (a.sampleDate || '').localeCompare(b.sampleDate || '') || (a.createdAt || 0) - (b.createdAt || 0);
      }
      if (sortBy === 'DRC_DESC') {
        return (b.drc || 0) - (a.drc || 0);
      }
      if (sortBy === 'DRC_ASC') {
        return (a.drc || 0) - (b.drc || 0);
      }
      return 0;
    });
  }, [partyRawSamples, dateFrom, dateTo, statusFilter, searchQuery, sortBy]);

  // Aggregated Metrics for the active party and date range
  const metrics = useMemo(() => {
    const totalLots = filteredSamples.length;
    const totalBarrels = filteredSamples.reduce((acc, s) => acc + (s.barrels || 0), 0);
    const certified = filteredSamples.filter(s => s.status === SampleStatus.RESULT_READY && s.drc !== undefined);
    
    let avgDrc = 0;
    let minDrc = 0;
    let maxDrc = 0;

    if (certified.length > 0) {
      const sumDrc = certified.reduce((acc, s) => acc + (s.drc || 0), 0);
      avgDrc = sumDrc / certified.length;
      const drcVals = certified.map(s => s.drc || 0);
      minDrc = Math.min(...drcVals);
      maxDrc = Math.max(...drcVals);
    }

    return {
      totalLots,
      totalBarrels,
      certifiedCount: certified.length,
      pendingCount: totalLots - certified.length,
      avgDrc: avgDrc.toFixed(2),
      minDrc: minDrc.toFixed(2),
      maxDrc: maxDrc.toFixed(2)
    };
  }, [filteredSamples]);

  // Open Printable Report Popup (Supports A4 and Half of A4 / A5)
  const handlePrintCustomerReport = (overridePaper?: 'a4' | 'half_a4') => {
    if (!authenticatedParty) return;

    const chosenPaper = overridePaper || printPaperSize;
    const printWin = window.open('', '_blank');
    if (!printWin) return;

    const reportRef = `CUST-${cleanPhone(authenticatedParty.mobile)}-${Date.now().toString().slice(-6)}`;
    const issueDateStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const periodStr = dateFrom && dateTo ? `${dateFrom} to ${dateTo}` : (dateFrom ? `From ${dateFrom}` : (dateTo ? `Up to ${dateTo}` : 'Complete History'));

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>${authenticatedParty.name} - DRC Statement of Account</title>
          <style id="cust-page-style">
            @page {
              size: ${chosenPaper === 'half_a4' ? 'A5 portrait' : 'A4 portrait'};
              margin: ${chosenPaper === 'half_a4' ? '6mm 8mm 6mm 8mm' : '12mm 15mm 12mm 15mm'};
            }
            * { box-sizing: border-box; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
              color: #0f172a;
              background: #f8fafc;
              margin: 0;
              padding: 0;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }

            /* On-Screen Preview Bar */
            .toolbar {
              background: #0f172a;
              color: #fff;
              padding: 10px 18px;
              display: flex;
              justify-content: space-between;
              align-items: center;
              font-size: 13px;
              position: sticky;
              top: 0;
              z-index: 1000;
              box-shadow: 0 4px 12px rgba(0,0,0,0.25);
            }
            .paper-selector {
              display: inline-flex;
              align-items: center;
              background: rgba(255, 255, 255, 0.12);
              border: 1px solid rgba(255, 255, 255, 0.25);
              border-radius: 6px;
              padding: 2px;
              margin-right: 8px;
            }
            .paper-btn {
              background: transparent;
              color: #94a3b8;
              border: none;
              padding: 5px 12px;
              font-size: 11px;
              font-weight: 700;
              border-radius: 4px;
              cursor: pointer;
              transition: all 0.15s;
            }
            .paper-btn.active {
              background: #4f46e5;
              color: #ffffff;
            }
            .btn-print {
              background: #10b981;
              color: #fff;
              border: none;
              padding: 6px 16px;
              font-weight: 700;
              border-radius: 6px;
              cursor: pointer;
              font-size: 12px;
            }
            .btn-close {
              background: rgba(255,255,255,0.15);
              color: #fff;
              border: none;
              padding: 6px 12px;
              border-radius: 6px;
              cursor: pointer;
              font-size: 12px;
            }

            /* Printable Sheet Canvas */
            .sheet {
              background: #fff;
              margin: 16px auto;
              padding: 24px 28px;
              max-width: 210mm;
              min-height: 297mm;
              box-shadow: 0 4px 20px rgba(0,0,0,0.08);
              border: 1px solid #cbd5e1;
            }

            /* Half of A4 (A5) Scaling */
            body.page-half_a4 .sheet {
              max-width: 148mm;
              min-height: 210mm;
              padding: 14px 16px;
              font-size: 10px;
            }
            body.page-half_a4 .party-badge {
              padding: 8px 10px;
              margin-bottom: 8px;
            }
            body.page-half_a4 .kpi-row {
              gap: 6px;
              margin-bottom: 10px;
            }
            body.page-half_a4 .kpi-item {
              padding: 5px 8px;
            }
            body.page-half_a4 .kpi-item .val {
              font-size: 13px;
            }
            body.page-half_a4 table th, body.page-half_a4 table td {
              padding: 4px 6px;
              font-size: 9px;
            }

            /* Customer Metadata Strip */
            .party-badge {
              background: #f1f5f9;
              border: 1px solid #cbd5e1;
              border-left: 4px solid #4338ca;
              border-radius: 6px;
              padding: 10px 14px;
              margin: 12px 0 14px 0;
              display: flex;
              justify-content: space-between;
              align-items: center;
              flex-wrap: wrap;
              gap: 8px;
            }
            .party-meta-left h3 {
              margin: 0;
              font-size: 15px;
              font-weight: 800;
              color: #0f172a;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            .party-meta-left p {
              margin: 2px 0 0 0;
              font-size: 11px;
              color: #475569;
              font-weight: 600;
            }
            .party-meta-right {
              text-align: right;
              font-size: 11px;
            }

            /* Summary KPIs */
            .kpi-row {
              display: grid;
              grid-template-columns: repeat(4, 1fr);
              gap: 8px;
              margin-bottom: 14px;
            }
            .kpi-item {
              background: #f8fafc;
              border: 1px solid #e2e8f0;
              border-radius: 6px;
              padding: 8px 12px;
              text-align: center;
            }
            .kpi-item span {
              display: block;
              font-size: 9px;
              font-weight: 700;
              text-transform: uppercase;
              color: #64748b;
            }
            .kpi-item .val {
              font-size: 16px;
              font-weight: 900;
              color: #0f172a;
              margin-top: 2px;
              font-family: monospace;
            }

            /* Items Table */
            table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 16px;
            }
            th {
              background: #0f172a;
              color: #fff;
              font-size: 9.5px;
              font-weight: 700;
              text-transform: uppercase;
              letter-spacing: 0.5px;
              padding: 6px 8px;
              border: 1px solid #0f172a;
            }
            td {
              padding: 6px 8px;
              border: 1px solid #cbd5e1;
              font-size: 10px;
            }
            tr:nth-child(even) { background-color: #f8fafc; }
            .col-code { font-family: monospace; font-weight: 800; color: #4338ca; }
            .col-drc { font-family: monospace; font-weight: 900; color: #047857; font-size: 11px; }

            /* Verification & Signatures */
            .signatures {
              margin-top: 24px;
              padding-top: 14px;
              border-top: 1px solid #cbd5e1;
              display: flex;
              justify-content: space-between;
              page-break-inside: avoid;
            }
            .sig-block {
              width: 200px;
              text-align: center;
            }
            .sig-line {
              border-top: 1px solid #0f172a;
              margin-bottom: 4px;
            }
            .sig-title {
              font-size: 10px;
              font-weight: 800;
              color: #0f172a;
              text-transform: uppercase;
            }
            .sig-sub {
              font-size: 8.5px;
              color: #64748b;
            }

            .doc-notice {
              font-size: 8.5px;
              color: #64748b;
              margin-top: 12px;
              text-align: center;
              border-top: 1px dashed #cbd5e1;
              padding-top: 6px;
            }

            @media print {
              .toolbar { display: none !important; }
              body { background: #fff !important; }
              .sheet { box-shadow: none !important; margin: 0 auto; border: none !important; padding: 0 !important; }
            }
          </style>
        </head>
        <body class="page-${chosenPaper}">
          <div class="toolbar no-print">
            <span style="font-weight: bold;">DRC Statement: ${authenticatedParty.name} (${authenticatedParty.mobile})</span>
            <div style="display: flex; gap: 8px; align-items: center;">
              <div class="paper-selector">
                <button id="custBtnA4" class="paper-btn ${chosenPaper === 'a4' ? 'active' : ''}" onclick="switchCustPaper('a4')">📄 A4 Sheet</button>
                <button id="custBtnHalf" class="paper-btn ${chosenPaper === 'half_a4' ? 'active' : ''}" onclick="switchCustPaper('half_a4')">📝 Half of A4 (A5)</button>
              </div>
              <button class="btn-print" onclick="window.print()">🖨️ Print Statement</button>
              <button class="btn-close" onclick="window.close()">✕ Close</button>
            </div>
          </div>

          <div class="sheet">
            ${getOfficialReportHeaderHtml('Customer Dry Rubber Content (DRC) Statement of Account', [
              { label: 'Statement Ref', value: reportRef },
              { label: 'Issue Date', value: issueDateStr },
              { label: 'Period', value: periodStr }
            ])}

            <div class="party-badge">
              <div class="party-meta-left">
                <h3>${authenticatedParty.name}</h3>
                <p>Registered Mobile: <strong style="color: #4338ca; font-family: monospace;">+91 ${authenticatedParty.mobile}</strong> • Category: ${authenticatedParty.supplierType.replace('_', ' ')} ${authenticatedParty.parentRps ? `(Parent RPS: ${authenticatedParty.parentRps})` : ''}</p>
              </div>
              <div class="party-meta-right">
                <div><strong>Statement Period:</strong> ${periodStr}</div>
                <div style="color: #64748b; margin-top: 2px;">Filtered Mobile Record: ${cleanPhone(authenticatedParty.mobile)}</div>
              </div>
            </div>

            <div class="kpi-row">
              <div class="kpi-item">
                <span>Total Consignments</span>
                <div class="val">${metrics.totalLots} Lots</div>
              </div>
              <div class="kpi-item">
                <span>Barrels Delivered</span>
                <div class="val">${metrics.totalBarrels} Bbls</div>
              </div>
              <div class="kpi-item">
                <span>Certified Results</span>
                <div class="val">${metrics.certifiedCount} Lots</div>
              </div>
              <div class="kpi-item">
                <span>Average DRC (%)</span>
                <div class="val" style="color: #047857;">${metrics.avgDrc}%</div>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th style="width: 35px; text-align: center;">#</th>
                  <th style="width: 80px; text-align: center;">Sample ID</th>
                  <th style="width: 85px;">Sample Date</th>
                  <th style="width: 85px;">Lifting Date</th>
                  <th>Collection Center</th>
                  <th style="width: 60px; text-align: center;">Barrels</th>
                  <th style="width: 75px; text-align: center;">DRC (%)</th>
                  <th>Quality Remarks</th>
                  <th style="width: 80px; text-align: center;">Status</th>
                </tr>
              </thead>
              <tbody>
                ${filteredSamples.length === 0 ? `
                  <tr>
                    <td colspan="9" style="text-align: center; padding: 24px; color: #64748b; font-style: italic;">
                      No DRC sample records found for mobile ${authenticatedParty.mobile} in the selected date range (${periodStr}).
                    </td>
                  </tr>
                ` : filteredSamples.map((s, idx) => `
                  <tr>
                    <td style="text-align: center; font-family: monospace; color: #64748b;">${idx + 1}</td>
                    <td style="text-align: center;" class="col-code">${s.code}</td>
                    <td>${s.sampleDate || '—'}</td>
                    <td>${s.liftingDate || '—'}</td>
                    <td>${s.entryPoint}</td>
                    <td style="text-align: center; font-weight: 700;">${s.barrels}</td>
                    <td style="text-align: center;" class="col-drc">${s.drc !== undefined ? `${Number(s.drc).toFixed(2)}%` : 'PENDING'}</td>
                    <td style="font-size: 9px; color: #475569;">${s.remark || 'Standard centrifuge grade'}</td>
                    <td style="text-align: center; font-size: 9px; font-weight: bold; color: ${s.status === SampleStatus.RESULT_READY ? '#047857' : '#d97706'};">
                      ${s.status === SampleStatus.RESULT_READY ? 'CERTIFIED' : 'IN LAB'}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>

            <div class="signatures">
              <div class="sig-block">
                <div class="sig-line"></div>
                <div class="sig-title">Prepared & Checked By</div>
                <div class="sig-sub">Laboratory Analyst / Chemist</div>
              </div>
              <div class="sig-block">
                <div class="sig-line"></div>
                <div class="sig-title">Approved & Authorized By</div>
                <div class="sig-sub">Head of Laboratory / Director</div>
              </div>
            </div>

            <div class="doc-notice">
              This statement contains DRC test determinations accredited under Rubber Board Approval Certificate No. P/1-2/2020-21/E & P. Data is filtered exclusively for the registered party contact ${authenticatedParty.mobile}.
            </div>
          </div>

          <script>
            function switchCustPaper(size) {
              var styleEl = document.getElementById('cust-page-style');
              var btnA4 = document.getElementById('custBtnA4');
              var btnHalf = document.getElementById('custBtnHalf');
              if (size === 'half_a4') {
                styleEl.innerHTML = '@page { size: A5 portrait; margin: 6mm 8mm 6mm 8mm; }';
                document.body.className = 'page-half_a4';
                if (btnHalf) btnHalf.className = 'paper-btn active';
                if (btnA4) btnA4.className = 'paper-btn';
              } else {
                styleEl.innerHTML = '@page { size: A4 portrait; margin: 12mm 15mm 12mm 15mm; }';
                document.body.className = 'page-a4';
                if (btnA4) btnA4.className = 'paper-btn active';
                if (btnHalf) btnHalf.className = 'paper-btn';
              }
            }
          </script>
        </body>
      </html>
    `;

    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              Statutory Rubber Board LMS
            </span>
            <span className="text-xs font-mono text-slate-400">
              Cert No: P/1-2/2020-21/E & P
            </span>
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight mt-1">
            Customer Report & Party DRC Portal
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Individual supplier & RPS consignment dry rubber content statement with mobile-authenticated access.
          </p>
        </div>

        {authenticatedParty && (
          <div className="flex items-center gap-2">
            <PWAInstallButton />
            <button
              onClick={() => handlePrintCustomerReport('a4')}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl flex items-center space-x-1.5 shadow-lg shadow-indigo-600/30 cursor-pointer transition-all"
              title="Print A4 Customer Statement"
            >
              <ICONS.Printer className="w-4 h-4" />
              <span>Print A4</span>
            </button>
            <button
              onClick={() => handlePrintCustomerReport('half_a4')}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl flex items-center space-x-1.5 border border-white/10 cursor-pointer transition-all"
              title="Print Half of A4 (A5) Customer Statement"
            >
              <ICONS.Printer className="w-4 h-4" />
              <span>Half A4 (A5)</span>
            </button>
            <button
              onClick={() => setIsPrintPreviewOpen(true)}
              className="px-3.5 py-2 bg-white/10 hover:bg-white/15 text-white text-xs font-bold rounded-xl flex items-center space-x-1.5 cursor-pointer transition-all"
            >
              <ICONS.Eye className="w-4 h-4" />
              <span>Sheet Preview</span>
            </button>
            <button
              onClick={() => {
                if (currentUser && currentUser.role === UserRole.CUSTOMER && onLogout) {
                  onLogout();
                } else {
                  setAuthenticatedParty(null);
                  setAuthInput('');
                  setPasswordInput('');
                }
              }}
              className="px-3 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-300 text-xs font-bold rounded-xl border border-red-500/30 flex items-center space-x-1.5 cursor-pointer transition-all"
              title="Log out of customer portal"
            >
              <ICONS.LogOut className="w-3.5 h-3.5" />
              <span>Log Out</span>
            </button>
          </div>
        )}
        {!authenticatedParty && (
          <div className="flex items-center gap-2">
            <PWAInstallButton />
          </div>
        )}
      </div>

      {/* SCREEN 1: PARTY AUTHENTICATION GATEWAY (When not authenticated) */}
      {!authenticatedParty ? (
        <div className="max-w-2xl mx-auto my-8">
          <GlassCard className="p-6 sm:p-8 border-indigo-500/20 shadow-2xl relative overflow-hidden">
            <div className="absolute -top-16 -right-16 w-48 h-48 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none"></div>
            
            <div className="text-center mb-6">
              <div className="w-14 h-14 bg-indigo-600/20 border border-indigo-500/30 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-lg shadow-indigo-600/20 text-indigo-400">
                <ICONS.Lock className="w-7 h-7" />
              </div>
              <h2 className="text-xl font-black text-white">Party DRC Report Login</h2>
              <p className="text-xs text-slate-400 max-w-md mx-auto mt-1">
                Enter your registered party username or 10-digit mobile number and password to access only your DRC test results.
              </p>
            </div>

            {loginError && (
              <div className="mb-4 p-3 bg-red-500/15 border border-red-500/30 rounded-xl text-xs text-red-300 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-400 shrink-0"></span>
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handlePartyLogin} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
                  Party Username or Mobile Number
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={authInput}
                    onChange={(e) => setAuthInput(e.target.value)}
                    placeholder="e.g. 9947691050 or party username"
                    className="w-full bg-slate-900/80 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 font-mono tracking-wide"
                    required
                  />
                  <div className="absolute right-3 top-3 text-slate-500 text-xs pointer-events-none">
                    📱 10-Digit Mobile
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
                  Party Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Enter party account password"
                    className="w-full bg-slate-900/80 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 font-mono"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-slate-400 hover:text-white text-xs cursor-pointer"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm rounded-xl shadow-lg shadow-indigo-600/30 transition-all cursor-pointer flex items-center justify-center space-x-2"
              >
                <ICONS.Key className="w-4 h-4" />
                <span>Access My DRC Report</span>
              </button>
            </form>

            {/* Staff / Admin Fast Access Switcher */}
            {(currentUser?.role === UserRole.SUPER_ADMIN || currentUser?.role === UserRole.ADMIN || currentUser?.role === UserRole.LAB) && (
              <div className="mt-4 pt-4 border-t border-white/5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Staff / Admin Directory Access
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsAdminSwitcherOpen(!isAdminSwitcherOpen)}
                    className="text-[11px] text-indigo-400 hover:text-indigo-300 font-bold cursor-pointer"
                  >
                    {isAdminSwitcherOpen ? '▲ Hide Registered Parties' : '▼ View All Parties (' + allRegisteredParties.length + ')'}
                  </button>
                </div>

                {isAdminSwitcherOpen && (
                  <div className="mt-3 max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {allRegisteredParties.map(p => (
                      <div
                        key={p.id}
                        onClick={() => handleAdminSelectParty(p)}
                        className="p-2 bg-slate-900/60 hover:bg-indigo-600/20 border border-white/5 hover:border-indigo-500/30 rounded-lg flex items-center justify-between text-xs cursor-pointer transition-all"
                      >
                        <div>
                          <strong className="text-white block">{p.name}</strong>
                          <span className="text-[10px] text-slate-400 font-mono">📱 {p.mobile} ({p.supplierType.replace('_', ' ')})</span>
                        </div>
                        <span className="text-[10px] text-indigo-400 font-bold px-2 py-0.5 rounded bg-indigo-500/10">
                          Select ➜
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </GlassCard>
        </div>
      ) : (
        /* SCREEN 2: AUTHENTICATED PARTY DRC STATEMENT */
        <div className="space-y-6">
          {/* Party Identity Strip */}
          <GlassCard className="p-4 sm:p-5 border-indigo-500/20 bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950/40">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center space-x-3.5">
                <div className="w-12 h-12 rounded-xl bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center font-bold text-white text-lg shrink-0">
                  {authenticatedParty.name.charAt(0)}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg font-black text-white">{authenticatedParty.name}</h2>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                      {authenticatedParty.supplierType.replace('_', ' ')}
                    </span>
                    {authenticatedParty.parentRps && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                        RPS: {authenticatedParty.parentRps}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-xs text-slate-400 font-mono">
                    <span className="text-emerald-400 font-bold flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                      Verified Mobile: +91 {authenticatedParty.mobile}
                    </span>
                    <span>•</span>
                    <span>Total Associated Samples: {partyRawSamples.length}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 self-start md:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    setManageMobile(authenticatedParty.mobile);
                    setManageNewPassword('');
                    setManageSuccessMsg('');
                    setIsPasswordManagerOpen(true);
                  }}
                  className="px-3 py-1.5 bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold rounded-lg border border-white/10 transition-colors cursor-pointer"
                >
                  🔑 Change Password
                </button>
                <button
                  type="button"
                  onClick={() => setAuthenticatedParty(null)}
                  className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-300 text-xs font-bold rounded-lg border border-red-500/20 transition-colors cursor-pointer"
                >
                  Switch Party
                </button>
              </div>
            </div>
          </GlassCard>

          {/* DATE RANGE FILTER CONTROLS */}
          <GlassCard className="p-4 sm:p-5 border-white/10 space-y-4">
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-indigo-600/20 text-indigo-400 rounded-lg">
                  <ICONS.Clock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                    Date Range Filter (Sample Date & Lifting Period)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Filter consignments by specifying Start Date and End Date.
                  </p>
                </div>
              </div>

              {/* Quick Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'ALL', label: 'All Dates' },
                  { id: 'TODAY', label: 'Today' },
                  { id: 'WEEK', label: 'Last 7 Days' },
                  { id: 'MONTH', label: 'This Month' },
                  { id: 'LAST30', label: 'Last 30 Days' },
                  { id: 'LAST90', label: 'Last 90 Days' },
                ].map(preset => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset.id as any)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      activeDatePreset === preset.id
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                        : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Date Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-white/5">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Start Date (Date From)
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setActiveDatePreset('CUSTOM');
                  }}
                  className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  End Date (Date To)
                </label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setActiveDatePreset('CUSTOM');
                  }}
                  className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Result Status Filter
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="ALL">All Consignments ({partyRawSamples.length})</option>
                  <option value="CERTIFIED">Certified Results Ready</option>
                  <option value="PENDING">In Lab Testing Queue</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Sort Order
                </label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="DATE_DESC">Date (Newest First)</option>
                  <option value="DATE_ASC">Date (Oldest First)</option>
                  <option value="DRC_DESC">DRC % (Highest First)</option>
                  <option value="DRC_ASC">DRC % (Lowest First)</option>
                </select>
              </div>
            </div>

            {(dateFrom || dateTo) && (
              <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                <span>
                  Filtering active: <strong>{dateFrom || 'Inception'}</strong> to <strong>{dateTo || 'Today'}</strong> ({filteredSamples.length} matching lots)
                </span>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('ALL')}
                  className="text-xs text-indigo-400 hover:text-indigo-300 font-bold underline cursor-pointer"
                >
                  Clear Date Filters
                </button>
              </div>
            )}
          </GlassCard>

          {/* EXECUTIVE METRICS SUMMARY */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            <GlassCard className="p-4 border-white/5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Total Lots Tested
              </span>
              <div className="text-2xl font-black text-white mt-1">
                {metrics.totalLots}
              </div>
              <span className="text-[10px] text-slate-500 mt-0.5 block">
                Consignments in Range
              </span>
            </GlassCard>

            <GlassCard className="p-4 border-white/5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Total Barrels Lifted
              </span>
              <div className="text-2xl font-black text-indigo-400 mt-1">
                {metrics.totalBarrels} <span className="text-xs font-normal text-slate-400">Bbls</span>
              </div>
              <span className="text-[10px] text-slate-500 mt-0.5 block">
                Latex Volume Received
              </span>
            </GlassCard>

            <GlassCard className="p-4 border-white/5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Average Dry Rubber Content
              </span>
              <div className="text-2xl font-black text-emerald-400 mt-1">
                {metrics.avgDrc}%
              </div>
              <span className="text-[10px] text-slate-500 mt-0.5 block">
                {metrics.certifiedCount} Certified Lots
              </span>
            </GlassCard>

            <GlassCard className="p-4 border-white/5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                DRC Range
              </span>
              <div className="text-xl font-black text-purple-400 mt-1">
                {metrics.minDrc}% – {metrics.maxDrc}%
              </div>
              <span className="text-[10px] text-slate-500 mt-0.5 block">
                Lowest to Highest DRC
              </span>
            </GlassCard>
          </div>

          {/* ITEMIZED RESULTS TABLE */}
          <GlassCard className="border-white/10 overflow-hidden">
            <div className="p-4 border-b border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white/[0.02]">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <span>Customer DRC Ledger & Consignment Test History</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-indigo-500/20 text-indigo-300">
                    {filteredSamples.length} Samples
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Records filtered strictly for registered mobile number <strong>{authenticatedParty.mobile}</strong>.
                </p>
              </div>

              {/* In-table search */}
              <div className="w-full sm:w-64 relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search code, center, remark..."
                  className="w-full bg-slate-900 border border-white/10 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                <ICONS.Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900/80 text-slate-400 text-[10px] uppercase font-bold tracking-wider border-b border-white/10">
                    <th className="p-3 text-center w-12">#</th>
                    <th className="p-3">Sample Code</th>
                    <th className="p-3">Sample Date</th>
                    <th className="p-3">Lifting Date</th>
                    <th className="p-3">Collection Hub</th>
                    <th className="p-3 text-center">Barrels</th>
                    <th className="p-3 text-center">Certified DRC (%)</th>
                    <th className="p-3">Remarks</th>
                    <th className="p-3 text-center">Status</th>
                    <th className="p-3 text-right">Certificate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredSamples.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="p-8 text-center text-slate-400">
                        <div className="max-w-xs mx-auto space-y-2">
                          <ICONS.FileText className="w-8 h-8 text-slate-600 mx-auto" />
                          <p className="font-medium text-slate-300">No consignment samples found</p>
                          <p className="text-[11px] text-slate-500">
                            No records match your active date filter ({dateFrom || 'Start'} to {dateTo || 'End'}) for mobile {authenticatedParty.mobile}.
                          </p>
                          {(dateFrom || dateTo) && (
                            <button
                              type="button"
                              onClick={() => handleApplyPreset('ALL')}
                              className="px-3 py-1 bg-indigo-600 text-white rounded-lg text-xs font-bold mt-2 cursor-pointer"
                            >
                              Reset to All Dates
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredSamples.map((sample, idx) => (
                      <tr key={sample.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="p-3 text-center text-slate-500 font-mono">
                          {idx + 1}
                        </td>
                        <td className="p-3 font-mono font-black text-indigo-400 text-sm">
                          {sample.code}
                        </td>
                        <td className="p-3 text-slate-300 font-mono">
                          {sample.sampleDate || '—'}
                        </td>
                        <td className="p-3 text-slate-400 font-mono">
                          {sample.liftingDate || '—'}
                        </td>
                        <td className="p-3 text-slate-300">
                          {sample.entryPoint}
                        </td>
                        <td className="p-3 text-center font-bold text-white">
                          {sample.barrels}
                        </td>
                        <td className="p-3 text-center">
                          {sample.drc !== undefined ? (
                            <span className="inline-block px-2.5 py-1 rounded-lg font-mono font-black text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 text-sm">
                              {Number(sample.drc).toFixed(2)}%
                            </span>
                          ) : (
                            <span className="text-[10px] text-amber-400 font-bold bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                              PENDING
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-[11px] text-slate-400 max-w-xs truncate">
                          {sample.remark || 'Standard laboratory intake'}
                        </td>
                        <td className="p-3 text-center">
                          {sample.status === SampleStatus.RESULT_READY ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/30">
                              <ICONS.Check className="w-3 h-3" />
                              <span>CERTIFIED</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/30">
                              <ICONS.Clock className="w-3 h-3" />
                              <span>IN LAB</span>
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedSingleCert(sample)}
                            className="px-2.5 py-1 bg-white/5 hover:bg-white/15 text-indigo-300 text-[11px] font-bold rounded-lg border border-white/10 cursor-pointer transition-colors"
                          >
                            View Cert
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </div>
      )}

      {/* MODAL 1: ON-SCREEN STATEMENT PRINT PREVIEW */}
      {isPrintPreviewOpen && authenticatedParty && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-5xl h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Header bar */}
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between shrink-0 bg-slate-950">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span>Customer Statement Print Preview</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-indigo-500/20 text-indigo-300">
                    {printPaperSize === 'a4' ? 'A4 Portrait' : 'Half A4 (A5)'}
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  {authenticatedParty.name} ({authenticatedParty.mobile}) • {dateFrom || 'Inception'} to {dateTo || 'Present'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center bg-white/5 border border-white/10 rounded-xl p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setPrintPaperSize('a4')}
                    className={`px-3 py-1 rounded-lg font-bold text-xs cursor-pointer ${
                      printPaperSize === 'a4' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    📄 A4 Full
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintPaperSize('half_a4')}
                    className={`px-3 py-1 rounded-lg font-bold text-xs cursor-pointer ${
                      printPaperSize === 'half_a4' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    📝 Half A4 (A5)
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handlePrintCustomerReport(printPaperSize)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl flex items-center space-x-1.5 shadow-lg shadow-indigo-600/30 cursor-pointer"
                >
                  <ICONS.Printer className="w-4 h-4" />
                  <span>Print Document</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrintPreviewOpen(false)}
                  className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Document Canvas */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-950/60 flex justify-center">
              <div className={`bg-white text-slate-900 ${printPaperSize === 'half_a4' ? 'max-w-[148mm] p-5 text-[11px] space-y-3' : 'max-w-[210mm] p-7 text-xs space-y-4'} rounded-xl shadow-2xl border border-slate-300 w-full font-sans transition-all`}>
                
                {/* Official Statutory Header */}
                <OfficialReportHeader
                  subtitle="Customer Dry Rubber Content (DRC) Statement of Account"
                  metaItems={[
                    { label: 'Statement Ref', value: `STMT-${cleanPhone(authenticatedParty.mobile)}` },
                    { label: 'Issue Date', value: new Date().toLocaleDateString('en-GB') },
                    { label: 'Period', value: dateFrom && dateTo ? `${dateFrom} to ${dateTo}` : 'Complete History' }
                  ]}
                  compact={printPaperSize === 'half_a4'}
                />

                {/* Customer Details Strip */}
                <div className="bg-slate-50 border border-slate-300 rounded p-3 flex justify-between items-center text-xs">
                  <div>
                    <strong className="text-slate-900 block text-sm uppercase">{authenticatedParty.name}</strong>
                    <span className="text-slate-600 font-mono text-[11px]">
                      Registered Mobile: <strong>+91 {authenticatedParty.mobile}</strong> • Category: {authenticatedParty.supplierType.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-right text-[11px] text-slate-500">
                    <div>Statement Lots: <strong>{filteredSamples.length}</strong></div>
                    <div>Total Volume: <strong>{metrics.totalBarrels} Bbls</strong></div>
                  </div>
                </div>

                {/* KPI Bar */}
                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  <div className="bg-slate-50 border border-slate-200 p-2 rounded">
                    <span className="text-[9px] uppercase font-bold text-slate-500 block">Total Lots</span>
                    <strong className="text-slate-900 font-mono text-sm">{metrics.totalLots}</strong>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 p-2 rounded">
                    <span className="text-[9px] uppercase font-bold text-slate-500 block">Barrels</span>
                    <strong className="text-slate-900 font-mono text-sm">{metrics.totalBarrels}</strong>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 p-2 rounded">
                    <span className="text-[9px] uppercase font-bold text-slate-500 block">Certified</span>
                    <strong className="text-emerald-700 font-mono text-sm">{metrics.certifiedCount}</strong>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 p-2 rounded">
                    <span className="text-[9px] uppercase font-bold text-slate-500 block">Average DRC</span>
                    <strong className="text-emerald-700 font-mono text-sm">{metrics.avgDrc}%</strong>
                  </div>
                </div>

                {/* Items Table */}
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[9px] uppercase font-bold">
                      <th className="p-1.5 border border-slate-900 text-center w-8">#</th>
                      <th className="p-1.5 border border-slate-900 text-center">Sample ID</th>
                      <th className="p-1.5 border border-slate-900">Sample Date</th>
                      <th className="p-1.5 border border-slate-900">Collection Center</th>
                      <th className="p-1.5 border border-slate-900 text-center">Barrels</th>
                      <th className="p-1.5 border border-slate-900 text-center">DRC (%)</th>
                      <th className="p-1.5 border border-slate-900">Remarks</th>
                      <th className="p-1.5 border border-slate-900 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSamples.map((s, idx) => (
                      <tr key={s.id} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                        <td className="p-1.5 border border-slate-300 text-center font-mono">{idx + 1}</td>
                        <td className="p-1.5 border border-slate-300 text-center font-mono font-bold text-indigo-700">{s.code}</td>
                        <td className="p-1.5 border border-slate-300 font-mono">{s.sampleDate || '—'}</td>
                        <td className="p-1.5 border border-slate-300">{s.entryPoint}</td>
                        <td className="p-1.5 border border-slate-300 text-center font-bold">{s.barrels}</td>
                        <td className="p-1.5 border border-slate-300 text-center font-mono font-black text-emerald-800">{s.drc !== undefined ? `${Number(s.drc).toFixed(2)}%` : 'PENDING'}</td>
                        <td className="p-1.5 border border-slate-300 text-[10px] text-slate-600">{s.remark || 'Standard intake'}</td>
                        <td className="p-1.5 border border-slate-300 text-center font-bold text-[9px] text-emerald-700">
                          {s.status === SampleStatus.RESULT_READY ? 'CERTIFIED' : 'IN LAB'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Signatures */}
                <div className="grid grid-cols-2 gap-8 pt-6 border-t border-slate-300 text-center text-xs text-slate-700">
                  <div>
                    <div className="border-t border-slate-900 pt-1 font-bold">Tested & Prepared By</div>
                    <div className="text-[10px] text-slate-500">Laboratory Analyst</div>
                  </div>
                  <div>
                    <div className="border-t border-slate-900 pt-1 font-bold">Approved & Authorized By</div>
                    <div className="text-[10px] text-slate-500">Head of Quality Assurance / Lab In-Charge</div>
                  </div>
                </div>

                <div className="text-center text-[9px] text-slate-500 border-t border-dashed border-slate-300 pt-2 mt-4">
                  DRC determinations performed as per official Rubber Board testing protocol. Strictly filtered for mobile: {authenticatedParty.mobile}.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: SINGLE SAMPLE CERTIFICATE PREVIEW */}
      {selectedSingleCert && authenticatedParty && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-xl p-6 shadow-2xl relative">
            <div className="bg-white text-slate-900 p-6 rounded-xl border border-slate-300 space-y-4">
              <OfficialReportHeader
                subtitle="Official Dry Rubber Content (DRC) Certification"
                metaItems={[
                  { label: 'Certificate Ref', value: `CERT-${selectedSingleCert.code}` },
                  { label: 'Issue Date', value: new Date().toLocaleDateString('en-GB') }
                ]}
                compact={false}
              />

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
                  <span className="block text-[9px] font-bold text-slate-500 uppercase">Sample ID</span>
                  <strong className="text-base font-mono text-indigo-700">{selectedSingleCert.code}</strong>
                </div>
                <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
                  <span className="block text-[9px] font-bold text-slate-500 uppercase">Customer Name</span>
                  <strong className="text-sm text-slate-900">{authenticatedParty.name}</strong>
                </div>
                <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
                  <span className="block text-[9px] font-bold text-slate-500 uppercase">Sample Date</span>
                  <strong className="text-slate-800">{selectedSingleCert.sampleDate || '—'}</strong>
                </div>
                <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
                  <span className="block text-[9px] font-bold text-slate-500 uppercase">Barrels Delivered</span>
                  <strong className="text-slate-800">{selectedSingleCert.barrels} Barrels</strong>
                </div>
              </div>

              <div className="bg-emerald-50 border-2 border-emerald-600 rounded-xl p-4 text-center">
                <span className="text-[10px] font-black uppercase text-emerald-800 tracking-wider">Certified Dry Rubber Content (DRC)</span>
                <div className="text-3xl font-black text-emerald-700 font-mono my-1">
                  {selectedSingleCert.drc !== undefined ? `${Number(selectedSingleCert.drc).toFixed(2)}%` : 'PENDING'}
                </div>
                <span className="text-[10px] text-emerald-700 font-medium">Gravimetric Dry Rubber Determination</span>
              </div>

              <div className="grid grid-cols-2 gap-6 pt-4 border-t border-slate-300 text-center text-xs text-slate-700">
                <div>
                  <div className="border-t border-slate-900 pt-1 font-bold">Tested By (Lab Analyst)</div>
                </div>
                <div>
                  <div className="border-t border-slate-900 pt-1 font-bold">Approved By (Head of Lab)</div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-4">
              <button
                type="button"
                onClick={() => setSelectedSingleCert(null)}
                className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: PARTY PASSWORD MANAGER */}
      {isPasswordManagerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ICONS.Key className="w-4 h-4 text-indigo-400" />
                <span>Set / Reset Party Password</span>
              </h3>
              <button
                onClick={() => setIsPasswordManagerOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            {manageSuccessMsg && (
              <div className="mb-4 p-3 bg-emerald-500/15 border border-emerald-500/30 rounded-xl text-xs text-emerald-300">
                {manageSuccessMsg}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  Registered Party Mobile
                </label>
                <input
                  type="text"
                  value={manageMobile}
                  onChange={(e) => setManageMobile(e.target.value)}
                  placeholder="e.g. 9947691050"
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  New Password
                </label>
                <input
                  type="text"
                  value={manageNewPassword}
                  onChange={(e) => setManageNewPassword(e.target.value)}
                  placeholder="Enter new party password"
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Current password for this mobile: <strong className="text-indigo-400">{manageMobile ? db.getPartyPassword(manageMobile) : '—'}</strong>
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPasswordManagerOpen(false)}
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!manageMobile || !manageNewPassword) return;
                    db.setPartyPassword(manageMobile, manageNewPassword);
                    setManageSuccessMsg(`Password successfully updated for mobile ${manageMobile}!`);
                    setTimeout(() => {
                      setManageSuccessMsg('');
                      setIsPasswordManagerOpen(false);
                    }, 1500);
                  }}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold cursor-pointer shadow-lg shadow-indigo-600/30"
                >
                  Save Password
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomerReport;
