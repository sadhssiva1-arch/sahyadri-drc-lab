import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../services/mockDb';
import { Sample, SampleStatus, EntryPoint, RPS, Individual, RPSIndividual, User, UserRole } from '../types';
import GlassCard from '../components/GlassCard';
import { ICONS, APP_NAME, OFFICIAL_REPORT_HEADER, OfficialReportHeader, getOfficialReportHeaderHtml } from '../constants';
import SuperAdminSampleEditModal from '../components/SuperAdminSampleEditModal';

interface WhatsAppModalData {
  isOpen: boolean;
  sample?: Sample;
  batchSamples?: Sample[];
  recipientName: string;
  recipientRole: string;
  parentRpsName?: string;
  phone: string;
  message: string;
}

interface ReportsProps {
  currentUser?: User;
}

const Reports: React.FC<ReportsProps> = ({ currentUser }) => {
  const isColVisible = (colId: string) => {
    if (!currentUser || currentUser.role === UserRole.SUPER_ADMIN) return true;
    if (!currentUser.allowedColumns || currentUser.allowedColumns.length === 0) return true;
    return currentUser.allowedColumns.includes(colId);
  };

  const [samples, setSamples] = useState<Sample[]>([]);
  const [entryPoints, setEntryPoints] = useState<EntryPoint[]>([]);
  const [rpsList, setRpsList] = useState<RPS[]>([]);
  const [individuals, setIndividuals] = useState<Individual[]>([]);
  const [subSuppliers, setSubSuppliers] = useState<RPSIndividual[]>([]);

  // Super Admin Sample Edit state
  const [superAdminEditingSample, setSuperAdminEditingSample] = useState<Sample | null>(null);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string>('');
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4000);
  };

  // Search & Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'CERTIFIED' | 'PENDING'>('CERTIFIED');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'INDIVIDUAL' | 'RPS' | 'RPS_INDIVIDUAL'>('ALL');
  const [centerFilter, setCenterFilter] = useState('');
  const [selectedRpsId, setSelectedRpsId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Selected samples for batch actions
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // WhatsApp Modal State
  const [whatsAppModal, setWhatsAppModal] = useState<WhatsAppModalData>({
    isOpen: false,
    recipientName: '',
    recipientRole: '',
    phone: '',
    message: ''
  });

  // Certificate Print Modal State
  const [certificateSample, setCertificateSample] = useState<Sample | null>(null);

  // Batch Report On-Screen Preview Modal State
  const [isReportPreviewOpen, setIsReportPreviewOpen] = useState<boolean>(false);

  // Paper Size Selection: Standard A4 vs Half of A4 (A5)
  const [paperSize, setPaperSize] = useState<'a4' | 'half_a4'>('a4');

  useEffect(() => {
    refreshData();
    const unsub = () => {};
    db.onDataChange(refreshData);
    return unsub;
  }, []);

  const refreshData = () => {
    setSamples(db.getSamples());
    setEntryPoints(db.getEntryPoints());
    setRpsList(db.getRPS());
    setIndividuals(db.getIndividuals());
    setSubSuppliers(db.getSubSuppliers());
  };

  // Helper to find phone number for a sample's supplier
  const getSupplierContact = (sample: Sample) => {
    const sName = sample.supplierName || '';
    if (sample.supplierType === 'INDIVIDUAL') {
      const ind = individuals.find(i => i.id === sample.supplierId || (i.name && sName && i.name.toLowerCase() === sName.toLowerCase()));
      return {
        name: sName || 'Individual Supplier',
        phone: ind?.mobile || '',
        type: 'Individual Supplier',
        parentRps: undefined
      };
    } else if (sample.supplierType === 'RPS_INDIVIDUAL') {
      const sub = subSuppliers.find(s => s.id === sample.supplierId || (sName && s.name && sName.includes(s.name)));
      const parentRps = sub ? rpsList.find(r => r.id === sub.rpsId) : undefined;
      return {
        name: sName || 'Sub-Supplier',
        phone: parentRps?.mobile || sub?.mobile || '',
        type: 'Sub-Supplier (Concerned Parent RPS)',
        parentRps: parentRps ? parentRps.name : (sName ? sName.split('/')[0]?.trim() : undefined),
        parentRpsPhone: parentRps?.mobile || ''
      };
    } else {
      const rps = rpsList.find(r => r.id === sample.supplierId || (r.name && sName && r.name.toLowerCase() === sName.toLowerCase()));
      return {
        name: sName || 'RPS Company',
        phone: rps?.mobile || '',
        type: 'RPS Company',
        parentRps: undefined
      };
    }
  };

  // Filtered Samples
  const filteredSamples = useMemo(() => {
    return samples.filter(s => {
      // Status
      if (statusFilter === 'CERTIFIED' && s.status !== SampleStatus.RESULT_READY) return false;
      if (statusFilter === 'PENDING' && s.status === SampleStatus.RESULT_READY) return false;

      // Category
      if (categoryFilter !== 'ALL' && s.supplierType !== categoryFilter) return false;

      // Collection Center
      if (centerFilter && s.entryPoint !== centerFilter) return false;

      // Parent RPS filter (for sub-suppliers or RPS)
      if (selectedRpsId) {
        const rps = rpsList.find(r => r.id === selectedRpsId);
        if (rps) {
          const sName = s.supplierName || '';
          if (s.supplierType === 'RPS') {
            if (s.supplierId !== rps.id && !sName.toLowerCase().includes(rps.name.toLowerCase())) return false;
          } else if (s.supplierType === 'RPS_INDIVIDUAL') {
            const sub = subSuppliers.find(sub => sub.id === s.supplierId);
            if (sub && sub.rpsId !== rps.id) return false;
            if (!sub && !sName.toLowerCase().includes(rps.name.toLowerCase())) return false;
          } else {
            return false;
          }
        }
      }

      // Date Range (by sampleDate)
      if (fromDate && s.sampleDate && s.sampleDate < fromDate) return false;
      if (toDate && s.sampleDate && s.sampleDate > toDate) return false;

      // Text search: code, supplier, remarks
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchesCode = s.code && s.code.toLowerCase().includes(q);
        const matchesSupplier = s.supplierName && s.supplierName.toLowerCase().includes(q);
        const matchesRemark = s.remark && s.remark.toLowerCase().includes(q);
        const matchesCenter = s.entryPoint && s.entryPoint.toLowerCase().includes(q);
        if (!matchesCode && !matchesSupplier && !matchesRemark && !matchesCenter) return false;
      }

      return true;
    }).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [samples, statusFilter, categoryFilter, centerFilter, selectedRpsId, fromDate, toDate, searchQuery, rpsList, subSuppliers]);

  // Statistics
  const certifiedSamples = filteredSamples.filter(s => s.status === SampleStatus.RESULT_READY && s.drc !== undefined);
  const totalBarrels = filteredSamples.reduce((sum, s) => sum + (s.barrels || 0), 0);
  const averageDrc = certifiedSamples.length > 0 
    ? (certifiedSamples.reduce((sum, s) => sum + (s.drc || 0), 0) / certifiedSamples.length).toFixed(2)
    : '0.00';

  // Toggle selection
  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    if (selectedIds.size === filteredSamples.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredSamples.map(s => s.id)));
    }
  };

  // Construct WhatsApp Message for Individual or Single Sample
  const generateSingleSampleMessage = (s: Sample, contact: ReturnType<typeof getSupplierContact>) => {
    const isSub = s.supplierType === 'RPS_INDIVIDUAL';
    const isCertified = s.status === SampleStatus.RESULT_READY && s.drc !== undefined;
    
    return [
      `🌿 *${OFFICIAL_REPORT_HEADER.line1}*`,
      `📜 _${OFFICIAL_REPORT_HEADER.line2}_`,
      `🏢 _${OFFICIAL_REPORT_HEADER.line3}_`,
      `📍 _${OFFICIAL_REPORT_HEADER.line4}_`,
      `📋 _${OFFICIAL_REPORT_HEADER.line5}_`,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `📄 *Sample Identity:* ${s.code}`,
      `🏷️ *Category:* ${s.supplierType === 'INDIVIDUAL' ? 'Individual Supplier' : isSub ? 'Sub-Supplier' : 'RPS Company'}`,
      `👤 *Supplier Name:* ${s.supplierName || 'N/A'}`,
      isSub && contact.parentRps ? `🏢 *Concerned RPS:* ${contact.parentRps}` : '',
      `📍 *Collection Center:* ${s.entryPoint || 'N/A'}`,
      `📦 *Quantity:* ${s.barrels || 0} Barrels`,
      `📅 *Sample Date:* ${s.sampleDate || 'N/A'}`,
      `🚚 *Lifting Date:* ${s.liftingDate || 'N/A'}`,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `🧪 *Certified DRC:* *${isCertified ? `${s.drc}%` : 'Pending Analysis'}*`,
      `✅ *Result Status:* ${isCertified ? 'CERTIFIED & VERIFIED' : 'ANALYSIS IN PROGRESS'}`,
      s.remark ? `📝 *Lab Remarks:* ${s.remark}` : '',
      s.resultDate ? `⏱️ *Certified On:* ${new Date(s.resultDate).toLocaleString()}` : '',
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `_Official Quality Assurance Certification issued by ${OFFICIAL_REPORT_HEADER.line1}._`
    ].filter(Boolean).join('\n');
  };

  // Open WhatsApp Modal for single sample
  const handleOpenWhatsAppSingle = (s: Sample) => {
    const contact = getSupplierContact(s);
    const message = generateSingleSampleMessage(s, contact);

    setWhatsAppModal({
      isOpen: true,
      sample: s,
      recipientName: contact.name,
      recipientRole: contact.type,
      parentRpsName: contact.parentRps,
      phone: contact.phone,
      message
    });
  };

  // Open WhatsApp Modal for Batch / Parent RPS Consolidated Report
  const handleOpenWhatsAppBatch = () => {
    const targetSamples = selectedIds.size > 0 
      ? filteredSamples.filter(s => selectedIds.has(s.id))
      : filteredSamples;

    if (targetSamples.length === 0) {
      showToast('Please select at least one sample to send via WhatsApp.');
      return;
    }

    // Determine target recipient (if filtered by RPS or selected parent RPS)
    const selectedRps = rpsList.find(r => r.id === selectedRpsId);
    const recipientName = selectedRps ? selectedRps.name : 'Concerned RPS & Suppliers';
    const recipientPhone = selectedRps ? selectedRps.mobile : '';

    const certifiedBatch = targetSamples.filter(s => s.drc !== undefined);
    const batchAvg = certifiedBatch.length > 0 
      ? (certifiedBatch.reduce((sum, s) => sum + (s.drc || 0), 0) / certifiedBatch.length).toFixed(2)
      : 'N/A';
    const batchBarrels = targetSamples.reduce((sum, s) => sum + (s.barrels || 0), 0);

    const messageLines = [
      `📊 *${OFFICIAL_REPORT_HEADER.line1}*`,
      `📜 _${OFFICIAL_REPORT_HEADER.line2}_`,
      `🏢 _${OFFICIAL_REPORT_HEADER.line3}_`,
      `📍 _${OFFICIAL_REPORT_HEADER.line4}_`,
      `📋 _${OFFICIAL_REPORT_HEADER.line5}_`,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `*CONSOLIDATED LAB RESULTS REPORT*`,
      selectedRps ? `🏢 *To Concerned RPS:* ${selectedRps.name}` : `🏢 *Batch Report*`,
      `📅 *Date Generated:* ${new Date().toLocaleDateString()}`,
      `📦 *Total Samples:* ${targetSamples.length} | *Total Quantity:* ${batchBarrels} Barrels`,
      `🧪 *Batch Average DRC:* *${batchAvg}%*`,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `*DETAILED SAMPLE BREAKDOWN:*`,
      ...targetSamples.map((s, idx) => {
        const isCert = s.status === SampleStatus.RESULT_READY && s.drc !== undefined;
        return `${idx + 1}. *${s.code}* - ${s.supplierName}\n   ↳ Point: ${s.entryPoint} | ${s.barrels} Bbls | *DRC: ${isCert ? `${s.drc}%` : 'Pending'}* ${s.remark ? `(${s.remark})` : ''}`;
      }),
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `_Certified & Verified by ${OFFICIAL_REPORT_HEADER.line1}._`
    ];

    setWhatsAppModal({
      isOpen: true,
      batchSamples: targetSamples,
      recipientName,
      recipientRole: selectedRps ? 'Concerned Parent RPS' : 'Selected Suppliers Batch',
      parentRpsName: selectedRps ? selectedRps.name : undefined,
      phone: recipientPhone,
      message: messageLines.join('\n')
    });
  };

  // Launch WhatsApp Web or App
  const sendWhatsApp = () => {
    const rawPhone = whatsAppModal.phone.trim().replace(/[^0-9]/g, '');
    if (!rawPhone) {
      showToast('Please enter a valid WhatsApp mobile number with country code (e.g. 919876543210).');
      return;
    }

    // Default to +91 prefix if 10-digit number entered without country code
    const formattedPhone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
    const url = `https://api.whatsapp.com/send?phone=${formattedPhone}&text=${encodeURIComponent(whatsAppModal.message)}`;

    // Create a temporary link element to trigger open cleanly
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    setWhatsAppModal(prev => ({ ...prev, isOpen: false }));
    showToast('WhatsApp dispatch launched in new tab.');
  };

  // Print Batch Summary Report (Opens professional printable report window with A4 / Half-A4 selection)
  const handlePrintReport = (overridePaperSize?: 'a4' | 'half_a4') => {
    const chosenPaperSize = overridePaperSize || paperSize;
    const targetSamples = selectedIds.size > 0 
      ? filteredSamples.filter(s => selectedIds.has(s.id))
      : filteredSamples;

    if (targetSamples.length === 0) {
      showToast('No samples available to print.');
      return;
    }

    const printWin = window.open('', '_blank');
    if (!printWin) {
      showToast('Please allow popups to open the printable summary report.');
      return;
    }

    const totalBarrels = targetSamples.reduce((sum, s) => sum + (s.barrels || 0), 0);
    const certified = targetSamples.filter(s => s.drc !== undefined && s.drc !== null);
    const pending = targetSamples.length - certified.length;
    const avgDrc = certified.length > 0 
      ? (certified.reduce((sum, s) => sum + (s.drc || 0), 0) / certified.length).toFixed(2)
      : 'N/A';
    const percentCertified = targetSamples.length > 0 
      ? Math.round((certified.length / targetSamples.length) * 100) 
      : 0;

    const reportRef = `REP-QA-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;
    const issueDateStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const issueTimeStr = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

    const html = `
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <title>${APP_NAME} - Official Lab Certification Report</title>
          <style id="page-style">
            @page {
              size: ${chosenPaperSize === 'half_a4' ? 'A5 landscape' : 'A4 landscape'};
              margin: ${chosenPaperSize === 'half_a4' ? '6mm 8mm 6mm 8mm' : '10mm 12mm 12mm 12mm'};
            }
          </style>
          <style>
            * {
              box-sizing: border-box;
            }
            .paper-selector {
              display: inline-flex;
              align-items: center;
              background: rgba(255, 255, 255, 0.12);
              border: 1px solid rgba(255, 255, 255, 0.25);
              border-radius: 6px;
              padding: 2px;
              margin-right: 6px;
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
              box-shadow: 0 1px 3px rgba(0,0,0,0.3);
            }
            body.page-half_a4 {
              font-size: 9.5px;
              line-height: 1.25;
            }
            body.page-half_a4 .sheet {
              max-width: 820px;
              margin: 4px auto;
              padding: 12px 16px;
            }
            body.page-half_a4 .header-container {
              padding-bottom: 8px;
              margin-bottom: 8px;
            }
            body.page-half_a4 .emblem {
              width: 36px;
              height: 36px;
              font-size: 10px;
            }
            body.page-half_a4 .org-details h1 {
              font-size: 13px;
            }
            body.page-half_a4 .org-details h2 {
              font-size: 10px;
            }
            body.page-half_a4 .meta-box {
              min-width: 180px;
              padding: 4px 8px;
            }
            body.page-half_a4 .meta-row {
              font-size: 8px;
              margin-bottom: 1px;
            }
            body.page-half_a4 .filter-strip {
              padding: 4px 8px;
              margin-bottom: 8px;
              font-size: 8.5px;
              gap: 10px;
            }
            body.page-half_a4 .kpis {
              gap: 6px;
              margin-bottom: 8px;
            }
            body.page-half_a4 .kpi-card {
              padding: 5px 8px;
            }
            body.page-half_a4 .kpi-value {
              font-size: 13px;
            }
            body.page-half_a4 .kpi-title {
              font-size: 7.5px;
            }
            body.page-half_a4 .report-table th, 
            body.page-half_a4 .report-table td {
              padding: 3.5px 4.5px;
              font-size: 8px;
            }
            body.page-half_a4 .verification-section {
              margin-top: 10px;
              padding-top: 8px;
            }
            body.page-half_a4 .sig-block {
              width: 140px;
            }
            body.page-half_a4 .sig-title {
              font-size: 8px;
            }
            body.page-half_a4 .doc-footer {
              margin-top: 6px;
              font-size: 7px;
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
              margin: 0;
              padding: 0;
              background-color: #f8fafc;
              color: #0f172a;
              font-size: 11px;
              line-height: 1.35;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }

            /* On-Screen Action Toolbar */
            .toolbar {
              background: #0f172a;
              color: #ffffff;
              padding: 10px 24px;
              display: flex;
              justify-content: space-between;
              align-items: center;
              border-bottom: 2px solid #4f46e5;
              position: sticky;
              top: 0;
              z-index: 100;
              box-shadow: 0 4px 6px -1px rgba(0,0,0,0.15);
            }
            .toolbar-title {
              font-size: 13px;
              font-weight: 700;
              display: flex;
              align-items: center;
              gap: 8px;
              color: #f1f5f9;
            }
            .toolbar-actions {
              display: flex;
              gap: 10px;
              align-items: center;
            }
            .btn-print {
              background: #4f46e5;
              color: #ffffff;
              border: none;
              padding: 7px 16px;
              font-size: 12px;
              font-weight: 700;
              border-radius: 6px;
              cursor: pointer;
              display: inline-flex;
              align-items: center;
              gap: 6px;
              box-shadow: 0 2px 4px rgba(79, 70, 229, 0.3);
            }
            .btn-print:hover { background: #4338ca; }
            .btn-close {
              background: #334155;
              color: #f1f5f9;
              border: none;
              padding: 7px 14px;
              font-size: 12px;
              font-weight: 600;
              border-radius: 6px;
              cursor: pointer;
            }
            .btn-close:hover { background: #475569; }
            .hint-text {
              font-size: 11px;
              color: #94a3b8;
            }

            /* Report Page Canvas */
            .sheet {
              background: #ffffff;
              max-width: 1120px;
              margin: 16px auto;
              padding: 24px 28px;
              border-radius: 4px;
              box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08);
              border: 1px solid #cbd5e1;
            }

            /* Header Section */
            .header-container {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              border-bottom: 2px solid #0f172a;
              padding-bottom: 12px;
              margin-bottom: 12px;
            }
            .brand-left {
              display: flex;
              align-items: center;
              gap: 14px;
            }
            .emblem {
              width: 48px;
              height: 48px;
              background: #0f172a;
              color: #ffffff;
              border-radius: 8px;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              font-weight: 900;
              font-size: 14px;
              border: 2px solid #3b82f6;
              flex-shrink: 0;
            }
            .emblem span { font-size: 8px; font-weight: 700; color: #93c5fd; }
            .org-details h1 {
              margin: 0;
              font-size: 16px;
              font-weight: 900;
              color: #0f172a;
              letter-spacing: 0.5px;
              text-transform: uppercase;
            }
            .org-details h2 {
              margin: 2px 0 0 0;
              font-size: 12px;
              font-weight: 700;
              color: #312e81;
              letter-spacing: 0.4px;
              text-transform: uppercase;
            }
            .org-details p {
              margin: 2px 0 0 0;
              font-size: 10px;
              color: #64748b;
              font-weight: 500;
            }
            .meta-box {
              text-align: right;
              border: 1px solid #cbd5e1;
              background: #f8fafc;
              padding: 6px 12px;
              border-radius: 6px;
              min-width: 230px;
            }
            .meta-row {
              display: flex;
              justify-content: space-between;
              gap: 12px;
              font-size: 9.5px;
              margin-bottom: 2px;
            }
            .meta-row:last-child { margin-bottom: 0; }
            .meta-label {
              color: #64748b;
              text-transform: uppercase;
              font-weight: 600;
            }
            .meta-val {
              color: #0f172a;
              font-weight: 700;
              font-family: monospace;
            }

            /* Filter & Parameters Strip */
            .filter-strip {
              display: flex;
              flex-wrap: wrap;
              gap: 16px;
              background: #f1f5f9;
              border: 1px solid #e2e8f0;
              border-radius: 6px;
              padding: 6px 12px;
              margin-bottom: 12px;
              font-size: 9.5px;
            }
            .filter-item {
              display: flex;
              gap: 4px;
              align-items: center;
            }
            .filter-item span {
              color: #64748b;
              font-weight: 600;
              text-transform: uppercase;
            }
            .filter-item strong { color: #0f172a; }

            /* Executive KPI Summary Cards */
            .kpi-grid {
              display: grid;
              grid-template-columns: repeat(5, 1fr);
              gap: 10px;
              margin-bottom: 14px;
            }
            .kpi-card {
              background: #ffffff;
              border: 1px solid #cbd5e1;
              border-top: 3px solid #1e3a8a;
              border-radius: 6px;
              padding: 8px 10px;
              text-align: center;
            }
            .kpi-card.highlight {
              border-top-color: #059669;
              background: #f0fdf4;
            }
            .kpi-title {
              display: block;
              font-size: 9px;
              font-weight: 700;
              color: #64748b;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            .kpi-value {
              font-size: 15px;
              font-weight: 900;
              color: #0f172a;
              font-family: monospace;
              margin-top: 2px;
              display: block;
            }
            .kpi-card.highlight .kpi-value {
              color: #047857;
            }
            .kpi-sub {
              font-size: 8.5px;
              color: #64748b;
              margin-top: 1px;
            }

            /* Report Table */
            table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 6px;
              font-size: 10px;
            }
            thead {
              display: table-header-group;
            }
            th {
              background: #0f172a;
              color: #ffffff;
              text-align: left;
              padding: 8px 6px;
              font-size: 9px;
              text-transform: uppercase;
              letter-spacing: 0.5px;
              border: 1px solid #0f172a;
              font-weight: 700;
              white-space: nowrap;
            }
            th.center, td.center { text-align: center; }
            th.right, td.right { text-align: right; }
            tbody tr {
              border-bottom: 1px solid #e2e8f0;
            }
            tbody tr:nth-child(even) {
              background-color: #f8fafc;
            }
            td {
              padding: 6px 6px;
              border: 1px solid #e2e8f0;
              color: #1e293b;
              vertical-align: middle;
            }
            .code-badge {
              font-family: monospace;
              font-weight: 800;
              font-size: 10.5px;
              color: #1e3a8a;
              background: #e0e7ff;
              padding: 1px 5px;
              border-radius: 4px;
              display: inline-block;
            }
            .sub-id {
              font-size: 8.5px;
              color: #64748b;
              display: block;
              font-family: monospace;
            }
            .badge-category {
              display: inline-block;
              padding: 1px 5px;
              border-radius: 3px;
              font-size: 8.5px;
              font-weight: 700;
              text-transform: uppercase;
              letter-spacing: 0.3px;
              white-space: nowrap;
            }
            .badge-ind {
              background: #ecfdf5;
              color: #047857;
              border: 1px solid #a7f3d0;
            }
            .badge-rps {
              background: #eff6ff;
              color: #1d4ed8;
              border: 1px solid #bfdbfe;
            }
            .badge-sub {
              background: #faf5ff;
              color: #7e22ce;
              border: 1px solid #e9d5ff;
            }
            .supplier-cell strong {
              font-size: 10.5px;
              color: #0f172a;
              display: block;
            }
            .parent-link {
              font-size: 8.5px;
              color: #4338ca;
              font-weight: 600;
              margin-top: 1px;
            }
            .phone-link {
              font-size: 8px;
              color: #64748b;
              font-family: monospace;
            }
            .date-cell {
              font-family: monospace;
              font-weight: 600;
              font-size: 9.5px;
              white-space: nowrap;
              color: #1e293b;
            }
            .date-cell.lifted {
              color: #0284c7;
            }
            .drc-badge {
              font-weight: 900;
              font-family: monospace;
              font-size: 11.5px;
              color: #047857;
              background: #ecfdf5;
              padding: 1px 5px;
              border-radius: 4px;
              border: 1px solid #a7f3d0;
              display: inline-block;
            }
            .pending-badge {
              font-weight: 700;
              font-size: 8.5px;
              color: #be185d;
              background: #fdf2f8;
              padding: 1px 5px;
              border-radius: 4px;
              border: 1px solid #fbcfe8;
              display: inline-block;
              text-transform: uppercase;
            }
            tfoot {
              display: table-footer-group;
            }
            tfoot tr {
              background: #f1f5f9;
              font-weight: bold;
              border-top: 2px solid #0f172a;
            }
            tfoot td {
              padding: 7px 6px;
              border: 1px solid #cbd5e1;
              font-size: 9.5px;
              color: #0f172a;
            }

            /* Signatures Section */
            .verification-section {
              margin-top: 22px;
              display: flex;
              justify-content: space-between;
              align-items: flex-end;
              padding-top: 14px;
              border-top: 1px solid #cbd5e1;
              page-break-inside: avoid;
            }
            .sig-block {
              width: 210px;
              text-align: center;
            }
            .sig-line {
              border-top: 1px solid #0f172a;
              margin-bottom: 5px;
            }
            .sig-title {
              font-size: 10px;
              font-weight: 700;
              color: #0f172a;
              text-transform: uppercase;
            }
            .sig-desc {
              font-size: 8.5px;
              color: #64748b;
              margin-top: 2px;
            }
            /* Document Footer */
            .doc-footer {
              margin-top: 16px;
              padding-top: 8px;
              border-top: 1px solid #e2e8f0;
              display: flex;
              justify-content: space-between;
              font-size: 8.5px;
              color: #64748b;
            }

            /* Print Media Adjustments */
            @media print {
              .toolbar { display: none !important; }
              body {
                background: #ffffff !important;
                margin: 0 !important;
                padding: 0 !important;
              }
              .sheet {
                box-shadow: none !important;
                border: none !important;
                margin: 0 !important;
                padding: 0 !important;
                max-width: 100% !important;
              }
              table { page-break-inside: auto; }
              tr { page-break-inside: avoid; page-break-after: auto; }
              .verification-section { page-break-inside: avoid; }
            }
          </style>
        </head>
        <body class="page-${chosenPaperSize}">

          <!-- Non-Printing Top Toolbar with Paper Size Switcher -->
          <div class="toolbar">
            <div class="toolbar-title">
              <span>📋</span>
              <span>${APP_NAME} Quality Assurance - Summary Report (${targetSamples.length} Samples)</span>
            </div>
            <div class="toolbar-actions">
              <div class="paper-selector">
                <button id="btnA4" class="paper-btn ${chosenPaperSize === 'a4' ? 'active' : ''}" onclick="switchPaperSize('a4')">📄 A4 Landscape</button>
                <button id="btnHalfA4" class="paper-btn ${chosenPaperSize === 'half_a4' ? 'active' : ''}" onclick="switchPaperSize('half_a4')">📝 Half of A4 (A5)</button>
              </div>
              <button class="btn-print" onclick="window.print()">
                🖨️ Print / Save PDF
              </button>
              <button class="btn-close" onclick="window.close()">
                ✕ Close
              </button>
            </div>
          </div>

          <!-- Printable Document Canvas -->
          <div class="sheet">
            
            <!-- Official Document Header in Required Format -->
            ${getOfficialReportHeaderHtml(
              "Official Laboratory Inspection & DRC Certification Report",
              `<p style="font-size: 9.5px; color: #64748b; margin: 3px 0 0 0;">Comprehensive Consignment Testing, Gravimetric DRC Analysis & Lifted Manifest Record</p>`
            )}
            <div style="display: flex; justify-content: space-between; align-items: center; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 12px; font-size: 9.5px; margin-bottom: 12px;">
              <div><span>Report Ref: </span><strong style="font-family: monospace;">${reportRef}</strong></div>
              <div><span>Issue Date & Time: </span><strong>${issueDateStr} ${issueTimeStr}</strong></div>
              <div><span>Generated By: </span><strong>${currentUser?.name || 'Lab Officer'} (${currentUser?.role ? currentUser.role.replace('_', ' ') : 'QA Team'})</strong></div>
            </div>

            <!-- Filter & Selection Scope Strip -->
            <div class="filter-strip">
              <div class="filter-item">
                <span>Scope:</span>
                <strong>${selectedIds.size > 0 ? `${selectedIds.size} Selected Samples` : `All Filtered (${targetSamples.length} Samples)`}</strong>
              </div>
              <div class="filter-item">
                <span>Center:</span>
                <strong>${centerFilter || 'All Collection Centers'}</strong>
              </div>
              <div class="filter-item">
                <span>Category:</span>
                <strong>${categoryFilter === 'ALL' ? 'All Supplier Categories' : categoryFilter.replace('_', ' ')}</strong>
              </div>
              ${selectedRpsId ? `
                <div class="filter-item">
                  <span>Concerned RPS:</span>
                  <strong>${rpsList.find(r => r.id === selectedRpsId)?.name || 'Selected RPS'}</strong>
                </div>
              ` : ''}
              ${(fromDate || toDate) ? `
                <div class="filter-item">
                  <span>Date Range:</span>
                  <strong>${fromDate || 'Beginning'} to ${toDate || 'Present'}</strong>
                </div>
              ` : ''}
            </div>

            <!-- KPI Executive Metrics Strip -->
            <div class="kpi-grid">
              <div class="kpi-card">
                <span class="kpi-title">Total Samples</span>
                <span class="kpi-value">${targetSamples.length}</span>
                <span class="kpi-sub">Lots Tested</span>
              </div>
              <div class="kpi-card">
                <span class="kpi-title">Total Quantity</span>
                <span class="kpi-value">${totalBarrels.toLocaleString()}</span>
                <span class="kpi-sub">Barrels</span>
              </div>
              <div class="kpi-card highlight">
                <span class="kpi-title">Certified Results</span>
                <span class="kpi-value">${certified.length}</span>
                <span class="kpi-sub">${percentCertified}% Complete</span>
              </div>
              <div class="kpi-card">
                <span class="kpi-title">Pending Testing</span>
                <span class="kpi-value">${pending}</span>
                <span class="kpi-sub">In Laboratory</span>
              </div>
              <div class="kpi-card highlight">
                <span class="kpi-title">Average DRC %</span>
                <span class="kpi-value">${avgDrc !== 'N/A' ? `${avgDrc}%` : 'N/A'}</span>
                <span class="kpi-sub">Weighted Avg</span>
              </div>
            </div>

            <!-- Table with Sample Date & Lifted Date Columns -->
            <table>
              <thead>
                <tr>
                  <th class="center" style="width: 28px;">#</th>
                  <th style="width: 85px;">Sample ID</th>
                  <th style="width: 80px;">Category</th>
                  <th>Supplier Name & Parent RPS</th>
                  <th>Collection Center</th>
                  <th class="center" style="width: 90px;">Sample Date</th>
                  <th class="center" style="width: 90px;">Lifted Date</th>
                  <th class="center" style="width: 55px;">Barrels</th>
                  <th class="center" style="width: 80px;">Certified DRC</th>
                  <th>Remarks / Notes</th>
                </tr>
              </thead>
              <tbody>
                ${targetSamples.map((s, i) => {
                  const contact = getSupplierContact(s);
                  const sampleDt = s.sampleDate ? s.sampleDate : '—';
                  const liftedDt = s.liftingDate ? s.liftingDate : '—';
                  const hasDrc = s.drc !== undefined && s.drc !== null;
                  const catClass = s.supplierType === 'INDIVIDUAL' 
                    ? 'badge-ind' 
                    : s.supplierType === 'RPS' 
                      ? 'badge-rps' 
                      : 'badge-sub';

                  return `
                    <tr>
                      <td class="center" style="color: #64748b; font-weight: 700;">${i + 1}</td>
                      <td>
                        <span class="code-badge">${s.code}</span>
                        ${s.serialNumber ? `<span class="sub-id">#${s.serialNumber}</span>` : ''}
                      </td>
                      <td>
                        <span class="badge-category ${catClass}">${s.supplierType.replace('_', ' ')}</span>
                      </td>
                      <td class="supplier-cell">
                        <strong>${s.supplierName || '—'}</strong>
                        ${contact.parentRps ? `<div class="parent-link">↳ RPS: ${contact.parentRps}</div>` : ''}
                        ${contact.phone ? `<div class="phone-link">📞 ${contact.phone}</div>` : ''}
                      </td>
                      <td>${s.entryPoint || '—'}</td>
                      <td class="center date-cell">${sampleDt}</td>
                      <td class="center date-cell lifted">${liftedDt}</td>
                      <td class="center" style="font-weight: 800; font-family: monospace; font-size: 11px;">
                        ${s.barrels ?? 0}
                      </td>
                      <td class="center">
                        ${hasDrc 
                          ? `<span class="drc-badge">${Number(s.drc).toFixed(2)}%</span>` 
                          : `<span class="pending-badge">PENDING</span>`
                        }
                      </td>
                      <td style="font-size: 9.5px; color: #475569;">
                        ${s.remark ? s.remark : '—'}
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
              <tfoot>
                <tr>
                  <td colspan="5" style="text-align: right; text-transform: uppercase; font-weight: 800; letter-spacing: 0.5px;">
                    Totals & Certified Averages (${targetSamples.length} Samples):
                  </td>
                  <td class="center" style="font-size: 8.5px; color: #64748b; font-weight: bold;">
                    Sample Dates
                  </td>
                  <td class="center" style="font-size: 8.5px; color: #0284c7; font-weight: bold;">
                    Lifted Dates
                  </td>
                  <td class="center" style="font-weight: 900; font-family: monospace; font-size: 12px; color: #1e3a8a;">
                    ${totalBarrels.toLocaleString()}
                  </td>
                  <td class="center" style="font-weight: 900; font-family: monospace; font-size: 12px; color: #047857;">
                    ${avgDrc !== 'N/A' ? `${avgDrc}%` : '—'}
                  </td>
                  <td style="font-size: 9px; color: #047857; font-weight: 700;">
                    ${certified.length} Certified / ${targetSamples.length} Lots
                  </td>
                </tr>
              </tfoot>
            </table>

            <!-- Signatures Section -->
            <div class="verification-section">
              <div class="sig-block">
                <div class="sig-line"></div>
                <div class="sig-title">Prepared & Tested By</div>
                <div class="sig-desc">Laboratory Analyst / Chemist</div>
              </div>

              <div class="sig-block">
                <div class="sig-line"></div>
                <div class="sig-title">Inspected & Verified By</div>
                <div class="sig-desc">Quality Assurance In-Charge</div>
              </div>

              <div class="sig-block">
                <div class="sig-line"></div>
                <div class="sig-title">Authorized & Released By</div>
                <div class="sig-desc">Head of Quality Control / Director</div>
              </div>
            </div>

            <!-- Legal Compliance & Document Verification Footer -->
            <div class="doc-footer">
              <span>Official Laboratory Test Document • Tested in accordance with gravimetric DRC determination standards.</span>
              <span>Report Ref: ${reportRef} • Page 1 of 1</span>
              <span>Valid with Official Signature & Stamp</span>
            </div>

          </div>

          <script>
            function switchPaperSize(size) {
              var styleEl = document.getElementById('page-style');
              var btnA4 = document.getElementById('btnA4');
              var btnHalfA4 = document.getElementById('btnHalfA4');
              if (size === 'half_a4') {
                styleEl.innerHTML = '@page { size: A5 landscape; margin: 6mm 8mm 6mm 8mm; }';
                document.body.className = 'page-half_a4';
                if (btnHalfA4) btnHalfA4.className = 'paper-btn active';
                if (btnA4) btnA4.className = 'paper-btn';
              } else {
                styleEl.innerHTML = '@page { size: A4 landscape; margin: 10mm 12mm 12mm 12mm; }';
                document.body.className = 'page-a4';
                if (btnA4) btnA4.className = 'paper-btn active';
                if (btnHalfA4) btnHalfA4.className = 'paper-btn';
              }
            }

            window.onload = function() {
              setTimeout(function() {
                window.print();
              }, 400);
            };
          </script>
        </body>
      </html>
    `;

    printWin.document.write(html);
    printWin.document.close();
  };

  // Print Single Sample Official Certificate (Supports A4 and Half of A4 / A5)
  const handlePrintCertificate = (s: Sample, overridePaperSize?: 'a4' | 'half_a4') => {
    const chosenPaperSize = overridePaperSize || paperSize;
    const contact = getSupplierContact(s);
    const printWin = window.open('', '_blank');
    if (!printWin) {
      showToast('Please allow popups to print the certificate.');
      return;
    }

    const certRef = `CERT-${s.code}-${Date.now().toString().slice(-6)}`;
    const issueDateStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

    const html = `
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <title>${APP_NAME} Certificate - ${s.code}</title>
          <style id="cert-page-style">
            @page {
              size: ${chosenPaperSize === 'half_a4' ? 'A5 portrait' : 'A4 portrait'};
              margin: ${chosenPaperSize === 'half_a4' ? '6mm 8mm 6mm 8mm' : '15mm 15mm 15mm 15mm'};
            }
          </style>
          <style>
            * { box-sizing: border-box; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
              margin: 0;
              padding: 0;
              background: #f8fafc;
              color: #0f172a;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .toolbar {
              background: #0f172a;
              color: #ffffff;
              padding: 10px 24px;
              display: flex;
              justify-content: space-between;
              align-items: center;
              border-bottom: 2px solid #4f46e5;
              position: sticky;
              top: 0;
              z-index: 100;
            }
            .btn-print {
              background: #4f46e5;
              color: #ffffff;
              border: none;
              padding: 7px 16px;
              font-size: 12px;
              font-weight: 700;
              border-radius: 6px;
              cursor: pointer;
            }
            .btn-close {
              background: #334155;
              color: #f1f5f9;
              border: none;
              padding: 7px 14px;
              font-size: 12px;
              font-weight: 600;
              border-radius: 6px;
              cursor: pointer;
            }
            .cert-box {
              border: 5px double #0f172a;
              padding: 35px 40px;
              border-radius: 12px;
              max-width: 800px;
              margin: 20px auto;
              background: #ffffff;
              position: relative;
              box-shadow: 0 4px 20px rgba(0,0,0,0.1);
            }
            .cert-header {
              text-align: center;
              border-bottom: 2px solid #e2e8f0;
              padding-bottom: 16px;
              margin-bottom: 20px;
            }
            .cert-header h1 {
              margin: 0;
              font-size: 22px;
              letter-spacing: 1.5px;
              text-transform: uppercase;
              color: #0f172a;
              font-weight: 900;
            }
            .cert-header h2 {
              margin: 4px 0 0;
              font-size: 13px;
              font-weight: 700;
              color: #4338ca;
              text-transform: uppercase;
              letter-spacing: 1px;
            }
            .cert-id {
              font-family: monospace;
              font-size: 11px;
              color: #64748b;
              margin-top: 6px;
            }
            .grid {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 12px;
              margin-bottom: 20px;
            }
            .item {
              background: #f8fafc;
              border: 1px solid #e2e8f0;
              padding: 9px 12px;
              border-radius: 6px;
            }
            .item span {
              display: block;
              font-size: 9px;
              font-weight: bold;
              text-transform: uppercase;
              color: #64748b;
              letter-spacing: 0.5px;
            }
            .item strong {
              font-size: 13px;
              color: #0f172a;
              margin-top: 2px;
              display: block;
            }
            .result-card {
              background: #f0fdf4;
              border: 2px solid #059669;
              border-radius: 10px;
              padding: 20px;
              text-align: center;
              margin-bottom: 25px;
            }
            .result-card .drc-val {
              font-size: 46px;
              font-weight: 900;
              font-family: monospace;
              color: #047857;
              margin: 4px 0;
            }
            .result-card p {
              margin: 0;
              font-size: 11px;
              color: #047857;
              text-transform: uppercase;
              letter-spacing: 1px;
              font-weight: bold;
            }
            .footer-sig {
              display: flex;
              justify-content: space-between;
              align-items: flex-end;
              margin-top: 35px;
              padding-top: 15px;
              border-top: 1px solid #cbd5e1;
            }
            .sig {
              width: 190px;
              text-align: center;
              font-size: 10px;
              font-weight: 600;
              color: #334155;
            }
            .sig-line {
              border-top: 1px solid #0f172a;
              margin-bottom: 6px;
            }
            .paper-selector {
              display: inline-flex;
              align-items: center;
              background: rgba(255, 255, 255, 0.12);
              border: 1px solid rgba(255, 255, 255, 0.25);
              border-radius: 6px;
              padding: 2px;
              margin-right: 6px;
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

            /* Half A4 Specific Scaled Certificate */
            body.page-half_a4 .cert-box {
              max-width: 520px;
              padding: 16px 20px;
              margin: 6px auto;
              border-width: 3px;
            }
            body.page-half_a4 .cert-header {
              padding-bottom: 8px;
              margin-bottom: 10px;
            }
            body.page-half_a4 .cert-header h1 {
              font-size: 16px;
            }
            body.page-half_a4 .cert-header h2 {
              font-size: 11px;
            }
            body.page-half_a4 .grid {
              gap: 6px;
              margin-bottom: 10px;
            }
            body.page-half_a4 .item {
              padding: 5px 8px;
            }
            body.page-half_a4 .item span {
              font-size: 7.5px;
            }
            body.page-half_a4 .item strong {
              font-size: 11.5px;
            }
            body.page-half_a4 .result-card {
              padding: 8px 12px;
              margin-bottom: 12px;
            }
            body.page-half_a4 .result-card .drc-val {
              font-size: 26px;
              margin: 4px 0;
            }
            body.page-half_a4 .footer-sig {
              margin-top: 12px;
              padding-top: 8px;
            }
            body.page-half_a4 .sig {
              width: 130px;
              font-size: 8px;
            }

            @media print {
              .toolbar { display: none !important; }
              body { background: #fff !important; margin: 0; }
              .cert-box { box-shadow: none !important; margin: 0 auto; border-width: 4px; }
            }
          </style>
        </head>
        <body class="page-${chosenPaperSize}">
          <div class="toolbar no-print">
            <span style="font-weight: bold;">Certificate Preview: ${s.code}</span>
            <div style="display: flex; gap: 8px; align-items: center;">
              <div class="paper-selector">
                <button id="certBtnA4" class="paper-btn ${chosenPaperSize === 'a4' ? 'active' : ''}" onclick="switchCertSize('a4')">📄 A4 Portrait</button>
                <button id="certBtnHalf" class="paper-btn ${chosenPaperSize === 'half_a4' ? 'active' : ''}" onclick="switchCertSize('half_a4')">📝 Half of A4 (A5)</button>
              </div>
              <button class="btn-print" onclick="window.print()">🖨️ Print Certificate</button>
              <button class="btn-close" onclick="window.close()">✕ Close</button>
            </div>
          </div>

          <div class="cert-box">
            ${getOfficialReportHeaderHtml('Official Dry Rubber Content (DRC) Certification', [
              { label: 'Certificate ID', value: certRef },
              { label: 'Issue Date', value: issueDateStr },
              { label: 'Sample Identity', value: s.code }
            ])}

            <div class="grid">
              <div class="item">
                <span>Sample Identity</span>
                <strong style="font-family: monospace; font-size: 16px; color: #4338ca;">${s.code}</strong>
              </div>
              <div class="item">
                <span>Supplier Category</span>
                <strong>${s.supplierType.replace('_', ' ')}</strong>
              </div>
              <div class="item">
                <span>Supplier Name</span>
                <strong>${s.supplierName}</strong>
                ${contact.parentRps ? `<div style="font-size: 9px; color: #4338ca; margin-top: 1px;">Parent RPS: ${contact.parentRps}</div>` : ''}
              </div>
              <div class="item">
                <span>Collection Center</span>
                <strong>${s.entryPoint}</strong>
              </div>
              <div class="item">
                <span>Tested Quantity</span>
                <strong>${s.barrels} Barrels</strong>
              </div>
              <div class="item">
                <span>Sample Date</span>
                <strong style="color: #0f172a;">${s.sampleDate || '—'}</strong>
              </div>
              <div class="item">
                <span>Lifted Date</span>
                <strong style="color: #0284c7;">${s.liftingDate || '—'}</strong>
              </div>
              <div class="item">
                <span>Analysis Timestamp</span>
                <strong style="font-size: 11px;">${s.resultDate ? new Date(s.resultDate).toLocaleString() : 'Recent'}</strong>
              </div>
            </div>

            <div class="result-card">
              <p>Certified Dry Rubber Content</p>
              <div class="drc-val">${s.drc !== undefined ? `${Number(s.drc).toFixed(2)}%` : 'PENDING'}</div>
              <p style="font-size: 10px; margin-top: 4px;">Status: Certified & Lab Verified</p>
              ${s.remark ? `<div style="font-size: 10px; color: #475569; margin-top: 8px; font-style: italic;">Remarks: "${s.remark}"</div>` : ''}
            </div>

            <div class="footer-sig">
              <div class="sig">
                <div class="sig-line"></div>
                Tested by (Lab Analyst)
              </div>
              <div class="sig">
                <div class="sig-line"></div>
                Approved by (Head of Lab)
              </div>
            </div>
          </div>
          <script>
            function switchCertSize(size) {
              var styleEl = document.getElementById('cert-page-style');
              var btnA4 = document.getElementById('certBtnA4');
              var btnHalf = document.getElementById('certBtnHalf');
              if (size === 'half_a4') {
                styleEl.innerHTML = '@page { size: A5 portrait; margin: 6mm 8mm 6mm 8mm; }';
                document.body.className = 'page-half_a4';
                if (btnHalf) btnHalf.className = 'paper-btn active';
                if (btnA4) btnA4.className = 'paper-btn';
              } else {
                styleEl.innerHTML = '@page { size: A4 portrait; margin: 15mm 15mm 15mm 15mm; }';
                document.body.className = 'page-a4';
                if (btnA4) btnA4.className = 'paper-btn active';
                if (btnHalf) btnHalf.className = 'paper-btn';
              }
            }

            window.onload = function() {
              setTimeout(function() { window.print(); }, 400);
            };
          </script>
        </body>
      </html>
    `;

    printWin.document.write(html);
    printWin.document.close();
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight flex items-center gap-3">
            <ICONS.FileText className="w-8 h-8 text-indigo-400" />
            <span>Lab Reports & Dispatch</span>
          </h1>
          <p className="text-slate-400 mt-1">
            Search all certified results, print official lab certificates, and dispatch results directly via WhatsApp to individuals and concerned RPS companies.
          </p>
        </div>

        {/* Global Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Paper Size Selection */}
          <div className="flex items-center bg-slate-900 border border-white/10 rounded-xl p-1 text-xs shadow-inner">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 flex items-center gap-1.5">
              <ICONS.Printer className="w-3.5 h-3.5 text-indigo-400" />
              <span>Paper:</span>
            </span>
            <button
              type="button"
              onClick={() => setPaperSize('a4')}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-all cursor-pointer flex items-center space-x-1.5 ${
                paperSize === 'a4'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Standard A4 sheet format (210 × 297 mm)"
            >
              <span>📄 A4 Size</span>
            </button>
            <button
              type="button"
              onClick={() => setPaperSize('half_a4')}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-all cursor-pointer flex items-center space-x-1.5 ${
                paperSize === 'half_a4'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Half of A4 / A5 sheet format (148 × 210 mm)"
            >
              <span>📝 Half of A4 (A5)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => handlePrintReport(paperSize)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-indigo-600/30 flex items-center space-x-2 cursor-pointer"
          >
            <ICONS.Printer className="w-4 h-4" />
            <span>Print Report ({selectedIds.size > 0 ? `${selectedIds.size} Sel` : 'All'} • {paperSize === 'a4' ? 'A4' : 'Half A4'})</span>
          </button>

          <button
            type="button"
            onClick={() => setIsReportPreviewOpen(true)}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-indigo-500/30 rounded-xl text-xs font-bold transition-all shadow-md flex items-center space-x-2 cursor-pointer"
          >
            <ICONS.Eye className="w-4 h-4 text-indigo-400" />
            <span>Preview Report</span>
          </button>

          <button
            type="button"
            onClick={handleOpenWhatsAppBatch}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-emerald-600/30 flex items-center space-x-2 cursor-pointer"
          >
            <ICONS.WhatsApp className="w-4 h-4" />
            <span>WhatsApp Batch ({selectedIds.size > 0 ? selectedIds.size : filteredSamples.length})</span>
          </button>
        </div>
      </div>

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <GlassCard className="p-4">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
            Certified Samples
          </span>
          <p className="text-2xl font-bold text-white font-mono mt-1">
            {certifiedSamples.length} <span className="text-xs text-slate-500 font-sans">/ {filteredSamples.length} Total</span>
          </p>
        </GlassCard>

        <GlassCard className="p-4">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
            Pending Lab Testing
          </span>
          <p className="text-2xl font-bold text-amber-400 font-mono mt-1">
            {filteredSamples.length - certifiedSamples.length} <span className="text-xs text-slate-500 font-sans">Samples</span>
          </p>
        </GlassCard>

        <GlassCard className="p-4">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
            Total Barrels Tested
          </span>
          <p className="text-2xl font-bold text-indigo-400 font-mono mt-1">
            {totalBarrels} <span className="text-xs text-slate-500 font-sans">Barrels</span>
          </p>
        </GlassCard>

        <GlassCard className="p-4">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
            Selected for Action
          </span>
          <p className="text-2xl font-bold text-pink-400 font-mono mt-1">
            {selectedIds.size} <span className="text-xs text-slate-500 font-sans">records</span>
          </p>
        </GlassCard>
      </div>

      {/* Comprehensive Search & Filter Controls */}
      <GlassCard title="Comprehensive Result Search & Selection Criteria">
        <div className="space-y-4">
          
          {/* Row 1: Search Query + Status Tabs */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
            
            {/* Search Input */}
            <div className="lg:col-span-6 relative">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Universal Result Search
              </label>
              <div className="relative">
                <ICONS.Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by Code (e.g. S01), Supplier, Center, or Remarks..."
                  className="w-full bg-slate-900/70 border border-white/10 rounded-xl pl-10 pr-8 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-2.5 text-slate-500 hover:text-white text-xs cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* Status Filter Tabs */}
            <div className="lg:col-span-6">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Result Certification Status
              </label>
              <div className="grid grid-cols-3 gap-1 bg-black/40 p-1 rounded-xl border border-white/5">
                {[
                  { id: 'CERTIFIED', label: 'Certified Results Only' },
                  { id: 'PENDING', label: 'Pending Lab' },
                  { id: 'ALL', label: 'All Samples' }
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id as any)}
                    className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all text-center cursor-pointer ${
                      statusFilter === tab.id 
                        ? 'bg-indigo-600 text-white shadow-md' 
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

          </div>

          {/* Row 2: Category Selector, Concerned RPS Selector, Collection Center, Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            
            {/* Category Dropdown */}
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Supplier Category
              </label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as any)}
                className="w-full bg-slate-900/70 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="ALL">All Categories</option>
                <option value="INDIVIDUAL">👤 Individual Suppliers</option>
                <option value="RPS">🏢 RPS Companies</option>
                <option value="RPS_INDIVIDUAL">🔗 Sub-Suppliers</option>
              </select>
            </div>

            {/* Concerned Parent RPS Dropdown */}
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Concerned Parent RPS
              </label>
              <select
                value={selectedRpsId}
                onChange={(e) => setSelectedRpsId(e.target.value)}
                className="w-full bg-slate-900/70 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="">All RPS Companies</option>
                {rpsList.map(r => (
                  <option key={r.id} value={r.id}>
                    🏢 {r.name} {r.mobile ? `(${r.mobile})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Collection Center Dropdown */}
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Collection Center
              </label>
              <select
                value={centerFilter}
                onChange={(e) => setCenterFilter(e.target.value)}
                className="w-full bg-slate-900/70 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="">All Collection Centers</option>
                {entryPoints.map(ep => (
                  <option key={ep.id} value={ep.name}>
                    📍 {ep.name} ({ep.code})
                  </option>
                ))}
              </select>
            </div>

            {/* Date Range */}
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Sample Date Range
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="bg-slate-900/70 border border-white/10 rounded-xl px-2 py-1.5 text-[11px] text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  title="From Date"
                />
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="bg-slate-900/70 border border-white/10 rounded-xl px-2 py-1.5 text-[11px] text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  title="To Date"
                />
              </div>
            </div>

          </div>

          {/* Active Filter Chips & Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-500">Filters:</span>
              <span className="text-white font-medium bg-white/5 px-2.5 py-1 rounded-lg">
                Status: {statusFilter}
              </span>
              {categoryFilter !== 'ALL' && (
                <span className="text-indigo-300 font-medium bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-1 rounded-lg">
                  Category: {categoryFilter}
                </span>
              )}
              {selectedRpsId && (
                <span className="text-purple-300 font-medium bg-purple-500/10 border border-purple-500/20 px-2.5 py-1 rounded-lg">
                  RPS: {rpsList.find(r => r.id === selectedRpsId)?.name}
                </span>
              )}
              {centerFilter && (
                <span className="text-pink-300 font-medium bg-pink-500/10 border border-pink-500/20 px-2.5 py-1 rounded-lg">
                  📍 {centerFilter}
                </span>
              )}
              {(fromDate || toDate) && (
                <span className="text-slate-300 font-medium bg-white/5 px-2.5 py-1 rounded-lg font-mono">
                  {fromDate || 'Start'} → {toDate || 'End'}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('CERTIFIED');
                setCategoryFilter('ALL');
                setCenterFilter('');
                setSelectedRpsId('');
                setFromDate('');
                setToDate('');
              }}
              className="text-xs text-indigo-400 hover:text-white underline cursor-pointer"
            >
              Reset All Filters
            </button>
          </div>

        </div>
      </GlassCard>

      {/* Main Results Table */}
      <GlassCard 
        title={`Lab Certification Results (${filteredSamples.length})`}
        subtitle="Click checkbox to select samples for batch WhatsApp dispatch or printing"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-white/[0.02]">
                <th className="px-4 py-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={filteredSamples.length > 0 && selectedIds.size === filteredSamples.length}
                    onChange={selectAll}
                    className="rounded border-white/20 bg-slate-900 text-indigo-600 focus:ring-0 cursor-pointer"
                  />
                </th>
                {isColVisible('code') && <th className="px-4 py-3">Sample ID</th>}
                {isColVisible('supplierType') && <th className="px-4 py-3">Category</th>}
                {isColVisible('supplierName') && <th className="px-4 py-3">Supplier Name & Parent Link</th>}
                {isColVisible('entryPoint') && <th className="px-4 py-3">Collection Center</th>}
                {isColVisible('barrels') && <th className="px-4 py-3 text-center">Barrels</th>}
                {isColVisible('drc') && <th className="px-4 py-3 text-center">DRC Result (%)</th>}
                {(isColVisible('sampleDate') || isColVisible('liftingDate')) && <th className="px-4 py-3">Dates</th>}
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs">
              {filteredSamples.map((s, idx) => {
                const isSelected = selectedIds.has(s.id);
                const isCert = s.status === SampleStatus.RESULT_READY && s.drc !== undefined;
                const contact = getSupplierContact(s);

                return (
                  <tr 
                    key={s.id} 
                    className={`hover:bg-white/5 transition-colors ${isSelected ? 'bg-indigo-500/10' : ''}`}
                  >
                    {/* Checkbox */}
                    <td className="px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(s.id)}
                        className="rounded border-white/20 bg-slate-900 text-indigo-600 focus:ring-0 cursor-pointer"
                      />
                    </td>

                    {/* Sample Code */}
                    {isColVisible('code') && (
                      <td className="px-4 py-3">
                        <span className="font-mono font-bold text-white text-sm block">
                          {s.code}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          #{s.serialNumber || idx + 1}
                        </span>
                      </td>
                    )}

                    {/* Category Badge */}
                    {isColVisible('supplierType') && (
                      <td className="px-4 py-3">
                        <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                          s.supplierType === 'INDIVIDUAL' 
                            ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                            : s.supplierType === 'RPS'
                              ? 'bg-blue-500/10 text-blue-300 border-blue-500/30'
                              : 'bg-purple-500/10 text-purple-300 border-purple-500/30'
                        }`}>
                          {s.supplierType === 'INDIVIDUAL' ? 'Individual' : s.supplierType === 'RPS' ? 'RPS' : 'Sub-Supplier'}
                        </span>
                      </td>
                    )}

                    {/* Supplier Name & Parent */}
                    {isColVisible('supplierName') && (
                      <td className="px-4 py-3">
                        <p className="font-semibold text-white">{s.supplierName}</p>
                        {contact.parentRps && (
                          <p className="text-[10px] text-purple-300 mt-0.5">
                            ↳ Concerned RPS: <strong>{contact.parentRps}</strong>
                          </p>
                        )}
                        {contact.phone && isColVisible('mobile') && (
                          <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                            📞 {contact.phone}
                          </p>
                        )}
                      </td>
                    )}

                    {/* Collection Center */}
                    {isColVisible('entryPoint') && (
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <ICONS.MapPin className="w-3 h-3 text-indigo-400" />
                          <span>{s.entryPoint}</span>
                        </span>
                      </td>
                    )}

                    {/* Quantity */}
                    {isColVisible('barrels') && (
                      <td className="px-4 py-3 text-center font-mono font-bold text-slate-300">
                        {s.barrels}
                      </td>
                    )}

                    {/* DRC % Result */}
                    {isColVisible('drc') && (
                      <td className="px-4 py-3 text-center">
                        {isCert ? (
                          <div className="inline-flex flex-col items-center">
                            <span className="text-base font-bold font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 rounded-lg">
                              {s.drc}%
                            </span>
                            <span className="text-[9px] text-emerald-500 font-bold uppercase tracking-wider mt-0.5">
                              Certified
                            </span>
                          </div>
                        ) : (
                          <span className="text-pink-400 bg-pink-500/10 border border-pink-500/20 px-2 py-0.5 rounded text-[10px] font-bold uppercase">
                            Pending
                          </span>
                        )}
                      </td>
                    )}

                    {/* Dates */}
                    {(isColVisible('sampleDate') || isColVisible('liftingDate')) && (
                      <td className="px-4 py-3 text-[11px] text-slate-400">
                        {isColVisible('sampleDate') && (
                          <div>Sample: <span className="text-slate-300">{s.sampleDate || '-'}</span></div>
                        )}
                        {isColVisible('liftingDate') && s.liftingDate && (
                          <div>Lifted: <span className="text-slate-400">{s.liftingDate}</span></div>
                        )}
                        {s.resultDate && (
                          <div className="text-emerald-400 text-[10px]">
                            Cert: {new Date(s.resultDate).toLocaleDateString()}
                          </div>
                        )}
                      </td>
                    )}

                    {/* Actions */}
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end space-x-2">
                        {/* Super Admin Edit Option */}
                        {currentUser?.role === UserRole.SUPER_ADMIN && (
                          <button
                            type="button"
                            onClick={() => setSuperAdminEditingSample(s)}
                            className="px-2.5 py-1.5 bg-amber-500/20 hover:bg-amber-500/40 text-amber-300 hover:text-white border border-amber-500/30 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-colors cursor-pointer"
                            title="Super Admin: Edit all details of this sample"
                          >
                            <ICONS.Edit className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        )}

                        {/* Print / View Certificate */}
                        <button
                          type="button"
                          onClick={() => setCertificateSample(s)}
                          className="p-2 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white rounded-lg border border-white/10 transition-colors cursor-pointer"
                          title="View & Print Official Certificate"
                        >
                          <ICONS.Printer className="w-4 h-4" />
                        </button>

                        {/* WhatsApp Button */}
                        <button
                          type="button"
                          onClick={() => handleOpenWhatsAppSingle(s)}
                          className="px-2.5 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 hover:text-white border border-emerald-500/30 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-colors cursor-pointer"
                          title="Send Lab Result via WhatsApp"
                        >
                          <ICONS.WhatsApp className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredSamples.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-slate-500 italic">
                    No results match your search and filter criteria. Try resetting the filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </GlassCard>

      {/* WhatsApp Dispatch Modal */}
      {whatsAppModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-white/15 rounded-3xl max-w-xl w-full p-6 shadow-2xl space-y-5 flex flex-col max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-3 border-b border-white/10">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <ICONS.WhatsApp className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white tracking-tight">
                    Send Result via WhatsApp
                  </h3>
                  <p className="text-xs text-slate-400">
                    Recipient: <strong className="text-white">{whatsAppModal.recipientName}</strong> ({whatsAppModal.recipientRole})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setWhatsAppModal(prev => ({ ...prev, isOpen: false }))}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Recipient Details & Phone Number Input */}
            <div className="space-y-3">
              {whatsAppModal.parentRpsName && (
                <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-xl text-xs text-purple-200">
                  <span className="font-bold text-purple-300 block">Sub-Supplier Result Routing:</span>
                  This sub-supplier result will be dispatched to the concerned parent RPS company: <strong>{whatsAppModal.parentRpsName}</strong>.
                </div>
              )}

              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 block mb-1">
                  Recipient WhatsApp Mobile Number
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-xs text-slate-400 font-mono">
                    📱
                  </span>
                  <input
                    type="tel"
                    value={whatsAppModal.phone}
                    onChange={(e) => setWhatsAppModal({ ...whatsAppModal, phone: e.target.value })}
                    placeholder="Enter phone with country code (e.g. 919876543210)"
                    className="w-full bg-slate-950 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  You can edit or type the recipient's WhatsApp number. Include country code (e.g. 91 for India).
                </p>
              </div>

              {/* Message Preview */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                    WhatsApp Message Preview
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(whatsAppModal.message);
                      showToast('Message copied to clipboard!');
                    }}
                    className="text-[11px] text-indigo-400 hover:text-indigo-300 font-medium cursor-pointer"
                  >
                    Copy Message Text
                  </button>
                </div>
                <textarea
                  rows={8}
                  value={whatsAppModal.message}
                  onChange={(e) => setWhatsAppModal({ ...whatsAppModal, message: e.target.value })}
                  className="w-full bg-slate-950 border border-white/10 rounded-xl p-3 text-xs text-emerald-300 font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                />
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-white/10">
              <span className="text-[11px] text-slate-500">
                Opens directly in WhatsApp Application or WhatsApp Web.
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setWhatsAppModal(prev => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={sendWhatsApp}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-emerald-600/30 flex items-center space-x-2 cursor-pointer"
                >
                  <ICONS.WhatsApp className="w-4 h-4" />
                  <span>Send via WhatsApp Application</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Official Certificate Preview & Print Modal */}
      {certificateSample && (() => {
        const certContact = getSupplierContact(certificateSample);
        const certId = `CERT-${certificateSample.code}-${(certificateSample.createdAt || Date.now()).toString().slice(-6)}`;
        const isCert = certificateSample.status === SampleStatus.RESULT_READY && certificateSample.drc !== undefined;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
            <div className="bg-slate-900 border border-indigo-500/30 rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-6 my-auto">
              {/* Modal Top Actions */}
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center space-x-2">
                  <ICONS.FileText className="w-5 h-5 text-indigo-400" />
                  <h3 className="text-base font-bold text-white">
                    Official Quality Assurance Certificate
                  </h3>
                </div>
                <div className="flex items-center space-x-2">
                  {/* Paper Size selector */}
                  <div className="flex items-center bg-white/5 border border-white/10 rounded-xl p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setPaperSize('a4')}
                      className={`px-2 py-1 rounded-lg font-bold text-[10px] transition-all cursor-pointer ${
                        paperSize === 'a4' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                      }`}
                      title="A4 Portrait format"
                    >
                      📄 A4
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaperSize('half_a4')}
                      className={`px-2 py-1 rounded-lg font-bold text-[10px] transition-all cursor-pointer ${
                        paperSize === 'half_a4' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                      }`}
                      title="Half of A4 / A5 Portrait format"
                    >
                      📝 Half A4 (A5)
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handlePrintCertificate(certificateSample, paperSize)}
                    className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl flex items-center space-x-1.5 shadow-lg shadow-indigo-600/30 cursor-pointer"
                  >
                    <ICONS.Printer className="w-3.5 h-3.5" />
                    <span>Print ({paperSize === 'a4' ? 'A4' : 'Half A4'})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const s = certificateSample;
                      setCertificateSample(null);
                      handleOpenWhatsAppSingle(s);
                    }}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl flex items-center space-x-1.5 shadow-lg shadow-emerald-600/30 cursor-pointer"
                  >
                    <ICONS.WhatsApp className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCertificateSample(null)}
                    className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-white/5 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Framed Certificate Document Canvas */}
              <div className={`bg-white text-slate-900 ${paperSize === 'half_a4' ? 'p-5 max-w-xl space-y-4 text-xs' : 'p-8 max-w-2xl space-y-6 text-sm'} rounded-2xl shadow-xl border-4 border-double border-slate-900 mx-auto transition-all`}>
                {/* Official Statutory Header */}
                <OfficialReportHeader
                  subtitle="Official Dry Rubber Content (DRC) Certification"
                  metaItems={[
                    { label: 'Certificate ID', value: certId },
                    { label: 'Sample ID', value: certificateSample.code },
                    { label: 'Sample Date', value: certificateSample.sampleDate || '—' }
                  ]}
                  compact={paperSize === 'half_a4'}
                />

                {/* Sample Details Grid */}
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                    <span className="block text-[10px] font-bold text-slate-500 uppercase">
                      Sample Identity Code
                    </span>
                    <strong className="text-lg font-mono text-indigo-700">
                      {certificateSample.code}
                    </strong>
                  </div>
                  <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                    <span className="block text-[10px] font-bold text-slate-500 uppercase">
                      Supplier Category
                    </span>
                    <strong className="text-slate-800 text-sm">
                      {(certificateSample.supplierType || 'INDIVIDUAL').replace('_', ' ')}
                    </strong>
                  </div>
                  <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                    <span className="block text-[10px] font-bold text-slate-500 uppercase">
                      Supplier Name
                    </span>
                    <strong className="text-slate-800 text-sm">
                      {certificateSample.supplierName || 'N/A'}
                    </strong>
                    {certContact.parentRps && (
                      <span className="block text-[10px] text-purple-700 font-medium mt-0.5">
                        Concerned RPS: {certContact.parentRps}
                      </span>
                    )}
                  </div>
                  <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                    <span className="block text-[10px] font-bold text-slate-500 uppercase">
                      Collection Center
                    </span>
                    <strong className="text-slate-800 text-sm">
                      {certificateSample.entryPoint || 'N/A'}
                    </strong>
                  </div>
                  <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                    <span className="block text-[10px] font-bold text-slate-500 uppercase">
                      Tested Quantity
                    </span>
                    <strong className="text-slate-800 text-sm">
                      {certificateSample.barrels || 0} Barrels
                    </strong>
                  </div>
                  <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                    <span className="block text-[10px] font-bold text-slate-500 uppercase">
                      Sample Date
                    </span>
                    <strong className="text-slate-900 text-sm">
                      {certificateSample.sampleDate || '—'}
                    </strong>
                  </div>
                  <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                    <span className="block text-[10px] font-bold text-slate-500 uppercase">
                      Lifted Date
                    </span>
                    <strong className="text-sky-700 text-sm">
                      {certificateSample.liftingDate || '—'}
                    </strong>
                  </div>
                </div>

                {/* Prominent DRC Result Display */}
                <div className="bg-emerald-50 border-2 border-emerald-500/40 rounded-xl p-5 text-center">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    Certified Dry Rubber Content (DRC)
                  </span>
                  <div className="text-5xl font-black font-mono text-emerald-600 my-1">
                    {isCert ? `${certificateSample.drc}%` : 'PENDING'}
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-100 px-3 py-1 rounded-full mt-1">
                    <ICONS.Check className="w-4 h-4 text-emerald-600" />
                    <span>Status: {isCert ? 'Certified & Verified' : 'Laboratory Analysis In Progress'}</span>
                  </div>
                  {certificateSample.remark && (
                    <p className="text-xs italic text-slate-600 mt-2">
                      Lab Remarks: "{certificateSample.remark}"
                    </p>
                  )}
                  {certificateSample.resultDate && (
                    <p className="text-[10px] font-mono text-slate-500 mt-1">
                      Certified Timestamp: {new Date(certificateSample.resultDate).toLocaleString()}
                    </p>
                  )}
                </div>

                {/* Signatures */}
                <div className="grid grid-cols-2 gap-8 pt-6 text-center text-xs text-slate-600">
                  <div>
                    <div className="border-t border-slate-800 pt-2 font-medium">
                      Tested by (Lab Analyst)
                    </div>
                  </div>
                  <div>
                    <div className="border-t border-slate-800 pt-2 font-medium">
                      Approved by (Head of Lab)
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setCertificateSample(null)}
                  className="px-5 py-2 bg-white/10 hover:bg-white/15 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
                >
                  Close Certificate Preview
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* On-Screen Batch Report Preview Modal */}
      {isReportPreviewOpen && (() => {
        const previewTargetSamples = selectedIds.size > 0 
          ? filteredSamples.filter(s => selectedIds.has(s.id))
          : filteredSamples;

        const pTotalBarrels = previewTargetSamples.reduce((sum, s) => sum + (s.barrels || 0), 0);
        const pCertified = previewTargetSamples.filter(s => s.drc !== undefined && s.drc !== null);
        const pPending = previewTargetSamples.length - pCertified.length;
        const pAvgDrc = pCertified.length > 0 
          ? (pCertified.reduce((sum, s) => sum + (s.drc || 0), 0) / pCertified.length).toFixed(2)
          : 'N/A';
        const pPercent = previewTargetSamples.length > 0 
          ? Math.round((pCertified.length / previewTargetSamples.length) * 100)
          : 0;
        const reportRef = `REP-QA-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;
        const issueDateStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

        return (
          <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
            <div className="bg-slate-900 border border-white/15 rounded-2xl max-w-6xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              
              {/* Modal Top Bar */}
              <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-slate-900/90">
                <div className="flex items-center space-x-3">
                  <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-xl">
                    <ICONS.FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <span>Official Lab Certification Report Preview</span>
                      <span className="px-2 py-0.5 text-[10px] font-mono bg-indigo-500/20 text-indigo-300 rounded-md border border-indigo-500/30">
                        {paperSize === 'a4' ? 'A4 Landscape (297 × 210 mm)' : 'Half of A4 / A5 Landscape (210 × 148 mm)'}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-400">
                      Professional format with separate Sample Date & Lifted Date columns, executive KPIs, and authorized signatures.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  {/* Paper Size selector */}
                  <div className="flex items-center bg-white/5 border border-white/10 rounded-xl p-1 text-xs">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2">Paper:</span>
                    <button
                      type="button"
                      onClick={() => setPaperSize('a4')}
                      className={`px-2.5 py-1 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                        paperSize === 'a4' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      📄 A4 Full
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaperSize('half_a4')}
                      className={`px-2.5 py-1 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                        paperSize === 'half_a4' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      📝 Half A4 (A5)
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handlePrintReport(paperSize)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl flex items-center space-x-1.5 shadow-lg shadow-indigo-600/30 cursor-pointer transition-colors"
                  >
                    <ICONS.Printer className="w-4 h-4" />
                    <span>Print Report ({paperSize === 'a4' ? 'A4' : 'Half A4'})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsReportPreviewOpen(false)}
                    className="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-white/10 cursor-pointer transition-colors"
                    title="Close Preview"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Scrollable Printable Document Canvas (White Sheet Layout) */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-950/60 flex justify-center">
                <div className={`bg-white text-slate-900 ${paperSize === 'half_a4' ? 'max-w-3xl p-4 sm:p-5 text-[11px] space-y-3' : 'max-w-5xl p-6 sm:p-8 text-xs space-y-4'} rounded-xl shadow-2xl border border-slate-300 w-full transition-all`}>
                  
                  {/* Official Statutory Header */}
                  <OfficialReportHeader
                    subtitle="Official Laboratory Inspection & DRC Certification Report"
                    metaItems={[
                      { label: 'Report Ref', value: reportRef },
                      { label: 'Issue Date', value: issueDateStr },
                      { label: 'Officer', value: currentUser?.name || 'Lab In-Charge' }
                    ]}
                    compact={paperSize === 'half_a4'}
                  />

                  {/* Filter & Selection Scope Strip */}
                  <div className="flex flex-wrap items-center gap-3 bg-slate-100 border border-slate-200 rounded-lg px-3 py-1.5 text-[10px]">
                    <div>
                      <span className="text-slate-500 uppercase font-semibold">Scope: </span>
                      <strong className="text-slate-900">{previewTargetSamples.length} Samples</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase font-semibold">Center: </span>
                      <strong className="text-slate-900">{centerFilter || 'All Centers'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase font-semibold">Category: </span>
                      <strong className="text-slate-900">{categoryFilter === 'ALL' ? 'All' : categoryFilter.replace('_', ' ')}</strong>
                    </div>
                    {selectedRpsId && (
                      <div>
                        <span className="text-slate-500 uppercase font-semibold">RPS: </span>
                        <strong className="text-slate-900">{rpsList.find(r => r.id === selectedRpsId)?.name}</strong>
                      </div>
                    )}
                  </div>

                  {/* Executive KPI Metric Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
                    <div className="bg-slate-50 border border-slate-200 border-t-2 border-t-indigo-600 rounded-lg p-2">
                      <span className="block text-[9px] font-bold text-slate-500 uppercase">Total Samples</span>
                      <span className="text-base font-black font-mono text-slate-900">{previewTargetSamples.length}</span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 border-t-2 border-t-indigo-600 rounded-lg p-2">
                      <span className="block text-[9px] font-bold text-slate-500 uppercase">Total Barrels</span>
                      <span className="text-base font-black font-mono text-slate-900">{pTotalBarrels}</span>
                    </div>
                    <div className="bg-emerald-50/60 border border-emerald-200 border-t-2 border-t-emerald-600 rounded-lg p-2">
                      <span className="block text-[9px] font-bold text-emerald-800 uppercase">Certified</span>
                      <span className="text-base font-black font-mono text-emerald-700">{pCertified.length}</span>
                      <span className="block text-[8px] text-emerald-600 font-semibold">{pPercent}% Done</span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 border-t-2 border-t-indigo-600 rounded-lg p-2">
                      <span className="block text-[9px] font-bold text-slate-500 uppercase">Pending Testing</span>
                      <span className="text-base font-black font-mono text-slate-900">{pPending}</span>
                    </div>
                    <div className="bg-emerald-50/60 border border-emerald-200 border-t-2 border-t-emerald-600 rounded-lg p-2">
                      <span className="block text-[9px] font-bold text-emerald-800 uppercase">Average DRC %</span>
                      <span className="text-base font-black font-mono text-emerald-700">{pAvgDrc !== 'N/A' ? `${pAvgDrc}%` : 'N/A'}</span>
                    </div>
                  </div>

                  {/* Data Table with Sample Date & Lifted Date */}
                  <div className="overflow-x-auto border border-slate-300 rounded-lg">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-slate-900 text-white uppercase text-[9px] font-bold tracking-wider">
                          <th className="p-2 text-center w-8">#</th>
                          <th className="p-2">Sample ID</th>
                          <th className="p-2">Category</th>
                          <th className="p-2">Supplier Name & Parent RPS</th>
                          <th className="p-2">Center</th>
                          <th className="p-2 text-center">Sample Date</th>
                          <th className="p-2 text-center">Lifted Date</th>
                          <th className="p-2 text-center">Barrels</th>
                          <th className="p-2 text-center">Certified DRC</th>
                          <th className="p-2">Remarks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {previewTargetSamples.map((s, idx) => {
                          const contact = getSupplierContact(s);
                          const hasDrc = s.drc !== undefined && s.drc !== null;
                          return (
                            <tr key={s.id} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                              <td className="p-2 text-center font-bold text-slate-500">{idx + 1}</td>
                              <td className="p-2">
                                <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                                  {s.code}
                                </span>
                              </td>
                              <td className="p-2">
                                <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                                  {s.supplierType.replace('_', ' ')}
                                </span>
                              </td>
                              <td className="p-2">
                                <strong className="text-slate-900 block">{s.supplierName}</strong>
                                {contact.parentRps && (
                                  <span className="text-[9px] text-purple-700 font-medium block">
                                    ↳ RPS: {contact.parentRps}
                                  </span>
                                )}
                              </td>
                              <td className="p-2 text-slate-600">{s.entryPoint}</td>
                              <td className="p-2 text-center font-mono font-semibold text-slate-800">
                                {s.sampleDate || '—'}
                              </td>
                              <td className="p-2 text-center font-mono font-semibold text-sky-700">
                                {s.liftingDate || '—'}
                              </td>
                              <td className="p-2 text-center font-mono font-bold text-slate-800">
                                {s.barrels}
                              </td>
                              <td className="p-2 text-center">
                                {hasDrc ? (
                                  <span className="font-mono font-black text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                    {Number(s.drc).toFixed(2)}%
                                  </span>
                                ) : (
                                  <span className="text-[9px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                                    PENDING
                                  </span>
                                )}
                              </td>
                              <td className="p-2 text-[10px] text-slate-600 italic">
                                {s.remark || '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-900 text-[10px]">
                          <td colSpan={5} className="p-2 text-right uppercase tracking-wider">
                            Totals & Certified Averages ({previewTargetSamples.length} Samples):
                          </td>
                          <td className="p-2 text-center text-slate-500 font-mono text-[9px]">Sample Dates</td>
                          <td className="p-2 text-center text-sky-700 font-mono text-[9px]">Lifted Dates</td>
                          <td className="p-2 text-center font-mono font-black text-indigo-700">{pTotalBarrels}</td>
                          <td className="p-2 text-center font-mono font-black text-emerald-700">
                            {pAvgDrc !== 'N/A' ? `${pAvgDrc}%` : '—'}
                          </td>
                          <td className="p-2 text-[9px] text-emerald-700 font-bold">
                            {pCertified.length} Certified
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Signatures Section */}
                  <div className="grid grid-cols-3 gap-6 pt-4 text-center text-slate-700 border-t border-slate-300">
                    <div>
                      <div className="border-t border-slate-900 pt-1 font-bold text-[10px] uppercase">
                        Prepared & Tested By
                      </div>
                      <div className="text-[9px] text-slate-500">Laboratory Analyst / Chemist</div>
                    </div>
                    <div>
                      <div className="border-t border-slate-900 pt-1 font-bold text-[10px] uppercase">
                        Inspected & Verified By
                      </div>
                      <div className="text-[9px] text-slate-500">Quality Assurance In-Charge</div>
                    </div>
                    <div>
                      <div className="border-t border-slate-900 pt-1 font-bold text-[10px] uppercase">
                        Approved & Released By
                      </div>
                      <div className="text-[9px] text-slate-500">Head of Quality Assurance</div>
                    </div>
                  </div>

                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-3 border-t border-white/10 flex justify-between items-center bg-slate-900/90">
                <span className="text-xs text-slate-400">
                  Ready to print with standard A4 Landscape margin configuration.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsReportPreviewOpen(false)}
                    className="px-4 py-2 bg-white/10 hover:bg-white/15 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    Close Preview
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintReport}
                    className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-indigo-600/30 flex items-center space-x-2 cursor-pointer"
                  >
                    <ICONS.Printer className="w-4 h-4" />
                    <span>Print Report Now</span>
                  </button>
                </div>
              </div>

            </div>
          </div>
        );
      })()}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-[100] bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center space-x-2.5 border border-indigo-500/50 animate-in slide-in-from-bottom duration-200">
          <ICONS.Check className="w-5 h-5 text-emerald-400" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Super Admin Master Sample Edit Modal */}
      <SuperAdminSampleEditModal
        sample={superAdminEditingSample}
        isOpen={!!superAdminEditingSample}
        onClose={() => setSuperAdminEditingSample(null)}
        onSaved={(updated) => {
          refreshData();
          showToast(`Sample ${updated.code} updated successfully`);
        }}
        onDeleted={() => {
          refreshData();
          showToast(`Sample deleted`);
        }}
      />
    </div>
  );
};

export default Reports;
