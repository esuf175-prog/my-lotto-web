import { useState, useRef, useEffect, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { useBillStore } from '../store/useBillStore';
import { formatBaht } from '../lib/utils';
import { useToast } from '../components/Toast';
import ConfirmDialog from '../components/ConfirmDialog';

// ─── Column definitions ──────────────────────────────────────────────────────

type ColKey =
  | 'run_top'
  | 'run_bottom'
  | 'two_top'
  | 'two_bottom'
  | 'three_straight'
  | 'three_tote'
  | 'three_bottom';

interface ColDef {
  key: ColKey;
  label: string;
  shortLabel: string;
  digits: number;
  color: string;
}

const COLUMNS: ColDef[] = [
  { key: 'run_top',        label: 'วิ่งบน',    shortLabel: 'วบ', digits: 1, color: 'text-orange-400' },
  { key: 'run_bottom',     label: 'วิ่งล่าง',  shortLabel: 'วล', digits: 1, color: 'text-orange-300' },
  { key: 'two_top',        label: '2 ตัวบน',   shortLabel: '2บ', digits: 2, color: 'text-blue-400' },
  { key: 'two_bottom',     label: '2 ตัวล่าง', shortLabel: '2ล', digits: 2, color: 'text-blue-300' },
  { key: 'three_straight', label: '3 ตัวตรง',  shortLabel: '3ต', digits: 3, color: 'text-violet-400' },
  { key: 'three_tote',     label: '3 ตัวโต๊ด', shortLabel: '3ท', digits: 3, color: 'text-violet-300' },
  { key: 'three_bottom',   label: '3 ตัวล่าง', shortLabel: '3ล', digits: 3, color: 'text-violet-200' },
];

function isColActive(col: ColDef, numLen: number): boolean {
  return numLen > 0 && col.digits === numLen;
}

// ─── Permutation helper ──────────────────────────────────────────────────────

function allUniquePerms(str: string, existingNumbers: Set<string>, allowDuplicates = false): string[] {
  const resultsList: string[] = [];
  const resultsSet = new Set<string>();

  function permute(arr: string[], l: number) {
    if (l === arr.length) {
      const val = arr.join('');
      if (allowDuplicates) {
        resultsList.push(val);
      } else {
        resultsSet.add(val);
      }
      return;
    }

    const seen = new Set<string>();
    for (let i = l; i < arr.length; i++) {
      if (!allowDuplicates && seen.has(arr[i])) continue;
      if (!allowDuplicates) seen.add(arr[i]);
      
      [arr[l], arr[i]] = [arr[i], arr[l]];
      permute([...arr], l + 1);
    }
  }

  permute(str.split(''), 0);

  if (allowDuplicates) {
    return resultsList.slice(1);
  } else {
    resultsSet.delete(str);
    for (const n of existingNumbers) resultsSet.delete(n);
    return [...resultsSet];
  }
}

// ─── Row types ───────────────────────────────────────────────────────────────

function emptyAmounts(): Record<ColKey, string> {
  return {
    run_top: '', run_bottom: '',
    two_top: '', two_bottom: '',
    three_straight: '', three_tote: '', three_bottom: '',
  };
}

interface ValidationState {
  banned: boolean;
  isHalfPay: boolean;
  reason?: string;
  limits: Record<ColKey, { remaining: number | null; limitAmount: number | null; overLimit: boolean }>;
}

interface TableRow {
  id: string;
  number: string;
  amounts: Record<ColKey, string>;
  validation: ValidationState | null;
  highlight: boolean;
}

function makeRow(number = '', amounts?: Record<ColKey, string>, highlight = false): TableRow {
  return {
    id: Math.random().toString(36).slice(2) + Date.now().toString(36),
    number,
    amounts: amounts ? { ...amounts } : emptyAmounts(),
    validation: null,
    highlight,
  };
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function SalesPage() {
  const { currentRound } = useAppStore();
  const {
    customerId, customerName, lockCustomer,
    setCustomer, setLockCustomer, clearBill, clearCustomer,
  } = useBillStore();
  const { toast } = useToast();
  const qc = useQueryClient();

  // ── Table rows & Settings ──────────────────────────────────────────────────
  const [rows, setRows] = useState<TableRow[]>([makeRow()]);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [isPriceLocked, setIsPriceLocked] = useState(false);
  const [allowDuplicatePerms, setAllowDuplicatePerms] = useState(false);

  // ── Customer search ────────────────────────────────────────────────────────
  const [customerSearch, setCustomerSearch] = useState('');
  const [showCustomerList, setShowCustomerList] = useState(false);

  // ── DOM refs ───────────────────────────────────────────────────────────────
  const numberRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const amountRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const customerRef = useRef<HTMLInputElement>(null);

  // ── Helper: ดึงราคาล็อกข้ามประเภทเลข (ปรับปรุงแก้ Bug) ────────────────────
  const getLockedAmountsForDigits = useCallback((currentRows: TableRow[], digits: number): Record<ColKey, string> => {
    const result = emptyAmounts();
    
    // ค้นหาราคาประเภทต่างๆ ล่าสุดที่มีการป้อนไว้จริง
    let last2Top = '', last2Bottom = '';
    let last3Straight = '', last3Tote = '', last3Bottom = '';
    let lastRunTop = '', lastRunBottom = '';

    for (let i = currentRows.length - 1; i >= 0; i--) {
      const am = currentRows[i].amounts;
      if (!last2Top && am.two_top) last2Top = am.two_top;
      if (!last2Bottom && am.two_bottom) last2Bottom = am.two_bottom;
      if (!last3Straight && am.three_straight) last3Straight = am.three_straight;
      if (!last3Tote && am.three_tote) last3Tote = am.three_tote;
      if (!last3Bottom && am.three_bottom) last3Bottom = am.three_bottom;
      if (!lastRunTop && am.run_top) lastRunTop = am.run_top;
      if (!lastRunBottom && am.run_bottom) lastRunBottom = am.run_bottom;
    }

    if (digits === 2) {
      result.two_top = last2Top || last3Straight || lastRunTop || '';
      result.two_bottom = last2Bottom || last3Tote || lastRunBottom || '';
    } else if (digits === 3) {
      result.three_straight = last3Straight || last2Top || lastRunTop || '';
      result.three_tote = last3Tote || last2Bottom || lastRunBottom || '';
      result.three_bottom = last3Bottom || '';
    } else if (digits === 1) {
      result.run_top = lastRunTop || last2Top || last3Straight || '';
      result.run_bottom = lastRunBottom || last2Bottom || last3Tote || '';
    }

    return result;
  }, []);

  // ── Helper: ลบแถวว่างที่ไม่ได้รับ Focus ──────────────────────────────────────
  const cleanEmptyRows = useCallback(() => {
    setRows(prev => {
      if (prev.length <= 1) return prev;
      const activeElement = document.activeElement;
      
      const filtered = prev.filter((r, idx) => {
        if (idx === prev.length - 1) return true;
        if (r.number.trim() !== '') return true;
        if (Object.values(r.amounts).some(v => v !== '')) return true;
        
        const numEl = numberRefs.current[r.id];
        if (numEl && numEl === activeElement) return true;
        
        const isAmountFocused = COLUMNS.some(col => {
          const amtEl = amountRefs.current[`${r.id}-${col.key}`];
          return amtEl && amtEl === activeElement;
        });
        if (isAmountFocused) return true;

        return false;
      });

      return filtered.length === 0 ? [makeRow()] : filtered;
    });
  }, []);

  // ── Customers ──────────────────────────────────────────────────────────────
  const { data: customers = [] } = useQuery({
    queryKey: ['customers'],
    queryFn: async () => (await api.get('/customers')).data,
  });
  const filteredCustomers = (customers as any[]).filter((c: any) =>
    c.name.toLowerCase().includes(customerSearch.toLowerCase()),
  );

  // ── Round summary strip ────────────────────────────────────────────────────
  const { data: roundSummary } = useQuery({
    queryKey: ['round-summary', currentRound?.id],
    queryFn: async () => (await api.get(`/reports/summary/${currentRound!.id}`)).data,
    enabled: !!currentRound,
    refetchInterval: 30_000,
  });

  // ── Customer selection ─────────────────────────────────────────────────────
  const handleSelectCustomer = (c: any) => {
    setCustomer(c.id, c.name);
    setCustomerSearch('');
    setShowCustomerList(false);
    
    const firstRow = rows[0];
    if (firstRow) {
      setTimeout(() => numberRefs.current[firstRow.id]?.focus(), 50);
    }
  };

  const handleCustomerKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredCustomers.length > 0) {
        handleSelectCustomer(filteredCustomers[0]);
      } else if (customerSearch.trim()) {
        toast('ไม่พบรายชื่อลูกค้านี้ในระบบ', 'warning');
      }
    }
  };

  // ── Row management ─────────────────────────────────────────────────────────
  const addRow = useCallback(() => {
    setRows(prev => {
      const nr = makeRow('', emptyAmounts());
      setTimeout(() => numberRefs.current[nr.id]?.focus(), 50);
      return [...prev, nr];
    });
  }, []);

  const removeRow = useCallback((rowId: string) => {
    delete numberRefs.current[rowId];
    setRows(prev => {
      const next = prev.filter(r => r.id !== rowId);
      return next.length === 0 ? [makeRow()] : next;
    });
  }, []);

  const updateNumber = useCallback((rowId: string, val: string) => {
    const clean = val.replace(/\D/g, '').slice(0, 3);
    setRows(prev => prev.map(r => {
      if (r.id !== rowId) return r;
      
      let newAmounts = emptyAmounts();

      // ถ้านิยามล็อกราคาไว้ ให้ใส่ราคาล็อกอัตโนมัติ
      if (isPriceLocked && clean.length > 0) {
        newAmounts = getLockedAmountsForDigits(prev, clean.length);
      } else {
        // ถ้าราคาเดิมตรงกับหลัก ให้คงไว้
        for (const col of COLUMNS) {
          if (col.digits === clean.length) {
            newAmounts[col.key] = r.amounts[col.key];
          }
        }
      }

      return { ...r, number: clean, amounts: newAmounts, validation: null };
    }));
  }, [isPriceLocked, getLockedAmountsForDigits]);

  const updateRowAmount = useCallback((rowId: string, colKey: ColKey, rawValue: string) => {
    const clean = rawValue.replace(/\D/g, '');
    setRows(prev => prev.map(r => {
      if (r.id !== rowId) return r;
      return { ...r, amounts: { ...r.amounts, [colKey]: clean } };
    }));
  }, []);

  // ── Permutation: กลับเลข ────────────────────────────────────────────────────
  const handlePermute = useCallback((rowId: string) => {
    setRows(prev => {
      const sourceRow = prev.find(r => r.id === rowId);
      if (!sourceRow || !sourceRow.number) return prev;

      const num = sourceRow.number;
      if (!/^\d+$/.test(num) || num.length === 0) return prev;

      const existingNumbers = new Set(prev.map(r => r.number));
      const perms = allUniquePerms(num, existingNumbers, allowDuplicatePerms);

      if (perms.length === 0) {
        setTimeout(() => toast('ไม่มีเลขสลับให้เพิ่ม', 'warning'), 0);
        return prev;
      }

      const amountsToUse = { ...sourceRow.amounts };
      const newPermRows = perms.map(p => makeRow(p, amountsToUse, true));

      // สร้างแถวใหม่เปล่าๆ ต่อท้ายเพื่อนำทาง Autofocus ไปรอพิมพ์เลขถัดไป
      const nextTargetRow = makeRow('', isPriceLocked ? getLockedAmountsForDigits(prev, num.length) : emptyAmounts());

      setTimeout(() => {
        const newIds = new Set(newPermRows.map(r => r.id));
        setRows(r => r.map(row => newIds.has(row.id) ? { ...row, highlight: false } : row));
      }, 650);

      // Focus ไปที่ช่องกรอกตัวเลขของแถวใหม่ทันที!
      setTimeout(() => {
        numberRefs.current[nextTargetRow.id]?.focus();
      }, 50);

      const sourceIdx = prev.findIndex(r => r.id === rowId);
      const before = prev.slice(0, sourceIdx + 1);
      const after = prev.slice(sourceIdx + 1);
      return [...before, ...newPermRows, nextTargetRow, ...after];
    });
  }, [toast, allowDuplicatePerms, isPriceLocked, getLockedAmountsForDigits]);

  // ── Navigation across inputs ───────────────────────────────────────────────
  const handleNumberKeyDown = (e: React.KeyboardEvent, row: TableRow) => {
    if (e.key === '+') {
      e.preventDefault();
      handlePermute(row.id);
      return;
    }

    if (e.key === 'Enter' || e.key === 'Tab') {
      if (row.number.length > 0) {
        e.preventDefault();
        
        if (isPriceLocked && e.key === 'Enter') {
          addRow();
          return;
        }

        const activeCol = COLUMNS.find(c => isColActive(c, row.number.length));
        if (activeCol) {
          amountRefs.current[`${row.id}-${activeCol.key}`]?.focus();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
      }
    }
  };

  const handleAmountKeyDown = (e: React.KeyboardEvent, row: TableRow, colIdx: number) => {
    if (e.key === '+') {
      e.preventDefault();
      handlePermute(row.id);
      return;
    }

    if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) {
      e.preventDefault();
      const numLen = row.number.length;
      const activeCols = COLUMNS.filter(c => isColActive(c, numLen));
      const currentCol = COLUMNS[colIdx];
      const activeIdx = activeCols.findIndex(c => c.key === currentCol.key);

      if (activeIdx < activeCols.length - 1 && !isPriceLocked) {
        amountRefs.current[`${row.id}-${activeCols[activeIdx + 1].key}`]?.focus();
      } else {
        if (row.number.trim().length > 0) {
          addRow();
        }
      }
    }
  };

  // ── Real-time validation ───────────────────────────────────────────────────
  const rowNumbersKey = rows.map(r => `${r.id}:${r.number}`).join('|');

  useEffect(() => {
    if (!currentRound) return;
    const timeouts: ReturnType<typeof setTimeout>[] = [];

    for (const row of rows) {
      const numLen = row.number.length;
      if (numLen === 0 || (numLen !== 1 && numLen !== 2 && numLen !== 3)) continue;
      if (row.validation !== null) continue;

      const rowId = row.id;
      const rowNumber = row.number;

      const t = setTimeout(async () => {
        const activeCols = COLUMNS.filter(c => isColActive(c, numLen));
        const limits: Record<string, any> = {};

        try {
          const results = await Promise.all(
            activeCols.map(col =>
              api.post('/bets/validate', {
                roundId: currentRound.id,
                betType: col.key,
                number: rowNumber,
                amount: 1,
              })
                .then(r => ({ key: col.key, ...r.data }))
                .catch(() => ({
                  key: col.key, valid: true,
                  banned: false, isHalfPay: false,
                  remaining: null, limitAmount: null, overLimit: false,
                })),
            ),
          );

          let banned = false;
          let isHalfPay = false;
          let reason: string | undefined;

          for (const r of results) {
            if (r.banned) { banned = true; reason = r.reason || 'เลขนี้ไม่รับ'; }
            if (r.isHalfPay) isHalfPay = true;
            limits[r.key] = { remaining: r.remaining, limitAmount: r.limitAmount, overLimit: r.overLimit };
          }

          setRows(prev => prev.map(r => {
            if (r.id !== rowId || r.number !== rowNumber) return r;
            return { ...r, validation: { banned, isHalfPay, reason, limits: limits as any } };
          }));
        } catch {/* ignore */ }
      }, 300);

      timeouts.push(t);
    }

    return () => timeouts.forEach(clearTimeout);
  }, [rowNumbersKey, currentRound]);

  // ── Live bill totals ───────────────────────────────────────────────────────
  const colTotals: Record<ColKey, number> = {
    run_top: 0, run_bottom: 0, two_top: 0, two_bottom: 0,
    three_straight: 0, three_tote: 0, three_bottom: 0,
  };
  let grandTotal = 0;
  let entryCount = 0;

  for (const row of rows) {
    if (!row.number) continue;
    const numLen = row.number.length;
    for (const col of COLUMNS) {
      if (!isColActive(col, numLen)) continue;
      const val = Number(row.amounts[col.key]) || 0;
      if (val > 0) {
        colTotals[col.key] += val;
        grandTotal += val;
        entryCount++;
      }
    }
  }

  // ── Submit ─────────────────────────────────────────────────────────────────
  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!currentRound) throw new Error('ไม่มีงวดที่เปิดอยู่');
      if (!customerId) throw new Error('กรุณาเลือกลูกค้าก่อน');

      const entries: any[] = [];
      for (const row of rows) {
        if (!row.number) continue;
        const numLen = row.number.length;
        for (const col of COLUMNS) {
          if (!isColActive(col, numLen)) continue;
          const amt = Number(row.amounts[col.key]);
          if (!amt || amt <= 0) continue;
          entries.push({
            roundId: currentRound.id,
            customerId,
            number: row.number,
            betType: col.key,
            amount: amt,
          });
        }
      }
      if (entries.length === 0) throw new Error('ไม่มีรายการที่ต้องบันทึก');
      return (await api.post('/bets/bulk', { entries })).data;
    },
    onSuccess: (data) => {
      const ok = data.results?.length ?? 0;
      const fail = data.errors?.length ?? 0;
      if (fail > 0) toast(`บันทึก ${ok} รายการ, ไม่สำเร็จ ${fail} รายการ`, 'warning');
      else toast(`✅ บันทึก ${ok} รายการเรียบร้อย`, 'success');
      qc.invalidateQueries({ queryKey: ['round-summary'] });
      qc.invalidateQueries({ queryKey: ['bets'] });
      setRows([makeRow()]);
      if (!lockCustomer) clearCustomer();
      else clearBill();
      setConfirmSubmit(false);
    },
    onError: (err: any) => {
      toast(err.message || err.response?.data?.error || 'บันทึกไม่สำเร็จ', 'error');
      setConfirmSubmit(false);
    },
  });

  // ── Render ─────────────────────────────────────────────────────────────────
  if (!currentRound) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-center">
        <span className="text-4xl mb-4">⚠️</span>
        <h2 className="text-lg font-semibold text-[#e6edf3] mb-2">ยังไม่มีงวดที่เปิดอยู่</h2>
        <p className="text-sm text-[#8b949e]">กรุณาให้ Admin เปิดงวดใหม่ที่หน้า &quot;จัดการงวด&quot;</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-fade-in pb-24">

      {/* ── Round summary strip ─────────────────────────────────────────────── */}
      {roundSummary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'ยอดรวม 2 ตัว',   value: roundSummary.two?.total   ?? 0, color: 'text-blue-400' },
            { label: 'ยอดรวม 3 ตัว',   value: roundSummary.three?.total ?? 0, color: 'text-violet-400' },
            { label: 'ยอดรวมวิ่ง',     value: roundSummary.run?.total   ?? 0, color: 'text-orange-400' },
            { label: 'ยอดรวมทั้งหมด',  value: roundSummary.all?.total   ?? 0, color: 'text-emerald-400' },
          ].map(s => (
            <div key={s.label} className="stat-card">
              <div className={`stat-value text-money ${s.color}`}>{formatBaht(s.value)}</div>
              <div className="stat-label">{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* ── Customer selector ───────────────────────────────────────────────── */}
      <div className="card">
        <div className="flex items-center gap-2 mb-2">
          <label className="label mb-0">ลูกค้า</label>
          <label className="flex items-center gap-1.5 ml-auto cursor-pointer select-none">
            <input
              type="checkbox"
              checked={lockCustomer}
              onChange={e => setLockCustomer(e.target.checked)}
              className="w-3.5 h-3.5 accent-violet-500 rounded"
            />
            <span className="text-xs text-[#8b949e]">ล็อกชื่อลูกค้า</span>
          </label>
        </div>
        <div className="relative">
          {customerId ? (
            <div className="flex items-center gap-2">
              <div className="flex-1 input bg-violet-600/10 border-violet-500/30 text-violet-300 font-medium">
                {customerName}
              </div>
              {!lockCustomer && (
                <button
                  className="btn-ghost btn-sm"
                  onClick={() => { setCustomer('', ''); setCustomerSearch(''); }}
                >✕</button>
              )}
            </div>
          ) : (
            <div>
              <input
                ref={customerRef}
                className="input"
                placeholder="พิมพ์ชื่อลูกค้า แล้วกด Enter หรือเลือกจากรายการ..."
                value={customerSearch}
                onChange={e => { setCustomerSearch(e.target.value); setShowCustomerList(true); }}
                onFocus={() => setShowCustomerList(true)}
                onKeyDown={handleCustomerKeyDown}
              />
              {showCustomerList && filteredCustomers.length > 0 && (
                <div className="absolute z-20 w-full mt-1 bg-[#161b22] border border-[#30363d] rounded-lg overflow-auto max-h-48 shadow-xl">
                  {filteredCustomers.map((c: any, index: number) => (
                    <button
                      key={c.id}
                      className={`w-full text-left px-4 py-2.5 text-sm hover:bg-[#21262d] text-[#e6edf3] transition-colors ${
                        index === 0 ? 'bg-[#21262d]/50 font-semibold' : ''
                      }`}
                      onClick={() => handleSelectCustomer(c)}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Entry table ─────────────────────────────────────────────────────── */}
      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-sm border-collapse" style={{ minWidth: 720 }}>

            {/* Header */}
            <thead>
              <tr className="bg-[#0d1117]">
                <th className="sticky left-0 z-10 bg-[#0d1117] px-2 py-2.5 text-left text-xs font-semibold text-[#8b949e] border-b border-[#21262d] w-10">#</th>
                <th className="sticky left-10 z-10 bg-[#0d1117] px-2 py-2.5 text-center text-xs font-semibold text-[#8b949e] border-b border-[#21262d] w-32">เลข</th>
                {COLUMNS.map(col => (
                  <th
                    key={col.key}
                    className={`px-1 py-2.5 text-center text-xs font-semibold border-b border-[#21262d] min-w-[72px] ${col.color}`}
                  >
                    <span className="hidden sm:inline">{col.label}</span>
                    <span className="sm:hidden">{col.shortLabel}</span>
                  </th>
                ))}
                <th className="px-2 py-2.5 text-right text-xs font-semibold text-emerald-400 border-b border-[#21262d] min-w-[70px]">รวม</th>
                <th className="px-2 py-2.5 border-b border-[#21262d] w-10"></th>
              </tr>
            </thead>

            {/* Rows */}
            <tbody>
              {rows.map((row, rowIdx) => {
                const numLen = row.number.length;
                const v = row.validation;
                const isBanned  = v?.banned    ?? false;
                const isHalfPay = v?.isHalfPay ?? false;

                const rowTotal = COLUMNS.reduce(
                  (s, col) => s + (isColActive(col, numLen) ? (Number(row.amounts[col.key]) || 0) : 0),
                  0,
                );

                let numBorderClass = 'border-[#30363d] focus:border-violet-500 focus:ring-1 focus:ring-violet-500/30';
                let numBgClass = 'bg-[#0d1117]';

                if (numLen > 0 && v) {
                  if (isBanned) {
                    numBorderClass = 'border-red-500 ring-1 ring-red-500/30';
                    numBgClass = 'bg-red-950/30';
                  } else if (isHalfPay) {
                    numBorderClass = 'border-amber-500 ring-1 ring-amber-500/30';
                    numBgClass = 'bg-amber-950/20';
                  }
                }

                return (
                  <tr
                    key={row.id}
                    className={`group transition-colors duration-200 hover:bg-[#161b22]/40
                      ${row.highlight ? 'animate-highlight-row' : ''}`}
                  >
                    {/* Row # */}
                    <td className="sticky left-0 z-10 bg-[#161b22] group-hover:bg-[#1c2129] px-2 py-1.5 text-xs text-[#484f58] border-b border-[#21262d] transition-colors">
                      {rowIdx + 1}
                    </td>

                    {/* Number cell */}
                    <td className="sticky left-10 z-10 bg-[#161b22] group-hover:bg-[#1c2129] px-1 py-1 border-b border-[#21262d] transition-colors">
                      <div className="relative flex items-center gap-1">
                        <input
                          ref={el => {
                            if (el) numberRefs.current[row.id] = el;
                            else delete numberRefs.current[row.id];
                          }}
                          type="tel"
                          inputMode="numeric"
                          maxLength={3}
                          autoComplete="off"
                          value={row.number}
                          onChange={e => updateNumber(row.id, e.target.value)}
                          onKeyDown={e => handleNumberKeyDown(e, row)}
                          onBlur={cleanEmptyRows}
                          placeholder="เลข"
                          className={`w-full rounded-lg px-2 py-1 text-center text-base font-bold
                            tracking-[0.2em] border transition-all text-[#e6edf3] placeholder:text-[#484f58] placeholder:font-normal placeholder:tracking-normal
                            ${numBorderClass} ${numBgClass}`}
                          style={{ height: 38, fontFamily: 'monospace' }}
                        />

                        {/* ปุ่มกลับเลข (+ / สลับ) */}
                        <button
                          type="button"
                          tabIndex={-1}
                          disabled={numLen === 0}
                          onClick={() => handlePermute(row.id)}
                          className={`px-1.5 h-[38px] rounded-lg text-xs font-bold transition-all shrink-0
                            ${numLen > 0
                              ? 'bg-violet-600/20 hover:bg-violet-600/40 text-violet-300 border border-violet-500/30'
                              : 'bg-[#21262d]/40 text-[#30363d] border border-transparent cursor-not-allowed'
                            }`}
                          title="กลับเลข (หรือกด + ที่คีย์บอร์ด)"
                        >
                          ＋
                        </button>

                        {/* Banned / half-pay indicator */}
                        {isBanned && (
                          <span
                            className="absolute right-9 top-1/2 -translate-y-1/2 text-red-400 text-xs pointer-events-none"
                            title={v?.reason || 'เลขนี้ไม่รับ'}
                          >⛔</span>
                        )}
                        {!isBanned && isHalfPay && (
                          <span
                            className="absolute right-9 top-1/2 -translate-y-1/2 text-amber-400 text-xs pointer-events-none"
                            title="เลขอั้น จ่ายครึ่ง"
                          >⚠️</span>
                        )}
                      </div>
                    </td>

                    {/* Amount columns */}
                    {COLUMNS.map((col, colIdx) => {
                      const active = isColActive(col, numLen) && !isBanned;
                      const limitInfo = v?.limits?.[col.key];

                      let cellBorder = 'border-[#30363d]';
                      let cellBg = 'bg-[#0d1117]';
                      let cellTitle = '';
                      let isLimitFull = false;

                      if (active && limitInfo) {
                        const { remaining, limitAmount, overLimit } = limitInfo;
                        if (overLimit || (limitAmount !== null && remaining !== null && remaining <= 0)) {
                          cellBorder = 'border-red-500/60';
                          cellBg = 'bg-red-950/20';
                          cellTitle = 'วงเงินเต็มแล้ว';
                          isLimitFull = true;
                        } else if (limitAmount !== null && remaining !== null) {
                          const usedPct = (limitAmount - remaining) / limitAmount;
                          if (usedPct >= 0.8) {
                            cellBorder = 'border-amber-500/60';
                            cellBg = 'bg-amber-950/10';
                            cellTitle = `วงเงินคงเหลือ ${(remaining / 100).toFixed(0)} บาท`;
                          }
                        }
                      }

                      const canEdit = active && !isLimitFull;

                      return (
                        <td key={col.key} className="px-0.5 py-1 border-b border-[#21262d]">
                          <input
                            ref={el => {
                              const k = `${row.id}-${col.key}`;
                              if (el) amountRefs.current[k] = el;
                              else delete amountRefs.current[k];
                            }}
                            type="tel"
                            inputMode="numeric"
                            disabled={!canEdit}
                            tabIndex={canEdit ? 0 : -1}
                            autoComplete="off"
                            title={cellTitle}
                            value={row.amounts[col.key]}
                            onChange={e => updateRowAmount(row.id, col.key, e.target.value)}
                            onKeyDown={e => handleAmountKeyDown(e, row, colIdx)}
                            onBlur={cleanEmptyRows}
                            placeholder={canEdit ? '0' : ''}
                            className={`w-full rounded-md px-1.5 py-1.5 text-center text-sm font-semibold
                              border transition-all
                              ${canEdit
                                ? `${cellBorder} ${cellBg} text-[#e6edf3] placeholder:text-[#484f58]
                                   focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500/30`
                                : 'border-transparent bg-[#0d1117]/20 text-[#21262d] cursor-not-allowed'
                              }`}
                          />
                        </td>
                      );
                    })}

                    {/* Row total */}
                    <td className="px-2 py-1.5 text-right text-sm font-bold text-[#e6edf3] border-b border-[#21262d] text-money whitespace-nowrap">
                      {rowTotal > 0
                        ? rowTotal.toLocaleString()
                        : <span className="text-[#30363d]">-</span>
                      }
                    </td>

                    {/* Delete */}
                    <td className="px-1 py-1.5 text-center border-b border-[#21262d]">
                      <button
                        onClick={() => removeRow(row.id)}
                        className="w-7 h-7 rounded-md text-[#484f58] hover:text-red-400 hover:bg-red-500/10 transition-all flex items-center justify-center mx-auto"
                        title="ลบแถว"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                          />
                        </svg>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>

            {/* Sticky summary footer */}
            <tfoot className="sticky bottom-0 z-10">
              <tr className="bg-[#0d1117] border-t-2 border-violet-500/30">
                <td className="sticky left-0 z-10 bg-[#0d1117] px-2 py-2.5"></td>
                <td className="sticky left-10 z-10 bg-[#0d1117] px-2 py-2.5 text-center text-xs font-bold text-[#e6edf3]">รวม</td>
                {COLUMNS.map(col => (
                  <td key={col.key} className="px-1 py-2.5 text-center bg-[#0d1117]">
                    <span className={`text-sm font-bold text-money ${colTotals[col.key] > 0 ? col.color : 'text-[#30363d]'}`}>
                      {colTotals[col.key] > 0 ? colTotals[col.key].toLocaleString() : '-'}
                    </span>
                  </td>
                ))}
                <td className="px-2 py-2.5 text-right bg-[#0d1117]">
                  <span className={`text-sm font-bold text-money ${grandTotal > 0 ? 'text-emerald-400' : 'text-[#30363d]'}`}>
                    {grandTotal > 0 ? grandTotal.toLocaleString() : '-'}
                  </span>
                </td>
                <td className="bg-[#0d1117]"></td>
              </tr>
            </tfoot>

          </table>
        </div>
      </div>

      {/* ── Sticky bottom action bar ───────────────────────────────────────── */}
      <div className="fixed bottom-0 left-0 right-0 lg:left-60 z-30
                      bg-[#0d1117]/95 backdrop-blur-sm border-t border-[#21262d]
                      px-4 lg:px-6 py-3 flex items-center gap-2 sm:gap-3 flex-wrap sm:flex-nowrap">
        
        {/* ปุ่มเพิ่มแถว */}
        <button onClick={addRow} className="btn-secondary flex-shrink-0">
          + เพิ่มแถว
        </button>

        {/* ปุ่มล็อกราคา */}
        <label className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#161b22] border border-[#30363d] cursor-pointer select-none hover:bg-[#21262d] transition-colors shrink-0">
          <input
            type="checkbox"
            checked={isPriceLocked}
            onChange={e => setIsPriceLocked(e.target.checked)}
            className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
          />
          <span className={`text-xs font-semibold ${isPriceLocked ? 'text-emerald-400' : 'text-[#8b949e]'}`}>
            🔒 ล็อกราคา
          </span>
        </label>

        {/* ปุ่มอนุญาตสลับเลขซ้ำ */}
        <label className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#161b22] border border-[#30363d] cursor-pointer select-none hover:bg-[#21262d] transition-colors shrink-0">
          <input
            type="checkbox"
            checked={allowDuplicatePerms}
            onChange={e => setAllowDuplicatePerms(e.target.checked)}
            className="w-4 h-4 accent-violet-500 rounded cursor-pointer"
          />
          <span className={`text-xs font-semibold ${allowDuplicatePerms ? 'text-violet-400' : 'text-[#8b949e]'}`}>
            🔄 อนุญาตสลับเลขซ้ำ
          </span>
        </label>

        <div className="flex-1 text-right hidden md:block">
          {grandTotal > 0 && (
            <span className="text-sm text-[#8b949e]">
              {entryCount} รายการ &middot;{' '}
              <span className="text-money font-bold text-[#e6edf3]">
                {grandTotal.toLocaleString()} บาท
              </span>
            </span>
          )}
        </div>

        <button
          onClick={() => {
            cleanEmptyRows();
            if (!customerId) { toast('กรุณาเลือกลูกค้าก่อน', 'warning'); customerRef.current?.focus(); return; }
            if (entryCount === 0) { toast('กรุณากรอกตัวเลขและจำนวนเงินก่อน', 'warning'); return; }
            setConfirmSubmit(true);
          }}
          disabled={submitMutation.isPending || entryCount === 0}
          className="btn-primary btn-lg flex-shrink-0 ml-auto sm:ml-0"
        >
          {submitMutation.isPending ? 'กำลังบันทึก...' : '✅ ยืนยันการขาย'}
        </button>
      </div>

      {/* ── Confirm dialog ──────────────────────────────────────────────────── */}
      <ConfirmDialog
        open={confirmSubmit}
        title="ยืนยันการขาย"
        message={`บันทึก ${entryCount} รายการ รวม ${grandTotal.toLocaleString()} บาท สำหรับลูกค้า "${customerName}" ใช่หรือไม่?`}
        confirmLabel="ยืนยัน"
        onConfirm={() => submitMutation.mutate()}
        onCancel={() => setConfirmSubmit(false)}
      />
    </div>
  );
}