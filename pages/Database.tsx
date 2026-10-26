import React, { useState, useEffect } from 'react';
import { db } from '../services/mockDb';
import GlassCard from '../components/GlassCard';
import { ICONS } from '../constants';
import { 
  getSpreadsheetId, 
  setSpreadsheetId, 
  getWebAppUrl, 
  setWebAppUrl, 
  testWebAppConnection, 
  APPS_SCRIPT_CODE,
  ConnectionTestResult 
} from '../services/sheetService';

const Database: React.FC = () => {
  const [activeView, setActiveView] = useState('samples');
  const [data, setData] = useState<any[]>([]);
  const [status, setStatus] = useState<{ type: 'idle' | 'loading' | 'error' | 'success', msg: string }>({ type: 'idle', msg: '' });

  // Config state
  const [sheetId, setLocalSheetId] = useState(getSpreadsheetId());
  const [webAppUrl, setLocalWebAppUrl] = useState(getWebAppUrl());
  const [isSavedConfig, setIsSavedConfig] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [showScriptModal, setShowScriptModal] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    refresh();
    // Run an initial connection diagnostic in the background
    handleTestConnection(false);
  }, [activeView]);

  const refresh = () => {
    switch(activeView) {
      case 'users': setData(db.getUsers()); break;
      case 'rps': setData(db.getRPS()); break;
      case 'individuals': setData(db.getIndividuals()); break;
      case 'sub_suppliers': setData(db.getSubSuppliers()); break;
      case 'samples': setData(db.getSamples()); break;
      case 'points': setData(db.getEntryPoints()); break;
    }
  };

  const handleSaveConfig = () => {
    setSpreadsheetId(sheetId);
    setWebAppUrl(webAppUrl);
    setIsSavedConfig(true);
    setTimeout(() => setIsSavedConfig(false), 2500);
    handleTestConnection(true);
  };

  const handleTestConnection = async (manual: boolean = true) => {
    if (manual) setIsTesting(true);
    const result = await testWebAppConnection(webAppUrl);
    setTestResult(result);
    if (manual) setIsTesting(false);
  };

  const handlePull = async () => {
    setStatus({ type: 'loading', msg: 'Pulling records from Google Sheets (Safe merge active)...' });
    const success = await db.syncWithSpreadsheet();
    if (success) {
      setStatus({ type: 'success', msg: 'Data successfully synchronized. Local records preserved.' });
      refresh();
    } else {
      setStatus({ type: 'error', msg: 'Sync failed. Ensure your Google Sheet is shared with "Anyone with the link can view".' });
    }
    setTimeout(() => setStatus({ type: 'idle', msg: '' }), 4000);
  };

  const handlePush = async () => {
    setStatus({ type: 'loading', msg: 'Pushing all local tables to Google Sheets...' });
    const { success, details } = await db.syncToCloud();
    const failedSheets = Object.entries(details).filter(([, ok]) => !ok).map(([name]) => name);
    
    if (success) {
      setStatus({ type: 'success', msg: 'All records pushed to Google Sheets successfully.' });
    } else {
      setStatus({ 
        type: 'error', 
        msg: `Push finished with errors (${failedSheets.length > 0 ? failedSheets.join(', ') : 'Check Web App URL permissions'}).` 
      });
    }
    setTimeout(() => setStatus({ type: 'idle', msg: '' }), 5000);
  };

  const copyScriptCode = () => {
    navigator.clipboard.writeText(APPS_SCRIPT_CODE);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">System Core & Database</h1>
          <p className="text-slate-400">Manage Google Sheets cloud connection, sync state, and cached records.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button 
            onClick={handlePull}
            className="px-4 py-2 bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 rounded-xl hover:bg-indigo-500 hover:text-white transition-all font-bold text-xs flex items-center space-x-2 cursor-pointer"
          >
            <ICONS.Search className="w-4 h-4" />
            <span>Pull from Cloud</span>
          </button>
          <button 
            onClick={handlePush}
            className="px-4 py-2 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-xl hover:bg-emerald-500 hover:text-white transition-all font-bold text-xs flex items-center space-x-2 cursor-pointer"
          >
            <ICONS.Send className="w-4 h-4" />
            <span>Force Push to Cloud</span>
          </button>
          <button 
            onClick={() => { if(confirm('Reset all local cached records? Make sure cloud sync is updated first.')) { db.clearAllData(); window.location.reload(); } }}
            className="px-4 py-2 bg-red-500/10 text-red-400 border border-red-500/20 rounded-xl hover:bg-red-500 hover:text-white transition-all font-bold text-xs flex items-center space-x-2 cursor-pointer"
          >
            <ICONS.Trash className="w-4 h-4" />
            <span>Reset Cache</span>
          </button>
        </div>
      </div>

      {/* Global Status Banner */}
      {status.type !== 'idle' && (
        <div className={`p-4 rounded-2xl text-sm font-medium border animate-in slide-in-from-top-4 duration-300 ${
          status.type === 'loading' ? 'bg-indigo-500/10 border-indigo-500/20 text-indigo-300' :
          status.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' :
          'bg-red-500/10 border-red-500/20 text-red-300'
        }`}>
          <div className="flex items-center space-x-3">
            {status.type === 'loading' && <div className="w-4 h-4 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />}
            <span>{status.msg}</span>
          </div>
        </div>
      )}

      {/* Cloud Integration & Apps Script Diagnostic Card */}
      <GlassCard title="Google Database Configuration & Diagnostics">
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Google Spreadsheet ID */}
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 block mb-1.5">
                Google Spreadsheet ID
              </label>
              <div className="flex gap-2">
                <input 
                  type="text"
                  value={sheetId}
                  onChange={(e) => setLocalSheetId(e.target.value)}
                  placeholder="e.g. 1O6Yqy5cCgGn_RbixEvQUpC75Vg4uU1uH5AGMBiJQP-0"
                  className="flex-1 bg-slate-900/60 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                <a
                  href={`https://docs.google.com/spreadsheets/d/${sheetId}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-xs text-slate-300 font-medium flex items-center space-x-1 transition-colors"
                >
                  <span>Open Sheet</span>
                  <span>↗</span>
                </a>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Make sure the spreadsheet sharing is set to <strong className="text-slate-400">"Anyone with the link can view"</strong> so the app can read records.
              </p>
            </div>

            {/* Google Apps Script Web App URL */}
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 block mb-1.5">
                Google Apps Script Web App URL (Saves newly added entries)
              </label>
              <div className="flex gap-2">
                <input 
                  type="text"
                  value={webAppUrl}
                  onChange={(e) => setLocalWebAppUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="flex-1 bg-slate-900/60 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={handleSaveConfig}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  {isSavedConfig ? 'Saved!' : 'Save'}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Must end with <code className="text-indigo-300">/exec</code>. This webhook writes new records into your spreadsheet tabs.
              </p>
            </div>
          </div>

          {/* Diagnostic & Action Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleTestConnection(true)}
                disabled={isTesting}
                className="px-3.5 py-1.5 bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 rounded-lg text-xs font-semibold flex items-center space-x-2 transition-colors cursor-pointer"
              >
                {isTesting ? (
                  <>
                    <div className="w-3 h-3 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
                    <span>Testing...</span>
                  </>
                ) : (
                  <>
                    <span>⚡</span>
                    <span>Test Web App Connection</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowScriptModal(true)}
                className="px-3.5 py-1.5 bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-colors cursor-pointer"
              >
                <span>📜</span>
                <span>View Google Apps Script Code</span>
              </button>
            </div>

            {/* Live Connection Status Badge */}
            {testResult && (
              <div className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-2 ${
                testResult.ok 
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' 
                  : testResult.status === 403 
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-300' 
                    : 'bg-red-500/10 border-red-500/30 text-red-300'
              }`}>
                <span className={`w-2 h-2 rounded-full ${
                  testResult.ok ? 'bg-emerald-400 animate-pulse' : testResult.status === 403 ? 'bg-amber-400' : 'bg-red-400'
                }`} />
                <span>
                  {testResult.ok 
                    ? 'Web App Connected & Online' 
                    : testResult.status === 403 
                      ? 'HTTP 403 Forbidden: Apps Script Access Restricted' 
                      : testResult.message}
                </span>
              </div>
            )}
          </div>

          {/* Alert if 403 Forbidden is detected */}
          {testResult && testResult.status === 403 && (
            <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-200 space-y-2">
              <div className="flex items-center gap-2 font-bold text-amber-300 text-sm">
                <span>⚠️ Why Newly Added Entries Are Not Saving:</span>
              </div>
              <p>
                Google returned <strong>HTTP 403 Forbidden</strong> on your Web App endpoint. This happens when the Google Apps Script deployment setting is set to <em>"Only myself"</em> or restricted, preventing web requests from writing data.
              </p>
              <div className="bg-slate-950/60 p-3 rounded-lg border border-amber-500/20 font-mono text-[11px] text-slate-300 space-y-1">
                <div className="font-semibold text-amber-400 mb-1">To solve this in 30 seconds:</div>
                <div>1. In Google Sheets, click <strong>Extensions &gt; Apps Script</strong>.</div>
                <div>2. At the top right, click <strong>Deploy &gt; Manage deployments</strong>.</div>
                <div>3. Click the <strong>Edit (pencil)</strong> icon on your active Web App deployment.</div>
                <div>4. Change <strong>"Who has access"</strong> to: <span className="text-emerald-400 font-bold underline">Anyone</span>.</div>
                <div>5. Click <strong>Deploy</strong> (authorize if asked), then copy the new Web App URL and paste it above!</div>
              </div>
            </div>
          )}
        </div>
      </GlassCard>

      {/* GitHub Repository & Source Code Export Card */}
      <GlassCard title="GitHub Connection & Source Code Export">
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 bg-slate-900/60 border border-white/5 rounded-2xl">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-slate-800 border border-white/10 flex items-center justify-center text-white">
                <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
                </svg>
              </div>
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <span>Git Repository Status:</span>
                  <span className="px-2 py-0.5 text-[10px] uppercase font-bold tracking-wider rounded-md bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    Initialized (Branch: main)
                  </span>
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Complete laboratory codebase committed and packaged. Ready for GitHub push or instant download.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <a
                href="/sahyadri-drc-lab-source.zip"
                download="sahyadri-drc-lab-source.zip"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-indigo-600/30 flex items-center gap-2 cursor-pointer"
              >
                <span>📦</span>
                <span>Download Source Code (.ZIP)</span>
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 bg-slate-950/40 border border-white/5 rounded-xl space-y-2">
              <div className="font-bold text-indigo-400 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                <span>🤖</span>
                <span>Push Automatically via AI Assistant</span>
              </div>
              <p className="text-slate-300">
                Simply paste your GitHub details in the chat window:
              </p>
              <ul className="list-disc list-inside text-slate-400 space-y-1 pl-1">
                <li>Your GitHub Repo URL (e.g. <code className="text-slate-300">https://github.com/user/repo.git</code>)</li>
                <li>Your GitHub Personal Access Token (classic with <code className="text-slate-300">repo</code> scope)</li>
              </ul>
              <p className="text-slate-400 text-[11px] italic">
                The assistant will execute the terminal push and link your GitHub repository immediately.
              </p>
            </div>

            <div className="p-4 bg-slate-950/40 border border-white/5 rounded-xl space-y-2">
              <div className="font-bold text-slate-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                <span>💻</span>
                <span>Push Manually via Terminal</span>
              </div>
              <p className="text-slate-300">
                If you have Git installed on your computer:
              </p>
              <pre className="p-2 bg-slate-900 border border-white/5 rounded-lg text-slate-300 font-mono text-[10px] overflow-x-auto select-all">
git remote add origin https://github.com/&lt;user&gt;/&lt;repo&gt;.git{'\n'}git push -u origin main
              </pre>
              <p className="text-slate-400 text-[11px]">
                Or upload the downloaded ZIP directly into GitHub by clicking "Add file" &gt; "Upload files".
              </p>
            </div>
          </div>
        </div>
      </GlassCard>


      {/* Code Modal */}
      {showScriptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-slate-900 border border-white/10 rounded-2xl max-w-3xl w-full p-6 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div>
                <h3 className="text-lg font-bold text-white">Google Apps Script Web App Bridge</h3>
                <p className="text-xs text-slate-400">Paste this script into Extensions &gt; Apps Script in your Google Spreadsheet.</p>
              </div>
              <button
                onClick={() => setShowScriptModal(false)}
                className="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-white/5 transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="my-4 flex-1 overflow-y-auto">
              <pre className="bg-slate-950 p-4 rounded-xl border border-white/5 text-[11px] font-mono text-emerald-400 overflow-x-auto whitespace-pre leading-relaxed">
                {APPS_SCRIPT_CODE}
              </pre>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-white/10">
              <span className="text-xs text-slate-400">
                Remember: Set <strong>"Who has access"</strong> to <strong>"Anyone"</strong> when deploying!
              </span>
              <div className="flex gap-2">
                <button
                  onClick={copyScriptCode}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-indigo-600/30 flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{copiedCode ? '✓ Copied!' : '📋 Copy Script Code'}</span>
                </button>
                <button
                  onClick={() => setShowScriptModal(false)}
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tabs for Table View */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-2">
        {[
          { id: 'samples', label: `Samples (${db.getSamples().length})` },
          { id: 'rps', label: `RPS Companies (${db.getRPS().length})` },
          { id: 'sub_suppliers', label: `Sub-Suppliers (${db.getSubSuppliers().length})` },
          { id: 'individuals', label: `Individuals (${db.getIndividuals().length})` },
          { id: 'points', label: `Entry Points (${db.getEntryPoints().length})` },
          { id: 'users', label: `Users (${db.getUsers().length})` }
        ].map(view => (
          <button
            key={view.id}
            onClick={() => setActiveView(view.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${
              activeView === view.id ? 'bg-indigo-600 text-white shadow-lg' : 'bg-white/5 text-slate-400 hover:text-white'
            }`}
          >
            {view.label}
          </button>
        ))}
      </div>

      {/* Data Table */}
      <GlassCard title={`Cached Data: ${activeView.toUpperCase()}`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-white/5 text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em]">
                {data.length > 0 && Object.keys(data[0]).map(key => (
                  <th key={key} className="px-4 py-3">{key}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data.map((item, i) => (
                <tr key={i} className="hover:bg-white/5 transition-colors">
                  {Object.values(item).map((val: any, j) => (
                    <td key={j} className="px-4 py-3 text-xs text-slate-300 font-mono">
                      {val === undefined || val === null ? <span className="text-slate-600 italic">null</span> : String(val)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {data.length === 0 && (
            <div className="text-center py-16 text-slate-500 italic text-sm">
              No records in local database for this category.
            </div>
          )}
        </div>
      </GlassCard>
    </div>
  );
};

export default Database;
