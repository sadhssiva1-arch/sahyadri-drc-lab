import React, { useState, useEffect } from 'react';
import { Sample, SampleStatus, EntryPoint, RPS, Individual, RPSIndividual } from '../types';
import { db } from '../services/mockDb';
import { ICONS } from '../constants';
import SearchableSelect from './SearchableSelect';

interface SuperAdminSampleEditModalProps {
  sample: Sample | null;
  isOpen: boolean;
  onClose: () => void;
  onSaved: (updatedSample: Sample) => void;
  onDeleted?: (sampleId: string) => void;
}

export const SuperAdminSampleEditModal: React.FC<SuperAdminSampleEditModalProps> = ({
  sample,
  isOpen,
  onClose,
  onSaved,
  onDeleted
}) => {
  const [formData, setFormData] = useState<Sample | null>(null);
  const [entryPoints, setEntryPoints] = useState<EntryPoint[]>([]);
  const [rpsList, setRpsList] = useState<RPS[]>([]);
  const [individuals, setIndividuals] = useState<Individual[]>([]);
  const [subSuppliers, setSubSuppliers] = useState<RPSIndividual[]>([]);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    if (sample) {
      setFormData({ ...sample });
      setSaveSuccess(false);
    }
  }, [sample]);

  useEffect(() => {
    if (isOpen) {
      setEntryPoints(db.getEntryPoints());
      setRpsList(db.getRPS());
      setIndividuals(db.getIndividuals());
      setSubSuppliers(db.getSubSuppliers());
    }
  }, [isOpen]);

  if (!isOpen || !formData || !sample) return null;

  const handleSupplierChange = (supplierId: string) => {
    if (formData.supplierType === 'RPS') {
      const match = rpsList.find(r => r.id === supplierId);
      setFormData(prev => prev ? ({ ...prev, supplierId, supplierName: match?.name || prev.supplierName }) : null);
    } else if (formData.supplierType === 'INDIVIDUAL') {
      const match = individuals.find(i => i.id === supplierId);
      setFormData(prev => prev ? ({ ...prev, supplierId, supplierName: match?.name || prev.supplierName }) : null);
    } else if (formData.supplierType === 'RPS_INDIVIDUAL') {
      const match = subSuppliers.find(s => s.id === supplierId);
      const parent = match ? rpsList.find(r => r.id === match.rpsId) : null;
      const fullName = match ? (parent ? `${parent.name} / ${match.name}` : match.name) : prev?.supplierName || '';
      setFormData(prev => prev ? ({ ...prev, supplierId, supplierName: fullName }) : null);
    }
  };

  const handleCategoryChange = (newCat: 'RPS' | 'INDIVIDUAL' | 'RPS_INDIVIDUAL') => {
    setFormData(prev => {
      if (!prev) return null;
      return {
        ...prev,
        supplierType: newCat,
        supplierId: '',
        supplierName: ''
      };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData) return;

    db.saveSample(formData);
    setSaveSuccess(true);
    onSaved(formData);

    setTimeout(() => {
      onClose();
    }, 600);
  };

  const handleDelete = () => {
    if (!sample) return;
    if (window.confirm(`SUPER ADMIN ACTION: Are you sure you want to permanently delete sample ${sample.code}? This will remove it from all ledgers and cannot be undone.`)) {
      db.deleteSample(sample.id);
      if (onDeleted) onDeleted(sample.id);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
      <div className="bg-slate-900 border border-amber-500/30 rounded-3xl max-w-2xl w-full p-6 sm:p-7 shadow-2xl relative my-auto space-y-5">
        
        {/* Header Bar */}
        <div className="flex items-start justify-between pb-3 border-b border-white/10">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 font-bold">
              <ICONS.Edit className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  Super Admin Master Override
                </span>
                <span className="font-mono text-xs font-bold text-indigo-400">
                  {formData.code}
                </span>
              </div>
              <h2 className="text-lg font-bold text-white mt-0.5">
                Edit All Sample Details
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {saveSuccess && (
          <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 rounded-xl text-xs text-emerald-300 font-bold flex items-center space-x-2">
            <ICONS.Check className="w-4 h-4 text-emerald-400" />
            <span>Sample details updated successfully!</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Row 1: Sample Code & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Sample Identity Code (ID)
              </label>
              <input
                required
                type="text"
                value={formData.code}
                onChange={e => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-white font-mono font-bold text-sm focus:border-amber-500 outline-none"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Supplier Category
              </label>
              <select
                value={formData.supplierType}
                onChange={e => handleCategoryChange(e.target.value as any)}
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:border-amber-500 outline-none"
              >
                <option value="RPS">RPS Company</option>
                <option value="RPS_INDIVIDUAL">Sub-Supplier (Linked)</option>
                <option value="INDIVIDUAL">Individual Planter</option>
              </select>
            </div>
          </div>

          {/* Row 2: Supplier Selection & Custom Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Select from Directory (Type to Search)
              </label>
              <SearchableSelect
                value={formData.supplierId}
                onChange={handleSupplierChange}
                options={
                  formData.supplierType === 'RPS' 
                    ? rpsList.map(r => ({ id: r.id, name: r.name, subtitle: r.mobile ? `📞 ${r.mobile}` : undefined }))
                    : formData.supplierType === 'INDIVIDUAL'
                    ? individuals.map(i => ({ id: i.id, name: i.name, subtitle: i.mobile ? `📞 ${i.mobile}` : undefined }))
                    : subSuppliers.map(s => {
                        const parent = rpsList.find(r => r.id === s.rpsId);
                        return { id: s.id, name: s.name, subtitle: parent ? `🏢 ${parent.name}` : undefined };
                      })
                }
                placeholder="Type supplier name (e.g. Y, E)..."
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Supplier Name (Recorded)
              </label>
              <input
                required
                type="text"
                value={formData.supplierName}
                onChange={e => setFormData({ ...formData, supplierName: e.target.value })}
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-white font-medium focus:border-amber-500 outline-none"
              />
            </div>
          </div>

          {/* Row 3: Collection Point & Barrels */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Collection Center / Hub (Type to Search)
              </label>
              <SearchableSelect
                value={entryPoints.find(e => e.name === formData.entryPoint)?.id || ''}
                onChange={epId => {
                  const match = entryPoints.find(e => e.id === epId);
                  if (match) setFormData({ ...formData, entryPoint: match.name });
                }}
                options={entryPoints.map(e => ({ id: e.id, name: e.name, code: e.code }))}
                placeholder="Type point name or code..."
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Number of Barrels
              </label>
              <input
                required
                type="number"
                min="1"
                value={formData.barrels}
                onChange={e => setFormData({ ...formData, barrels: Math.max(1, parseInt(e.target.value) || 1) })}
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-white font-mono font-bold focus:border-amber-500 outline-none"
              />
            </div>
          </div>

          {/* Row 4: Sample Date & Lifting Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Sample Date
              </label>
              <input
                type="date"
                value={formData.sampleDate || ''}
                onChange={e => setFormData({ ...formData, sampleDate: e.target.value })}
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-white font-mono focus:border-amber-500 outline-none"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Lifting Date
              </label>
              <input
                type="date"
                value={formData.liftingDate || ''}
                onChange={e => setFormData({ ...formData, liftingDate: e.target.value })}
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-white font-mono focus:border-amber-500 outline-none"
              />
            </div>
          </div>

          {/* Row 5: Testing Status & Certified DRC % */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Workflow Status
              </label>
              <select
                value={formData.status}
                onChange={e => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:border-amber-500 outline-none font-bold"
              >
                <option value={SampleStatus.IN_COLLECTION}>IN COLLECTION (Pending Transfer)</option>
                <option value={SampleStatus.LAB_ENTRY}>LAB ENTRY (Testing In Progress)</option>
                <option value={SampleStatus.RESULT_READY}>RESULT READY (Certified)</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Certified DRC (%)
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  placeholder="e.g. 34.50"
                  value={formData.drc !== undefined ? formData.drc : ''}
                  onChange={e => {
                    const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
                    setFormData({ 
                      ...formData, 
                      drc: val,
                      resultDate: val !== undefined ? (formData.resultDate || Date.now()) : undefined,
                      status: val !== undefined ? SampleStatus.RESULT_READY : formData.status
                    });
                  }}
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-emerald-400 font-mono font-bold text-sm focus:border-amber-500 outline-none"
                />
                <span className="absolute right-3.5 top-2.5 text-slate-500 font-bold">%</span>
              </div>
            </div>
          </div>

          {/* Row 6: Quality Remarks */}
          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
              Quality Assurance Remarks
            </label>
            <input
              type="text"
              placeholder="e.g. Grade A Centrifuge Latex, optimal dry rubber yield"
              value={formData.remark || ''}
              onChange={e => setFormData({ ...formData, remark: e.target.value })}
              className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:border-amber-500 outline-none"
            />
          </div>

          {/* Bottom Actions */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={handleDelete}
              className="w-full sm:w-auto px-4 py-2.5 bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white rounded-xl font-bold transition-all border border-red-500/30 flex items-center justify-center space-x-1.5 cursor-pointer"
            >
              <ICONS.Trash className="w-4 h-4" />
              <span>Delete Sample</span>
            </button>

            <div className="flex items-center space-x-2 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl shadow-lg shadow-amber-500/20 transition-all flex items-center space-x-1.5 cursor-pointer"
              >
                <ICONS.Check className="w-4 h-4" />
                <span>Save All Details</span>
              </button>
            </div>
          </div>
        </form>

      </div>
    </div>
  );
};

export default SuperAdminSampleEditModal;
