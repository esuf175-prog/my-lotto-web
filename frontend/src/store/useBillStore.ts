import { create } from 'zustand';

export type BetType = 'run_top' | 'run_bottom' | 'two_top' | 'two_bottom' | 'three_straight' | 'three_tote' | 'three_bottom';

export interface BillRow {
  tempId: string;
  number: string;
  betType: BetType;
  amount: number; // baht
  isHalfPay?: boolean;
  validationWarning?: string;
}

interface BillState {
  customerId: string;
  customerName: string;
  lockCustomer: boolean;
  rows: BillRow[];
  setCustomer: (id: string, name: string) => void;
  setLockCustomer: (locked: boolean) => void;
  addRow: (row: BillRow) => void;
  removeRow: (tempId: string) => void;
  clearBill: () => void;
  clearCustomer: () => void;
}

export const useBillStore = create<BillState>((set) => ({
  customerId: '',
  customerName: '',
  lockCustomer: false,
  rows: [],
  setCustomer: (id, name) => set({ customerId: id, customerName: name }),
  setLockCustomer: (locked) => set({ lockCustomer: locked }),
  addRow: (row) => set((state) => ({ rows: [...state.rows, row] })),
  removeRow: (tempId) => set((state) => ({ rows: state.rows.filter((r) => r.tempId !== tempId) })),
  clearBill: () => set({ rows: [] }),
  clearCustomer: () => set({ customerId: '', customerName: '', rows: [] }),
}));
