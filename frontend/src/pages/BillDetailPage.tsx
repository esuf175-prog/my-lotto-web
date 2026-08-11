import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { formatBaht, betTypeLabel, formatDateTime } from '../lib/utils';
import { useToast } from '../components/Toast';
import ConfirmDialog from '../components/ConfirmDialog';

export default function BillDetailPage() {
  const { currentRound } = useAppStore();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [tab, setTab] = useState<'onetwo' | 'three'>('onetwo');
  const [customerFilter, setCustomerFilter] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const { data: bets = [], isLoading } = useQuery({
    queryKey: ['raw-bets', currentRound?.id],
    queryFn: async () => (await api.get(`/bets/round/${currentRound!.id}`)).data,
    enabled: !!currentRound,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/bets/${id}`),
    onSuccess: () => {
      toast('ลบรายการเรียบร้อย', 'success');
      qc.invalidateQueries({ queryKey: ['raw-bets'] });
      qc.invalidateQueries({ queryKey: ['round-summary'] });
      qc.invalidateQueries({ queryKey: ['customer-summaries'] });
      setConfirmDeleteId(null);
    },
    onError: (err: any) => toast(err.response?.data?.error || 'ลบไม่สำเร็จ', 'error'),
  });

  if (!currentRound) return <div className="text-center text-[#8b949e] py-20">ไม่มีงวดที่เปิดอยู่</div>;

  // Filter by tab
  const tabFiltered = bets.filter((b: any) => {
    const isThree = ['three_straight', 'three_tote', 'three_bottom'].includes(b.bet_type);
    return tab === 'three' ? isThree : !isThree;
  });

  // Filter by customer search
  const filtered = tabFiltered.filter((b: any) =>
    b.customer_name.toLowerCase().includes(customerFilter.toLowerCase()) ||
    b.number.includes(customerFilter)
  );

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="section-title mb-0">รายละเอียดบิล (แยกประเภท)</h1>
        <div className="flex gap-2 w-full sm:w-auto">
          <input
            className="input w-full sm:w-60"
            placeholder="ค้นหาลูกค้า หรือ ตัวเลข..."
            value={customerFilter}
            onChange={(e) => setCustomerFilter(e.target.value)}
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[#21262d] pb-px">
        {[
          { id: 'onetwo', label: 'เลขวิ่ง + เลข 2 ตัว' },
          { id: 'three', label: 'เลข 3 ตัว' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-all ${
              tab === t.id
                ? 'border-violet-500 text-violet-400'
                : 'border-transparent text-[#8b949e] hover:text-[#e6edf3]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>ลูกค้า</th>
              <th>เลข</th>
              <th>ประเภท</th>
              <th>อั้น</th>
              <th className="text-right">จำนวนเงิน (บาท)</th>
              <th>เวลาที่บันทึก</th>
              <th>ผู้บันทึก</th>
              {currentRound.status === 'open' && <th className="text-center">การจัดการ</th>}
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={8} className="text-center py-8 text-[#8b949e]">กำลังโหลด...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={8} className="text-center py-8 text-[#8b949e]">ไม่มีรายการบิลที่ตรงกับเงื่อนไข</td></tr>
            ) : (
              filtered.map((b: any) => (
                <tr key={b.id}>
                  <td className="font-medium">{b.customer_name}</td>
                  <td><span className="num-badge-sm">{b.number}</span></td>
                  <td>{betTypeLabel(b.bet_type)}</td>
                  <td>
                    {b.is_half_pay === 1 ? (
                      <span className="badge badge-yellow">จ่ายครึ่ง</span>
                    ) : (
                      <span className="text-[#484f58]">-</span>
                    )}
                  </td>
                  <td className="text-right text-money font-semibold">{formatBaht(b.amount)}</td>
                  <td className="text-xs text-[#8b949e]">{formatDateTime(b.created_at)}</td>
                  <td className="text-xs text-[#8b949e]">{b.created_by}</td>
                  {currentRound.status === 'open' && (
                    <td className="text-center">
                      <button
                        className="btn-danger btn-sm"
                        onClick={() => setConfirmDeleteId(b.id)}
                      >
                        ลบ
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={!!confirmDeleteId}
        title="ยืนยันการลบแถวบิล"
        message="คุณแน่ใจหรือไม่ว่าต้องการลบรายการซื้อนี้? ระบบจะเก็บบันทึกการดำเนินการนี้ไว้ใน audit log"
        confirmLabel="ยืนยันลบ"
        danger
        onConfirm={() => confirmDeleteId && deleteMutation.mutate(confirmDeleteId)}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
