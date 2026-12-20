
export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ADMIN = 'ADMIN',
  DATA_ENTRY = 'DATA_ENTRY',
  LAB = 'LAB',
  CUSTOMER = 'CUSTOMER'
}

export enum UserStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED'
}

export enum SampleStatus {
  IN_COLLECTION = 'IN_COLLECTION',
  LAB_ENTRY = 'LAB_ENTRY',
  RESULT_READY = 'RESULT_READY'
}

export interface User {
  id: string;
  name: string;
  username: string;
  mobile: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  password?: string;
  assignedEntryPointId?: string;
  assignedEntryPointName?: string;
  allowedTabs?: string[];
  allowedColumns?: string[];
  createdAt: number;
  updatedAt?: number;
}

export interface SystemTabPermission {
  id: string;
  label: string;
  description: string;
  defaultRoles: UserRole[];
  superAdminOnly?: boolean;
}

export interface SystemColumnPermission {
  id: string;
  label: string;
  category: string;
  description: string;
}

export interface EntryPoint {
  id: string;
  name: string;
  code: string;
  createdAt: number;
}

export interface RPS {
  id: string;
  name: string;
  mobile: string;
  createdAt: number;
}

export interface RPSIndividual {
  id: string;
  rpsId: string;
  name: string;
  mobile: string;
  createdAt: number;
}

export interface Individual {
  id: string;
  name: string;
  mobile: string;
  createdAt: number;
}

export interface Sample {
  id: string;
  code: string; // Serialized ID like A101
  entryPoint: string;
  sampleDate: string;
  liftingDate: string;
  supplierType: 'RPS' | 'INDIVIDUAL' | 'RPS_INDIVIDUAL';
  supplierId: string;
  supplierName: string;
  barrels: number;
  serialNumber: number;
  status: SampleStatus;
  drc?: number;
  remark?: string;
  resultDate?: number;
  createdAt: number;
}
