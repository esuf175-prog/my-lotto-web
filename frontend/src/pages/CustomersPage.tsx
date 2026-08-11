import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../api/client';
import { useToast } from '../components/Toast';
import ConfirmDialog from '../components/ConfirmDialog';

const DEFAULT_RATES = {
  disc_run: 0, disc_two: 0, disc_three_straight: 0, disc_three_tote: 0, disc_three_bottom: 0,
  pay_run_top: 80, pay_run_bottom: 70, pay_two_top: 70, pay_two_bottom: 60,
  pay_three_straight: 500, pay_three_tote: 100, pay_three_bottom: 100,
};

const FIELD_LABELS: Record<string, string> = {
  disc_run: '% วิ่ง', disc_two: '% 2ตัว', disc_three_straight: '% 3ตรง', disc_three_tote: '% 3โต๊ด', disc_three_bottom: '% 3ล่าง',
  pay_run_top: 'จ่ายวิ่งบน', pay_run_bottom: 'จ่ายวิ่งล่าง', pay_two_top: 'จ่าย2บน', pay_two_bottom: 'จ่าย2ล่าง',
  pay_three_straight: 'จ่าย3ตรง', pay_three_tote: 'จ่าย3โต๊ด', pay_three_bottom: 'จ่าย3ล่าง',
};

