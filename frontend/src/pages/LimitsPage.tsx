import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { formatBaht, betTypeLabel } from '../lib/utils';
import { useToast } from '../components/Toast';

const BET_TYPES = ['two_top','two_bottom','three_straight','three_tote','three_bottom','run_top','run_bottom'];

export default function LimitsPage() {
  const { currentRound } = useAppStore();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [editId, setEditId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [newBetType, setNewBetType] = useState('two_top');
  const [newNumber, setNewNumber] = useState('');
  const [newAmount, setNewAmount] = useState('');

  const { data: limits = [], isLoading } = useQuery({
    queryKey: ['limits', currentRound?.id],
    queryFn: async () => (await api.get(`/limits/round/${currentRound!.id}`)).data,
    enabled: !!currentRound,
    refetchInterval: 30_000,
  });

  const saveMutation = useMutation({
    mutationFn: ({ betType, number, limitAmount }: any) =>
      api.put(`/limits/round/${currentRound!.id}`, { betType, number: number || null, limitAmount }),
    onSuccess: () => {
      toast('บันทึกวงเงินเรียบร้อย', 'success');
      qc.invalidateQueries({ queryKey: ['limits'] });
      setEditId(null); setNewNumber(''); setNewAmount('');
    },
    onError: (e: any) => toast(e.response?.data?.error || 'บันทึกไม่สำเร็จ', 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/limits/${id}`),
    onSuccess: () => { toast('ลบวงเงินเรียบร้อย', 'success'); qc.invalidateQueries({ queryKey: ['limits'] }); },
    onError: (e: any) => toast(e.response?.data?.error || 'ลบไม่สำเร็จ', 'error'),
  });

  if (!currentRound) return <div className="text-center text-[#8b949e] py-20">ไม่มีงวดที่เปิดอยู่</div>;

  return (
    <div className="space-y-4 animate-fade-in">
      <h1 className="section-title">กำหนดวงเงินรับ</h1>

      {/* Add new limit */}
      <div className="card">
        <h2 className="font-semibold text-[#e6edf3] mb-3">เพิ่มวงเงิน</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="label">ประเภท</label>
            <select className="input" value={newBetType} onChange={(e) => setNewBetType(e.target.value)}>
              {BET_TYPES.map(t => <option key={t} value={t}>{betTypeLabel(t)}</option>)}
            </select>
          </div>
          <div>
            <label className="label">เลข (เว้นว่าง = ทุกเลข)</label>
            <input className="input" placeholder="เช่น 45 หรือว่าง" value={newNumber} onChange={(e) => setNewNumber(e.target.value.replace(/\\D/g, ''))} maxLength={3} />
          </div>
          <div>
            <label className="label">วงเงิน (บาท)</label>
            <input type="tel" className="input" placeholder="0" value={newAmount} onChange={(e) => setNewAmount(e.target.value.replace(/\\D/g, ''))} />
          </div>
          <div className="flex items-end">
            <button
              className="btn-primary w-full justify-center"
              disabled={!newAmount}
              onClick={() => saveMutation.mutate({ betType: newBetType, number: newNumber, limitAmount: Number(newAmount) })}
            >
              บันทึก
            </button>
          </div>
        </div>
      </div>

      {/* Limits table */}
      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr><th>ประเภท</th><th>เลข</th><th className="text-right">วงเงิน</th><th className="text-right">ขายแล้ว</th><th>ความจุ</th><th></th></tr>
          </thead>
          <tbody>
            {isLoading ? <tr><td colSpan={6} className="text-center py-6 text-[#8b949e]">กำลังโหลด...</td></tr> :
            (limits as any[]).map((l: any) => {
              const pct = l.limit_amount > 0 ? (l.current_total / l.limit_amount) * 100 : 0;
              const fillColor = pct >= 100 ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : 'bg-emerald-500';
              return (
                <tr key={l.id}>
                  <td>{betTypeLabel(l.bet_type)}</td>
                  <td>{l.number ?? <span className="badge badge-gray">ทุกเลข</span>}</td>
                  <td className="text-right text-money">
                    {editId === l.id ? (
                      <input type="tel" className="input w-28 text-right" value={editAmount} onChange={(e) => setEditAmount(e.target.value.replace(/\\D/g,''))} />
                    ) : formatBaht(l.limit_amount)}
                  </td>
                  <td className="text-right text-money">{formatBaht(l.current_total)}</td>
                  <td className="min-w-[120px]">
                    <div className="progress-bar"><div className={`progress-fill ${fillColor}`} style={{ width: `${Math.min(pct, 100)}%` }} /></div>
                    <div className="text-[10px] text-[#8b949e] mt-0.5">{pct.toFixed(0)}%</div>
                  </td>
                  <td>
                    {editId === l.id ? (
                      <div className="flex gap-1">
                        <button className="btn-success btn-sm" onClick={() => saveMutation.mutate({ betType: l.bet_type, number: l.number, limitAmount: Number(editAmount) })}>บันทึก</button>
                        <button className="btn-ghost btn-sm" onClick={() => setEditId(null)}>ยกเลิก</button>
                      </div>
                    ) : (
                      <div className="flex gap-1">
                        <button className="btn-secondary btn-sm" onClick={() => { setEditId(l.id); setEditAmount((l.limit_amount/100).toString()); }}>แก้ไข</button>
                        <button className="btn-danger btn-sm" onClick={() => deleteMutation.mutate(l.id)}>ลบ</button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
