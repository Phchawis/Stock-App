import React from 'react';
import { css } from '../css.js';
import { SearchableSelect } from '../components/SearchableSelect.jsx';
import { categoryLabel } from '../categories.js';
import { StockOverview } from '../components/StockOverview.jsx';
import { StickerQueuePanel } from '../components/StickerQueuePanel.jsx';
import { daysUntil, needsReorder } from '../domain/stock.js';

export function Dashboard({ v }) {
  const {
    go, isDash, title, dashAlerts, dashLow,
    recent, usageList, ic, user, usersList, sectionHead,
    deadStockReagents, dynamicMinSuggestions, backupHealth, errorsLast7Days,
    lotIntegrity, lotFixRequests, decideLotFix, canManage,
  } = v;

  const [period, setPeriod] = React.useState('6m');
  const [selectedReagentId, setSelectedReagentId] = React.useState('all');
  const [selectedSupplier, setSelectedSupplier] = React.useState('all');
  const [selectedCategory, setSelectedCategory] = React.useState('all');
  const [startDate, setStartDate] = React.useState('');
  const [endDate, setEndDate] = React.useState('');
  const [activeReportTab, setActiveReportTab] = React.useState('charts');

  if (!isDash) return null;

  const reagents = v.reagentsList || [];
  const activeLots = v.activeLotsList || [];
  const txns = v.txnRows || [];

  // Filter transactions by date range
  const filteredTxns = txns.filter(t => {
    if (!t.at) return true;
    const rowDate = t.at.substring(0, 10);
    const matchesStart = !startDate || rowDate >= startDate;
    const matchesEnd = !endDate || rowDate <= endDate;
    return matchesStart && matchesEnd;
  });

  const suppliers = v.supplierOpts ? v.supplierOpts.map(s => s.value) : ['i-med', 'Firmer', 'Med-one'];

  const filteredReagents = reagents.filter(r => {
    if (selectedCategory !== 'all' && r.cat !== selectedCategory) return false;
    if (selectedSupplier !== 'all' && r.supplier !== selectedSupplier) return false;
    if (selectedReagentId !== 'all' && String(r.id) !== selectedReagentId) return false;
    return true;
  });

  const filteredReagentIds = filteredReagents.map(r => r.id);

  const getOnHand = (rid) => activeLots.filter(l => l.rid === rid).reduce((sum, l) => sum + l.qty, 0);

  // KPIs
  const lowCount = filteredReagents.filter(r => needsReorder(getOnHand(r.id), r.min, r.kind)).length;
  // Was measured from a hardcoded 2026-06-29, so the "Lot ใกล้หมดอายุ" count and
  // the waste-rate insight drifted further from reality every day. Same rule as
  // every other screen now.
  const getDaysLeft = (expiryDate) => daysUntil(expiryDate, new Date());
  const expiringSoonCount = activeLots.filter(l => filteredReagentIds.includes(l.rid) && getDaysLeft(l.expiry) <= 60).length;
  
  const kpis = [
    { value: filteredReagents.length, label: 'ชนิดน้ำยาทั้งหมด', color: 'var(--brand-ink)', bg: 'var(--brand-50)', icon: ic.boxes },
    { value: expiringSoonCount, label: 'Lot ใกล้หมดอายุ', color: 'var(--amber-700)', bg: 'var(--amber-100)', icon: ic.cal },
    { value: lowCount, label: 'ต่ำกว่าจุดสั่งซื้อ', color: 'var(--red-700)', bg: 'var(--red-100)', icon: ic.bell },
    { value: activeLots.filter(l => filteredReagentIds.includes(l.rid)).length, label: 'Lot คงคลัง', color: 'var(--green-700)', bg: 'var(--green-100)', icon: ic.dashboard },
  ];

  const getCategoryLabel = categoryLabel;
  // Derived from the reagents actually present, so a legacy code left on an old
  // record still shows up here instead of silently vanishing from the totals.
  const cats = [...new Set(reagents.map(r => r.cat))].sort();
  const catStats = cats.map(c => {
    const cReagents = filteredReagents.filter(r => r.cat === c);
    const rIds = cReagents.map(r => r.id);
    const types = cReagents.length;
    const stock = activeLots.filter(l => rIds.includes(l.rid)).reduce((sum, l) => sum + l.qty, 0);
    const categoryTxns = filteredTxns.filter(t => rIds.includes(t.rid));
    const issue = Math.abs(categoryTxns.filter(t => t.type === 'ISSUE').reduce((sum, t) => sum + (t.qty || 0), 0));
    const total = stock + issue;
    const turnover = total > 0 ? Math.round((issue / total) * 100) : 0;
    return { cat: c, types, stock, issue, turnover };
  });

  // Monthly data, entirely from real transactions. The window ends at the
  // current month and walks backwards, so it advances on its own instead of
  // sitting on a fixed date. A month with no movement reports 0 — this chart is
  // read as a lab record, so an empty month has to look empty.
  const getMonthsList = (p) => {
    const count = p === '3m' ? 3 : p === '12m' ? 12 : 6;
    const thaiMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const now = new Date();
    const list = [];
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const mIdx = d.getMonth();
      // Thai calendar year (พ.ศ. = ค.ศ. + 543), matching how the lab writes dates.
      const yr = String(d.getFullYear() + 543).slice(-2);
      const prefix = d.getFullYear() + '-' + String(mIdx + 1).padStart(2, '0');
      list.push({ label: `${thaiMonths[mIdx]} ${yr}`, prefix });
    }
    return list;
  };
  const selectedMonths = getMonthsList(period);

  const monthlyData = selectedMonths.map(m => {
    const monthTxns = filteredTxns.filter(t => filteredReagentIds.includes(t.rid) && t.at && t.at.startsWith(m.prefix));
    const rec = monthTxns.filter(t => t.type === 'RECEIVE').reduce((sum, t) => sum + (t.qty || 0), 0);
    const issue = Math.abs(monthTxns.filter(t => t.type === 'ISSUE').reduce((sum, t) => sum + (t.qty || 0), 0));
    return { label: m.label, rec, issue };
  });

  // Insights
  const issueTxns = filteredTxns.filter(t => t.type === 'ISSUE');
  const totalRecInRange = filteredTxns.filter(t => t.type === 'RECEIVE').reduce((sum, t) => sum + t.qty, 0);
  const totalIssueInRange = filteredTxns.filter(t => t.type === 'ISSUE').reduce((sum, t) => sum + Math.abs(t.qty), 0);

  const sortedCats = [...catStats].sort((a, b) => b.issue - a.issue);
  const topCatLabel = sortedCats.length > 0 && sortedCats[0].issue > 0 ? getCategoryLabel(sortedCats[0].cat) : '—';

  const expiredLots = activeLots.filter(l => filteredReagentIds.includes(l.rid) && getDaysLeft(l.expiry) <= 0);
  const expiredQty = expiredLots.reduce((sum, l) => sum + l.qty, 0);
  const totalStockQty = activeLots.filter(l => filteredReagentIds.includes(l.rid)).reduce((sum, l) => sum + l.qty, 0);
  const wasteRate = totalStockQty > 0 ? ((expiredQty / totalStockQty) * 100).toFixed(1) : '0.0';

  const insights = {
    topCatLabel,
    totalStock: totalStockQty,
    lowStockCount: lowCount,
    totalReagents: filteredReagents.length,
    totalRecInRange,
    totalIssueInRange,
    expiredQty,
    expiredLotsCount: expiredLots.length,
    wasteRate
  };

  // Figures for the printed report: totals for the period, and the issue
  // log folded to one row per reagent and per person.
  const KIND_LABELS = { REAGENT: 'Reagent', CONTROL: 'Control', CALIBRATOR: 'Calibrator', CONSUMABLE: 'Consumable' };
  const rpt = (() => {
    // With no dates picked, the report covers the same months as its chart
    // (the 3 / 6 / 12-month buttons), not every movement on record.
    const from = startDate || `${selectedMonths[0].prefix}-01`;
    const inScope = filteredTxns.filter(t => filteredReagentIds.includes(t.rid) && (!t.at || t.at.slice(0, 10) >= from));
    const issues = inScope.filter(t => t.type === 'ISSUE');
    const recs = inScope.filter(t => t.type === 'RECEIVE');
    const dmy = (at) => { const [y, m, d] = String(at).slice(0, 10).split('-'); return `${+d}/${+m}/${(+y + 543) % 100}`; };
    const byRid = new Map();
    for (const t of issues) {
      const r = byRid.get(t.rid) || { rid: t.rid, name: t.name, unit: t.unit, qty: 0, times: 0, lots: [], firstAt: t.at, lastAt: t.at };
      r.qty += Math.abs(t.qty || 0); r.times += 1;
      if (t.lot && t.lot !== '—' && !r.lots.includes(t.lot)) r.lots.push(t.lot);
      if (t.at < r.firstAt) r.firstAt = t.at;
      if (t.at > r.lastAt) r.lastAt = t.at;
      byRid.set(t.rid, r);
    }
    const kindOf = (rid) => { const r = reagents.find(x => x.id === rid); return (r && r.kind) || 'REAGENT'; };
    const order = ['REAGENT', 'CONTROL', 'CALIBRATOR', 'CONSUMABLE'];
    const byReagent = [...byRid.values()].map(r => ({ ...r, kind: kindOf(r.rid), kindLabel: KIND_LABELS[kindOf(r.rid)] || '', first: dmy(r.firstAt), last: dmy(r.lastAt) }))
      .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.name.localeCompare(b.name, 'th', { numeric: true }));
    const people = new Map();
    for (const t of issues) {
      const p = people.get(t.by) || { by: t.by, times: 0, qty: 0, qr: 0 };
      p.times += 1; p.qty += Math.abs(t.qty || 0); if (t.scan === 'QR' || t.scanLabel === 'QR code') p.qr += 1;
      people.set(t.by, p);
    }
    const byKind = order.map(k => {
      const rs = filteredReagents.filter(r => (r.kind || 'REAGENT') === k);
      if (!rs.length) return null;
      const ids = rs.map(r => r.id);
      const stock = activeLots.filter(l => ids.includes(l.rid)).reduce((n, l) => n + l.qty, 0);
      const issue = issues.filter(t => ids.includes(t.rid)).reduce((n, t) => n + Math.abs(t.qty || 0), 0);
      const total = stock + issue;
      return { kind: k, label: KIND_LABELS[k], types: rs.length, stock, issue, turnover: total > 0 ? Math.round(issue / total * 100) : 0 };
    }).filter(Boolean);
    return {
      totalRec: recs.reduce((n, t) => n + (t.qty || 0), 0), recCount: recs.length,
      totalIssue: issues.reduce((n, t) => n + Math.abs(t.qty || 0), 0), issueCount: issues.length,
      byReagent, byPerson: [...people.values()].sort((a, b) => b.qty - a.qty), byKind,
    };
  })();

  const printStyle = `
    @page {
      size: A4 portrait;
      margin: 2cm;
    }
    @media print {
      *, *::before, *::after {
        background-color: transparent !important;
        color: #000000 !important;
        box-shadow: none !important;
        text-shadow: none !important;
      }
      html, body, #root, main, .qms-rise, .print-report-container, .print-report-container * {
        background: #ffffff !important;
        background-color: #ffffff !important;
        color: #000000 !important;
      }
      html, body, #root, #root > div, main, .qms-rise {
        height: auto !important;
        min-height: auto !important;
        overflow: visible !important;
        display: block !important;
        position: static !important;
      }
      aside, header, button, .no-print, nav, .qms-rise > *:not(.print-report-container), [class*="Sidebar"], [class*="Header"] {
        display: none !important;
      }
      main, .qms-rise {
        padding: 0 !important;
        margin: 0 !important;
        width: 100% !important;
        max-width: 100% !important;
      }
      .print-report-container {
        display: block !important;
        width: 17cm !important;
        max-width: 17cm !important;
        margin: 0 auto !important;
        box-sizing: border-box;
        padding: 0 !important;
      }
      .report-table {
        width: 100% !important;
        border-collapse: collapse !important;
        margin-top: 10px !important;
        margin-bottom: 15px !important;
      }
      .report-table th, .report-table td {
        border: 1px solid #bcbcbc !important;
        padding: 5px 7px !important;
        text-align: left !important;
        font-size: 9px !important;
        color: #000000 !important;
      }
      .report-table th {
        background-color: #f2f2f2 !important;
        font-weight: bold !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .report-table.report-compact th, .report-table.report-compact td {
        padding: 2px 5px !important;
        font-size: 8px !important;
        line-height: 1.3 !important;
      }
      .report-table.report-compact { margin: 0 !important; }
      .report-table thead { display: table-header-group; }
      .report-table tr { page-break-inside: avoid; }
      .report-header {
        border-bottom: 2px solid #000000 !important;
        padding-bottom: 12px !important;
        margin-bottom: 15px !important;
      }
      .print-grid {
        display: grid !important;
        grid-template-columns: repeat(2, 1fr) !important;
        gap: 15px !important;
        margin-bottom: 15px !important;
        page-break-inside: avoid !important;
      }
      .print-chart-box {
        border: 1px solid #cccccc !important;
        padding: 10px !important;
        border-radius: 4px !important;
        background: #ffffff !important;
      }
      rect {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    }
  `;

  // SVG Chart Helper calculations
  const maxBarVal = Math.max(...monthlyData.map(m => Math.max(m.issue, m.rec)), 1);
  const getBarHeight = (val) => {
    return (val / maxBarVal) * 80; // max height 80px
  };

  const svgWidth = 450;
  const colWidth = (svgWidth - 60) / Math.max(monthlyData.length, 1);
  const barW = Math.max(4, Math.min(14, colWidth * 0.25));

  // Critical Reorder List
  const criticalReorders = filteredReagents
    .filter(r => needsReorder(getOnHand(r.id), r.min, r.kind))
    .map(r => ({
      id: r.id,
      code: r.code,
      th: r.th,
      en: r.en,
      catLabel: getCategoryLabel(r.cat),
      onHand: getOnHand(r.id),
      min: r.min,
      unit: r.unit,
      supplier: r.supplier
    }));

  return (
    <>
      <style>{printStyle}</style>

      {/* Screen view content */}
      <div className="qms-rise no-print page-shell" style={css(`gap:20px;`)}>

        <StockOverview v={v} />

        {/* Operational health — admins only. A backup nobody took and an error
            nobody reported are both invisible until the day they matter, so
            they are stated here rather than left to be discovered. */}
        {backupHealth && backupHealth.level === 'warn' && (
          <div style={css(`background:var(--amber-100); border:1px solid var(--amber-fill); border-radius:var(--radius-md); padding:12px 16px; display:flex; align-items:center; gap:10px; font:var(--text-xs)/1.5 var(--font-body); color:var(--amber-700);`)}>
            <span>🗄️</span><span style={css(`flex:1;`)}>{backupHealth.text}</span>
          </div>
        )}
        {errorsLast7Days > 0 && (
          <div style={css(`background:var(--red-100); border:1px solid var(--red-fill); border-radius:var(--radius-md); padding:12px 16px; display:flex; align-items:center; gap:10px; font:var(--text-xs)/1.5 var(--font-body); color:var(--red-700);`)}>
            <span>⚠️</span><span style={css(`flex:1;`)}>ระบบพบข้อผิดพลาดฝั่งผู้ใช้ {errorsLast7Days} ครั้งในรอบ 7 วัน — หากเกิดซ้ำ กรุณาแจ้งผู้พัฒนาพร้อมบอกว่าทำอะไรอยู่ตอนนั้น</span>
          </div>
        )}
        <StickerQueuePanel v={v} />
        {canManage && lotFixRequests && lotFixRequests.length > 0 && (
          <section aria-label="แจ้งเลข Lot ผิดรออนุมัติ" style={css(`background:var(--surface-card); border:1px solid var(--border-brand); border-radius:var(--radius-md); padding:14px 16px; display:flex; flex-direction:column; gap:10px;`)}>
            <div style={css(`font:var(--fw-bold) var(--text-sm)/1.3 var(--font-body); color:var(--text-primary);`)}>
              แจ้งเลข Lot ไม่ตรงฉลาก รออนุมัติ {lotFixRequests.length} รายการ
            </div>
            {lotFixRequests.map(f => (
              <div key={f.id} style={css(`display:flex; flex-wrap:wrap; align-items:center; gap:8px 14px; padding-top:10px; border-top:1px solid var(--border-subtle);`)}>
                <div style={css(`flex:1; min-width:240px; font:var(--text-xs)/1.5 var(--font-body); color:var(--text-primary);`)}>
                  <strong>{f.reagent}</strong> · ในระบบ <span style={css(`font-family:var(--font-mono);`)}>{f.oldLot}</span> → ฉลาก <span style={css(`font-family:var(--font-mono); font-weight:700;`)}>{f.newLot}</span> · หมดอายุตามฉลาก <span style={css(`font-family:var(--font-mono);`)}>{f.labelExpiry}</span>
                  <span style={css(`display:block; color:var(--text-secondary);`)}>
                    แจ้งโดย {f.by} · {f.at}{f.note ? ` · ${f.note}` : ''}
                  </span>
                </div>
                <button type="button" onClick={() => decideLotFix(f, 'reject')}
                  style={css(`padding:8px 14px; border-radius:var(--radius-md); border:1px solid var(--border-default); background:var(--white); color:var(--text-secondary); cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body);`)}>
                  ปฏิเสธ
                </button>
                <button type="button" onClick={() => decideLotFix(f, 'approve')}
                  style={css(`padding:8px 14px; border-radius:var(--radius-md); border:none; background:var(--brand-700); color:#fff; cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body);`)}>
                  อนุมัติแก้เลข Lot
                </button>
              </div>
            ))}
          </section>
        )}
        {lotIntegrity && lotIntegrity.length > 0 && (
          <details style={css(`background:var(--amber-100); border:1px solid var(--amber-fill); border-radius:var(--radius-md); padding:12px 16px; font:var(--text-xs)/1.5 var(--font-body); color:var(--amber-700);`)}>
            <summary style={css(`cursor:pointer; display:flex; align-items:center; gap:10px; list-style:none;`)}>
              <span>🔎</span>
              <span style={css(`flex:1;`)}>ตรวจพบ {lotIntegrity.length} Lot ที่ข้อมูลไม่ตรงกับประวัติการเคลื่อนไหว — กดเพื่อดูรายการ</span>
            </summary>
            <ul style={css(`margin:10px 0 0; padding-left:20px; display:flex; flex-direction:column; gap:6px; color:var(--text-primary);`)}>
              {lotIntegrity.map(x => (
                <li key={x.lotId}>
                  <strong>{x.reagent}</strong> · Lot <span style={css(`font-family:var(--font-mono);`)}>{x.lot}</span> — {x.problems.join(' · ')}
                </li>
              ))}
            </ul>
            <div style={css(`margin-top:10px; color:var(--text-secondary);`)}>แก้ด้วยการตรวจนับคลัง หรือแจ้งผู้ดูแลระบบให้ตรวจสอบประวัติของ Lot นั้น</div>
          </details>
        )}

        {/* Dashboard Header & Filter action bar */}
        <div style={css(`display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:16px; border-bottom:1px solid var(--border-subtle); padding-bottom:16px;`)}>
          <div>
            <h1 style={css(`font:var(--fw-bold) var(--text-lg)/1.2 var(--font-display); color:var(--text-primary); margin:0;`)}>วิเคราะห์การใช้งานคลัง</h1>
            <p style={css(`font:var(--text-2xs)/1.2 var(--font-body); color:var(--text-tertiary); margin:4px 0 0;`)}>เลือกช่วงเวลาและกลุ่มน้ำยาเพื่อวิเคราะห์การรับเข้าและเบิกจ่าย</p>
          </div>
          
          <div style={css(`display:flex; align-items:center; gap:12px; flex-wrap:wrap;`)}>
            {/* Period selector */}
            <div className="report-period" style={css(`display:flex; background:var(--surface-sunken); border:1px solid var(--border-subtle); border-radius:var(--radius-md); padding:2px;`)}>
              <button 
                onClick={() => setPeriod('3m')}
                style={css(`padding:6px 12px; border-radius:var(--radius-sm); border:none; cursor:pointer; font:var(--fw-medium) var(--text-3xs)/1 var(--font-body); background:${period === '3m' ? 'var(--white)' : 'transparent'}; color:${period === '3m' ? 'var(--brand-800)' : 'var(--text-secondary)'}; box-shadow:${period === '3m' ? 'var(--shadow-sm)' : 'none'};`)}
              >
                ย้อนหลัง 3 เดือน
              </button>
              <button 
                onClick={() => setPeriod('6m')}
                style={css(`padding:6px 12px; border-radius:var(--radius-sm); border:none; cursor:pointer; font:var(--fw-medium) var(--text-3xs)/1 var(--font-body); background:${period === '6m' ? 'var(--white)' : 'transparent'}; color:${period === '6m' ? 'var(--brand-800)' : 'var(--text-secondary)'}; box-shadow:${period === '6m' ? 'var(--shadow-sm)' : 'none'};`)}
              >
                ย้อนหลัง 6 เดือน
              </button>
              <button 
                onClick={() => setPeriod('12m')}
                style={css(`padding:6px 12px; border-radius:var(--radius-sm); border:none; cursor:pointer; font:var(--fw-medium) var(--text-3xs)/1 var(--font-body); background:${period === '12m' ? 'var(--white)' : 'transparent'}; color:${period === '12m' ? 'var(--brand-800)' : 'var(--text-secondary)'}; box-shadow:${period === '12m' ? 'var(--shadow-sm)' : 'none'};`)}
              >
                ย้อนหลัง 12 เดือน
              </button>
            </div>

            {/* Date range filters */}
            <div className="report-date-range" style={css(`display:flex; align-items:center; gap:8px; background:var(--white); border:1px solid var(--border-default); border-radius:var(--radius-md); padding:4px 10px; height:34px; box-sizing:border-box;`)}>
              <input
                type="date"
                aria-label="วันที่เริ่มต้นรายงาน"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                style={css(`border:none; background:transparent; font:var(--text-3xs)/1 var(--font-body); color:var(--text-primary); outline:none; cursor:pointer;`)}
              />
              <span style={css(`font:var(--text-3xs)/1 var(--font-body); color:var(--text-tertiary);`)}>ถึง</span>
              <input
                type="date"
                aria-label="วันที่สิ้นสุดรายงาน"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                style={css(`border:none; background:transparent; font:var(--text-3xs)/1 var(--font-body); color:var(--text-primary); outline:none; cursor:pointer;`)}
              />
            </div>

            <button 
              onClick={() => window.print()}
              style={css(`display:inline-flex; align-items:center; gap:8px; padding:8px 16px; border-radius:var(--radius-md); border:none; background:var(--brand-700); color:#ffffff; cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); box-shadow:0 4px 12px rgba(19,135,166,0.25); transition:all var(--dur-fast);`)}
              onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 6px 16px rgba(19,135,166,0.35)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 4px 12px rgba(19,135,166,0.25)'; }}
            >
              <span style={css(`display:grid; place-items:center;`)}>{ic.list}</span> พิมพ์รายงาน PDF
            </button>
          </div>
        </div>

        {/* Dashboard Filters Row */}
        <div className="dash-filter-row" style={css(`display:flex; gap:14px; flex-wrap:wrap; background:var(--surface-sunken); padding:14px 18px; border-radius:var(--radius-md); border:1px solid var(--border-subtle); align-items:center;`)}>
          <div style={css(`font:var(--fw-semibold) var(--text-3xs)/1 var(--font-body); color:var(--text-secondary); text-transform:uppercase; letter-spacing:0.04em;`)}>ตัวกรองข้อมูล:</div>

          {/* Category filter */}
          <div className="dash-filter-item" style={css(`display:flex; flex-direction:column; gap:4px; min-width:140px;`)}>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              style={css(`box-sizing:border-box; padding:6px 10px; border:1px solid var(--border-default); border-radius:var(--radius-sm); background:var(--white); font:var(--text-2xs)/1.4 var(--font-body); color:var(--text-primary); outline:none; height:38px; cursor:pointer;`)}
            >
              <option value="all">ทุกหมวดงาน</option>
              {cats.map((c) => (
                <option key={c} value={c}>{getCategoryLabel(c)} ({c})</option>
              ))}
            </select>
          </div>

          {/* Supplier filter */}
          <div className="dash-filter-item" style={css(`display:flex; flex-direction:column; gap:4px; min-width:180px;`)}>
            <select
              value={selectedSupplier}
              onChange={(e) => setSelectedSupplier(e.target.value)}
              style={css(`box-sizing:border-box; padding:6px 10px; border:1px solid var(--border-default); border-radius:var(--radius-sm); background:var(--white); font:var(--text-2xs)/1.4 var(--font-body); color:var(--text-primary); outline:none; height:38px; cursor:pointer;`)}
            >
              <option value="all">ทุกบริษัท / ผู้จัดจำหน่าย</option>
              {suppliers.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {/* Reagent Type searchable filter */}
          <div className="dash-filter-item" style={css(`display:flex; flex-direction:column; gap:4px; min-width:240px; flex:1.2; max-width:340px;`)}>
            <SearchableSelect
              placeholder="ค้นหาชนิดน้ำยา..."
              options={[{ value: 'all', label: 'ทุกชนิดน้ำยาเคมี' }, ...reagents.map(r => ({ value: String(r.id), label: r.th }))]}
              value={selectedReagentId}
              onChange={(val) => setSelectedReagentId(val)}
            />
          </div>

          {/* Reset button */}
          {(selectedCategory !== 'all' || selectedSupplier !== 'all' || selectedReagentId !== 'all' || startDate || endDate) && (
            <button
              onClick={() => {
                setSelectedCategory('all');
                setSelectedSupplier('all');
                setSelectedReagentId('all');
                setStartDate('');
                setEndDate('');
              }}
              style={css(`border:none; background:none; color:var(--accent-600); cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); padding:6px 8px; border-radius:var(--radius-sm);`)}
            >
              ล้างตัวกรอง
            </button>
          )}
        </div>

        {/* KPI Summary Cards — condensed to a 2x2 grid on mobile instead of a squeezed
            4-up row, so the headline numbers stay visible on narrow screens */}
        <style>{`
          @media (max-width: 768px) {
            .kpi-cards-grid { grid-template-columns: repeat(2, 1fr) !important; gap: 10px !important; }
            .kpi-cards-grid > div { padding: 12px 14px !important; }
            .dash-two-col-grid { grid-template-columns: 1fr !important; }
          }
        `}</style>
        <div className="kpi-cards-grid" style={css(`display:grid; grid-template-columns:repeat(4,1fr); gap:16px;`)}>
          {kpis.map((k, kI) => (
            <div key={kI} style={css(`position:relative; background:var(--surface-card); border:1px solid var(--border-subtle); border-radius:var(--radius-md); padding:16px 18px; overflow:hidden; box-shadow:var(--shadow-sm);`)}>
              <div style={css(`position:absolute; top:0; left:0; right:0; height:3px; background:${k.color}; opacity:.85;`)}></div>
              <div style={css(`display:flex; align-items:center; gap:13px;`)}>
                <span style={css(`width:44px; height:44px; border-radius:var(--radius-md); background:${k.bg}; display:grid; place-items:center; flex-shrink:0; color:${k.color};`)}>{k.icon}</span>
                <div>
                  <div style={css(`font:var(--fw-bold) var(--text-2xl)/1 var(--font-display); color:var(--text-primary); letter-spacing:-.02em;`)}>{k.value}</div>
                  <div style={css(`font:var(--text-3xs)/1.2 var(--font-body); color:var(--text-tertiary); margin-top:3px;`)}>{k.label}</div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Report Tabs Switcher */}
        <div style={css(`display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--border-subtle); padding-bottom:10px; margin-top:10px;`)}>
          <div className="report-tabs" style={css(`display:flex; gap:8px; background:var(--surface-sunken); padding:4px; border-radius:var(--radius-md); border:1px solid var(--border-subtle);`)}>
            <button
              onClick={() => setActiveReportTab('charts')}
              style={css(`padding:6px 16px; border-radius:var(--radius-sm); border:none; background:${activeReportTab === 'charts' ? 'var(--brand-700)' : 'transparent'}; color:${activeReportTab === 'charts' ? '#fff' : 'var(--text-secondary)'}; cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); transition:all var(--dur-fast);`)}
              onMouseEnter={(e) => {
                if (activeReportTab !== 'charts') {
                  e.currentTarget.style.background = 'var(--brand-50)';
                  e.currentTarget.style.color = 'var(--brand-700)';
                }
              }}
              onMouseLeave={(e) => {
                if (activeReportTab !== 'charts') {
                  e.currentTarget.style.background = 'transparent';
                  e.currentTarget.style.color = 'var(--text-secondary)';
                }
              }}
            >
              กราฟและคำแนะนำ
            </button>
            <button
              onClick={() => setActiveReportTab('category')}
              style={css(`padding:6px 16px; border-radius:var(--radius-sm); border:none; background:${activeReportTab === 'category' ? 'var(--brand-700)' : 'transparent'}; color:${activeReportTab === 'category' ? '#fff' : 'var(--text-secondary)'}; cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); transition:all var(--dur-fast);`)}
              onMouseEnter={(e) => {
                if (activeReportTab !== 'category') {
                  e.currentTarget.style.background = 'var(--brand-50)';
                  e.currentTarget.style.color = 'var(--brand-700)';
                }
              }}
              onMouseLeave={(e) => {
                if (activeReportTab !== 'category') {
                  e.currentTarget.style.background = 'transparent';
                  e.currentTarget.style.color = 'var(--text-secondary)';
                }
              }}
            >
              แยกตามหมวดงาน
            </button>
          </div>
        </div>

        {/* Tab 1: Charts & Insights */}
        {activeReportTab === 'charts' && (
          <div className="dash-two-col-grid tab-fade-in" style={css(`display:grid; grid-template-columns:1.2fr 1fr; gap:20px; flex-wrap:wrap; width:100%;`)}>
            {/* Panel B: Monthly Comparison Bar Chart */}
            <div style={css(`background:var(--surface-card); border:1px solid var(--border-subtle); border-radius:var(--radius-md); box-shadow:var(--shadow-sm); padding:16px; display:flex; flex-direction:column;`)}>
              <div style={css(`font:var(--type-card-title); color:var(--text-primary); margin-bottom:14px; display:flex; align-items:center; justify-content:space-between;`)}>
                <span>ยอดรับเข้า (Receive) vs เบิกจ่ายสะสม (Issue)</span>
                <div style={css(`display:flex; align-items:center; gap:12px; font-size:var(--text-3xs);`)}>
                  <div style={css(`display:flex; align-items:center; gap:4px;`)}>
                    <div style={css(`width:10px; height:10px; background:var(--green-600); border-radius:var(--radius-sm);`)}></div>
                    <span style={css(`color:var(--text-secondary);`)}>รับเข้า</span>
                  </div>
                  <div style={css(`display:flex; align-items:center; gap:4px;`)}>
                    <div style={css(`width:10px; height:10px; background:var(--blue-600); border-radius:var(--radius-sm);`)}></div>
                    <span style={css(`color:var(--text-secondary);`)}>เบิกจ่าย</span>
                  </div>
                </div>
              </div>
              
              <div style={css(`flex:1; display:grid; place-items:center; min-height:160px;`)}>
                <svg width="450" height="120" style={{ overflow: 'visible' }}>
                  <line x1="20" y1="10" x2="430" y2="10" stroke="var(--border-subtle)" strokeDasharray="3,3" />
                  <line x1="20" y1="50" x2="430" y2="50" stroke="var(--border-subtle)" strokeDasharray="3,3" />
                  <line x1="20" y1="90" x2="430" y2="90" stroke="var(--border-subtle)" />
                  
                  <text x="0" y="14" fontSize="8" fill="var(--text-tertiary)" fontFamily="var(--font-mono)">{maxBarVal}</text>
                  <text x="0" y="54" fontSize="8" fill="var(--text-tertiary)" fontFamily="var(--font-mono)">{Math.round(maxBarVal / 2)}</text>
                  <text x="0" y="94" fontSize="8" fill="var(--text-tertiary)" fontFamily="var(--font-mono)">0</text>

                  {monthlyData.map((m, idx) => {
                    const x = 30 + idx * colWidth;
                    const recH = getBarHeight(m.rec);
                    const issH = getBarHeight(m.issue);
                    return (
                      <g key={idx}>
                        {/* Receive bar */}
                        <rect x={x} y={90 - recH} width={barW} height={recH} fill="var(--green-600)" rx="2" style={{ transition: 'all 0.3s' }} />
                        <text x={x + barW / 2} y={85 - recH} fontSize="7" fill="var(--text-secondary)" textAnchor="middle" fontFamily="var(--font-mono)">{m.rec}</text>
                        
                        {/* Issue bar */}
                        <rect x={x + barW + 3} y={90 - issH} width={barW} height={issH} fill="var(--blue-600)" rx="2" style={{ transition: 'all 0.3s' }} />
                        <text x={x + barW + 3 + barW / 2} y={85 - issH} fontSize="7" fill="var(--text-secondary)" textAnchor="middle" fontFamily="var(--font-mono)">{m.issue}</text>

                        {/* Month label */}
                        <text x={x + barW + 1.5} y="105" fontSize="8" fill="var(--text-tertiary)" textAnchor="middle" fontFamily="var(--font-body)">
                          {m.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Panel C: Monthly Executive Insights */}
            <div style={css(`background:var(--surface-card); border:1px solid var(--border-subtle); border-radius:var(--radius-md); box-shadow:var(--shadow-sm); padding:16px; display:flex; flex-direction:column;`)}>
              <div style={css(`font:var(--type-card-title); color:var(--text-primary); margin-bottom:14px;`)}>
                สรุปผลวิเคราะห์ & ข้อเสนอแนะเชิงบริหารคลังน้ำยา (Executive Insights)
              </div>
              {/* These bullets were --brand-700, which is the fill role: the
                  token that paints a button, not one that can be read as type
                  on the dark surface — styles.css says so where it defines
                  --brand-ink for exactly this. At 2.4:1 they were all but
                  invisible and the three findings ran together as one block of
                  text. The ink step is the same colour's readable weight. */}
              <div style={css(`display:flex; flex-direction:column; gap:12px; font:var(--text-xs)/1.5 var(--font-body); color:var(--text-secondary); justify-content:center; flex:1;`)}>
                <div style={css(`display:flex; align-items:flex-start; gap:8px;`)}>
                  <span style={{ color: 'var(--brand-ink)', fontWeight: 'bold', marginTop: '2px' }}>•</span>
                  <span>หมวดหมู่ที่มีอัตราจ่ายใช้งานสะสมสูงสุดในขณะนี้ คือ <strong>กลุ่ม{insights.topCatLabel}</strong></span>
                </div>
                <div style={css(`display:flex; align-items:flex-start; gap:8px;`)}>
                  <span style={{ color: 'var(--brand-ink)', fontWeight: 'bold', marginTop: '2px' }}>•</span>
                  <span>ในช่วงเวลาที่วิเคราะห์นี้ มีจำนวนยอดรับเข้ารวม <strong>{insights.totalRecInRange.toLocaleString()} ชิ้น</strong> และมียอดเบิกจ่ายใช้งานสะสม <strong>{insights.totalIssueInRange.toLocaleString()} ชิ้น</strong></span>
                </div>
                <div style={css(`display:flex; align-items:flex-start; gap:8px;`)}>
                  <span style={{ color: 'var(--brand-ink)', fontWeight: 'bold', marginTop: '2px' }}>•</span>
                  <span>ปัจจุบันตรวจพบรายการน้ำยาต่ำกว่าจุดสั่งซื้อซ้ำสะสม <strong>{insights.lowStockCount} รายการ</strong> ควรออกเอกสารสั่งจัดหาตามเกณฑ์จัดจัดซื้อด่วน</span>
                </div>
                <div style={css(`display:flex; align-items:flex-start; gap:8px; padding-top:6px; border-top:1px dashed var(--border-subtle);`)}>
                  <span style={{ color: 'var(--red-700)', fontWeight: 'bold', marginTop: '2px' }}>⚠️</span>
                  <span>พบน้ำยาเคมีหมดอายุคาคลังสะสม <strong>{insights.expiredQty} กล่อง/ชิ้น</strong> (จาก {insights.expiredLotsCount} Lot) คิดเป็น <strong>อัตราความสูญเสียคลัง (Waste Rate) {insights.wasteRate}%</strong> ควรปรับปริมาณสั่งซื้อขั้นต่ำเพื่อลดของเสีย</span>
                </div>
                
                {/* KPI Glossary */}
                <div style={css(`background:rgba(43,166,198,0.05); border:1px dashed var(--border-subtle); border-radius:var(--radius-md); padding:10px 12px; font-size:11px; color:var(--text-secondary); margin-top:6px; display:flex; flex-direction:column; gap:4px;`)}>
                  <div style={css(`font-weight:bold; color:var(--brand-ink); display:flex; align-items:center; gap:4px;`)}>
                    💡 คำอธิบายดัชนีชี้วัดทางห้องปฏิบัติการ (KPI Glossary)
                  </div>
                  <div style={css(`line-height:1.45; color:var(--text-tertiary);`)}>
                    • <strong>Turnover % (อัตราหมุนเวียนกลุ่มงาน):</strong> ดัชนีวัดความเร็วในการใช้สินค้าเทียบสต็อกสะสม คำนวณจาก: [ยอดเบิกจ่าย / (ยอดคงคลัง + ยอดเบิกจ่าย) × 100]<br />
                    • <strong>Waste Rate (อัตราส่วนความสูญเสีย):</strong> ดัชนีแสดงความสูญเสียของของเสื่อมสภาพคาคลัง คำนวณจาก: [ยอดน้ำยาหมดอายุสะสม / ยอดคงคลังสะสมทั้งหมด × 100]
                  </div>
                </div>
              </div>
            </div>
            
            {/* Panel D: Inventory Optimization.
                grid-column spans the full width on purpose: this is the third
                item in a two-column grid, so without it the panel sits in
                column one and leaves the right half of the screen blank. */}
            <div style={css(`grid-column:1/-1; background:var(--surface-card); border:1px solid var(--border-subtle); border-radius:var(--radius-md); box-shadow:var(--shadow-sm); padding:22px 24px; display:flex; flex-direction:column; gap:16px; margin-top:20px;`)}>
              <div style={css(`font:var(--type-card-title); color:var(--text-primary); display:flex; align-items:center; gap:8px;`)}>
                <span>✨ ระบบแนะนำการเพิ่มประสิทธิภาพคลัง (Inventory Optimization & Safety Stock Suggestions)</span>
              </div>
              <p style={css(`font:var(--text-xs)/1.5 var(--font-body); color:var(--text-secondary); margin:0;`)}>
                ระบบจะวิเคราะห์ประวัติการเบิกจ่ายจริงในช่วง 90 วันที่ผ่านมา เพื่อประเมินหาจุดความปลอดภัยต่ำสุดที่ควรจัดเก็บ (Safety Stock) และส่งสัญญาณเตือนน้ำยาที่เสี่ยงหมดอายุคาตู้เย็นจากการแช่ทิ้งไว้นานโดยไม่มีกิจกรรมการเคลื่อนไหว
              </p>

              <div style={css(`display:grid; grid-template-columns:repeat(auto-fit, minmax(320px, 1fr)); gap:20px;`)}>
                
                {/* 1. Dead Stock Section */}
                <div style={css(`background:var(--surface-sunken); border:1px solid var(--border-subtle); border-radius:var(--radius-md); padding:16px; display:flex; flex-direction:column; gap:12px;`)}>
                  <div style={css(`font:var(--fw-bold) var(--text-sm)/1.3 var(--font-display); color:var(--text-primary); display:flex; align-items:center; gap:7px;`)}>
                    <span>📦</span> {"น้ำยาแช่ตกค้างสะสม (Slow Moving / Dead Stock > 60 วัน)"}
                  </div>
                  
                  {(!deadStockReagents || deadStockReagents.length === 0) ? (
                    <div style={css(`display:flex; align-items:center; gap:8px; background:var(--white); padding:16px; border-radius:var(--radius-sm); border:1px solid var(--border-default); font-size:var(--text-xs); color:var(--green-700); font-weight:600;`)}>
                      <span>✅</span> ยอดเยี่ยม: ไม่พบน้ำยาแช่ตกค้างที่ไม่มีการเบิกใช้เกิน 60 วัน
                    </div>
                  ) : (
                    <div style={css(`overflow:auto; max-height:340px; border:1px solid var(--border-default); border-radius:var(--radius-sm); background:var(--white);`)}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
                        <thead>
                          <tr style={{ background: 'var(--slate-50)', borderBottom: '1px solid var(--border-default)' }}>
                            <th style={{ padding: '11px 12px' }}>ชื่อน้ำยา</th>
                            <th style={{ padding: '11px 12px', textAlign: 'center' }}>คงคลัง</th>
                            <th style={{ padding: '11px 12px', textAlign: 'right' }}>เบิกใช้ล่าสุด</th>
                          </tr>
                        </thead>
                        <tbody>
                          {deadStockReagents.map((item, idx) => (
                            <tr key={idx} style={{ borderBottom: idx < deadStockReagents.length - 1 ? '1px solid var(--border-subtle)' : 'none' }}>
                              <td style={{ padding: '11px 12px', fontWeight: '600' }}>
                                <div>{item.th}</div>
                                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '2px' }}>{item.en} ({item.code})</div>
                              </td>
                              <td style={{ padding: '11px 12px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '14px' }}>{item.onHand} {item.unit}</td>
                              <td style={{ padding: '11px 12px', textAlign: 'right', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>{item.lastIssueDate}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* 2. Dynamic Min Suggestions Section */}
                <div style={css(`background:var(--surface-sunken); border:1px solid var(--border-subtle); border-radius:var(--radius-md); padding:16px; display:flex; flex-direction:column; gap:12px;`)}>
                  <div style={css(`font:var(--fw-bold) var(--text-sm)/1.3 var(--font-display); color:var(--text-primary); display:flex; align-items:center; gap:7px;`)}>
                    <span>⚙️</span> คำแนะนำปรับจุดสั่งซื้อตามการใช้งานจริง (Dynamic Min Recommendations)
                  </div>

                  {(!dynamicMinSuggestions || dynamicMinSuggestions.length === 0) ? (
                    <div style={css(`display:flex; align-items:center; gap:8px; background:var(--white); padding:16px; border-radius:var(--radius-sm); border:1px solid var(--border-default); font-size:var(--text-xs); color:var(--brand-800); font-weight:600;`)}>
                      <span>✅</span> ทุกรายการมีจุดสั่งซื้อสั่งขั้นต่ำสอดคล้องกับอัตราการใช้งานจริงแล้ว
                    </div>
                  ) : (
                    <div style={css(`overflow:auto; max-height:340px; border:1px solid var(--border-default); border-radius:var(--radius-sm); background:var(--white);`)}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
                        <thead>
                          <tr style={{ background: 'var(--slate-50)', borderBottom: '1px solid var(--border-default)' }}>
                            <th style={{ padding: '11px 12px' }}>ชื่อน้ำยา</th>
                            <th style={{ padding: '11px 12px', textAlign: 'center' }}>ค่า Min เดิม</th>
                            <th style={{ padding: '11px 12px', textAlign: 'center', color: 'var(--brand-800)' }}>แนะนำ</th>
                            <th style={{ padding: '11px 12px', textAlign: 'right' }}>คำแนะนำ</th>
                          </tr>
                        </thead>
                        <tbody>
                          {dynamicMinSuggestions.map((item, idx) => {
                            const isIncrease = item.direction === 'increase';
                            return (
                              <tr key={idx} style={{ borderBottom: idx < dynamicMinSuggestions.length - 1 ? '1px solid var(--border-subtle)' : 'none' }}>
                                <td style={{ padding: '11px 12px', fontWeight: '600' }}>
                                  <div>{item.th}</div>
                                  <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '2px' }}>ใช้เฉลี่ย {item.avgMonthly} {item.unit}/ด.</div>
                                </td>
                                <td style={{ padding: '11px 12px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '14px' }}>{item.currentMin}</td>
                                <td style={{ padding: '11px 12px', textAlign: 'center', fontWeight: 'bold', fontSize: '15px', color: isIncrease ? 'var(--red-700)' : 'var(--green-700)', fontFamily: 'var(--font-mono)' }}>{item.recommendedMin}</td>
                                <td style={{ padding: '11px 12px', textAlign: 'right', fontWeight: 'bold', color: isIncrease ? 'var(--amber-700)' : 'var(--green-700)', whiteSpace: 'nowrap' }}>
                                  {isIncrease ? '📈 ควรเพิ่ม Min' : '📉 ควรลด Min'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Category Stats Table */}
        {activeReportTab === 'category' && (
          <div className="tab-fade-in" style={css(`width:100%;`)}>
            {/* Panel A: Category Overview Table */}
            <div style={css(`background:var(--surface-card); border:1px solid var(--border-subtle); border-radius:var(--radius-md); box-shadow:var(--shadow-sm); overflow:hidden; display:flex; flex-direction:column;`)}>
              <div style={css(`padding:12px 16px; border-bottom:1px solid var(--border-subtle); font:var(--type-card-title); color:var(--text-primary); background:var(--surface-sunken);`)}>
                สรุปสถานะคลังแยกรายหมวดหมู่
              </div>
              <div style={css(`flex:1; overflow-x:auto;`)}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-2xs)', fontFamily: 'var(--font-body)' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-default)', background: 'var(--surface-sunken)' }}>
                      <th style={{ padding: '10px 12px', textAlign: 'left', color: 'var(--text-tertiary)', fontWeight: '600' }}>หมวดหมู่</th>
                      <th style={{ padding: '10px 12px', textAlign: 'center', color: 'var(--text-tertiary)', fontWeight: '600' }}>ชนิดน้ำยา</th>
                      <th style={{ padding: '10px 12px', textAlign: 'right', color: 'var(--text-tertiary)', fontWeight: '600' }}>คงคลัง</th>
                      <th style={{ padding: '10px 12px', textAlign: 'right', color: 'var(--text-tertiary)', fontWeight: '600' }}>เบิกสะสม</th>
                      <th style={{ padding: '10px 12px', textAlign: 'right', color: 'var(--text-tertiary)', fontWeight: '600' }}>หมุนเวียน %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {catStats.map((s, idx) => (
                      <tr key={idx} className="qrow" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '10px 12px', fontWeight: 'bold', color: 'var(--text-primary)' }}>{getCategoryLabel(s.cat)} <span style={{ fontWeight: 500, color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)', fontSize: '0.9em' }}>({s.cat})</span></td>
                        <td style={{ padding: '10px 12px', textAlign: 'center', color: 'var(--text-secondary)' }}>{s.types} ชนิด</td>
                        <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '600', color: 'var(--text-primary)' }}>{s.stock}</td>
                        <td style={{ padding: '10px 12px', textAlign: 'right', color: 'var(--text-secondary)' }}>{s.issue}</td>
                        <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 'bold', color: 'var(--brand-700)' }}>{s.turnover}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

          {/* Panel D: Critical Reorder List */}
          <div style={css(`background:var(--surface-card); border:1px solid var(--border-subtle); border-radius:var(--radius-md); box-shadow:var(--shadow-sm); overflow:hidden; display:flex; flex-direction:column;`)}>
            <div style={css(`padding:12px 16px; border-bottom:1px solid var(--border-subtle); font:var(--type-card-title); color:var(--text-primary); background:var(--surface-sunken); display:flex; justify-content:space-between; align-items:center;`)}>
              <span>รายการเตือนจัดซื้อด่วน (Critical Reorders)</span>
              {criticalReorders.length > 0 && (
                <span style={css(`background:var(--red-100); color:var(--red-700); font:var(--fw-bold) var(--text-3xs)/1 var(--font-mono); padding:2px 8px; border-radius:var(--radius-pill);`)}>
                  {criticalReorders.length} รายการ
                </span>
              )}
            </div>
            <div style={css(`flex:1; overflow-y:auto; overflow-x:auto; max-height:220px;`)}>
              {criticalReorders.length > 0 ? (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-2xs)', fontFamily: 'var(--font-body)' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-default)', background: 'rgba(0,0,0,0.02)' }}>
                      <th style={{ padding: '8px 12px', textAlign: 'left', color: 'var(--text-tertiary)', fontWeight: '600' }}>รหัส / ชื่อน้ำยา</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--text-tertiary)', fontWeight: '600' }}>คงคลัง</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--text-tertiary)', fontWeight: '600' }}>เกณฑ์ Min</th>
                      <th style={{ padding: '8px 12px', textAlign: 'left', color: 'var(--text-tertiary)', fontWeight: '600' }}>ผู้จัดจำหน่าย</th>
                    </tr>
                  </thead>
                  <tbody>
                    {criticalReorders.map((r, idx) => (
                      <tr key={idx} className="qrow" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '8px 12px', fontWeight: '500', color: 'var(--text-primary)' }}>
                          {r.th}
                        </td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 'bold', color: 'var(--red-700)', fontFamily: 'var(--font-mono)' }}>{r.onHand} {r.unit}</td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>{r.min} {r.unit}</td>
                        <td style={{ padding: '8px 12px', color: 'var(--text-secondary)' }}>{r.supplier}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div style={css(`display:flex; flex-direction:column; align-items:center; justify-content:center; padding:36px 16px; text-align:center; color:var(--text-secondary); gap:8px;`)}>
                  <span style={css(`font-size:24px;`)}>✅</span>
                  <div style={css(`font-weight:600; font-size:var(--text-xs); color:var(--green-700);`)}>คลังสินค้าปลอดภัยทั้งหมด</div>
                  <div style={css(`font-size:var(--text-3xs); color:var(--text-tertiary);`)}>ไม่มีรายการน้ำยาตัวใดต่ำกว่าจุดแจ้งเตือนในขณะนี้</div>
                </div>
              )}
            </div>
          </div>

        </div>

      {/* Printable PDF Report Template */}
      <div className="print-report-container" style={{ display: 'none' }}>
        <div className="report-header" style={{ display: 'flex', alignItems: 'center', gap: '15px', borderBottom: '2px solid #000000', paddingBottom: '12px', marginBottom: '15px', textAlign: 'left' }}>
          <div style={{ width: '55px', height: '55px', borderRadius: '50%', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1.5px solid #000000', flexShrink: 0 }}>
            <img src="/assets/tuh_lab_logo.jpg" alt="TUH Logo" style={{ width: '102%', height: '102%', objectFit: 'cover', borderRadius: '50%' }} />
          </div>
          <div style={css(`flex:1; text-align:left;`)}>
            <h1 style={css(`margin:0; font-size:15px; font-weight:bold; color:#000; font-family:var(--font-display);`)}>โรงพยาบาลธรรมศาสตร์เฉลิมพระเกียรติ</h1>
            <h2 style={css(`margin:1px 0 0; font-size:10px; font-weight:normal; color:#444;`)}>Thammasat University Hospital Laboratory Center</h2>
            <h3 style={css(`margin:6px 0 0; font-size:12px; font-weight:bold; color:#111;`)}>รายงานสถิติดัชนีชี้วัดประสิทธิภาพคลังน้ำยาแล็บ (KPI Dashboard Report)</h3>
            <p style={css(`margin:3px 0 0; font-size:9px; color:#555;`)}>
              ช่วงเวลาวิเคราะห์: {(() => {
                const getThaiDate = (dStr) => {
                  if (!dStr) return '';
                  return new Date(dStr).toLocaleDateString('th-TH', { year: 'numeric', month: '2-digit', day: '2-digit' });
                };
                if (startDate && endDate) {
                  return `${getThaiDate(startDate)} ถึง ${getThaiDate(endDate)}`;
                } else if (startDate) {
                  return `เริ่มต้น ${getThaiDate(startDate)}`;
                } else if (endDate) {
                  return `ถึง ${getThaiDate(endDate)}`;
                }
                const n = selectedMonths.length;
                return `ย้อนหลัง ${n} เดือน (${getThaiDate(selectedMonths[0].prefix + '-01')} ถึง ${getThaiDate(new Date().toISOString().slice(0, 10))})`;
              })()} 
              &nbsp;· พิมพ์เอกสารเมื่อ: {new Date().toLocaleDateString('th-TH', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })} น. · ผู้พิมพ์: {user.name}
            </p>
          </div>
        </div>

        {/* Printable KPI row: the four on screen plus received and issued in
            the period, so page 1 states the period's movement up front. */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '6px', marginBottom: '10px' }}>
          {[...kpis.map(k => ({ value: k.value, label: k.label })),
            { value: rpt.totalRec.toLocaleString(), label: 'รับเข้าในช่วง (หน่วย)' },
            { value: rpt.totalIssue.toLocaleString(), label: 'เบิกจ่ายในช่วง (หน่วย)' }].map((k, idx) => (
            <div key={idx} style={{ border: '1px solid #cccccc', borderRadius: '4px', padding: '6px 4px', textAlign: 'center' }}>
              <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#000' }}>{k.value}</div>
              <div style={{ fontSize: '8px', color: '#555' }}>{k.label}</div>
            </div>
          ))}
        </div>

        {/* Key points first, so the page opens with the conclusion */}
        <div style={{ border: '1px solid #cccccc', borderRadius: '4px', padding: '8px 10px', fontSize: '9.5px', color: '#333', marginBottom: '10px', pageBreakInside: 'avoid' }}>
          <h4 style={{ margin: '0 0 4px 0', fontSize: '11px', fontWeight: 'bold', color: '#000' }}>สรุปสาระสำคัญ</h4>
          <p style={{ margin: '2px 0' }}>• รับเข้า <strong>{rpt.totalRec.toLocaleString()}</strong> หน่วย ({rpt.recCount} ครั้ง) · เบิกจ่าย <strong>{rpt.totalIssue.toLocaleString()}</strong> หน่วย ({rpt.issueCount} ครั้ง) จาก <strong>{rpt.byReagent.length}</strong> รายการน้ำยา</p>
          {rpt.byReagent[0] && <p style={{ margin: '2px 0' }}>• เบิกใช้มากที่สุด: <strong>{rpt.byReagent.slice().sort((x, y) => y.qty - x.qty).slice(0, 3).map(r => `${r.name} (${r.qty} ${r.unit})`).join(', ')}</strong></p>}
          <p style={{ margin: '2px 0' }}>• น้ำยาต่ำกว่าระดับต่ำสุด (Min) <strong>{insights.lowStockCount} รายการ</strong> · Lot ใกล้หมดอายุ <strong>{kpis[1].value} Lot</strong></p>
          <p style={{ margin: '2px 0' }}>• น้ำยาหมดอายุค้างคลัง <strong>{insights.expiredQty} หน่วย</strong> ({insights.expiredLotsCount} Lot · คิดเป็น <strong>{insights.wasteRate}%</strong> ของคงคลัง)</p>
        </div>

        {/* Row 1: by kind | monthly movement */}
        <div className="print-grid">
          <div className="print-chart-box">
            <h4 style={{ margin: '0 0 6px 0', fontSize: '11px', fontWeight: 'bold', color: '#000' }}>สรุปตามประเภท</h4>
            <table className="report-table report-compact" style={{ margin: 0 }}>
              <thead>
                <tr>
                  <th>ประเภท</th>
                  <th style={{ textAlign: 'right' }}>รายการ</th>
                  <th style={{ textAlign: 'right' }}>คงคลัง</th>
                  <th style={{ textAlign: 'right' }}>เบิกใช้</th>
                  <th style={{ textAlign: 'right' }}>Turnover</th>
                </tr>
              </thead>
              <tbody>
                {rpt.byKind.map(k => (
                  <tr key={k.kind}>
                    <td><strong>{k.label}</strong></td>
                    <td style={{ textAlign: 'right' }}>{k.types}</td>
                    <td style={{ textAlign: 'right' }}>{k.stock}</td>
                    <td style={{ textAlign: 'right' }}>{k.issue}</td>
                    <td style={{ textAlign: 'right', fontWeight: 'bold' }}>{k.turnover}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="print-chart-box">
            <h4 style={{ margin: '0 0 4px 0', fontSize: '11px', fontWeight: 'bold', color: '#000' }}>รับเข้า (เทา) vs เบิกใช้ (ดำ) รายเดือน</h4>
            <svg width="240" height="70" style={{ overflow: 'visible', display: 'block', margin: '4px auto 10px' }}>
              <line x1="20" y1="60" x2="230" y2="60" stroke="#cccccc" />
              {monthlyData.map((m, idx) => {
                const printColWidth = 200 / Math.max(monthlyData.length, 1);
                const printBarW = Math.max(3, printColWidth * 0.25);
                const x = 26 + idx * printColWidth;
                const recH = getBarHeight(m.rec) * 0.5;
                const issH = getBarHeight(m.issue) * 0.5;
                return (
                  <g key={idx}>
                    <rect x={x} y={60 - recH} width={printBarW} height={recH} fill="#888888" />
                    <rect x={x + printBarW + 2} y={60 - issH} width={printBarW} height={issH} fill="#000000" />
                    <text x={x + printBarW} y="70" fontSize="6" textAnchor="middle" fill="#444444" style={{ fontFamily: 'var(--font-body)' }}>{m.label}</text>
                  </g>
                );
              })}
            </svg>
            <table className="report-table report-compact" style={{ margin: 0 }}>
              <thead>
                <tr><th>เดือน</th>{monthlyData.map((m, i) => <th key={i} style={{ textAlign: 'right' }}>{m.label}</th>)}</tr>
              </thead>
              <tbody>
                <tr><td>รับเข้า</td>{monthlyData.map((m, i) => <td key={i} style={{ textAlign: 'right' }}>{m.rec}</td>)}</tr>
                <tr><td>เบิกใช้</td>{monthlyData.map((m, i) => <td key={i} style={{ textAlign: 'right', fontWeight: 'bold' }}>{m.issue}</td>)}</tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Row 2: top issued | by person */}
        <div className="print-grid">
          <div className="print-chart-box">
            <h4 style={{ margin: '0 0 6px 0', fontSize: '11px', fontWeight: 'bold', color: '#000' }}>เบิกใช้มากที่สุด 10 อันดับ</h4>
            <table className="report-table report-compact" style={{ margin: 0 }}>
              <thead><tr><th>#</th><th>ชื่อน้ำยา</th><th style={{ textAlign: 'right' }}>เบิกรวม</th><th style={{ textAlign: 'right' }}>ครั้ง</th></tr></thead>
              <tbody>
                {rpt.byReagent.slice().sort((x, y) => y.qty - x.qty).slice(0, 10).map((r, i) => (
                  <tr key={r.rid}><td>{i + 1}</td><td>{r.name}</td><td style={{ textAlign: 'right', fontWeight: 'bold' }}>{r.qty} {r.unit}</td><td style={{ textAlign: 'right' }}>{r.times}</td></tr>
                ))}
                {rpt.byReagent.length === 0 && <tr><td colSpan="4" style={{ textAlign: 'center' }}>ไม่มีการเบิกจ่ายในช่วงนี้</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="print-chart-box">
            <h4 style={{ margin: '0 0 6px 0', fontSize: '11px', fontWeight: 'bold', color: '#000' }}>สรุปตามผู้เบิกจ่าย</h4>
            <table className="report-table report-compact" style={{ margin: 0 }}>
              <thead><tr><th>ผู้เบิกจ่าย</th><th style={{ textAlign: 'right' }}>ครั้ง</th><th style={{ textAlign: 'right' }}>หน่วย</th><th style={{ textAlign: 'right' }}>สแกน QR</th></tr></thead>
              <tbody>
                {rpt.byPerson.map(p => (
                  <tr key={p.by}><td>{p.by}</td><td style={{ textAlign: 'right' }}>{p.times}</td><td style={{ textAlign: 'right', fontWeight: 'bold' }}>{p.qty}</td><td style={{ textAlign: 'right' }}>{p.times ? Math.round(p.qr / p.times * 100) : 0}%</td></tr>
                ))}
                {rpt.byPerson.length === 0 && <tr><td colSpan="4" style={{ textAlign: 'center' }}>—</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        {/* Issue history, condensed: one row per reagent rather than one per
            withdrawal (which ran to 45 pages). Allowed to break across pages
            so it starts on page 1; the header row repeats on each page. */}
        <div style={{ border: '1px solid #cccccc', borderRadius: '4px', padding: '8px 10px', fontSize: '9px', color: '#333', marginTop: '4px' }}>
          <h4 style={{ margin: '0 0 4px 0', fontSize: '11px', fontWeight: 'bold', color: '#000' }}>สรุปการเบิกจ่ายรายน้ำยาในช่วงเวลาวิเคราะห์ ({rpt.byReagent.length} รายการ · {rpt.issueCount} ครั้ง)</h4>
          {rpt.byReagent.length > 0 ? (
            <table className="report-table report-compact" style={{ width: '100%', margin: 0 }}>
              <thead>
                <tr>
                  <th>ชื่อน้ำยา</th>
                  <th>ประเภท</th>
                  <th style={{ textAlign: 'right' }}>เบิกรวม</th>
                  <th style={{ textAlign: 'right' }}>ครั้ง</th>
                  <th>Lot ที่ใช้</th>
                  <th>เบิกครั้งแรก</th>
                  <th>เบิกล่าสุด</th>
                </tr>
              </thead>
              <tbody>
                {rpt.byReagent.map(r => (
                  <tr key={r.rid}>
                    <td>{r.name}</td>
                    <td>{r.kindLabel}</td>
                    <td style={{ textAlign: 'right', fontWeight: 'bold', whiteSpace: 'nowrap' }}>{r.qty} {r.unit}</td>
                    <td style={{ textAlign: 'right' }}>{r.times}</td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{r.lots.length > 2 ? `${r.lots.slice(0, 2).join(', ')} +${r.lots.length - 2}` : r.lots.join(', ')}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{r.first}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{r.last}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p style={{ margin: 0, padding: '6px 0', color: '#666', textAlign: 'center' }}>ไม่มีข้อมูลการเบิกจ่ายน้ำยาในช่วงเวลาวิเคราะห์</p>
          )}
        </div>

        {/* Sign-off signatures */}
        <div style={css(`margin-top:35px; display:flex; justify-content:space-between; page-break-inside:avoid;`)}>
          <div style={css(`text-align:center; width:220px; font-size:10px; color:#333; display:flex; flex-direction:column; align-items:center; justify-content:flex-end;`)}>
            {user.signature ? (
              <img src={user.signature} alt="Reporter Signature" style={css(`max-height:36px; object-fit:contain; margin-bottom:4px;`)} />
            ) : (
              <p>ลงชื่อ.......................................................</p>
            )}
            <p style={css(`margin-top:6px; font-weight:bold;`)}>( {user.name} )</p>
            <p style={css(`margin-top:2px; color:#666;`)}>ผู้รายงาน ( {user.role} )</p>
          </div>
          <div style={css(`text-align:center; width:220px; font-size:10px; color:#333; display:flex; flex-direction:column; align-items:center; justify-content:flex-end;`)}>
            {/* Name and signature both from the section head's account (set in
                user management): it once printed this name over the store
                supervisor's signature. */}
            {(() => {
              const supervisorSig = sectionHead ? sectionHead.signature : null;
              return supervisorSig ? (
                <img src={supervisorSig} alt="Supervisor Signature" style={css(`max-height:36px; object-fit:contain; margin-bottom:4px;`)} />
              ) : (
                <p>ลงชื่อ.......................................................</p>
              );
            })()}
            <p style={css(`margin-top:6px; font-weight:bold;`)}>( {sectionHead ? sectionHead.name : '................................................'} )</p>
            <p style={css(`margin-top:2px; color:#666;`)}>หัวหน้าหมวดงานปฏิบัติการตรวจวินิจฉัยทางการแพทย์</p>
          </div>
        </div>
      </div>
    </>
  );
}
