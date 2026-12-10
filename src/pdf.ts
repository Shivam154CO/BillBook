import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import { calcInvoice, inr, fmtDate, round2 } from './store';
import { Invoice, Settings } from './types';

const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

export function buildInvoiceHtml(invoice: Invoice, settings: Settings): string {
  const c = calcInvoice(invoice);
  const biz = invoice.business || settings;
  const logo = biz.logoBase64 || settings?.logoBase64 || '';
  const rows = c.items
    .map(
      (it, idx) => `<tr>
        <td>${idx + 1}</td>
        <td>${esc(it.name)}</td>
        <td class="r">${it.qty}</td>
        <td class="r">${inr(it.price)}</td>
        <td class="r">${it.discount}%<br/><span class="muted">${inr(it.discountAmt)}</span></td>
        <td class="r">${it.gst}%</td>
        <td class="r">${inr(it.amount)}</td>
      </tr>`
    )
    .join('');
  const gstRows = Object.values(c.gstBreakdown)
    .filter((g) => g.taxable > 0 || g.tax > 0)
    .map(
      (g) => `<tr><td>GST ${g.rate}%</td><td class="r">${inr(g.taxable)}</td><td class="r">${inr(g.tax)}</td></tr>`
    )
    .join('');
  const statusColor = c.status === 'Paid' ? '#15803d' : c.status === 'Partially Paid' ? '#b45309' : '#b91c1c';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; color: #111827; margin: 32px; font-size: 13px; }
    .head { display: flex; justify-content: space-between; border-bottom: 3px solid #0e7490; padding-bottom: 14px; }
    .biz-name { font-size: 24px; font-weight: bold; color: #0f172a; }
    .title { font-size: 22px; font-weight: bold; letter-spacing: 2px; color: #0e7490; text-align: right; }
    .muted { color: #6b7280; font-size: 11px; }
    .cols { display: flex; justify-content: space-between; margin-top: 16px; gap: 24px; }
    .box { flex: 1; background: #f8fafc; border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px 12px; }
    .box h4 { margin: 0 0 6px; font-size: 11px; letter-spacing: 1px; color: #0369a1; text-transform: uppercase; }
    table { width: 100%; border-collapse: collapse; margin-top: 18px; }
    th { background: #0f172a; color: #fff; padding: 8px; text-align: left; font-size: 11px; text-transform: uppercase; }
    td { padding: 8px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
    .r { text-align: right; }
    .totals { width: 320px; margin-left: auto; margin-top: 16px; }
    .totals td { border: none; padding: 5px 8px; }
    .grand { background: #ecfeff; font-weight: bold; font-size: 15px; }
    .pill { display: inline-block; padding: 3px 10px; border-radius: 20px; color: #fff; font-weight: bold; font-size: 11px; background: ${statusColor}; }
    .sig { margin-top: 56px; display: flex; justify-content: space-between; }
    .sigline { border-top: 1px solid #111827; width: 200px; text-align: center; padding-top: 6px; font-size: 11px; color: #374151; }
    .note { margin-top: 18px; background: #fffbeb; border: 1px solid #fde68a; padding: 10px; border-radius: 8px; }
    img.logo { max-height: 64px; max-width: 180px; }
  </style></head><body>
    <div class="head">
      <div>${logo ? `<img class="logo" src="data:image/jpeg;base64,${logo}"/><br/>` : ''}<div class="biz-name">${esc(biz.businessName || 'My Business')}</div>
        <div>${esc(biz.address || '')}</div>
        <div>${biz.mobile ? 'Mobile: ' + esc(biz.mobile) : ''} ${biz.gstin ? ' &nbsp; GSTIN: ' + esc(biz.gstin) : ''}</div>
      </div>
      <div><div class="title">INVOICE</div>
        <div style="text-align:right;margin-top:8px">Invoice No: <b>${esc(invoice.number)}</b><br/>Date: ${fmtDate(invoice.date)}${invoice.dueDate ? `<br/>Due Date: ${fmtDate(invoice.dueDate)}` : ''}<br/><span class="pill">${esc(c.status)}</span></div>
      </div>
    </div>
    <div class="cols">
      <div class="box"><h4>Billed To</h4><b>${esc(invoice.customerName)}</b><br/>${esc(invoice.customerAddress || '')}<br/>${invoice.customerMobile ? 'Mobile: ' + esc(invoice.customerMobile) : ''}${invoice.customerGstin ? '<br/>GSTIN: ' + esc(invoice.customerGstin) : ''}</div>
      <div class="box"><h4>Payment</h4>Method: ${esc(invoice.paymentMethod || '-')}<br/>Amount Paid: ${inr(c.paid)}<br/>Balance Due: ${inr(c.pending)}</div>
    </div>
    <table><thead><tr><th>#</th><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Discount</th><th class="r">GST</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>
    ${gstRows ? `<table style="width:320px;margin-left:auto"><thead><tr><th>GST Breakdown</th><th class="r">Taxable</th><th class="r">Tax</th></tr></thead><tbody>${gstRows}</tbody></table>` : ''}
    <table class="totals"><tbody>
      <tr><td>Subtotal</td><td class="r">${inr(c.subtotal)}</td></tr>
      ${c.totalDiscount > 0 ? `<tr><td>Discount</td><td class="r">- ${inr(c.totalDiscount)}</td></tr>` : ''}
      <tr><td>Taxable Amount</td><td class="r">${inr(c.taxable)}</td></tr>
      <tr><td>GST</td><td class="r">${inr(c.taxTotal)}</td></tr>
      <tr class="grand"><td>Grand Total</td><td class="r">${inr(c.grand)}</td></tr>
      <tr><td>Amount Paid</td><td class="r">${inr(c.paid)}</td></tr>
      <tr><td><b>Balance Due</b></td><td class="r"><b>${inr(c.pending)}</b></td></tr>
    </tbody></table>
    ${invoice.notes ? `<div class="note"><b>Notes:</b> ${esc(invoice.notes)}</div>` : ''}
    ${settings?.terms ? `<div class="muted" style="margin-top:12px">${esc(settings.terms)}</div>` : ''}
    <div class="sig"><div class="sigline">Customer Signature</div><div class="sigline">For ${esc(biz.businessName || '')}<br/><br/>Authorised Signatory</div></div>
  </body></html>`;
}

export async function shareInvoicePdf(invoice: Invoice, settings: Settings): Promise<string> {
  const html = buildInvoiceHtml(invoice, settings);
  const { uri } = await Print.printToFileAsync({ html });
  const safe = String(invoice.number || 'invoice').replace(/[^A-Za-z0-9\-]/g, '_');
  const ok = await Sharing.isAvailableAsync();
  if (!ok) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Invoice ${invoice.number}`, UTI: 'com.adobe.pdf' });
  return uri;
}

export async function printInvoicePdf(invoice: Invoice, settings: Settings): Promise<void> {
  const html = buildInvoiceHtml(invoice, settings);
  await Print.printAsync({ html });
}

export async function previewInvoicePdf(invoice: Invoice, settings: Settings): Promise<string> {
  return shareInvoicePdf(invoice, settings);
}

function csvCell(v: unknown): string {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildInvoicesCsv(invoices: Invoice[]): string {
  const head = ['Invoice Number', 'Date', 'Due Date', 'Customer', 'Mobile', 'Subtotal', 'Discount', 'Tax', 'Grand Total', 'Paid', 'Pending', 'Status', 'Payment Method'];
  const lines = [head.join(',')];
  (invoices || []).forEach((inv) => {
    const c = calcInvoice(inv);
    lines.push([
      inv.number, inv.date, inv.dueDate || '', inv.customerName, inv.customerMobile || '',
      round2(c.subtotal), round2(c.totalDiscount), round2(c.taxTotal), round2(c.grand),
      round2(c.paid), round2(c.pending), c.status, inv.paymentMethod || '',
    ].map(csvCell).join(','));
  });
  return lines.join('\n');
}

export async function shareTextFile(filename: string, content: string, mimeType = 'text/csv'): Promise<string> {
  const dir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  const uri = `${dir}${filename}`;
  await FileSystem.writeAsStringAsync(uri, content, { encoding: FileSystem.EncodingType.UTF8 });
  const ok = await Sharing.isAvailableAsync();
  if (!ok) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(uri, { mimeType, dialogTitle: filename });
  return uri;
}

export function buildReportHtml(title: string, rangeLabel: string, invoices: Invoice[], stats: { sales: number; received: number; pending: number; count: number }, top: Array<{ name: string; purchases: number; pending: number }>): string {
  const rows = [...(invoices || [])]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .map((inv) => {
      const c = calcInvoice(inv);
      return `<tr><td>${esc(inv.number)}</td><td>${fmtDate(inv.date)}</td><td>${esc(inv.customerName)}</td><td class="r">${inr(c.grand)}</td><td class="r">${inr(c.paid)}</td><td class="r">${inr(c.pending)}</td><td>${esc(c.status)}</td></tr>`;
    })
    .join('');
  const topRows = (top || []).map((t, i) => `<tr><td>${i + 1}. ${esc(t.name)}</td><td class="r">${inr(t.purchases)}</td><td class="r">${inr(t.pending)}</td></tr>`).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
    body{font-family:Arial,sans-serif;margin:32px;color:#111827;font-size:13px}
    h1{color:#0e7490;font-size:22px} table{width:100%;border-collapse:collapse;margin-top:14px}
    th{background:#0f172a;color:#fff;padding:8px;text-align:left} td{padding:7px;border-bottom:1px solid #e5e7eb} .r{text-align:right}
    .cards{display:flex;gap:12px} .card{flex:1;border:1px solid #e5e7eb;border-radius:10px;padding:12px;background:#f8fafc}
    .big{font-size:18px;font-weight:bold}
  </style></head><body><h1>${esc(title)}</h1><p>${esc(rangeLabel)} &nbsp;|&nbsp; Generated ${fmtDate(new Date().toISOString().slice(0, 10))}</p>
    <div class="cards">
      <div class="card">Total Sales<div class="big">${inr(stats.sales)}</div></div>
      <div class="card">Received<div class="big">${inr(stats.received)}</div></div>
      <div class="card">Pending<div class="big">${inr(stats.pending)}</div></div>
      <div class="card">Invoices<div class="big">${stats.count}</div></div>
    </div>
    <h3>Invoices</h3><table><thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th class="r">Total</th><th class="r">Paid</th><th class="r">Pending</th><th>Status</th></tr></thead><tbody>${rows || '<tr><td colspan="7">No invoices in this period.</td></tr>'}</tbody></table>
    ${topRows ? `<h3>Top Customers</h3><table><tbody>${topRows}</tbody></table>` : ''}
  </body></html>`;
}

export async function shareReportPdf(title: string, rangeLabel: string, invoices: Invoice[], stats: { sales: number; received: number; pending: number; count: number }, top: Array<{ name: string; purchases: number; pending: number }>): Promise<string> {
  const html = buildReportHtml(title, rangeLabel, invoices, stats, top);
  const { uri } = await Print.printToFileAsync({ html });
  const ok = await Sharing.isAvailableAsync();
  if (!ok) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: title, UTI: 'com.adobe.pdf' });
  return uri;
}