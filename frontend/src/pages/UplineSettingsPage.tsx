import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../api/client';
import { betTypeLabel } from '../lib/utils';
import { useToast } from '../components/Toast';
import { useState } from 'react';

const BET_TYPES = [
  'run_top', 'run_bottom', 'two_top', 'two_bottom',
  'three_straight', 'three_tote', 'three_bottom'
];

export default function UplineSettingsPage() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [editType, setEditType] = useState<string | null>(null);
  const [disc, setDisc] = useState('');
  const [pay, setPay] = useState('');

  const { data: settings = [], isLoading } = useQuery({
    queryKey: ['upline-settings'],
    queryFn: async () => (await api.get('/upline')).data,
  });

  const saveMutation = useMutation({
    mutationFn: ({ betType, discountPct, payoutRate }: any) =>
      api.put(`/upline/${betType}`, { discountPct, payoutRate }),
    onSuccess: () => {
      toast('บันทึกการตั้งค่าส่งออกสำเร็จ', 'success');
      qc.invalidateQueries({ queryKey: ['upline-settings'] });
      setEditType(null);
    },
    onError: (e: any) => toast(e.response?.data?.error || 'บันทึกไม่สำเร็จ', 'error'),
  });

  const startEdit = (s: any) => {
    setEditType(s.bet_type);
    setDisc((s.discount_pct / 100).toString());
    setPay((s.payout_rate / 100).toString());
  };

  return (
    <div className="max-w-4xl space-y-4 animate-fade-in">
      <h1 className="section-title">ตั้งค่าส่งออก (Upline Settings)</h1>
      <p className="text-sm text-[#8b949e]">
        ตั้งค่าส่วนลดและอัตราจ่ายที่ได้รับจากเจ้ามือสายบน (upline) เพื่อใช้สำหรับคำนวณสรุปยอดตัดเก็บและตัดจ่าย
      </p>

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>ประเภทเลข</th>
              <th className="text-right">ส่วนลดที่ได้รับ (%)</th>
              <th className="text-right">อัตราจ่ายที่ได้รับ (x เท่า)</th>
              <th className="text-center">การจัดการ</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={4} className="text-center py-6 text-[#8b949e]">กำลังโหลด...</td></tr>
            ) : (
              settings.map((s: any) => (
                <tr key={s.id}>
                  <td className="font-semibold">{betTypeLabel(s.bet_type)}</td>
                  <td className="text-right text-money">
                    {editType === s.bet_type ? (
                      <input
                        type="number" step="0.1" className="input w-24 text-right inline-block"
                        value={disc} onChange={(e) => setDisc(e.target.value)}
                      />
                    ) : (
                      `${(s.discount_pct / 100).toFixed(1)}%`
                    )}
                  </td>
                  <td className="text-right text-money font-semibold">
                    {editType === s.bet_type ? (
                      <input
                        type="number" step="1" className="input w-24 text-right inline-block"
                        value={pay} onChange={(e) => setPay(e.target.value)}
                      />
                    ) : (
                      `${(s.payout_rate / 100).toFixed(0)}x`
                    )}
                  </td>
                  <td className="text-center">
                    {editType === s.bet_type ? (
                      <div className="flex gap-2 justify-center">
                        <button
                          className="btn-success btn-sm"
                          onClick={() => saveMutation.mutate({ betType: s.bet_type, discountPct: Number(disc), payoutRate: Number(pay) })}
                        >
                          บันทึก
                        </button>
                        <button className="btn-ghost btn-sm" onClick={() => setEditType(null)}>ยกเลิก</button>
                      </div>
                    ) : (
                      <button className="btn-secondary btn-sm" onClick={() => startEdit(s)}>
                        แก้ไข
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
