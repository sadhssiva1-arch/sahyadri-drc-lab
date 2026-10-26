import React, { useState, useEffect, useMemo } from 'react';
import { User, UserRole, UserStatus, Sample, SampleStatus, EntryPoint } from '../types';
import { db } from '../services/mockDb';
import GlassCard from '../components/GlassCard';
import { ICONS, APP_NAME, getOfficialReportHeaderHtml } from '../constants';

interface DashboardProps {
  user: User;
  onNavigate?: (tab: string) => void;
}

const Dashboard: React.FC<DashboardProps> = ({ user, onNavigate }) => {
  const [samples, setSamples] = useState<Sample[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [entryPoints, setEntryPoints] = useState<EntryPoint[]>([]);
  const [approvals, setApprovals] = useState<Record<string, string>>({});
  
  // Dashboard view controls
  const [centerViewMode, setCenterViewMode] = useState<'CARDS' | 'TABLE'>('CARDS');
  const [centerSearch, setCenterSearch] = useState('');
  const [activeReportTab, setActiveReportTab] = useState<'CENTERS' | 'CATEGORIES' | 'LEADERBOARD'>('CENTERS');
  const [leaderboardCategory, setLeaderboardCategory] = useState<'ALL' | 'INDIVIDUAL' | 'RPS' | 'RPS_INDIVIDUAL'>('ALL');
  const [leaderboardSearch, setLeaderboardSearch] = useState('');
  const [dashboardPaperSize, setDashboardPaperSize] = useState<'a4' | 'half_a4'>('a4');

  const fetchData = () => {
    setSamples(db.getSamples());
    setUsers(db.getUsers());
    setEntryPoints(db.getEntryPoints());
  };

  useEffect(() => {
    fetchData();
    const unsub = () => {};
    db.onDataChange(fetchData);
    return unsub;
  }, []);

  const handleApproveUser = (id: string, status: UserStatus) => {
    const u = users.find(u => u.id === id);
    if (u) {
      let update: Partial<User> = { status };
      if (status === UserStatus.APPROVED && u.role === UserRole.DATA_ENTRY) {
        const assignedEpId = approvals[id];
        const ep = entryPoints.find(e => e.id === assignedEpId);
        if (ep) {
          update.assignedEntryPointId = ep.id;
          update.assignedEntryPointName = ep.name;
        }
      }
      db.saveUser({ ...u, ...update } as User);
    }
  };

  // KPI Statistics
  const totalSamples = samples.length;
  const certifiedSamples = useMemo(() => samples.filter(s => s.status === SampleStatus.RESULT_READY && s.drc !== undefined), [samples]);
  const queuedSamples = useMemo(() => samples.filter(s => s.status === SampleStatus.LAB_ENTRY), [samples]);
  const totalBarrels = useMemo(() => samples.reduce((sum, s) => sum + (s.barrels || 0), 0), [samples]);
  const overallAvgDrc = useMemo(() => {
    if (certifiedSamples.length === 0) return '0.00';
    return (certifiedSamples.reduce((sum, s) => sum + (s.drc || 0), 0) / certifiedSamples.length).toFixed(2);
  }, [certifiedSamples]);

  // 1. COLLECTION CENTER WISE REPORT DATA
  const centerReports = useMemo(() => {
    const map = new Map<string, {
      id: string;
      name: string;
      code: string;
      totalSamples: number;
      totalBarrels: number;
      certifiedCount: number;
      pendingCount: number;
      certifiedDrcSum: number;
      drcAvg: number;
      categories: { rps: number; sub: number; ind: number };
      recentDate: string;
    }>();

    // Initialize with defined entry points
    entryPoints.forEach(ep => {
      map.set(ep.name, {
        id: ep.id,
        name: ep.name,
        code: ep.code,
        totalSamples: 0,
        totalBarrels: 0,
        certifiedCount: 0,
        pendingCount: 0,
        certifiedDrcSum: 0,
        drcAvg: 0,
        categories: { rps: 0, sub: 0, ind: 0 },
        recentDate: ''
      });
    });

    // Populate from actual samples
    samples.forEach(s => {
      const centerName = s.entryPoint || 'Unassigned Center';
      if (!map.has(centerName)) {
        map.set(centerName, {
          id: centerName,
          name: centerName,
          code: centerName.slice(0, 3).toUpperCase(),
          totalSamples: 0,
          totalBarrels: 0,
          certifiedCount: 0,
          pendingCount: 0,
          certifiedDrcSum: 0,
          drcAvg: 0,
          categories: { rps: 0, sub: 0, ind: 0 },
          recentDate: ''
        });
      }

      const report = map.get(centerName)!;
      report.totalSamples += 1;
      report.totalBarrels += (s.barrels || 0);

      if (s.status === SampleStatus.RESULT_READY && s.drc !== undefined) {
        report.certifiedCount += 1;
        report.certifiedDrcSum += Number(s.drc);
      } else {
        report.pendingCount += 1;
      }

      if (s.supplierType === 'RPS') report.categories.rps += 1;
      else if (s.supplierType === 'RPS_INDIVIDUAL') report.categories.sub += 1;
      else if (s.supplierType === 'INDIVIDUAL') report.categories.ind += 1;

      if (s.sampleDate && (!report.recentDate || s.sampleDate > report.recentDate)) {
        report.recentDate = s.sampleDate;
      }
    });

    // Calculate averages & sort primarily by number of samples
    const list = Array.from(map.values()).map(c => ({
      ...c,
      drcAvg: c.certifiedCount > 0 ? Number((c.certifiedDrcSum / c.certifiedCount).toFixed(2)) : 0
    }));

    return list.sort((a, b) => b.totalSamples - a.totalSamples || b.totalBarrels - a.totalBarrels);
  }, [entryPoints, samples]);

  const filteredCenterReports = useMemo(() => {
    if (!centerSearch.trim()) return centerReports;
    const q = centerSearch.toLowerCase().trim();
    return centerReports.filter(c => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q));
  }, [centerReports, centerSearch]);

  // 2. SUPPLIER CATEGORY REPORT DATA
  const categoryReports = useMemo(() => {
    const cats = [
      { id: 'INDIVIDUAL', name: 'Individual Suppliers', color: 'emerald' },
      { id: 'RPS', name: 'RPS Companies', color: 'blue' },
      { id: 'RPS_INDIVIDUAL', name: 'Sub-Suppliers', color: 'purple' }
    ];

    return cats.map(cat => {
      const catSamples = samples.filter(s => s.supplierType === cat.id);
      const certified = catSamples.filter(s => s.status === SampleStatus.RESULT_READY && s.drc !== undefined);
      const bbls = catSamples.reduce((sum, s) => sum + (s.barrels || 0), 0);
      const avg = certified.length > 0 
        ? (certified.reduce((sum, s) => sum + (s.drc || 0), 0) / certified.length).toFixed(2)
        : '0.00';
      const sampleShare = totalSamples > 0 ? ((catSamples.length / totalSamples) * 100).toFixed(1) : '0';

      return {
        ...cat,
        samplesCount: catSamples.length,
        barrels: bbls,
        certifiedCount: certified.length,
        avgDrc: avg,
        sampleShare,
        volumeShare: totalBarrels > 0 ? ((bbls / totalBarrels) * 100).toFixed(1) : '0'
      };
    });
  }, [samples, totalSamples, totalBarrels]);

  // 3. TOP SUPPLIERS LEADERBOARD DATA (WITH CATEGORY TABS)
  const allRankedSuppliers = useMemo(() => {
    const map = new Map<string, { id: string; name: string; type: string; barrels: number; samples: number; drcSum: number; drcCount: number }>();
    samples.forEach(s => {
      const key = `${s.supplierType}_${s.supplierName}`;
      if (!map.has(key)) {
        map.set(key, { id: s.supplierId || key, name: s.supplierName, type: s.supplierType, barrels: 0, samples: 0, drcSum: 0, drcCount: 0 });
      }
      const item = map.get(key)!;
      item.barrels += (s.barrels || 0);
      item.samples += 1;
      if (s.drc !== undefined && s.status === SampleStatus.RESULT_READY) {
        item.drcSum += Number(s.drc);
        item.drcCount += 1;
      }
    });

    return Array.from(map.values())
      .map(s => ({
        ...s,
        avgDrc: s.drcCount > 0 ? (s.drcSum / s.drcCount).toFixed(2) : 'N/A'
      }))
      .sort((a, b) => b.samples - a.samples || b.barrels - a.barrels);
  }, [samples]);

  const supplierCategoryCounts = useMemo(() => {
    return {
      ALL: allRankedSuppliers.length,
      INDIVIDUAL: allRankedSuppliers.filter(s => s.type === 'INDIVIDUAL').length,
      RPS: allRankedSuppliers.filter(s => s.type === 'RPS').length,
      RPS_INDIVIDUAL: allRankedSuppliers.filter(s => s.type === 'RPS_INDIVIDUAL').length,
    };
  }, [allRankedSuppliers]);

  const filteredTopSuppliers = useMemo(() => {
    let list = allRankedSuppliers;
    if (leaderboardCategory !== 'ALL') {
      list = list.filter(s => s.type === leaderboardCategory);
    }
    if (leaderboardSearch.trim()) {
      const q = leaderboardSearch.toLowerCase().trim();
      list = list.filter(s => s.name.toLowerCase().includes(q));
    }
    return list;
  }, [allRankedSuppliers, leaderboardCategory, leaderboardSearch]);

  // Print Executive Summary (Supports A4 and Half of A4 / A5)
  const handlePrintSummary = (overridePaper?: 'a4' | 'half_a4') => {
    const chosenPaper = overridePaper || dashboardPaperSize;
    const printWin = window.open('', '_blank');
    if (!printWin) return;

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>${APP_NAME} Executive Summary Report</title>
          <style id="dash-page-style">
            @page {
              size: ${chosenPaper === 'half_a4' ? 'A5 landscape' : 'A4 landscape'};
              margin: ${chosenPaper === 'half_a4' ? '6mm 8mm' : '10mm 12mm'};
            }
          </style>
          <style>
            * { box-sizing: border-box; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; margin: 20px; color: #0f172a; }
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
              margin: 10px;
              font-size: 10px;
            }
            body.page-half_a4 .header {
              padding-bottom: 8px;
              margin-bottom: 12px;
            }
            body.page-half_a4 .header h1 {
              font-size: 16px;
            }
            body.page-half_a4 .kpis {
              gap: 8px;
              margin-bottom: 14px;
            }
            body.page-half_a4 .kpi {
              padding: 8px 10px;
            }
            body.page-half_a4 .kpi strong {
              font-size: 16px;
            }
            body.page-half_a4 h2 {
              font-size: 12px;
              margin: 14px 0 6px;
            }
            body.page-half_a4 table {
              font-size: 9.5px;
            }
            body.page-half_a4 th, body.page-half_a4 td {
              padding: 4px 6px;
            }
            .header { border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 25px; display: flex; justify-content: space-between; align-items: flex-end; }
            .header h1 { margin: 0; font-size: 24px; text-transform: uppercase; color: #1e1b4b; }
            .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 15px; margin-bottom: 25px; }
            .kpi { background: #f8fafc; border: 1px solid #cbd5e1; padding: 15px; border-radius: 8px; }
            .kpi span { font-size: 11px; text-transform: uppercase; font-weight: bold; color: #64748b; display: block; }
            .kpi strong { font-size: 22px; font-family: monospace; color: #0f172a; }
            h2 { font-size: 16px; margin: 25px 0 10px; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12px; }
            th { background: #f1f5f9; text-align: left; padding: 8px 10px; font-size: 11px; text-transform: uppercase; border-bottom: 2px solid #cbd5e1; }
            td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; }
            @media print {
              .no-print { display: none !important; }
              body { margin: 0; }
            }
          </style>
        </head>
        <body class="page-${chosenPaper}">
          <div class="toolbar no-print">
            <div style="font-weight: 700; font-size: 12px; color: #f1f5f9;">
              📊 ${APP_NAME} Executive Summary Report
            </div>
            <div style="display: flex; gap: 8px; align-items: center;">
              <div class="paper-selector">
                <button id="dashBtnA4" class="paper-btn ${chosenPaper === 'a4' ? 'active' : ''}" onclick="switchDashSize('a4')">📄 A4 Landscape</button>
                <button id="dashBtnHalf" class="paper-btn ${chosenPaper === 'half_a4' ? 'active' : ''}" onclick="switchDashSize('half_a4')">📝 Half of A4 (A5)</button>
              </div>
              <button class="btn-print" onclick="window.print()">🖨️ Print Summary</button>
              <button class="btn-close" onclick="window.close()">✕ Close</button>
            </div>
          </div>

          ${getOfficialReportHeaderHtml('Executive Analytics & Collection Center Performance Report', [
            { label: 'Generated At', value: new Date().toLocaleString() },
            { label: 'Total Samples', value: totalSamples },
            { label: 'Certified Count', value: certifiedSamples.length }
          ])}

          <div class="kpis">
            <div class="kpi"><span>Total Samples</span><strong>${totalSamples}</strong></div>
            <div class="kpi"><span>Certified Results</span><strong>${certifiedSamples.length}</strong></div>
            <div class="kpi"><span>In Lab Queue</span><strong>${queuedSamples.length}</strong></div>
            <div class="kpi"><span>Total Barrels</span><strong>${totalBarrels} Bbls</strong></div>
          </div>

          <h2>Collection Center Wise Breakdown</h2>
          <table>
            <thead>
              <tr>
                <th>Center Name</th>
                <th>Code</th>
                <th>Total Samples</th>
                <th>Certified Samples</th>
                <th>Barrels Received</th>
                <th>Average DRC (%)</th>
              </tr>
            </thead>
            <tbody>
              ${centerReports.map(c => `
                <tr>
                  <td><strong>${c.name}</strong></td>
                  <td>${c.code}</td>
                  <td><strong>${c.totalSamples}</strong></td>
                  <td>${c.certifiedCount} of ${c.totalSamples}</td>
                  <td>${c.totalBarrels} Barrels</td>
                  <td><strong>${c.drcAvg > 0 ? `${c.drcAvg}%` : 'N/A'}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <h2>Supplier Category Share</h2>
          <table>
            <thead>
              <tr><th>Category</th><th>Total Samples</th><th>Sample Share (%)</th><th>Total Barrels</th><th>Average DRC (%)</th></tr>
            </thead>
            <tbody>
              ${categoryReports.map(cat => `
                <tr>
                  <td><strong>${cat.name}</strong></td>
                  <td><strong>${cat.samplesCount}</strong></td>
                  <td>${cat.sampleShare}%</td>
                  <td>${cat.barrels} Barrels</td>
                  <td><strong>${cat.avgDrc}%</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <script>
            function switchDashSize(size) {
              var styleEl = document.getElementById('dash-page-style');
              var btnA4 = document.getElementById('dashBtnA4');
              var btnHalf = document.getElementById('dashBtnHalf');
              if (size === 'half_a4') {
                styleEl.innerHTML = '@page { size: A5 landscape; margin: 6mm 8mm; }';
                document.body.className = 'page-half_a4';
                if (btnHalf) btnHalf.className = 'paper-btn active';
                if (btnA4) btnA4.className = 'paper-btn';
              } else {
                styleEl.innerHTML = '@page { size: A4 landscape; margin: 10mm 12mm; }';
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

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      
      {/* Top Welcome & Actions Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
            <span className="text-xs uppercase tracking-widest text-emerald-400 font-bold">
              Operational Intelligence Live
            </span>
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">System Intelligence & Analytics</h1>
          <p className="text-slate-400 text-sm">
            Welcome back, <strong className="text-white">{user.name}</strong>. Real-time collection center performance and DRC certification metrics.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {(user.role === UserRole.SUPER_ADMIN || user.role === UserRole.ADMIN) && onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('users')}
              className="px-4 py-2 bg-white/10 hover:bg-white/15 text-white rounded-xl text-xs font-bold transition-all border border-white/10 flex items-center space-x-2 cursor-pointer shadow-sm"
            >
              <ICONS.UserCheck className="w-4 h-4 text-indigo-400" />
              <span>Users & Roles Access</span>
            </button>
          )}

          {/* Paper size selection */}
          <div className="flex items-center bg-slate-900 border border-white/10 rounded-xl p-1 text-xs shadow-inner">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 flex items-center gap-1">
              <ICONS.Printer className="w-3.5 h-3.5 text-indigo-400" />
              <span>Paper:</span>
            </span>
            <button
              type="button"
              onClick={() => setDashboardPaperSize('a4')}
              className={`px-2.5 py-1 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                dashboardPaperSize === 'a4' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              📄 A4
            </button>
            <button
              type="button"
              onClick={() => setDashboardPaperSize('half_a4')}
              className={`px-2.5 py-1 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                dashboardPaperSize === 'half_a4' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              📝 Half A4 (A5)
            </button>
          </div>

          <button
            type="button"
            onClick={() => handlePrintSummary(dashboardPaperSize)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-indigo-600/30 flex items-center space-x-2 cursor-pointer"
          >
            <ICONS.Printer className="w-4 h-4" />
            <span>Print Summary ({dashboardPaperSize === 'a4' ? 'A4' : 'Half A4'})</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Samples', value: totalSamples, sub: `${totalBarrels} Barrels Total`, icon: ICONS.Box, color: 'indigo' },
          { label: 'Certified Samples', value: certifiedSamples.length, sub: `${totalSamples > 0 ? ((certifiedSamples.length / totalSamples) * 100).toFixed(0) : 0}% Certification Rate`, icon: ICONS.Check, color: 'emerald' },
          { label: 'In Lab Queue', value: queuedSamples.length, sub: 'Analysis Required', icon: ICONS.Flask, color: 'pink' },
          { label: 'Active Collection Centers', value: centerReports.length, sub: `${entryPoints.length} Registered Hubs`, icon: ICONS.MapPin, color: 'blue' }
        ].map((stat, i) => (
          <GlassCard key={i} className="group hover:border-white/20 transition-all">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">{stat.label}</p>
                <p className="text-3xl font-bold font-mono text-white mt-1">{stat.value}</p>
                <p className="text-[11px] text-slate-500 mt-1 font-medium">{stat.sub}</p>
              </div>
              <div className={`w-12 h-12 rounded-2xl bg-white/5 border border-white/5 flex items-center justify-center text-indigo-400 group-hover:scale-110 transition-transform`}>
                <stat.icon className="w-6 h-6" />
              </div>
            </div>
          </GlassCard>
        ))}
      </div>

      {/* Report Navigation Tabs */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-1 border-b border-white/10">
        {[
          { id: 'CENTERS', label: `Collection Center Wise Report (${centerReports.length})`, icon: ICONS.MapPin },
          { id: 'CATEGORIES', label: 'Supplier Category Breakdown', icon: ICONS.Users },
          { id: 'LEADERBOARD', label: `Top Suppliers Leaderboard (${allRankedSuppliers.length})`, icon: ICONS.Box }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveReportTab(tab.id as any)}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center space-x-2 cursor-pointer ${
              activeReportTab === tab.id 
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' 
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* 1. COLLECTION CENTER WISE REPORT */}
      {activeReportTab === 'CENTERS' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
                <ICONS.MapPin className="w-5 h-5 text-indigo-400" />
                <span>Collection Center Wise Report</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Breakdown of volume, intake quantity, and certified DRC percentages across every intake hub.
              </p>
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              {/* Search Center */}
              <div className="relative flex-1 sm:w-64">
                <ICONS.Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={centerSearch}
                  onChange={(e) => setCenterSearch(e.target.value)}
                  placeholder="Search collection center..."
                  className="w-full bg-slate-900/80 border border-white/10 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* View Mode Toggle */}
              <div className="flex items-center bg-black/40 p-1 rounded-xl border border-white/5">
                <button
                  onClick={() => setCenterViewMode('CARDS')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    centerViewMode === 'CARDS' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Cards
                </button>
                <button
                  onClick={() => setCenterViewMode('TABLE')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    centerViewMode === 'TABLE' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Table
                </button>
              </div>
            </div>
          </div>

          {/* Card View */}
          {centerViewMode === 'CARDS' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredCenterReports.map(c => {
                const hasDrc = c.drcAvg > 0;
                const drcColor = c.drcAvg >= 80 ? 'emerald' : c.drcAvg >= 70 ? 'indigo' : 'amber';

                return (
                  <GlassCard key={c.id} className="relative group hover:border-indigo-500/40 transition-all">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center space-x-3">
                        <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 font-bold font-mono">
                          {c.code}
                        </div>
                        <div>
                          <h3 className="text-base font-bold text-white group-hover:text-indigo-300 transition-colors">
                            {c.name}
                          </h3>
                          <span className="text-[10px] text-slate-500 font-mono">
                            {c.recentDate ? `Latest: ${c.recentDate}` : 'No collections yet'}
                          </span>
                        </div>
                      </div>

                      <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider font-mono ${
                        c.totalSamples > 0 ? 'bg-white/5 text-slate-400 border border-white/10' : 'bg-white/5 text-slate-500'
                      }`}>
                        {c.totalBarrels} Barrels
                      </span>
                    </div>

                    {/* Stats Matrix: Samples Count as Primary Highlight */}
                    <div className="grid grid-cols-2 gap-3 mb-4 bg-slate-950/40 p-3 rounded-xl border border-white/5">
                      <div>
                        <span className="text-[10px] text-indigo-400 font-bold uppercase tracking-wider block">
                          Total Samples
                        </span>
                        <p className="text-2xl font-bold font-mono text-white mt-0.5">
                          {c.totalSamples} <span className="text-xs text-indigo-300 font-sans font-normal">Samples</span>
                        </p>
                        <p className="text-[10px] text-slate-500 mt-0.5 font-medium">
                          {c.certifiedCount} cert • {c.pendingCount} pending
                        </p>
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                          Average DRC
                        </span>
                        <p className={`text-2xl font-bold font-mono mt-0.5 ${
                          hasDrc ? (c.drcAvg >= 80 ? 'text-emerald-400' : 'text-indigo-300') : 'text-slate-500'
                        }`}>
                          {hasDrc ? `${c.drcAvg}%` : 'Pending'}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-0.5 font-medium">
                          {hasDrc ? 'Certified average' : 'Awaiting lab tests'}
                        </p>
                      </div>
                    </div>

                    {/* Category Breakdown Chips */}
                    <div className="flex items-center justify-between text-[11px] pt-3 border-t border-white/5 text-slate-400">
                      <span>RPS: <strong className="text-blue-300">{c.categories.rps}</strong></span>
                      <span>Sub: <strong className="text-purple-300">{c.categories.sub}</strong></span>
                      <span>Ind: <strong className="text-emerald-300">{c.categories.ind}</strong></span>
                      <span className="text-slate-400">
                        Total: <strong className="text-white">{c.totalSamples}</strong>
                      </span>
                    </div>
                  </GlassCard>
                );
              })}
            </div>
          )}

          {/* Table View */}
          {centerViewMode === 'TABLE' && (
            <GlassCard title="Collection Centers Performance Ledger">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-white/[0.02]">
                      <th className="px-4 py-3">Center Name</th>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3 text-center">Total Samples</th>
                      <th className="px-4 py-3 text-center">Certified Samples</th>
                      <th className="px-4 py-3 text-center">Pending Lab</th>
                      <th className="px-4 py-3 text-center">Total Barrels</th>
                      <th className="px-4 py-3 text-center">Average DRC (%)</th>
                      <th className="px-4 py-3">Suppliers Mix</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-xs">
                    {filteredCenterReports.map(c => (
                      <tr key={c.id} className="hover:bg-white/5 transition-colors">
                        <td className="px-4 py-3 font-semibold text-white">
                          📍 {c.name}
                        </td>
                        <td className="px-4 py-3 font-mono text-indigo-400 font-bold">
                          {c.code}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="px-2.5 py-1 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 font-mono font-bold">
                            {c.totalSamples}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="text-emerald-400 font-semibold">{c.certifiedCount}</span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="text-pink-400 font-semibold">{c.pendingCount}</span>
                        </td>
                        <td className="px-4 py-3 text-center font-mono text-slate-400 text-xs">
                          {c.totalBarrels} Bbls
                        </td>
                        <td className="px-4 py-3 text-center">
                          {c.drcAvg > 0 ? (
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-mono font-bold">
                              {c.drcAvg}%
                            </span>
                          ) : (
                            <span className="text-slate-500 italic">Pending</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[11px] text-slate-400">
                          <span className="text-blue-300 mr-2">RPS: {c.categories.rps}</span>
                          <span className="text-purple-300 mr-2">Sub: {c.categories.sub}</span>
                          <span className="text-emerald-300">Ind: {c.categories.ind}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </GlassCard>
          )}
        </div>
      )}

      {/* 2. SUPPLIER CATEGORY REPORT */}
      {activeReportTab === 'CATEGORIES' && (
        <div className="space-y-6">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
              <ICONS.Users className="w-5 h-5 text-indigo-400" />
              <span>Supplier Category Breakdown Report</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Comparing volume share, sample flow, and certified quality between Individual Suppliers, RPS Companies, and Sub-Suppliers.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {categoryReports.map(cat => (
              <GlassCard key={cat.id} className="relative overflow-hidden">
                <div className="flex items-center justify-between mb-4">
                  <span className={`px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider ${
                    cat.id === 'INDIVIDUAL' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                    cat.id === 'RPS' ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30' :
                    'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                  }`}>
                    {cat.name}
                  </span>
                  <span className="text-xs text-indigo-300 font-mono font-bold bg-indigo-500/10 px-2 py-0.5 rounded-lg border border-indigo-500/20">
                    {cat.sampleShare}% Sample Share
                  </span>
                </div>

                <div className="space-y-4">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
                      Total Samples Received
                    </span>
                    <p className="text-3xl font-mono font-bold text-white mt-1">
                      {cat.samplesCount} <span className="text-sm font-sans text-indigo-400 font-normal">Samples</span>
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {cat.barrels} total barrels • {cat.volumeShare}% volume share
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 bg-slate-950/40 p-3 rounded-xl border border-white/5 text-xs">
                    <div>
                      <span className="text-slate-500 block">Total Barrels:</span>
                      <strong className="text-slate-300 font-mono text-sm">{cat.barrels} Bbls</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Average DRC:</span>
                      <strong className="text-emerald-400 font-mono text-sm">{cat.avgDrc}%</strong>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>Certified Rate:</span>
                      <span className="font-bold text-white">{cat.certifiedCount} / {cat.samplesCount}</span>
                    </div>
                    <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden border border-white/5">
                      <div 
                        className="bg-indigo-500 h-full rounded-full" 
                        style={{ width: `${cat.samplesCount > 0 ? (cat.certifiedCount / cat.samplesCount) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                </div>
              </GlassCard>
            ))}
          </div>
        </div>
      )}

      {/* 3. TOP SUPPLIERS LEADERBOARD WITH SEPARATE CATEGORY SUB-TABS */}
      {activeReportTab === 'LEADERBOARD' && (
        <div className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
                <ICONS.Box className="w-5 h-5 text-indigo-400" />
                <span>Top Suppliers Leaderboard</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Performance rankings by intake volume (barrels) and certified average DRC purity.
              </p>
            </div>

            {/* Quick Supplier Search inside Leaderboard */}
            <div className="relative w-full md:w-64">
              <ICONS.Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={leaderboardSearch}
                onChange={(e) => setLeaderboardSearch(e.target.value)}
                placeholder="Search supplier name..."
                className="w-full bg-slate-900/80 border border-white/10 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Sub-tabs for Each Category */}
          <div className="flex items-center space-x-2 overflow-x-auto pb-1 bg-black/30 p-1.5 rounded-2xl border border-white/5">
            {[
              { id: 'ALL', label: 'All Suppliers', count: supplierCategoryCounts.ALL, badgeColor: 'bg-white/10 text-white' },
              { id: 'INDIVIDUAL', label: 'Individual Suppliers', count: supplierCategoryCounts.INDIVIDUAL, badgeColor: 'bg-emerald-500/20 text-emerald-300' },
              { id: 'RPS', label: 'RPS Companies', count: supplierCategoryCounts.RPS, badgeColor: 'bg-blue-500/20 text-blue-300' },
              { id: 'RPS_INDIVIDUAL', label: 'Sub-Suppliers', count: supplierCategoryCounts.RPS_INDIVIDUAL, badgeColor: 'bg-purple-500/20 text-purple-300' }
            ].map(subTab => {
              const isActive = leaderboardCategory === subTab.id;
              return (
                <button
                  key={subTab.id}
                  onClick={() => setLeaderboardCategory(subTab.id as any)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center space-x-2 cursor-pointer ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span>{subTab.label}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                    isActive ? 'bg-white/20 text-white' : subTab.badgeColor
                  }`}>
                    {subTab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <GlassCard title={`${leaderboardCategory === 'ALL' ? 'All Top' : leaderboardCategory === 'INDIVIDUAL' ? 'Individual' : leaderboardCategory === 'RPS' ? 'RPS' : 'Sub-Supplier'} Rankings (${filteredTopSuppliers.length})`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-white/[0.02]">
                    <th className="px-4 py-3 w-16 text-center">Rank</th>
                    <th className="px-4 py-3">Supplier Name</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-center">Total Samples</th>
                    <th className="px-4 py-3 text-center">Barrels Received</th>
                    <th className="px-4 py-3 text-center">Average Certified DRC (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-xs">
                  {filteredTopSuppliers.map((s, idx) => {
                    const avgNum = parseFloat(s.avgDrc);
                    const hasDrc = !isNaN(avgNum) && avgNum > 0;
                    return (
                      <tr key={`${s.type}_${s.name}`} className="hover:bg-white/5 transition-colors">
                        <td className="px-4 py-3 text-center font-mono font-bold">
                          {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                        </td>
                        <td className="px-4 py-3 font-semibold text-white">
                          <div className="flex items-center space-x-2">
                            <span className="w-7 h-7 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs font-bold font-mono text-indigo-300">
                              {s.name.charAt(0).toUpperCase()}
                            </span>
                            <span>{s.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                            s.type === 'INDIVIDUAL' 
                              ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30' 
                              : s.type === 'RPS' 
                                ? 'bg-blue-500/10 text-blue-300 border border-blue-500/30' 
                                : 'bg-purple-500/10 text-purple-300 border border-purple-500/30'
                          }`}>
                            {s.type === 'INDIVIDUAL' ? 'Individual' : s.type === 'RPS' ? 'RPS Company' : 'Sub-Supplier'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="px-3 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-200 font-mono font-bold text-sm inline-block shadow-sm">
                            {s.samples} <span className="text-[11px] font-normal text-indigo-300">samples</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center font-mono text-slate-400">
                          {s.barrels} Bbls
                        </td>
                        <td className="px-4 py-3 text-center">
                          {hasDrc ? (
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-mono font-bold">
                              {s.avgDrc}%
                            </span>
                          ) : (
                            <span className="text-slate-500 italic">Pending Lab</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredTopSuppliers.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500 italic">
                        No suppliers found matching the selected category or search filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </div>
      )}

      {/* Admin User Management */}
      {(user.role === UserRole.SUPER_ADMIN || user.role === UserRole.ADMIN) && (
        <GlassCard title="Pending User Approvals" subtitle="New access requests requiring verification & assignment">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-slate-500 text-xs font-bold uppercase tracking-widest border-b border-white/5">
                  <th className="px-4 py-4">User</th>
                  <th className="px-4 py-4">Role</th>
                  <th className="px-4 py-4">Assignment / Charge</th>
                  <th className="px-4 py-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {users.filter(u => u.status === UserStatus.PENDING).map(u => (
                  <tr key={u.id} className="text-sm group hover:bg-white/5 transition-colors">
                    <td className="px-4 py-4">
                      <div>
                        <p className="font-semibold text-white">{u.name}</p>
                        <p className="text-xs text-slate-500">@{u.username} • {u.mobile}</p>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span className="px-2 py-1 rounded-md bg-white/5 text-slate-400 text-[10px] font-bold uppercase tracking-wider">{u.role}</span>
                    </td>
                    <td className="px-4 py-4">
                      {u.role === UserRole.DATA_ENTRY ? (
                        <select 
                          value={approvals[u.id] || ''} 
                          onChange={(e) => setApprovals(prev => ({...prev, [u.id]: e.target.value}))}
                          className="bg-slate-900 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-indigo-500 transition-all"
                        >
                          <option value="">Assign Entry Point...</option>
                          {entryPoints.map(ep => (
                            <option key={ep.id} value={ep.id}>{ep.name} ({ep.code})</option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-slate-600 italic text-xs">No assignment needed</span>
                      )}
                    </td>
                    <td className="px-4 py-4 text-right space-x-2">
                      <button 
                        onClick={() => handleApproveUser(u.id, UserStatus.APPROVED)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500 text-white text-xs font-semibold transition-all border border-emerald-500/20 shadow-lg shadow-emerald-500/10 cursor-pointer"
                      >
                        Approve
                      </button>
                      <button 
                        onClick={() => handleApproveUser(u.id, UserStatus.REJECTED)}
                        className="px-3 py-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500 text-white text-xs font-semibold transition-all border border-red-500/20 cursor-pointer"
                      >
                        Deny
                      </button>
                    </td>
                  </tr>
                ))}
                {users.filter(u => u.status === UserStatus.PENDING).length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500 italic text-xs">No pending requests at this time</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {onNavigate && (
            <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between">
              <span className="text-xs text-slate-400">
                Configure roles, accessible navigation tabs, and visible table columns for all team members.
              </span>
              <button
                type="button"
                onClick={() => onNavigate('users')}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md shadow-indigo-600/30 flex items-center space-x-1.5 cursor-pointer"
              >
                <ICONS.Plus className="w-3.5 h-3.5" />
                <span>Add User & Configure Permissions</span>
              </button>
            </div>
          )}
        </GlassCard>
      )}

    </div>
  );
};

export default Dashboard;
