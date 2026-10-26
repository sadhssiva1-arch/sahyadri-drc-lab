import { User, UserRole, UserStatus, Sample, SampleStatus, EntryPoint, RPS, Individual, RPSIndividual } from '../types';
import { fetchSheetData, pushDataToSheet } from './sheetService';

type SyncStatusListener = (status: { 
  isSyncing: boolean; 
  type: 'push' | 'pull' | 'idle';
  lastError?: string;
  lastSuccess?: boolean;
}) => void;

type DataChangeListener = () => void;

class MockDB {
  private statusListeners: SyncStatusListener[] = [];
  private dataListeners: DataChangeListener[] = [];
  private syncTimeout: any = null;
  private pollInterval: any = null;
  private lastError: string | undefined = undefined;
  private lastSuccess: boolean = true;

  private getStorage<T>(key: string): T[] {
    try {
      const data = localStorage.getItem(`nexus_${key}`);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  private setStorage<T>(key: string, data: T[]): void {
    localStorage.setItem(`nexus_${key}`, JSON.stringify(data));
  }

  onSyncStatusChange(callback: SyncStatusListener) {
    this.statusListeners.push(callback);
  }

  onDataChange(callback: DataChangeListener) {
    this.dataListeners.push(callback);
  }

  private notifyStatus(isSyncing: boolean, type: 'push' | 'pull' | 'idle' = 'idle', error?: string) {
    if (error) this.lastError = error;
    this.statusListeners.forEach(l => l({ 
      isSyncing, 
      type, 
      lastError: this.lastError,
      lastSuccess: this.lastSuccess 
    }));
  }

  private notifyDataChanged() {
    this.dataListeners.forEach(l => l());
  }

  startAutoPull(intervalMs: number = 60000) {
    if (this.pollInterval) clearInterval(this.pollInterval);
    // Initial sync
    this.syncWithSpreadsheet();
    this.pollInterval = setInterval(() => {
      this.syncWithSpreadsheet();
    }, intervalMs);
  }

  stopAutoPull() {
    if (this.pollInterval) clearInterval(this.pollInterval);
  }

  /**
   * Intelligently merges incoming remote records with current local records.
   * CRITICAL: Preserves all locally created items that haven't synced to Google Sheets yet!
   */
  private mergeById<T extends { id: string; createdAt?: number }>(currentLocal: T[], incomingRemote: T[]): T[] {
    const map = new Map<string, T>();

    // 1. Populate remote items
    incomingRemote.forEach(item => {
      if (item && item.id) {
        map.set(String(item.id), item);
      }
    });

    // 2. Preserve local items that do not exist remotely (e.g. newly added records)
    // If an item is in both, keep the local version if its timestamp or content is newer
    currentLocal.forEach(localItem => {
      if (!localItem || !localItem.id) return;
      const key = String(localItem.id);
      if (!map.has(key)) {
        // Not in cloud yet: NEVER delete! Preserve local record
        map.set(key, localItem);
      } else {
        const remoteItem = map.get(key) as any;
        const localTime = Number(localItem.createdAt) || 0;
        const remoteTime = Number(remoteItem.createdAt) || 0;
        if (localTime >= remoteTime) {
          map.set(key, localItem);
        }
      }
    });

    return Array.from(map.values());
  }

  private triggerAutoPush(sheetName: string) {
    if (this.syncTimeout) clearTimeout(this.syncTimeout);
    this.notifyStatus(true, 'push');
    this.syncTimeout = setTimeout(async () => {
      let data: any[] = [];
      switch(sheetName) {
        case 'Users': data = this.getUsers(); break;
        case 'Samples_RPS': data = this.getSamplesRPS(); break;
        case 'Samples_Sub': data = this.getSamplesSub(); break;
        case 'Samples_Ind': data = this.getSamplesInd(); break;
        case 'RPS': data = this.getRPS(); break;
        case 'Individuals': data = this.getIndividuals(); break;
        case 'SubSuppliers': data = this.getSubSuppliers(); break;
        case 'EntryPoints': data = this.getEntryPoints(); break;
      }
      const res = await pushDataToSheet(sheetName, data);
      this.lastSuccess = res.success;
      if (!res.success) {
        this.lastError = res.message;
      } else {
        this.lastError = undefined;
      }
      this.notifyStatus(false, 'idle', res.message);
    }, 1200);
  }

  getUsers(): User[] { return this.getStorage<User>('users'); }
  getRPS(): RPS[] { return this.getStorage<RPS>('rps'); }
  getIndividuals(): Individual[] { return this.getStorage<Individual>('individuals'); }
  getSubSuppliers(): RPSIndividual[] { return this.getStorage<RPSIndividual>('sub_suppliers'); }
  getEntryPoints(): EntryPoint[] { return this.getStorage<EntryPoint>('data_points'); }

  getSamplesRPS(): Sample[] { return this.getStorage<Sample>('samples_rps'); }
  getSamplesSub(): Sample[] { return this.getStorage<Sample>('samples_sub'); }
  getSamplesInd(): Sample[] { return this.getStorage<Sample>('samples_ind'); }

  getSamples(): Sample[] {
    return [...this.getSamplesRPS(), ...this.getSamplesSub(), ...this.getSamplesInd()];
  }

  saveUser(user: User): void {
    const items = this.getUsers();
    const idx = items.findIndex(i => i.id === user.id);
    if (idx > -1) items[idx] = user; else items.push(user);
    this.setStorage('users', items);
    this.triggerAutoPush('Users');
    this.notifyDataChanged();
  }

  deleteUser(id: string): void {
    const items = this.getUsers().filter(u => u.id !== id);
    this.setStorage('users', items);
    this.triggerAutoPush('Users');
    this.notifyDataChanged();
  }

  saveSample(sample: Sample): void {
    let key = 'samples_rps';
    let sheet = 'Samples_RPS';
    if (sample.supplierType === 'RPS_INDIVIDUAL') { 
      key = 'samples_sub'; 
      sheet = 'Samples_Sub'; 
    } else if (sample.supplierType === 'INDIVIDUAL') { 
      key = 'samples_ind'; 
      sheet = 'Samples_Ind'; 
    }

    // Clean from other buckets to prevent duplicates if supplierType changed
    const allBuckets = [
      { k: 'samples_rps', s: 'Samples_RPS' },
      { k: 'samples_sub', s: 'Samples_Sub' },
      { k: 'samples_ind', s: 'Samples_Ind' }
    ];
    allBuckets.forEach(b => {
      if (b.k !== key) {
        const otherItems = this.getStorage<Sample>(b.k);
        const filtered = otherItems.filter(i => i.id !== sample.id);
        if (filtered.length !== otherItems.length) {
          this.setStorage(b.k, filtered);
          this.triggerAutoPush(b.s);
        }
      }
    });

    const items = this.getStorage<Sample>(key);
    const idx = items.findIndex(i => i.id === sample.id);
    if (idx > -1) items[idx] = sample; else items.push(sample);
    this.setStorage(key, items);
    this.triggerAutoPush(sheet);
    this.notifyDataChanged();
  }

  saveSamples(samplesList: Sample[]): void {
    const affectedSheets = new Set<string>();

    samplesList.forEach(sample => {
      let key = 'samples_rps';
      let sheet = 'Samples_RPS';
      if (sample.supplierType === 'RPS_INDIVIDUAL') { 
        key = 'samples_sub'; 
        sheet = 'Samples_Sub'; 
      } else if (sample.supplierType === 'INDIVIDUAL') { 
        key = 'samples_ind'; 
        sheet = 'Samples_Ind'; 
      }

      const items = this.getStorage<Sample>(key);
      const idx = items.findIndex(i => i.id === sample.id);
      if (idx > -1) items[idx] = sample; else items.push(sample);
      this.setStorage(key, items);
      affectedSheets.add(sheet);
    });

    affectedSheets.forEach(sheet => this.triggerAutoPush(sheet));
    this.notifyDataChanged();
  }

  saveRPS(rps: RPS): void {
    const items = this.getRPS();
    const idx = items.findIndex(i => i.id === rps.id);
    if (idx > -1) items[idx] = rps; else items.push(rps);
    this.setStorage('rps', items);
    this.triggerAutoPush('RPS');
    this.notifyDataChanged();
  }

  saveIndividual(ind: Individual): void {
    const items = this.getIndividuals();
    const idx = items.findIndex(i => i.id === ind.id);
    if (idx > -1) items[idx] = ind; else items.push(ind);
    this.setStorage('individuals', items);
    this.triggerAutoPush('Individuals');
    this.notifyDataChanged();
  }

  deleteIndividual(id: string): void {
    const items = this.getIndividuals().filter(i => i.id !== id);
    this.setStorage('individuals', items);
    this.triggerAutoPush('Individuals');
    this.notifyDataChanged();
  }

  saveSubSupplier(sub: RPSIndividual): void {
    const items = this.getSubSuppliers();
    const idx = items.findIndex(i => i.id === sub.id);
    if (idx > -1) items[idx] = sub; else items.push(sub);
    this.setStorage('sub_suppliers', items);
    this.triggerAutoPush('SubSuppliers');
    this.notifyDataChanged();
  }

  saveEntryPoint(ep: EntryPoint): void {
    const items = this.getEntryPoints();
    const idx = items.findIndex(i => i.id === ep.id);
    if (idx > -1) items[idx] = ep; else items.push(ep);
    this.setStorage('data_points', items);
    this.triggerAutoPush('EntryPoints');
    this.notifyDataChanged();
  }

  deleteRPS(id: string): void {
    const items = this.getRPS().filter(r => r.id !== id);
    this.setStorage('rps', items);
    this.triggerAutoPush('RPS');
    this.notifyDataChanged();
  }

  deleteSubSupplier(id: string): void {
    const items = this.getSubSuppliers().filter(s => s.id !== id);
    this.setStorage('sub_suppliers', items);
    this.triggerAutoPush('SubSuppliers');
    this.notifyDataChanged();
  }

  deleteEntryPoint(id: string): void {
    const items = this.getEntryPoints().filter(e => e.id !== id);
    this.setStorage('data_points', items);
    this.triggerAutoPush('EntryPoints');
    this.notifyDataChanged();
  }

  deleteSample(id: string): void {
    ['samples_rps', 'samples_sub', 'samples_ind'].forEach(k => {
      const items = this.getStorage<Sample>(k);
      const filtered = items.filter(s => s.id !== id);
      if (filtered.length !== items.length) {
        this.setStorage(k, filtered);
        let sheet = 'Samples_RPS';
        if (k === 'samples_sub') sheet = 'Samples_Sub';
        if (k === 'samples_ind') sheet = 'Samples_Ind';
        this.triggerAutoPush(sheet);
      }
    });
    this.notifyDataChanged();
  }

  async syncWithSpreadsheet(): Promise<boolean> {
    this.notifyStatus(true, 'pull');
    try {
      const results = await Promise.all([
        fetchSheetData('Users'),
        fetchSheetData('Samples_RPS'),
        fetchSheetData('Samples_Sub'),
        fetchSheetData('Samples_Ind'),
        fetchSheetData('RPS'),
        fetchSheetData('Individuals'),
        fetchSheetData('SubSuppliers'),
        fetchSheetData('EntryPoints')
      ]);

      const [sUsers, sSampRps, sSampSub, sSampInd, sRps, sInds, sSubs, sPoints] = results;

      if (sUsers.length > 0) {
        const mapped = this.mapUser(sUsers);
        this.setStorage('users', this.mergeById(this.getUsers(), mapped));
      }
      if (sSampRps.length > 0) {
        const mapped = this.mapSample(sSampRps, 'RPS');
        this.setStorage('samples_rps', this.mergeById(this.getSamplesRPS(), mapped));
      }
      if (sSampSub.length > 0) {
        const mapped = this.mapSample(sSampSub, 'RPS_INDIVIDUAL');
        this.setStorage('samples_sub', this.mergeById(this.getSamplesSub(), mapped));
      }
      if (sSampInd.length > 0) {
        const mapped = this.mapSample(sSampInd, 'INDIVIDUAL');
        this.setStorage('samples_ind', this.mergeById(this.getSamplesInd(), mapped));
      }
      if (sRps.length > 0) {
        const mapped = sRps.map(r => ({ id: String(r.id || ''), name: String(r.name || ''), mobile: String(r.mobile || ''), createdAt: Number(r.createdAt) || Date.now() }));
        this.setStorage('rps', this.mergeById(this.getRPS(), mapped));
      }
      if (sInds.length > 0) {
        const mapped = sInds.map(r => ({ id: String(r.id || ''), name: String(r.name || ''), mobile: String(r.mobile || ''), createdAt: Number(r.createdAt) || Date.now() }));
        this.setStorage('individuals', this.mergeById(this.getIndividuals(), mapped));
      }
      if (sSubs.length > 0) {
        const mapped = sSubs.map(r => ({ id: String(r.id || ''), rpsId: String(r.rpsId || ''), name: String(r.name || ''), mobile: String(r.mobile || ''), createdAt: Number(r.createdAt) || Date.now() }));
        this.setStorage('sub_suppliers', this.mergeById(this.getSubSuppliers(), mapped));
      }
      if (sPoints.length > 0) {
        const mapped = sPoints.map(r => ({ id: String(r.id || ''), name: String(r.name || ''), code: String(r.code || ''), createdAt: Number(r.createdAt) || Date.now() }));
        this.setStorage('data_points', this.mergeById(this.getEntryPoints(), mapped));
      }

      this.initDefaultAdmin();
      this.lastSuccess = true;
      this.lastError = undefined;
      this.notifyStatus(false, 'idle');
      this.notifyDataChanged();
      return true;
    } catch (e: any) {
      this.lastSuccess = false;
      this.lastError = e?.message || 'Sync failed';
      this.notifyStatus(false, 'idle', this.lastError);
      return false;
    }
  }

  private mapUser(rows: any[]): User[] {
    return rows.map(r => ({
      id: String(r.id || r.ID || ''),
      name: String(r.name || r.Name || ''),
      username: String(r.username || r.Username || ''),
      mobile: String(r.mobile || r.Mobile || ''),
      email: String(r.email || r.Email || ''),
      role: (r.role || r.Role || UserRole.DATA_ENTRY) as UserRole,
      status: (r.status || r.Status || UserStatus.APPROVED) as UserStatus,
      password: String(r.password || r.Password || ''),
      assignedEntryPointId: String(r.assignedEntryPointId || r.AssignedEntryPointId || ''),
      assignedEntryPointName: String(r.assignedEntryPointName || r.AssignedEntryPointName || ''),
      allowedTabs: r.allowedTabs ? (typeof r.allowedTabs === 'string' ? (r.allowedTabs.startsWith('[') ? JSON.parse(r.allowedTabs) : r.allowedTabs.split(',').map((x: string) => x.trim())) : r.allowedTabs) : undefined,
      allowedColumns: r.allowedColumns ? (typeof r.allowedColumns === 'string' ? (r.allowedColumns.startsWith('[') ? JSON.parse(r.allowedColumns) : r.allowedColumns.split(',').map((x: string) => x.trim())) : r.allowedColumns) : undefined,
      createdAt: Number(r.createdAt || r.CreatedAt) || Date.now()
    })).filter(u => u.id && u.id.trim() !== '');
  }

  private mapSample(rows: any[], type: any): Sample[] {
    return rows.map(r => ({
      id: String(r.id || r.ID || ''),
      code: String(r.code || r.Code || ''),
      entryPoint: String(r.entryPoint || r.EntryPoint || ''),
      sampleDate: String(r.sampleDate || r.SampleDate || ''),
      liftingDate: String(r.liftingDate || r.LiftingDate || ''),
      supplierType: type,
      supplierId: String(r.supplierId || r.SupplierId || ''),
      supplierName: String(r.supplierName || r.SupplierName || ''),
      barrels: Number(r.barrels || r.Barrels) || 0,
      serialNumber: Number(r.serialNumber || r.SerialNumber) || 0,
      status: (r.status || r.Status || SampleStatus.IN_COLLECTION) as SampleStatus,
      drc: r.drc !== undefined && r.drc !== null && r.drc !== '' ? Number(r.drc) : undefined,
      remark: String(r.remark || r.Remark || ''),
      resultDate: r.resultDate ? Number(r.resultDate) : undefined,
      createdAt: Number(r.createdAt || r.CreatedAt) || Date.now()
    })).filter(s => s.id && s.id.trim() !== '');
  }

  async syncToCloud(): Promise<{ success: boolean; details: Record<string, boolean> }> {
    this.notifyStatus(true, 'push');
    const sheets = [
      { name: 'Users', data: this.getUsers() },
      { name: 'Samples_RPS', data: this.getSamplesRPS() },
      { name: 'Samples_Sub', data: this.getSamplesSub() },
      { name: 'Samples_Ind', data: this.getSamplesInd() },
      { name: 'RPS', data: this.getRPS() },
      { name: 'Individuals', data: this.getIndividuals() },
      { name: 'SubSuppliers', data: this.getSubSuppliers() },
      { name: 'EntryPoints', data: this.getEntryPoints() }
    ];

    const results: Record<string, boolean> = {};
    for (const s of sheets) {
      const res = await pushDataToSheet(s.name, s.data);
      results[s.name] = res.success;
    }

    const allOk = Object.values(results).every(v => v === true);
    this.lastSuccess = allOk;
    this.notifyStatus(false, 'idle');
    return { success: allOk, details: results };
  }

  clearAllData(): void {
    ['users', 'samples_rps', 'samples_sub', 'samples_ind', 'rps', 'individuals', 'sub_suppliers', 'data_points', 'session'].forEach(k => localStorage.removeItem(`nexus_${k}`));
    this.initDefaultAdmin();
    this.notifyDataChanged();
  }

  initDefaultAdmin(): void {
    const users = this.getUsers();
    if (!users.some(u => u.username === 'sadh')) {
      this.saveUser({
        id: 'admin-1',
        name: 'Sadh Admin',
        username: 'sadh',
        mobile: '8210170000',
        email: 'admin@nexus.com',
        role: UserRole.SUPER_ADMIN,
        status: UserStatus.APPROVED,
        password: '821017', 
        createdAt: Date.now()
      });
    }

    if (!users.some(u => u.username === 'labtech' || u.role === UserRole.LAB)) {
      this.saveUser({
        id: 'lab-1',
        name: 'Lab Analyst',
        username: 'labtech',
        mobile: '9876543210',
        email: 'lab@nexusqa.org',
        role: UserRole.LAB,
        status: UserStatus.APPROVED,
        password: 'password123',
        allowedTabs: ['dashboard', 'lab', 'reports', 'customer_report'],
        allowedColumns: ['code', 'entryPoint', 'drc', 'status', 'remark'],
        createdAt: Date.now()
      });
    }

    // Seed default Customer / Party for 9947691050 if not present
    const individuals = this.getIndividuals();
    const targetMobile = '9947691050';
    if (!individuals.some(i => String(i.mobile || '').replace(/\D/g, '').slice(-10) === targetMobile)) {
      const partyId = 'ind-9947691050';
      this.saveIndividual({
        id: partyId,
        name: 'Sivasankaran Pillai (Punalur)',
        mobile: '9947691050',
        createdAt: Date.now() - 30 * 86400000
      });

      // Also ensure a customer user account exists with this mobile
      if (!users.some(u => u.username === '9947691050' || String(u.mobile || '').replace(/\D/g, '').slice(-10) === targetMobile)) {
        this.saveUser({
          id: 'user-9947691050',
          name: 'Sivasankaran Pillai',
          username: '9947691050',
          mobile: '9947691050',
          email: 'sivasankaran@sahyadrirubber.com',
          role: UserRole.CUSTOMER,
          status: UserStatus.APPROVED,
          password: 'password123',
          allowedTabs: ['customer_report', 'reports'],
          createdAt: Date.now() - 30 * 86400000
        });
      }

      // Add initial samples with different dates for testing date filtering
      const today = new Date();
      const formatDate = (d: Date) => d.toISOString().split('T')[0];
      
      const d1 = new Date(today.getTime());
      const d2 = new Date(today.getTime() - 4 * 86400000);
      const d3 = new Date(today.getTime() - 12 * 86400000);
      const d4 = new Date(today.getTime() - 25 * 86400000);

      this.saveSample({
        id: 'samp-9947-1',
        code: 'A301',
        entryPoint: 'Punalur Main Hub',
        sampleDate: formatDate(d1),
        liftingDate: formatDate(d1),
        supplierType: 'INDIVIDUAL',
        supplierId: partyId,
        supplierName: 'Sivasankaran Pillai (Punalur)',
        barrels: 4,
        serialNumber: 301,
        status: SampleStatus.RESULT_READY,
        drc: 34.80,
        remark: 'Grade A Centrifuge Latex, optimal dry rubber yield',
        resultDate: Date.now(),
        createdAt: d1.getTime()
      });

      this.saveSample({
        id: 'samp-9947-2',
        code: 'A302',
        entryPoint: 'Punalur Main Hub',
        sampleDate: formatDate(d2),
        liftingDate: formatDate(d2),
        supplierType: 'INDIVIDUAL',
        supplierId: partyId,
        supplierName: 'Sivasankaran Pillai (Punalur)',
        barrels: 5,
        serialNumber: 302,
        status: SampleStatus.RESULT_READY,
        drc: 33.65,
        remark: 'Standard centrifuged latex consignment',
        resultDate: d2.getTime() + 86400000,
        createdAt: d2.getTime()
      });

      this.saveSample({
        id: 'samp-9947-3',
        code: 'A303',
        entryPoint: 'Tholicodu Collection Center',
        sampleDate: formatDate(d3),
        liftingDate: formatDate(d3),
        supplierType: 'INDIVIDUAL',
        supplierId: partyId,
        supplierName: 'Sivasankaran Pillai (Punalur)',
        barrels: 6,
        serialNumber: 303,
        status: SampleStatus.RESULT_READY,
        drc: 35.20,
        remark: 'High DRC, dense coagulation profile',
        resultDate: d3.getTime() + 86400000,
        createdAt: d3.getTime()
      });

      this.saveSample({
        id: 'samp-9947-4',
        code: 'A304',
        entryPoint: 'Tholicodu Collection Center',
        sampleDate: formatDate(d4),
        liftingDate: formatDate(d4),
        supplierType: 'INDIVIDUAL',
        supplierId: partyId,
        supplierName: 'Sivasankaran Pillai (Punalur)',
        barrels: 3,
        serialNumber: 304,
        status: SampleStatus.RESULT_READY,
        drc: 32.90,
        remark: 'Field latex standard test batch',
        resultDate: d4.getTime() + 86400000,
        createdAt: d4.getTime()
      });
    }
  }

  getPartyPassword(mobile: string): string {
    const cleanMobile = String(mobile || '').replace(/\D/g, '').slice(-10);
    const user = this.getUsers().find(u => String(u.mobile || '').replace(/\D/g, '').slice(-10) === cleanMobile);
    if (user && user.password) return user.password;
    try {
      const stored = localStorage.getItem('nexus_party_passwords');
      if (stored) {
        const map = JSON.parse(stored);
        if (map[cleanMobile]) return map[cleanMobile];
      }
    } catch {
      // fallback
    }
    return 'password123';
  }

  setPartyPassword(mobile: string, password: string): void {
    const cleanMobile = String(mobile || '').replace(/\D/g, '').slice(-10);
    try {
      const stored = localStorage.getItem('nexus_party_passwords');
      const map = stored ? JSON.parse(stored) : {};
      map[cleanMobile] = password;
      localStorage.setItem('nexus_party_passwords', JSON.stringify(map));
    } catch (e) {
      console.error(e);
    }
    const user = this.getUsers().find(u => String(u.mobile || '').replace(/\D/g, '').slice(-10) === cleanMobile);
    if (user) {
      this.saveUser({ ...user, password });
    }
    this.notifyDataChanged();
  }
}

export const db = new MockDB();
db.initDefaultAdmin();

