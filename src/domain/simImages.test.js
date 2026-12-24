import { describe, it, expect } from 'vitest';
import { readdirSync } from 'node:fs';
import { SIM_IMAGES, PLACEHOLDER, reagentImages } from './simImages.js';

describe('reagentImages', () => {
  const photo = 'data:image/jpeg;base64,AAAA';

  it('gives both the simulated picture and the real photo', () => {
    expect(reagentImages({ id: 9, code: SIM_IMAGES[9], img: photo })).toEqual({ sim: '/sim/9.webp', photo });
  });

  it('gives only the real photo for a reagent with no simulated picture', () => {
    expect(reagentImages({ id: 9999, code: 'NEW', img: photo })).toEqual({ sim: '', photo });
  });

  it('does not give a new reagent the picture of a deleted one whose id it got', () => {
    expect(reagentImages({ id: 161, code: 'RGT-CHE-1', img: photo })).toEqual({ sim: '', photo });
  });

  it('does not count the placeholder as a photo', () => {
    expect(reagentImages({ id: 9999, code: 'NEW', img: null }).photo).toBe('');
    expect(reagentImages({ id: 9999, code: 'NEW', img: PLACEHOLDER }).photo).toBe('');
  });

  it('has a file for every listed reagent and lists every file', () => {
    const files = readdirSync('public/sim').map(f => f.replace('.webp', '')).sort();
    expect(Object.keys(SIM_IMAGES).sort()).toEqual(files);
  });
});
