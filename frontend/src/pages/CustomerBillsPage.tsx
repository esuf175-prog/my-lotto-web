import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { formatBaht, formatNet, betTypeLabel, formatDateTime } from '../lib/utils';
import { useToast } from '../components/Toast';
import ConfirmDialog from '../components/ConfirmDialog';

export default function CustomerBillsPage() {
  const { currentRound } = useAppStore();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [modalCustomer, setModalCustomer] = useState<any>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const { data: summaries = [], isLoading } = useQuery({
    queryKey: ['customer-summaries', currentRound?.id],
    queryFn: async () => (await api.get(`/reports/customers/${currentRound!.id}`)).data,
    enabled: !!currentRound,
  });

  const { data: modalBets = [] } = useQuery({
    queryKey: ['customer-bets', currentRound?.id, modalCustomer?.customerId],
    queryFn: async () => (await api.get(`/bets/round/${currentRound!.id}/customer/${modalCustomer.customerId}`)).data,
    enabled: !!currentRound && !!modalCustomer,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/bets/${id}`),
    onSuccess: () => {
      toast('ลบรายการเรียบร้อย', 'success');
      qc.invalidateQueries({ queryKey: ['customer-summaries'] });
      qc.invalidateQueries({ queryKey: ['customer-bets'] });
      setConfirmDelete(null);
    },
    onError: (err: any) => toast(err.response?.data?.error || 'ลบไม่สำเร็จ', 'error'),
  });

  const filtered = (summaries as any[]).filter((s: any) =>
    s.customerName.toLowerCase().includes(search.toLowerCase())
  );

  if (!currentRound) return <div className="text-center text-[#8b949e] py-20">ไม่มีงวดที่เปิดอยู่</div>;

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex items-center gap-3">
        <h1 className="section-title mb-0">รายการบิลลูกค้าทั้งหมด</h1>
        <div className="ml-auto">
          <input className="input w-48" placeholder="ค้นหาลูกค้า..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>ลูกค้า</th>
              <th className="text-right">ยอดขาย</th>
              <th className="text-right">หลังหักส่วนลด</th>
              <th className="text-right">ถูกรางวัล</th>
              <th className="text-right">ผล +/-</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={6} className="text-center py-8 text-[#8b949e]">กำลังโหลด...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={6} className="text-center py-8 text-[#8b949e]">ไม่มีรายการ</td></tr>
            ) : (
              filtered.map((s: any) => (
                <tr key={s.customerId}>
                  <td className="font-medium">{s.customerName}</td>
                  <td className="text-right text-money">{formatBaht(s.total)}</td>
                  <td className="text-right text-money">{formatBaht(s.afterDiscount)}</td>
                  <td className="text-right text-money text-red-400">{formatBaht(s.payout)}</td>
                  <td className="text-right text-money">
                    <span className={s.net >= 0 ? 'profit' : 'loss'}>{formatNet(s.net)}</span>
                  </td>
                  <td>
                    <div className="flex gap-2">
                      <button className="btn-secondary btn-sm" onClick={() => setModalCustomer(s)}>ดูบิล</button>
                      <a
                        href={`/api/export/customer/${currentRound.id}/${s.customerId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-secondary btn-sm flex items-center justify-center"
                      >
                        📄 PDF สรุป
                      </a>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {filtered.length > 0 && (
            <tfoot>
              <tr className="bg-[#0d1117]">
                <td className="font-bold">รวม</td>
                <td className="text-right text-money font-bold">{formatBaht(filtered.reduce((s: number, r: any) => s + r.total, 0))}</td>
                <td className="text-right text-money font-bold">{formatBaht(filtered.reduce((s: number, r: any) => s + r.afterDiscount, 0))}</td>
                <td className="text-right text-money font-bold text-red-400">{formatBaht(filtered.reduce((s: number, r: any) => s + r.payout, 0))}</td>
                <td className="text-right text-money font-bold">
                  {(() => { const n = filtered.reduce((s: number, r: any) => s + r.net, 0); return <span className={n >= 0 ? 'profit' : 'loss'}>{formatNet(n)}</span>; })()}
                </td>
                <td></td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Bill detail modal */}
      {modalCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setModalCustomer(null)} />
          <div className="relative card w-full max-w-2xl max-h-[80vh] flex flex-col animate-fade-in shadow-2xl">
            <div className="flex items-center justify-between p-4 border-b border-[#21262d]">
              <h3 className="font-semibold text-[#e6edf3]">บิลของ {modalCustomer.customerName}</h3>
              <button className="btn-ghost btn-sm" onClick={() => setModalCustomer(null)}>✕ ปิด</button>
            </div>
            <div className="overflow-y-auto flex-1">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>เลข</th><th>ประเภท</th><th>อั้น</th><th className="text-right">เงิน</th><th>เวลา</th>
                    {currentRound.status === 'open' && <th></th>}
                  </tr>
                </thead>
                <tbody>
                  {(modalBets as any[]).map((b: any) => (
                    <tr key={b.id}>
                      <td><span className="num-badge-sm">{b.number}</span></td>
                      <td className="text-xs">{betTypeLabel(b.bet_type)}</td>
                      <td>{b.is_half_pay ? <span className="badge badge-yellow">อั้น</span> : '-'}</td>
                      <td className="text-right text-money">{formatBaht(b.amount)}</td>
                      <td className="text-xs text-[#8b949e]">{formatDateTime(b.created_at)}</td>
                      {currentRound.status === 'open' && (
                        <td><button className="btn-danger btn-sm" onClick={() => setConfirmDelete(b.id)}>ลบ</button></td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        title="ลบรายการ"
        message="ต้องการลบรายการนี้ใช่หรือไม่? (บันทึก audit log อัตโนมัติ)"
        confirmLabel="ลบ"
        danger
        onConfirm={() => confirmDelete && deleteMutation.mutate(confirmDelete)}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
