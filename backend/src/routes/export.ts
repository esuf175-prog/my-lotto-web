import { Router } from 'express';
import { db } from '../db';
import { requireAuth } from '../middleware/auth';
import PdfPrinter from 'pdfmake';
import fs from 'fs';
import path from 'path';

export const exportRouter = Router();
exportRouter.use(requireAuth);

// Helper formats
function localFormatBaht(satang: number): string {
  return (satang / 100).toFixed(2);
}

function localFormatDate(dateStr: string): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${d}/${m}/${y + 543}`;
}

// Find a Thai font on Windows
let fontPath = 'C:\\Windows\\Fonts\\tahoma.ttf';
let fontBoldPath = 'C:\\Windows\\Fonts\\tahomabd.ttf';

if (!fs.existsSync(fontPath)) {
  // try another common font
  fontPath = 'C:\\Windows\\Fonts\\angsa.ttf';
  fontBoldPath = 'C:\\Windows\\Fonts\\angsab.ttf';
}

const hasSystemFont = fs.existsSync(fontPath);

const fontConfig = hasSystemFont
  ? {
      ThaiFont: {
        normal: fontPath,
        bold: fs.existsSync(fontBoldPath) ? fontBoldPath : fontPath,
      },
    }
  : {
      ThaiFont: {
        normal: 'Helvetica',
        bold: 'Helvetica-Bold',
      },
    };

const printer = new PdfPrinter(fontConfig);

exportRouter.get('/customer/:roundId/:customerId', (req, res) => {
  const { roundId, customerId } = req.params;

  const round = db.prepare('SELECT * FROM lotto_rounds WHERE id = ?').get(roundId) as any;
  if (!round) { res.status(404).json({ error: 'ไม่พบงวด' }); return; }

  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId) as any;
  if (!customer) { res.status(404).json({ error: 'ไม่พบลูกค้า' }); return; }

  const bets = db.prepare(`
    SELECT * FROM bet_entries
    WHERE round_id = ? AND customer_id = ? AND deleted_at IS NULL
    ORDER BY created_at ASC
  `).all(roundId, customerId) as any[];

  if (bets.length === 0) {
    res.status(400).json({ error: 'ไม่พบรายการซื้อของลูกค้าคนนี้ในงวดนี้' });
    return;
  }

  // Calculate totals
  let totalSales = 0;
  let totalDiscount = 0;
  let totalAfterDiscount = 0;

  const tableBody = [
    [
      { text: 'ลำดับ', style: 'tableHeader' },
      { text: 'ตัวเลข', style: 'tableHeader' },
      { text: 'ประเภท', style: 'tableHeader' },
      { text: 'ยอดแทง', style: 'tableHeader' },
      { text: 'ส่วนลด (%)', style: 'tableHeader' },
      { text: 'สุทธิ', style: 'tableHeader' },
      { text: 'หมายเหตุ', style: 'tableHeader' }
    ]
  ];

  // Helper mapping discount %
  const getDiscPct = (betType: string) => {
    const map: Record<string, number> = {
      run_top: customer.disc_run, run_bottom: customer.disc_run,
      two_top: customer.disc_two, two_bottom: customer.disc_two,
      three_straight: customer.disc_three_straight,
      three_tote: customer.disc_three_tote, three_bottom: customer.disc_three_bottom
    };
    return map[betType] ?? 0;
  };

  bets.forEach((b, index) => {
    const discPct = getDiscPct(b.bet_type);
    const discountVal = Math.round((b.amount * discPct) / 10000);
    const afterDisc = b.amount - discountVal;

    totalSales += b.amount;
    totalDiscount += discountVal;
    totalAfterDiscount += afterDisc;

    tableBody.push([
      { text: (index + 1).toString(), style: 'tableCell' },
      { text: b.number, style: 'tableCellBold' },
      { text: betTypeLabel(b.bet_type), style: 'tableCell' },
      { text: localFormatBaht(b.amount), style: 'tableCellRight' },
      { text: `${(discPct / 100).toFixed(1)}%`, style: 'tableCellRight' },
      { text: localFormatBaht(afterDisc), style: 'tableCellRight' },
      { text: b.is_half_pay ? 'เลขอั้น (จ่ายครึ่ง)' : '', style: 'tableCellWarning' }
    ]);
  });

  // Summary Row
  tableBody.push([
    { text: 'รวม', style: 'tableHeader', colSpan: 3 } as any,
    { text: '', style: 'tableCell' },
    { text: '', style: 'tableCell' },
    { text: localFormatBaht(totalSales), style: 'tableHeaderRight' },
    { text: '', style: 'tableCell' },
    { text: localFormatBaht(totalAfterDiscount), style: 'tableHeaderRight' },
    { text: '', style: 'tableCell' }
  ]);

  const docDefinition: any = {
    content: [
      { text: 'ใบสรุปบิลลูกค้า - LottoManager', style: 'header' },
      { text: `ลูกค้า: ${customer.name}`, style: 'subheader' },
      { text: `งวดประจำวันที่: ${localFormatDate(round.round_date)}`, style: 'subheader' },
      { text: '\n' },
      {
        table: {
          headerRows: 1,
          widths: [40, '*', '*', 80, 80, 80, 100],
          body: tableBody
        }
      },
      { text: '\n\n' },
      {
        columns: [
          { text: '' },
          {
            width: 250,
            table: {
              body: [
                [{ text: 'ยอดขายรวม:', border: [false, false, false, false] }, { text: `${localFormatBaht(totalSales)} บาท`, style: 'rightAlign', border: [false, false, false, false] }],
                [{ text: 'ส่วนลดรวม:', border: [false, false, false, false] }, { text: `${localFormatBaht(totalDiscount)} บาท`, style: 'rightAlign', border: [false, false, false, false] }],
                [{ text: 'ยอดต้องชำระสุทธิ:', border: [false, false, false, false] }, { text: `${localFormatBaht(totalAfterDiscount)} บาท`, style: 'rightAlignBold', border: [false, false, false, false] }]
              ]
            }
          }
        ]
      }
    ],
    defaultStyle: {
      font: 'ThaiFont'
    },
    styles: {
      header: {
        fontSize: 18,
        bold: true,
        alignment: 'center',
        margin: [0, 0, 0, 10]
      },
      subheader: {
        fontSize: 12,
        margin: [0, 2, 0, 2]
      },
      tableHeader: {
        bold: true,
        fontSize: 10,
        color: 'black',
        fillColor: '#eeeeee',
        alignment: 'center'
      },
      tableHeaderRight: {
        bold: true,
        fontSize: 10,
        color: 'black',
        fillColor: '#eeeeee',
        alignment: 'right'
      },
      tableCell: {
        fontSize: 10,
        alignment: 'center'
      },
      tableCellBold: {
        fontSize: 11,
        bold: true,
        alignment: 'center'
      },
      tableCellRight: {
        fontSize: 10,
        alignment: 'right'
      },
      tableCellWarning: {
        fontSize: 9,
        color: 'red',
        alignment: 'center'
      },
      rightAlign: {
        alignment: 'right'
      },
      rightAlignBold: {
        alignment: 'right',
        bold: true
      }
    }
  };

  const pdfDoc = printer.createPdfKitDocument(docDefinition);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename=bill_${customer.name}_${round.round_date}.pdf`);
  pdfDoc.pipe(res);
  pdfDoc.end();
});

// Helper labels
function betTypeLabel(betType: string): string {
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
