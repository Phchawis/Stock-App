import React from 'react';
import { css } from '../css.js';
import { Input } from '../components/Input.jsx';
import { modalHeaderStyle, modalHeaderBadgeStyle, modalHeaderTitleStyle, modalHeaderSubtitleStyle, modalHeaderCloseStyle, modalHeaderResponsiveCSS } from '../theme.js';

export function IssueModal({ v }) {
  const {
    stop, ic, modalIssue, closeModal,
    iform, ifQty, submitIssue, saving,
    issuePlanRows, issueShort, issueHasPlan, issueUnit,
    scanQRCode, unlinkLot, selectReagentForIssue,
    activeLotsList, reagentsList, issueOnHand, issueFirstLots,
  } = v;

  const [currentStep, setCurrentStep] = React.useState(1);
  // Which way the last step change went, so the content slides forward into
  // step 2 and back into step 1. Empty on open: the modal has its own entrance.
  const [stepDir, setStepDir] = React.useState('');
  const goStep = (n) => {
    setStepDir(n > currentStep ? 'step-fwd' : n < currentStep ? 'step-back' : '');
    setCurrentStep(n);
  };

  React.useEffect(() => {
    if (!modalIssue) {
      setCurrentStep(1);
      setStepDir('');
    }
  }, [modalIssue]);

  // Camera is off by default — it only starts when the user opens the scan popup.
  const [showCamera, setShowCamera] = React.useState(false);
  const [cameraError, setCameraError] = React.useState(null);
  const [cameraReady, setCameraReady] = React.useState(false);
  const [justScanned, setJustScanned] = React.useState(false);
  const [manualCode, setManualCode] = React.useState('');
  const html5QrCodeRef = React.useRef(null);

  // Keep latest handler + form in refs so the scanner's success callback (created
  // once when the camera starts) always reads current values, not a stale snapshot.
  const scanRef = React.useRef(scanQRCode);
  scanRef.current = scanQRCode;
  const lotIdRef = React.useRef(iform.lotId);
  lotIdRef.current = iform.lotId;

  // Start/stop the live camera whenever the scan popup is opened/closed.
  React.useEffect(() => {
    if (!showCamera) return undefined;
    let active = true;
    setCameraError(null);
    setCameraReady(false);
    setJustScanned(false);

    const timer = setTimeout(async () => {
      if (!active) return;
      try {
        // Constructor options only pick the DECODER — they never touch
        // getUserMedia, so they cannot re-trigger the "เปิดกล้องไม่ได้" failure.
        // useBarCodeDetectorIfSupported switches to the browser's native,
        // hardware-accelerated BarcodeDetector where available (big speedup on
        // Android Chrome); browsers without it silently keep the JS decoder.
        // The scanner library is ~375KB — a third of the whole bundle — and is
        // only needed once someone actually opens the camera. Loading it here
        // instead of at module scope keeps it off the critical path for every
        // page load, including the many that never scan anything.
        const { Html5Qrcode } = await import('html5-qrcode');
        if (!active) return;
        const html5QrCode = new Html5Qrcode("qr-reader", {
          verbose: false,
          experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        });
        html5QrCodeRef.current = html5QrCode;
        // DO NOT add ANY extra getUserMedia constraints here. This user's iOS
        // Safari rejects the camera ("เปิดกล้องไม่ได้") the moment anything beyond
        // the bare { facingMode: "environment" } is passed — even a best-effort
        // { ideal } width/height, and even advanced focusMode. This plain form is
        // the one confirmed working on-device; keep it. Sharpness is handled by
        // guidance (hold ~15–20cm away) and the qrbox size below, not constraints.
        html5QrCode.start(
          { facingMode: "environment" },
          {
            fps: 30, // Higher frame-rate for faster scan reactions
            aspectRatio: 1.0,
            qrbox: (w, h) => {
              // Larger scanning viewfinder box (85% instead of 70%) to let camera focus naturally from a distance
              const s = Math.floor(Math.min(w, h) * 0.85);
              return { width: s, height: s };
            }
          },
          (msg) => {
            if (lotIdRef.current) return;
            const linked = scanRef.current(msg);
            if (linked) {
              if (navigator.vibrate) navigator.vibrate([800, 100, 800]);
              setJustScanned(true); // brief green success flash before the popup closes
              setTimeout(() => { 
                if (active) {
                  setShowCamera(false);
                  goStep(2);
                }
              }, 550);
            }
          },
          () => {}
        ).then(() => {
          if (active) setCameraReady(true);
          // Safely apply advanced browser camera autofocus/zoom constraints
          try {
            const videoElem = document.querySelector("#qr-reader video");
            if (videoElem && videoElem.srcObject) {
              const tracks = videoElem.srcObject.getVideoTracks();
              if (tracks && tracks.length > 0) {
                const track = tracks[0];
                const capabilities = typeof track.getCapabilities === "function" ? track.getCapabilities() : {};
                const advanced = {};

                // Attempt continuous autofocus
                if (capabilities.focusMode && capabilities.focusMode.includes("continuous")) {
                  advanced.focusMode = "continuous";
                } else if (capabilities.focusMode && capabilities.focusMode.includes("macro")) {
                  advanced.focusMode = "macro";
                }

                // If zoom is supported, apply a slight 1.25x zoom to aid focusing on small tubes
                if (capabilities.zoom) {
                  const minZoom = capabilities.zoom.min || 1;
                  const maxZoom = capabilities.zoom.max || 1;
                  const targetZoom = Math.min(minZoom * 1.25, maxZoom);
                  advanced.zoom = targetZoom;
                }

                if (Object.keys(advanced).length > 0) {
                  track.applyConstraints({ advanced: [advanced] }).catch(err => {
                    console.warn("Could not apply advanced video constraints:", err);
                  });
                }
              }
            }
          } catch (e) {
            console.warn("Error setting up video constraints:", e);
          }
        }).catch((err) => {
          if (active) {
            console.error('Camera start error:', err);
            setCameraError('ไม่สามารถเปิดกล้องได้ (โปรดอนุญาตสิทธิ์กล้องในเบราว์เซอร์)');
          }
        });
      } catch (e) {
        if (active) setCameraError('ไม่สามารถเริ่มต้นระบบกล้องได้');
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
      const scanner = html5QrCodeRef.current;
      if (scanner) {
        if (scanner.isScanning) scanner.stop().catch((e) => console.log('Failed to stop camera:', e));
        html5QrCodeRef.current = null;
      }
    };
  }, [showCamera]);

  // Close the camera popup automatically if the whole issue modal closes.
  React.useEffect(() => {
    if (!modalIssue && showCamera) setShowCamera(false);
  }, [modalIssue, showCamera]);

  if (!modalIssue) return null;

  const selectedReagentObj = reagentsList.find(r => r.id === +iform.rid);
  const linkedLotObj = activeLotsList.find(l => l.id === +iform.lotId);
  // A sooner-expiring lot is still in stock: this one cannot be issued yet.
  const mustIssueFirst = issueFirstLots.length > 0;
  const cannotSubmit = !iform.qty || +iform.qty <= 0 || !!issueShort || mustIssueFirst;

  const cornerStyle = (top, left, right, bottom, scanned) => css(`
    position: absolute;
    width: 26px;
    height: 26px;
    border-color: ${scanned ? 'var(--green-600)' : 'var(--brand-500)'};
    border-style: solid;
    border-width: ${top ? '3px' : '0'} ${right ? '3px' : '0'} ${bottom ? '3px' : '0'} ${left ? '3px' : '0'};
    border-top-left-radius: ${top && left ? '8px' : '0'};
    border-top-right-radius: ${top && right ? '8px' : '0'};
    border-bottom-left-radius: ${bottom && left ? '8px' : '0'};
    border-bottom-right-radius: ${bottom && right ? '8px' : '0'};
    top: ${top ? '14px' : 'auto'};
    bottom: ${bottom ? '14px' : 'auto'};
    left: ${left ? '14px' : 'auto'};
    right: ${right ? '14px' : 'auto'};
    filter: drop-shadow(0 0 6px ${scanned ? 'rgba(56,182,115,.7)' : 'rgba(91,192,217,.65)'});
    transition: border-color var(--dur-base) var(--ease-out), filter var(--dur-base) var(--ease-out);
    pointer-events: none;
  `);

  const localStyle = `
    .modal-footer-responsive {
      padding: 14px 22px;
      border-top: 1px solid var(--border-subtle);
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      background: var(--slate-50);
    }
    .lot-code-row {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 8px;
      align-items: flex-end;
    }
    @media (max-width: 640px) {
      .lot-code-row {
        grid-template-columns: 1fr !important;
      }
      .lot-code-row .lot-code-confirm {
        width: 100% !important;
        height: 40px !important;
      }
    }
    @media (max-width: 768px) {
      .modal-footer-responsive {
        flex-direction: column !important;
        gap: 8px !important;
        padding: 16px !important;
      }
      .modal-footer-responsive button {
        width: 100% !important;
        padding: 12px 18px !important;
        font-size: 15px !important;
      }
    }
  `;

  return (
    <>
      <style>{localStyle}</style>
      <div className="ov-in stock-modal-overlay" onClick={closeModal} style={css(`position:fixed; inset:0; background:rgba(24,27,42,.46); z-index:50; display:grid; place-items:center; padding:24px; --brand-700:#006884; --brand-800:#008276; --brand-600:#004F4B; --brand-500:#33A593; --brand-400:#70C4B4; --brand-100:rgba(0,104,132,0.18); --brand-50:rgba(0,104,132,0.10); --glow-brand-soft:0 6px 18px -8px rgba(0,104,132,0.30); --accent-700:#C2422A; --accent-800:#A31621; --accent-600:#C2422A; --accent-500:#DD5236; --accent-400:#EC6647; --accent-100:rgba(236,102,71,0.18); --accent-50:rgba(236,102,71,0.10); --glow-accent:0 6px 18px -8px rgba(236,102,71,0.30);`)}>
        <div className="tt-in theme-light-scope stock-modal" onClick={stop} style={css(`width:min(720px,96vw); max-height:92vh; overflow-y:auto; background:var(--surface-card); border-radius:var(--radius-lg); box-shadow:var(--shadow-lg); border:2px solid #b2d1da; --surface-card:#e0ecf0; --text-primary:#10222a; --text-secondary:#2d444e; --text-tertiary:#526d79; --border-subtle:#b2d1da; --border-default:#b2d1da; --border-strong:#b2d1da; --slate-50:#d1e2e6; --slate-100:#b2d1da; --slate-200:#9abdc6;`)}>
          
          {/* Header */}
          <style>{modalHeaderResponsiveCSS}</style>
          <div className="tuh-mhead" style={css(modalHeaderStyle)}>
            <span className="tuh-mhead-badge" style={css(modalHeaderBadgeStyle)}>
              {ic.issue}
            </span>
            <div style={css(`flex:1; min-width:0;`)}>
              <div className="tuh-mhead-title" style={css(modalHeaderTitleStyle)}>เบิกจ่ายน้ำยาห้องปฏิบัติการ</div>
              <div className="tuh-mhead-sub" style={css(modalHeaderSubtitleStyle)}>ทำรายการเบิกจ่ายสารเคมีและน้ำยาโดยอิงเกณฑ์หมดอายุก่อน–เบิกก่อน</div>
            </div>
            <button
              onClick={closeModal}
              aria-label="ปิดหน้าต่าง"
              style={css(modalHeaderCloseStyle)}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,.55)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,.32)'; }}
            >
              {ic.close}
            </button>
          </div>

          {/* Step Progress Header */}
          <div style={css(`padding:14px 22px 4px; display:flex; justify-content:space-between; align-items:center;`)}>
            <div style={css(`display:flex; align-items:center; gap:8px;`)}>
              <span style={css(`width:22px; height:22px; border-radius:50%; background:${currentStep >= 1 ? 'var(--brand-700)' : 'var(--slate-200)'}; color:${currentStep >= 1 ? '#fff' : 'var(--text-secondary)'}; display:grid; place-items:center; font:var(--fw-bold) 11px/1 var(--font-mono);`)}>1</span>
              <span style={css(`font:var(--fw-bold) var(--text-3xs)/1 var(--font-body); color:${currentStep === 1 ? 'var(--text-primary)' : 'var(--text-secondary)'};`)}>สแกน / ระบุ Lot</span>
            </div>
            <div style={css(`height:1px; flex:1; background:var(--border-subtle); margin:0 16px;`)} />
            <div style={css(`display:flex; align-items:center; gap:8px;`)}>
              <span style={css(`width:22px; height:22px; border-radius:50%; background:${currentStep >= 2 ? 'var(--brand-700)' : 'var(--slate-200)'}; color:${currentStep >= 2 ? '#fff' : 'var(--text-secondary)'}; display:grid; place-items:center; font:var(--fw-bold) 11px/1 var(--font-mono);`)}>2</span>
              <span style={css(`font:var(--fw-bold) var(--text-3xs)/1 var(--font-body); color:${currentStep === 2 ? 'var(--text-primary)' : 'var(--text-secondary)'};`)}>ระบุจำนวนเบิก</span>
            </div>
          </div>

          {/* Form Body */}
          <div style={css(`padding:14px 22px 20px; display:flex; flex-direction:column; gap:16px; min-height:280px; justify-content:flex-start;`)}>
            
            {/* STEP 1: SCAN LOT OR SEARCH BY REAGENT NAME */}
            {currentStep === 1 && (
              <div className={stepDir || undefined} style={css(`display:flex; flex-direction:column; gap:14px;`)}>
                <div style={css(`font:var(--text-2xs)/1.4 var(--font-body); color:var(--text-secondary); text-align:center; padding:0 8px;`)}>
                  กรุณาสแกน QR Code หรือระบุรหัส Lot ของน้ำยาเคมีเพื่อทำรายการเบิกจ่าย
                </div>

                {/* Scan box container */}
                <div style={css(`display:flex; flex-direction:column; gap:12px; border:1px solid var(--border-subtle); border-radius:var(--radius-md); padding:14px; background:var(--surface-sunken);`)}>
                  {iform.lotId ? (
                    <div style={{
                      background: 'rgba(56,182,115,.12)',
                      border: '1px solid var(--green-700)',
                      borderRadius: 'var(--radius-md)',
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ display: 'grid', placeItems: 'center', color: 'var(--green-700)' }}>
                          {ic.shield || ic.check}
                        </span>
                        <div style={{ font: 'var(--text-xs)/1.3 var(--font-body)' }}>
                          <div style={{ fontWeight: 'bold', color: 'var(--green-700)' }}>เชื่อมโยง Lot สำเร็จ!</div>
                          <div style={{ font: 'var(--text-3xs)/1 var(--font-mono)', color: 'var(--text-secondary)', marginTop: 2 }}>
                            น้ำยา: <strong style={{ color: 'var(--text-primary)' }}>{selectedReagentObj ? selectedReagentObj.th : ''}</strong> · Lot: <strong style={{ color: 'var(--text-primary)' }}>{linkedLotObj ? linkedLotObj.lot : ''}</strong> (คงเหลือ {linkedLotObj ? linkedLotObj.qty : 0} {selectedReagentObj ? selectedReagentObj.unit : ''})
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={unlinkLot}
                        style={css(`background:transparent; border:1px solid var(--border-default); border-radius:var(--radius-sm); padding:4px 8px; font:var(--fw-medium) var(--text-2xs)/1.2 var(--font-body); color:var(--text-secondary); cursor:pointer; white-space:nowrap; flex-shrink:0;`)}
                        onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--red-700)'; e.currentTarget.style.color = 'var(--red-700)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-default)'; e.currentTarget.style.color = 'var(--text-secondary)'; }}
                      >
                        ยกเลิก
                      </button>
                    </div>
                  ) : null}

                  <div className="lot-code-row">
                    <Input
                      label="รหัส Lot หรือสแกน QR Code"
                      placeholder="ป้อนรหัส เช่น G2407A หรือสแกนบาร์โค้ด..."
                      value={manualCode}
                      onChange={(e) => setManualCode(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && manualCode.trim()) {
                          const linked = scanQRCode(manualCode);
                          if (linked) {
                            setManualCode('');
                            goStep(2);
                          }
                        }
                      }}
                      style={{ flex: 1 }}
                      suffix={
                        <button
                          type="button"
                          onClick={() => setShowCamera(true)}
                          title="สแกน QR Code ด้วยกล้อง"
                          style={css(`display:grid; place-items:center; width:30px; height:30px; border:none; border-radius:var(--radius-sm); background:transparent; cursor:pointer; color:var(--brand-700); margin-right:-4px;`)}
                        >
                          {ic.qr}
                        </button>
                      }
                    />
                    <button
                      type="button"
                      className="lot-code-confirm"
                      onClick={() => {
                        if (manualCode.trim()) {
                          const linked = scanQRCode(manualCode);
                          if (linked) {
                            setManualCode('');
                            goStep(2);
                          }
                        }
                      }}
                      style={css(`background:var(--brand-700); color:#fff; border:none; border-radius:var(--radius-md); padding:0 14px; height:40px; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); cursor:pointer; display:flex; align-items:center; justify-content:center; white-space:nowrap; flex-shrink:0;`)}
                    >
                      ยืนยัน
                    </button>
                  </div>
                </div>

              </div>
            )}

            {/* STEP 2: SELECT LOT / SCAN */}
            {/* STEP 2: QUANTITY & CONFIRMATION */}
            {currentStep === 2 && selectedReagentObj && (
              <div className={stepDir || undefined} style={css(`display:flex; flex-direction:column; gap:14px;`)}>
                <div style={css(`background:var(--slate-50); border:1px solid var(--border-subtle); border-radius:var(--radius-md); padding:12px 14px; display:flex; flex-direction:column; gap:6px; font:var(--text-xs)/1.3 var(--font-body);`)}>
                  <div className="issue-summary-line" style={css(`display:flex; justify-content:space-between;`)}>
                    <div>น้ำยาที่เบิก: <strong style={css(`color:var(--text-primary);`)}>{selectedReagentObj.th}</strong></div>
                    <div style={css(`font-family:var(--font-mono);`)}>คงเหลือในคลัง: {issueOnHand} {selectedReagentObj.unit}</div>
                  </div>
                  <div className="issue-summary-line" style={css(`display:flex; justify-content:space-between; border-top:1px dashed var(--border-subtle); padding-top:6px;`)}>
                    <div>ล็อตเบิกจ่าย: <strong style={css(`color:${linkedLotObj ? 'var(--green-700)' : 'var(--text-primary)'};`)}>{linkedLotObj ? `Lot ${linkedLotObj.lot}` : 'จัดสรรล็อตหมดอายุก่อนอัตโนมัติ (FEFO)'}</strong></div>
                    {linkedLotObj && <div style={css(`font-family:var(--font-mono);`)}>คงเหลือในล็อต: {linkedLotObj.qty} {selectedReagentObj.unit}</div>}
                  </div>
                </div>

                {mustIssueFirst && (
                  <div role="alert" style={css(`background:var(--red-100); border:2px solid var(--red-600); border-radius:var(--radius-md); padding:14px; display:flex; flex-direction:column; gap:10px; color:var(--text-primary);`)}>
                    <div style={css(`font:var(--fw-bold) var(--text-md)/1.35 var(--font-body); color:var(--red-700);`)}>
                      ยังเบิก Lot นี้ไม่ได้ ต้องเบิก Lot ที่หมดอายุก่อนให้หมดก่อน
                    </div>
                    {issueFirstLots.map(l => (
                      <div key={l.id} style={css(`background:var(--white); border-radius:var(--radius-md); padding:10px 12px; display:flex; flex-wrap:wrap; justify-content:space-between; gap:4px 14px; font:var(--text-sm)/1.4 var(--font-body);`)}>
                        <strong style={css(`font-family:var(--font-mono);`)}>Lot {l.lot}</strong>
                        <span>หมดอายุ {l.expiry} ({l.dayLabel})</span>
                        <span>คงเหลือ <strong>{l.qty} {selectedReagentObj.unit}</strong>{l.loc ? ` · ${l.loc}` : ''}</span>
                      </div>
                    ))}
                    <div style={css(`font:var(--text-xs)/1.5 var(--font-body);`)}>
                      หยิบ Lot {issueFirstLots[0].lot} แล้วสแกนใหม่ ถ้าหาไม่เจอในคลัง ให้แจ้งหัวหน้าคลังน้ำยาปรับยอดก่อน
                    </div>
                    <button
                      type="button"
                      // Clears the reagent too, so the next step opens only after a scan:
                      // otherwise the record could name a lot nobody picked up.
                      onClick={() => { selectReagentForIssue(''); goStep(1); }}
                      style={css(`align-self:flex-start; min-height:44px; padding:0 18px; border:none; border-radius:var(--radius-md); background:var(--red-600); color:var(--white); font:var(--fw-semibold) var(--text-sm)/1 var(--font-body); cursor:pointer;`)}
                    >
                      สแกน Lot ใหม่
                    </button>
                  </div>
                )}

                <div>
                  <Input 
                    label="จำนวนที่เบิกจ่าย" 
                    type="number" 
                    required={true} 
                    placeholder="ระบุจำนวน เช่น 1" 
                    value={iform.qty} 
                    onChange={ifQty} 
                    suffix={<span style={css(`color:var(--text-tertiary); font:var(--fw-medium) var(--text-2xs)/1 var(--font-body); margin-right:8px;`)}>{selectedReagentObj.unit}</span>}
                  />
                </div>

                {/* FEFO Plan details */}
                {issueHasPlan ? (
                  <div style={css(`background:rgba(0,104,132,0.06); border:1px solid var(--border-subtle); border-radius:var(--radius-md); padding:10px 12px;`)}>
                    <div style={css(`font:var(--fw-semibold) var(--text-3xs)/1.2 var(--font-body); color:var(--brand-700); margin-bottom:6px;`)}>
                      {iform.lotId ? 'สรุปการเบิกจ่ายจากล็อตที่ระบุ:' : 'แผนจัดสรรโควตาอัตโนมัติ (เรียงลำดับวันหมดอายุสั้นสุด FEFO Plan):'}
                    </div>
                    <div style={css(`display:flex; flex-direction:column; gap:4px;`)}>
                      {issuePlanRows.map((p, pI) => (
                        <div key={pI} className="issue-plan-line" style={css(`display:flex; align-items:center; gap:8px; font:var(--text-2xs)/1.3 var(--font-body); border-bottom: 1px dashed rgba(0,0,0,0.04); padding-bottom:3px;`)}>
                          <span style={css(`font-weight:600; color:var(--text-primary); font-family:var(--font-mono);`)}>Lot {p.lot}</span>
                          <span style={css(`font-size:10px; color:${p.col}; font-weight:600;`)}>หมดอายุ {p.expiry} ({p.dayLabel})</span>
                          <span style={css(`flex:1;`)} />
                          <span style={css(`font:var(--fw-bold) var(--text-xs)/1 var(--font-mono); color:var(--text-primary);`)}>-{p.take} {selectedReagentObj.unit}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
                
                {issueShort ? (
                  <div style={css(`background:var(--red-100); border:1px solid var(--red-100); border-radius:var(--radius-md); padding:10px 12px; font:var(--fw-medium) var(--text-xs)/1.4 var(--font-body); color:var(--red-700);`)}>
                    ⚠️ ปริมาณน้ำยาคงเหลือไม่เพียงพอ (ต้องการเพิ่มอีก {issueShort} {selectedReagentObj.unit})
                  </div>
                ) : null}
              </div>
            )}

          </div>

          {/* Footer Buttons */}
          <div className="modal-footer-responsive">
            {/* Step navigation logic */}
            {currentStep === 1 && (
              <>
                <button 
                  onClick={closeModal} 
                  style={css(`padding:8px 16px; border-radius:var(--radius-md); border:1px solid var(--border-default); background:var(--white); color:var(--text-secondary); cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); transition:all var(--dur-fast);`)}
                >
                  ยกเลิก
                </button>
                <button 
                  disabled={!selectedReagentObj}
                  onClick={() => goStep(2)}
                  style={css(`padding:8px 16px; border-radius:var(--radius-md); border:none; background:${selectedReagentObj ? 'var(--brand-700)' : 'var(--slate-200)'}; color:${selectedReagentObj ? '#fff' : 'var(--text-disabled)'}; cursor:${selectedReagentObj ? 'pointer' : 'not-allowed'}; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); transition:all var(--dur-fast);`)}
                >
                  ถัดไป (ระบุจำนวน) &rarr;
                </button>
              </>
            )}

            {currentStep === 2 && (
              <>
                <button 
                  onClick={() => goStep(1)} 
                  style={css(`padding:8px 16px; border-radius:var(--radius-md); border:1px solid var(--border-default); background:var(--white); color:var(--text-secondary); cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); transition:all var(--dur-fast);`)}
                >
                  &larr; ย้อนกลับ
                </button>
                <button 
                  onClick={submitIssue} 
                  disabled={cannotSubmit || saving}
                  aria-busy={saving}
                  style={css(`padding:8px 16px; border-radius:var(--radius-md); border:none; background:${cannotSubmit ? 'var(--slate-200)' : 'var(--brand-700)'}; color:${cannotSubmit ? 'var(--text-disabled)' : '#fff'}; cursor:${cannotSubmit ? 'not-allowed' : 'pointer'}; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); box-shadow:${cannotSubmit ? 'none' : 'var(--glow-brand-soft)'}; transition:all var(--dur-fast);`)}
                >
                  {saving ? 'กำลังบันทึก…' : 'ยืนยันเบิกจ่าย'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Camera scan popup — only mounted (and camera only started) when opened */}
      {showCamera && (
        <div
          className="ov-in"
          onClick={() => setShowCamera(false)}
          style={css(`position:fixed; inset:0; background:rgba(8,12,18,.78); backdrop-filter:blur(3px); -webkit-backdrop-filter:blur(3px); z-index:60; display:grid; place-items:center; padding:20px; --brand-700:#7AA2C4; --brand-800:#93b9e1; --brand-600:#7AA2C4; --brand-500:#93b9e1; --brand-400:#a9c7ee; --brand-100:rgba(122,162,196,0.22); --brand-50:rgba(122,162,196,0.12); --glow-brand-soft:0 6px 18px -8px rgba(122,162,196,0.5);`)}
        >
          <style>{`
            @keyframes scanline-sweep {
              0%   { top: 6%; opacity: 0; }
              10%  { opacity: 1; }
              90%  { opacity: 1; }
              100% { top: 94%; opacity: 0; }
            }
            @keyframes scan-ring-pulse {
              0%, 100% { box-shadow: 0 0 0 0 rgba(91,192,217,.45); }
              50%      { box-shadow: 0 0 0 6px rgba(91,192,217,0); }
            }
            @keyframes success-pop {
              0%   { transform: scale(.6); opacity: 0; }
              60%  { transform: scale(1.08); opacity: 1; }
              100% { transform: scale(1); opacity: 1; }
            }
            @keyframes spin {
              from { transform: rotate(0deg); }
              to   { transform: rotate(360deg); }
            }
            @media (prefers-reduced-motion: reduce) {
              .qr-scanline, .qr-icon-badge, .qr-success-badge { animation: none !important; }
            }
          `}</style>
          <div onClick={stop} style={css(`width:min(400px,94vw); background:var(--surface-card); border-radius:var(--radius-lg); box-shadow:var(--shadow-lg); border:2px solid #b2d1da; overflow:hidden; --surface-card:#e0ecf0; --text-primary:#10222a; --text-secondary:#2d444e; --text-tertiary:#526d79; --border-subtle:#b2d1da; --border-default:#b2d1da; --border-strong:#b2d1da; --slate-50:#d1e2e6; --slate-100:#b2d1da; --slate-200:#9abdc6; --surface-sunken:#d1e2e6;`)}>
            <div style={css(`padding:16px 18px; border-bottom:1px solid var(--border-subtle); display:flex; align-items:center; gap:11px; background:var(--surface-sunken);`)}>
              <span
                className="qr-icon-badge"
                style={css(`width:32px; height:32px; border-radius:var(--radius-md); background:var(--brand-50); color:var(--brand-700); display:grid; place-items:center; flex-shrink:0; animation:${cameraReady && !cameraError ? 'scan-ring-pulse 2s infinite ease-out' : 'none'};`)}
              >
                {ic.qr}
              </span>
              <div style={css(`flex:1;`)}>
                <div style={css(`font:var(--fw-bold) var(--text-sm)/1.2 var(--font-display); color:var(--text-primary);`)}>สแกน QR Code น้ำยา</div>
                <div style={css(`font:var(--text-3xs)/1.3 var(--font-body); color:var(--text-tertiary); margin-top:1px;`)}>
                  {justScanned ? 'พบข้อมูลแล้ว' : cameraError ? 'เปิดกล้องไม่สำเร็จ' : cameraReady ? 'กำลังค้นหา QR Code…' : 'กำลังเปิดกล้อง…'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCamera(false)}
                style={css(`border:none; background:var(--slate-100); cursor:pointer; padding:6px; border-radius:var(--radius-sm); color:var(--text-secondary); display:grid; place-items:center; transition:all var(--dur-fast);`)}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--slate-200)'; e.currentTarget.style.color = 'var(--text-primary)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--slate-100)'; e.currentTarget.style.color = 'var(--text-secondary)'; }}
              >
                {ic.close}
              </button>
            </div>

            <div style={css(`padding:18px;`)}>
              <div style={css(`position:relative; width:100%; aspect-ratio:1/1; background:#050a10; border:1px solid var(--border-strong); border-radius:var(--radius-lg); overflow:hidden; display:flex; justify-content:center; align-items:center; box-shadow:inset 0 0 40px rgba(0,0,0,.5);`)}>
                <div id="qr-reader" style={{ width: '100%', height: '100%', opacity: cameraReady ? 1 : 0, transition: 'opacity .3s ease' }}></div>

                {/* Darkened vignette frame focusing attention on the center scan target */}
                <div style={css(`position:absolute; inset:0; box-shadow:inset 0 0 60px 18px rgba(0,0,0,.55); pointer-events:none;`)} />

                <div style={cornerStyle(true, true, false, false, justScanned)} />
                <div style={cornerStyle(true, false, true, false, justScanned)} />
                <div style={cornerStyle(false, true, false, true, justScanned)} />
                <div style={cornerStyle(false, false, true, true, justScanned)} />

                {cameraReady && !cameraError && !justScanned && (
                  <div
                    className="qr-scanline"
                    style={{
                      position: 'absolute', left: '16%', right: '16%', height: '2.5px',
                      background: 'linear-gradient(90deg, transparent, var(--brand-500) 20%, var(--brand-400) 50%, var(--brand-500) 80%, transparent)',
                      boxShadow: '0 0 10px 1px rgba(91,192,217,.8)',
                      animation: 'scanline-sweep 2.4s infinite cubic-bezier(0.45,0,0.55,1)',
                      pointerEvents: 'none', zIndex: 10,
                    }}
                  />
                )}

                {/* Loading state while the camera is still warming up */}
                {!cameraReady && !cameraError && (
                  <div style={css(`position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; z-index:5;`)}>
                    <span style={css(`width:34px; height:34px; border-radius:50%; border:3px solid var(--slate-700); border-top-color:var(--brand-500); animation:spin .8s linear infinite;`)} />
                    <div style={css(`font:var(--text-2xs)/1.4 var(--font-body); color:var(--slate-400);`)}>กำลังเปิดกล้อง…</div>
                  </div>
                )}

                {/* Success flash — a brief confirmation before the popup auto-closes */}
                {justScanned && (
                  <div style={css(`position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:10px; background:rgba(15,30,22,.55); z-index:11;`)}>
                    <span
                      className="qr-success-badge"
                      style={css(`width:52px; height:52px; border-radius:50%; background:var(--green-600); color:#fff; display:grid; place-items:center; box-shadow:0 0 24px rgba(56,182,115,.65); animation:success-pop .35s var(--ease-out) both;`)}
                    >
                      {ic.check}
                    </span>
                    <div style={css(`font:var(--fw-bold) var(--text-sm)/1.2 var(--font-body); color:#fff;`)}>เชื่อมโยงล็อตสำเร็จ</div>
                  </div>
                )}

                {cameraError && (
                  <div style={css(`position:absolute; inset:0; display:flex; flex-direction:column; justify-content:flex-start; align-items:center; background:var(--surface-sunken); z-index:10; padding:20px; box-sizing:border-box; overflow-y:auto; gap:14px;`)}>
                    <div style={css(`color:var(--red-700); font-weight:bold; font:var(--text-xs)/1.5 var(--font-body);`)}>⚠️ {cameraError}</div>
                    
                    {/* Guidance Card */}
                    <div style={css(`background:var(--surface-card); border:1px solid var(--border-subtle); border-radius:var(--radius-md); padding:14px; text-align:left; width:100%; box-sizing:border-box; display:flex; flex-direction:column; gap:8px;`)}>
                      <div style={css(`font-weight:bold; font-size:var(--text-2xs); color:var(--text-primary); border-bottom:1px solid var(--border-subtle); padding-bottom:4px;`)}>
                        💡 วิธีตั้งค่าอนุญาตสิทธิ์ใช้งานกล้อง:
                      </div>
                      
                      {/* Chrome Guide */}
                      <div style={css(`font-size:11px; color:var(--text-secondary); line-height:1.4;`)}>
                        🌐 **บน Google Chrome:**<br />
                        1. สังเกตไอคอน **"แม่กุญแจ"** หรือ **"สไลเดอร์ตัวเลือก"** ด้านซ้ายสุดของแถบที่อยู่เว็บ (URL Bar)<br />
                        2. คลิกเลือกและกดปุ่มเปิดสวิตช์ **"กล้อง (Camera)"** ให้เป็นสีเขียว (หรืออนุญาต)<br />
                        3. ทำการรีเฟรชหน้าเว็บอีกครั้ง
                      </div>
                      
                      {/* Safari iOS Guide */}
                      <div style={css(`font-size:11px; color:var(--text-secondary); line-height:1.4;`)}>
                        🧭 **บน iOS Safari:**<br />
                        1. แตะไอคอน **"กค / aA"** ด้านซ้ายแถบ URL ด้านล่าง<br />
                        2. เลือก **"การตั้งค่าเว็บไซต์" (Website Settings)**<br />
                        3. ตรงหัวข้อ **"กล้อง" (Camera)** ให้เปลี่ยนจาก "ถาม" หรือ "ปฏิเสธ" เป็น **"อนุญาต" (Allow)**
                      </div>
                    </div>

                    <div style={css(`display:flex; gap:10px; margin-top:4px;`)}>
                      <button
                        type="button"
                        onClick={() => { setShowCamera(false); setTimeout(() => setShowCamera(true), 60); }}
                        style={css(`padding:8px 16px; border-radius:var(--radius-sm); border:none; background:var(--brand-700); color:#fff; cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); transition:all var(--dur-fast);`)}
                      >
                        ลองเปิดกล้องอีกครั้ง
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCamera(false)}
                        style={css(`padding:8px 16px; border-radius:var(--radius-sm); border:none; background:transparent; border:1px solid var(--border-strong); color:var(--text-secondary); cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); transition:all var(--dur-fast);`)}
                      >
                        พิมพ์รหัสเอง
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div style={css(`margin-top:14px; text-align:center; font:var(--text-2xs)/1.4 var(--font-body); color:var(--text-tertiary);`)}>
ถือมือถือห่างจาก QR ~15–20 ซม. ให้ภาพคมชัด (อย่าจ่อใกล้เกินไป จะเบลอโฟกัสไม่ติด) · หากยังสแกนไม่ได้ให้ปิดแล้วพิมพ์รหัส Lot เอง
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
