import { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { formatThaiDate } from '../lib/utils';
import api from '../api/client';

interface NavItem {
  path: string;
  icon: string;
  label: string;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { path: '/', icon: '🎫', label: 'บันทึกการขาย' },
  { path: '/bills', icon: '📋', label: 'รายการบิล' },
  { path: '/summary', icon: '📊', label: 'สรุปกำไร-ขาดทุน' },
  { path: '/pivot', icon: '🔢', label: 'รายละเอียดตัวเลข' },
  { path: '/bill-detail', icon: '📄', label: 'รายละเอียดบิล' },
  { path: '/limits', icon: '🚦', label: 'วงเงินรับ' },
  { path: '/banned', icon: '⛔', label: 'เลขอั้น/ไม่รับ' },
  { path: '/customers', icon: '👥', label: 'ข้อมูลลูกค้า' },
  { path: '/upline', icon: '📤', label: 'ตั้งค่าส่งออก' },
  { path: '/cutoff', icon: '✂️', label: 'ตัดเก็บ ตัดจ่าย' },
  { path: '/results', icon: '🏆', label: 'บันทึกผลรางวัล' },
  { path: '/winners', icon: '🎉', label: 'ตรวจผลถูกรางวัล' },
  { path: '/rounds', icon: '📅', label: 'จัดการงวด', adminOnly: true },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, currentRound, setUser } = useAppStore();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    await api.post('/auth/logout');
    setUser(null);
    navigate('/login');
  };

  const navItems = NAV_ITEMS.filter((n) => !n.adminOnly || user?.role === 'admin');

  const Sidebar = () => (
    <nav className="flex flex-col h-full">
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 py-5 border-b border-[#21262d]">
        <span className="text-2xl">🎰</span>
        <div>
          <div className="font-bold text-[#e6edf3] text-sm">LottoManager</div>
          {currentRound && (
            <div className="text-xs text-violet-400 mt-0.5">
              งวด {formatThaiDate(currentRound.round_date)}
            </div>
          )}
          {!currentRound && (
            <div className="text-xs text-amber-400 mt-0.5">⚠ ยังไม่มีงวดที่เปิดอยู่</div>
          )}
        </div>
      </div>

      {/* Nav links */}
      <div className="flex-1 overflow-y-auto py-2 px-2 space-y-0.5 scrollbar-thin">
        {navItems.map((item) => (
          <Link
            key={item.path}
            to={item.path}
            className={`nav-item ${ location.pathname === item.path ? 'active' : '' }`}
            onClick={() => setSidebarOpen(false)}
          >
            <span className="text-lg">{item.icon}</span>
            <span>{item.label}</span>
          </Link>
        ))}
      </div>

      {/* Footer */}
      <div className="border-t border-[#21262d] p-3">
        <div className="flex items-center gap-3 px-2 py-2">
          <div className="w-8 h-8 rounded-full bg-violet-600/20 border border-violet-500/30 flex items-center justify-center text-sm font-bold text-violet-300">
            {user?.username?.[0]?.toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium text-[#e6edf3] truncate">{user?.username}</div>
            <div className="text-xs text-[#8b949e]">{user?.role === 'admin' ? 'ผู้ดูแล' : 'ผู้ใช้'}</div>
          </div>
          <button onClick={handleLogout} className="btn-ghost btn-sm rounded-lg" title="ออกจากระบบ">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
          </button>
        </div>
      </div>
    </nav>
  );

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col bg-[#0d1117] border-r border-[#21262d]">
        <Sidebar />
      </aside>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <div className="relative z-10 w-64 bg-[#0d1117] border-r border-[#21262d] animate-slide-in">
            <Sidebar />
          </div>
        </div>
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top bar */}
        <header className="flex items-center gap-3 px-4 py-3 bg-[#0d1117]/90 backdrop-blur-sm border-b border-[#21262d] shrink-0">
          <button
            className="lg:hidden btn-ghost p-2 rounded-lg"
            onClick={() => setSidebarOpen(true)}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          <div className="flex-1">
            {currentRound ? (
              <div className="flex items-center gap-2">
                <span className="badge badge-green">งวด {formatThaiDate(currentRound.round_date)}</span>
                {currentRound.status === 'closed' && <span className="badge badge-red">ปิด</span>}
              </div>
            ) : (
              <span className="badge badge-yellow">⚠ ยังไม่มีงวดที่เปิดอยู่</span>
            )}
          </div>

          <button onClick={handleLogout} className="btn-ghost btn-sm">
            ออกจากระบบ
          </button>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6 scrollbar-thin">
          {children}
        </main>
      </div>
    </div>
  );
}
