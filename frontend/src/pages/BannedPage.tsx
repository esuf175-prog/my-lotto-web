import { useState, useRef, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { betTypeLabel } from '../lib/utils';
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
  digits: number;
  color: string;
}

const COLUMNS: ColDef[] = [
  { key: 'run_top',        label: 'วิ่งบน',    digits: 1, color: 'text-orange-400' },
  { key: 'run_bottom',     label: 'วิ่งล่าง',  digits: 1, color: 'text-orange-300' },
  { key: 'two_top',        label: '2 ตัวบน',   digits: 2, color: 'text-blue-400' },
  { key: 'two_bottom',     label: '2 ตัวล่าง', digits: 2, color: 'text-blue-300' },
  { key: 'three_straight', label: '3 ตัวตรง',  digits: 3, color: 'text-violet-400' },
  { key: 'three_tote',     label: '3 ตัวโต๊ด', digits: 3, color: 'text-violet-300' },
  { key: 'three_bottom',   label: '3 ตัวล่าง', digits: 3, color: 'text-violet-200' },
];

function isColActive(col: ColDef, numLen: number): boolean {
  return numLen > 0 && col.digits === numLen;
}

// ─── Permutation helper ──────────────────────────────────────────────────────

function allUniquePerms(str: string, existingNumbers: Set<string>): string[] {
  const resultsSet = new Set<string>();

  function permute(arr: string[], l: number) {
    if (l === arr.length) {
      resultsSet.add(arr.join(''));
      return;
    }
    const seen = new Set<string>();
    for (let i = l; i < arr.length; i++) {
      if (seen.has(arr[i])) continue;
      seen.add(arr[i]);
      [arr[l], arr[i]] = [arr[i], arr[l]];
      permute([...arr], l + 1);
    }
  }

  permute(str.split(''), 0);
  resultsSet.delete(str);
  for (const n of existingNumbers) resultsSet.delete(n);
  return [...resultsSet];
}

// ─── Row structure ───────────────────────────────────────────────────────────

interface TableRow {
  id: string;
  number: string;
  selectedCols: Record<ColKey, boolean>;
}

