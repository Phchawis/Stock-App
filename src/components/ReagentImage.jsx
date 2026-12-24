import React from 'react';
import { css } from '../css.js';
import { PLACEHOLDER } from '../domain/simImages.js';

// The reagent's main picture. If the simulated file cannot be loaded (offline on
// an iPad in the cold room, say) the real photo, which came with the data, shows.
// The simulated picture is 4:3 like its frames, so it fills them edge to edge;
// a photo of any other shape keeps the caller's fit.
export function ReagentImage({ r, alt = '', style, ...rest }) {
  const [failed, setFailed] = React.useState('');
  const src = r.sim && failed !== r.sim ? r.sim : (r.photo || PLACEHOLDER);
  const fit = src === r.sim ? { ...style, objectFit: 'cover' } : style;
  return <img src={src} alt={alt} style={fit} onError={() => { if (src === r.sim) setFailed(r.sim); }} {...rest} />;
}

const FIT = 'width:100%; height:100%; object-fit:contain; display:block;';

// The large picture in a reagent's detail, with a switch to the lab's own photo.
export function ReagentHero({ r, radius = 'var(--radius-lg)', children }) {
  const [showPhoto, setShowPhoto] = React.useState(false);
  React.useEffect(() => { setShowPhoto(false); }, [r.id]);
  const both = !!(r.sim && r.photo);
  const real = both && showPhoto;
  return (
    <div style={css(`display:flex; flex-direction:column; gap:8px; flex-shrink:0;`)}>
      <div style={css(`position:relative; aspect-ratio:4/3; border-radius:${radius}; overflow:hidden; border:1px solid var(--border-subtle); box-shadow:var(--shadow-sm); background:#eef1f0;`)}>
        {real
          ? <img src={r.photo} alt={`รูปถ่ายจริง ${r.th}`} style={css(FIT)} />
          : <ReagentImage r={r} alt={r.sim ? `ภาพจำลอง ${r.th}` : r.th} style={css(FIT)} />}
        {children}
      </div>
      {r.sim && (
        <div style={css(`display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px;`)}>
          {both && (
            <div role="group" aria-label="เลือกรูปที่แสดง" style={css(`display:flex; gap:6px;`)}>
              {[[false, 'ภาพจำลอง'], [true, 'รูปถ่ายจริง']].map(([k, label]) => (
                <button key={label} type="button" aria-pressed={showPhoto === k} onClick={() => setShowPhoto(k)}
                  style={css(`min-height:36px; padding:8px 14px; border-radius:var(--radius-pill); border:1px solid ${showPhoto === k ? 'var(--brand-700)' : 'var(--border-default)'}; background:${showPhoto === k ? 'var(--brand-700)' : 'var(--white)'}; color:${showPhoto === k ? '#fff' : 'var(--text-primary)'}; cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); white-space:nowrap;`)}>
                  {label}
                </button>
              ))}
            </div>
          )}
          <div style={css(`flex:1; min-width:180px; font:var(--text-2xs)/1.4 var(--font-body); color:var(--text-secondary);`)}>
            {real ? 'รูปที่ถ่ายไว้ในคลัง Lot และวันหมดอายุในรูปเป็นของเก่า' : 'ภาพจำลองไม่แสดง Lot และวันหมดอายุ ให้ยึดฉลากบนกล่องจริง'}
          </div>
        </div>
      )}
    </div>
  );
}
