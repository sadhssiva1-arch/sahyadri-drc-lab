import React, { useState, useEffect } from 'react';
import { db } from '../services/mockDb';
import { Sample, SampleStatus, EntryPoint, User, UserRole } from '../types';
import GlassCard from '../components/GlassCard';
import { ICONS, APP_NAME, OFFICIAL_REPORT_HEADER, OfficialReportHeader, getOfficialReportHeaderHtml } from '../constants';

type SortDirection = 'CODE_ASC' | 'CODE_DESC' | 'DATE_DESC' | 'DATE_ASC' | 'BARRELS_DESC' | 'SORT_INDIVIDUAL_FIRST' | 'SORT_RPS_FIRST' | 'SORT_SUB_FIRST';
type QueueFilter = 'QUEUED' | 'PUBLISHED' | 'ALL';
type SupplierListFilter = 'ALL' | 'INDIVIDUAL' | 'RPS' | 'RPS_INDIVIDUAL';

const DRAFTS_STORAGE_KEY = 'nexus_lab_drafts';

// Load saved in-progress drafts from localStorage
const loadDrafts = (): Record<string, { drc: number | '', remark: string }> => {
  try {
    const raw = localStorage.getItem(DRAFTS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

// Persist drafts to localStorage
const saveDraftsToStorage = (drafts: Record<string, { drc: number | '', remark: string }>) => {
  try {
    localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
  } catch {
    // Ignore storage quota
  }
};

interface LabProps {
  currentUser?: User;
}

const Lab: React.FC<LabProps> = ({ currentUser }) => {
  // Check if logged in user is a Lab Technician
  const isLabTechnician = currentUser?.role === UserRole.LAB;
  
  // For Admins/Super Admins: allow toggling Blind Testing preview
  const [blindModePreview, setBlindModePreview] = useState<boolean>(false);
  const isBlindTesting = isLabTechnician || blindModePreview;

  // View Mode: Classic Form Display (Laboratory Register / Bench Table) vs Card Display
  const [viewMode, setViewMode] = useState<'classic' | 'card'>('classic');

  const isColVisible = (colId: string) => {
    // When logged in as Lab Technician (or Blind Testing mode active), strictly hide supplier name, barrels/quantity, supplier contact, and dates!
    if (isBlindTesting && (
      colId === 'supplierName' || 
      colId === 'barrels' || 
      colId === 'supplierType' || 
      colId === 'mobile' ||
      colId === 'sampleDate' ||
      colId === 'liftingDate' ||
      colId === 'resultDate'
    )) {
      return false;
    }
    if (!currentUser || currentUser.role === UserRole.SUPER_ADMIN) return true;
    if (!currentUser.allowedColumns || currentUser.allowedColumns.length === 0) return true;
    return currentUser.allowedColumns.includes(colId);
  };

  const [allSamples, setAllSamples] = useState<Sample[]>([]);
  const [entryPoints, setEntryPoints] = useState<EntryPoint[]>([]);
  
  // Persistent Draft State (Guarantees zero data loss while typing)
  const [editingResults, setEditingResults] = useState<Record<string, { drc: number | '', remark: string }>>(loadDrafts());
  
  // Filtering & Sorting State
  const [searchCode, setSearchCode] = useState<string>('');
  const [selectedCenter, setSelectedCenter] = useState<string>('');
  const [selectedSupplierList, setSelectedSupplierList] = useState<SupplierListFilter>('ALL');
  const [sortDirection, setSortDirection] = useState<SortDirection>('CODE_ASC');
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('QUEUED');

  // Bulk Selection & Publishing State
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [commonDrc, setCommonDrc] = useState<string>('');
  const [commonRemark, setCommonRemark] = useState<string>('');
  const [bulkSuccessMsg, setBulkSuccessMsg] = useState<string>('');

  // Code-Wise Report State (Code From to Last Code Entered)
  const [isCodeReportModalOpen, setIsCodeReportModalOpen] = useState<boolean>(false);
  const [codeFrom, setCodeFrom] = useState<string>('');
  const [codeTo, setCodeTo] = useState<string>('');
  const [codeReportPaperSize, setCodeReportPaperSize] = useState<'a4' | 'half_a4'>('a4');
  const [codeReportStatusFilter, setCodeReportStatusFilter] = useState<'ALL' | 'QUEUED' | 'PUBLISHED'>('ALL');
  const [codeReportCenter, setCodeReportCenter] = useState<string>('');
  const [codeReportSort, setCodeReportSort] = useState<'CODE_ASC' | 'CODE_DESC' | 'SORT_INDIVIDUAL_FIRST' | 'SORT_RPS_FIRST' | 'SORT_SUB_FIRST' | 'DRC_DESC' | 'DRC_ASC' | 'DATE_DESC' | 'DATE_ASC'>('CODE_ASC');
  const [codeReportSampleList, setCodeReportSampleList] = useState<'ALL' | 'INDIVIDUAL' | 'RPS' | 'RPS_INDIVIDUAL'>('ALL');
  const [codeReportLayout, setCodeReportLayout] = useState<'row_by_row' | 'col_by_col'>('row_by_row');
  const [codeReportActiveTab, setCodeReportActiveTab] = useState<'inspection' | 'sheet' | 'table'>('inspection');
  const [isCodeReportPreviewOpen, setIsCodeReportPreviewOpen] = useState<boolean>(false);

  useEffect(() => {
    // 1. Pause background auto-pull while on the Lab page to prevent background sync from wiping inputs
    db.stopAutoPull();

    // 2. Load samples & preserve drafts
    refresh();

    // 3. Resume auto-pull when leaving the Lab page
    return () => {
      db.startAutoPull();
    };
  }, []);

  const refresh = () => {
    const list = db.getSamples();
    setAllSamples(list);
    setEntryPoints(db.getEntryPoints());

    // Merge without wiping any active user drafts!
    setEditingResults(prev => {
      const savedDrafts = loadDrafts();
      const current = { ...savedDrafts, ...prev };
      
      list.forEach(s => {
        // If not already being edited in draft, populate with existing certified value or blank
        if (current[s.id] === undefined) {
          current[s.id] = { 
            drc: s.drc !== undefined ? s.drc : '', 
            remark: s.remark || '' 
          };
        }
      });
      return current;
    });
  };

  // Immediate save on keystroke: updates draft state & localStorage
  const updateField = (id: string, field: 'drc' | 'remark', value: any) => {
    setEditingResults(prev => {
      const next = {
        ...prev,
        [id]: {
          drc: field === 'drc' ? value : (prev[id]?.drc ?? ''),
          remark: field === 'remark' ? value : (prev[id]?.remark ?? '')
        }
      };
      saveDraftsToStorage(next);
      return next;
    });
  };

  // ONLY adds data to database when user clicks Publish
  const publishResult = (id: string) => {
    const data = editingResults[id];
    if (data?.drc === '' || data?.drc === undefined || isNaN(Number(data.drc))) {
      alert('Please enter a valid DRC Percentage value before publishing.');
      return;
    }

    const sample = allSamples.find(s => s.id === id);
    if (sample) {
      // 1. Commit to database & cloud ONLY ON PUBLISH
      db.saveSample({
        ...sample,
        status: SampleStatus.RESULT_READY,
        drc: Number(data.drc),
        remark: data.remark || '',
        resultDate: Date.now()
      });

      // 2. Remove published sample from drafts storage
      setEditingResults(prev => {
        const next = { ...prev };
        delete next[id];
        saveDraftsToStorage(next);
        return next;
      });

      refresh();
      showToast(`✓ Results certified & published for sample ${sample.code} (DRC: ${data.drc}%)`);
    }
  };

  const showToast = (msg: string) => {
    setBulkSuccessMsg(msg);
    setTimeout(() => setBulkSuccessMsg(''), 4500);
  };

  // Selection handlers
  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllFiltered = () => {
    if (selectedIds.size === filteredSamples.length && filteredSamples.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredSamples.map(s => s.id)));
    }
  };

  const deselectAll = () => {
    setSelectedIds(new Set());
  };

  // Apply Common DRC & Remark to all selected samples
  const applyCommonDrcToSelected = () => {
    if (commonDrc === '' || isNaN(Number(commonDrc))) {
      alert('Please enter a valid common DRC percentage (e.g. 78.50)');
      return;
    }
    const val = Number(commonDrc);
    setEditingResults(prev => {
      const next = { ...prev };
      selectedIds.forEach(id => {
        next[id] = {
          drc: val,
          remark: commonRemark.trim() || next[id]?.remark || ''
        };
      });
      saveDraftsToStorage(next);
      return next;
    });
  };

  // ONLY adds data to database when user confirms Bulk Publish
  const handleConfirmBulkPublish = () => {
    if (selectedIds.size === 0) return;

    const selectedSamples = allSamples.filter(s => selectedIds.has(s.id));
    const missingDrc = selectedSamples.filter(s => {
      const d = editingResults[s.id];
      return !d || d.drc === '' || isNaN(Number(d.drc));
    });

    if (missingDrc.length > 0) {
      alert(`Cannot bulk publish: ${missingDrc.length} sample(s) do not have a valid DRC Percentage value.`);
      return;
    }

    // 1. Commit all to database & cloud ONLY ON BULK PUBLISH
    const updatedSamples: Sample[] = selectedSamples.map(s => {
      const d = editingResults[s.id];
      return {
        ...s,
        status: SampleStatus.RESULT_READY,
        drc: Number(d.drc),
        remark: d.remark || s.remark || '',
        resultDate: Date.now()
      };
    });

    db.saveSamples(updatedSamples);

    // 2. Remove published samples from drafts storage
    setEditingResults(prev => {
      const next = { ...prev };
      selectedSamples.forEach(s => delete next[s.id]);
      saveDraftsToStorage(next);
      return next;
    });

    refresh();
    setSelectedIds(new Set());
    setIsBulkModalOpen(false);
    setCommonDrc('');
    setCommonRemark('');
    showToast(`✓ Successfully published results for ${updatedSamples.length} samples in bulk!`);
  };

  // Distinct collection centers
  const availableCenters = React.useMemo(() => {
    const centers = new Set<string>();
    entryPoints.forEach(ep => {
      if (ep.name) centers.add(ep.name);
    });
    allSamples.forEach(s => {
      if (s.entryPoint) centers.add(s.entryPoint);
    });
    return Array.from(centers).sort();
  }, [entryPoints, allSamples]);

  // Combined Dropdown Value: Links Sort & Exclusive List Selection
  const currentSelectValue = React.useMemo(() => {
    if (selectedSupplierList === 'INDIVIDUAL') return 'LIST_INDIVIDUAL';
    if (selectedSupplierList === 'RPS') return 'LIST_RPS';
    if (selectedSupplierList === 'RPS_INDIVIDUAL') return 'LIST_SUB';
    if (sortDirection === 'SORT_INDIVIDUAL_FIRST') return 'SORT_INDIVIDUAL_FIRST';
    if (sortDirection === 'SORT_RPS_FIRST') return 'SORT_RPS_FIRST';
    if (sortDirection === 'SORT_SUB_FIRST') return 'SORT_SUB_FIRST';
    if (sortDirection === 'CODE_DESC') return 'ALL_CODE_DESC';
    if (sortDirection === 'DATE_DESC') return 'DATE_DESC';
    if (sortDirection === 'DATE_ASC') return 'DATE_ASC';
    if (sortDirection === 'BARRELS_DESC') return 'BARRELS_DESC';
    return 'ALL_CODE_ASC';
  }, [selectedSupplierList, sortDirection]);

  const handleDropdownChange = (value: string) => {
    if (value === 'LIST_INDIVIDUAL') {
      setSelectedSupplierList('INDIVIDUAL');
      setSortDirection('CODE_ASC');
    } else if (value === 'LIST_RPS') {
      setSelectedSupplierList('RPS');
      setSortDirection('CODE_ASC');
    } else if (value === 'LIST_SUB') {
      setSelectedSupplierList('RPS_INDIVIDUAL');
      setSortDirection('CODE_ASC');
    } else if (value === 'SORT_INDIVIDUAL_FIRST' || value === 'SORT_RPS_FIRST' || value === 'SORT_SUB_FIRST') {
      setSelectedSupplierList('ALL');
      setSortDirection(value as SortDirection);
    } else if (value === 'ALL_CODE_ASC') {
      setSelectedSupplierList('ALL');
      setSortDirection('CODE_ASC');
    } else if (value === 'ALL_CODE_DESC') {
      setSelectedSupplierList('ALL');
      setSortDirection('CODE_DESC');
    } else if (value === 'DATE_DESC' || value === 'DATE_ASC' || value === 'BARRELS_DESC') {
      setSelectedSupplierList('ALL');
      setSortDirection(value as SortDirection);
    }
  };

  // Filter & Sort Samples
  const filteredSamples = React.useMemo(() => {
    return allSamples
      .filter(s => {
        // Queue status filter
        if (queueFilter === 'QUEUED' && s.status !== SampleStatus.LAB_ENTRY) return false;
        if (queueFilter === 'PUBLISHED' && s.status !== SampleStatus.RESULT_READY) return false;
        
        // EXCLUSIVE SUPPLIER LIST FILTER: If an individual/rps/sub list is selected, ONLY show that list!
        if (selectedSupplierList === 'INDIVIDUAL' && s.supplierType !== 'INDIVIDUAL') {
          return false;
        }
        if (selectedSupplierList === 'RPS' && s.supplierType !== 'RPS') {
          return false;
        }
        if (selectedSupplierList === 'RPS_INDIVIDUAL' && s.supplierType !== 'RPS_INDIVIDUAL') {
          return false;
        }

        // Search by sample code / identity
        if (searchCode.trim()) {
          const query = searchCode.trim().toLowerCase();
          const matchesCode = s.code && s.code.toLowerCase().includes(query);
          const matchesSupplier = !isBlindTesting && s.supplierName && s.supplierName.toLowerCase().includes(query);
          if (!matchesCode && !matchesSupplier) return false;
        }

        // Collection center filter
        if (selectedCenter && s.entryPoint !== selectedCenter) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        switch (sortDirection) {
          case 'SORT_INDIVIDUAL_FIRST': {
            const rank = (s: Sample) => (s.supplierType || 'INDIVIDUAL') === 'INDIVIDUAL' ? 1 : s.supplierType === 'RPS' ? 2 : 3;
            const diff = rank(a) - rank(b);
            if (diff !== 0) return diff;
            return (a.code || '').localeCompare(b.code || '', undefined, { numeric: true, sensitivity: 'base' });
          }
          case 'SORT_RPS_FIRST': {
            const rank = (s: Sample) => (s.supplierType || 'INDIVIDUAL') === 'RPS' ? 1 : s.supplierType === 'RPS_INDIVIDUAL' ? 2 : 3;
            const diff = rank(a) - rank(b);
            if (diff !== 0) return diff;
            return (a.code || '').localeCompare(b.code || '', undefined, { numeric: true, sensitivity: 'base' });
          }
          case 'SORT_SUB_FIRST': {
            const rank = (s: Sample) => (s.supplierType || 'INDIVIDUAL') === 'RPS_INDIVIDUAL' ? 1 : s.supplierType === 'RPS' ? 2 : 3;
            const diff = rank(a) - rank(b);
            if (diff !== 0) return diff;
            return (a.code || '').localeCompare(b.code || '', undefined, { numeric: true, sensitivity: 'base' });
          }
          case 'CODE_ASC':
            return (a.code || '').localeCompare(b.code || '', undefined, { numeric: true, sensitivity: 'base' });
          case 'CODE_DESC':
            return (b.code || '').localeCompare(a.code || '', undefined, { numeric: true, sensitivity: 'base' });
          case 'DATE_DESC':
            return (b.createdAt || 0) - (a.createdAt || 0);
          case 'DATE_ASC':
            return (a.createdAt || 0) - (b.createdAt || 0);
          case 'BARRELS_DESC':
            return isBlindTesting ? 0 : (b.barrels || 0) - (a.barrels || 0);
          default:
            return (a.code || '').localeCompare(b.code || '', undefined, { numeric: true, sensitivity: 'base' });
        }
      });
  }, [allSamples, queueFilter, selectedSupplierList, searchCode, selectedCenter, sortDirection, isBlindTesting]);

  const queuedCount = allSamples.filter(s => s.status === SampleStatus.LAB_ENTRY).length;
  const publishedCount = allSamples.filter(s => s.status === SampleStatus.RESULT_READY).length;

  const rpsCount = allSamples.filter(s => s.supplierType === 'RPS').length;
  const subCount = allSamples.filter(s => s.supplierType === 'RPS_INDIVIDUAL').length;
  const indCount = allSamples.filter(s => s.supplierType === 'INDIVIDUAL').length;

  const hasActiveFilters = searchCode.trim() !== '' || selectedCenter !== '' || selectedSupplierList !== 'ALL';

  const clearFilters = () => {
    setSearchCode('');
    setSelectedCenter('');
    setSelectedSupplierList('ALL');
    setSortDirection('CODE_ASC');
  };

  // Selected samples list for bulk modal
  const selectedSamplesList = React.useMemo(() => {
    return allSamples.filter(s => selectedIds.has(s.id));
  }, [allSamples, selectedIds]);

  const selectedMissingDrcCount = selectedSamplesList.filter(s => {
    const d = editingResults[s.id];
    return !d || d.drc === '' || isNaN(Number(d.drc));
  }).length;

  // --- CODE-WISE REPORT LOGIC (Code From to Last Code Entered) ---
  
  // Natural alphanumeric sort helper
  const naturalSortCodes = (list: Sample[]) => {
    return [...list].sort((a, b) => 
      (a.code || '').localeCompare(b.code || '', undefined, { numeric: true, sensitivity: 'base' })
    );
  };

  // 1. Identify the last sample entered into the system (by newest createdAt timestamp)
  const lastEnteredSample = React.useMemo(() => {
    if (allSamples.length === 0) return null;
    return [...allSamples].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
  }, [allSamples]);

  const lastEnteredCode = lastEnteredSample?.code || '';

  // 2. All distinct sample codes sorted in natural sequence
  const availableCodesList = React.useMemo(() => {
    const set = new Set<string>();
    allSamples.forEach(s => {
      if (s.code) set.add(s.code);
    });
    return Array.from(set).sort((a, b) => 
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [allSamples]);

  const firstAvailableCode = availableCodesList[0] || '';
  const lastAvailableCode = availableCodesList[availableCodesList.length - 1] || '';

  // Helper function to return user-friendly labels for sort modes
  const getSortLabel = (sort: string) => {
    switch (sort) {
      case 'SORT_INDIVIDUAL_FIRST': return 'Individual List First (then Code)';
      case 'SORT_RPS_FIRST': return 'RPS Sample List First (then Code)';
      case 'SORT_SUB_FIRST': return 'Sub Sample List First (then Code)';
      case 'CODE_ASC': return 'Code (Ascending: S01 → S99)';
      case 'CODE_DESC': return 'Code (Descending: S99 → S01)';
      case 'DRC_DESC': return 'DRC Result: High → Low (%)';
      case 'DRC_ASC': return 'DRC Result: Low → High (%)';
      case 'DATE_DESC': return 'Date: Newest Entry First';
      case 'DATE_ASC': return 'Date: Oldest Entry First';
      default: return 'Code (Ascending)';
    }
  };

  // 3. Filter samples based on Code Range, Status, Collection Center, Sample List, and Sort
  const codeFilteredSamples = React.useMemo(() => {
    let result = [...allSamples];

    // Status filter
    if (codeReportStatusFilter === 'QUEUED') {
      result = result.filter(s => s.status === SampleStatus.LAB_ENTRY);
    } else if (codeReportStatusFilter === 'PUBLISHED') {
      result = result.filter(s => s.status === SampleStatus.RESULT_READY);
    }

    // Collection center filter
    if (codeReportCenter) {
      result = result.filter(s => s.entryPoint === codeReportCenter);
    }

    // Sample list filter (Individual, RPS, Sub-Supplier)
    if (codeReportSampleList === 'INDIVIDUAL') {
      result = result.filter(s => (s.supplierType || 'INDIVIDUAL') === 'INDIVIDUAL');
    } else if (codeReportSampleList === 'RPS') {
      result = result.filter(s => s.supplierType === 'RPS');
    } else if (codeReportSampleList === 'RPS_INDIVIDUAL') {
      result = result.filter(s => s.supplierType === 'RPS_INDIVIDUAL');
    }

    // Code From and Code To filter with smart numeric sequence and prefix support
    const from = codeFrom.trim();
    const to = codeTo.trim();

    if (from || to) {
      // Helper to parse numeric part and non-numeric prefix
      const parseCode = (str: string) => {
        const numMatch = str.match(/\d+/);
        // Normalize prefix: strip non-alphanumeric chars (e.g. S-01, S01 -> 'S')
        const prefix = str.replace(/\d+/g, '').replace(/[^A-Za-z]/g, '').trim().toUpperCase();
        const num = numMatch ? parseInt(numMatch[0], 10) : null;
        return { num, prefix, raw: str.toUpperCase() };
      };

      const fromP = from ? parseCode(from) : null;
      const toP = to ? parseCode(to) : null;

      result = result.filter(s => {
        const c = (s.code || '').trim();
        if (!c) return false;
        const cP = parseCode(c);

        // Natural sort comparator for string fallbacks
        const cmp = (a: string, b: string) => 
          a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

        const cUpper = c.toUpperCase();

        // Case 1: Sequential Numeric matching (handles codes like RHQ101, IHQ102, S103 or purely 101, 102)
        if ((fromP && fromP.num !== null) || (toP && toP.num !== null)) {
          if (cP.num !== null) {
            // Check prefix matching
            if (fromP?.prefix && toP?.prefix) {
              if (fromP.prefix === toP.prefix) {
                if (cP.prefix !== fromP.prefix) return false;
              }
            } else if (fromP?.prefix && !toP) {
              if (cP.prefix !== fromP.prefix) return false;
            } else if (toP?.prefix && !fromP) {
              if (cP.prefix !== toP.prefix) return false;
            }

            const minNum = fromP && fromP.num !== null ? fromP.num : -Infinity;
            const maxNum = toP && toP.num !== null ? toP.num : Infinity;
            const lo = Math.min(minNum, maxNum);
            const hi = Math.max(minNum, maxNum);
            return cP.num >= lo && cP.num <= hi;
          }
        }

        // Case 2: Alphanumeric or fallback natural string comparison
        if (from && to) {
          const min = cmp(from, to) <= 0 ? from.toUpperCase() : to.toUpperCase();
          const max = cmp(from, to) <= 0 ? to.toUpperCase() : from.toUpperCase();
          return cmp(cUpper, min) >= 0 && cmp(cUpper, max) <= 0;
        } else if (from) {
          return cmp(cUpper, from.toUpperCase()) >= 0;
        } else if (to) {
          return cmp(cUpper, to.toUpperCase()) <= 0;
        }
        return true;
      });
    }

    // Sort order
    result.sort((a, b) => {
      switch (codeReportSort) {
        case 'SORT_INDIVIDUAL_FIRST': {
          const rank = (s: Sample) => (s.supplierType || 'INDIVIDUAL') === 'INDIVIDUAL' ? 1 : s.supplierType === 'RPS' ? 2 : 3;
          const diff = rank(a) - rank(b);
          if (diff !== 0) return diff;
          return (a.code || '').localeCompare(b.code || '', undefined, { numeric: true, sensitivity: 'base' });
        }
        case 'SORT_RPS_FIRST': {
          const rank = (s: Sample) => (s.supplierType || 'INDIVIDUAL') === 'RPS' ? 1 : s.supplierType === 'RPS_INDIVIDUAL' ? 2 : 3;
          const diff = rank(a) - rank(b);
          if (diff !== 0) return diff;
          return (a.code || '').localeCompare(b.code || '', undefined, { numeric: true, sensitivity: 'base' });
        }
        case 'SORT_SUB_FIRST': {
          const rank = (s: Sample) => (s.supplierType || 'INDIVIDUAL') === 'RPS_INDIVIDUAL' ? 1 : s.supplierType === 'RPS' ? 2 : 3;
          const diff = rank(a) - rank(b);
          if (diff !== 0) return diff;
          return (a.code || '').localeCompare(b.code || '', undefined, { numeric: true, sensitivity: 'base' });
        }
        case 'CODE_ASC':
          return (a.code || '').localeCompare(b.code || '', undefined, { numeric: true, sensitivity: 'base' });
        case 'CODE_DESC':
          return (b.code || '').localeCompare(a.code || '', undefined, { numeric: true, sensitivity: 'base' });
        case 'DRC_DESC': {
          const drcA = a.drc !== undefined ? Number(a.drc) : -1;
          const drcB = b.drc !== undefined ? Number(b.drc) : -1;
          return drcB - drcA;
        }
        case 'DRC_ASC': {
          const drcA = a.drc !== undefined ? Number(a.drc) : 999;
          const drcB = b.drc !== undefined ? Number(b.drc) : 999;
          return drcA - drcB;
        }
        case 'DATE_DESC':
          return (b.createdAt || 0) - (a.createdAt || 0);
        case 'DATE_ASC':
          return (a.createdAt || 0) - (b.createdAt || 0);
        default:
          return (a.code || '').localeCompare(b.code || '', undefined, { numeric: true, sensitivity: 'base' });
      }
    });

    return result;
  }, [allSamples, codeFrom, codeTo, codeReportStatusFilter, codeReportCenter, codeReportSampleList, codeReportSort]);

  // Helper to split array into 3 columns for 3-column table (supports row_by_row and col_by_col)
  const splitIntoThreeColumns = (samples: Sample[], layout: 'row_by_row' | 'col_by_col' = codeReportLayout, startIdxOffset = 0) => {
    const total = samples.length;
    const rows: {
      item1?: { s: Sample; idx: number };
      item2?: { s: Sample; idx: number };
      item3?: { s: Sample; idx: number };
    }[] = [];

    if (layout === 'row_by_row') {
      for (let i = 0; i < total; i += 3) {
        rows.push({
          item1: samples[i] ? { s: samples[i], idx: startIdxOffset + i + 1 } : undefined,
          item2: samples[i + 1] ? { s: samples[i + 1], idx: startIdxOffset + i + 2 } : undefined,
          item3: samples[i + 2] ? { s: samples[i + 2], idx: startIdxOffset + i + 3 } : undefined,
        });
      }
    } else {
      const colRows = Math.max(1, Math.ceil(total / 3));
      const col1 = samples.slice(0, colRows);
      const col2 = samples.slice(colRows, colRows * 2);
      const col3 = samples.slice(colRows * 2);
      const maxRows = Math.max(col1.length, col2.length, col3.length);

      for (let r = 0; r < maxRows; r++) {
        rows.push({
          item1: col1[r] ? { s: col1[r], idx: startIdxOffset + r + 1 } : undefined,
          item2: col2[r] ? { s: col2[r], idx: startIdxOffset + col1.length + r + 1 } : undefined,
          item3: col3[r] ? { s: col3[r], idx: startIdxOffset + col1.length + col2.length + r + 1 } : undefined,
        });
      }
    }

    return { rows, total };
  };

  const codeReportCertifiedList = React.useMemo(() => {
    return codeFilteredSamples.filter(s => s.status === SampleStatus.RESULT_READY && s.drc !== undefined);
  }, [codeFilteredSamples]);

  const codeReportPendingCount = codeFilteredSamples.length - codeReportCertifiedList.length;

  const codeReportAvgDrc = codeReportCertifiedList.length > 0
    ? (codeReportCertifiedList.reduce((sum, s) => sum + (Number(s.drc) || 0), 0) / codeReportCertifiedList.length).toFixed(2)
    : 'N/A';

  const handleOpenCodeReportModal = () => {
    if (!codeFrom && firstAvailableCode) {
      setCodeFrom(firstAvailableCode);
    }
    if (!codeTo && (lastAvailableCode || lastEnteredCode)) {
      setCodeTo(lastAvailableCode || lastEnteredCode);
    }
    setCodeReportActiveTab('inspection');
    setIsCodeReportModalOpen(true);
  };

  // Safe printing helper that works in iframes and pop-up restricted environments
  const printHtmlDocument = (html: string) => {
    let opened = false;
    try {
      const printWin = window.open('', '_blank');
      if (printWin && !printWin.closed) {
        printWin.document.open();
        printWin.document.write(html);
        printWin.document.close();
        opened = true;
      }
    } catch {
      opened = false;
    }

    if (!opened) {
      try {
        const oldFrame = document.getElementById('code-report-print-frame');
        if (oldFrame) oldFrame.remove();
        const iframe = document.createElement('iframe');
        iframe.id = 'code-report-print-frame';
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);
        const doc = iframe.contentWindow?.document;
        if (doc) {
          doc.open();
          doc.write(html);
          doc.close();
          setTimeout(() => {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
          }, 400);
        }
      } catch (err) {
        console.error('Print iframe fallback error:', err);
      }
    }
  };

  const handlePrintCodeReport = (overridePaperSize?: 'a4' | 'half_a4', format?: 'sheet' | 'inspection') => {
    const chosenSize = overridePaperSize || codeReportPaperSize;
    const chosenFormat = format || (codeReportActiveTab === 'inspection' ? 'inspection' : 'sheet');
    const targetSamples = codeFilteredSamples;

    if (targetSamples.length === 0) {
      alert('No samples found matching the current filters.');
      return;
    }

    const certifiedList = targetSamples.filter(s => s.status === SampleStatus.RESULT_READY && s.drc !== undefined && s.drc !== '');
    const pendingCount = targetSamples.length - certifiedList.length;
    const avgDrc = certifiedList.length > 0
      ? (certifiedList.reduce((sum, s) => sum + (Number(s.drc) || 0), 0) / certifiedList.length).toFixed(2)
      : 'N/A';
    const reportRef = `LAB-COD-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;
    const issueDateStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const fromLabel = codeFrom.trim() || targetSamples[0]?.code || 'Start';
    const toLabel = codeTo.trim() || targetSamples[targetSamples.length - 1]?.code || 'End';
    const centerLabel = codeReportCenter ? codeReportCenter : 'All Centers';
    const sampleListLabel = codeReportSampleList === 'ALL' ? 'All Sample Lists' :
      codeReportSampleList === 'INDIVIDUAL' ? 'Individual List' :
      codeReportSampleList === 'RPS' ? 'RPS Sample List' : 'Sub Sample List';
    const sortLabel = codeReportSort === 'SORT_INDIVIDUAL_FIRST' ? 'Individual List First (then Code)' :
      codeReportSort === 'SORT_RPS_FIRST' ? 'RPS Sample List First (then Code)' :
      codeReportSort === 'SORT_SUB_FIRST' ? 'Sub Sample List First (then Code)' :
      codeReportSort === 'CODE_ASC' ? 'Code (Ascending S01→S99)' :
      codeReportSort === 'CODE_DESC' ? 'Code (Descending S99→S01)' :
      codeReportSort === 'DRC_DESC' ? 'DRC (Highest First)' :
      codeReportSort === 'DRC_ASC' ? 'DRC (Lowest First)' :
      codeReportSort === 'DATE_DESC' ? 'Entry Date (Newest First)' : 'Entry Date (Oldest First)';

    // Split target samples into 3 columns
    const { rows } = splitIntoThreeColumns(targetSamples);

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Code-Wise Laboratory DRC Inspection Report (${fromLabel} to ${toLabel})</title>
          <style id="code-report-page-style">
            @page {
              size: ${chosenSize === 'half_a4' ? 'A5 landscape' : (chosenFormat === 'inspection' ? 'A4 landscape' : 'A4 portrait')};
              margin: ${chosenSize === 'half_a4' ? '6mm 8mm' : '8mm 10mm'};
            }
          </style>
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              color: #0f172a;
              background: #f8fafc;
              padding: 0;
            }

            .toolbar {
              background: #0f172a;
              color: #fff;
              padding: 10px 20px;
              display: flex;
              justify-content: space-between;
              align-items: center;
              font-size: 13px;
              position: sticky;
              top: 0;
              z-index: 100;
              box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            }
            .paper-btn {
              background: #1e293b;
              color: #cbd5e1;
              border: 1px solid #334155;
              padding: 5px 11px;
              border-radius: 6px;
              font-weight: 600;
              cursor: pointer;
              font-size: 11.5px;
              margin-right: 4px;
            }
            .paper-btn.active {
              background: #4f46e5;
              color: #fff;
              border-color: #6366f1;
            }
            .btn-print {
              background: #10b981;
              color: #fff;
              border: none;
              padding: 6px 14px;
              border-radius: 6px;
              font-weight: bold;
              cursor: pointer;
              font-size: 12px;
            }
            .btn-close {
              background: transparent;
              color: #94a3b8;
              border: 1px solid #334155;
              padding: 6px 12px;
              border-radius: 6px;
              cursor: pointer;
              font-size: 12px;
              margin-left: 6px;
            }

            .sheet {
              background: #fff;
              max-width: 1050px;
              margin: 15px auto;
              padding: 20px 24px;
              border-radius: 8px;
              box-shadow: 0 2px 10px rgba(0,0,0,0.08);
            }

            body.page-half_a4 .sheet {
              max-width: 820px;
              padding: 12px 16px;
            }

            body.page-a4_land .sheet {
              max-width: 1120px;
              padding: 18px 22px;
            }

            .header {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              border-bottom: 2px solid #0f172a;
              padding-bottom: 10px;
              margin-bottom: 12px;
            }
            .title-area h1 {
              font-size: 17px;
              font-weight: 900;
              text-transform: uppercase;
              color: #0f172a;
              letter-spacing: -0.5px;
            }
            body.page-half_a4 .title-area h1 { font-size: 14px; }
            .title-area h2 {
              font-size: 11.5px;
              font-weight: 700;
              color: #4f46e5;
              text-transform: uppercase;
              margin-top: 2px;
            }
            .title-area p {
              font-size: 10px;
              color: #64748b;
              margin-top: 2px;
            }

            .meta-card {
              background: #f1f5f9;
              border: 1px solid #cbd5e1;
              border-radius: 6px;
              padding: 6px 10px;
              font-size: 9.5px;
              min-width: 210px;
            }
            .meta-card .row {
              display: flex;
              justify-content: space-between;
              margin-bottom: 2px;
            }
            .meta-card strong { color: #0f172a; font-family: monospace; }

            .filter-strip {
              display: flex;
              flex-wrap: wrap;
              gap: 6px;
              background: #f8fafc;
              border: 1px solid #e2e8f0;
              border-radius: 6px;
              padding: 6px 10px;
              font-size: 9.5px;
              color: #475569;
              margin-bottom: 10px;
            }
            .filter-tag {
              display: inline-flex;
              align-items: center;
              gap: 4px;
              background: #fff;
              border: 1px solid #cbd5e1;
              border-radius: 4px;
              padding: 2px 6px;
              font-weight: 600;
              color: #0f172a;
            }
            .filter-tag span.lbl { color: #64748b; font-weight: normal; }

            .kpi-strip {
              display: grid;
              grid-template-columns: repeat(5, 1fr);
              gap: 6px;
              margin-bottom: 12px;
            }
            .kpi-item {
              background: #f8fafc;
              border: 1px solid #e2e8f0;
              border-top: 3px solid #4f46e5;
              border-radius: 6px;
              padding: 5px 6px;
              text-align: center;
            }
            .kpi-item.cert { border-top-color: #10b981; background: #f0fdf4; }
            .kpi-item.pending { border-top-color: #f43f5e; background: #fff1f2; }
            .kpi-lbl { font-size: 8px; font-weight: 800; color: #64748b; text-transform: uppercase; }
            .kpi-val { font-size: 13px; font-weight: 900; color: #0f172a; font-family: monospace; margin-top: 1px; }

            /* Full Inspection Register Table Layout */
            table.inspection-table {
              width: 100%;
              border-collapse: collapse;
              font-size: 10.5px;
            }
            body.page-half_a4 table.inspection-table { font-size: 9px; }
            table.inspection-table th {
              background: #f1f5f9;
              color: #334155;
              font-weight: 800;
              text-transform: uppercase;
              font-size: 8.5px;
              letter-spacing: 0.5px;
              padding: 6px 8px;
              border: 1px solid #cbd5e1;
            }
            table.inspection-table td {
              padding: 5px 8px;
              border: 1px solid #e2e8f0;
              vertical-align: middle;
            }
            table.inspection-table tr:nth-child(even) td { background: #f8fafc; }

            /* 3-Column Table Layout */
            table.three-col-table {
              width: 100%;
              border-collapse: collapse;
              font-size: 10.5px;
              table-layout: fixed;
            }
            body.page-half_a4 table.three-col-table { font-size: 9px; }
            table.three-col-table th {
              background: #f1f5f9;
              color: #334155;
              font-weight: 800;
              text-transform: uppercase;
              font-size: 8.5px;
              letter-spacing: 0.5px;
              padding: 5px 6px;
              border: 1px solid #cbd5e1;
            }
            table.three-col-table td {
              padding: 4px 6px;
              border: 1px solid #e2e8f0;
              vertical-align: middle;
            }
            table.three-col-table tr:nth-child(even) td:not(.col-divider) { background: #f8fafc; }

            .col-divider {
              width: 8px !important;
              max-width: 8px !important;
              background: #e2e8f0 !important;
              padding: 0 !important;
              border-top: none !important;
              border-bottom: none !important;
              border-left: 1px solid #cbd5e1 !important;
              border-right: 1px solid #cbd5e1 !important;
            }

            .code-badge {
              font-family: monospace;
              font-weight: 900;
              font-size: 12px;
              color: #4338ca;
            }
            body.page-half_a4 .code-badge { font-size: 10.5px; }

            .drc-badge {
              font-family: monospace;
              font-weight: 900;
              font-size: 11.5px;
              color: #047857;
            }
            body.page-half_a4 .drc-badge { font-size: 10px; }

            .pending-badge {
              font-weight: 700;
              font-size: 9px;
              color: #e11d48;
              text-transform: uppercase;
              font-family: monospace;
            }

            .list-badge {
              font-size: 8px;
              font-weight: 800;
              padding: 1.5px 5px;
              border-radius: 3px;
              text-transform: uppercase;
              font-family: monospace;
              display: inline-block;
              vertical-align: middle;
            }
            .list-INDIVIDUAL { background: #dcfce7; color: #166534; border: 1px solid #bbf7d0; }
            .list-RPS { background: #dbeafe; color: #1e40af; border: 1px solid #bfdbfe; }
            .list-RPS_INDIVIDUAL { background: #f3e8ff; color: #6b21a8; border: 1px solid #e9d5ff; }

            .status-badge {
              font-size: 8.5px;
              font-weight: 800;
              padding: 2px 6px;
              border-radius: 4px;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            .status-cert { background: #dcfce7; color: #15803d; border: 1px solid #86efac; }
            .status-pending { background: #ffe4e6; color: #be123c; border: 1px solid #fca5a5; }

            .sig-area {
              display: grid;
              grid-template-columns: repeat(3, 1fr);
              gap: 20px;
              margin-top: 18px;
              text-align: center;
              font-size: 9.5px;
              color: #475569;
              page-break-inside: avoid;
            }
            .sig-box {
              border-top: 1px solid #0f172a;
              padding-top: 4px;
              font-weight: 600;
            }

            @media print {
              .toolbar { display: none !important; }
              body { background: #fff !important; margin: 0; }
              .sheet { box-shadow: none !important; margin: 0; padding: 0; max-width: none !important; }
            }
          </style>
        </head>
        <body class="page-${chosenSize === 'half_a4' ? 'half_a4' : (chosenFormat === 'inspection' ? 'a4_land' : 'a4 page-port')}">
          <div class="toolbar">
            <div style="display: flex; gap: 8px; align-items: center;">
              <span style="font-weight: bold;">📋 Code-Wise Laboratory DRC Inspection: ${fromLabel} → ${toLabel} (${targetSamples.length} Samples)</span>
            </div>
            
            <div style="display: flex; gap: 12px; align-items: center;">
              <div style="display: flex; gap: 4px; align-items: center;">
                <span style="font-size: 11px; color: #94a3b8; margin-right: 4px;">View:</span>
                <button id="btnFmtInsp" class="paper-btn ${chosenFormat === 'inspection' ? 'active' : ''}" onclick="switchFormat('inspection')">📋 Inspection Register</button>
                <button id="btnFmtSheet" class="paper-btn ${chosenFormat === 'sheet' ? 'active' : ''}" onclick="switchFormat('sheet')">📄 3-Col Sheet</button>
              </div>

              <div style="display: flex; gap: 4px; align-items: center;">
                <span style="font-size: 11px; color: #94a3b8; margin-right: 4px;">Paper:</span>
                <button id="btnA4Land" class="paper-btn ${chosenSize === 'a4' && chosenFormat === 'inspection' ? 'active' : ''}" onclick="switchPaper('a4_land')">📄 A4 Landscape</button>
                <button id="btnA4Port" class="paper-btn ${chosenSize === 'a4' && chosenFormat !== 'inspection' ? 'active' : ''}" onclick="switchPaper('a4')">📄 A4 Portrait</button>
                <button id="btnHalf" class="paper-btn ${chosenSize === 'half_a4' ? 'active' : ''}" onclick="switchPaper('half_a4')">📝 Half-A4 (A5)</button>
              </div>

              <div>
                <button class="btn-print" onclick="window.print()">🖨️ Print Report</button>
                <button class="btn-close" onclick="window.close()">✕ Close</button>
              </div>
            </div>
          </div>

          <div class="sheet">
            ${getOfficialReportHeaderHtml(
              chosenFormat === 'inspection' 
                ? 'Official Code-Wise Laboratory DRC Inspection Report' 
                : 'Official Code-Wise DRC Register (3-Column Laboratory Sheet)',
              `<p style="font-size: 9.5px; color: #64748b; margin: 3px 0 0 0;">Sequential testing register for Sample Codes: <strong>${fromLabel}</strong> to <strong>${toLabel}</strong></p>`
            )}
            <div style="display: flex; justify-content: space-between; align-items: center; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 6px; padding: 5px 12px; font-size: 9.5px; margin-bottom: 10px;">
              <div><span>Report Ref: </span><strong style="font-family: monospace;">${reportRef}</strong></div>
              <div><span>Date & Time: </span><strong style="font-family: monospace;">${issueDateStr}</strong></div>
              <div><span>Total Scope: </span><strong>${targetSamples.length} Samples</strong></div>
            </div>

            <!-- Filter & Selection Summary Strip -->
            <div class="filter-strip">
              <div class="filter-tag"><span class="lbl">Center:</span> ${centerLabel}</div>
              <div class="filter-tag"><span class="lbl">Sample List:</span> ${sampleListLabel}</div>
              <div class="filter-tag"><span class="lbl">Sort Order:</span> ${sortLabel}</div>
              <div class="filter-tag"><span class="lbl">Code Range:</span> ${fromLabel} → ${toLabel}</div>
            </div>

            <div class="kpi-strip">
              <div class="kpi-item">
                <div class="kpi-lbl">Code Range</div>
                <div class="kpi-val" style="font-size: 11px;">${fromLabel} → ${toLabel}</div>
              </div>
              <div class="kpi-item">
                <div class="kpi-lbl">Total Samples</div>
                <div class="kpi-val">${targetSamples.length}</div>
              </div>
              <div class="kpi-item cert">
                <div class="kpi-lbl">Certified</div>
                <div class="kpi-val" style="color: #047857;">${certifiedList.length}</div>
              </div>
              <div class="kpi-item pending">
                <div class="kpi-lbl">Pending Analysis</div>
                <div class="kpi-val" style="color: #e11d48;">${pendingCount}</div>
              </div>
              <div class="kpi-item">
                <div class="kpi-lbl">Avg DRC (%)</div>
                <div class="kpi-val">${avgDrc}%</div>
              </div>
            </div>

            <!-- VIEW 1: Full DRC Inspection Register -->
            <div id="viewInspection" style="display: ${chosenFormat === 'inspection' ? 'block' : 'none'};">
              <table class="inspection-table">
                <thead>
                  <tr>
                    <th style="width: 32px; text-align: center;">#</th>
                    <th style="width: 95px; text-align: left;">Sample Code</th>
                    <th style="width: 95px; text-align: left;">Supplier List</th>
                    <th style="text-align: left;">Supplier / Society Name</th>
                    <th style="width: 120px; text-align: left;">Collection Center</th>
                    <th style="width: 48px; text-align: center;">Bbls</th>
                    <th style="width: 90px; text-align: center;">Certified DRC (%)</th>
                    <th style="text-align: left;">Remarks / Notes</th>
                    <th style="width: 80px; text-align: center;">Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${targetSamples.map((s, idx) => {
                    const isCert = s.status === SampleStatus.RESULT_READY && s.drc !== undefined && s.drc !== '';
                    const sType = s.supplierType || 'INDIVIDUAL';
                    const sTypeLabel = sType === 'INDIVIDUAL' ? '👤 Individual' : sType === 'RPS' ? '🏢 RPS' : '🔗 Sub';
                    const tagClass = sType === 'INDIVIDUAL' ? 'list-INDIVIDUAL' : sType === 'RPS' ? 'list-RPS' : 'list-RPS_INDIVIDUAL';
                    return `
                      <tr>
                        <td style="text-align: center; color: #64748b; font-family: monospace; font-size: 10px;">${idx + 1}</td>
                        <td><span class="code-badge">${s.code || '—'}</span></td>
                        <td><span class="list-badge ${tagClass}">${sTypeLabel}</span></td>
                        <td style="font-weight: 600; color: #1e293b;">${isBlindTesting ? '•••••••••• (Masked in QA)' : (s.supplierName || '—')}</td>
                        <td style="color: #4338ca;">${s.entryPoint || 'Unassigned'}</td>
                        <td style="text-align: center; font-family: monospace; font-weight: bold;">${isBlindTesting ? '—' : (s.barrels ?? 0)}</td>
                        <td style="text-align: center;">
                          ${isCert 
                            ? `<span class="drc-badge">${Number(s.drc).toFixed(2)}%</span>` 
                            : `<span class="pending-badge">Pending</span>`}
                        </td>
                        <td style="color: #64748b; font-size: 10px;">${s.remark || '—'}</td>
                        <td style="text-align: center;">
                          <span class="status-badge ${isCert ? 'status-cert' : 'status-pending'}">
                            ${isCert ? 'Certified' : 'Pending'}
                          </span>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>

            <!-- VIEW 2: 3-Column Table Layout -->
            <div id="viewSheet" style="display: ${chosenFormat === 'sheet' ? 'block' : 'none'};">
              <table class="three-col-table">
                <thead>
                  <tr>
                    <th style="width: 28px; text-align: center;">#</th>
                    <th style="text-align: left;">Sample Code</th>
                    <th style="width: 85px; text-align: center;">DRC Result (%)</th>

                    <th class="col-divider"></th>

                    <th style="width: 28px; text-align: center;">#</th>
                    <th style="text-align: left;">Sample Code</th>
                    <th style="width: 85px; text-align: center;">DRC Result (%)</th>

                    <th class="col-divider"></th>

                    <th style="width: 28px; text-align: center;">#</th>
                    <th style="text-align: left;">Sample Code</th>
                    <th style="width: 85px; text-align: center;">DRC Result (%)</th>
                  </tr>
                </thead>
                <tbody>
                  ${rows.map(row => {
                    const renderCell = (item?: { s: Sample; idx: number }) => {
                      if (!item) {
                        return `
                          <td style="text-align: center; color: #cbd5e1;">—</td>
                          <td style="color: #cbd5e1;">—</td>
                          <td style="text-align: center; color: #cbd5e1;">—</td>
                        `;
                      }
                      const isCert = item.s.status === SampleStatus.RESULT_READY && item.s.drc !== undefined && item.s.drc !== '';
                      const sType = item.s.supplierType || 'INDIVIDUAL';
                      const tagClass = sType === 'INDIVIDUAL' ? 'list-INDIVIDUAL' : sType === 'RPS' ? 'list-RPS' : 'list-RPS_INDIVIDUAL';
                      const tagLabel = sType === 'INDIVIDUAL' ? 'Ind' : sType === 'RPS' ? 'RPS' : 'Sub';
                      return `
                        <td style="text-align: center; color: #64748b; font-family: monospace; font-size: 10px;">${item.idx}</td>
                        <td>
                          <span class="code-badge">${item.s.code}</span>
                          <span class="list-badge ${tagClass}" title="${sType === 'INDIVIDUAL' ? 'Individual List' : sType === 'RPS' ? 'RPS Sample List' : 'Sub Sample List'}">${tagLabel}</span>
                        </td>
                        <td style="text-align: center;">
                          ${isCert 
                            ? `<span class="drc-badge">${Number(item.s.drc).toFixed(2)}%</span>` 
                            : `<span class="pending-badge">Pending</span>`}
                        </td>
                      `;
                    };
                    return `
                      <tr>
                        ${renderCell(row.item1)}
                        <td class="col-divider"></td>
                        ${renderCell(row.item2)}
                        <td class="col-divider"></td>
                        ${renderCell(row.item3)}
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>

            <div class="sig-area">
              <div class="sig-box">Tested by (Lab Analyst)</div>
              <div class="sig-box">Verified by (Quality In-Charge)</div>
              <div class="sig-box">Approved by (Head of Laboratory)</div>
            </div>
          </div>

          <script>
            function switchFormat(fmt) {
              var viewInsp = document.getElementById('viewInspection');
              var viewSheet = document.getElementById('viewSheet');
              var btnFmtInsp = document.getElementById('btnFmtInsp');
              var btnFmtSheet = document.getElementById('btnFmtSheet');
              var subHeader = document.getElementById('reportSubHeader');
              if (fmt === 'inspection') {
                if (viewInsp) viewInsp.style.display = 'block';
                if (viewSheet) viewSheet.style.display = 'none';
                if (btnFmtInsp) btnFmtInsp.className = 'paper-btn active';
                if (btnFmtSheet) btnFmtSheet.className = 'paper-btn';
                if (subHeader) subHeader.innerText = 'Official Code-Wise Laboratory DRC Inspection Report';
                switchPaper('a4_land');
              } else {
                if (viewInsp) viewInsp.style.display = 'none';
                if (viewSheet) viewSheet.style.display = 'block';
                if (btnFmtInsp) btnFmtInsp.className = 'paper-btn';
                if (btnFmtSheet) btnFmtSheet.className = 'paper-btn active';
                if (subHeader) subHeader.innerText = 'Official Code-Wise DRC Register (3-Column Laboratory Sheet)';
                switchPaper('a4');
              }
            }

            function switchPaper(size) {
              var styleEl = document.getElementById('code-report-page-style');
              var btnA4Port = document.getElementById('btnA4Port');
              var btnA4Land = document.getElementById('btnA4Land');
              var btnHalf = document.getElementById('btnHalf');
              if (size === 'half_a4') {
                styleEl.innerHTML = '@page { size: A5 landscape; margin: 6mm 8mm; }';
                document.body.className = 'page-half_a4';
                if (btnHalf) btnHalf.className = 'paper-btn active';
                if (btnA4Port) btnA4Port.className = 'paper-btn';
                if (btnA4Land) btnA4Land.className = 'paper-btn';
              } else if (size === 'a4_land') {
                styleEl.innerHTML = '@page { size: A4 landscape; margin: 8mm 10mm; }';
                document.body.className = 'page-a4_land';
                if (btnA4Land) btnA4Land.className = 'paper-btn active';
                if (btnA4Port) btnA4Port.className = 'paper-btn';
                if (btnHalf) btnHalf.className = 'paper-btn';
              } else {
                styleEl.innerHTML = '@page { size: A4 portrait; margin: 8mm 10mm; }';
                document.body.className = 'page-a4 page-port';
                if (btnA4Port) btnA4Port.className = 'paper-btn active';
                if (btnA4Land) btnA4Land.className = 'paper-btn';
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

    printHtmlDocument(html);
  };

  const handleExportCodeReportCsv = () => {
    const targetSamples = codeFilteredSamples;
    if (targetSamples.length === 0) {
      alert('No samples in this code range to export.');
      return;
    }
    const headers = ['#', 'Sample Code', 'Supplier List', 'Supplier Name', 'Collection Center', 'Barrels', 'Certified DRC (%)', 'Remarks', 'Inspection Status'];
    
    const rows = targetSamples.map((s, idx) => {
      const isCert = s.status === SampleStatus.RESULT_READY && s.drc !== undefined && s.drc !== '';
      const sType = s.supplierType || 'INDIVIDUAL';
      const sTypeLabel = sType === 'INDIVIDUAL' ? 'Individual' : sType === 'RPS' ? 'RPS Society' : 'Sub Sample';
      return [
        idx + 1,
        s.code || '',
        sTypeLabel,
        isBlindTesting ? 'Masked' : (s.supplierName || ''),
        s.entryPoint || '',
        isBlindTesting ? '' : (s.barrels ?? 0),
        isCert ? `${Number(s.drc).toFixed(2)}%` : 'Pending',
        s.remark || '',
        isCert ? 'Certified' : 'Pending'
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.map(val => `"${String(val).replace(/"/g, '""')}"`).join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Code_Wise_Laboratory_DRC_Inspection_Report_${codeFrom || 'Start'}_to_${codeTo || 'End'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Toast Notification */}
      {bulkSuccessMsg && (
        <div className="fixed top-6 right-6 z-50 p-4 bg-emerald-600 text-white font-bold rounded-2xl shadow-2xl shadow-emerald-600/40 border border-emerald-400 flex items-center space-x-3 animate-in slide-in-from-top-4 duration-300">
          <ICONS.Check className="w-5 h-5" />
          <span>{bulkSuccessMsg}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-3xl font-bold text-white tracking-tight">Lab Operations & Certification</h1>
            <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 px-2.5 py-1 rounded-full flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              Draft Protection Active
            </span>
            {isBlindTesting && (
              <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30 px-2.5 py-1 rounded-full flex items-center gap-1.5 shadow-sm" title="Supplier identities, quantities & dates masked for blind laboratory testing compliance">
                <ICONS.Shield className="w-3.5 h-3.5 text-amber-400" />
                <span>Blind QA Mode (Supplier, Qty & Dates Masked)</span>
              </span>
            )}
          </div>
          <p className="text-slate-400 text-xs mt-1">
            {isBlindTesting 
              ? 'Blind Quality Assurance active: Supplier identities, batch quantities, and dates are strictly masked for laboratory technicians to ensure unbiased DRC testing.'
              : 'Analyze samples and enter DRC results. Data is stored safely in local drafts and only added to the database when you click Publish.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Display Mode Toggle: Classic Form Display vs Card Display */}
          <div className="flex items-center bg-slate-900 border border-white/10 rounded-xl p-1 text-xs shadow-inner">
            <button
              type="button"
              onClick={() => setViewMode('classic')}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-all flex items-center space-x-1.5 cursor-pointer ${
                viewMode === 'classic'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Classic tabular laboratory bench register with keyboard quick-tabbing"
            >
              <span>📋 Classic Form Display</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('card')}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-all flex items-center space-x-1.5 cursor-pointer ${
                viewMode === 'card'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Individual sample cards layout"
            >
              <span>🗂️ Card Display</span>
            </button>
          </div>

          {/* Admin toggle to preview Lab Tech Blind view */}
          {!isLabTechnician && (
            <button
              type="button"
              onClick={() => setBlindModePreview(prev => !prev)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                blindModePreview 
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-md' 
                  : 'bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white border-white/10'
              }`}
              title="Toggle preview of Lab Technician blind QA testing view"
            >
              <ICONS.Eye className="w-3.5 h-3.5" />
              <span>{blindModePreview ? 'Exit Blind Preview' : 'Preview Tech Blind Mode'}</span>
            </button>
          )}

          {/* Code-Wise Report Generator Button */}
          <button
            type="button"
            onClick={handleOpenCodeReportModal}
            className="px-3.5 py-1.5 bg-gradient-to-r from-indigo-600 via-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/30 flex items-center space-x-2 cursor-pointer border border-indigo-400/30 active:scale-95"
            title="Generate code-wise laboratory report (Code From to Last Code Entered) with A4 / Half-A4 paper size print options"
          >
            <ICONS.FileText className="w-4 h-4 text-indigo-200" />
            <span>Code-Wise Report</span>
            {lastEnteredCode && (
              <span className="text-[10px] bg-black/40 px-1.5 py-0.5 rounded text-indigo-200 font-mono">
                → {lastEnteredCode}
              </span>
            )}
          </button>

          <div className="bg-pink-500/10 text-pink-400 px-3 py-1.5 rounded-xl border border-pink-500/20 text-xs font-bold flex items-center space-x-2">
            <ICONS.Flask className="w-4 h-4 animate-pulse" />
            <span>{queuedCount} Queued</span>
          </div>
          <div className="bg-emerald-500/10 text-emerald-400 px-3 py-1.5 rounded-xl border border-emerald-500/20 text-xs font-bold flex items-center space-x-2">
            <ICONS.Check className="w-4 h-4" />
            <span>{publishedCount} Certified</span>
          </div>
        </div>
      </div>

      {/* Bulk Action Sticky Bar (Appears when 1 or more samples are selected) */}
      {selectedIds.size > 0 && (
        <div className="p-4 bg-gradient-to-r from-indigo-950/90 via-slate-900/90 to-emerald-950/90 border border-indigo-500/30 rounded-2xl shadow-2xl backdrop-blur-md flex flex-wrap items-center justify-between gap-4 animate-in slide-in-from-top-2 duration-200">
          <div className="flex items-center space-x-3">
            <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center text-white text-xs font-bold">
              {selectedIds.size}
            </div>
            <div>
              <p className="text-sm font-bold text-white">
                {selectedIds.size} Sample{selectedIds.size === 1 ? '' : 's'} Selected for Bulk Action
              </p>
              <p className="text-xs text-slate-400">
                {selectedMissingDrcCount > 0 
                  ? `${selectedMissingDrcCount} missing DRC percentage` 
                  : 'All selected samples have valid DRC results ready!'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Quick Common DRC Input in Bar */}
            <div className="flex items-center gap-1.5 bg-black/40 px-3 py-1 rounded-xl border border-white/10">
              <span className="text-xs text-slate-400">Batch DRC:</span>
              <input 
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={commonDrc}
                onChange={e => setCommonDrc(e.target.value)}
                placeholder="e.g. 78.50"
                className="w-20 bg-slate-900 border border-white/10 rounded-lg px-2 py-1 text-xs text-white font-mono font-bold focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <span className="text-xs text-slate-400">%</span>
              <button
                type="button"
                onClick={applyCommonDrcToSelected}
                className="px-2.5 py-1 bg-indigo-600/30 hover:bg-indigo-600/60 text-indigo-200 text-xs font-bold rounded-lg transition-colors cursor-pointer"
              >
                Apply
              </button>
            </div>

            {/* Bulk Publish Button */}
            <button
              type="button"
              onClick={() => setIsBulkModalOpen(true)}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-emerald-600/30 flex items-center space-x-2 cursor-pointer"
            >
              <ICONS.Check className="w-4 h-4" />
              <span>Bulk Publish Results ({selectedIds.size})</span>
            </button>

            <button
              type="button"
              onClick={deselectAll}
              className="px-3 py-2 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Primary Toolbar */}
      <GlassCard className="p-4 border-indigo-500/10">
        <div className="flex flex-col gap-4">
          
          {/* Top Row: Queue Status Tabs, Match Counter & Select All */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 pb-3">
            <div className="flex items-center gap-1.5 bg-black/30 p-1 rounded-xl border border-white/5">
              <button
                type="button"
                onClick={() => setQueueFilter('QUEUED')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  queueFilter === 'QUEUED' 
                    ? 'bg-pink-600 text-white shadow-lg shadow-pink-600/30' 
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Pending Analysis ({queuedCount})
              </button>
              <button
                type="button"
                onClick={() => setQueueFilter('PUBLISHED')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  queueFilter === 'PUBLISHED' 
                    ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/30' 
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Certified Results ({publishedCount})
              </button>
              <button
                type="button"
                onClick={() => setQueueFilter('ALL')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  queueFilter === 'ALL' 
                    ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' 
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                All Samples ({allSamples.length})
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleOpenCodeReportModal}
                className="px-3 py-1.5 bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/30 text-indigo-300 hover:text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                title="Generate sequential Code-Wise Lab Report"
              >
                <ICONS.FileText className="w-3.5 h-3.5" />
                <span>Code Report</span>
              </button>

              <button
                type="button"
                onClick={selectAllFiltered}
                className="px-3 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-xs font-bold text-indigo-300 hover:text-white transition-colors cursor-pointer flex items-center space-x-1.5"
              >
                <span>{selectedIds.size === filteredSamples.length && filteredSamples.length > 0 ? '✓ Selected All' : 'Select All Filtered'}</span>
                <span className="font-mono text-slate-400">({filteredSamples.length})</span>
              </button>

              <div className="text-xs text-slate-400">
                Showing <strong className="text-white">{filteredSamples.length}</strong> matching sample{filteredSamples.length === 1 ? '' : 's'}
              </div>
            </div>
          </div>

          {/* Quick List Selector Pills - Always accessible to Lab Technician */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1 flex items-center gap-1">
                <ICONS.Filter className="w-3 h-3 text-indigo-400" />
                <span>Select Sample List:</span>
              </span>
              {[
                { id: 'ALL', label: `All Samples (${allSamples.length})`, activeColor: 'bg-white/10 text-white border-white/20' },
                { id: 'INDIVIDUAL', label: `Individual List (${indCount})`, activeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
                { id: 'RPS', label: `RPS Sample List (${rpsCount})`, activeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/40' },
                { id: 'RPS_INDIVIDUAL', label: `Sub Sample List (${subCount})`, activeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/40' },
              ].map(tab => {
                const active = selectedSupplierList === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setSelectedSupplierList(tab.id as SupplierListFilter);
                      setSortDirection('CODE_ASC');
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      active 
                        ? `${tab.activeColor} shadow-md font-bold` 
                        : 'border-white/5 bg-slate-900/60 text-slate-400 hover:text-white hover:bg-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {isBlindTesting && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[11px] font-medium">
                <ICONS.Shield className="w-3.5 h-3.5 text-amber-400" />
                <span>Blind QA: Supplier Identities Masked</span>
              </div>
            )}
          </div>

          {/* Controls: Search Code, Collection Center Dropdown, Sort By / List Selection Dropdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
            
            {/* 1. Search Code Input */}
            <div className="lg:col-span-4 relative">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Search Code
              </label>
              <div className="relative">
                <ICONS.Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={searchCode}
                  onChange={(e) => setSearchCode(e.target.value)}
                  placeholder="Filter by Sample Code (e.g. S01, RWH101)..."
                  className="w-full bg-slate-900/70 border border-white/10 rounded-xl pl-10 pr-8 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                />
                {searchCode && (
                  <button
                    type="button"
                    onClick={() => setSearchCode('')}
                    className="absolute right-3 top-2.5 text-slate-500 hover:text-white text-xs cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* 2. Collection Center Dropdown */}
            <div className="lg:col-span-4">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1 flex items-center justify-between">
                <span>Collection Center</span>
                {selectedCenter && (
                  <button 
                    onClick={() => setSelectedCenter('')} 
                    className="text-[10px] text-indigo-400 hover:underline normal-case cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </label>
              <div className="relative">
                <select
                  value={selectedCenter}
                  onChange={(e) => setSelectedCenter(e.target.value)}
                  className="w-full bg-slate-900/70 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer appearance-none pr-8"
                >
                  <option value="">All Collection Centers ({availableCenters.length})</option>
                  {availableCenters.map(center => {
                    const countInCenter = allSamples.filter(s => s.entryPoint === center).length;
                    return (
                      <option key={center} value={center}>
                        📍 {center} ({countInCenter} samples)
                      </option>
                    );
                  })}
                </select>
                <div className="pointer-events-none absolute right-3 top-3 text-slate-400 text-xs">
                  ▼
                </div>
              </div>
            </div>

            {/* 3. Sort By & Sample List Dropdown */}
            <div className="lg:col-span-4">
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Sort By / Sample List
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setSortDirection(prev => prev === 'CODE_ASC' ? 'CODE_DESC' : 'CODE_ASC');
                  }}
                  className="text-[10px] text-indigo-400 hover:text-indigo-300 font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                  title="Quick toggle Sample Identity sort direction"
                >
                  <span>Identity:</span>
                  <span className="font-mono text-white underline">
                    {sortDirection === 'CODE_ASC' ? 'A → Z ▲' : 'Z → A ▼'}
                  </span>
                </button>
              </div>

              <div className="relative">
                <select
                  value={currentSelectValue}
                  onChange={(e) => handleDropdownChange(e.target.value)}
                  className="w-full bg-slate-900/70 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer appearance-none pr-8 font-medium"
                >
                  <optgroup label="Show Specific List Only">
                    <option value="LIST_INDIVIDUAL">
                      👤 Individual List Only ({indCount} samples)
                    </option>
                    <option value="LIST_RPS">
                      🏢 RPS Sample List Only ({rpsCount} samples)
                    </option>
                    <option value="LIST_SUB">
                      🔗 Sub Sample List Only ({subCount} samples)
                    </option>
                  </optgroup>
                  <optgroup label="Sort by Sample List Group">
                    <option value="SORT_INDIVIDUAL_FIRST">
                      Sort: Individual List First (then Code)
                    </option>
                    <option value="SORT_RPS_FIRST">
                      Sort: RPS Sample List First (then Code)
                    </option>
                    <option value="SORT_SUB_FIRST">
                      Sort: Sub Sample List First (then Code)
                    </option>
                  </optgroup>
                  <optgroup label="Show All Samples (Identity Sort)">
                    <option value="ALL_CODE_ASC">
                      All Samples - Identity (A → Z / Ascending)
                    </option>
                    <option value="ALL_CODE_DESC">
                      All Samples - Identity (Z → A / Descending)
                    </option>
                  </optgroup>
                  <optgroup label="Date & Metric Sorting">
                    <option value="DATE_DESC">Date: Newest First</option>
                    <option value="DATE_ASC">Date: Oldest First</option>
                    {!isBlindTesting && (
                      <option value="BARRELS_DESC">Quantity: High to Low</option>
                    )}
                  </optgroup>
                </select>
                <div className="pointer-events-none absolute right-3 top-3 text-slate-400 text-xs">
                  ▼
                </div>
              </div>
            </div>

          </div>

          {/* Active Filter Indicators */}
          {hasActiveFilters && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/5 text-xs">
              <span className="text-slate-500 font-medium">Active:</span>
              
              {selectedSupplierList !== 'ALL' && (
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold ${
                  selectedSupplierList === 'INDIVIDUAL' 
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' 
                    : selectedSupplierList === 'RPS'
                      ? 'bg-blue-500/10 border-blue-500/30 text-blue-300'
                      : 'bg-purple-500/10 border-purple-500/30 text-purple-300'
                }`}>
                  Showing Only: {selectedSupplierList === 'INDIVIDUAL' ? 'Individual List' : selectedSupplierList === 'RPS' ? 'RPS Sample List' : 'Sub Sample List'}
                  <button 
                    onClick={() => { setSelectedSupplierList('ALL'); setSortDirection('CODE_ASC'); }} 
                    className="hover:text-white cursor-pointer ml-1 font-bold"
                  >
                    ✕
                  </button>
                </span>
              )}

              {searchCode.trim() && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 rounded-lg font-mono">
                  Code: "{searchCode}"
                  <button onClick={() => setSearchCode('')} className="hover:text-white cursor-pointer">✕</button>
                </span>
              )}

              {selectedCenter && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-pink-500/10 border border-pink-500/20 text-pink-300 rounded-lg">
                  📍 {selectedCenter}
                  <button onClick={() => setSelectedCenter('')} className="hover:text-white cursor-pointer">✕</button>
                </span>
              )}

              <button
                type="button"
                onClick={clearFilters}
                className="text-xs text-slate-400 hover:text-white underline cursor-pointer ml-auto"
              >
                Clear All Filters
              </button>
            </div>
          )}
        </div>
      </GlassCard>

      {/* Samples Presentation: Classic Form Display vs Card Display */}
      {viewMode === 'classic' ? (
        /* CLASSIC FORM DISPLAY (Laboratory Bench Register / DRC Test Entry Form) */
        <div className="rounded-2xl border border-white/10 bg-slate-950/80 shadow-2xl overflow-hidden animate-in fade-in duration-200">
          
          {/* Form Header Strip */}
          <div className="p-4 bg-slate-900/90 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-indigo-600/20 text-indigo-400 rounded-xl border border-indigo-500/30">
                <ICONS.Flask className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <span>DRC Laboratory Test Entry Form</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-slate-300 font-normal">
                    Classic Bench Register
                  </span>
                  {isBlindTesting && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                      <ICONS.Shield className="w-3 h-3" />
                      Blind QA Active
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-400">
                  {isBlindTesting
                    ? 'Technician mode: Supplier names, quantities & dates are masked for unbiased testing. Enter DRC % and press Enter to jump to the next sample.'
                    : 'Standard mode: Enter DRC results and quality remarks. Press Enter in any DRC field to jump to the next row.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 text-xs">
              <span className="text-slate-400">
                Showing <strong className="text-white">{filteredSamples.length}</strong> samples
              </span>
              <button
                type="button"
                onClick={selectAllFiltered}
                className="px-3 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-indigo-300 hover:text-white font-bold transition-colors cursor-pointer"
              >
                {selectedIds.size === filteredSamples.length && filteredSamples.length > 0 ? 'Deselect All' : 'Select All'}
              </button>
            </div>
          </div>

          {/* Classic Form Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900/95 border-b border-white/10 text-[10px] font-bold text-slate-400 uppercase tracking-wider select-none">
                  <th className="px-3.5 py-3.5 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={selectedIds.size === filteredSamples.length && filteredSamples.length > 0}
                      onChange={selectAllFiltered}
                      className="w-4 h-4 rounded border-white/20 bg-slate-900 text-indigo-600 focus:ring-0 cursor-pointer"
                      title="Select all filtered samples"
                    />
                  </th>
                  <th className="px-3 py-3.5 w-12 text-center">#</th>
                  <th className="px-4 py-3.5">Sample Code</th>
                  <th className="px-4 py-3.5">Collection Center</th>
                  {!isBlindTesting && (
                    <>
                      <th className="px-4 py-3.5">Dates</th>
                      <th className="px-4 py-3.5">Supplier Name</th>
                      <th className="px-3 py-3.5 text-center">Barrels</th>
                    </>
                  )}
                  <th className="px-4 py-3.5 text-center">Status</th>
                  <th className="px-4 py-3.5 w-44">DRC Result (%) *</th>
                  <th className="px-4 py-3.5">Quality Remarks / Observations</th>
                  <th className="px-4 py-3.5 text-center w-28">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 font-sans">
                {filteredSamples.map((s, idx) => {
                  const isCertified = s.status === SampleStatus.RESULT_READY;
                  const isSelected = selectedIds.has(s.id);
                  const draft = editingResults[s.id];
                  const hasDrc = draft && draft.drc !== '' && !isNaN(Number(draft.drc));

                  return (
                    <tr 
                      key={s.id} 
                      className={`transition-colors ${
                        isSelected 
                          ? 'bg-indigo-950/30 hover:bg-indigo-950/40' 
                          : idx % 2 === 0 
                            ? 'bg-slate-900/40 hover:bg-white/[0.04]' 
                            : 'bg-transparent hover:bg-white/[0.04]'
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="px-3.5 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(s.id)}
                          className="w-4 h-4 rounded border-white/20 bg-slate-900 text-indigo-600 focus:ring-0 cursor-pointer"
                        />
                      </td>

                      {/* Sl. No */}
                      <td className="px-3 py-3 text-center font-mono text-slate-500 text-[11px]">
                        {idx + 1}
                      </td>

                      {/* Sample Code & Identity */}
                      <td className="px-4 py-3">
                        <div className="flex items-center space-x-2">
                          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${isCertified ? 'bg-emerald-400' : 'bg-pink-500 animate-pulse'}`} />
                          <span className="font-mono font-bold text-white text-sm tracking-tight">{s.code}</span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-500 block pl-4">
                          #{s.serialNumber || s.id.slice(0, 4)}
                        </span>
                      </td>

                      {/* Collection Center */}
                      <td className="px-4 py-3">
                        <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-medium">
                          <ICONS.MapPin className="w-3 h-3 text-indigo-400 flex-shrink-0" />
                          <span className="truncate max-w-[130px]">{s.entryPoint || 'Unassigned'}</span>
                        </div>
                      </td>

                      {/* Sample & Lifting Dates + Supplier & Barrels (ONLY if NOT blind testing) */}
                      {!isBlindTesting && (
                        <>
                          <td className="px-4 py-3 text-[11px] space-y-0.5">
                            <div className="text-slate-300">
                              <span className="text-slate-500">Sample:</span> {s.sampleDate || '—'}
                            </div>
                            <div className="text-slate-400">
                              <span className="text-slate-500">Lifted:</span> {s.liftingDate || '—'}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-white truncate max-w-xs">{s.supplierName}</p>
                            <span className="text-[10px] text-slate-400">
                              {(s.supplierType || 'INDIVIDUAL').replace('_', ' ')}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center font-mono font-bold text-white">
                            {s.barrels}
                          </td>
                        </>
                      )}

                      {/* Status Badge */}
                      <td className="px-4 py-3 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          isCertified 
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' 
                            : 'bg-pink-500/15 text-pink-300 border border-pink-500/30'
                        }`}>
                          {isCertified ? 'Certified' : 'Queued'}
                        </span>
                      </td>

                      {/* DRC Numeric Input (Classic Form with Enter navigation) */}
                      <td className="px-4 py-3">
                        <div className="relative">
                          <input
                            id={`drc-input-${idx}`}
                            type="number"
                            step="0.01"
                            min="0"
                            max="100"
                            value={draft?.drc ?? ''}
                            onChange={e => updateField(s.id, 'drc', e.target.value === '' ? '' : parseFloat(e.target.value))}
                            onKeyDown={e => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const nextInput = document.getElementById(`drc-input-${idx + 1}`);
                                if (nextInput) nextInput.focus();
                              }
                            }}
                            placeholder="e.g. 78.50"
                            className={`w-full bg-slate-900 border rounded-xl pl-3 pr-7 py-2 text-sm font-mono font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all ${
                              isCertified 
                                ? 'border-emerald-500/40 text-emerald-300 bg-emerald-950/20' 
                                : hasDrc 
                                  ? 'border-indigo-500/50 text-white' 
                                  : 'border-white/15 text-white placeholder-slate-500'
                            }`}
                          />
                          <span className="absolute right-2.5 top-2 text-xs font-bold text-slate-500 pointer-events-none">%</span>
                        </div>
                      </td>

                      {/* Quality Remarks Input */}
                      <td className="px-4 py-3">
                        <input
                          type="text"
                          value={draft?.remark || ''}
                          onChange={e => updateField(s.id, 'remark', e.target.value)}
                          placeholder="Bench notes, quality condition..."
                          className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 transition-all"
                        />
                      </td>

                      {/* Publish / Update Action Button */}
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => publishResult(s.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer whitespace-nowrap ${
                            isCertified
                              ? 'bg-emerald-600/25 hover:bg-emerald-600/45 text-emerald-300 border border-emerald-500/30'
                              : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/30'
                          }`}
                          title={isCertified ? 'Update published result' : 'Certify & publish DRC'}
                        >
                          {isCertified ? 'Update' : 'Publish'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Form Summary Footer */}
          <div className="p-4 bg-slate-900/90 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-4 text-slate-400">
              <div>
                <span>Total Samples: </span>
                <strong className="text-white font-mono">{filteredSamples.length}</strong>
              </div>
              <div>
                <span>Certified: </span>
                <strong className="text-emerald-400 font-mono">
                  {filteredSamples.filter(s => s.status === SampleStatus.RESULT_READY).length}
                </strong>
              </div>
              <div>
                <span>Pending Analysis: </span>
                <strong className="text-pink-400 font-mono">
                  {filteredSamples.filter(s => s.status !== SampleStatus.RESULT_READY).length}
                </strong>
              </div>
              <div>
                <span>Ready to Publish in Drafts: </span>
                <strong className="text-indigo-300 font-mono">
                  {filteredSamples.filter(s => {
                    const d = editingResults[s.id];
                    return d && d.drc !== '' && !isNaN(Number(d.drc));
                  }).length}
                </strong>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {selectedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setIsBulkModalOpen(true)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold shadow-lg shadow-emerald-600/30 transition-all cursor-pointer flex items-center space-x-1.5"
                >
                  <ICONS.Check className="w-4 h-4" />
                  <span>Bulk Publish ({selectedIds.size} Selected)</span>
                </button>
              )}
            </div>
          </div>

        </div>
      ) : (
        /* CARD DISPLAY (Alternative View) */
        <div className="grid gap-4">
          {filteredSamples.map(s => {
            const isCertified = s.status === SampleStatus.RESULT_READY;
            const isRps = s.supplierType === 'RPS';
            const isSub = s.supplierType === 'RPS_INDIVIDUAL';
            const isSelected = selectedIds.has(s.id);

            return (
              <GlassCard key={s.id} className={`relative transition-all border ${
                isSelected ? 'border-indigo-500/60 bg-indigo-950/20' : 'hover:border-white/20'
              }`}>
                <div className="grid lg:grid-cols-12 gap-5 items-center">
                  
                  {/* Selection Checkbox & Identity */}
                  <div className="lg:col-span-3 flex items-start space-x-3">
                    <div className="pt-1">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(s.id)}
                        className="w-5 h-5 rounded border-white/20 bg-slate-900 text-indigo-600 focus:ring-0 cursor-pointer"
                        title="Select for bulk publish"
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                          Sample Identity
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">
                          #{s.serialNumber || s.id.slice(0, 4)}
                        </span>
                      </div>
                      <p className="text-2xl font-mono font-bold text-white mt-0.5 tracking-tight">
                        {s.code}
                      </p>
                      
                      <div className="flex items-center space-x-2 mt-1.5">
                        <div className={`w-2 h-2 rounded-full ${
                          isCertified ? 'bg-emerald-400' : 'bg-pink-500 animate-pulse'
                        }`} />
                        <p className={`text-xs font-bold uppercase tracking-wider ${
                          isCertified ? 'text-emerald-400' : 'text-pink-400'
                        }`}>
                          {isCertified ? 'Certified' : 'Queued for Lab'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Collection Center & Supplier Info (Masked if Blind Testing) */}
                  <div className="lg:col-span-3 space-y-1.5">
                    <div className="flex items-center gap-2">
                      {!isBlindTesting && isColVisible('supplierType') && (
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                          isRps ? 'bg-blue-500/10 text-blue-300 border-blue-500/30' :
                          isSub ? 'bg-purple-500/10 text-purple-300 border-purple-500/30' :
                          'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                        }`}>
                          {isRps ? 'RPS' : isSub ? 'Sub-Supplier' : 'Individual'}
                        </span>
                      )}

                      {isColVisible('entryPoint') && (
                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-[10px] font-medium">
                          <ICONS.MapPin className="w-3 h-3" />
                          <span>{s.entryPoint || 'Unassigned'}</span>
                        </div>
                      )}
                    </div>

                    {!isBlindTesting ? (
                      <div>
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
                          Supplier & Quantity
                        </span>
                        <p className="text-sm font-semibold text-white truncate">{s.supplierName}</p>
                        {isColVisible('barrels') && (
                          <p className="text-xs text-slate-400">
                            {s.barrels} Barrels
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="p-2 rounded-xl bg-slate-900/60 border border-amber-500/20">
                        <span className="text-[10px] font-bold text-amber-400/90 uppercase tracking-widest flex items-center gap-1">
                          <ICONS.Shield className="w-3 h-3 text-amber-400" />
                          <span>Blind QA Identity</span>
                        </span>
                        <p className="text-xs font-mono font-semibold text-white mt-0.5">
                          Sample Tag #{s.serialNumber || s.id.slice(0, 5)}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          Supplier & Qty masked for blind lab analysis
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Dates Info */}
                  {(isColVisible('sampleDate') || isColVisible('liftingDate')) && (
                    <div className="lg:col-span-2 space-y-1 text-xs">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
                        Dates
                      </span>
                      {isColVisible('sampleDate') && (
                        <p className="text-slate-300">
                          <span className="text-slate-500">Sample:</span> {s.sampleDate || 'N/A'}
                        </p>
                      )}
                      {isColVisible('liftingDate') && (
                        <p className="text-slate-300">
                          <span className="text-slate-500">Lifting:</span> {s.liftingDate || 'N/A'}
                        </p>
                      )}
                      {s.resultDate && (
                        <p className="text-emerald-400 text-[11px]">
                          <span className="text-emerald-600">Certified:</span> {new Date(s.resultDate).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Lab DRC and Remarks Controls */}
                  <div className={`grid grid-cols-1 ${isColVisible('remark') ? 'sm:grid-cols-2' : ''} gap-3 items-end ${
                    (isColVisible('sampleDate') || isColVisible('liftingDate')) ? 'lg:col-span-4' : 'lg:col-span-6'
                  }`}>
                    {isColVisible('drc') && (
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
                          DRC Result (%)
                        </label>
                        <div className="relative">
                          <input 
                            type="number" 
                            step="0.01" 
                            min="0"
                            max="100"
                            value={editingResults[s.id]?.drc ?? ''}
                            onChange={e => updateField(s.id, 'drc', e.target.value === '' ? '' : parseFloat(e.target.value))}
                            className={`w-full bg-slate-900 border rounded-xl px-3 py-2 text-white font-mono font-bold focus:border-indigo-500 focus:outline-none text-sm ${
                              isCertified ? 'border-emerald-500/30 text-emerald-300' : 'border-white/10'
                            }`}
                            placeholder="e.g. 78.50"
                          />
                          <span className="absolute right-3 top-2 text-xs text-slate-500 font-bold">%</span>
                        </div>
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
                        {isColVisible('remark') ? 'Remarks & Publish' : 'Publish Action'}
                      </label>
                      <div className="flex gap-2">
                        {isColVisible('remark') && (
                          <input 
                            type="text" 
                            value={editingResults[s.id]?.remark || ''}
                            onChange={e => updateField(s.id, 'remark', e.target.value)}
                            className="flex-1 min-w-0 bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                            placeholder="Notes..."
                          />
                        )}
                        <button 
                          type="button"
                          onClick={() => publishResult(s.id)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-lg cursor-pointer whitespace-nowrap ${
                            isCertified 
                              ? 'bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 border border-emerald-500/30' 
                              : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/30'
                          }`}
                          title={isCertified ? 'Update published certification' : 'Certify & Publish DRC'}
                        >
                          {isCertified ? 'Update' : 'Publish'}
                        </button>
                      </div>
                    </div>
                  </div>

                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      {/* Empty State when no matching samples */}
      {filteredSamples.length === 0 && (
        <div className="text-center py-16 bg-white/[0.02] rounded-3xl border border-white/5 border-dashed space-y-3">
          <ICONS.Flask className="w-12 h-12 text-slate-600 mx-auto" />
          <h3 className="text-white font-semibold">
            {selectedSupplierList === 'INDIVIDUAL' 
              ? 'No Individual Samples Found'
              : selectedSupplierList === 'RPS'
                ? 'No RPS Samples Found'
                : selectedSupplierList === 'RPS_INDIVIDUAL'
                  ? 'No Sub-Supplier Samples Found'
                  : 'No Samples Found'}
          </h3>
          <p className="text-slate-500 text-xs max-w-sm mx-auto">
            {hasActiveFilters 
              ? `No samples match your current filters.`
              : queueFilter === 'QUEUED' 
                ? 'There are currently no samples queued for lab analysis.'
                : 'No samples in this category.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              Reset Search & Show All Samples
            </button>
          )}
        </div>
      )}

      {/* Bulk Result Publish Modal */}
      {isBulkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-white/15 rounded-3xl max-w-4xl w-full p-6 shadow-2xl space-y-5 flex flex-col max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-3 border-b border-white/10">
              <div>
                <h3 className="text-xl font-bold text-white tracking-tight flex items-center gap-2.5">
                  <span className="p-1.5 rounded-lg bg-emerald-600/20 text-emerald-400">
                    <ICONS.Check className="w-5 h-5" />
                  </span>
                  <span>Bulk Result Publish ({selectedSamplesList.length} Samples)</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Certify and publish lab results for all selected samples simultaneously.
                </p>
              </div>
              <button
                onClick={() => setIsBulkModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Batch Fill Helper */}
            <div className="p-4 bg-slate-950/80 rounded-2xl border border-white/10 space-y-3">
              <span className="text-xs font-bold text-indigo-300 uppercase tracking-wider block">
                ⚡ Optional: Apply Common Result to All Selected
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-4">
                  <label className="text-[10px] text-slate-400 uppercase font-bold block mb-1">
                    Common DRC (%)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={commonDrc}
                    onChange={e => setCommonDrc(e.target.value)}
                    placeholder="e.g. 78.50"
                    className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-white font-mono font-bold text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label className="text-[10px] text-slate-400 uppercase font-bold block mb-1">
                    Common Remarks (Optional)
                  </label>
                  <input
                    type="text"
                    value={commonRemark}
                    onChange={e => setCommonRemark(e.target.value)}
                    placeholder="e.g. Standard batch pass"
                    className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="button"
                    onClick={applyCommonDrcToSelected}
                    className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-indigo-600/30 transition-all cursor-pointer"
                  >
                    Apply to All Selected
                  </button>
                </div>
              </div>
            </div>

            {/* Selected Samples Table with Review & Inline Edit */}
            <div className="flex-1 overflow-y-auto rounded-2xl border border-white/10 bg-black/30">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-white/[0.02]">
                    <th className="px-4 py-3 w-10 text-center">#</th>
                    <th className="px-4 py-3">Sample Code</th>
                    {!isBlindTesting ? (
                      <>
                        <th className="px-4 py-3">Dates</th>
                        <th className="px-4 py-3">Supplier & Category</th>
                        <th className="px-4 py-3">Center</th>
                        <th className="px-4 py-3 text-center">Barrels</th>
                      </>
                    ) : (
                      <th className="px-4 py-3">Center</th>
                    )}
                    <th className="px-4 py-3 w-36">DRC Result (%) *</th>
                    <th className="px-4 py-3">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-xs">
                  {selectedSamplesList.map((s, idx) => {
                    const d = editingResults[s.id];
                    const hasValidDrc = d && d.drc !== '' && !isNaN(Number(d.drc));

                    return (
                      <tr key={s.id} className="hover:bg-white/5 transition-colors">
                        <td className="px-4 py-3 text-center font-mono text-slate-500">{idx + 1}</td>
                        <td className="px-4 py-3 font-mono font-bold text-white text-sm">
                          {s.code}
                        </td>
                        {!isBlindTesting ? (
                          <>
                            <td className="px-4 py-3 text-slate-300 text-xs">
                              <div><span className="text-slate-500">Sample:</span> {s.sampleDate || '—'}</div>
                              <div><span className="text-slate-500">Lifted:</span> {s.liftingDate || '—'}</div>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-semibold text-white truncate max-w-xs">{s.supplierName}</p>
                              <span className="text-[10px] text-slate-400">{s.supplierType.replace('_', ' ')}</span>
                            </td>
                            <td className="px-4 py-3 text-slate-300">{s.entryPoint}</td>
                            <td className="px-4 py-3 text-center font-mono text-slate-300">{s.barrels}</td>
                          </>
                        ) : (
                          <td className="px-4 py-3 text-slate-300">
                            <div className="inline-flex items-center gap-1">
                              <ICONS.MapPin className="w-3.5 h-3.5 text-indigo-400" />
                              <span>{s.entryPoint || 'Unassigned'}</span>
                            </div>
                          </td>
                        )}
                        <td className="px-4 py-3">
                          <div className="relative">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              max="100"
                              value={d?.drc ?? ''}
                              onChange={e => updateField(s.id, 'drc', e.target.value === '' ? '' : parseFloat(e.target.value))}
                              placeholder="Required"
                              className={`w-full bg-slate-900 border rounded-xl px-2.5 py-1.5 text-xs font-mono font-bold focus:outline-none ${
                                hasValidDrc 
                                  ? 'border-emerald-500/50 text-emerald-300' 
                                  : 'border-red-500/50 text-red-300 placeholder-red-400/50'
                              }`}
                            />
                            <span className="absolute right-2.5 top-1.5 text-xs text-slate-500 font-bold">%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="text"
                            value={d?.remark || ''}
                            onChange={e => updateField(s.id, 'remark', e.target.value)}
                            placeholder="Optional note"
                            className="w-full bg-slate-900 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Validation Notice & Footer Actions */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-white/10">
              <div className="text-xs">
                {selectedMissingDrcCount > 0 ? (
                  <span className="text-amber-400 font-medium flex items-center gap-1.5">
                    <span>⚠️</span>
                    <span>{selectedMissingDrcCount} of {selectedSamplesList.length} samples missing DRC %</span>
                  </span>
                ) : (
                  <span className="text-emerald-400 font-medium flex items-center gap-1.5">
                    <span>✓</span>
                    <span>All {selectedSamplesList.length} samples have valid DRC values and are ready to publish!</span>
                  </span>
                )}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsBulkModalOpen(false)}
                  className="px-4 py-2.5 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmBulkPublish}
                  disabled={selectedMissingDrcCount > 0}
                  className={`px-6 py-2.5 rounded-xl text-xs font-bold transition-all shadow-xl flex items-center space-x-2 ${
                    selectedMissingDrcCount === 0
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/40 cursor-pointer'
                      : 'bg-emerald-950/40 text-emerald-600 border border-emerald-900 cursor-not-allowed'
                  }`}
                >
                  <ICONS.Check className="w-4 h-4" />
                  <span>Confirm & Publish {selectedSamplesList.length} Results</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* =========================================================================
          CODE-WISE LAB REPORT MODAL (Code From to Last Code Entered)
          Includes Paper Size Selection: A4 Size & Half of A4 Size (A5)
         ========================================================================= */}
      {isCodeReportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-white/15 rounded-3xl max-w-5xl w-full shadow-2xl flex flex-col max-h-[94vh] my-auto overflow-hidden">
            
            {/* Modal Header (Pinned at Top) */}
            <div className="flex items-start justify-between p-4 sm:p-5 pb-3 border-b border-white/10 shrink-0 bg-slate-900/95">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-indigo-600/20 text-indigo-400 rounded-xl border border-indigo-500/30">
                  <ICONS.FileText className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                      Code-Wise Laboratory DRC Inspection Report
                    </h3>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                      {codeReportPaperSize === 'a4' ? '📄 A4 Sheet' : '📝 Half of A4 (A5)'}
                    </span>
                    {isBlindTesting && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                        <ICONS.Shield className="w-3 h-3" />
                        Blind QA
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Sequential DRC Inspection Report for Sample Codes: <strong className="text-white font-mono">{codeFrom || firstAvailableCode || 'Start'}</strong> to <strong className="text-white font-mono">{codeTo || lastAvailableCode || lastEnteredCode || 'End'}</strong> ({codeFilteredSamples.length} samples).
                  </p>
                </div>
              </div>

              {/* View Tabs & Close Button */}
              <div className="flex items-center gap-2">
                <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-white/10 text-xs">
                  <button
                    type="button"
                    onClick={() => setCodeReportActiveTab('inspection')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      codeReportActiveTab === 'inspection' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                    title="View complete DRC inspection register with supplier, barrels, remarks, and certification status"
                  >
                    <span>📋 Inspection Register</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeReportActiveTab('sheet')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      codeReportActiveTab === 'sheet' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                    title="View official printable 3-column lab sheet layout"
                  >
                    <span>📄 3-Col Sheet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeReportActiveTab('table')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      codeReportActiveTab === 'table' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                    title="View 3-column live bench table register"
                  >
                    <span>⚡ Live Table</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsCodeReportModalOpen(false)}
                  className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-white/5 transition-colors cursor-pointer text-base leading-none"
                  title="Close modal"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Modal Body (Scrollable in Middle) */}
            <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
              
              {/* Datalist for Sample Codes */}
              <datalist id="report-code-datalist">
                {availableCodesList.map(c => (
                  <option key={c} value={c} />
                ))}
              </datalist>

            {/* Range Controls & Configuration Box */}
            <div className="p-4 bg-slate-950/80 rounded-2xl border border-white/10 space-y-4">
              
              {/* Row 1: Code From & Code To Inputs with Quick Set Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                
                {/* Code From */}
                <div className="lg:col-span-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Code From (Start)
                    </label>
                    {firstAvailableCode && (
                      <button
                        type="button"
                        onClick={() => setCodeFrom(firstAvailableCode)}
                        className="text-[10px] text-indigo-400 hover:text-indigo-300 font-mono underline cursor-pointer"
                        title="Set to the earliest sample code in the system"
                      >
                        First: {firstAvailableCode}
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      value={codeFrom}
                      onChange={(e) => setCodeFrom(e.target.value)}
                      placeholder={`e.g. ${firstAvailableCode || 'S01'}`}
                      className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono font-bold text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                    {codeFrom && (
                      <button
                        type="button"
                        onClick={() => setCodeFrom('')}
                        className="absolute right-2.5 top-2 text-slate-500 hover:text-white text-xs cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                {/* Code To */}
                <div className="lg:col-span-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Code To (End Range)
                    </label>
                    {lastEnteredCode && (
                      <button
                        type="button"
                        onClick={() => setCodeTo(lastEnteredCode)}
                        className="text-[10px] text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1 cursor-pointer bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20"
                        title="Set to the last sample entered into the system"
                      >
                        <span>⚡ Last Entered:</span>
                        <span className="font-mono">{lastEnteredCode}</span>
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      value={codeTo}
                      onChange={(e) => setCodeTo(e.target.value)}
                      placeholder={`e.g. ${lastEnteredCode || 'S15'}`}
                      className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono font-bold text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                    {codeTo && (
                      <button
                        type="button"
                        onClick={() => setCodeTo('')}
                        className="absolute right-2.5 top-2 text-slate-500 hover:text-white text-xs cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                {/* Status Filter for Code Report */}
                <div className="lg:col-span-4 space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Report Status Scope
                  </label>
                  <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-white/10 text-xs">
                    {(['ALL', 'QUEUED', 'PUBLISHED'] as const).map(scope => (
                      <button
                        key={scope}
                        type="button"
                        onClick={() => setCodeReportStatusFilter(scope)}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          codeReportStatusFilter === scope
                            ? 'bg-indigo-600 text-white shadow'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {scope === 'ALL' ? 'All' : scope === 'QUEUED' ? 'Pending' : 'Certified'}
                      </button>
                    ))}
                  </div>
                </div>

              </div>

              {/* Row 2: Select Collection Center Wise, Sample List Wise, and Sort By */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-white/5">
                
                {/* Collection Center Wise */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <ICONS.MapPin className="w-3 h-3 text-indigo-400" />
                    <span>Collection Center Wise</span>
                  </label>
                  <select
                    value={codeReportCenter}
                    onChange={(e) => setCodeReportCenter(e.target.value)}
                    className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                  >
                    <option value="">All Collection Centers ({allSamples.length} Total)</option>
                    {entryPoints.map(ep => {
                      const count = allSamples.filter(s => s.entryPoint === ep.name).length;
                      return (
                        <option key={ep.id} value={ep.name}>
                          {ep.name} ({count} samples)
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Sample List Wise */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <ICONS.Filter className="w-3 h-3 text-indigo-400" />
                    <span>Sample List Wise</span>
                  </label>
                  <select
                    value={codeReportSampleList}
                    onChange={(e) => setCodeReportSampleList(e.target.value as any)}
                    className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                  >
                    <option value="ALL">All Sample Lists (All Suppliers)</option>
                    <option value="INDIVIDUAL">👤 Individual List Only</option>
                    <option value="RPS">🏢 RPS Sample List Only</option>
                    <option value="RPS_INDIVIDUAL">🔗 Sub Sample List Only</option>
                  </select>
                </div>

                {/* Sort By */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <ICONS.Clock className="w-3 h-3 text-indigo-400" />
                    <span>Sort By</span>
                  </label>
                  <select
                    value={codeReportSort}
                    onChange={(e) => setCodeReportSort(e.target.value as any)}
                    className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                  >
                    <optgroup label="Sort by Sample List Group">
                      <option value="SORT_INDIVIDUAL_FIRST">Sort: Individual List First (then Code)</option>
                      <option value="SORT_RPS_FIRST">Sort: RPS Sample List First (then Code)</option>
                      <option value="SORT_SUB_FIRST">Sort: Sub Sample List First (then Code)</option>
                    </optgroup>
                    <optgroup label="Sort by Sample Code">
                      <option value="CODE_ASC">Sample Code (Ascending: S01 → S99)</option>
                      <option value="CODE_DESC">Sample Code (Descending: S99 → S01)</option>
                    </optgroup>
                    <optgroup label="Sort by DRC Result (%)">
                      <option value="DRC_DESC">DRC Result: High → Low (%)</option>
                      <option value="DRC_ASC">DRC Result: Low → High (%)</option>
                    </optgroup>
                    <optgroup label="Sort by Date">
                      <option value="DATE_DESC">Date: Newest Entry First</option>
                      <option value="DATE_ASC">Date: Oldest Entry First</option>
                    </optgroup>
                  </select>
                </div>

              </div>

              {/* Quick Sort by Sample List Pills for Lab Technician */}
              <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-white/5 text-xs">
                <span className="text-[10px] uppercase font-bold text-slate-400 mr-1 flex items-center gap-1">
                  <span>Quick Sort:</span>
                </span>
                <button
                  type="button"
                  onClick={() => setCodeReportSort('SORT_INDIVIDUAL_FIRST')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all border cursor-pointer ${
                    codeReportSort === 'SORT_INDIVIDUAL_FIRST'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-sm font-bold'
                      : 'bg-slate-900/60 text-slate-400 border-white/5 hover:text-white hover:bg-slate-900'
                  }`}
                  title="Sort report by Individual List first, followed by RPS and Sub Sample List"
                >
                  👤 Individual List First
                </button>
                <button
                  type="button"
                  onClick={() => setCodeReportSort('SORT_RPS_FIRST')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all border cursor-pointer ${
                    codeReportSort === 'SORT_RPS_FIRST'
                      ? 'bg-blue-500/20 text-blue-300 border-blue-500/40 shadow-sm font-bold'
                      : 'bg-slate-900/60 text-slate-400 border-white/5 hover:text-white hover:bg-slate-900'
                  }`}
                  title="Sort report by RPS Sample List first"
                >
                  🏢 RPS Sample List First
                </button>
                <button
                  type="button"
                  onClick={() => setCodeReportSort('SORT_SUB_FIRST')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all border cursor-pointer ${
                    codeReportSort === 'SORT_SUB_FIRST'
                      ? 'bg-purple-500/20 text-purple-300 border-purple-500/40 shadow-sm font-bold'
                      : 'bg-slate-900/60 text-slate-400 border-white/5 hover:text-white hover:bg-slate-900'
                  }`}
                  title="Sort report by Sub Sample List first"
                >
                  🔗 Sub Sample List First
                </button>
                <button
                  type="button"
                  onClick={() => setCodeReportSort('CODE_ASC')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all border cursor-pointer ${
                    codeReportSort === 'CODE_ASC'
                      ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40 shadow-sm font-bold'
                      : 'bg-slate-900/60 text-slate-400 border-white/5 hover:text-white hover:bg-slate-900'
                  }`}
                  title="Sort strictly by Sample Code in ascending order (S01, S02, ...)"
                >
                  🔢 Code Ascending (A → Z)
                </button>
              </div>

              {/* Row 3: Paper Size, 3-Column Layout Direction, and Quick Range Presets */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/5">
                
                <div className="flex flex-wrap items-center gap-3">
                  {/* Paper Size Selection Toggle */}
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <ICONS.Printer className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Paper:</span>
                    </span>
                    <div className="flex items-center bg-slate-900 p-1 rounded-xl border border-white/10 text-xs">
                      <button
                        type="button"
                        onClick={() => setCodeReportPaperSize('a4')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                          codeReportPaperSize === 'a4'
                            ? 'bg-indigo-600 text-white shadow-md'
                            : 'text-slate-400 hover:text-white'
                        }`}
                        title="Standard A4 sheet in landscape/portrait orientation (297 × 210 mm)"
                      >
                        <span>📄 A4 Size</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCodeReportPaperSize('half_a4')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                          codeReportPaperSize === 'half_a4'
                            ? 'bg-indigo-600 text-white shadow-md'
                            : 'text-slate-400 hover:text-white'
                        }`}
                        title="Half of A4 sheet (A5 Landscape 210 × 148 mm - compact for lab registers)"
                      >
                        <span>📝 Half of A4 (A5)</span>
                      </button>
                    </div>
                  </div>

                  {/* 3-Column Flow Direction */}
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <ICONS.Columns className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Flow:</span>
                    </span>
                    <div className="flex items-center bg-slate-900 p-1 rounded-xl border border-white/10 text-xs">
                      <button
                        type="button"
                        onClick={() => setCodeReportLayout('row_by_row')}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          codeReportLayout === 'row_by_row'
                            ? 'bg-indigo-600 text-white shadow-md'
                            : 'text-slate-400 hover:text-white'
                        }`}
                        title="Items fill sequentially across row 1, then row 2 (1, 2, 3 → 4, 5, 6)"
                      >
                        <span>➡️ 1, 2, 3 →</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCodeReportLayout('col_by_col')}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          codeReportLayout === 'col_by_col'
                            ? 'bg-indigo-600 text-white shadow-md'
                            : 'text-slate-400 hover:text-white'
                        }`}
                        title="Items fill down column 1, then column 2 (↓ 1, 2, 3)"
                      >
                        <span>⬇️ ↓ 1, 2, 3</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Quick Presets for Code Selection */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                    Quick Range:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCodeFrom('');
                      setCodeTo('');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      !codeFrom && !codeTo
                        ? 'bg-indigo-600/30 text-indigo-300 border-indigo-500/40 font-bold'
                        : 'bg-white/5 hover:bg-white/10 text-slate-300 border-white/5'
                    }`}
                    title="Show all samples in system without code range limits"
                  >
                    All Codes ({allSamples.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (firstAvailableCode) setCodeFrom(firstAvailableCode);
                      if (lastAvailableCode || lastEnteredCode) setCodeTo(lastAvailableCode || lastEnteredCode);
                    }}
                    className="px-2.5 py-1 bg-white/5 hover:bg-white/10 text-indigo-300 rounded-lg text-xs font-mono font-medium border border-white/5 transition-colors cursor-pointer"
                    title="Set range from first code to last code in sequential system order"
                  >
                    {firstAvailableCode || 'Start'} → {lastAvailableCode || lastEnteredCode || 'End'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (availableCodesList.length > 0) {
                        const count = Math.min(10, availableCodesList.length);
                        setCodeFrom(availableCodesList[availableCodesList.length - count]);
                        setCodeTo(lastAvailableCode || lastEnteredCode);
                      }
                    }}
                    className="px-2.5 py-1 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-xs font-medium border border-white/5 transition-colors cursor-pointer"
                  >
                    Last 10
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (availableCodesList.length > 0) {
                        const count = Math.min(25, availableCodesList.length);
                        setCodeFrom(availableCodesList[availableCodesList.length - count]);
                        setCodeTo(lastAvailableCode || lastEnteredCode);
                      }
                    }}
                    className="px-2.5 py-1 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-xs font-medium border border-white/5 transition-colors cursor-pointer"
                  >
                    Last 25
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (availableCodesList.length > 0) {
                        const count = Math.min(50, availableCodesList.length);
                        setCodeFrom(availableCodesList[availableCodesList.length - count]);
                        setCodeTo(lastAvailableCode || lastEnteredCode);
                      }
                    }}
                    className="px-2.5 py-1 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-xs font-medium border border-white/5 transition-colors cursor-pointer"
                  >
                    Last 50
                  </button>
                </div>

              </div>

            </div>

            {/* KPI Summary Metrics for Code Range */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="p-2.5 rounded-xl bg-slate-950/60 border border-white/5 text-center">
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block">Code Scope</span>
                <span className="text-xs font-mono font-bold text-indigo-300 mt-0.5 block truncate">
                  {codeFrom || firstAvailableCode || 'Start'} → {codeTo || lastEnteredCode || 'End'}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-950/60 border border-white/5 text-center">
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block">Total in Range</span>
                <span className="text-sm font-mono font-bold text-white mt-0.5 block">
                  {codeFilteredSamples.length}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/20 text-center">
                <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-400 block">Certified DRC</span>
                <span className="text-sm font-mono font-bold text-emerald-300 mt-0.5 block">
                  {codeReportCertifiedList.length}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-pink-950/30 border border-pink-500/20 text-center">
                <span className="text-[9px] font-bold uppercase tracking-wider text-pink-400 block">Pending Analysis</span>
                <span className="text-sm font-mono font-bold text-pink-300 mt-0.5 block">
                  {codeReportPendingCount}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-950/60 border border-white/5 text-center col-span-2 sm:col-span-1">
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block">Avg DRC (%)</span>
                <span className="text-sm font-mono font-bold text-white mt-0.5 block">
                  {codeReportAvgDrc}%
                </span>
              </div>
            </div>

              {/* View 1: 3-Column Table Register (Interactive Live View) */}
              {codeReportActiveTab === 'table' && (
                <div className="rounded-2xl border border-white/10 bg-black/40 overflow-hidden">
                  {codeFilteredSamples.length > 0 ? (
                    (() => {
                      const { rows } = splitIntoThreeColumns(codeFilteredSamples, codeReportLayout);
                      return (
                        <div className="overflow-x-auto min-w-full">
                          <table className="w-full text-left border-collapse text-xs min-w-[660px]">
                            <thead className="bg-slate-900 border-b border-white/10 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                              <tr>
                                {/* Col 1 */}
                                <th className="px-2.5 py-2.5 w-10 text-center font-bold">#</th>
                                <th className="px-3 py-2.5 font-bold">Sample Code</th>
                                <th className="px-3 py-2.5 text-center w-28 font-bold">DRC Result (%)</th>

                                {/* Separator */}
                                <th className="w-2.5 px-0 bg-slate-800/80 border-x border-white/10"></th>

                                {/* Col 2 */}
                                <th className="px-2.5 py-2.5 w-10 text-center font-bold">#</th>
                                <th className="px-3 py-2.5 font-bold">Sample Code</th>
                                <th className="px-3 py-2.5 text-center w-28 font-bold">DRC Result (%)</th>

                                {/* Separator */}
                                <th className="w-2.5 px-0 bg-slate-800/80 border-x border-white/10"></th>

                                {/* Col 3 */}
                                <th className="px-2.5 py-2.5 w-10 text-center font-bold">#</th>
                                <th className="px-3 py-2.5 font-bold">Sample Code</th>
                                <th className="px-3 py-2.5 text-center w-28 font-bold">DRC Result (%)</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5 font-sans">
                              {rows.map((row, rIdx) => {
                                const renderColCell = (item?: { s: Sample; idx: number }) => {
                                  if (!item) {
                                    return (
                                      <>
                                        <td className="px-2.5 py-2 text-center text-slate-600 bg-white/[0.01]">—</td>
                                        <td className="px-3 py-2 text-slate-600 bg-white/[0.01]">—</td>
                                        <td className="px-3 py-2 text-center text-slate-600 bg-white/[0.01]">—</td>
                                      </>
                                    );
                                  }
                                  const isCert = item.s.status === SampleStatus.RESULT_READY && item.s.drc !== undefined && item.s.drc !== '';
                                  return (
                                    <>
                                      <td className="px-2.5 py-2 text-center font-mono text-slate-500 text-[11px]">
                                        {item.idx}
                                      </td>
                                      <td className="px-3 py-2">
                                        <div className="flex items-center gap-1.5">
                                          <span className="font-mono font-bold text-white text-sm">{item.s.code}</span>
                                          <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                                            (item.s.supplierType || 'INDIVIDUAL') === 'INDIVIDUAL' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                                            item.s.supplierType === 'RPS' ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30' :
                                            'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                                          }`} title={(item.s.supplierType || 'INDIVIDUAL') === 'INDIVIDUAL' ? 'Individual List' : item.s.supplierType === 'RPS' ? 'RPS Sample List' : 'Sub Sample List'}>
                                            {(item.s.supplierType || 'INDIVIDUAL') === 'INDIVIDUAL' ? 'Ind' : item.s.supplierType === 'RPS' ? 'RPS' : 'Sub'}
                                          </span>
                                        </div>
                                      </td>
                                      <td className="px-3 py-2 text-center">
                                        {isCert ? (
                                          <span className="font-mono font-bold text-emerald-400 text-sm">
                                            {Number(item.s.drc).toFixed(2)}%
                                          </span>
                                        ) : (
                                          <span className="text-pink-400/80 font-mono text-[11px] italic">
                                            Pending
                                          </span>
                                        )}
                                      </td>
                                    </>
                                  );
                                };

                                return (
                                  <tr key={rIdx} className="hover:bg-white/5 transition-colors">
                                    {renderColCell(row.item1)}
                                    <td className="px-0 bg-slate-800/40 border-x border-white/5"></td>
                                    {renderColCell(row.item2)}
                                    <td className="px-0 bg-slate-800/40 border-x border-white/5"></td>
                                    {renderColCell(row.item3)}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()
                  ) : (
                    <div className="py-12 text-center space-y-3 px-4">
                      <ICONS.FileText className="w-8 h-8 text-slate-600 mx-auto" />
                      <p className="text-sm font-semibold text-white">No Samples Found Matching Filters</p>
                      <p className="text-xs text-slate-400 max-w-md mx-auto">
                        No samples match the range between "{codeFrom || 'Start'}" and "{codeTo || 'End'}" with the current filters.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setCodeFrom('');
                          setCodeTo('');
                          setCodeReportCenter('');
                          setCodeReportSampleList('ALL');
                          setCodeReportStatusFilter('ALL');
                        }}
                        className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <span>Reset Filters & Show All Samples ({allSamples.length})</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* View 2: Comprehensive Laboratory DRC Inspection Register */}
              {codeReportActiveTab === 'inspection' && (
                <div className="rounded-2xl border border-white/10 bg-slate-950/80 overflow-hidden shadow-xl">
                  {codeFilteredSamples.length > 0 ? (
                    <>
                      <div className="p-3 bg-slate-900 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white flex items-center gap-1.5">
                            <ICONS.FileText className="w-4 h-4 text-indigo-400" />
                            <span>Comprehensive Laboratory DRC Inspection Register</span>
                          </span>
                          <span className="font-mono text-indigo-300 bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20 text-[11px]">
                            {codeFilteredSamples.length} Samples
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-slate-400 text-[11px]">
                          <span>Sort: <strong className="text-white">{getSortLabel(codeReportSort)}</strong></span>
                          <span>•</span>
                          <span>List: <strong className="text-white">
                            {codeReportSampleList === 'ALL' ? 'All Sample Lists' : 
                             codeReportSampleList === 'INDIVIDUAL' ? 'Individual List' : 
                             codeReportSampleList === 'RPS' ? 'RPS Sample List' : 'Sub Sample List'}
                          </strong></span>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs min-w-[760px]">
                          <thead className="bg-slate-900/95 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-white/10 select-none">
                            <tr>
                              <th className="px-3 py-2.5 w-10 text-center">#</th>
                              <th className="px-3.5 py-2.5">Sample Code</th>
                              <th className="px-3 py-2.5">Supplier List</th>
                              <th className="px-3.5 py-2.5">Supplier / Society Name</th>
                              <th className="px-3.5 py-2.5">Collection Center</th>
                              <th className="px-2.5 py-2.5 text-center w-16">Barrels</th>
                              <th className="px-3.5 py-2.5 text-center w-28">Certified DRC (%)</th>
                              <th className="px-3.5 py-2.5">Remarks / Notes</th>
                              <th className="px-3 py-2.5 text-center w-24">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/5 font-sans">
                            {codeFilteredSamples.map((s, idx) => {
                              const isCert = s.status === SampleStatus.RESULT_READY && s.drc !== undefined && s.drc !== '';
                              const sType = s.supplierType || 'INDIVIDUAL';
                              return (
                                <tr key={s.id} className="hover:bg-white/5 transition-colors">
                                  <td className="px-3 py-2.5 text-center font-mono text-slate-500 text-[11px]">
                                    {idx + 1}
                                  </td>
                                  <td className="px-3.5 py-2.5 font-mono font-bold text-white text-sm">
                                    <div className="flex items-center gap-1.5">
                                      <span className={`w-1.5 h-1.5 rounded-full ${isCert ? 'bg-emerald-400' : 'bg-pink-500 animate-pulse'}`} />
                                      <span>{s.code}</span>
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border inline-block ${
                                      sType === 'INDIVIDUAL' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' :
                                      sType === 'RPS' ? 'bg-blue-500/15 text-blue-300 border-blue-500/30' :
                                      'bg-purple-500/15 text-purple-300 border-purple-500/30'
                                    }`}>
                                      {sType === 'INDIVIDUAL' ? '👤 Individual' : sType === 'RPS' ? '🏢 RPS Society' : '🔗 Sub Sample'}
                                    </span>
                                  </td>
                                  <td className="px-3.5 py-2.5 text-slate-200 font-medium">
                                    {isBlindTesting ? '•••••••••• (Masked in QA)' : (s.supplierName || '—')}
                                  </td>
                                  <td className="px-3.5 py-2.5 text-indigo-300">
                                    {s.entryPoint || 'Unassigned'}
                                  </td>
                                  <td className="px-2.5 py-2.5 text-center font-mono font-bold text-slate-300">
                                    {isBlindTesting ? '—' : (s.barrels ?? 0)}
                                  </td>
                                  <td className="px-3.5 py-2.5 text-center">
                                    {isCert ? (
                                      <span className="font-mono font-bold text-emerald-400 text-sm">
                                        {Number(s.drc).toFixed(2)}%
                                      </span>
                                    ) : (
                                      <span className="text-pink-400/80 font-mono text-[11px] italic">
                                        Pending
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3.5 py-2.5 text-slate-400 text-[11px]">
                                    {s.remark || '—'}
                                  </td>
                                  <td className="px-3 py-2.5 text-center">
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                      isCert ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' : 'bg-pink-500/15 text-pink-300 border border-pink-500/30'
                                    }`}>
                                      {isCert ? 'Certified' : 'Pending'}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : (
                    <div className="py-12 text-center space-y-3 px-4">
                      <ICONS.FileText className="w-8 h-8 text-slate-600 mx-auto" />
                      <p className="text-sm font-semibold text-white">No Samples Found Matching Filters</p>
                      <p className="text-xs text-slate-400 max-w-md mx-auto">
                        No samples match the range between "{codeFrom || 'Start'}" and "{codeTo || 'End'}" with the current filters.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setCodeFrom('');
                          setCodeTo('');
                          setCodeReportCenter('');
                          setCodeReportSampleList('ALL');
                          setCodeReportStatusFilter('ALL');
                        }}
                        className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <span>Reset Filters & Show All Samples ({allSamples.length})</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* View 3: Printable Sheet Simulation (Embedded A4 Preview) */}
              {codeReportActiveTab === 'sheet' && (
                <div className="bg-slate-950 p-4 sm:p-6 rounded-2xl border border-white/10 flex justify-center overflow-x-auto">
                  <div 
                    className={`bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-300 w-full transition-all ${
                      codeReportPaperSize === 'half_a4' 
                        ? 'max-w-3xl p-5 text-[11px] space-y-3' 
                        : 'max-w-5xl p-6 sm:p-7 text-xs space-y-4'
                    }`}
                  >
                    {/* Simulated Sheet Header with Exact Official Format */}
                    <OfficialReportHeader 
                      subtitle="Official Code-Wise DRC Register (3-Column Laboratory Sheet)" 
                      extraInfo={
                        <div className="flex flex-wrap items-center justify-between text-[10px] text-slate-600 mt-1.5 pt-1.5 border-t border-slate-200">
                          <span>Sequential testing for Sample Codes: <strong className="text-slate-900 font-mono">{codeFrom || firstAvailableCode || 'Start'}</strong> to <strong className="text-slate-900 font-mono">{codeTo || lastAvailableCode || lastEnteredCode || 'End'}</strong></span>
                          <span>Ref: <strong className="text-slate-900 font-mono">LAB-COD-{new Date().getFullYear()}</strong> • Date: <strong>{new Date().toLocaleDateString('en-GB')}</strong> • Paper: <strong className="text-indigo-700 uppercase">{codeReportPaperSize === 'half_a4' ? 'Half A4' : 'A4 Size'}</strong></span>
                        </div>
                      }
                    />

                    {/* Filter Details Strip */}
                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2 font-mono">
                      <div>Center: <strong className="text-slate-900 font-sans">{codeReportCenter || 'All Centers'}</strong></div>
                      <span className="text-slate-300">•</span>
                      <div>List: <strong className="text-slate-900 font-sans">
                        {codeReportSampleList === 'ALL' ? 'All Sample Lists' : 
                         codeReportSampleList === 'INDIVIDUAL' ? 'Individual List' : 
                         codeReportSampleList === 'RPS' ? 'RPS Sample List' : 'Sub Sample List'}
                      </strong></div>
                      <span className="text-slate-300">•</span>
                      <div>Sort: <strong className="text-slate-900 font-sans">
                        {codeReportSort === 'SORT_INDIVIDUAL_FIRST' ? 'Individual List First (then Code)' :
                         codeReportSort === 'SORT_RPS_FIRST' ? 'RPS Sample List First (then Code)' :
                         codeReportSort === 'SORT_SUB_FIRST' ? 'Sub Sample List First (then Code)' :
                         codeReportSort === 'CODE_ASC' ? 'Code (Ascending S01→S99)' :
                         codeReportSort === 'CODE_DESC' ? 'Code (Descending S99→S01)' :
                         codeReportSort === 'DRC_DESC' ? 'DRC (Highest First)' :
                         codeReportSort === 'DRC_ASC' ? 'DRC (Lowest First)' :
                         codeReportSort === 'DATE_DESC' ? 'Newest Entry First' : 'Oldest Entry First'}
                      </strong></div>
                    </div>

                    {/* Simulated Sheet KPIs */}
                    <div className="grid grid-cols-4 gap-2 text-center">
                      <div className="p-1.5 bg-slate-50 border border-slate-200 rounded">
                        <span className="text-[8px] font-bold text-slate-500 uppercase block">Code Scope</span>
                        <span className="text-[11px] font-mono font-bold text-slate-900">
                          {codeFrom || firstAvailableCode || 'Start'} → {codeTo || lastEnteredCode || 'End'}
                        </span>
                      </div>
                      <div className="p-1.5 bg-slate-50 border border-slate-200 rounded">
                        <span className="text-[8px] font-bold text-slate-500 uppercase block">Total Samples</span>
                        <span className="text-[11px] font-mono font-bold text-slate-900">
                          {codeFilteredSamples.length}
                        </span>
                      </div>
                      <div className="p-1.5 bg-emerald-50 border border-emerald-200 rounded">
                        <span className="text-[8px] font-bold text-emerald-700 uppercase block">Certified Results</span>
                        <span className="text-[11px] font-mono font-bold text-emerald-800">
                          {codeReportCertifiedList.length}
                        </span>
                      </div>
                      <div className="p-1.5 bg-slate-50 border border-slate-200 rounded">
                        <span className="text-[8px] font-bold text-slate-500 uppercase block">Average DRC (%)</span>
                        <span className="text-[11px] font-mono font-bold text-slate-900">
                          {codeReportAvgDrc}%
                        </span>
                      </div>
                    </div>

                    {/* Simulated 3-Column Table on Sheet */}
                    {(() => {
                      const { rows } = splitIntoThreeColumns(codeFilteredSamples, codeReportLayout);
                      return (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse border border-slate-300 text-[10px] sm:text-[11px] table-fixed min-w-[620px]">
                            <thead>
                              <tr className="bg-slate-100 text-[9px] font-bold uppercase text-slate-700 border-b border-slate-300">
                                {/* Col 1 */}
                                <th className="p-1.5 border border-slate-300 w-8 text-center">#</th>
                                <th className="p-1.5 border border-slate-300">Sample Code</th>
                                <th className="p-1.5 border border-slate-300 text-center w-24">DRC Result (%)</th>

                                {/* Divider */}
                                <th className="w-2 p-0 bg-slate-200 border border-slate-300"></th>

                                {/* Col 2 */}
                                <th className="p-1.5 border border-slate-300 w-8 text-center">#</th>
                                <th className="p-1.5 border border-slate-300">Sample Code</th>
                                <th className="p-1.5 border border-slate-300 text-center w-24">DRC Result (%)</th>

                                {/* Divider */}
                                <th className="w-2 p-0 bg-slate-200 border border-slate-300"></th>

                                {/* Col 3 */}
                                <th className="p-1.5 border border-slate-300 w-8 text-center">#</th>
                                <th className="p-1.5 border border-slate-300">Sample Code</th>
                                <th className="p-1.5 border border-slate-300 text-center w-24">DRC Result (%)</th>
                              </tr>
                            </thead>
                            <tbody>
                              {rows.map((row, rIdx) => {
                                const renderSimCell = (item?: { s: Sample; idx: number }) => {
                                  if (!item) {
                                    return (
                                      <>
                                        <td className="p-1.5 border border-slate-200 text-center text-slate-400">—</td>
                                        <td className="p-1.5 border border-slate-200 text-slate-400">—</td>
                                        <td className="p-1.5 border border-slate-200 text-center text-slate-400">—</td>
                                      </>
                                    );
                                  }
                                  const isCert = item.s.status === SampleStatus.RESULT_READY && item.s.drc !== undefined && item.s.drc !== '';
                                  return (
                                    <>
                                      <td className="p-1.5 border border-slate-200 text-center font-mono text-slate-500">
                                        {item.idx}
                                      </td>
                                      <td className="p-1.5 border border-slate-200 font-mono font-bold text-indigo-900">
                                        <div className="flex items-center justify-between gap-1">
                                          <span>{item.s.code}</span>
                                          <span className={`text-[8px] font-mono font-extrabold px-1 py-0.2 rounded border ${
                                            (item.s.supplierType || 'INDIVIDUAL') === 'INDIVIDUAL' ? 'bg-emerald-50 text-emerald-700 border-emerald-300' :
                                            item.s.supplierType === 'RPS' ? 'bg-blue-50 text-blue-700 border-blue-300' :
                                            'bg-purple-50 text-purple-700 border-purple-300'
                                          }`} title={(item.s.supplierType || 'INDIVIDUAL') === 'INDIVIDUAL' ? 'Individual List' : item.s.supplierType === 'RPS' ? 'RPS Sample List' : 'Sub Sample List'}>
                                            {(item.s.supplierType || 'INDIVIDUAL') === 'INDIVIDUAL' ? 'Ind' : item.s.supplierType === 'RPS' ? 'RPS' : 'Sub'}
                                          </span>
                                        </div>
                                      </td>
                                      <td className="p-1.5 border border-slate-200 text-center font-mono font-bold">
                                        {isCert ? (
                                          <span className="text-emerald-800">{Number(item.s.drc).toFixed(2)}%</span>
                                        ) : (
                                          <span className="text-rose-600 font-semibold text-[9px] uppercase">Pending</span>
                                        )}
                                      </td>
                                    </>
                                  );
                                };
                                return (
                                  <tr key={rIdx} className={rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                                    {renderSimCell(row.item1)}
                                    <td className="p-0 bg-slate-200 border border-slate-300"></td>
                                    {renderSimCell(row.item2)}
                                    <td className="p-0 bg-slate-200 border border-slate-300"></td>
                                    {renderSimCell(row.item3)}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()}

                    {/* Simulated Signatures */}
                    <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-300 text-center text-[10px] text-slate-500">
                      <div className="border-t border-dashed border-slate-300 pt-1">Tested by (Lab Analyst)</div>
                      <div className="border-t border-dashed border-slate-300 pt-1">Verified by (QA In-Charge)</div>
                      <div className="border-t border-dashed border-slate-300 pt-1">Approved by (Head of Lab)</div>
                    </div>
                  </div>
                </div>
              )}

            </div>

            {/* Modal Footer Actions (Pinned at Bottom) */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 sm:p-5 pt-3 border-t border-white/10 shrink-0 bg-slate-900">
              
              {/* Paper Selection Indicator */}
              <div className="text-xs text-slate-400 flex flex-wrap items-center gap-2">
                <span>Print Target:</span>
                <span className="font-bold text-indigo-300 bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 rounded text-[11px]">
                  {codeReportPaperSize === 'a4' ? '📄 A4 Sheet' : '📝 Half of A4 / A5'}
                </span>
                <span className="text-slate-600">•</span>
                <span className="text-slate-400 text-[11px]">
                  Flow: <strong className="text-slate-300">{codeReportLayout === 'row_by_row' ? 'Row-Wise (1, 2, 3 →)' : 'Column-Wise (↓)'}</strong>
                </span>
                <span className="text-slate-600">•</span>
                <span className="text-slate-400 text-[11px]">
                  Showing: <strong className="text-white">{codeFilteredSamples.length}</strong> samples
                </span>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCodeReportCsv}
                  disabled={codeFilteredSamples.length === 0}
                  className="px-3.5 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer border border-white/10 disabled:opacity-50"
                  title="Export filtered code range to CSV spreadsheet"
                >
                  📥 Export CSV
                </button>

                <button
                  type="button"
                  onClick={() => setIsCodeReportPreviewOpen(true)}
                  disabled={codeFilteredSamples.length === 0}
                  className="px-3.5 py-2 bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-200 rounded-xl text-xs font-bold transition-colors cursor-pointer border border-indigo-500/30 disabled:opacity-50 flex items-center gap-1.5"
                  title="Preview exact printable sheet in full screen before printing"
                >
                  <ICONS.Eye className="w-3.5 h-3.5" />
                  <span>Fullscreen Sheet</span>
                </button>

                <button
                  type="button"
                  onClick={() => handlePrintCodeReport(codeReportPaperSize, codeReportActiveTab === 'inspection' ? 'inspection' : 'sheet')}
                  disabled={codeFilteredSamples.length === 0}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-emerald-600/30 transition-all cursor-pointer flex items-center space-x-1.5 disabled:opacity-50"
                  title="Print laboratory report in active format"
                >
                  <ICONS.Printer className="w-4 h-4" />
                  <span>
                    {codeReportActiveTab === 'inspection'
                      ? `Print Inspection Report (${codeReportPaperSize === 'a4' ? 'A4' : 'Half of A4'})`
                      : `Print 3-Col Sheet (${codeReportPaperSize === 'a4' ? 'A4' : 'Half of A4'})`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsCodeReportModalOpen(false)}
                  className="px-3.5 py-2 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>

            </div>

          </div>
        </div>
      )}

      {/* =========================================================================
          ON-SCREEN PRINTABLE SHEET PREVIEW MODAL
          Allows visual verification of A4 vs Half of A4 layout before physical printing
         ========================================================================= */}
      {isCodeReportPreviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-white/20 rounded-3xl max-w-6xl w-full p-4 sm:p-6 shadow-2xl flex flex-col max-h-[96vh]">
            
            {/* Preview Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10 mb-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span>🖨️ On-Screen Print Preview</span>
                  <span className="text-xs font-mono font-normal text-slate-400">
                    ({codeFrom || firstAvailableCode || 'Start'} → {codeTo || lastAvailableCode || lastEnteredCode || 'End'})
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  Visual simulation of the printed document. You can toggle paper sizes and format below.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* View Format Switcher */}
                <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-white/10 text-xs">
                  <button
                    type="button"
                    onClick={() => setCodeReportActiveTab('sheet')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      codeReportActiveTab !== 'inspection' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    📄 3-Col Sheet
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeReportActiveTab('inspection')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      codeReportActiveTab === 'inspection' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    📋 Full Inspection Register
                  </button>
                </div>

                {/* Paper Switcher in Preview */}
                <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-white/10 text-xs">
                  <button
                    type="button"
                    onClick={() => setCodeReportPaperSize('a4')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      codeReportPaperSize === 'a4' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    📄 A4 Size
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeReportPaperSize('half_a4')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      codeReportPaperSize === 'half_a4' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    📝 Half of A4 (A5)
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handlePrintCodeReport(codeReportPaperSize, codeReportActiveTab === 'inspection' ? 'inspection' : 'sheet')}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-emerald-600/30 transition-all cursor-pointer flex items-center space-x-1.5"
                >
                  <ICONS.Printer className="w-4 h-4" />
                  <span>
                    {codeReportActiveTab === 'inspection' ? 'Print Inspection Report' : 'Print 3-Col Sheet'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsCodeReportPreviewOpen(false)}
                  className="px-3 py-2 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  ✕ Close Preview
                </button>
              </div>
            </div>

            {/* Sheet Canvas Container */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-950 rounded-2xl border border-white/10 flex justify-center">
              <div 
                className={`bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-300 w-full transition-all ${
                  codeReportPaperSize === 'half_a4' 
                    ? 'max-w-3xl p-5 text-[11px] space-y-3' 
                    : 'max-w-5xl p-7 text-xs space-y-4'
                }`}
              >
                {/* Official Sheet Header in Fullscreen Preview */}
                <OfficialReportHeader 
                  subtitle={codeReportActiveTab === 'inspection' 
                    ? 'Official Comprehensive Laboratory DRC Inspection Register' 
                    : 'Official Code-Wise DRC Register (3-Column Laboratory Sheet)'} 
                  extraInfo={
                    <div className="flex flex-wrap items-center justify-between text-[10px] text-slate-600 mt-1.5 pt-1.5 border-t border-slate-200">
                      <span>Sequential testing for Sample Codes: <strong className="text-slate-900 font-mono">{codeFrom || firstAvailableCode || 'Start'}</strong> to <strong className="text-slate-900 font-mono">{codeTo || lastAvailableCode || lastEnteredCode || 'End'}</strong></span>
                      <span>Ref: <strong className="text-slate-900 font-mono">LAB-COD-{new Date().getFullYear()}</strong> • Date: <strong>{new Date().toLocaleDateString('en-GB')}</strong> • Paper: <strong className="text-indigo-700 uppercase">{codeReportPaperSize === 'half_a4' ? 'Half A4' : 'A4 Size'}</strong></span>
                    </div>
                  }
                />

                {/* Filter Details Strip */}
                <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2 font-mono">
                  <div>Center: <strong className="text-slate-900 font-sans">{codeReportCenter || 'All Centers'}</strong></div>
                  <span className="text-slate-300">•</span>
                  <div>List: <strong className="text-slate-900 font-sans">
                    {codeReportSampleList === 'ALL' ? 'All Sample Lists' : 
                     codeReportSampleList === 'INDIVIDUAL' ? 'Individual List' : 
                     codeReportSampleList === 'RPS' ? 'RPS Sample List' : 'Sub Sample List'}
                  </strong></div>
                  <span className="text-slate-300">•</span>
                  <div>Sort: <strong className="text-slate-900 font-sans">
                    {getSortLabel(codeReportSort)}
                  </strong></div>
                </div>

                {/* Simulated Sheet KPIs */}
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="p-1.5 bg-slate-50 border border-slate-200 rounded">
                    <span className="text-[8px] font-bold text-slate-500 uppercase block">Code Scope</span>
                    <span className="text-[11px] font-mono font-bold text-slate-900">
                      {codeFrom || firstAvailableCode || 'Start'} → {codeTo || lastAvailableCode || lastEnteredCode || 'End'}
                    </span>
                  </div>
                  <div className="p-1.5 bg-slate-50 border border-slate-200 rounded">
                    <span className="text-[8px] font-bold text-slate-500 uppercase block">Total Samples</span>
                    <span className="text-[11px] font-mono font-bold text-slate-900">
                      {codeFilteredSamples.length}
                    </span>
                  </div>
                  <div className="p-1.5 bg-emerald-50 border border-emerald-200 rounded">
                    <span className="text-[8px] font-bold text-emerald-700 uppercase block">Certified Results</span>
                    <span className="text-[11px] font-mono font-bold text-emerald-800">
                      {codeReportCertifiedList.length}
                    </span>
                  </div>
                  <div className="p-1.5 bg-slate-50 border border-slate-200 rounded">
                    <span className="text-[8px] font-bold text-slate-500 uppercase block">Average DRC (%)</span>
                    <span className="text-[11px] font-mono font-bold text-slate-900">
                      {codeReportAvgDrc}%
                    </span>
                  </div>
                </div>

                {/* Simulated Table: Either Full Inspection Register or 3-Column Sheet */}
                {codeReportActiveTab === 'inspection' ? (
                  <div className="overflow-x-auto w-full">
                    <table className="w-full text-left border-collapse border border-slate-300 text-[10px] sm:text-[11px] min-w-[680px]">
                      <thead>
                        <tr className="bg-slate-100 text-[9px] font-bold uppercase text-slate-700 border-b border-slate-300">
                          <th className="p-1.5 border border-slate-300 w-8 text-center">#</th>
                          <th className="p-1.5 border border-slate-300">Sample Code</th>
                          <th className="p-1.5 border border-slate-300">Supplier List</th>
                          <th className="p-1.5 border border-slate-300">Supplier / Society</th>
                          <th className="p-1.5 border border-slate-300">Center</th>
                          <th className="p-1.5 border border-slate-300 text-center w-14">Bbls</th>
                          <th className="p-1.5 border border-slate-300 text-center w-24">DRC (%)</th>
                          <th className="p-1.5 border border-slate-300">Remarks</th>
                          <th className="p-1.5 border border-slate-300 text-center w-20">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {codeFilteredSamples.map((s, idx) => {
                          const isCert = s.status === SampleStatus.RESULT_READY && s.drc !== undefined && s.drc !== '';
                          const sType = s.supplierType || 'INDIVIDUAL';
                          return (
                            <tr key={s.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                              <td className="p-1.5 border border-slate-200 text-center font-mono text-slate-500">{idx + 1}</td>
                              <td className="p-1.5 border border-slate-200 font-mono font-bold text-indigo-900">{s.code}</td>
                              <td className="p-1.5 border border-slate-200">
                                <span className={`text-[8px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                                  sType === 'INDIVIDUAL' ? 'bg-emerald-50 text-emerald-800 border-emerald-300' :
                                  sType === 'RPS' ? 'bg-blue-50 text-blue-800 border-blue-300' :
                                  'bg-purple-50 text-purple-800 border-purple-300'
                                }`}>
                                  {sType === 'INDIVIDUAL' ? 'Individual' : sType === 'RPS' ? 'RPS' : 'Sub'}
                                </span>
                              </td>
                              <td className="p-1.5 border border-slate-200 font-medium">
                                {isBlindTesting ? '••••••••••' : (s.supplierName || '—')}
                              </td>
                              <td className="p-1.5 border border-slate-200">{s.entryPoint || '—'}</td>
                              <td className="p-1.5 border border-slate-200 text-center font-mono font-bold">
                                {isBlindTesting ? '—' : (s.barrels ?? 0)}
                              </td>
                              <td className="p-1.5 border border-slate-200 text-center font-mono font-bold">
                                {isCert ? (
                                  <span className="text-emerald-800">{Number(s.drc).toFixed(2)}%</span>
                                ) : (
                                  <span className="text-rose-600 font-semibold text-[9px] uppercase">Pending</span>
                                )}
                              </td>
                              <td className="p-1.5 border border-slate-200 text-slate-600">{s.remark || '—'}</td>
                              <td className="p-1.5 border border-slate-200 text-center font-semibold text-[9px] uppercase">
                                {isCert ? <span className="text-emerald-700">Certified</span> : <span className="text-rose-600">Pending</span>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  (() => {
                    const { rows } = splitIntoThreeColumns(codeFilteredSamples, codeReportLayout);
                    return (
                      <div className="overflow-x-auto w-full">
                        <table className="w-full text-left border-collapse border border-slate-300 text-[10px] sm:text-[11px] table-fixed min-w-[620px]">
                          <thead>
                            <tr className="bg-slate-100 text-[9px] font-bold uppercase text-slate-700 border-b border-slate-300">
                              {/* Col 1 */}
                              <th className="p-1.5 border border-slate-300 w-8 text-center">#</th>
                              <th className="p-1.5 border border-slate-300">Sample Code</th>
                              <th className="p-1.5 border border-slate-300 text-center w-24">DRC Result (%)</th>

                              {/* Divider */}
                              <th className="w-2 p-0 bg-slate-200 border border-slate-300"></th>

                              {/* Col 2 */}
                              <th className="p-1.5 border border-slate-300 w-8 text-center">#</th>
                              <th className="p-1.5 border border-slate-300">Sample Code</th>
                              <th className="p-1.5 border border-slate-300 text-center w-24">DRC Result (%)</th>

                              {/* Divider */}
                              <th className="w-2 p-0 bg-slate-200 border border-slate-300"></th>

                              {/* Col 3 */}
                              <th className="p-1.5 border border-slate-300 w-8 text-center">#</th>
                              <th className="p-1.5 border border-slate-300">Sample Code</th>
                              <th className="p-1.5 border border-slate-300 text-center w-24">DRC Result (%)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {rows.map((row, rIdx) => {
                              const renderSimCell = (item?: { s: Sample; idx: number }) => {
                                if (!item) {
                                  return (
                                    <>
                                      <td className="p-1.5 border border-slate-200 text-center text-slate-400">—</td>
                                      <td className="p-1.5 border border-slate-200 text-slate-400">—</td>
                                      <td className="p-1.5 border border-slate-200 text-center text-slate-400">—</td>
                                    </>
                                  );
                                }
                                const isCert = item.s.status === SampleStatus.RESULT_READY && item.s.drc !== undefined && item.s.drc !== '';
                                return (
                                  <>
                                    <td className="p-1.5 border border-slate-200 text-center font-mono text-slate-500">
                                      {item.idx}
                                    </td>
                                    <td className="p-1.5 border border-slate-200 font-mono font-bold text-indigo-900">
                                      <div className="flex items-center justify-between gap-1">
                                        <span>{item.s.code}</span>
                                        <span className={`text-[8px] font-mono font-extrabold px-1 py-0.2 rounded border ${
                                          (item.s.supplierType || 'INDIVIDUAL') === 'INDIVIDUAL' ? 'bg-emerald-50 text-emerald-700 border-emerald-300' :
                                          item.s.supplierType === 'RPS' ? 'bg-blue-50 text-blue-700 border-blue-300' :
                                          'bg-purple-50 text-purple-700 border-purple-300'
                                        }`} title={(item.s.supplierType || 'INDIVIDUAL') === 'INDIVIDUAL' ? 'Individual List' : item.s.supplierType === 'RPS' ? 'RPS Sample List' : 'Sub Sample List'}>
                                          {(item.s.supplierType || 'INDIVIDUAL') === 'INDIVIDUAL' ? 'Ind' : item.s.supplierType === 'RPS' ? 'RPS' : 'Sub'}
                                        </span>
                                      </div>
                                    </td>
                                    <td className="p-1.5 border border-slate-200 text-center font-mono font-bold">
                                      {isCert ? (
                                        <span className="text-emerald-800">{Number(item.s.drc).toFixed(2)}%</span>
                                      ) : (
                                        <span className="text-rose-600 font-semibold text-[9px] uppercase">Pending</span>
                                      )}
                                    </td>
                                  </>
                                );
                              };
                              return (
                                <tr key={rIdx} className={rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                                  {renderSimCell(row.item1)}
                                  <td className="p-0 bg-slate-200 border border-slate-300"></td>
                                  {renderSimCell(row.item2)}
                                  <td className="p-0 bg-slate-200 border border-slate-300"></td>
                                  {renderSimCell(row.item3)}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    );
                  })()
                )}

                {/* Signatures */}
                <div className="grid grid-cols-3 gap-8 pt-6 text-center text-[10px] text-slate-600">
                  <div className="border-t border-slate-900 pt-1 font-semibold">Tested By (Lab Analyst)</div>
                  <div className="border-t border-slate-900 pt-1 font-semibold">Verified By (Quality In-Charge)</div>
                  <div className="border-t border-slate-900 pt-1 font-semibold">Approved By (Head of Lab)</div>
                </div>

              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};

export default Lab;
