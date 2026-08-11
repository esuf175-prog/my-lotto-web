import { useQuery } from '@tanstack/react-query';
import api from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { formatBaht, betTypeLabel } from '../lib/utils';
import { useToast } from '../components/Toast';

export default function CutoffPage() {
  const { currentRound } = useAppStore();
  const { toast } = useToast();

  const { data: cutoffs = [], isLoading } = useQuery({
    queryKey: ['cutoff', currentRound?.id],
    queryFn: async () => (await api.get(`/upline/cutoff/${currentRound!.id}`)).data,
    enabled: !!currentRound,
  });

  if (!currentRound) return <div className="text-center text-[#8b949e] py-20">ไม่มีงวดที่เปิดอยู่</div>;

  const totalCut = cutoffs.reduce((sum: number, c: any) => sum + c.cutAmount, 0);

  const handleCopyText = () => {
    if (cutoffs.length === 0) return;
    let text = `📋 รายการตัดส่งงวดวันที่ ${currentRound.round_date}\n`;
    text += `==================================\n`;
    cutoffs.forEach((c: any) => {
      const type = betTypeLabel(c.betType);
      const num = c.number || 'ทุกเลข';
      text += `- ${type} [${num}]: ส่ง ${c.cutAmount / 100} บาท (รับส่วนลด ${c.uplineDiscountPct}%, อัตราจ่าย ${c.uplinePayoutRate}x)\n`;
    });
    text += `==================================\n`;
    text += `รวมตัดส่งทั้งหมด: ${totalCut / 100} บาท`;

    navigator.clipboard.writeText(text);
    toast('📋 คัดลอกข้อความสรุปตัดส่งเรียบร้อย', 'success');
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="section-title mb-1">สรุปยอดตัดเก็บ ตัดจ่าย (Cut-off Summary)</h1>
          <p className="text-sm text-[#8b949e]">
            คำนวณเลขที่มียอดซื้อเกินวงเงิน เพื่อส่งต่อเจ้ามือสายบน (upline) ป้องกันความเสี่ยงของตนเอง
          </p>
        </div>
        <button
          className="btn-primary"
          disabled={cutoffs.length === 0}
          onClick={handleCopyText}
        >
          📋 คัดลอกสรุปข้อความ
        </button>
      </div>

      {cutoffs.length > 0 && (
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="card border-amber-500/20 bg-amber-500/5">
            <div className="text-sm text-[#8b949e] mb-1">ยอดตัดส่ง upline รวม</div>
            <div className="text-3xl font-bold text-amber-400 text-money">{formatBaht(totalCut)} บาท</div>
          </div>
          <div className="card">
            <div className="text-sm text-[#8b949e] mb-1">จำนวนตัวเลขที่ตัดส่ง</div>
            <div className="text-3xl font-bold text-[#e6edf3]">{cutoffs.length} รายการ</div>
          </div>
        </div>
      )}

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>ประเภท</th>
              <th>ตัวเลข</th>
              <th className="text-right">วงเงินที่ตั้งไว้</th>
              <th className="text-right">ยอดรับซื้อจริง</th>
              <th className="text-right">ส่วนที่ล้น (ตัดส่ง)</th>
              <th className="text-right">ยอดส่งสุทธิ (หลังหัก % upline)</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={6} className="text-center py-8 text-[#8b949e]">กำลังคำนวณ...</td></tr>
            ) : cutoffs.length === 0 ? (
              <tr><td colSpan={6} className="text-center py-8 text-emerald-400">✅ ไม่มีตัวเลขใดที่มียอดขายเกินวงเงินรับในงวดนี้</td></tr>
            ) : (
              cutoffs.map((c: any, i: number) => (
                <tr key={i}>
                  <td>{betTypeLabel(c.betType)}</td>
                  <td><span className="num-badge-sm">{c.number || 'ทุกเลข'}</span></td>
                  <td className="text-right text-money">{formatBaht(c.limitAmount)}</td>
                  <td className="text-right text-money">{formatBaht(c.soldAmount)}</td>
                  <td className="text-right text-money text-amber-400 font-bold">{formatBaht(c.cutAmount)}</td>
                  <td className="text-right text-money font-semibold">{formatBaht(c.netReceive)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
