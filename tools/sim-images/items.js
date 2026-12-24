// What is printed on each item's box, read from the lab's own photos.
//
// Only text that could be read is here. A REF is included only where two places
// on the label agree (the REF field and the barcode line) or the print is large
// and clear; anything blurred is left out rather than guessed, because a wrong
// REF or hazard sign could get the wrong thing picked or ordered.
// Lot and expiry are left out on purpose: they change with every delivery.
//
// Key = reagent id. hz (hazard signs): X exclamation, C corrosion, H health,
// E environment, F flame, T caution triangle, B biohazard.
const G = '#6aa312', M = '#a3096a';
const w = (name, ref, r1, r2, temp = '2 - 8°C') => ({ t: 'white', name, ref: `ABT-${ref}XS`, r1, r2, temp });
const MC = ['MICROPARTICLES', 'CONJUGATE'], AD = 'ASSAY DILUENT';
const ik = (name, ref, comps, hz = '', short = '') => ({ t: 'kit', c: G, sys: 'i', name: `${name} Reagent Kit`, ref, n: '2 x 100', comps, hz, short, inv: true });
const ck = (name, short, n, hz = '', tag = false) => ({ t: 'kit', c: M, sys: 'c', name, short, n, hz, tag });
const cal = (name, ref, lines, hz = '', short = '', c = G) => ({ t: 'cal', c, sys: c === G ? 'i' : 'c', name, ref, lines, hz, short });
const L = (n, ml = '3.0', letters = n > 2) => Array.from({ length: n }, (_, i) => [`CAL ${letters ? 'ABCDEF'[i] : i + 1}`, `1 x ${ml} mL`]);
const ctl = (name, short, lines, hz) => ({ t: 'ctl', name, short, lines, hz });
const C2 = [['CONTROL −', '1 x 8.0 mL'], ['CONTROL +', '1 x 8.0 mL']];
const C3 = [['CONTROL −', '1 x 8.0 mL'], ['CONTROL + 1', '1 x 8.0 mL'], ['CONTROL + 2', '1 x 8.0 mL']];
const cart3 = (name, sub, hz, frame = '#7ab51d', caps = [1, 1, 1], ac = G) => ({ t: 'cart', n: 3, frame, name, sub, hz, caps, ac });
const cart2 = (name, frame, left, right, hz = '', caps = ['#151515', '#151515']) => ({ t: 'cart', n: 2, frame, name, left, right, hz: [hz, ''], caps, ac: M });
const bb = (name, vol, lc, collar, o = {}) => ({ t: 'black', name, vol, lc, collar, ...o });
const lyse = (name, c) => ({ t: 'lyse', name, c });
const vial = (c, o) => ({ t: 'vial', c, ...o });
const tech = (name, lines, ref, lo, hi) => ({ t: 'tech', name, lines, ref, lo, hi });