export default function CustomersPage() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [editCustomer, setEditCustomer] = useState<any>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<any>({ name: '', ...DEFAULT_RATES });
  
  // State สำหรับควบคุม Confirm Dialog
  const [confirmToggleActive, setConfirmToggleActive] = useState<any>(null);
  const [confirmHardDelete, setConfirmHardDelete] = useState<any>(null);

  const { data: customers = [], isLoading } = useQuery({
    queryKey: ['customers-all'],
    queryFn: async () => (await api.get('/customers/all')).data,
  });

  // 1. บันทึก / แก้ไขข้อมูลลูกค้า
  const saveMutation = useMutation({
    mutationFn: (data: any) => editCustomer
      ? api.put(`/customers/${editCustomer.id}`, data)
      : api.post('/customers', data),
    onSuccess: () => {
      toast(editCustomer ? 'อัปเดตเรียบร้อย' : 'เพิ่มลูกค้าเรียบร้อย', 'success');
      qc.invalidateQueries({ queryKey: ['customers'] });
      qc.invalidateQueries({ queryKey: ['customers-all'] });
      setShowForm(false); 
      setEditCustomer(null); 
      setForm({ name: '', ...DEFAULT_RATES });
    },
    onError: (e: any) => toast(e.response?.data?.error || 'บันทึกไม่สำเร็จ', 'error'),
  });

  // สลับสถานะ ปิด/เปิด การใช้งาน (ส่งไปทั้ง 1/0 และ true/false)
  const toggleActiveMutation = useMutation({
    mutationFn: (customer: any) => {
      // เช็คว่าสถานะปัจจุบันเปิดอยู่หรือไม่ (รองรับทั้ง boolean true และ int 1)
      const isCurrentlyActive = customer.active === true || customer.active === 1;
      const nextActiveState = !isCurrentlyActive;

      const payload = {
        name: customer.name,
        disc_run: customer.disc_run,
        disc_two: customer.disc_two,
        disc_three_straight: customer.disc_three_straight,
        disc_three_tote: customer.disc_three_tote,
        disc_three_bottom: customer.disc_three_bottom,
        pay_run_top: customer.pay_run_top,
        pay_run_bottom: customer.pay_run_bottom,
        pay_two_top: customer.pay_two_top,
        pay_two_bottom: customer.pay_two_bottom,
        pay_three_straight: customer.pay_three_straight,
        pay_three_tote: customer.pay_three_tote,
        pay_three_bottom: customer.pay_three_bottom,
        // ⚡ ส่งทั้งแบบ Integer (1/0) และ Boolean (true/false) เพื่อรองรับ Backend ทุกแบบ
        active: nextActiveState ? 1 : 0, 
        is_active: nextActiveState ? 1 : 0,
        status: nextActiveState ? 'active' : 'inactive',
      };

      return api.put(`/customers/${customer.id}`, payload);
    },
    onSuccess: async (_, customer) => {
      const isCurrentlyActive = customer.active === true || customer.active === 1;
      toast(!isCurrentlyActive ? 'เปิดการใช้งานเรียบร้อย' : 'ปิดการใช้งานลูกค้าเรียบร้อย', 'success');

      // รีเฟรชดึงข้อมูลใหม่ทันที
      await qc.invalidateQueries({ queryKey: ['customers-all'] });
      await qc.invalidateQueries({ queryKey: ['customers'] });
      
      setConfirmToggleActive(null);
    },
    onError: (e: any) => toast(e.response?.data?.error || 'ทำรายการไม่สำเร็จ', 'error'),
  });

  // 3. ลบข้อมูลถาวร (พร้อมอัปเดต UI ทันที)
  const hardDeleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/customers/${id}`),
    onSuccess: (_, deletedId) => { 
      toast('ลบข้อมูลลูกค้าเรียบร้อย', 'success'); 
      
      // กรองไอดีที่ถูกลบออกจาก Cache ของ React Query ทันที เพื่อให้ UI อัปเดตทันใจ
      qc.setQueryData(['customers-all'], (oldData: any[] | undefined) => 
        oldData ? oldData.filter((c) => c.id !== deletedId) : []
      );

      qc.invalidateQueries({ queryKey: ['customers'] });
      qc.invalidateQueries({ queryKey: ['customers-all'] }); 
      setConfirmHardDelete(null); 
    },
    onError: (e: any) => toast(e.response?.data?.error || 'ไม่สามารถลบได้ (อาจมีประวัติการแทง)', 'error'),
  });

  const openEdit = (c: any) => {
    setEditCustomer(c);
    setForm({
      name: c.name,
      disc_run: c.disc_run / 100, disc_two: c.disc_two / 100,
      disc_three_straight: c.disc_three_straight / 100, disc_three_tote: c.disc_three_tote / 100, disc_three_bottom: c.disc_three_bottom / 100,
      pay_run_top: c.pay_run_top / 100, pay_run_bottom: c.pay_run_bottom / 100,
      pay_two_top: c.pay_two_top / 100, pay_two_bottom: c.pay_two_bottom / 100,
      pay_three_straight: c.pay_three_straight / 100, pay_three_tote: c.pay_three_tote / 100, pay_three_bottom: c.pay_three_bottom / 100,
    });
    setShowForm(true);
  };

  const handleSubmit = () => {
    if (!form.name) { toast('กรุณาระบุชื่อลูกค้า', 'warning'); return; }
    const payload = {
      name: form.name,
      disc_run: Math.round(form.disc_run * 100), disc_two: Math.round(form.disc_two * 100),
      disc_three_straight: Math.round(form.disc_three_straight * 100), disc_three_tote: Math.round(form.disc_three_tote * 100), disc_three_bottom: Math.round(form.disc_three_bottom * 100),
      pay_run_top: Math.round(form.pay_run_top * 100), pay_run_bottom: Math.round(form.pay_run_bottom * 100),
      pay_two_top: Math.round(form.pay_two_top * 100), pay_two_bottom: Math.round(form.pay_two_bottom * 100),
      pay_three_straight: Math.round(form.pay_three_straight * 100), pay_three_tote: Math.round(form.pay_three_tote * 100), pay_three_bottom: Math.round(form.pay_three_bottom * 100),
    };
    saveMutation.mutate(payload);
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex items-center gap-3">
        <h1 className="section-title mb-0">ข้อมูลลูกค้า</h1>
        <button 
          className="ml-auto btn-primary" 
          onClick={() => { setEditCustomer(null); setForm({ name: '', ...DEFAULT_RATES }); setShowForm(true); }}
        >
          + เพิ่มลูกค้า
        </button>
      </div>

      {showForm && (
        <div className="card">
          <h2 className="font-semibold text-[#e6edf3] mb-4">{editCustomer ? 'แก้ไขลูกค้า' : 'เพิ่มลูกค้าใหม่'}</h2>
          <div className="grid gap-4">
            <div>
              <label className="label">ชื่อลูกค้า/สาย</label>
              <input className="input" placeholder="ชื่อ" value={form.name} onChange={(e) => setForm((f: any) => ({ ...f, name: e.target.value }))} />
            </div>
            <div>
              <div className="text-xs font-semibold text-violet-400 mb-2">% ส่วนลด (หัก)</div>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {['disc_run','disc_two','disc_three_straight','disc_three_tote','disc_three_bottom'].map(k => (
                  <div key={k}>
                    <label className="label">{FIELD_LABELS[k]}</label>
                    <input type="number" step="0.01" className="input" value={form[k]} onChange={(e) => setForm((f: any) => ({ ...f, [k]: Number(e.target.value) }))} />
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="text-xs font-semibold text-blue-400 mb-2">อัตราจ่าย (x เท่า)</div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {['pay_run_top','pay_run_bottom','pay_two_top','pay_two_bottom','pay_three_straight','pay_three_tote','pay_three_bottom'].map(k => (
                  <div key={k}>
                    <label className="label">{FIELD_LABELS[k]}</label>
                    <input type="number" step="1" className="input" value={form[k]} onChange={(e) => setForm((f: any) => ({ ...f, [k]: Number(e.target.value) }))} />
                  </div>
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <button className="btn-primary" disabled={saveMutation.isPending} onClick={handleSubmit}>บันทึก</button>
              <button className="btn-secondary" onClick={() => setShowForm(false)}>ยกเลิก</button>
            </div>
          </div>
        </div>
      )}

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr><th>ชื่อ</th><th>%วิ่ง</th><th>%2ตัว</th><th>%3ตรง</th><th>จ่าย2บน</th><th>จ่าย3ตรง</th><th>สถานะ</th><th>จัดการ</th></tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={8} className="text-center py-6 text-[#8b949e]">กำลังโหลด...</td></tr>
            ) : (
              (customers as any[]).map((c: any) => (
                <tr key={c.id} className={!c.active ? 'opacity-40' : ''}>
                  <td className="font-medium">{c.name}</td>
                  <td>{(c.disc_run/100).toFixed(1)}%</td>
                  <td>{(c.disc_two/100).toFixed(1)}%</td>
                  <td>{(c.disc_three_straight/100).toFixed(1)}%</td>
                  <td>{(c.pay_two_top/100).toFixed(0)}x</td>
                  <td>{(c.pay_three_straight/100).toFixed(0)}x</td>
                  <td>{c.active ? <span className="badge badge-green">ใช้งาน</span> : <span className="badge badge-gray">ปิด</span>}</td>
                  <td>
                    <div className="flex gap-1.5">
                      <button className="btn-secondary btn-sm" onClick={() => openEdit(c)}>แก้ไข</button>

                      {/* ปุ่ม เปิด / ปิด การใช้งาน */}
                      {c.active ? (
                        <button 
                          className="btn-ghost btn-sm text-amber-400 hover:bg-amber-500/10" 
                          onClick={() => setConfirmToggleActive(c)}
                        >
                          ปิดใช้งาน
                        </button>
                      ) : (
                        <button 
                          className="btn-ghost btn-sm text-emerald-400 hover:bg-emerald-500/10" 
                          onClick={() => toggleActiveMutation.mutate(c)}
                        >
                          เปิดใช้งาน
                        </button>
                      )}

                      {/* ปุ่ม ลบถาวร */}
                      <button className="btn-danger btn-sm" onClick={() => setConfirmHardDelete(c)}>ลบ</button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Dialog ยืนยันการปิดใช้งาน */}
      <ConfirmDialog
        open={!!confirmToggleActive}
        title="ปิดการใช้งานลูกค้า"
        message={`ต้องการปิดการใช้งานลูกค้า "${confirmToggleActive?.name}" ใช่หรือไม่? (ซ่อนชื่อจากหน้าขาย)`}
        confirmLabel="ปิดใช้งาน" 
        onConfirm={() => confirmToggleActive && toggleActiveMutation.mutate(confirmToggleActive)}
        onCancel={() => setConfirmToggleActive(null)}
      />

      {/* Dialog ยืนยันการลบถาวร */}
      <ConfirmDialog
        open={!!confirmHardDelete}
        title="ยืนยันการลบลูกค้า"
        message={`คุณต้องการลบลูกค้า "${confirmHardDelete?.name}" ใช่หรือไม่?`}
        confirmLabel="ลบ" danger
        onConfirm={() => confirmHardDelete && hardDeleteMutation.mutate(confirmHardDelete.id)}
        onCancel={() => setConfirmHardDelete(null)}
      />
    </div>
  );
}