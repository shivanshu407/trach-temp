/* Palette — colour-wheel harmony.
   CMY print triad, exactly 120° apart on the RGB wheel: yellow 60°, cyan 180°, magenta 300°.
   Spider red (~0°) is the complement of cyan; electric blue (~240°) the complement of yellow.
   Night ink + paper are the neutrals. */
window.SV = window.SV || {};
SV.PALETTE = {
  ink: '#0e0a1f', ink2: '#1c1438', ink3: '#2a2052', paper: '#fff8ec', white: '#ffffff',
  magenta: '#ff2bd6', cyan: '#00e5ff', yellow: '#ffe11a',
  red: '#ff1f3d', blue: '#2f5bff',
  zone: {
    sleep: '#2f5bff', morning: '#ffe11a', climate: '#00e5ff', air: '#00e5ff', study: '#ffe11a',
    gear: '#ff2bd6', noise: '#ff2bd6', clean: '#ff1f3d', food: '#ff1f3d', guests: '#ff2bd6'
  },
  hex(name) {
    const v = this[name] || this.zone[name] || name;
    return parseInt(String(v).replace('#', ''), 16);
  }
};
