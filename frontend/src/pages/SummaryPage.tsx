import { useQuery } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import api from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { formatBaht, formatNet } from '../lib/utils';

const GROUPS = [
  { key: 'two', label: '2 ตัว', color: '#60a5fa' },
  { key: 'three', label: '3 ตัว', color: '#a78bfa' },
  { key: 'run', label: 'วิ่ง', color: '#fb923c' },
  { key: 'all', label: 'รวม', color: '#34d399' },
];

export default function SummaryPage() {
  const { currentRound } = useAppStore();

  const { data: summary, isLoading } = useQuery({
    queryKey: ['round-summary', currentRound?.id],
    queryFn: async () => (await api.get(`/reports/summary/${currentRound!.id}`)).data,
    enabled: !!currentRound,
    refetchInterval: 60_000,
  });

  if (!currentRound) return <div className="text-center text-[#8b949e] py-20">ไม่มีงวดที่เปิดอยู่</div>;
  if (isLoading) return <div className="text-center text-[#8b949e] py-20">กำลังโหลด...</div>;

  const chartData = GROUPS.filter(g => g.key !== 'all').map((g) => ({
    name: g.label,
    ยอดขาย: (summary?.[g.key]?.total ?? 0) / 100,
    หลังหักส่วนลด: (summary?.[g.key]?.afterDiscount ?? 0) / 100,
    ถูกรางวัล: (summary?.[g.key]?.payout ?? 0) / 100,
    color: g.color,
  }));

  const netAll = summary?.all?.net ?? 0;

  return (
    <div className="space-y-6 animate-fade-in">
      <h1 className="section-title">สรุปผล กำไร-ขาดทุน</h1>

      {/* Net result banner */}
      <div className={`card p-6 border-2 ${ netAll >= 0 ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-red-500/30 bg-red-500/5' }`}>
        <div className="text-sm text-[#8b949e] mb-1">ผลสุทธิรวมทั้งงวด (มุมมองเจ้ามือ)</div>
        <div className={`text-4xl font-bold text-money ${ netAll >= 0 ? 'text-emerald-400' : 'text-red-400' }`}>
          {formatNet(netAll)} บาท
        </div>
        <div className="text-xs text-[#8b949e] mt-1">{netAll >= 0 ? 'กำไร' : 'ขาดทุน'}</div>
      </div>

      {/* Table */}
      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>ประเภท</th>
              <th className="text-right">ยอดขาย</th>
              <th className="text-right">หลังหักส่วนลด</th>
              <th className="text-right">ถูกรางวัล</th>
              <th className="text-right">ผล +/-</th>
            </tr>
          </thead>
          <tbody>
            {GROUPS.map((g) => {
              const d = summary?.[g.key] ?? { total: 0, afterDiscount: 0, payout: 0, net: 0 };
              return (
                <tr key={g.key} className={g.key === 'all' ? 'font-bold bg-[#0d1117]' : ''}>
                  <td style={{ color: g.color }}>{g.label}</td>
                  <td className="text-right text-money">{formatBaht(d.total)}</td>
                  <td className="text-right text-money">{formatBaht(d.afterDiscount)}</td>
                  <td className="text-right text-money text-red-400">{formatBaht(d.payout)}</td>
                  <td className="text-right text-money">
                    <span className={d.net >= 0 ? 'profit' : 'loss'}>{formatNet(d.net)}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Chart */}
      <div className="card">
        <h2 className="font-semibold text-[#e6edf3] mb-4">กราฟเปรียบเทียบ</h2>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={chartData} barGap={4}>
            <XAxis dataKey="name" tick={{ fill: '#8b949e', fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: '#8b949e', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v/1000).toFixed(0)}k`} />
            <Tooltip
              contentStyle={{ background: '#161b22', border: '1px solid #30363d', borderRadius: 8, color: '#e6edf3' }}
              formatter={(v: number) => [`฿${v.toLocaleString('th-TH')}`, '']}
            />
            <Bar dataKey="ยอดขาย" fill="#4b5563" radius={[4,4,0,0]} />
            <Bar dataKey="หลังหักส่วนลด" fill="#6d28d9" radius={[4,4,0,0]} />
            <Bar dataKey="ถูกรางวัล" fill="#dc2626" radius={[4,4,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
