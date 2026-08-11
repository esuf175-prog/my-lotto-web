import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { formatBaht, betTypeLabel } from '../lib/utils';

export default function SalesPivotPage() {
  const { currentRound } = useAppStore();
  const [tab, setTab] = useState<'two' | 'three' | 'run'>('two');

  const { data: pivotData, isLoading } = useQuery({
    queryKey: ['pivot', currentRound?.id],
    queryFn: async () => (await api.get(`/reports/pivot/${currentRound!.id}`)).data,
    enabled: !!currentRound,
    refetchInterval: 15_000,
  });

  if (!currentRound) return <div className="text-center text-[#8b949e] py-20">ไม่มีงวดที่เปิดอยู่</div>;
  if (isLoading) return <div className="text-center text-[#8b949e] py-20">กำลังโหลด...</div>;

  const bets = pivotData?.bets || [];
  const limits = pivotData?.limits || [];
  const banned = pivotData?.banned || [];

  // Helper to check limit or ban
  const getLimitAndStatus = (betType: string, num: string) => {
    const isBanned = banned.some((b: any) => b.bet_type === betType && b.number === num && b.rule_type === 'banned');
    const isHalf = banned.some((b: any) => b.bet_type === betType && b.number === num && b.rule_type === 'half_pay');
    const specificLimit = limits.find((l: any) => l.bet_type === betType && l.number === num);
    const blanketLimit = limits.find((l: any) => l.bet_type === betType && l.number === null);
    const limitAmount = specificLimit ? specificLimit.limit_amount : (blanketLimit ? blanketLimit.limit_amount : null);

    return { isBanned, isHalf, limitAmount };
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <h1 className="section-title">รายละเอียดการขาย (Pivot ตามตัวเลข)</h1>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[#21262d] pb-px">
        {[
          { id: 'two', label: 'เลข 2 ตัว' },
          { id: 'three', label: 'เลข 3 ตัว' },
          { id: 'run', label: 'เลขวิ่ง' },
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

      {tab === 'two' && (
        <div className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            {/* 2 ตัวบน */}
            <div className="card">
              <h3 className="font-semibold text-blue-400 mb-3">2 ตัวบน (00-99)</h3>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 max-h-[500px] overflow-y-auto pr-1 scrollbar-thin">
                {Array.from({ length: 100 }, (_, i) => {
                  const num = i.toString().padStart(2, '0');
                  const bet = bets.find((b: any) => b.bet_type === 'two_top' && b.number === num);
                  const total = bet ? bet.total : 0;
                  const { isBanned, isHalf, limitAmount } = getLimitAndStatus('two_top', num);

                  let bgClass = 'bg-[#161b22] border-[#30363d] text-[#8b949e]';
                  if (total > 0) bgClass = 'bg-blue-600/10 border-blue-500/30 text-[#e6edf3]';
                  if (isBanned) bgClass = 'bg-red-950/40 border-red-500/20 text-red-400 opacity-60';
                  else if (isHalf) bgClass = 'bg-amber-950/40 border-amber-500/20 text-amber-400';
                  else if (limitAmount !== null && total >= limitAmount) bgClass = 'bg-red-600/20 border-red-500/40 text-red-300';
                  else if (limitAmount !== null && total >= limitAmount * 0.8) bgClass = 'bg-amber-600/10 border-amber-500/30 text-amber-300';

                  return (
                    <div
                      key={num}
                      className={`flex flex-col items-center justify-center p-1.5 rounded-lg border text-center ${bgClass}`}
                      title={limitAmount !== null ? `ยอดขาย: ${formatBaht(total)} / วงเงิน: ${formatBaht(limitAmount)}` : `ยอดขาย: ${formatBaht(total)}`}
                    >
                      <span className="text-sm font-bold">{num}</span>
                      <span className="text-[10px] font-mono mt-0.5 truncate max-w-full">
                        {isBanned ? 'ไม่รับ' : isHalf ? 'ครึ่ง' : total > 0 ? (total / 100).toFixed(0) : '-'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 2 ตัวล่าง */}
            <div className="card">
              <h3 className="font-semibold text-blue-300 mb-3">2 ตัวล่าง (00-99)</h3>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 max-h-[500px] overflow-y-auto pr-1 scrollbar-thin">
                {Array.from({ length: 100 }, (_, i) => {
                  const num = i.toString().padStart(2, '0');
                  const bet = bets.find((b: any) => b.bet_type === 'two_bottom' && b.number === num);
                  const total = bet ? bet.total : 0;
                  const { isBanned, isHalf, limitAmount } = getLimitAndStatus('two_bottom', num);

                  let bgClass = 'bg-[#161b22] border-[#30363d] text-[#8b949e]';
                  if (total > 0) bgClass = 'bg-blue-500/10 border-blue-400/30 text-[#e6edf3]';
                  if (isBanned) bgClass = 'bg-red-950/40 border-red-500/20 text-red-400 opacity-60';
                  else if (isHalf) bgClass = 'bg-amber-950/40 border-amber-500/20 text-amber-400';
                  else if (limitAmount !== null && total >= limitAmount) bgClass = 'bg-red-600/20 border-red-500/40 text-red-300';
                  else if (limitAmount !== null && total >= limitAmount * 0.8) bgClass = 'bg-amber-600/10 border-amber-500/30 text-amber-300';

                  return (
                    <div
                      key={num}
                      className={`flex flex-col items-center justify-center p-1.5 rounded-lg border text-center ${bgClass}`}
                      title={limitAmount !== null ? `ยอดขาย: ${formatBaht(total)} / วงเงิน: ${formatBaht(limitAmount)}` : `ยอดขาย: ${formatBaht(total)}`}
                    >
                      <span className="text-sm font-bold">{num}</span>
                      <span className="text-[10px] font-mono mt-0.5 truncate max-w-full">
                        {isBanned ? 'ไม่รับ' : isHalf ? 'ครึ่ง' : total > 0 ? (total / 100).toFixed(0) : '-'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'three' && (
        <div className="card max-w-3xl">
          <h3 className="font-semibold text-violet-400 mb-3">ยอดซื้อเลข 3 ตัว</h3>
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>เลข</th>
                  <th>ประเภท</th>
                  <th className="text-right">ยอดรวมที่ขายได้</th>
                  <th>สถานะ</th>
                </tr>
              </thead>
              <tbody>
                {bets
                  .filter((b: any) => ['three_straight', 'three_tote', 'three_bottom'].includes(b.bet_type))
                  .map((b: any, index: number) => {
                    const { isBanned, isHalf, limitAmount } = getLimitAndStatus(b.bet_type, b.number);
                    return (
                      <tr key={index}>
                        <td><span className="num-badge-sm">{b.number}</span></td>
                        <td>{betTypeLabel(b.bet_type)}</td>
                        <td className="text-right text-money font-semibold">{formatBaht(b.total)}</td>
                        <td>
                          {isBanned && <span className="badge badge-red">ไม่รับ</span>}
                          {isHalf && <span className="badge badge-yellow">อั้น</span>}
                          {limitAmount !== null && b.total >= limitAmount && <span className="badge badge-red">เต็ม</span>}
                          {!isBanned && !isHalf && (!limitAmount || b.total < limitAmount) && <span className="badge badge-green">ปกติ</span>}
                        </td>
                      </tr>
                    );
                  })}
                {bets.filter((b: any) => ['three_straight', 'three_tote', 'three_bottom'].includes(b.bet_type)).length === 0 && (
                  <tr>
                    <td colSpan={4} className="text-center py-6 text-[#8b949e]">ยังไม่มีใครซื้อเลข 3 ตัว</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'run' && (
        <div className="card max-w-2xl">
          <h3 className="font-semibold text-orange-400 mb-3">ยอดซื้อเลขวิ่ง (0-9)</h3>
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>เลขวิ่ง</th>
                  <th>วิ่งบน</th>
                  <th>วิ่งล่าง</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 10 }, (_, i) => {
                  const num = i.toString();
                  const topBet = bets.find((b: any) => b.bet_type === 'run_top' && b.number === num);
                  const bottomBet = bets.find((b: any) => b.bet_type === 'run_bottom' && b.number === num);
                  return (
                    <tr key={num}>
                      <td className="font-bold text-center text-lg">{num}</td>
                      <td className="text-money">{topBet ? formatBaht(topBet.total) : '0.00'}</td>
                      <td className="text-money">{bottomBet ? formatBaht(bottomBet.total) : '0.00'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
