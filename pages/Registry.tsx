
import React, { useState, useEffect } from 'react';
import { db } from '../services/mockDb';
import { RPS, Individual, RPSIndividual, EntryPoint, Sample, SampleStatus, User, UserRole } from '../types';
import GlassCard from '../components/GlassCard';
import { ICONS, APP_NAME, OfficialReportHeader, getOfficialReportHeaderHtml } from '../constants';
import SuperAdminSampleEditModal from '../components/SuperAdminSampleEditModal';
import SearchableSelect from '../components/SearchableSelect';

const Registry: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'SAMPLE_RPS' | 'SAMPLE_SUB' | 'SAMPLE_IND' | 'TRANSFER_LAB' | 'RPS' | 'SUB_SUPPLIER' | 'INDIVIDUAL' | 'ENTRY_POINT'>('SAMPLE_RPS');
  
  // Static Reference Data
  const [rpsList, setRpsList] = useState<RPS[]>([]);
  const [individuals, setIndividuals] = useState<Individual[]>([]);
  const [subSuppliers, setSubSuppliers] = useState<RPSIndividual[]>([]);
  const [entryPoints, setEntryPoints] = useState<EntryPoint[]>([]);
  const [allSamples, setAllSamples] = useState<Sample[]>([]);

  // Selection state for batch actions
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Transfer to Lab A4 Sheet Format & Manifest Modal State
  const [isManifestModalOpen, setIsManifestModalOpen] = useState(false);
  const [manifestSamples, setManifestSamples] = useState<Sample[]>([]);
  const [a4LayoutMode, setA4LayoutMode] = useState<'columns_3' | 'table'>('columns_3');
  const [manifestPaperSize, setManifestPaperSize] = useState<'a4' | 'half_a4'>('a4');
  const [transferSearchCode, setTransferSearchCode] = useState<string>('');
  const [transferViewMode, setTransferViewMode] = useState<'grouped_ep' | 'columns_3' | 'table'>('grouped_ep');
  const [transferStatusFilter, setTransferStatusFilter] = useState<'PENDING' | 'DISPATCHED' | 'ALL'>('PENDING');
  const [transferEntryPointFilter, setTransferEntryPointFilter] = useState<string>('ALL');
  const [queuePointFilter, setQueuePointFilter] = useState<string>('ALL');
  const [isReprintMode, setIsReprintMode] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string>('');

  // Super Admin & Admin Edit States
  const [editingSample, setEditingSample] = useState<Sample | null>(null);
  const [editingRps, setEditingRps] = useState<RPS | null>(null);
  const [editingSubSupplier, setEditingSubSupplier] = useState<RPSIndividual | null>(null);
  const [editingIndividual, setEditingIndividual] = useState<Individual | null>(null);

  // Quick Add Modal States
  const [quickAddType, setQuickAddType] = useState<'RPS' | 'IND' | 'EP' | 'SUB' | null>(null);
  const [quickAddData, setQuickAddData] = useState({ name: '', mobile: '', code: '', rpsId: '' });

  const getToday = () => new Date().toISOString().split('T')[0];

  // Registration Forms State
  const [rpsForm, setRpsForm] = useState({ name: '', mobile: '' });
  const [indForm, setIndForm] = useState({ name: '', mobile: '' });
  const [indSearchQuery, setIndSearchQuery] = useState('');
  const [subForm, setSubForm] = useState({ name: '', mobile: '', rpsId: '' });
  const [epForm, setEpForm] = useState({ name: '', code: '' });

  // Separate Sample Form States
  const [sampRpsForm, setSampRpsForm] = useState({ epId: '', supplierId: '', date: getToday(), lifting: getToday(), barrels: 1 });
  const [sampSubForm, setSampSubForm] = useState({ epId: '', rpsId: '', subId: '', date: getToday(), lifting: getToday(), barrels: 1 });
  const [sampIndForm, setSampIndForm] = useState({ epId: '', indId: '', date: getToday(), lifting: getToday(), barrels: 1 });

  useEffect(() => {
    const session = localStorage.getItem('nexus_session');
    if (session) {
      const u = JSON.parse(session);
      setCurrentUser(u);
      
      // If user has an assigned entry point, force it in all forms and default filters
      if (u.assignedEntryPointId) {
        setSampRpsForm(prev => ({ ...prev, epId: u.assignedEntryPointId }));
        setSampSubForm(prev => ({ ...prev, epId: u.assignedEntryPointId }));
        setSampIndForm(prev => ({ ...prev, epId: u.assignedEntryPointId }));

        const allEps = db.getEntryPoints();
        const ep = allEps.find(e => e.id === u.assignedEntryPointId);
        if (ep) {
          setTransferEntryPointFilter(ep.name);
          setQueuePointFilter(ep.name);
        }
      }
    }
    
    refreshData();
    db.onDataChange(refreshData);
  }, []);

  const refreshData = () => {
    setRpsList(db.getRPS());
    setIndividuals(db.getIndividuals());
    setSubSuppliers(db.getSubSuppliers());
    setEntryPoints(db.getEntryPoints());
    setAllSamples(db.getSamples());
  };

  const generateCode = (ep: EntryPoint, prefix: string) => {
    const existingCount = allSamples.filter(s => s.entryPoint === ep.name).length;
    return `${prefix}${ep.code}${100 + existingCount + 1}`;
  };

  const getPreviewCode = (epId: string, prefix: string) => {
    const ep = entryPoints.find(e => e.id === epId);
    if (!ep) return `${prefix}---`;
    return generateCode(ep, prefix);
  };

  const handleQuickAdd = () => {
    const id = Math.random().toString(36).substr(2, 9);
    const createdAt = Date.now();

    if (quickAddType === 'RPS') {
      const newRPS = { id, name: quickAddData.name, mobile: quickAddData.mobile, createdAt };
      db.saveRPS(newRPS);
      if (activeSubTab === 'SAMPLE_RPS') setSampRpsForm(prev => ({ ...prev, supplierId: id }));
      if (activeSubTab === 'SAMPLE_SUB') setSampSubForm(prev => ({ ...prev, rpsId: id }));
    } else if (quickAddType === 'IND') {
      const newInd = { id, name: quickAddData.name, mobile: quickAddData.mobile, createdAt };
      db.saveIndividual(newInd);
      if (activeSubTab === 'SAMPLE_IND') setSampIndForm(prev => ({ ...prev, indId: id }));
    } else if (quickAddType === 'EP') {
      const newEP = { id, name: quickAddData.name, code: quickAddData.code.toUpperCase(), createdAt };
      db.saveEntryPoint(newEP);
      if (!currentUser?.assignedEntryPointId) {
        if (activeSubTab === 'SAMPLE_RPS') setSampRpsForm(prev => ({ ...prev, epId: id }));
        if (activeSubTab === 'SAMPLE_SUB') setSampSubForm(prev => ({ ...prev, epId: id }));
        if (activeSubTab === 'SAMPLE_IND') setSampIndForm(prev => ({ ...prev, epId: id }));
      }
    } else if (quickAddType === 'SUB') {
      const parentId = sampSubForm.rpsId;
      if (!parentId) return alert('Select Company First');
      const newSub = { id, rpsId: parentId, name: quickAddData.name, mobile: quickAddData.mobile, createdAt };
      db.saveSubSupplier(newSub);
      setSampSubForm(prev => ({ ...prev, subId: id }));
    }

    setQuickAddType(null);
    setQuickAddData({ name: '', mobile: '', code: '', rpsId: '' });
  };

  const handleCreateSample = (type: 'RPS' | 'SUB' | 'IND') => {
    let payload: Partial<Sample> | null = null;
    const common = { status: SampleStatus.IN_COLLECTION, createdAt: Date.now(), id: Math.random().toString(36).substr(2, 9) };

    const epIdToUse = type === 'RPS' ? sampRpsForm.epId : (type === 'SUB' ? sampSubForm.epId : sampIndForm.epId);
    const ep = entryPoints.find(e => e.id === epIdToUse);

    if (!ep) return alert('Entry Point selection missing');

    if (type === 'RPS') {
      const supplier = rpsList.find(r => r.id === sampRpsForm.supplierId);
      if (!supplier) return alert('Company missing');
      payload = { ...common, code: generateCode(ep, 'R'), entryPoint: ep.name, supplierType: 'RPS', supplierId: supplier.id, supplierName: supplier.name, sampleDate: sampRpsForm.date, liftingDate: sampRpsForm.lifting, barrels: sampRpsForm.barrels, serialNumber: allSamples.length + 1 };
      setSampRpsForm(prev => ({ ...prev, supplierId: '', barrels: 1 }));
    } else if (type === 'SUB') {
      const parent = rpsList.find(r => r.id === sampSubForm.rpsId);
      const sub = subSuppliers.find(s => s.id === sampSubForm.subId);
      if (!parent || !sub) return alert('Selection missing');
      payload = { ...common, code: generateCode(ep, 'S'), entryPoint: ep.name, supplierType: 'RPS_INDIVIDUAL', supplierId: sub.id, supplierName: `${parent.name} / ${sub.name}`, sampleDate: sampSubForm.date, liftingDate: sampSubForm.lifting, barrels: sampSubForm.barrels, serialNumber: allSamples.length + 1 };
      setSampSubForm(prev => ({ ...prev, subId: '', barrels: 1 }));
    } else {
      const ind = individuals.find(i => i.id === sampIndForm.indId);
      if (!ind) return alert('Selection missing');
      payload = { ...common, code: generateCode(ep, 'I'), entryPoint: ep.name, supplierType: 'INDIVIDUAL', supplierId: ind.id, supplierName: ind.name, sampleDate: sampIndForm.date, liftingDate: sampIndForm.lifting, barrels: sampIndForm.barrels, serialNumber: allSamples.length + 1 };
      setSampIndForm(prev => ({ ...prev, indId: '', barrels: 1 }));
    }

    if (payload) {
      db.saveSample(payload as Sample);
      showToast(`✓ Sample ${payload.code} successfully recorded into collection queue.`);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllInCategory = (filterType: string) => {
    const categoryIds = allSamples
      .filter(s => s.supplierType === filterType && s.status === SampleStatus.IN_COLLECTION)
      .map(s => s.id);
    
    setSelectedIds(prev => {
      const next = new Set(prev);
      categoryIds.forEach(id => next.add(id));
      return next;
    });
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4500);
  };

  const printA4Manifest = (samplesToPrint: Sample[], layout: 'columns_3' | 'table' = 'columns_3', paperSize: 'a4' | 'half_a4' = manifestPaperSize, isReprint: boolean = isReprintMode) => {
    if (samplesToPrint.length === 0) {
      showToast('No samples selected to print.');
      return;
    }

    const printWin = window.open('', '_blank');
    if (!printWin) {
      showToast('Please enable popups to allow A4 printing.');
      return;
    }

    const dateStr = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    const timeStr = new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    const manifestId = `TRF-${new Date().getFullYear()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const distinctPoints = Array.from(new Set(samplesToPrint.map(s => s.entryPoint).filter(Boolean)));
    const pointDisplay = distinctPoints.length === 1 
      ? distinctPoints[0] 
      : distinctPoints.length > 1 
      ? `${distinctPoints.length} Hubs (${distinctPoints.join(', ')})` 
      : 'All Points';

    // Chunk into 3 entries in a row
    const chunksOfThree: { sample: Sample; index: number }[][] = [];
    for (let i = 0; i < samplesToPrint.length; i += 3) {
      chunksOfThree.push([
        { sample: samplesToPrint[i], index: i + 1 },
        ...(samplesToPrint[i + 1] ? [{ sample: samplesToPrint[i + 1], index: i + 2 }] : []),
        ...(samplesToPrint[i + 2] ? [{ sample: samplesToPrint[i + 2], index: i + 3 }] : []),
      ]);
    }

    let bodyHtml = '';
    if (layout === 'table') {
      bodyHtml = `
        <table class="manifest-table-3col">
          <thead>
            <tr>
              <th colspan="3" style="width: 33.33%;">Entry 1 (Sample ID)</th>
              <th colspan="3" style="width: 33.33%;">Entry 2 (Sample ID)</th>
              <th colspan="3" style="width: 33.33%;">Entry 3 (Sample ID)</th>
            </tr>
          </thead>
          <tbody>
            ${chunksOfThree.map(row => `
              <tr>
                ${row.map(item => `
                  <td class="cell-num">#${item.index}</td>
                  <td class="cell-code"><strong>${item.sample.code}</strong></td>
                  <td class="cell-check"><div class="check-box"></div></td>
                `).join('')}
                ${row.length < 3 ? `<td colspan="${(3 - row.length) * 3}" class="cell-empty"></td>` : ''}
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    } else {
      bodyHtml = `
        <div class="row-grid-3">
          ${samplesToPrint.map((s, i) => `
            <div class="sample-entry-card">
              <span class="item-idx">#${i + 1}</span>
              <span class="item-code">${s.code}</span>
              <div class="check-box" title="Lab Receipt Verification"></div>
            </div>
          `).join('')}
        </div>
      `;
    }

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Lab Transfer Manifest - ${manifestId}</title>
          <style id="manifest-page-style">
            @page {
              size: ${paperSize === 'half_a4' ? 'A5 portrait' : 'A4 portrait'};
              margin: ${paperSize === 'half_a4' ? '6mm 8mm' : '10mm 12mm'};
            }
          </style>
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; }
            .toolbar {
              background: #0f172a;
              color: #ffffff;
              padding: 8px 16px;
              display: flex;
              justify-content: space-between;
              align-items: center;
              margin-bottom: 16px;
              border-radius: 6px;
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
              padding: 4px 10px;
              font-size: 11px;
              font-weight: 700;
              border-radius: 4px;
              cursor: pointer;
            }
            .paper-btn.active {
              background: #4f46e5;
              color: #ffffff;
            }
            .btn-print {
              background: #4f46e5;
              color: #ffffff;
              border: none;
              padding: 6px 14px;
              font-size: 11px;
              font-weight: 700;
              border-radius: 6px;
              cursor: pointer;
            }
            .btn-close {
              background: #334155;
              color: #f1f5f9;
              border: none;
              padding: 6px 12px;
              font-size: 11px;
              border-radius: 6px;
              cursor: pointer;
            }
            body.page-half_a4 {
              width: 148mm;
              padding: 10px;
              font-size: 9.5px;
            }
            body.page-half_a4 .header {
              margin-bottom: 8px;
              padding-bottom: 6px;
            }
            body.page-half_a4 .app-title {
              font-size: 14px;
            }
            body.page-half_a4 .manifest-badge {
              font-size: 8px;
              padding: 2px 6px;
            }
            body.page-half_a4 .ref-info strong {
              font-size: 10px;
            }
            body.page-half_a4 .meta-grid {
              gap: 6px;
              margin-top: 6px;
            }
            body.page-half_a4 .meta-col strong {
              font-size: 9.5px;
            }
            body.page-half_a4 .kpi-box {
              padding: 6px 10px;
              margin-bottom: 8px;
            }
            body.page-half_a4 .kpi-value {
              font-size: 14px;
            }
            body.page-half_a4 .kpi-note {
              font-size: 7.5px;
            }
            body.page-half_a4 .row-grid-3 {
              gap: 4px;
              margin-bottom: 8px;
            }
            body.page-half_a4 .sample-entry-card {
              padding: 4px 6px;
            }
            body.page-half_a4 .item-code {
              font-size: 11px;
            }
            body.page-half_a4 .manifest-table-3col th,
            body.page-half_a4 .manifest-table-3col td {
              padding: 3px 4px;
              font-size: 8px;
            }
            body.page-half_a4 .protocol-box {
              padding: 4px 6px;
              font-size: 7.5px;
              margin-bottom: 8px;
            }
            body.page-half_a4 .signatures {
              margin-top: 10px;
            }
            body.page-half_a4 .sig {
              width: 140px;
            }
            body.page-half_a4 .sig-title {
              font-size: 8.5px;
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
              color: #0f172a;
              background: #fff;
              padding: 20px;
              width: 210mm;
              margin: 0 auto;
            }
            .header {
              border-bottom: 2px solid #0f172a;
              padding-bottom: 12px;
              margin-bottom: 14px;
            }
            .header-top {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
            }
            .app-title {
              font-size: 18px;
              font-weight: 900;
              text-transform: uppercase;
              letter-spacing: 0.05em;
              color: #0f172a;
            }
            .manifest-badge {
              display: inline-block;
              background: #0f172a;
              color: #fff;
              font-size: 9px;
              font-weight: 800;
              text-transform: uppercase;
              letter-spacing: 0.1em;
              padding: 3px 8px;
              border-radius: 4px;
              margin-top: 4px;
            }
            .ref-info {
              text-align: right;
              font-family: monospace;
              font-size: 10px;
              color: #475569;
            }
            .ref-info strong {
              font-size: 13px;
              color: #0f172a;
              display: block;
            }
            .meta-grid {
              display: grid;
              grid-template-columns: repeat(2, 1fr);
              gap: 10px;
              margin-top: 10px;
              background: #f8fafc;
              border: 1px solid #e2e8f0;
              border-radius: 6px;
              padding: 8px 12px;
            }
            .meta-col span {
              color: #64748b;
              font-size: 9px;
              text-transform: uppercase;
              font-weight: 700;
              display: block;
            }
            .meta-col strong {
              color: #0f172a;
              font-size: 12px;
            }
            .kpi-box {
              margin: 12px 0;
              background: #f1f5f9;
              border: 2px solid #0f172a;
              border-radius: 8px;
              padding: 12px 16px;
              display: flex;
              justify-content: space-between;
              align-items: center;
            }
            .kpi-label {
              font-size: 10px;
              text-transform: uppercase;
              letter-spacing: 0.05em;
              color: #475569;
              font-weight: 700;
            }
            .kpi-value {
              font-size: 24px;
              font-weight: 900;
              color: #0f172a;
              letter-spacing: -0.02em;
            }
            .kpi-note {
              font-size: 9.5px;
              color: #64748b;
              font-style: italic;
              max-width: 340px;
              text-align: right;
              line-height: 1.3;
            }
            .row-grid-3 {
              display: grid;
              grid-template-columns: repeat(3, 1fr);
              gap: 8px;
              margin-top: 10px;
            }
            .sample-entry-card {
              border: 1.5px solid #0f172a;
              background: #f8fafc;
              border-radius: 6px;
              padding: 8px 10px;
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 8px;
              page-break-inside: avoid;
              break-inside: avoid;
            }
            .item-idx {
              font-size: 10px;
              font-weight: 700;
              color: #64748b;
              font-family: monospace;
              width: 26px;
            }
            .item-code {
              font-family: monospace;
              font-size: 13.5px;
              font-weight: 800;
              color: #0f172a;
              letter-spacing: 0.04em;
              flex: 1;
              text-align: center;
            }
            .check-box {
              width: 16px;
              height: 16px;
              border: 1.5px solid #0f172a;
              border-radius: 3px;
              background: #fff;
              display: inline-block;
              flex-shrink: 0;
            }
            .manifest-table-3col {
              width: 100%;
              border-collapse: collapse;
              margin-top: 10px;
              font-size: 11px;
            }
            .manifest-table-3col th {
              background: #0f172a;
              color: #fff;
              text-transform: uppercase;
              font-size: 9px;
              font-weight: 700;
              letter-spacing: 0.05em;
              padding: 7px 8px;
              text-align: center;
              border: 1px solid #0f172a;
            }
            .manifest-table-3col td {
              border: 1px solid #cbd5e1;
              padding: 6px 8px;
              vertical-align: middle;
            }
            .cell-num {
              width: 28px;
              text-align: center;
              font-family: monospace;
              color: #64748b;
              font-weight: bold;
              background: #f8fafc;
            }
            .cell-code {
              font-family: monospace;
              font-size: 13px;
              color: #0f172a;
              text-align: center;
            }
            .cell-check {
              width: 28px;
              text-align: center;
            }
            .cell-empty {
              background: #f1f5f9;
            }
            .footer {
              margin-top: 24px;
              padding-top: 14px;
              border-top: 1px solid #e2e8f0;
            }
            .protocol-box {
              background: #fffbeb;
              border: 1px solid #fef3c7;
              border-radius: 6px;
              padding: 8px 12px;
              font-size: 9.5px;
              color: #92400e;
              margin-bottom: 20px;
              line-height: 1.4;
            }
            .signatures {
              display: flex;
              justify-content: space-between;
              margin-top: 20px;
            }
            .sig {
              width: 200px;
              text-align: center;
            }
            .sig-line {
              border-top: 1.5px solid #0f172a;
              margin-bottom: 6px;
            }
            .sig-title {
              font-size: 10px;
              font-weight: 700;
              text-transform: uppercase;
              color: #334155;
            }
            .sig-sub {
              font-size: 9px;
              color: #64748b;
            }
            @media print {
              body { padding: 0; width: 100%; }
              .no-print { display: none !important; }
              .sample-entry-card { page-break-inside: avoid; break-inside: avoid; }
              tr { page-break-inside: avoid; break-inside: avoid; }
            }
          </style>
        </head>
        <body class="page-${paperSize}">
          <div class="toolbar no-print">
            <div style="font-weight: 700; font-size: 12px; color: #f1f5f9;">
              📋 ${isReprint ? 'Official Lab Transfer Manifest (OFFICIAL REPRINT)' : 'Official Lab Transfer Manifest'} (${samplesToPrint.length} Samples)
            </div>
            <div style="display: flex; gap: 8px; align-items: center;">
              <div class="paper-selector">
                <button id="maniBtnA4" class="paper-btn ${paperSize === 'a4' ? 'active' : ''}" onclick="switchManifestSize('a4')">📄 A4 Sheet</button>
                <button id="maniBtnHalf" class="paper-btn ${paperSize === 'half_a4' ? 'active' : ''}" onclick="switchManifestSize('half_a4')">📝 Half of A4 (A5)</button>
              </div>
              <button class="btn-print" onclick="window.print()">🖨️ ${isReprint ? 'Reprint Manifest' : 'Print Manifest'}</button>
              <button class="btn-close" onclick="window.close()">✕ Close</button>
            </div>
          </div>

          ${getOfficialReportHeaderHtml(isReprint ? 'Official Laboratory Transfer Manifest (OFFICIAL REPRINT)' : 'Official Laboratory Transfer Manifest', [
            { label: 'Manifest Ref', value: manifestId },
            { label: 'Dispatch Time', value: `${dateStr} ${timeStr}` },
            { label: 'Dispatch Officer', value: currentUser?.name || 'Collection In-Charge' },
            { label: 'Entry Point', value: pointDisplay }
          ])}

          <div class="kpi-box">
            <div>
              <div class="kpi-label">Total Number of Samples</div>
              <div class="kpi-value">${samplesToPrint.length} SAMPLES</div>
            </div>
          </div>

          ${bodyHtml}

          <div class="footer">
            <div class="signatures">
              <div class="sig">
                <div class="sig-line"></div>
                <div class="sig-title">Dispatched By (Collection In-Charge)</div>
                <div class="sig-sub">Sign, Name & Date</div>
              </div>
              <div class="sig">
                <div class="sig-line"></div>
                <div class="sig-title">Received By (Lab In-Charge)</div>
                <div class="sig-sub">Sign, Name & Date</div>
              </div>
            </div>
          </div>

          <script>
            function switchManifestSize(size) {
              var styleEl = document.getElementById('manifest-page-style');
              var btnA4 = document.getElementById('maniBtnA4');
              var btnHalf = document.getElementById('maniBtnHalf');
              if (size === 'half_a4') {
                styleEl.innerHTML = '@page { size: A5 portrait; margin: 6mm 8mm; }';
                document.body.className = 'page-half_a4';
                if (btnHalf) btnHalf.className = 'paper-btn active';
                if (btnA4) btnA4.className = 'paper-btn';
              } else {
                styleEl.innerHTML = '@page { size: A4 portrait; margin: 10mm 12mm; }';
                document.body.className = 'page-a4';
                if (btnA4) btnA4.className = 'paper-btn active';
                if (btnHalf) btnHalf.className = 'paper-btn';
              }
            }

            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `;
    printWin.document.write(html);
    printWin.document.close();
  };

  const handleBatchTransfer = () => {
    if (selectedIds.size === 0) {
      showToast('Please select at least one sample to transfer to lab.');
      return;
    }

    const selectedSamples = allSamples.filter(s => selectedIds.has(s.id));
    setManifestSamples(selectedSamples);
    setIsManifestModalOpen(true);
  };

  const executeTransferToLab = (samplesToTransfer: Sample[]) => {
    if (samplesToTransfer.length === 0) return;

    samplesToTransfer.forEach(s => {
      db.saveSample({ ...s, status: SampleStatus.LAB_ENTRY });
    });

    setSelectedIds(new Set());
    setIsManifestModalOpen(false);
    showToast(`✓ Successfully dispatched ${samplesToTransfer.length} samples to the Lab queue.`);
  };

  const renderSampleTable = (filterType: string) => {
    const categorySamples = allSamples.filter(s => s.supplierType === filterType && s.status === SampleStatus.IN_COLLECTION);
    
    // Group category samples by Entry Point
    const activePointNames = Array.from(new Set([
      ...entryPoints.map(ep => ep.name),
      ...categorySamples.map(s => s.entryPoint).filter(Boolean)
    ]));

    const pointGroups = activePointNames.map(ptName => {
      const epObj = entryPoints.find(e => e.name === ptName);
      const samplesInPoint = categorySamples.filter(s => s.entryPoint === ptName);
      return {
        name: ptName,
        epObj,
        samples: samplesInPoint,
        selectedCount: samplesInPoint.filter(s => selectedIds.has(s.id)).length,
        isAllSelected: samplesInPoint.length > 0 && samplesInPoint.every(s => selectedIds.has(s.id)),
      };
    });

    const displayedGroups = pointGroups.filter(g => {
      if (queuePointFilter !== 'ALL') {
        return g.name === queuePointFilter;
      }
      return g.samples.length > 0;
    });

    const displayedSamples = queuePointFilter === 'ALL'
      ? categorySamples
      : categorySamples.filter(s => s.entryPoint === queuePointFilter);

    const isAllDisplayedSelected = displayedSamples.length > 0 && displayedSamples.every(s => selectedIds.has(s.id));

    const handleSelectPointInQueue = (groupSamples: Sample[]) => {
      const allSelected = groupSamples.length > 0 && groupSamples.every(s => selectedIds.has(s.id));
      setSelectedIds(prev => {
        const next = new Set(prev);
        if (allSelected) {
          groupSamples.forEach(s => next.delete(s.id));
        } else {
          groupSamples.forEach(s => next.add(s.id));
        }
        return next;
      });
    };

    const handleTransferPointDirectly = (ptName: string, groupSamples: Sample[]) => {
      if (groupSamples.length === 0) {
        showToast(`No samples in ${ptName} to transfer.`);
        return;
      }
      const selectedInGroup = groupSamples.filter(s => selectedIds.has(s.id));
      const toTransfer = selectedInGroup.length > 0 ? selectedInGroup : groupSamples;
      setIsReprintMode(false);
      setManifestSamples(toTransfer);
      setIsManifestModalOpen(true);
    };

    const handlePrintPointDirectly = (ptName: string, groupSamples: Sample[]) => {
      const selectedInGroup = groupSamples.filter(s => selectedIds.has(s.id));
      const toPrint = selectedInGroup.length > 0 ? selectedInGroup : groupSamples;
      if (toPrint.length === 0) {
        showToast(`No samples to print for ${ptName}.`);
        return;
      }
      printA4Manifest(toPrint, a4LayoutMode);
    };

    const handleGoToTransferListForPoint = (ptName: string) => {
      setTransferEntryPointFilter(ptName);
      setActiveSubTab('TRANSFER_LAB');
    };

    return (
      <div className="space-y-4">
        {/* Entry Point Filter Bar for Collections */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-2xl bg-white/[0.03] border border-white/5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1 flex-shrink-0 mr-1">
              <span>📍 Entry Point:</span>
            </span>
            <button
              type="button"
              onClick={() => setQueuePointFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap flex items-center space-x-1.5 ${
                queuePointFilter === 'ALL'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                  : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 border border-white/5'
              }`}
            >
              <span>All Points</span>
              <span className={`text-[9px] px-1.5 py-0.5 rounded-full ${queuePointFilter === 'ALL' ? 'bg-indigo-500/50 text-white' : 'bg-black/30 text-slate-400'}`}>
                {categorySamples.length}
              </span>
            </button>
            {activePointNames.map(ptName => {
              const count = categorySamples.filter(s => s.entryPoint === ptName).length;
              const isSelected = queuePointFilter === ptName;
              const epObj = entryPoints.find(e => e.name === ptName);
              return (
                <button
                  key={ptName}
                  type="button"
                  onClick={() => setQueuePointFilter(ptName)}
                  className={`px-3 py-1.5 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap flex items-center space-x-1.5 ${
                    isSelected
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                      : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 border border-white/5'
                  }`}
                >
                  <span>{ptName}</span>
                  {epObj?.code && (
                    <span className="text-[9px] font-mono text-indigo-300 opacity-80">
                      [{epObj.code}]
                    </span>
                  )}
                  <span className={`text-[9px] px-1.5 py-0.5 rounded-full ${isSelected ? 'bg-indigo-500/50 text-white' : 'bg-black/30 text-slate-400'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center space-x-2 flex-shrink-0">
            <button 
              type="button"
              onClick={() => {
                setSelectedIds(prev => {
                  const next = new Set(prev);
                  if (isAllDisplayedSelected) {
                    displayedSamples.forEach(s => next.delete(s.id));
                  } else {
                    displayedSamples.forEach(s => next.add(s.id));
                  }
                  return next;
                });
              }}
              className="text-[10px] font-bold text-indigo-300 uppercase tracking-wider hover:text-white transition-colors bg-white/5 px-2.5 py-1.5 rounded-lg border border-white/5 cursor-pointer"
            >
              {isAllDisplayedSelected ? 'Deselect View' : `Select All View (${displayedSamples.length})`}
            </button>

            {selectedIds.size > 0 && (
              <div className="flex items-center space-x-1.5">
                <button 
                  onClick={() => {
                    const sel = allSamples.filter(s => selectedIds.has(s.id));
                    printA4Manifest(sel, a4LayoutMode);
                  }}
                  className="bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-400/30 px-2.5 py-1.5 rounded-lg text-indigo-300 text-[10px] font-bold uppercase tracking-widest transition-all flex items-center space-x-1 cursor-pointer"
                  title="Quick Print A4 Transfer Manifest for Selected"
                >
                  <ICONS.Printer className="w-3 h-3" />
                  <span>A4 Sheet</span>
                </button>
                <button 
                  onClick={handleBatchTransfer}
                  className="bg-emerald-600 px-3 py-1.5 rounded-lg text-white text-[10px] font-bold uppercase tracking-widest shadow-lg shadow-emerald-600/20 hover:bg-emerald-500 transition-all flex items-center space-x-1 cursor-pointer"
                >
                  <ICONS.Send className="w-3 h-3" />
                  <span>Transfer ({selectedIds.size})</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Separated Entry Point Queue Cards */}
        {displayedGroups.length === 0 ? (
          <div className="py-12 text-center text-slate-500 italic text-xs">
            {categorySamples.length === 0 
              ? "No active collections in this category awaiting transfer to Lab."
              : `No active collections recorded for ${queuePointFilter}.`}
          </div>
        ) : (
          <div className="space-y-4">
            {displayedGroups.map(group => (
              <div key={group.name} className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
                {/* Point Header Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/5">
                  <div className="flex items-center space-x-2.5">
                    <span className="text-sm font-bold text-white flex items-center space-x-1.5">
                      <span>📍 {group.name}</span>
                      {group.epObj?.code && (
                        <span className="text-[10px] font-mono text-indigo-300 bg-indigo-500/15 px-2 py-0.5 rounded border border-indigo-500/30 font-bold">
                          {group.epObj.code}
                        </span>
                      )}
                    </span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      {group.samples.length} in collection
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSelectPointInQueue(group.samples)}
                      className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 transition-colors cursor-pointer"
                    >
                      {group.isAllSelected ? 'Deselect Point' : `Select Point (${group.selectedCount}/${group.samples.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePrintPointDirectly(group.name, group.samples)}
                      className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-400/30 text-indigo-200 transition-all flex items-center space-x-1 cursor-pointer"
                      title={`Print A4 manifest for ${group.name}`}
                    >
                      <ICONS.Printer className="w-3 h-3" />
                      <span>Print Point A4</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTransferPointDirectly(group.name, group.samples)}
                      className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white transition-all flex items-center space-x-1 shadow-lg shadow-emerald-600/20 cursor-pointer"
                      title={`Transfer all ${group.samples.length} samples in ${group.name} to lab`}
                    >
                      <ICONS.Send className="w-3 h-3" />
                      <span>Transfer Point to Lab ({group.samples.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGoToTransferListForPoint(group.name)}
                      className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 transition-all cursor-pointer"
                      title={`Open separate Transfer to Lab list for ${group.name}`}
                    >
                      <span>Transfer List →</span>
                    </button>
                  </div>
                </div>

                {/* Table for this specific Entry Point */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="text-[10px] text-slate-500 border-b border-white/5 uppercase font-bold tracking-wider">
                        <th className="px-3 py-3 w-10">
                          <button
                            type="button"
                            onClick={() => handleSelectPointInQueue(group.samples)}
                            className="p-1 hover:text-white transition-colors"
                          >
                            <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${
                              group.isAllSelected ? 'bg-indigo-500 border-indigo-400' : 'border-white/20 bg-white/5'
                            }`}>
                              {group.isAllSelected && <ICONS.Check className="w-3 h-3 text-white" />}
                            </div>
                          </button>
                        </th>
                        <th className="px-3 py-3 w-12 text-slate-500 font-mono text-center">#</th>
                        <th className="px-3 py-3">Sample ID Code</th>
                        <th className="px-3 py-3">Supplier</th>
                        <th className="px-3 py-3">Quantity</th>
                        <th className="px-3 py-3">Collection Date</th>
                        {currentUser?.role === UserRole.SUPER_ADMIN && (
                          <th className="px-3 py-3 text-right">Super Admin</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {group.samples.map((s, idx) => {
                        const isSelected = selectedIds.has(s.id);
                        return (
                          <tr 
                            key={s.id} 
                            onClick={() => toggleSelect(s.id)}
                            className={`text-sm hover:bg-white/5 transition-colors cursor-pointer group ${isSelected ? 'bg-indigo-500/10' : ''}`}
                          >
                            <td className="px-3 py-3">
                              <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${
                                isSelected ? 'bg-indigo-500 border-indigo-400' : 'border-white/20 bg-white/5'
                              }`}>
                                {isSelected && <ICONS.Check className="w-3 h-3 text-white" />}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-xs text-slate-500 font-mono text-center">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-3">
                              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 font-mono font-bold text-indigo-300 text-xs tracking-wider shadow-sm">
                                {s.code}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-white font-medium">{s.supplierName}</td>
                            <td className="px-3 py-3 text-slate-400">{s.barrels} Barrels</td>
                            <td className="px-3 py-3 text-slate-400 text-xs font-mono">{s.sampleDate || '---'}</td>
                            {currentUser?.role === UserRole.SUPER_ADMIN && (
                              <td className="px-3 py-3 text-right" onClick={e => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => setEditingSample(s)}
                                  className="px-2.5 py-1 text-xs font-bold text-amber-300 hover:text-white bg-amber-500/20 hover:bg-amber-500/40 border border-amber-500/30 rounded-lg transition-all inline-flex items-center space-x-1 cursor-pointer"
                                  title="Super Admin: Edit all details of this sample"
                                >
                                  <ICONS.Edit className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const isSuperAdmin = currentUser?.role === UserRole.SUPER_ADMIN;
  const isAdmin = isSuperAdmin || currentUser?.role === UserRole.ADMIN;

  return (
    <div className="space-y-6 relative">
      {/* Quick Add Overlay */}
      {quickAddType && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
           <div className="w-full max-w-sm glass rounded-3xl p-8 border border-white/10 shadow-2xl space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-white uppercase tracking-wider">Quick Register: {quickAddType}</h3>
                <button onClick={() => setQuickAddType(null)} className="text-slate-500 hover:text-white transition-colors">
                  <ICONS.Trash className="w-5 h-5" />
                </button>
              </div>
              
              <div className="space-y-4">
                 <input 
                  autoFocus
                  placeholder={quickAddType === 'EP' ? 'Point Name' : 'Full Name'} 
                  value={quickAddData.name} 
                  onChange={e => setQuickAddData({...quickAddData, name: e.target.value})}
                  className="w-full bg-slate-900/80 border border-white/10 rounded-xl px-4 py-3 text-white focus:border-indigo-500 outline-none" 
                 />
                 
                 {quickAddType === 'EP' ? (
                   <input 
                    placeholder="Short Code (e.g. WH)" 
                    maxLength={3}
                    value={quickAddData.code} 
                    onChange={e => setQuickAddData({...quickAddData, code: e.target.value})}
                    className="w-full bg-slate-900/80 border border-white/10 rounded-xl px-4 py-3 text-white font-mono uppercase focus:border-indigo-500 outline-none" 
                   />
                 ) : (
                   <input 
                    placeholder="Mobile Number" 
                    value={quickAddData.mobile} 
                    onChange={e => setQuickAddData({...quickAddData, mobile: e.target.value})}
                    className="w-full bg-slate-900/80 border border-white/10 rounded-xl px-4 py-3 text-white focus:border-indigo-500 outline-none" 
                   />
                 )}
                 
                 <button 
                  onClick={handleQuickAdd}
                  className="w-full bg-indigo-600 py-3 rounded-xl text-white font-bold text-xs uppercase tracking-[0.2em] shadow-lg shadow-indigo-600/30 hover:bg-indigo-500 transition-all"
                 >
                   Confirm Registration
                 </button>
              </div>
           </div>
        </div>
      )}

      {/* Dynamic Sub-Navigation */}
      <div className="flex items-center space-x-2 bg-white/5 p-1 rounded-2xl w-fit border border-white/5 overflow-x-auto max-w-full">
        {[
          { id: 'SAMPLE_RPS', label: 'RPS Entry', roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.DATA_ENTRY] },
          { id: 'SAMPLE_SUB', label: 'Sub-Supplier Entry', roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.DATA_ENTRY] },
          { id: 'SAMPLE_IND', label: 'Individual Entry', roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.DATA_ENTRY] },
          { id: 'TRANSFER_LAB', label: 'Transfer to Lab List', roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.DATA_ENTRY] },
          { id: 'RPS', label: 'RPS Mgmt', roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN] },
          { id: 'SUB_SUPPLIER', label: 'Sub Mgmt', roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN] },
          { id: 'INDIVIDUAL', label: 'Ind Mgmt', roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN] },
          { id: 'ENTRY_POINT', label: 'Points', roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN] }
        ].filter(tab => tab.roles.includes(currentUser?.role || UserRole.DATA_ENTRY)).map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveSubTab(tab.id as any)}
            className={`px-5 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all whitespace-nowrap ${
              activeSubTab === tab.id ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20' : 'text-slate-500 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Category: RPS Sample Entry */}
      {activeSubTab === 'SAMPLE_RPS' && (
        <div className="grid lg:grid-cols-3 gap-6 animate-in slide-in-from-bottom-4 duration-500">
          <GlassCard title="RPS Sample Entry" subtitle="Company level tracking">
            <div className="space-y-4">
               <div className="space-y-1">
                 <div className="flex justify-between items-center mb-1">
                    <label className="text-[10px] text-slate-500 uppercase font-bold ml-1">Select Company (Type to Search)</label>
                    <button onClick={() => setQuickAddType('RPS')} className="text-indigo-400 hover:text-white transition-colors"><ICONS.Plus className="w-3.5 h-3.5"/></button>
                 </div>
                 <SearchableSelect 
                   value={sampRpsForm.supplierId} 
                   onChange={id => setSampRpsForm({...sampRpsForm, supplierId: id})}
                   options={rpsList.map(r => ({ id: r.id, name: r.name, subtitle: r.mobile ? `📞 ${r.mobile}` : undefined }))}
                   placeholder="Type company name (e.g. Y, E)..."
                 />
               </div>
               <div className="space-y-1">
                 <div className="flex justify-between items-center mb-1">
                    <label className="text-[10px] text-slate-500 uppercase font-bold ml-1">Entry Point (Type to Search)</label>
                    {(!currentUser?.assignedEntryPointId) && (
                      <button onClick={() => setQuickAddType('EP')} className="text-indigo-400 hover:text-white transition-colors"><ICONS.Plus className="w-3.5 h-3.5"/></button>
                    )}
                 </div>
                 <SearchableSelect 
                   disabled={!!currentUser?.assignedEntryPointId}
                   value={sampRpsForm.epId} 
                   onChange={id => setSampRpsForm({...sampRpsForm, epId: id})} 
                   options={entryPoints.map(e => ({ id: e.id, name: e.name, code: e.code }))}
                   placeholder="Type point name or code..."
                 />
               </div>
               <div className="space-y-1">
                 <div className="flex justify-between items-center mb-1">
                    <label className="text-[10px] text-slate-400 uppercase font-bold ml-1 flex items-center space-x-1.5">
                      <span>Sample ID Code</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-mono font-bold">
                        AUTO CODE
                      </span>
                    </label>
                    <span className="text-[9px] text-slate-500 font-mono">Auto Generated</span>
                 </div>
                 <div className="w-full bg-slate-900/80 border border-emerald-500/30 rounded-xl px-4 py-2.5 flex items-center justify-between">
                   <span className="font-mono font-bold text-emerald-400 text-sm tracking-wider">
                     {sampRpsForm.epId ? getPreviewCode(sampRpsForm.epId, 'R') : 'Select Point to generate code'}
                   </span>
                   <span className="text-[9px] text-emerald-400/80 uppercase font-bold tracking-wider bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                     Auto Code
                   </span>
                 </div>
               </div>
               <div className="grid grid-cols-2 gap-4">
                 <div className="space-y-1">
                   <label className="text-[10px] text-slate-500 uppercase font-bold ml-1">Sample Date</label>
                   <input type="date" value={sampRpsForm.date} onChange={e => setSampRpsForm({...sampRpsForm, date: e.target.value})} className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-2 text-white focus:border-indigo-500 outline-none" />
                 </div>
                 <div className="space-y-1">
                   <label className="text-[10px] text-slate-500 uppercase font-bold ml-1">Lifting Date</label>
                   <input type="date" value={sampRpsForm.lifting} onChange={e => setSampRpsForm({...sampRpsForm, lifting: e.target.value})} className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-2 text-white focus:border-indigo-500 outline-none" />
                 </div>
               </div>
               <div className="grid grid-cols-2 gap-4">
                 <div className="space-y-1">
                   <label className="text-[10px] text-slate-500 uppercase font-bold ml-1">Barrels</label>
                   <input type="number" min="1" value={sampRpsForm.barrels} onChange={e => setSampRpsForm({...sampRpsForm, barrels: parseInt(e.target.value)})} className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-2 text-white focus:border-indigo-500 outline-none" />
                 </div>
                 <div className="pt-5">
                   <button onClick={() => handleCreateSample('RPS')} className="w-full bg-indigo-600 py-2.5 rounded-xl text-white font-bold text-[10px] uppercase shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 transition-all">Record Entry</button>
                 </div>
               </div>
            </div>
          </GlassCard>
          <div className="lg:col-span-2">
            <GlassCard title="Active RPS Collections" subtitle="Live company collection queue awaiting transfer to Lab">
               {renderSampleTable('RPS')}
            </GlassCard>
          </div>
        </div>
      )}

      {/* Category: Sub-Supplier Sample Entry */}
      {activeSubTab === 'SAMPLE_SUB' && (
        <div className="grid lg:grid-cols-3 gap-6 animate-in slide-in-from-bottom-4 duration-500">
          <GlassCard title="Sub-Supplier Entry" subtitle="Linked individual tracking">
            <div className="space-y-4">
               <div className="space-y-1">
                 <div className="flex justify-between items-center mb-1">
                    <label className="text-[10px] text-slate-500 uppercase font-bold ml-1">Company (Type to Search)</label>
                    <button onClick={() => setQuickAddType('RPS')} className="text-indigo-400 hover:text-white transition-colors"><ICONS.Plus className="w-3.5 h-3.5"/></button>
                 </div>
                 <SearchableSelect 
                   value={sampSubForm.rpsId} 
                   onChange={id => setSampSubForm({...sampSubForm, rpsId: id, subId: ''})} 
                   options={rpsList.map(r => ({ id: r.id, name: r.name, subtitle: r.mobile ? `📞 ${r.mobile}` : undefined }))}
                   placeholder="Type company name (e.g. Y, E)..."
                 />
               </div>
               <div className="space-y-1">
                 <div className="flex justify-between items-center mb-1">
                    <label className="text-[10px] text-slate-500 uppercase font-bold ml-1">Sub-Supplier / Individual (Type to Search)</label>
                    <button onClick={() => setQuickAddType('SUB')} className="text-indigo-400 hover:text-white transition-colors"><ICONS.Plus className="w-3.5 h-3.5"/></button>
                 </div>
                 <SearchableSelect 
                   value={sampSubForm.subId} 
                   onChange={id => setSampSubForm({...sampSubForm, subId: id})} 
                   options={subSuppliers.filter(s => !sampSubForm.rpsId || s.rpsId === sampSubForm.rpsId).map(s => ({ id: s.id, name: s.name, subtitle: s.mobile ? `📞 ${s.mobile}` : undefined }))}
                   placeholder={sampSubForm.rpsId ? "Type sub-supplier name..." : "Select company first or type to search..."}
                 />
               </div>
               <div className="space-y-1">
                 <div className="flex justify-between items-center mb-1">
                    <label className="text-[10px] text-slate-500 uppercase font-bold ml-1">Entry Point (Type to Search)</label>
                    {(!currentUser?.assignedEntryPointId) && (
                      <button onClick={() => setQuickAddType('EP')} className="text-indigo-400 hover:text-white transition-colors"><ICONS.Plus className="w-3.5 h-3.5"/></button>
                    )}
                 </div>
                 <SearchableSelect 
                   disabled={!!currentUser?.assignedEntryPointId}
                   value={sampSubForm.epId} 
                   onChange={id => setSampSubForm({...sampSubForm, epId: id})} 
                   options={entryPoints.map(e => ({ id: e.id, name: e.name, code: e.code }))}
                   placeholder="Type point name or code..."
                 />
               </div>
               <div className="space-y-1">
                 <div className="flex justify-between items-center mb-1">
                    <label className="text-[10px] text-slate-400 uppercase font-bold ml-1 flex items-center space-x-1.5">
                      <span>Sample ID Code</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-mono font-bold">
                        AUTO CODE
                      </span>
                    </label>
                    <span className="text-[9px] text-slate-500 font-mono">Auto Generated</span>
                 </div>
                 <div className="w-full bg-slate-900/80 border border-emerald-500/30 rounded-xl px-4 py-2.5 flex items-center justify-between">
                   <span className="font-mono font-bold text-emerald-400 text-sm tracking-wider">
                     {sampSubForm.epId ? getPreviewCode(sampSubForm.epId, 'S') : 'Select Point to generate code'}
                   </span>
                   <span className="text-[9px] text-emerald-400/80 uppercase font-bold tracking-wider bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                     Auto Code
                   </span>
                 </div>
               </div>
               <div className="grid grid-cols-2 gap-4">
                 <div className="space-y-1">
                   <label className="text-[10px] text-slate-500 uppercase font-bold ml-1">Sample Date</label>
                   <input type="date" value={sampSubForm.date} onChange={e => setSampSubForm({...sampSubForm, date: e.target.value})} className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-2 text-white focus:border-indigo-500 outline-none" />
                 </div>
                 <div className="space-y-1">
                   <label className="text-[10px] text-slate-500 uppercase font-bold ml-1">Lifting Date</label>
                   <input type="date" value={sampSubForm.lifting} onChange={e => setSampSubForm({...sampSubForm, lifting: e.target.value})} className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-2 text-white focus:border-indigo-500 outline-none" />
                 </div>
               </div>
               <div className="grid grid-cols-2 gap-4">
                 <div className="space-y-1">
                   <label className="text-[10px] text-slate-500 uppercase font-bold ml-1">Barrels</label>
                   <input type="number" min="1" value={sampSubForm.barrels} onChange={e => setSampSubForm({...sampSubForm, barrels: parseInt(e.target.value)})} className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-2 text-white focus:border-indigo-500 outline-none" />
                 </div>
                 <div className="pt-5">
                   <button onClick={() => handleCreateSample('SUB')} className="w-full bg-indigo-600 py-2.5 rounded-xl text-white font-bold text-[10px] uppercase shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 transition-all">Record Sub Entry</button>
                 </div>
               </div>
            </div>
          </GlassCard>
          <div className="lg:col-span-2">
            <GlassCard title="Sub-Supplier Queue" subtitle="Active sub-supplier collection queue awaiting transfer to Lab">
               {renderSampleTable('RPS_INDIVIDUAL')}
            </GlassCard>
          </div>
        </div>
      )}

      {/* Category: Individual Sample Entry */}
      {activeSubTab === 'SAMPLE_IND' && (
        <div className="grid lg:grid-cols-3 gap-6 animate-in slide-in-from-bottom-4 duration-500">
          <GlassCard title="Individual Entry" subtitle="Direct independent tracking">
            <div className="space-y-4">
               <div className="space-y-1">
                 <div className="flex justify-between items-center mb-1">
                    <label className="text-[10px] text-slate-500 uppercase font-bold ml-1">Select Person (Type to Search)</label>
                    <button onClick={() => setQuickAddType('IND')} className="text-indigo-400 hover:text-white transition-colors"><ICONS.Plus className="w-3.5 h-3.5"/></button>
                 </div>
                 <SearchableSelect 
                   value={sampIndForm.indId} 
                   onChange={id => setSampIndForm({...sampIndForm, indId: id})} 
                   options={individuals.map(i => ({ id: i.id, name: i.name, subtitle: i.mobile ? `📞 ${i.mobile}` : undefined }))}
                   placeholder="Type person name (e.g. Y, E)..."
                 />
               </div>
               <div className="space-y-1">
                 <div className="flex justify-between items-center mb-1">
                    <label className="text-[10px] text-slate-500 uppercase font-bold ml-1">Entry Point (Type to Search)</label>
                    {(!currentUser?.assignedEntryPointId) && (
                      <button onClick={() => setQuickAddType('EP')} className="text-indigo-400 hover:text-white transition-colors"><ICONS.Plus className="w-3.5 h-3.5"/></button>
                    )}
                 </div>
                 <SearchableSelect 
                   disabled={!!currentUser?.assignedEntryPointId}
                   value={sampIndForm.epId} 
                   onChange={id => setSampIndForm({...sampIndForm, epId: id})} 
                   options={entryPoints.map(e => ({ id: e.id, name: e.name, code: e.code }))}
                   placeholder="Type point name or code..."
                 />
               </div>
               <div className="space-y-1">
                 <div className="flex justify-between items-center mb-1">
                    <label className="text-[10px] text-slate-400 uppercase font-bold ml-1 flex items-center space-x-1.5">
                      <span>Sample ID Code</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-mono font-bold">
                        AUTO CODE
                      </span>
                    </label>
                    <span className="text-[9px] text-slate-500 font-mono">Auto Generated</span>
                 </div>
                 <div className="w-full bg-slate-900/80 border border-emerald-500/30 rounded-xl px-4 py-2.5 flex items-center justify-between">
                   <span className="font-mono font-bold text-emerald-400 text-sm tracking-wider">
                     {sampIndForm.epId ? getPreviewCode(sampIndForm.epId, 'I') : 'Select Point to generate code'}
                   </span>
                   <span className="text-[9px] text-emerald-400/80 uppercase font-bold tracking-wider bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                     Auto Code
                   </span>
                 </div>
               </div>
               <div className="grid grid-cols-2 gap-4">
                 <div className="space-y-1">
                   <label className="text-[10px] text-slate-500 uppercase font-bold ml-1">Sample Date</label>
                   <input type="date" value={sampIndForm.date} onChange={e => setSampIndForm({...sampIndForm, date: e.target.value})} className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-2 text-white focus:border-indigo-500 outline-none" />
                 </div>
                 <div className="space-y-1">
                   <label className="text-[10px] text-slate-500 uppercase font-bold ml-1">Lifting Date</label>
                   <input type="date" value={sampIndForm.lifting} onChange={e => setSampIndForm({...sampIndForm, lifting: e.target.value})} className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-2 text-white focus:border-indigo-500 outline-none" />
                 </div>
               </div>
               <div className="grid grid-cols-2 gap-4">
                 <div className="space-y-1">
                   <label className="text-[10px] text-slate-500 uppercase font-bold ml-1">Barrels</label>
                   <input type="number" min="1" value={sampIndForm.barrels} onChange={e => setSampIndForm({...sampIndForm, barrels: parseInt(e.target.value)})} className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-2 text-white focus:border-indigo-500 outline-none" />
                 </div>
                 <div className="pt-5">
                   <button onClick={() => handleCreateSample('IND')} className="w-full bg-indigo-600 py-2.5 rounded-xl text-white font-bold text-[10px] uppercase shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 transition-all">Record Individual Entry</button>
                 </div>
               </div>
            </div>
          </GlassCard>
          <div className="lg:col-span-2">
            <GlassCard title="Individual In-Collection" subtitle="Active individual collection queue awaiting transfer to Lab">
               {renderSampleTable('INDIVIDUAL')}
            </GlassCard>
          </div>
        </div>
      )}

      {/* Category: Transfer to Lab List (A4 Sheet Format & Row Base Display) */}
      {/* Category: Transfer to Lab List (A4 Sheet Format & Row Base Display - 3 Entries Per Row) */}
      {activeSubTab === 'TRANSFER_LAB' && (() => {
        const poolSamples = allSamples.filter(s => {
          if (transferStatusFilter === 'PENDING') return s.status === SampleStatus.IN_COLLECTION;
          if (transferStatusFilter === 'DISPATCHED') return s.status === SampleStatus.LAB_ENTRY || s.status === SampleStatus.RESULT_READY;
          return true;
        });

        const filteredPending = poolSamples.filter(s => {
          if (transferEntryPointFilter !== 'ALL' && s.entryPoint !== transferEntryPointFilter) return false;
          if (transferSearchCode.trim()) {
            const q = transferSearchCode.trim().toLowerCase();
            return s.code && s.code.toLowerCase().includes(q);
          }
          return true;
        }).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

        // Entry Point Groups computation
        const allKnownPointNames = Array.from(new Set([
          ...entryPoints.map(ep => ep.name),
          ...poolSamples.map(s => s.entryPoint).filter(Boolean)
        ]));

        const groupedByEntryPoint = allKnownPointNames.map(epName => {
          const epObj = entryPoints.find(ep => ep.name === epName);
          const samplesInPoint = poolSamples.filter(s => {
            if (s.entryPoint !== epName) return false;
            if (transferSearchCode.trim()) {
              const q = transferSearchCode.trim().toLowerCase();
              return s.code && s.code.toLowerCase().includes(q);
            }
            return true;
          }).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

          return {
            name: epName,
            epObj,
            samples: samplesInPoint,
            pendingCount: samplesInPoint.filter(s => s.status === SampleStatus.IN_COLLECTION).length,
            dispatchedCount: samplesInPoint.filter(s => s.status === SampleStatus.LAB_ENTRY || s.status === SampleStatus.RESULT_READY).length,
          };
        }).filter(g => {
          if (transferEntryPointFilter !== 'ALL') {
            return g.name === transferEntryPointFilter;
          }
          return g.samples.length > 0;
        });

        const handleTransferForPoint = (epName: string, samples: Sample[]) => {
          const queued = samples.filter(s => s.status === SampleStatus.IN_COLLECTION);
          if (queued.length === 0) {
            showToast(`No pending samples in ${epName} to transfer.`);
            return;
          }
          const selectedInGroup = queued.filter(s => selectedIds.has(s.id));
          const toTransfer = selectedInGroup.length > 0 ? selectedInGroup : queued;
          setIsReprintMode(false);
          setManifestSamples(toTransfer);
          setIsManifestModalOpen(true);
        };

        const handlePrintForPoint = (epName: string, samples: Sample[]) => {
          const selectedInGroup = samples.filter(s => selectedIds.has(s.id));
          const toPrint = selectedInGroup.length > 0 ? selectedInGroup : samples;
          if (toPrint.length === 0) {
            showToast(`No samples to print in ${epName}.`);
            return;
          }
          setIsReprintMode(false);
          setManifestSamples(toPrint);
          setIsManifestModalOpen(true);
        };

        const toggleSelectGroup = (samples: Sample[]) => {
          const allInGroupSelected = samples.length > 0 && samples.every(s => selectedIds.has(s.id));
          setSelectedIds(prev => {
            const next = new Set(prev);
            if (allInGroupSelected) {
              samples.forEach(s => next.delete(s.id));
            } else {
              samples.forEach(s => next.add(s.id));
            }
            return next;
          });
        };

        const isAllSelected = filteredPending.length > 0 && filteredPending.every(s => selectedIds.has(s.id));
        const selectedPendingCount = filteredPending.filter(s => selectedIds.has(s.id)).length;

        const toggleSelectAllFiltered = () => {
          if (isAllSelected) {
            setSelectedIds(prev => {
              const next = new Set(prev);
              filteredPending.forEach(s => next.delete(s.id));
              return next;
            });
          } else {
            setSelectedIds(prev => {
              const next = new Set(prev);
              filteredPending.forEach(s => next.add(s.id));
              return next;
            });
          }
        };

        const handleTransferSelected = () => {
          const selectedSamples = filteredPending.filter(s => selectedIds.has(s.id) && s.status === SampleStatus.IN_COLLECTION);
          if (selectedSamples.length === 0) {
            showToast(transferEntryPointFilter !== 'ALL'
              ? `Please select samples in ${transferEntryPointFilter} queue to transfer to lab.`
              : 'Please select samples in collection queue to transfer to lab.');
            return;
          }
          setIsReprintMode(false);
          setManifestSamples(selectedSamples);
          setIsManifestModalOpen(true);
        };

        const handleTransferAllCurrentPoint = () => {
          const queued = filteredPending.filter(s => s.status === SampleStatus.IN_COLLECTION);
          if (queued.length === 0) {
            showToast(`No pending samples in ${transferEntryPointFilter} queue to transfer.`);
            return;
          }
          setIsReprintMode(false);
          setManifestSamples(queued);
          setIsManifestModalOpen(true);
        };

        const handlePreviewFilteredA4 = () => {
          const toPreview = selectedPendingCount > 0 
            ? filteredPending.filter(s => selectedIds.has(s.id))
            : filteredPending;
          if (toPreview.length === 0) {
            showToast('No samples available to preview or print.');
            return;
          }
          setIsReprintMode(false);
          setManifestSamples(toPreview);
          setIsManifestModalOpen(true);
        };

        const handleReprintTransferList = () => {
          const toReprint = selectedPendingCount > 0
            ? filteredPending.filter(s => selectedIds.has(s.id))
            : filteredPending;
          if (toReprint.length === 0) {
            showToast('No samples found to reprint transfer list.');
            return;
          }
          setIsReprintMode(true);
          setManifestSamples(toReprint);
          setIsManifestModalOpen(true);
        };

        const pendingCount = allSamples.filter(s => s.status === SampleStatus.IN_COLLECTION).length;
        const dispatchedCount = allSamples.filter(s => s.status === SampleStatus.LAB_ENTRY || s.status === SampleStatus.RESULT_READY).length;

        return (
          <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
            {/* Header & Stats Banner */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <GlassCard className="p-5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                  Total Number of Samples
                </span>
                <div className="flex items-baseline space-x-2">
                  <p className="text-3xl font-bold text-indigo-400 font-mono">
                    {filteredPending.length}
                  </p>
                  <span className="text-xs text-slate-400">
                    {transferStatusFilter === 'PENDING' ? 'Queued' : transferStatusFilter === 'DISPATCHED' ? 'Dispatched' : 'Total'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-2">
                  {transferStatusFilter === 'PENDING' 
                    ? 'Active samples waiting for laboratory transfer' 
                    : transferStatusFilter === 'DISPATCHED' 
                    ? 'Transferred batches available for re-verification & reprinting'
                    : 'Comprehensive collection and transfer records'}
                </p>
              </GlassCard>

              <GlassCard className="p-5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                  Selected Samples
                </span>
                <div className="flex items-baseline space-x-2">
                  <p className="text-3xl font-bold text-emerald-400 font-mono">
                    {selectedPendingCount}
                  </p>
                  <span className="text-xs text-slate-400">/ {filteredPending.length} Samples</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-2">
                  Target samples for dispatch transfer or manifest reprinting
                </p>
              </GlassCard>

              <GlassCard className="p-5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                  Entry Point Wise Transfer
                </span>
                <p className="text-xs text-slate-300 font-medium">
                  {transferEntryPointFilter === 'ALL' ? 'All Entry Points' : `Hub: ${transferEntryPointFilter}`} • 3 Entries / Row
                </p>
                <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                  ✓ Samples organized by Entry Point with dedicated manifest generation, point selection, and 3 entries per row laboratory format.
                </p>
              </GlassCard>
            </div>

            {/* Filter & Action Bar */}
            <GlassCard className="p-4 space-y-4">
              <div className="flex flex-col lg:flex-row gap-4 items-stretch lg:items-center justify-between">
                {/* Status Tabs: Pending vs Dispatched History vs All */}
                <div className="flex items-center space-x-1.5 bg-white/5 border border-white/10 rounded-xl p-1 text-xs overflow-x-auto">
                  <button
                    onClick={() => { setTransferStatusFilter('PENDING'); setSelectedIds(new Set()); }}
                    className={`px-3 py-1.5 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                      transferStatusFilter === 'PENDING' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Pending Transfer ({pendingCount})
                  </button>
                  <button
                    onClick={() => { setTransferStatusFilter('DISPATCHED'); setSelectedIds(new Set()); }}
                    className={`px-3 py-1.5 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                      transferStatusFilter === 'DISPATCHED' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Dispatched History ({dispatchedCount})
                  </button>
                  <button
                    onClick={() => { setTransferStatusFilter('ALL'); setSelectedIds(new Set()); }}
                    className={`px-3 py-1.5 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                      transferStatusFilter === 'ALL' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    All Batches ({allSamples.length})
                  </button>
                </div>

                {/* Search by Sample ID Code */}
                <div className="flex items-center gap-3">
                  <div className="relative w-full sm:w-64">
                    <ICONS.Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-3" />
                    <input 
                      type="text" 
                      placeholder="Search Sample ID Code..." 
                      value={transferSearchCode}
                      onChange={e => setTransferSearchCode(e.target.value)}
                      className="w-full bg-slate-900/60 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono"
                    />
                  </div>

                  {transferSearchCode && (
                    <button 
                      onClick={() => setTransferSearchCode('')}
                      className="text-xs text-slate-400 hover:text-white px-2 py-1 rounded-lg hover:bg-white/5 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Entry Point Wise Filter Bar */}
              <div className="pt-3 border-t border-white/5 flex flex-col sm:flex-row sm:items-center gap-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 flex-shrink-0">
                  <span>📍 Entry Point:</span>
                </span>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
                  <button
                    onClick={() => setTransferEntryPointFilter('ALL')}
                    className={`px-3 py-1.5 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap flex items-center space-x-1.5 ${
                      transferEntryPointFilter === 'ALL'
                        ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                        : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 border border-white/5'
                    }`}
                  >
                    <span>All Entry Points</span>
                    <span className={`text-[9px] px-1.5 py-0.5 rounded-full ${transferEntryPointFilter === 'ALL' ? 'bg-indigo-500/50 text-white' : 'bg-black/30 text-slate-400'}`}>
                      {poolSamples.length}
                    </span>
                  </button>
                  {allKnownPointNames.map(ptName => {
                    const count = poolSamples.filter(s => s.entryPoint === ptName).length;
                    const isSelected = transferEntryPointFilter === ptName;
                    const epObj = entryPoints.find(e => e.name === ptName);
                    return (
                      <button
                        key={ptName}
                        onClick={() => setTransferEntryPointFilter(ptName)}
                        className={`px-3 py-1.5 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap flex items-center space-x-1.5 ${
                          isSelected
                            ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                            : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 border border-white/5'
                        }`}
                      >
                        <span>{ptName}</span>
                        {epObj?.code && (
                          <span className="text-[9px] font-mono text-indigo-300 opacity-80">
                            [{epObj.code}]
                          </span>
                        )}
                        <span className={`text-[9px] px-1.5 py-0.5 rounded-full ${isSelected ? 'bg-indigo-500/50 text-white' : 'bg-black/30 text-slate-400'}`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/5">
                <div className="flex flex-wrap items-center gap-2">
                  {/* View layout toggle */}
                  <div className="flex items-center bg-white/5 border border-white/10 rounded-xl p-1 text-xs">
                    <button 
                      onClick={() => setTransferViewMode('grouped_ep')}
                      className={`px-3 py-1 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer flex items-center space-x-1 ${
                        transferViewMode === 'grouped_ep' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>📍 Entry Point Wise</span>
                    </button>
                    <button 
                      onClick={() => setTransferViewMode('columns_3')}
                      className={`px-3 py-1 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer ${
                        transferViewMode === 'columns_3' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      3 Entries / Row
                    </button>
                    <button 
                      onClick={() => setTransferViewMode('table')}
                      className={`px-3 py-1 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer ${
                        transferViewMode === 'table' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Row Table
                    </button>
                  </div>

                  {/* Paper size selection */}
                  <div className="flex items-center bg-white/5 border border-white/10 rounded-xl p-1 text-xs">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2">Paper:</span>
                    <button 
                      onClick={() => setManifestPaperSize('a4')}
                      className={`px-2.5 py-1 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer ${
                        manifestPaperSize === 'a4' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      📄 A4 Sheet
                    </button>
                    <button 
                      onClick={() => setManifestPaperSize('half_a4')}
                      className={`px-2.5 py-1 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer ${
                        manifestPaperSize === 'half_a4' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      📝 Half A4 (A5)
                    </button>
                  </div>

                  <button 
                    onClick={toggleSelectAllFiltered}
                    className="px-3 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
                  >
                    {isAllSelected ? 'Deselect All' : `Select All (${filteredPending.length})`}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* ADMIN PERMISSION: Dedicated Reprint Transfer to Lab List button */}
                  {isAdmin && (
                    <button 
                      onClick={handleReprintTransferList}
                      className="px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-bold transition-all flex items-center space-x-1.5 shadow-lg shadow-amber-500/10 cursor-pointer"
                      title="Reprint official lab transfer manifest in A4 or Half-A4 format"
                    >
                      <ICONS.Printer className="w-3.5 h-3.5 text-amber-400" />
                      <span>🖨️ Reprint Transfer to Lab List</span>
                    </button>
                  )}

                  <button 
                    onClick={handlePreviewFilteredA4}
                    className="px-4 py-2 rounded-xl bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-400/30 text-indigo-200 text-xs font-bold transition-all flex items-center space-x-1.5 shadow-lg shadow-indigo-600/10 cursor-pointer"
                    title="Open sheet format view for print"
                  >
                    <ICONS.Printer className="w-3.5 h-3.5" />
                    <span>Print Manifest ({manifestPaperSize === 'a4' ? 'A4' : 'Half A4'})</span>
                  </button>

                  {selectedPendingCount > 0 && transferStatusFilter === 'PENDING' && (
                    <button 
                      onClick={handleTransferSelected}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all flex items-center space-x-1.5 shadow-lg shadow-emerald-600/20 cursor-pointer"
                    >
                      <ICONS.Send className="w-3.5 h-3.5" />
                      <span>Transfer Selected ({selectedPendingCount})</span>
                    </button>
                  )}

                  {transferEntryPointFilter !== 'ALL' && transferStatusFilter === 'PENDING' && filteredPending.filter(s => s.status === SampleStatus.IN_COLLECTION).length > 0 && selectedPendingCount === 0 && (
                    <button 
                      onClick={handleTransferAllCurrentPoint}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all flex items-center space-x-1.5 shadow-lg shadow-emerald-600/20 cursor-pointer"
                      title={`Transfer all queued samples in ${transferEntryPointFilter} to Lab`}
                    >
                      <ICONS.Send className="w-3.5 h-3.5" />
                      <span>Transfer All {transferEntryPointFilter} ({filteredPending.filter(s => s.status === SampleStatus.IN_COLLECTION).length})</span>
                    </button>
                  )}
                </div>
              </div>
            </GlassCard>

            {/* Display Based on View Mode: Entry Point Wise (Default), 3-Entries Grid, or Row Table */}
            {filteredPending.length === 0 ? (
              <GlassCard className="p-12 text-center text-slate-500 italic text-sm">
                {poolSamples.length === 0 
                  ? "No samples found in this transfer category."
                  : "No samples match your search or entry point filter criteria."}
              </GlassCard>
            ) : transferViewMode === 'grouped_ep' ? (
              /* Entry Point Wise Grouped List */
              <div className="space-y-6">
                {groupedByEntryPoint.map(group => {
                  const groupSelectedCount = group.samples.filter(s => selectedIds.has(s.id)).length;
                  const isGroupAllSelected = group.samples.length > 0 && group.samples.every(s => selectedIds.has(s.id));
                  return (
                    <GlassCard 
                      key={group.name}
                      title={`📍 ${group.name}`}
                      subtitle={`Entry Point Code: ${group.epObj?.code || '---'} • Total: ${group.samples.length} Samples (${group.pendingCount} Queued, ${group.dispatchedCount} Dispatched)`}
                      headerRight={
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleSelectGroup(group.samples)}
                            className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 transition-colors cursor-pointer"
                          >
                            {isGroupAllSelected ? 'Deselect Point' : `Select Point (${groupSelectedCount}/${group.samples.length})`}
                          </button>

                          <button
                            type="button"
                            onClick={() => handlePrintForPoint(group.name, group.samples)}
                            className="px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-400/30 text-indigo-200 transition-all flex items-center space-x-1 cursor-pointer"
                            title={`Print manifest for ${group.name}`}
                          >
                            <ICONS.Printer className="w-3 h-3" />
                            <span>Print Point Manifest</span>
                          </button>

                          {group.pendingCount > 0 && (
                            <button
                              type="button"
                              onClick={() => handleTransferForPoint(group.name, group.samples)}
                              className="px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white transition-all flex items-center space-x-1 shadow-lg shadow-emerald-600/20 cursor-pointer"
                              title={`Transfer all queued samples in ${group.name} to lab`}
                            >
                              <ICONS.Send className="w-3 h-3" />
                              <span>Transfer Point ({group.pendingCount})</span>
                            </button>
                          )}
                        </div>
                      }
                    >
                      <div className="space-y-4">
                        {/* 3 Entries Per Row for this Entry Point */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                          {group.samples.map((s, idx) => {
                            const isSelected = selectedIds.has(s.id);
                            const isDispatched = s.status === SampleStatus.LAB_ENTRY || s.status === SampleStatus.RESULT_READY;
                            return (
                              <div 
                                key={s.id}
                                onClick={() => toggleSelect(s.id)}
                                className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                                  isSelected 
                                    ? 'bg-indigo-600/20 border-indigo-400/50 shadow-lg shadow-indigo-600/15' 
                                    : 'bg-white/5 border-white/5 hover:bg-white/10'
                                }`}
                              >
                                <div className="flex items-center space-x-3 min-w-0">
                                  <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all flex-shrink-0 ${
                                    isSelected ? 'bg-indigo-500 border-indigo-400' : 'border-white/20 bg-white/5'
                                  }`}>
                                    {isSelected && <ICONS.Check className="w-3 h-3 text-white" />}
                                  </div>
                                  <span className="text-xs font-mono font-bold text-slate-500 w-7 flex-shrink-0">
                                    #{idx + 1}
                                  </span>
                                  <div className="min-w-0">
                                    <span className="font-mono font-bold text-white text-sm tracking-wide block truncate">
                                      {s.code}
                                    </span>
                                    <span className="text-[10px] text-slate-400 font-medium">
                                      📍 {s.entryPoint || group.name}
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-center space-x-2 flex-shrink-0">
                                  {isSuperAdmin && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setEditingSample(s);
                                      }}
                                      className="p-1 text-slate-400 hover:text-amber-300 hover:bg-amber-500/20 rounded transition-colors"
                                      title="Super Admin: Edit sample details"
                                    >
                                      <ICONS.Edit className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                                    isDispatched 
                                      ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' 
                                      : 'text-amber-400 bg-amber-500/10 border-amber-500/20'
                                  }`}>
                                    {isDispatched ? 'Dispatched' : 'Queued'}
                                  </span>
                                  <div className="w-4 h-4 rounded border border-white/20 bg-black/20" title="Lab receipt verification checkbox"></div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5 flex flex-wrap items-center justify-between text-xs text-slate-400 gap-2">
                          <span className="text-[11px]">Point: <strong className="text-slate-300 font-mono">{group.name}</strong> • 3 entries per row laboratory transfer intake</span>
                          <div className="flex items-center space-x-3 text-[11px]">
                            <span>Samples: <strong className="text-white font-mono">{group.samples.length}</strong></span>
                            <span>Selected: <strong className="text-emerald-400 font-mono">{groupSelectedCount}</strong></span>
                          </div>
                        </div>
                      </div>
                    </GlassCard>
                  );
                })}
              </div>
            ) : transferViewMode === 'columns_3' ? (
              /* Three Entries in a Row Grid */
              <GlassCard 
                title="Transfer to Lab List" 
                subtitle={`Total Number of Samples: ${filteredPending.length} • 3 entries in a row • Only Sample ID Code`}
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {filteredPending.map((s, idx) => {
                      const isSelected = selectedIds.has(s.id);
                      const isDispatched = s.status === SampleStatus.LAB_ENTRY || s.status === SampleStatus.RESULT_READY;
                      return (
                        <div 
                          key={s.id}
                          onClick={() => toggleSelect(s.id)}
                          className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                            isSelected 
                              ? 'bg-indigo-600/20 border-indigo-400/50 shadow-lg shadow-indigo-600/15' 
                              : 'bg-white/5 border-white/5 hover:bg-white/10'
                          }`}
                        >
                          <div className="flex items-center space-x-3 min-w-0">
                            <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all flex-shrink-0 ${
                              isSelected ? 'bg-indigo-500 border-indigo-400' : 'border-white/20 bg-white/5'
                            }`}>
                              {isSelected && <ICONS.Check className="w-3 h-3 text-white" />}
                            </div>
                            <span className="text-xs font-mono font-bold text-slate-500 w-7 flex-shrink-0">
                              #{idx + 1}
                            </span>
                            <div className="min-w-0">
                              <span className="font-mono font-bold text-white text-sm tracking-wide block truncate">
                                {s.code}
                              </span>
                              <span className="text-[10px] text-slate-400 font-medium">
                                📍 {s.entryPoint || 'General'}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center space-x-2 flex-shrink-0">
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingSample(s);
                                }}
                                className="p-1 text-slate-400 hover:text-amber-300 hover:bg-amber-500/20 rounded transition-colors"
                                title="Super Admin: Edit sample details"
                              >
                                <ICONS.Edit className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                              isDispatched 
                                ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' 
                                : 'text-amber-400 bg-amber-500/10 border-amber-500/20'
                            }`}>
                              {isDispatched ? 'Dispatched' : 'Queued'}
                            </span>
                            <div className="w-4 h-4 rounded border border-white/20 bg-black/20" title="Lab receipt verification checkbox"></div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/5 flex items-center justify-between text-xs text-slate-400">
                    <span>Three entries per row • Only Sample ID Code (Collection center and date excluded)</span>
                    <div>
                      <span>Total Number of Samples: </span>
                      <strong className="text-white font-mono text-sm mr-4">{filteredPending.length} Samples</strong>
                      <span>Selected: </span>
                      <strong className="text-emerald-400 font-mono text-sm">{selectedPendingCount} Samples</strong>
                    </div>
                  </div>
                </div>
              </GlassCard>
            ) : (
              /* Row Table Display - Includes Entry Point Column */
              <GlassCard 
                title="Transfer to Lab List" 
                subtitle={`Total Number of Samples: ${filteredPending.length} • Tabular Format`}
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="text-[10px] text-slate-500 border-b border-white/5 uppercase font-bold tracking-wider">
                        <th className="px-4 py-3.5 w-12 text-center">
                          <button 
                            onClick={toggleSelectAllFiltered}
                            className="p-1 hover:text-white transition-colors"
                            title="Toggle all"
                          >
                            <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${
                              isAllSelected ? 'bg-indigo-500 border-indigo-400' : 'border-white/20 bg-white/5'
                            }`}>
                              {isAllSelected && <ICONS.Check className="w-3 h-3 text-white" />}
                            </div>
                          </button>
                        </th>
                        <th className="px-4 py-3.5 w-16 text-center">#</th>
                        <th className="px-4 py-3.5">Sample ID Code</th>
                        <th className="px-4 py-3.5">Entry Point</th>
                        <th className="px-4 py-3.5">Dispatch Status</th>
                        <th className="px-4 py-3.5 text-center">Lab Verification</th>
                        {isSuperAdmin && <th className="px-4 py-3.5 text-right">Super Admin</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {filteredPending.map((s, idx) => {
                        const isSelected = selectedIds.has(s.id);
                        const isDispatched = s.status === SampleStatus.LAB_ENTRY || s.status === SampleStatus.RESULT_READY;
                        return (
                          <tr 
                            key={s.id}
                            onClick={() => toggleSelect(s.id)}
                            className={`text-sm hover:bg-white/5 transition-colors cursor-pointer group ${
                              isSelected ? 'bg-indigo-500/10' : ''
                            }`}
                          >
                            <td className="px-4 py-3.5 text-center">
                              <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all mx-auto ${
                                isSelected ? 'bg-indigo-500 border-indigo-400' : 'border-white/20 bg-white/5'
                              }`}>
                                {isSelected && <ICONS.Check className="w-3 h-3 text-white" />}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-xs text-slate-500 text-center font-mono font-medium">
                              {idx + 1}
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="font-mono font-bold text-indigo-400 text-sm tracking-wide bg-indigo-500/10 px-3 py-1 rounded-lg border border-indigo-500/20">
                                {s.code}
                              </span>
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="font-mono text-xs text-indigo-300 bg-indigo-500/10 px-2.5 py-1 rounded-lg border border-indigo-500/20">
                                📍 {s.entryPoint || 'General'}
                              </span>
                            </td>
                            <td className="px-4 py-3.5">
                              <span className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                                isDispatched 
                                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
                                  : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                              }`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${isDispatched ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`}></span>
                                <span>{isDispatched ? 'Dispatched to Lab' : 'Queued for Transfer'}</span>
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-center">
                              <div className="w-4 h-4 rounded border border-white/20 mx-auto bg-black/20" title="Physical bottle check upon receipt"></div>
                            </td>
                            {isSuperAdmin && (
                              <td className="px-4 py-3.5 text-right" onClick={e => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => setEditingSample(s)}
                                  className="px-2.5 py-1 text-xs font-bold text-amber-300 hover:text-white bg-amber-500/20 hover:bg-amber-500/40 border border-amber-500/30 rounded-lg transition-all inline-flex items-center space-x-1 cursor-pointer"
                                  title="Super Admin: Edit sample details"
                                >
                                  <ICONS.Edit className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-white/10 bg-white/[0.02]">
                        <td colSpan={3} className="px-4 py-3 text-xs text-slate-400 font-bold uppercase">
                          Summary
                        </td>
                        <td colSpan={isSuperAdmin ? 4 : 3} className="px-4 py-3 text-right text-xs">
                          <span className="text-slate-400">Total Number of Samples: </span>
                          <strong className="text-white font-mono text-sm mr-4">{filteredPending.length} Samples</strong>
                          <span className="text-slate-400">Selected: </span>
                          <strong className="text-emerald-400 font-mono text-sm">{selectedPendingCount} Samples</strong>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </GlassCard>
            )}
          </div>
        );
      })()}

      {/* Management Tabs: Only for Admins */}
      {isAdmin && (
        <>
          {activeSubTab === 'RPS' && (
            <div className="grid lg:grid-cols-3 gap-6 animate-in slide-in-from-bottom-4 duration-500">
              <GlassCard title="Register RPS">
                 <form onSubmit={e => { e.preventDefault(); db.saveRPS({ id: Math.random().toString(36).substr(2,9), ...rpsForm, createdAt: Date.now() }); setRpsForm({name:'', mobile:''}); }} className="space-y-4">
                    <input required placeholder="Company Name" value={rpsForm.name} onChange={e => setRpsForm({...rpsForm, name: e.target.value})} className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-2.5 text-white focus:border-indigo-500 outline-none" />
                    <input required placeholder="Mobile" value={rpsForm.mobile} onChange={e => setRpsForm({...rpsForm, mobile: e.target.value})} className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-2.5 text-white focus:border-indigo-500 outline-none" />
                    <button className="w-full bg-indigo-600 py-2.5 rounded-xl text-white font-bold uppercase text-xs tracking-widest shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 transition-all">Add Company</button>
                 </form>
              </GlassCard>
              <GlassCard title="Company Directory" subtitle={`${rpsList.length} registered companies`} className="lg:col-span-2">
                 <div className="grid md:grid-cols-2 gap-4">
                    {rpsList.map(r => {
                      const sampleCount = allSamples.filter(s => s.supplierId === r.id || (s.supplierType === 'RPS' && s.supplierName === r.name)).length;
                      return (
                        <div key={r.id} className="p-4 rounded-2xl bg-white/5 border border-white/5 hover:bg-white/10 transition-colors flex flex-col justify-between space-y-3">
                          <div className="flex items-start justify-between">
                            <div>
                              <h4 className="text-white font-bold text-sm tracking-wide">{r.name}</h4>
                              <p className="text-xs text-indigo-400 font-mono mt-0.5">📞 {r.mobile || 'No mobile'}</p>
                            </div>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                              {sampleCount} samples
                            </span>
                          </div>
                          <div className="flex items-center justify-end space-x-2 pt-2 border-t border-white/5">
                            <button
                              type="button"
                              onClick={() => setEditingRps(r)}
                              className="px-2.5 py-1 text-xs font-bold text-amber-300 hover:text-white bg-amber-500/20 hover:bg-amber-500/40 border border-amber-500/30 rounded-lg transition-all inline-flex items-center space-x-1 cursor-pointer"
                              title="Admin: Edit Company Details"
                            >
                              <ICONS.Edit className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (confirm(`SUPER ADMIN: Delete company ${r.name}?`)) {
                                    db.deleteRPS(r.id);
                                    showToast(`Company ${r.name} deleted`);
                                  }
                                }}
                                className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                                title="Super Admin: Delete Company"
                              >
                                <ICONS.Trash className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {rpsList.length === 0 && <p className="col-span-2 text-center py-12 text-slate-600 italic">No companies registered</p>}
                 </div>
              </GlassCard>
            </div>
          )}

          {activeSubTab === 'SUB_SUPPLIER' && (
            <div className="grid lg:grid-cols-3 gap-6 animate-in slide-in-from-bottom-4 duration-500">
              <GlassCard title="Link Sub-Supplier">
                 <form onSubmit={e => { e.preventDefault(); db.saveSubSupplier({ id: Math.random().toString(36).substr(2,9), ...subForm, createdAt: Date.now() }); setSubForm({name:'', mobile:'', rpsId:''}); }} className="space-y-4">
                    <SearchableSelect 
                      value={subForm.rpsId} 
                      onChange={id => setSubForm({...subForm, rpsId: id})}
                      options={rpsList.map(r => ({ id: r.id, name: r.name, subtitle: r.mobile ? `📞 ${r.mobile}` : undefined }))}
                      placeholder="Type to search Parent RPS company..."
                    />
                    <input required placeholder="Sub-Supplier Name" value={subForm.name} onChange={e => setSubForm({...subForm, name: e.target.value})} className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-2.5 text-white focus:border-indigo-500 outline-none" />
                    <input placeholder="Mobile Number" value={subForm.mobile} onChange={e => setSubForm({...subForm, mobile: e.target.value})} className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-2.5 text-white focus:border-indigo-500 outline-none font-mono text-sm" />
                    <button className="w-full bg-indigo-600 py-2.5 rounded-xl text-white font-bold uppercase text-xs tracking-widest shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 transition-all">Register Link</button>
                 </form>
              </GlassCard>
              <GlassCard title="Sub-Supplier Network" subtitle={`${subSuppliers.length} linked sub-suppliers`} className="lg:col-span-2">
                 <div className="grid md:grid-cols-2 gap-4">
                    {subSuppliers.map(s => {
                      const parent = rpsList.find(r => r.id === s.rpsId);
                      const sampleCount = allSamples.filter(sample => sample.supplierId === s.id).length;
                      return (
                        <div key={s.id} className="p-4 rounded-2xl bg-white/5 border border-white/5 hover:bg-white/10 transition-colors flex flex-col justify-between space-y-3">
                          <div className="flex items-start justify-between">
                            <div>
                              <h4 className="text-white font-bold text-sm tracking-wide">{s.name}</h4>
                              <span className="text-xs text-indigo-400 block mt-0.5 uppercase font-bold tracking-wider">
                                🏢 {parent?.name || 'Unknown RPS'}
                              </span>
                              <p className="text-xs text-slate-400 font-mono mt-1">📞 {s.mobile || 'No mobile'}</p>
                            </div>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                              {sampleCount} samples
                            </span>
                          </div>
                          <div className="flex items-center justify-end space-x-2 pt-2 border-t border-white/5">
                            <button
                              type="button"
                              onClick={() => setEditingSubSupplier(s)}
                              className="px-2.5 py-1 text-xs font-bold text-amber-300 hover:text-white bg-amber-500/20 hover:bg-amber-500/40 border border-amber-500/30 rounded-lg transition-all inline-flex items-center space-x-1 cursor-pointer"
                              title="Admin: Edit Sub-Supplier"
                            >
                              <ICONS.Edit className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (confirm(`SUPER ADMIN: Delete sub-supplier ${s.name}?`)) {
                                    db.deleteSubSupplier(s.id);
                                    showToast(`Sub-supplier ${s.name} deleted`);
                                  }
                                }}
                                className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                                title="Super Admin: Delete Sub-Supplier"
                              >
                                <ICONS.Trash className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {subSuppliers.length === 0 && <p className="col-span-2 text-center py-12 text-slate-600 italic">No sub-suppliers linked</p>}
                 </div>
              </GlassCard>
            </div>
          )}

          {activeSubTab === 'INDIVIDUAL' && (
            <div className="grid lg:grid-cols-3 gap-6 animate-in slide-in-from-bottom-4 duration-500">
              {/* Registration Form */}
              <GlassCard title="Register Individual" subtitle="Add new individual supplier">
                 <form 
                   onSubmit={e => { 
                     e.preventDefault(); 
                     if (!indForm.name.trim()) return;
                     db.saveIndividual({ 
                       id: Math.random().toString(36).substr(2,9), 
                       name: indForm.name.trim(), 
                       mobile: indForm.mobile.trim(), 
                       createdAt: Date.now() 
                     }); 
                     setIndForm({ name: '', mobile: '' }); 
                   }} 
                   className="space-y-4"
                 >
                    <div>
                      <label className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Full Name</label>
                      <input 
                        required 
                        placeholder="e.g. John Doe" 
                        value={indForm.name} 
                        onChange={e => setIndForm({...indForm, name: e.target.value})} 
                        className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-2.5 text-white focus:border-indigo-500 outline-none text-sm" 
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Mobile Number</label>
                      <input 
                        required 
                        type="tel"
                        placeholder="e.g. 9876543210" 
                        value={indForm.mobile} 
                        onChange={e => setIndForm({...indForm, mobile: e.target.value})} 
                        className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-2.5 text-white focus:border-indigo-500 outline-none text-sm font-mono" 
                      />
                    </div>
                    <button 
                      type="submit"
                      className="w-full bg-indigo-600 py-3 rounded-xl text-white font-bold uppercase text-xs tracking-widest shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 transition-all cursor-pointer"
                    >
                      Register Individual
                    </button>
                 </form>
              </GlassCard>

              {/* List View */}
              <GlassCard 
                title="Individual Suppliers List" 
                subtitle={`${individuals.length} registered individuals`}
                className="lg:col-span-2"
              >
                 <div className="space-y-4">
                   {/* Search & Stats Bar */}
                   <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
                     <div className="relative w-full sm:w-72">
                       <ICONS.Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                       <input 
                         type="text"
                         value={indSearchQuery}
                         onChange={e => setIndSearchQuery(e.target.value)}
                         placeholder="Search by name or mobile..."
                         className="w-full bg-slate-900/60 border border-white/10 rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                       />
                       {indSearchQuery && (
                         <button 
                           onClick={() => setIndSearchQuery('')}
                           className="absolute right-3 top-2 text-slate-500 hover:text-white text-xs cursor-pointer"
                         >
                           ✕
                         </button>
                       )}
                     </div>
                     <span className="text-xs text-slate-400 font-medium">
                       Total: <strong className="text-white">{individuals.length}</strong> {individuals.length === 1 ? 'individual' : 'individuals'}
                     </span>
                   </div>

                   {/* List Table */}
                   <div className="overflow-x-auto rounded-xl border border-white/5 bg-black/20">
                     <table className="w-full text-left border-collapse">
                       <thead>
                         <tr className="border-b border-white/10 bg-white/[0.02] text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                           <th className="px-4 py-3 w-12 text-center">#</th>
                           <th className="px-4 py-3">Name</th>
                           <th className="px-4 py-3">Mobile Number</th>
                           <th className="px-4 py-3 text-center">Samples</th>
                           <th className="px-4 py-3 text-right">Actions</th>
                         </tr>
                       </thead>
                       <tbody className="divide-y divide-white/5">
                         {individuals
                           .filter(i => {
                             if (!indSearchQuery.trim()) return true;
                             const q = indSearchQuery.toLowerCase();
                             return (
                               (i.name && i.name.toLowerCase().includes(q)) ||
                               (i.mobile && String(i.mobile).toLowerCase().includes(q))
                             );
                           })
                           .map((ind, index) => {
                             const sampleCount = allSamples.filter(s => s.supplierId === ind.id).length;
                             return (
                               <tr key={ind.id} className="hover:bg-white/5 transition-colors group">
                                 <td className="px-4 py-3 text-xs text-slate-500 text-center font-mono font-medium">
                                   {index + 1}
                                 </td>
                                 <td className="px-4 py-3">
                                   <div className="flex items-center space-x-3">
                                     <div className="w-8 h-8 rounded-full bg-indigo-600/20 border border-indigo-400/30 flex items-center justify-center text-xs font-bold text-indigo-300">
                                       {ind.name ? ind.name.slice(0, 2).toUpperCase() : 'IN'}
                                     </div>
                                     <div>
                                       <p className="text-sm font-semibold text-white group-hover:text-indigo-300 transition-colors">
                                         {ind.name}
                                       </p>
                                       <p className="text-[10px] text-slate-500 font-mono">
                                         ID: {ind.id}
                                       </p>
                                     </div>
                                   </div>
                                 </td>
                                 <td className="px-4 py-3">
                                   {ind.mobile ? (
                                     <a 
                                       href={`tel:${ind.mobile}`}
                                       className="inline-flex items-center space-x-2 text-xs font-mono font-medium text-slate-200 hover:text-indigo-300 transition-colors bg-white/5 hover:bg-white/10 px-3 py-1.5 rounded-lg border border-white/10"
                                       title="Click to call"
                                     >
                                       <span className="text-indigo-400">📞</span>
                                       <span>{ind.mobile}</span>
                                     </a>
                                   ) : (
                                     <span className="text-xs text-slate-500 italic">No mobile provided</span>
                                   )}
                                 </td>
                                 <td className="px-4 py-3 text-center">
                                   <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                     sampleCount > 0 ? 'bg-indigo-500/10 text-indigo-300 border border-indigo-500/20' : 'text-slate-500 bg-white/5'
                                   }`}>
                                     {sampleCount} {sampleCount === 1 ? 'sample' : 'samples'}
                                   </span>
                                 </td>
                                 <td className="px-4 py-3 text-right">
                                   <div className="flex items-center justify-end space-x-2">
                                     <button
                                       type="button"
                                       onClick={() => setEditingIndividual(ind)}
                                       className="p-1.5 text-slate-400 hover:text-amber-300 hover:bg-amber-500/10 rounded-lg transition-colors cursor-pointer"
                                       title="Admin: Edit individual details"
                                     >
                                       <ICONS.Edit className="w-3.5 h-3.5" />
                                     </button>
                                     <button
                                       type="button"
                                       onClick={() => {
                                         setActiveSubTab('SAMPLE_IND');
                                         setSampIndForm(prev => ({ ...prev, indId: ind.id }));
                                       }}
                                       className="px-2.5 py-1 text-[11px] font-medium text-indigo-300 hover:text-white bg-indigo-600/20 hover:bg-indigo-600/40 border border-indigo-500/30 rounded-lg transition-colors cursor-pointer"
                                       title="Create sample collection for this individual"
                                     >
                                       + Sample
                                     </button>
                                     <button
                                       type="button"
                                       onClick={() => {
                                         if (confirm(`Delete ${ind.name}?`)) {
                                           db.deleteIndividual(ind.id);
                                         }
                                       }}
                                       className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                                       title="Delete individual"
                                     >
                                       <ICONS.Trash className="w-3.5 h-3.5" />
                                     </button>
                                   </div>
                                 </td>
                               </tr>
                             );
                           })}
                         {individuals.length === 0 && (
                           <tr>
                             <td colSpan={5} className="py-12 text-center text-slate-500 text-sm italic">
                               No individuals registered yet. Add the first individual using the form on the left.
                             </td>
                           </tr>
                         )}
                         {individuals.length > 0 && individuals.filter(i => {
                           if (!indSearchQuery.trim()) return true;
                           const q = indSearchQuery.toLowerCase();
                           return (
                             (i.name && i.name.toLowerCase().includes(q)) ||
                             (i.mobile && String(i.mobile).toLowerCase().includes(q))
                           );
                         }).length === 0 && (
                           <tr>
                             <td colSpan={5} className="py-8 text-center text-slate-500 text-sm italic">
                               No individuals matching "{indSearchQuery}"
                             </td>
                           </tr>
                         )}
                       </tbody>
                     </table>
                   </div>
                 </div>
              </GlassCard>
            </div>
          )}

          {activeSubTab === 'ENTRY_POINT' && (
            <div className="grid lg:grid-cols-3 gap-6 animate-in slide-in-from-bottom-4 duration-500">
              <GlassCard title="Add Entry Point">
                 <form onSubmit={e => { e.preventDefault(); db.saveEntryPoint({ id: Math.random().toString(36).substr(2,9), ...epForm, code: epForm.code.toUpperCase(), createdAt: Date.now() }); setEpForm({name:'', code:''}); }} className="space-y-4">
                    <input required placeholder="Location Name" value={epForm.name} onChange={e => setEpForm({...epForm, name: e.target.value})} className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-2.5 text-white focus:border-indigo-500 outline-none" />
                    <input required placeholder="Code (e.g. WH)" maxLength={3} value={epForm.code} onChange={e => setEpForm({...epForm, code: e.target.value})} className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-2.5 text-white font-mono uppercase focus:border-indigo-500 outline-none" />
                    <button className="w-full bg-indigo-600 py-2.5 rounded-xl text-white font-bold uppercase text-xs tracking-widest shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 transition-all">Save Point</button>
                 </form>
              </GlassCard>
              <GlassCard title="Defined Points" className="lg:col-span-2">
                 <div className="grid md:grid-cols-2 gap-4">
                    {entryPoints.map(p => <div key={p.id} className="p-4 rounded-2xl bg-white/5 border border-white/5 text-white font-mono flex justify-between hover:bg-white/10 transition-colors"><span>{p.name}</span><span className="text-indigo-400 font-bold">{p.code}</span></div>)}
                    {entryPoints.length === 0 && <p className="col-span-2 text-center py-12 text-slate-600 italic">No entry points defined</p>}
                 </div>
              </GlassCard>
            </div>
          )}
        </>
      )}
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-6 right-6 z-[120] p-4 bg-emerald-600 text-white font-bold rounded-2xl shadow-2xl shadow-emerald-600/40 border border-emerald-400 flex items-center space-x-3 animate-in slide-in-from-top-4 duration-300">
          <ICONS.Check className="w-5 h-5" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* A4 Sheet Format Modal & Print Preview */}
      {isManifestModalOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-slate-900 border border-white/10 rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto">
            {/* Modal Control Bar */}
            <div className="p-4 sm:p-5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 bg-slate-950/60">
              <div className="flex items-center space-x-3">
                <div className="w-9 h-9 rounded-xl bg-indigo-600/20 border border-indigo-400/30 flex items-center justify-center text-indigo-400">
                  <ICONS.Printer className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white tracking-wide">
                    Lab Transfer Manifest ({manifestPaperSize === 'a4' ? 'A4 Sheet Format' : 'Half of A4 / A5 Format'})
                  </h3>
                  <p className="text-xs text-slate-400">
                    Row-based sample list ready for printing and dispatch confirmation
                  </p>
                </div>
              </div>

              {/* Layout mode & actions */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Paper Size Selector */}
                <div className="flex items-center bg-white/5 border border-white/10 rounded-xl p-1 text-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2">Paper:</span>
                  <button 
                    onClick={() => setManifestPaperSize('a4')}
                    className={`px-2.5 py-1 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer ${
                      manifestPaperSize === 'a4' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    📄 A4
                  </button>
                  <button 
                    onClick={() => setManifestPaperSize('half_a4')}
                    className={`px-2.5 py-1 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer ${
                      manifestPaperSize === 'half_a4' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    📝 Half A4 (A5)
                  </button>
                </div>

                {/* A4 Layout Mode Selector */}
                <div className="flex items-center bg-white/5 border border-white/10 rounded-xl p-1 text-xs">
                  <button 
                    onClick={() => setA4LayoutMode('columns_3')}
                    className={`px-2.5 py-1 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer ${
                      a4LayoutMode === 'columns_3' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    3 Entries / Row
                  </button>
                  <button 
                    onClick={() => setA4LayoutMode('table')}
                    className={`px-2.5 py-1 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer ${
                      a4LayoutMode === 'table' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    3-Col Table
                  </button>
                </div>

                <button
                  onClick={() => printA4Manifest(manifestSamples, a4LayoutMode, manifestPaperSize, isReprintMode)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-indigo-600/30 flex items-center space-x-1.5 cursor-pointer"
                >
                  <ICONS.Printer className="w-4 h-4" />
                  <span>{isReprintMode ? 'Reprint Sheet' : 'Print Sheet'} ({manifestPaperSize === 'a4' ? 'A4' : 'Half A4'})</span>
                </button>

                {!isReprintMode && (
                  <button
                    onClick={() => executeTransferToLab(manifestSamples)}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-emerald-600/30 flex items-center space-x-1.5 cursor-pointer"
                  >
                    <ICONS.Send className="w-4 h-4" />
                    <span>Confirm Transfer ({manifestSamples.length})</span>
                  </button>
                )}

                <button
                  onClick={() => setIsManifestModalOpen(false)}
                  className="p-2 text-slate-400 hover:text-white hover:bg-white/5 rounded-xl transition-colors cursor-pointer"
                  title="Close preview"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* A4 Sheet Preview Container */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-slate-950/40">
              {/* The Realistic Paper Sheet */}
              <div className={`bg-white text-slate-900 shadow-2xl rounded-sm ${manifestPaperSize === 'half_a4' ? 'max-w-[148mm] p-5 text-xs' : 'max-w-[210mm] p-8 text-sm'} w-full mx-auto border border-slate-300 font-sans transition-all`}>
                {/* Official Statutory Header */}
                {(() => {
                  const modalPoints = Array.from(new Set(manifestSamples.map(s => s.entryPoint).filter(Boolean)));
                  const modalPointDisplay = modalPoints.length === 1 
                    ? modalPoints[0] 
                    : modalPoints.length > 1 
                    ? `${modalPoints.length} Hubs (${modalPoints.join(', ')})` 
                    : 'All Points';
                  return (
                    <OfficialReportHeader
                      subtitle={isReprintMode ? "Official Laboratory Transfer Manifest (OFFICIAL REPRINT)" : "Official Laboratory Transfer Manifest"}
                      metaItems={[
                        { label: 'Manifest Ref', value: `TRF-${new Date().getFullYear()}-${manifestSamples.length}S` },
                        { label: 'Dispatch Time', value: `${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` },
                        { label: 'Dispatch Officer', value: currentUser?.name || 'Collection In-Charge' },
                        { label: 'Entry Point', value: modalPointDisplay }
                      ]}
                      compact={manifestPaperSize === 'half_a4'}
                    />
                  );
                })()}

                {/* Prominent Total Number of Samples KPI Box */}
                <div className="mb-4 bg-slate-100 border-2 border-slate-900 rounded-lg p-3.5 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-600 block">
                      Total Number of Samples
                    </span>
                    <span className="text-2xl font-black text-slate-900">
                      {manifestSamples.length} SAMPLES
                    </span>
                  </div>
                </div>

                {/* Samples in Row-Based Display - 3 Entries Per Row */}
                {a4LayoutMode === 'table' ? (
                  /* 3-Column Table with 3 Entries per Row */
                  (() => {
                    const chunks: { sample: Sample; idx: number }[][] = [];
                    for (let i = 0; i < manifestSamples.length; i += 3) {
                      chunks.push([
                        { sample: manifestSamples[i], idx: i + 1 },
                        ...(manifestSamples[i + 1] ? [{ sample: manifestSamples[i + 1], idx: i + 2 }] : []),
                        ...(manifestSamples[i + 2] ? [{ sample: manifestSamples[i + 2], idx: i + 3 }] : []),
                      ]);
                    }
                    return (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-900 text-white text-[9px] uppercase font-bold tracking-wider">
                            <th colSpan={3} className="p-2 border border-slate-900 text-center w-1/3">Entry 1 (Sample ID)</th>
                            <th colSpan={3} className="p-2 border border-slate-900 text-center w-1/3">Entry 2 (Sample ID)</th>
                            <th colSpan={3} className="p-2 border border-slate-900 text-center w-1/3">Entry 3 (Sample ID)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {chunks.map((row, rIdx) => (
                            <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                              {row.map(item => (
                                <React.Fragment key={item.sample.id}>
                                  <td className="p-1.5 border border-slate-300 text-center font-mono font-bold text-slate-500 w-8">
                                    #{item.idx}
                                  </td>
                                  <td className="p-1.5 border border-slate-300 font-mono font-bold text-slate-900 text-sm text-center">
                                    {item.sample.code}
                                  </td>
                                  <td className="p-1.5 border border-slate-300 text-center w-8">
                                    <div className="w-3.5 h-3.5 border border-slate-400 rounded-sm mx-auto bg-white"></div>
                                  </td>
                                </React.Fragment>
                              ))}
                              {row.length < 3 && (
                                <td colSpan={(3 - row.length) * 3} className="p-1.5 border border-slate-300 bg-slate-100"></td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    );
                  })()
                ) : (
                  /* 3 Entries in a Row Grid (Default) */
                  <div className="grid grid-cols-3 gap-2.5">
                    {manifestSamples.map((s, idx) => (
                      <div key={s.id} className="border border-slate-900 bg-slate-50 rounded-lg p-2.5 flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-slate-500 text-[10px] w-6 flex-shrink-0">
                          #{idx + 1}
                        </span>
                        <strong className="font-mono text-slate-900 text-sm tracking-wide text-center flex-1 px-1">
                          {s.code}
                        </strong>
                        <div className="w-3.5 h-3.5 border border-slate-700 rounded-sm bg-white flex-shrink-0" title="Lab Receipt Check"></div>
                      </div>
                    ))}
                  </div>
                )}

                {/* A4 Sheet Footer with Dispatch & Reception Signatures */}
                <div className="mt-8 pt-4 border-t border-slate-300">
                  <div className="flex justify-between items-end pt-4">
                    <div className="w-48 text-center">
                      <div className="border-t border-slate-900 pt-1 mb-1 font-bold text-xs uppercase text-slate-800">
                        Dispatched By (Collection In-Charge)
                      </div>
                      <span className="text-[10px] text-slate-500">Sign, Name & Date</span>
                    </div>

                    <div className="w-48 text-center">
                      <div className="border-t border-slate-900 pt-1 mb-1 font-bold text-xs uppercase text-slate-800">
                        Received By (Lab In-Charge)
                      </div>
                      <span className="text-[10px] text-slate-500">Sign, Name & Date</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Edit RPS Modal */}
      {editingRps && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-slate-900 border border-amber-500/30 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <ICONS.Edit className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Edit Company Directory</h3>
                  <p className="text-[11px] text-slate-400">Update RPS company details</p>
                </div>
              </div>
              <button 
                onClick={() => setEditingRps(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={e => {
              e.preventDefault();
              if (!editingRps.name.trim()) return;
              db.saveRPS(editingRps);
              setEditingRps(null);
              refreshData();
              showToast(`Company ${editingRps.name} updated successfully!`);
            }} className="space-y-4">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Company Name</label>
                <input 
                  required
                  type="text"
                  value={editingRps.name}
                  onChange={e => setEditingRps({ ...editingRps, name: e.target.value })}
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-white font-medium focus:border-amber-500 outline-none text-sm"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Contact Mobile Number</label>
                <input 
                  required
                  type="tel"
                  value={editingRps.mobile}
                  onChange={e => setEditingRps({ ...editingRps, mobile: e.target.value })}
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-white font-mono focus:border-amber-500 outline-none text-sm"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setEditingRps(null)}
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold transition-all shadow-lg shadow-amber-500/20 flex items-center space-x-1.5 cursor-pointer"
                >
                  <ICONS.Check className="w-4 h-4" />
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Sub-Supplier Modal */}
      {editingSubSupplier && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-slate-900 border border-amber-500/30 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <ICONS.Edit className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Edit Sub-Supplier</h3>
                  <p className="text-[11px] text-slate-400">Update linked sub-supplier and parent RPS</p>
                </div>
              </div>
              <button 
                onClick={() => setEditingSubSupplier(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={e => {
              e.preventDefault();
              if (!editingSubSupplier.name.trim() || !editingSubSupplier.rpsId) return;
              db.saveSubSupplier(editingSubSupplier);
              setEditingSubSupplier(null);
              refreshData();
              showToast(`Sub-supplier ${editingSubSupplier.name} updated successfully!`);
            }} className="space-y-4">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Parent RPS Company (Type to Search)</label>
                <SearchableSelect
                  value={editingSubSupplier.rpsId}
                  onChange={id => setEditingSubSupplier({ ...editingSubSupplier, rpsId: id })}
                  options={rpsList.map(r => ({ id: r.id, name: r.name, subtitle: r.mobile ? `📞 ${r.mobile}` : undefined }))}
                  placeholder="Type to search Parent RPS company..."
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Sub-Supplier Name</label>
                <input 
                  required
                  type="text"
                  value={editingSubSupplier.name}
                  onChange={e => setEditingSubSupplier({ ...editingSubSupplier, name: e.target.value })}
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-white font-medium focus:border-amber-500 outline-none text-sm"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Contact Mobile Number</label>
                <input 
                  type="tel"
                  placeholder="e.g. 9876543210"
                  value={editingSubSupplier.mobile || ''}
                  onChange={e => setEditingSubSupplier({ ...editingSubSupplier, mobile: e.target.value })}
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-white font-mono focus:border-amber-500 outline-none text-sm"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setEditingSubSupplier(null)}
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold transition-all shadow-lg shadow-amber-500/20 flex items-center space-x-1.5 cursor-pointer"
                >
                  <ICONS.Check className="w-4 h-4" />
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Individual Supplier Modal */}
      {editingIndividual && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-slate-900 border border-amber-500/30 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <ICONS.Edit className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Edit Individual Planter</h3>
                  <p className="text-[11px] text-slate-400">Update individual planter details</p>
                </div>
              </div>
              <button 
                onClick={() => setEditingIndividual(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={e => {
              e.preventDefault();
              if (!editingIndividual.name.trim()) return;
              db.saveIndividual(editingIndividual);
              setEditingIndividual(null);
              refreshData();
              showToast(`Individual ${editingIndividual.name} updated successfully!`);
            }} className="space-y-4">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Full Name</label>
                <input 
                  required
                  type="text"
                  value={editingIndividual.name}
                  onChange={e => setEditingIndividual({ ...editingIndividual, name: e.target.value })}
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-white font-medium focus:border-amber-500 outline-none text-sm"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Mobile Number</label>
                <input 
                  required
                  type="tel"
                  value={editingIndividual.mobile}
                  onChange={e => setEditingIndividual({ ...editingIndividual, mobile: e.target.value })}
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-white font-mono focus:border-amber-500 outline-none text-sm"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setEditingIndividual(null)}
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold transition-all shadow-lg shadow-amber-500/20 flex items-center space-x-1.5 cursor-pointer"
                >
                  <ICONS.Check className="w-4 h-4" />
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Super Admin Master Sample Edit Modal */}
      <SuperAdminSampleEditModal
        sample={editingSample}
        isOpen={!!editingSample}
        onClose={() => setEditingSample(null)}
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

export default Registry;
