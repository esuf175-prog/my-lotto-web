import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../api/client';
import { formatThaiDate } from '../lib/utils';
import { useToast } from '../components/Toast';
import ConfirmDialog from '../components/ConfirmDialog';

export default function RoundsPage() {
  const { toast } = useToast();
  const qc = useQueryClient();

  const [roundDate, setRoundDate] = useState('');
  const [confirmCloseId, setConfirmCloseId] = useState<string | null>(null);
  const [confirmReopenId, setConfirmReopenId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const { data: rounds = [], isLoading } = useQuery({
    queryKey: ['rounds'],
    queryFn: async () => (await api.get('/rounds')).data,
  });

  const createMutation = useMutation({
    mutationFn: (date: string) => api.post('/rounds', { roundDate: date }),
    onSuccess: () => {
      toast('เปิดงวดใหม่สำเร็จ', 'success');
      qc.invalidateQueries({ queryKey: ['rounds'] });
      qc.invalidateQueries({ queryKey: ['current-round'] });
      setRoundDate('');
    },
    onError: (e: any) => toast(e.response?.data?.error || 'เปิดงวดไม่สำเร็จ', 'error'),
  });

  const closeMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/rounds/${id}/close`),
    onSuccess: () => {
      toast('ปิดงวดเรียบร้อย', 'success');
      qc.invalidateQueries({ queryKey: ['rounds'] });
      qc.invalidateQueries({ queryKey: ['current-round'] });
      setConfirmCloseId(null);
    },
    onError: (e: any) => toast(e.response?.data?.error || 'ปิดงวดไม่สำเร็จ', 'error'),
  });

  const reopenMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/rounds/${id}/reopen`),
    onSuccess: () => {
      toast('เปิดงวดอีกครั้งเรียบร้อย', 'success');
      qc.invalidateQueries({ queryKey: ['rounds'] });
      qc.invalidateQueries({ queryKey: ['current-round'] });
      setConfirmReopenId(null);
    },
    onError: (e: any) => toast(e.response?.data?.error || 'เปิดงวดไม่สำเร็จ', 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/rounds/${id}`),
    onSuccess: () => {
      toast('ลบงวดเรียบร้อยแล้ว', 'success');
      qc.invalidateQueries({ queryKey: ['rounds'] });
      qc.invalidateQueries({ queryKey: ['current-round'] });
      setConfirmDeleteId(null);
    },
    onError: (e: any) => toast(e.response?.data?.error || 'ลบงวดไม่สำเร็จ', 'error'),
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roundDate) return;
    createMutation.mutate(roundDate);
  };

  return (
    <div className="max-w-4xl space-y-4 animate-fade-in">
      <h1 className="section-title">จัดการงวดหวย (Lotto Rounds)</h1>

      {/* Form เปิดงวด */}
      <div className="card">
        <h2 className="font-semibold text-[#e6edf3] mb-3">เปิดงวดใหม่</h2>
        <form onSubmit={handleCreate} className="flex gap-3 items-end">
          <div className="flex-1">
            <label className="label">วันที่ออกรางวัล</label>
            <input
              type="date"
              className="input"
              value={roundDate}
              onChange={(e) => setRoundDate(e.target.value)}
              required
            />
          </div>
          <button
            type="submit"
            className="btn-primary"
            disabled={createMutation.isPending || !roundDate}
          >
            เปิดงวด
          </button>
        </form>
      </div>

      {/* ตารางแสดงรายการงวด */}
      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>วันที่งวด</th>
              <th>สถานะ</th>
              <th>ผู้สร้าง</th>
              <th>วันที่เปิดงวด</th>
              <th className="text-center">การจัดการ</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={5} className="text-center py-6 text-[#8b949e]">กำลังโหลด...</td></tr>
            ) : (
              rounds.map((r: any) => (
                <tr key={r.id}>
                  <td className="font-semibold">{formatThaiDate(r.round_date)}</td>
                  <td>
                    {r.status === 'open' ? (
                      <span className="badge badge-green">กำลังเปิดรับแทง</span>
                    ) : (
                      <span className="badge badge-red">ปิดงวดแล้ว</span>
                    )}
                  </td>
                  <td className="text-xs text-[#8b949e]">{r.created_by}</td>
                  <td className="text-xs text-[#8b949e]">
                    {new Date(r.created_at).toLocaleDateString('th-TH')}
                  </td>
                  <td className="text-center">
                    <div className="flex items-center justify-center gap-2">
                      {r.status === 'open' ? (
                        <button
                          className="btn-danger btn-sm"
                          onClick={() => setConfirmCloseId(r.id)}
                        >
                          🔒 ปิดรับแทง
                        </button>
                      ) : (
                        <button
                          className="btn btn-sm bg-violet-600/20 hover:bg-violet-600/40 text-violet-400 border border-violet-600/30"
                          onClick={() => setConfirmReopenId(r.id)}
                        >
                          🔓 เปิดงวดอีกครั้ง
                        </button>
                      )}

                      <button
                        className="btn-sm bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 transition-colors"
                        onClick={() => setConfirmDeleteId(r.id)}
                        title="ลบงวดนี้"
                      >
                        🗑️ ลบ
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Dialog Confirm ปิดงวด */}
      <ConfirmDialog
        open={!!confirmCloseId}
        title="ยืนยันการปิดงวด"
        message="เมื่อปิดงวดแล้ว สมาชิกทั่วไปจะไม่สามารถกรอกเลขหรือบันทึกบิลเพิ่มเติมได้ (Admin เท่านั้นที่จะเปิดได้อีกครั้ง)"
        confirmLabel="ยืนยันปิด"
        danger
        onConfirm={() => confirmCloseId && closeMutation.mutate(confirmCloseId)}
        onCancel={() => setConfirmCloseId(null)}
      />

      {/* Dialog Confirm เปิดงวดอีกครั้ง */}
      <ConfirmDialog
        open={!!confirmReopenId}
        title="เปิดงวดอีกครั้ง"
        message="ยืนยันที่จะเปิดงวดนี้ให้รับบิลหรือแก้ไขข้อมูลได้อีกครั้งใช่หรือไม่?"
        confirmLabel="ยืนยันเปิด"
        onConfirm={() => confirmReopenId && reopenMutation.mutate(confirmReopenId)}
        onCancel={() => setConfirmReopenId(null)}
      />

      {/* Dialog Confirm ลบงวด */}
      <ConfirmDialog
        open={!!confirmDeleteId}
        title="⚠️ ยืนยันการลบงวด"
        message="คุณแน่ใจหรือไม่ว่าต้องการลบงวดนี้? การลบงวดจะส่งผลให้บิลและรายการแทงทั้งหมดในงวดนี้ถูกลบไปด้วย และไม่สามารถกู้คืนได้!"
        confirmLabel="ลบข้อมูล"
        danger
        onConfirm={() => confirmDeleteId && deleteMutation.mutate(confirmDeleteId)}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}