function makeRow(number = '', selectedCols?: Record<ColKey, boolean>): TableRow {
  return {
    id: Math.random().toString(36).slice(2) + Date.now().toString(36),
    number,
    selectedCols: selectedCols ? { ...selectedCols } : {
      run_top: false, run_bottom: false,
      two_top: false, two_bottom: false,
      three_straight: false, three_tote: false, three_bottom: false,
    },
  };
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function BannedPage() {
  const { currentRound } = useAppStore();
  const { toast } = useToast();
  const qc = useQueryClient();

  // Settings
  const [ruleType, setRuleType] = useState<'banned' | 'half_pay'>('banned');
  const [isPermanent, setIsPermanent] = useState(false);
  
  // Modal & Selection States for Deleting
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);
  const [selectedRuleIds, setSelectedRuleIds] = useState<string[]>([]);

  // State สำหรับพับ/กางตาราง
  const [isRulesTableOpen, setIsRulesTableOpen] = useState(true);

  // Quick entry table rows
  const [rows, setRows] = useState<TableRow[]>([makeRow()]);
  const numberRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Fetch existing banned rules
  const { data: rules = [], isLoading } = useQuery({
    queryKey: ['banned', currentRound?.id],
    queryFn: async () => {
      const res = await api.get('/banned', { 
        params: { roundId: currentRound?.id || undefined } 
      });
      const rawData = res.data;
      
      if (Array.isArray(rawData)) return rawData;
      if (Array.isArray(rawData?.data)) return rawData.data;
      if (Array.isArray(rawData?.rules)) return rawData.rules;
      if (Array.isArray(rawData?.result)) return rawData.result;
      
      return [];
    },
    enabled: true, // อนุญาตให้ดึงข้อมูลได้เสมอ
  });

  // Add rule mutation
  const addMutation = useMutation({
    retry: false, // ปิดการ Retry ซ้ำอัตโนมัติ
    mutationFn: async () => {
      const entries: { roundId: string | null; betType: string; number: string; ruleType: string }[] = [];

      for (const row of rows) {
        if (!row.number) continue;
        const numLen = row.number.length;
        for (const col of COLUMNS) {
          if (!isColActive(col, numLen)) continue;
          if (row.selectedCols[col.key]) {
            entries.push({
              roundId: isPermanent ? null : (currentRound?.id || null),
              betType: col.key,
              number: row.number,
              ruleType,
            });
          }
        }
      }

      if (entries.length === 0) {
        throw new Error('กรุณากรอกตัวเลขและเลือกประเภทที่ต้องการ');
      }

      let successCount = 0;
      let conflictCount = 0;

      for (const entry of entries) {
        try {
          await api.post('/banned', entry);
          successCount++;
        } catch (err: any) {
          if (err?.response?.status === 409) {
            conflictCount++;
          } else {
            throw err;
          }
        }
      }

      return { successCount, conflictCount, total: entries.length };
    },
    onSuccess: (res) => {
      if (res.conflictCount > 0) {
        toast(`✅ บันทึกสำเร็จ ${res.successCount} รายการ (ซ้ำ/มีอยู่แล้ว ${res.conflictCount} รายการ)`, 'warning');
      } else {
        toast('✅ เพิ่มกฎเรียบร้อยแล้ว', 'success');
      }
      qc.invalidateQueries({ queryKey: ['banned'] });
      setRows([makeRow()]);
    },
    onError: (e: any) => toast(e.response?.data?.error || e.message || 'เพิ่มไม่สำเร็จ', 'error'),
  });

  // Delete rule mutation
  const deleteMutation = useMutation({
    retry: false,
    mutationFn: async (ids: string[]) => {
      await Promise.all(ids.map(id => api.delete(`/banned/${id}`)));
    },
    onSuccess: (_, variables) => {
      toast(`ลบ ${variables.length} รายการเรียบร้อย`, 'success');
      qc.invalidateQueries({ queryKey: ['banned'] });
      setSelectedRuleIds(prev => prev.filter(id => !variables.includes(id)));
      setConfirmDelete(null);
    },
    onError: (e: any) => toast(e.response?.data?.error || 'ลบไม่สำเร็จ', 'error'),
  });

  // ── Handlers ───────────────────────────────────────────────────────────────

  const addRow = useCallback(() => {
    setRows(prev => {
      const nr = makeRow();
      setTimeout(() => numberRefs.current[nr.id]?.focus(), 50);
      return [...prev, nr];
    });
  }, []);

  const removeRow = useCallback((id: string) => {
    setRows(prev => {
      const next = prev.filter(r => r.id !== id);
      return next.length === 0 ? [makeRow()] : next;
    });
  }, []);

  const updateNumber = useCallback((rowId: string, val: string) => {
    const clean = val.replace(/\D/g, '').slice(0, 3);
    setRows(prev => prev.map(r => {
      if (r.id !== rowId) return r;
      const newSelected = { ...r.selectedCols };
      for (const col of COLUMNS) {
        newSelected[col.key] = isColActive(col, clean.length);
      }
      return { ...r, number: clean, selectedCols: newSelected };
    }));
  }, []);

  const toggleCol = useCallback((rowId: string, colKey: ColKey) => {
    setRows(prev => prev.map(r => {
      if (r.id !== rowId) return r;
      return {
        ...r,
        selectedCols: {
          ...r.selectedCols,
          [colKey]: !r.selectedCols[colKey],
        },
      };
    }));
  }, []);

  const handlePermute = useCallback((rowId: string) => {
    setRows(prev => {
      const sourceRow = prev.find(r => r.id === rowId);
      if (!sourceRow || !sourceRow.number) return prev;

      const num = sourceRow.number;
      const existingNumbers = new Set(prev.map(r => r.number));
      const perms = allUniquePerms(num, existingNumbers);

      if (perms.length === 0) {
        toast('ไม่มีเลขสลับเพิ่มเติม', 'warning');
        return prev;
      }

      const newPermRows = perms.map(p => makeRow(p, sourceRow.selectedCols));
      const sourceIdx = prev.findIndex(r => r.id === rowId);
      const nextRow = makeRow();

      setTimeout(() => numberRefs.current[nextRow.id]?.focus(), 50);

      const before = prev.slice(0, sourceIdx + 1);
      const after = prev.slice(sourceIdx + 1);
      return [...before, ...newPermRows, nextRow, ...after];
    });
  }, [toast]);

  const handleKeyDown = (e: React.KeyboardEvent, row: TableRow) => {
    if (e.key === '+') {
      e.preventDefault();
      handlePermute(row.id);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (row.number) addRow();
    }
  };

  // ── Multi-select handlers for existing rules ──────────────────────────────

  const toggleSelectAllRules = () => {
    if (selectedRuleIds.length === (rules as any[]).length) {
      setSelectedRuleIds([]);
    } else {
      setSelectedRuleIds((rules as any[]).map((r: any) => r.id));
    }
  };

  const toggleSelectRule = (id: string) => {
    setSelectedRuleIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-6 animate-fade-in pb-20">
      <div className="flex items-center justify-between">
        <h1 className="section-title">ตั้งค่าเลขอั้น / เลขไม่รับ</h1>
      </div>

      {/* ── Quick Entry Form ────────────────────────────────────────────────── */}
      <div className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-[#21262d]">
          <h2 className="font-semibold text-[#e6edf3] text-base">เพิ่มรายการใหม่ (แบบตาราง)</h2>
          
          <div className="flex flex-wrap items-center gap-3">
            {/* เลือกกฎ */}
            <div className="flex items-center gap-2 bg-[#0d1117] p-1 rounded-lg border border-[#30363d]">
              <button
                type="button"
                onClick={() => setRuleType('banned')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  ruleType === 'banned' ? 'bg-red-500/20 text-red-400 border border-red-500/40' : 'text-[#8b949e]'
                }`}
              >
                ⛔ ไม่รับ (Banned)
              </button>
              <button
                type="button"
                onClick={() => setRuleType('half_pay')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  ruleType === 'half_pay' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' : 'text-[#8b949e]'
                }`}
              >
                ⚠️ อั้น (จ่ายครึ่ง)
              </button>
            </div>

            {/* เลือกระยะเวลา */}
            <select
              className="input text-xs py-1.5 w-36"
              value={isPermanent ? 'perm' : 'round'}
              onChange={e => setIsPermanent(e.target.value === 'perm')}
            >
              <option value="round">เฉพาะงวดนี้</option>
              <option value="perm">ถาวร (ทุกงวด)</option>
            </select>
          </div>
        </div>

        {/* Table Input */}
        <div className="overflow-x-auto scrollbar-thin border border-[#21262d] rounded-lg">
          <table className="w-full text-sm border-collapse" style={{ minWidth: 680 }}>
            <thead>
              <tr className="bg-[#0d1117] border-b border-[#21262d]">
                <th className="px-2 py-2 text-left text-xs font-semibold text-[#8b949e] w-10">#</th>
                <th className="px-2 py-2 text-center text-xs font-semibold text-[#8b949e] w-36">เลข</th>
                {COLUMNS.map(col => (
                  <th key={col.key} className={`px-2 py-2 text-center text-xs font-semibold ${col.color}`}>
                    {col.label}
                  </th>
                ))}
                <th className="px-2 py-2 w-10"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => {
                const numLen = row.number.length;
                return (
                  <tr key={row.id} className="border-b border-[#21262d]/50 hover:bg-[#161b22]/40">
                    <td className="px-2 py-1 text-xs text-[#484f58] text-center">{idx + 1}</td>
                    
                    {/* Number Input */}
                    <td className="px-1 py-1">
                      <div className="flex items-center gap-1">
                        <input
                          ref={el => (numberRefs.current[row.id] = el)}
                          type="tel"
                          inputMode="numeric"
                          maxLength={3}
                          value={row.number}
                          onChange={e => updateNumber(row.id, e.target.value)}
                          onKeyDown={e => handleKeyDown(e, row)}
                          placeholder="เลข"
                          className="w-full rounded-lg px-2 py-1 text-center text-base font-bold bg-[#0d1117] border border-[#30363d] focus:border-violet-500 text-[#e6edf3]"
                          style={{ height: 36, fontFamily: 'monospace' }}
                        />
                        <button
                          type="button"
                          disabled={numLen === 0}
                          onClick={() => handlePermute(row.id)}
                          className={`px-1.5 h-[36px] rounded-lg text-xs font-bold transition-all ${
                            numLen > 0
                              ? 'bg-violet-600/20 hover:bg-violet-600/40 text-violet-300 border border-violet-500/30'
                              : 'bg-[#21262d]/40 text-[#30363d] cursor-not-allowed'
                          }`}
                          title="กลับเลข (+)"
                        >
                          ＋
                        </button>
                      </div>
                    </td>

                    {/* Column Selectors */}
                    {COLUMNS.map(col => {
                      const active = isColActive(col, numLen);
                      const isChecked = row.selectedCols[col.key];

                      return (
                        <td key={col.key} className="px-2 py-1 text-center">
                          {active ? (
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleCol(row.id, col.key)}
                              className="w-4 h-4 accent-violet-500 rounded cursor-pointer"
                            />
                          ) : (
                            <span className="text-[#30363d] text-xs">-</span>
                          )}
                        </td>
                      );
                    })}

                    {/* Remove */}
                    <td className="px-1 py-1 text-center">
                      <button
                        onClick={() => removeRow(row.id)}
                        className="text-[#484f58] hover:text-red-400 p-1"
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Action Controls */}
        <div className="flex items-center justify-between pt-2">
          <button onClick={addRow} className="btn-secondary text-xs">
            + เพิ่มแถว
          </button>
          <button
            onClick={() => addMutation.mutate()}
            disabled={addMutation.isPending}
            className="btn-primary"
          >
            {addMutation.isPending ? 'กำลังบันทึก...' : '💾 บันทึกกฎทั้งหมด'}
          </button>
        </div>
      </div>

      {/* ── Rule List Section ─────────────────────────────────────────── */}
      <div className="card space-y-3">
        {/* Header Toggle */}
        <div className="flex items-center justify-between">
          <div
            onClick={() => setIsRulesTableOpen(prev => !prev)}
            className="flex items-center gap-2 cursor-pointer select-none hover:opacity-80 transition-opacity"
          >
            <h2 className="font-semibold text-[#e6edf3] text-base">รายการกฎที่ใช้งานอยู่</h2>
            {(rules as any[]).length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 text-xs font-bold border border-violet-500/30">
                {(rules as any[]).length}
              </span>
            )}
            <span className="text-[#8b949e] text-xs font-bold ml-1">
              {isRulesTableOpen ? '▲' : '▼'}
            </span>
          </div>

          {/* Bulk Delete Button */}
          {selectedRuleIds.length > 0 && (
            <button
              onClick={() => setConfirmDelete(selectedRuleIds)}
              className="btn-danger btn-sm text-xs animate-fade-in"
            >
              🗑️ ลบที่เลือก ({selectedRuleIds.length})
            </button>
          )}
        </div>

        {/* Table Content */}
        {isRulesTableOpen && (
          <div className="table-container transition-all">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="w-10 text-center">
                    <input
                      type="checkbox"
                      checked={
                        (rules as any[]).length > 0 &&
                        selectedRuleIds.length === (rules as any[]).length
                      }
                      onChange={toggleSelectAllRules}
                      className="w-4 h-4 accent-violet-500 rounded cursor-pointer"
                    />
                  </th>
                  <th>ประเภทเลข</th>
                  <th className="text-center">เลข</th>
                  <th>สถานะ/กฎ</th>
                  <th>ระยะเวลา</th>
                  <th className="text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="text-center py-6 text-[#8b949e]">กำลังโหลดข้อมูล...</td>
                  </tr>
                ) : (rules as any[]).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-6 text-[#484f58]">ยังไม่มีกฎเลขอั้น/เลขไม่รับ</td>
                  </tr>
                ) : (
                  (rules as any[]).map((r: any) => {
                    const isSelected = selectedRuleIds.includes(r.id);
                    const displayNum = r.number ?? r.num ?? r.digit ?? r.val ?? '-';

                    return (
                      <tr key={r.id} className={isSelected ? 'bg-violet-950/20' : ''}>
                        <td className="text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectRule(r.id)}
                            className="w-4 h-4 accent-violet-500 rounded cursor-pointer"
                          />
                        </td>
                        <td>
                          <span className="font-medium text-[#e6edf3]">
                            {betTypeLabel(r.bet_type || r.betType)}
                          </span>
                        </td>
                        <td className="text-center">
                          <span className="num-badge-sm font-bold text-amber-400">
                            {displayNum}
                          </span>
                        </td>
                        <td>
                          {(r.rule_type || r.ruleType) === 'banned' ? (
                            <span className="badge badge-red">⛔ ไม่รับ</span>
                          ) : (
                            <span className="badge badge-yellow">⚠️ อั้น (จ่ายครึ่ง)</span>
                          )}
                        </td>
                        <td>
                          {(r.round_id || r.roundId) ? (
                            <span className="badge badge-blue">เฉพาะงวดนี้</span>
                          ) : (
                            <span className="badge badge-gray">ถาวร</span>
                          )}
                        </td>
                        <td className="text-right">
                          <button
                            className="btn-danger btn-sm"
                            onClick={() => setConfirmDelete([r.id])}
                          >
                            ลบ
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        open={!!confirmDelete}
        title="ยืนยันการลบกฎ"
        message={
          confirmDelete && confirmDelete.length > 1
            ? `คุณต้องการลบกฎเลขอั้น/ไม่รับที่เลือกจำนวน ${confirmDelete.length} รายการ ใช่หรือไม่?`
            : "คุณต้องการลบกฎเลขอั้น/ไม่รับนี้ใช่หรือไม่?"
        }
        confirmLabel={deleteMutation.isPending ? "กำลังลบ..." : "ลบรายการ"}
        danger
        onConfirm={() => confirmDelete && deleteMutation.mutate(confirmDelete)}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}