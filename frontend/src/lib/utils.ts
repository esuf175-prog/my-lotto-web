import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Format satang (integer) as Thai baht string */
export function formatBaht(satang: number): string {
  if (satang === 0) return '0.00';
  const baht = satang / 100;
  return new Intl.NumberFormat('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(baht);
}

/** Format satang with sign for P&L */
export function formatNet(satang: number): string {
  const s = formatBaht(Math.abs(satang));
  if (satang > 0) return `+${s}`;
  if (satang < 0) return `-${s}`;
  return s;
}

/** Convert client baht input to satang for API */
export function toSatang(baht: number): number {
  return Math.round(baht * 100);
}

/** Convert satang from API to display baht */
export function toBaht(satang: number): number {
  return satang / 100;
}

/** Format Thai date from ISO date string */
export function formatThaiDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const buddhistYear = y + 543;
  const months = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
  return `${d} ${months[m - 1]} ${buddhistYear}`;
}

/** Format timestamp to Thai datetime string */
export function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString('th-TH', {
    day: '2-digit', month: 'short', year: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
}

/** Get bet type label in Thai */
export function betTypeLabel(betType: string): string {
  const map: Record<string, string> = {
    run_top: 'วิ่งบน',
    run_bottom: 'วิ่งล่าง',
    two_top: '2 ตัวบน',
    two_bottom: '2 ตัวล่าง',
    three_straight: '3 ตัวตรง',
    three_tote: '3 ตัวโต๊ด',
    three_bottom: '3 ตัวล่าง',
  };
  return map[betType] ?? betType;
}

/** Get bet type short label */
export function betTypeShort(betType: string): string {
  const map: Record<string, string> = {
    run_top: 'วบ', run_bottom: 'วล',
    two_top: '2บ', two_bottom: '2ล',
    three_straight: '3ต', three_tote: '3โ', three_bottom: '3ล',
  };
  return map[betType] ?? betType;
}