const items = {
  9: w('Glucose', '7P55', '1x26.5 mL'),
  10: w('Urea Nitrogen2 (BUN)', '8P16', '1x12.9 mL', '1x15.6 mL'),
  11: w('Creatinine (Enzymatic)', '8P01', '1x68.1 mL', '1x26.1 mL'),
  13: w('Uric Acid2', '4U09', '1x17.4 mL', '1x14.3 mL'),
  14: w('Cholesterol2', '4T88', '1x62.6 mL'),
  15: w('Triglycerides2', '4U06', '1x67.8 mL'),
  16: w('HDL (Ultra)', '7P75', '1x66.6 mL', '1x25.1 mL'),
  17: w('Direct LDL', '7P71', '1x68.1 mL', '1x26.0 mL'),
  18: w('Total Protein2', '4T81', '1x20.7 mL', '', '15 - 30°C'),
  19: w('Albumin BCG2 (ALB BCG)', '4U30', '1x26.0 mL', '', '15 - 30°C'),
  20: { t: 'wide', name: 'Total Bilirubin Reagent Kit', short: '', hz: 'HCE' },
  21: ck('Direct Bilirubin Reagent Kit', 'Bili D', '', 'C'),
  22: w('AST2', '4T86', '1x28.7 mL', '1x19.3 mL'),
  23: w('ALT2', '4T84', '1x28.7 mL', '1x19.3 mL'),
  24: w('ALP2', '4T83', '1x51.7 mL', '1x13.6 mL'),
  25: w('MAG', '8P19', '1x68.1 mL', '1x17.9 mL'),
  26: { t: 'cart', n: 2, frame: '#efece2', name: 'CaC2', left: [], right: ['Calcium2'], hz: ['', ''], caps: [0, 0], ac: M, lo: '15°C', hi: '30°C' },
  27: ck('Phosphorus2', 'Phos2', '4 x 700', 'CX', true),
  28: w('uAlb', '8P04', '1x67.8 mL', '1x15.6 mL'),
  29: ck('Creatine Kinase Reagent Kit', 'CK', '4 x 300', 'H'),
  30: w('LDH2', '4T99', '1x16.5 mL', '1x11.4 mL'),
  31: w('AMY2', '4T85', '1x15.7 mL', '1x14.1 mL'),
  32: { t: 'sent', name: 'Lipase NG OC Reagent Kit', ref: '04Y85-20', tall: true },
  33: ck('Iron2', 'Iron2', '', 'XH', true),
  34: ck('UIBC Reagent Kit', 'UIBC', ''),
  35: w('U/CSF Prot', '7P59', '1x25.9 mL', '1x8.2 mL', '15 - 30°C'),
  36: w('CRP (Vario)', '7P56', '1x43.6 mL', '1x43.2 mL'),
  37: w('GGT2', '4T96', '1x13.4 mL', '1x15.5 mL'),
  38: { t: 'wide', name: 'Carbon Dioxide Reagent Kit', short: 'CO2', hz: '' },
  39: { t: 'wide', name: 'Hemoglobin A1c Reagent Kit', short: 'HbA1c', hz: 'HX' },
  40: ik('Ferritin', '07P6520', MC),
  41: ik('CEA', '07P6220', MC),
  42: ik('Total PSA', '07P9220', MC),
  43: ik('AFP', '07P9020', MC, 'X'),
  44: ik('Free PSA', '07P9320', MC),
  45: ik('TSH', '07P4820', [...MC, AD], 'X'),
  46: ik('Total T₃', '07P9420', MC, 'X'),
  47: ik('Total T₄', '', [], 'X'),
  48: ik('Free T₃', '07P6920', MC, 'X'),
  49: ik('Free T₄', '07P7020', MC, 'X'),
  50: ik('HBsAg Qualitative II', '08P1022', [...MC, 'ANCILLARY WASH BUFFER'], 'TX', 'HBsAg Qual'),
  51: ik('Anti-HBs', '07P8922', MC, 'T'),
  52: ik('Anti-HBc II', '07P8722', ['MICROPARTICLES', 'SPECIMEN DILUENT', AD, 'CONJUGATE'], 'XC', 'Anti-HBc'),
  53: ik('Anti-HCV', '08P0623', [...MC, AD], 'CXE'),
  54: ik('HAVAb IgG', '08P2622', [...MC, AD], 'TXC'),
  55: ik('HAVAb IgM', '', []),
  56: ik('Anti-HBc IgM', '07P8622', MC, 'X', 'Anti-HBc M'),
  57: ik('HBsAg', '08P0852', [...MC, AD], 'XT', 'HBsAg Quant'),
  58: ik('HBeAg', '07P6422', [...MC, AD], 'XT'),
  59: ik('Anti-HBe', '07P6322', [...MC, 'NEUTRALIZING REAGENT'], 'X', 'Anti-HBe'),
  60: { t: 'chem', name: 'Consolidated Chemistry Calibrator', short: 'ConCC', lines: [['CAL', '6 x 5 mL']], ref: '04V6201', hz: 'T', tag: true, strip: true },
  61: cal('Multiconstituent Calibrator Kit', '08P6001', [['CAL 1', '3 x 2.9 mL'], ['CAL 2', '3 x 2.9 mL']], 'T', 'MC Cals', M),
  62: cal('Carbon Dioxide Calibrator Kit', '08P7201', [['CAL 1', '3 x 3.0 mL'], ['CAL 2', '3 x 3.0 mL']], '', 'CO2 Cals', M),
  63: { t: 'chem', name: 'Clinical Chemistry|Calibrator Kit', short: 'Clin Chem Cal', lines: [['CAL', '4 x 3.0 mL']] },
  65: { t: 'chem', name: 'Bilirubin Calibrator Kit', short: 'Bili Cals', lines: [], ref: '08P6101', plain: true, note: 'PROTECT FROM LIGHT' },
  66: { t: 'chem', name: 'Lipid Multiconstituent|Calibrator Kit', short: 'Lipid MC Cal', lines: [], base: true },
  67: { t: 'chem', name: 'Hemoglobin A1c Calibrators', short: 'HbA1c Cals', lines: [], ref: '08P4301' },
  68: { t: 'ict', name: 'ICT Serum Calibrator Kit' },
  69: { t: 'ict', name: 'ICT Urine Calibrator Kit' },
  70: { ...cal('Microalbumin Calibrators', '', L(5, '2.0', false), 'T', 'Microalb Cals', M), sys: '' },
  71: { t: 'sent', name: 'Lipase NG OC Cal', ref: '04Y85-01', vol: 'CALIBRATOR: 4 x 3 mL' },
  72: cal('UIBC Calibrator Kit', '', [['CAL', '2 x 2.0 mL']], 'HX', 'UIBC Cal', M),
  73: cal('Urine/CSF Protein Calibrator Kit', '08P7101', L(5, '3.0', false), 'T', 'U/CSF Prot Cals', M),
  74: cal('CEA Calibrators', '07P6201', L(2), 'T'),
  75: cal('Total PSA Calibrators', '07P9201', L(2), 'T'),
  76: cal('AFP Calibrators', '07P9001', L(6), 'XT'),
  77: cal('Free PSA Calibrators', '07P9301', L(2), 'T'),
  78: cal('TSH Calibrators', '07P4801', L(2)),
  79: cal('Total T₃ Calibrators', '07P9401', L(6), 'T'),
  80: cal('Total T₄ Calibrators', '07P9501', L(6), 'T'),
  81: cal('Free T₃ Calibrators', '07P6901', L(6), 'T'),
  82: cal('Free T₄ Calibrators', '07P7001', L(6), 'T'),
  83: cal('HBsAg Qualitative II Calibrators', '08P1001', L(2), 'XT', 'HBsAg Qual Cals'),
  84: cal('Anti-HBs Calibrators', '07P8901', L(6), 'XT'),
  85: cal('Anti-HBc II Calibrator', '07P8701', L(1), 'XT', 'Anti-HBc Cal'),
  86: cal('Anti-HCV Calibrator', '08P0602', L(1), 'TX'),
  87: cal('HAVAb IgG Calibrator', '08P2601', L(1), 'XT'),
  88: cal('HAVAb IgM Calibrator', '02R2801', L(1), 'XT'),
  89: cal('Anti-HBc IgM Calibrators', '07P8601', L(2), 'XTB', 'Anti-HBc M Cals'),
  90: cal('HBsAg Calibrators', '08P0801', L(6), 'XT', 'HBsAg Quant Cals'),
  91: cal('HBeAg Calibrators', '07P6401', L(2)),
  92: cal('Anti-HBe Calibrator', '07P6301', L(1), 'T'),
  93: cal('Ferritin Calibrators', '07P6501', L(2), 'T'),
  94: cart3('HIV Ag/Ab', '', ['', '', 'X']),
  95: cart3('Vit D 25OH', '', ['X', '', 'HX']),
  96: cart3('iPTH', '', ['', 'X', '']),
  97: cart3('Syphilis', '', ['X', 'X', 'X']),
  98: cal('HIV Ag/Ab Combo Calibrator', '', [], 'T'),
  99: cal('25-OH Vitamin D Calibrators', '', [], 'XT'),
  100: { ...cal('Intact PTH Calibrators', '', [], 'X'), noTemp: true },
  101: cal('Syphilis TP Calibrator', '', [], 'T'),
  102: ctl('HIV Ag/Ab Combo Controls', 'HIV Ag/Ab Ctrls', [], 'T'),
  103: ctl('25-OH Vitamin D Controls', '', [], 'XT'),
  104: { ...ctl('Intact PTH Controls', 'iPTH Ctrls', [], 'X'), noTemp: true },
  105: ctl('Syphilis TP Controls', 'Syphilis Ctrls', [], 'T'),
  106: tech('Multichem S Plus (Assayed)', [['1', '12 x 5 ml']], '08P88-10', '−80°C', '−20°C'),
  107: tech('Multichem S Plus (Assayed)', [['2', '12 x 5 ml']], '08P88-11', '−80°C', '−20°C'),
  108: tech('Multichem S Plus (Assayed)', [['3', '12 x 5 ml']], '08P88-12', '−80°C', '−20°C'),
  109: tech('Multichem IA Plus', [['1', ''], ['2', ''], ['3', '']], ''),
  110: tech('Multichem U', [['1', '6 x 5 ml'], ['2', '6 x 5 ml']], '', '2°C', '8°C'),
  111: { t: 'chem', name: 'CRP Vario HS Control Kit', short: 'CRP HS Ctrl', lines: [['CONTROL', '3 x 2.0 mL']], hz: 'T' },
  112: { t: 'chem', name: 'Hemoglobin A1c Controls', short: 'HbA1c Ctrls', lines: [], ref: '08P4310' },
  113: ctl('HBsAg Qualitative II Controls', 'HBsAg Qual Ctrls', C2, 'XT'),
  114: ctl('Anti-HBs Controls', '', C3, 'XT'),
  115: ctl('Anti-HBc II Controls', 'Anti-HBc Ctrls', C2, 'XT'),
  116: ctl('Anti-HCV Controls', '', C2, 'TX'),
  117: ctl('HAVAb IgG Controls', '', C2, 'XT'),
  118: ctl('HAVAb IgM Controls', '', C2, 'XT'),
  119: ctl('Anti-HBc IgM Controls', 'Anti-HBc M Ctrls', C2, 'TXB'),
  120: ctl('HBsAg Controls', 'HBsAg Quant Ctrls', C3, 'XT'),
  121: ctl('HBeAg Controls', '', C2, 'T'),
  122: ctl('Anti-HBe Controls', '', C2, 'T'),
  123: cart2('Acid Probe Wash', '#f1f0ea', ['ACID PROBE WASH', 'R1 POSITION'], ['ACID PROBE WASH', 'R2 POSITION']),
  124: cart2('ICT Diluent', '#f1f0ea', [], ['ICT Sample Diluent'], '', ['#151515', 0]),
  125: bb('ICT Reference Solution', '975 mL', '#8f9496', '#c9cdcf', { ink: '#15181a' }),
  126: bb('Acid Wash', '500 mL', '#2a2673', '#2230b4', { slim: true, hz: 'HCX' }),
  127: bb('Alkaline Wash', '500 mL', '#b30d72', '#b5177c', { slim: true, hz: 'C' }),
  128: cart2('Det A', '#c81d78', ['DETERGENT A', 'R1 POSITION'], ['Detergent A', 'DETERGENT A', 'R2 POSITION'], 'C'),
  129: cart2('Det B', '#f1f0ea', ['DETERGENT B', 'R1 POSITION'], ['Detergent B', 'DETERGENT B', 'R2 POSITION'], 'C'),
  130: cart2('Maintenance', '#1899d6', ['WATER BATH ADDITIVE', 'R1 POSITION'], ['Maintenance Solutions', 'R2 POSITION'], 'X', ['#151515', '#f5a81c']),
  131: { t: 'cups', k: 'cup' },
  132: bb('Concentrated Wash Buffer', '2.0 L', '#dfe8ec', '#f2f4f4', { ink: '#15181a', big: true, hz: 'X' }),
  133: cart3('Probe Cond', 'Probe Conditioning Solution', ['', '', 'T'], '#1899d6', [0, 0, 1]),
  134: bb('Pre-Trigger Solution', '975 mL', '#d9481c', '#ea5a1e'),
  135: bb('Trigger Solution', '975 mL', '#0d8fd6', '#1a9ae6', { hz: 'C' }),
  136: { t: 'cups', k: 'rv' },
  137: { t: 'carton', k: 'ds' },
  138: { t: 'tall', k: 'probe' },
  139: lyse('M-6LD LYSE', '#d8232a'),
  140: lyse('M-6LN LYSE', '#2138c8'),
  141: lyse('M-6LH LYSE', '#12894a'),
  142: lyse('M-6DR DILUENT', '#1a1a1a'),
  143: { t: 'pouch', name: 'M-6FD DYE', c: '#d8232a' },
  144: { t: 'pouch', name: 'M-6FR DYE', c: '#1a1a1a' },
  145: { t: 'pouch', name: 'M-6FN DYE', c: '#2138c8' },
  146: { t: 'slides' },
  147: { t: 'ribbon' },
  148: { t: 'can' },
  149: { t: 'carton', k: 'wg', name: 'Wright-Giemsa A Solution', c: '#7d5bb5' },
  150: { t: 'carton', k: 'wg', name: 'Wright-Giemsa B Buffer', c: '#e07b22' },
  151: vial('#f59a0c', { big: true, arrow: true, vol: '10 mL', name: 'Thromborel S', num: '11527114', hz: 'X' }),
  152: vial('#0c8a3c', { big: true, vol: '10 mL', boxName: 'ACTIN FS', num: '11527104' }),
  153: { t: 'tall', k: 'clean' },
  154: vial('#f4f5f5', { big: true, vol: '15 mL', name: 'CaCl₂', boxName2: 'SOLUTION', extra: '0.025 mol/L', num: '11527183', outline: true }),
  155: { t: 'cups', k: 'cuv' },
  156: vial('#0d78d8', { arrow: true, vol: '1.0 mL', boxName: 'CONTROL', letter: 'N', num: '11527158', lc: '#1c4fb8' }),
  157: vial('#b98ad6', { arrow: true, vol: '1.0 mL', boxName: 'CONTROL', letter: 'P', num: '11527159' }),
  158: cal('CRP Vario High Sensitivity|Calibrator Kit', '07P5602', L(6, '2.0').map(([, v]) => ['CAL', v]), 'T', 'CRP HS Cals', M),
  159: { t: 'open', name: 'BC-6D', rows: [[-.45, 'bgrrgb'], [.45, 'bgrrgb']] },
  160: { t: 'open', name: 'BC-RET', rows: [[0, 'bbggrr']] },
  161: { t: 'oil' },
};

// "CONTAINS: AZIDE" is printed on these.
for (const id of [29, 38, 49, 51, 52, 53, 61, 62, 75, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 92, 93, 103, 104, 114, 115, 116, 117, 118, 122, 158]) items[id].az = true;
items[111].note = 'CONTAINS: AZIDE';

// Printed calibrator concentrations, only where every value could be read.
const conc = {
  74: ['ng/mL', ['0', '10']], 75: ['ng/mL', ['0', '15']], 76: ['ng/mL', ['0', '15', '45', '300', '1500', '2000']], 77: ['ng/mL', ['0', '10']],
  78: ['µIU/mL', ['0', '40']], 82: ['ng/dL', ['0.0', '0.5', '1.0', '2.0', '3.5', '6.0']], 83: ['IU/mL', ['0.5244', '0']], 84: ['mIU/mL', ['0', '10', '50', '100', '500', '1000']], 85: ['PEI U/mL', ['0.5']],
  89: ['PEI U/mL', ['0', '67']], 90: ['IU/mL', ['0.0', '0.5', '5.0', '20.0', '100.0', '250.0']], 93: ['ng/mL', ['10', '1000']],
};
for (const id in conc) items[id].conc = conc[id];

export default items;
