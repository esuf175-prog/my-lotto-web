import { useQuery } from '@tanstack/react-query';
import api from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { formatBaht, betTypeLabel } from '../lib/utils';

export default function WinnersPage() {
  const { currentRound } = useAppStore();

  const { data: result } = useQuery({
    queryKey: ['result', currentRound?.id],
    queryFn: async () => { try { return (await api.get(`/results/${currentRound!.id}`)).data; } catch { return null; } },
    enabled: !!currentRound,
  });

  const { data: winners = [], isLoading } = useQuery({
    queryKey: ['winners', currentRound?.id],
    queryFn: async () => (await api.get(`/reports/winners/${currentRound!.id}`)).data,
    enabled: !!currentRound,
  });

  if (!currentRound) return <div className="text-center text-[#8b949e] py-20">ไม่มีงวดที่เปิดอยู่</div>;

  const totalPayout = (winners as any[]).reduce((s: number, w: any) => s + w.payout, 0);

  // Group by customer
  const byCustomer: Record<string, any[]> = {};
  for (const w of (winners as any[])) {
    if (!byCustomer[w.customer_name]) byCustomer[w.customer_name] = [];
    byCustomer[w.customer_name].push(w);
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <h1 className="section-title">ตรวจผลบิลที่ถูกรางวัล</h1>

      {!result && (
        <div className="card border-amber-500/20 bg-amber-500/5 text-amber-400 text-sm p-4">
          ⚠️ ยังไม่ได้บันทึกผลรางวัล กรุณาบันทึกผลที่หน้า "บันทึกผลรางวัล" ก่อน
        </div>
      )}

      {result && (
        <div className="card">
          <div className="text-sm font-semibold text-[#8b949e] mb-2">ผลรางวัลงวดนี้</div>
          <div className="flex flex-wrap gap-4">
            <div><span className="text-xs text-[#8b949e]">3 ตัวบน</span><div className="text-2xl font-bold text-violet-400">{result.three_top}</div></div>
            <div><span className="text-xs text-[#8b949e]">2 ตัวบน</span><div className="text-2xl font-bold text-blue-400">{result.two_top}</div></div>
            <div><span className="text-xs text-[#8b949e]">2 ตัวล่าง</span><div className="text-2xl font-bold text-blue-300">{result.two_bottom}</div></div>
            {result.three_tote_1 && <div><span className="text-xs text-[#8b949e]">3โต๊ด</span><div className="text-xl font-bold text-[#e6edf3]">{result.three_tote_1} / {result.three_tote_2}</div></div>}
            {result.three_bottom_1 && <div><span className="text-xs text-[#8b949e]">3ล่าง</span><div className="text-xl font-bold text-[#e6edf3]">{result.three_bottom_1} / {result.three_bottom_2}</div></div>}
          </div>
        </div>
      )}

      {/* Total payout banner */}
      {(winners as any[]).length > 0 && (
        <div className="card border-red-500/30 bg-red-500/5 p-4">
          <div className="text-sm text-[#8b949e] mb-1">ยอดถูกรางวัลรวมทั้งหมด</div>
          <div className="text-3xl font-bold text-red-400 text-money">{formatBaht(totalPayout)} บาท</div>
        </div>
      )}

      {isLoading ? <div className="text-center text-[#8b949e] py-10">กำลังตรวจสอบ...</div> :
      (winners as any[]).length === 0 && result ? (
        <div className="text-center text-emerald-400 py-10">🎉 ไม่มีบิลที่ถูกรางวัลในงวดนี้</div>
      ) : (
        Object.entries(byCustomer).map(([name, bets]) => (
          <div key={name} className="card">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-[#e6edf3]">{name}</h3>
              <div className="text-red-400 font-bold text-money">{formatBaht(bets.reduce((s, b) => s + b.payout, 0))} บาท</div>
            </div>
            <table className="data-table">
              <thead><tr><th>เลข</th><th>ประเภท</th><th>อั้น</th><th className="text-right">เดิมพัน</th><th className="text-right">จ่าย</th></tr></thead>
              <tbody>
                {bets.map((b) => (
                  <tr key={b.id}>
                    <td><span className="num-badge-sm">{b.number}</span></td>
                    <td className="text-xs">{betTypeLabel(b.bet_type)}</td>
                    <td>{b.is_half_pay ? <span className="badge badge-yellow">อั้น</span> : '-'}</td>
                    <td className="text-right text-money">{formatBaht(b.amount)}</td>
                    <td className="text-right text-money text-red-400 font-bold">{formatBaht(b.payout)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))
      )}
    </div>
  );
}
