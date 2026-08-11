import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { useToast } from '../components/Toast';
import ConfirmDialog from '../components/ConfirmDialog';

export default function ResultsPage() {
  const { currentRound } = useAppStore();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [form, setForm] = useState({
    threeTop: '',
    threeTote1: '',
    threeTote2: '',
    threeBottom1: '',
    threeBottom2: '',
    twoBottom: '',
  });
  const [confirmUpdate, setConfirmUpdate] = useState(false);

  // ── Refs สำหรับควบคุม Auto Focus ──────────────────────────────────────────
  const inputRefs = useRef<{ [key: string]: HTMLInputElement | null }>({});

  const focusNext = (currentField: string) => {
    const sequence = ['threeTop', 'threeTote1', 'threeTote2', 'threeBottom1', 'threeBottom2', 'twoBottom'];
    const idx = sequence.indexOf(currentField);
    if (idx !== -1 && idx < sequence.length - 1) {
      const nextField = sequence[idx + 1];
      inputRefs.current[nextField]?.focus();
    }
  };

  const { data: existing, refetch } = useQuery({
    queryKey: ['result', currentRound?.id],
    queryFn: async () => { try { return (await api.get(`/results/${currentRound!.id}`)).data; } catch { return null; } },
    enabled: !!currentRound,
  });

  useEffect(() => {
    if (existing) {
      setForm({
        threeTop: existing.three_top || '',
        threeTote1: existing.three_tote_1 || '',
        threeTote2: existing.three_tote_2 || '',
        threeBottom1: existing.three_bottom_1 || '',
        threeBottom2: existing.three_bottom_2 || '',
        twoBottom: existing.two_bottom || '',
      });
    }
  }, [existing]);

  const twoTopDerived = form.threeTop.length === 3 ? form.threeTop.slice(1) : '--';

  const handleChange = (field: keyof typeof form, val: string, maxLen: number) => {
    const clean = val.replace(/\D/g, '').slice(0, maxLen);
    setForm(f => ({ ...f, [field]: clean }));

    // ⚡ พิมพ์ครบตามจำนวนเลข ให้ย้าย Cursor ไปช่องถัดไปทันที
    if (clean.length === maxLen) {
      focusNext(field);
    }
  };

  const saveMutation = useMutation({
    mutationFn: (isUpdate: boolean) => {
      const payload = {
        roundId: currentRound!.id,
        threeTop: form.threeTop,
        threeTote1: form.threeTote1,
        threeTote2: form.threeTote2,
        threeBottom1: form.threeBottom1,
        threeBottom2: form.threeBottom2,
        twoTop: twoTopDerived,
        twoBottom: form.twoBottom,
      };
      return isUpdate
        ? api.put(`/results/${currentRound!.id}`, payload)
        : api.post('/results', payload);
    },
    onSuccess: async (_, isUpdate) => {
      toast(isUpdate ? 'อัปเดตผลรางวัลเรียบร้อย' : 'บันทึกผลรางวัลเรียบร้อย', 'success');
      await qc.invalidateQueries({ queryKey: ['result', currentRound?.id] });
      await qc.invalidateQueries({ queryKey: ['winners'] });
      refetch();
      setConfirmUpdate(false);
    },
    onError: (e: any) => toast(e.response?.data?.error || 'บันทึกไม่สำเร็จ', 'error'),
  });

  const isValid = form.threeTop.length === 3 && form.twoBottom.length === 2;

  if (!currentRound) return <div className="text-center text-[#8b949e] py-20">ไม่มีงวดที่เปิดอยู่</div>;

  return (
    <div className="max-w-lg space-y-4 animate-fade-in">
      <h1 className="section-title">บันทึกผลออกรางวัล</h1>

      {existing && (
        <div className="badge badge-yellow w-fit">⚠️ มีผลรางวัลอยู่แล้ว — การบันทึกจะเป็นการอัปเดต</div>
      )}

      <div className="card space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">3 ตัวบน</label>
            <input
              ref={el => inputRefs.current['threeTop'] = el}
              type="tel"
              inputMode="numeric"
              maxLength={3}
              className="input text-center text-3xl font-bold tracking-widest"
              placeholder="___"
              value={form.threeTop}
              onChange={(e) => handleChange('threeTop', e.target.value, 3)}
            />
          </div>
          <div>
            <label className="label">2 ตัวบน (ตัดจาก 3 ตัวบน)</label>
            <div className="input text-center text-3xl font-bold tracking-widest text-violet-400 bg-violet-600/10 border-violet-500/20">
              {twoTopDerived}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <RenderField label="3 ตัวโต๊ด (1)" field="threeTote1" maxLen={3} form={form} onChange={handleChange} inputRefs={inputRefs} />
          <RenderField label="3 ตัวโต๊ด (2)" field="threeTote2" maxLen={3} form={form} onChange={handleChange} inputRefs={inputRefs} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <RenderField label="3 ตัวล่าง (1)" field="threeBottom1" maxLen={3} form={form} onChange={handleChange} inputRefs={inputRefs} />
          <RenderField label="3 ตัวล่าง (2)" field="threeBottom2" maxLen={3} form={form} onChange={handleChange} inputRefs={inputRefs} />
        </div>
        <RenderField label="2 ตัวล่าง" field="twoBottom" maxLen={2} form={form} onChange={handleChange} inputRefs={inputRefs} />

        {existing ? (
          <button
            className="btn btn-lg w-full justify-center bg-amber-600/20 hover:bg-amber-600/40 text-amber-400 border border-amber-500/30"
            disabled={!isValid || saveMutation.isPending}
            onClick={() => setConfirmUpdate(true)}
          >
            {saveMutation.isPending ? 'กำลังอัปเดต...' : '🔄 อัปเดตผลรางวัล'}
          </button>
        ) : (
          <button
            className="btn-primary btn-lg w-full justify-center"
            disabled={!isValid || saveMutation.isPending}
            onClick={() => saveMutation.mutate(false)}
          >
            {saveMutation.isPending ? 'กำลังบันทึก...' : '🏆 บันทึกผลรางวัล'}
          </button>
        )}
      </div>

      <ConfirmDialog
        open={confirmUpdate}
        title="ยืนยันการอัปเดตผลรางวัล"
        message="การอัปเดตผลรางวัลจะกระทบการตรวจถูกรางวัลทั้งหมด ยืนยันหรือไม่?"
        confirmLabel="ยืนยัน"
        danger
        onConfirm={() => saveMutation.mutate(true)}
        onCancel={() => setConfirmUpdate(false)}
      />
    </div>
  );
}

// ── ประกาศ Field นอก Component หลักป้องกัน Cursor หลุด (Re-render Issue) ───────
function RenderField({
  label, field, maxLen, form, onChange, inputRefs,
}: {
  label: string;
  field: keyof typeof form;
  maxLen: number;
  form: any;
  onChange: (field: any, val: string, maxLen: number) => void;
  inputRefs: any;
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <input
        ref={el => inputRefs.current[field] = el}
        type="tel"
        inputMode="numeric"
        maxLength={maxLen}
        className="input text-center text-2xl font-bold tracking-widest"
        placeholder={'_'.repeat(maxLen)}
        value={form[field]}
        onChange={(e) => onChange(field, e.target.value, maxLen)}
      />
    </div>
  );
}