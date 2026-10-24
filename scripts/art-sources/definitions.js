// Shared gradients and filters for every scene, the skyline and the texture.
// Palette: a noir sepia print, from lamp-black shadows to warm tungsten highlights, with one faded oxblood accent.
const ART_DEFS =
  '<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>' +
  // Skies
  '<linearGradient id="skyg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A2A12"/><stop offset=".55" stop-color="#8A6A34"/><stop offset="1" stop-color="#D9BE7E"/></linearGradient>' +
  '<linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1E1509"/><stop offset=".45" stop-color="#5E4520"/><stop offset=".8" stop-color="#B89252"/><stop offset="1" stop-color="#E6CC8C"/></linearGradient>' +
  '<linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E0904"/><stop offset=".6" stop-color="#2E2110"/><stop offset="1" stop-color="#5A4422"/></linearGradient>' +
  '<linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9D39A" stop-opacity="0"/><stop offset="1" stop-color="#E9D39A" stop-opacity=".55"/></linearGradient>' +
  '<linearGradient id="fogband" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D9BE7E" stop-opacity="0"/><stop offset=".5" stop-color="#D9BE7E" stop-opacity=".45"/><stop offset="1" stop-color="#D9BE7E" stop-opacity="0"/></linearGradient>' +
  // Water and wet ground
  '<linearGradient id="wtr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8A6A34"/><stop offset=".35" stop-color="#4A3517"/><stop offset="1" stop-color="#140D05"/></linearGradient>' +
  '<linearGradient id="wet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A2A12"/><stop offset="1" stop-color="#0E0904"/></linearGradient>' +
  '<linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4A3517"/><stop offset="1" stop-color="#140D05"/></linearGradient>' +
  // Interiors
  '<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A1D0C"/><stop offset=".6" stop-color="#5E4520"/><stop offset="1" stop-color="#3A2A12"/></linearGradient>' +
  '<linearGradient id="marble" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8A6A34"/><stop offset=".35" stop-color="#E9D39A"/><stop offset=".6" stop-color="#C9AA66"/><stop offset="1" stop-color="#6E5228"/></linearGradient>' +
  '<linearGradient id="brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF2C8"/><stop offset=".4" stop-color="#C9A257"/><stop offset="1" stop-color="#5E4520"/></linearGradient>' +
  '<linearGradient id="steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B89A5E"/><stop offset=".5" stop-color="#5E4A28"/><stop offset="1" stop-color="#2A1D0C"/></linearGradient>' +
  '<linearGradient id="chrome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF2C8"/><stop offset=".5" stop-color="#8A6A34"/><stop offset="1" stop-color="#E9D39A"/></linearGradient>' +
  '<linearGradient id="carbody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6E5228"/><stop offset=".25" stop-color="#2A1D0C"/><stop offset="1" stop-color="#0E0904"/></linearGradient>' +
  '<linearGradient id="felt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7A5A2A"/><stop offset="1" stop-color="#2E2110"/></linearGradient>' +
  '<linearGradient id="oxblood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7A3524"/><stop offset="1" stop-color="#3A160E"/></linearGradient>' +
  // Light
  '<radialGradient id="glow"><stop offset="0" stop-color="#FFF2C8" stop-opacity=".85"/><stop offset=".35" stop-color="#F2D995" stop-opacity=".35"/><stop offset="1" stop-color="#F2D995" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="pool" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#F2D995" stop-opacity=".55"/><stop offset="1" stop-color="#F2D995" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="moon"><stop offset="0" stop-color="#FFF6D8"/><stop offset=".55" stop-color="#F2DFA6"/><stop offset=".62" stop-color="#F2DFA6" stop-opacity=".35"/><stop offset="1" stop-color="#F2DFA6" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="vignette" cx=".5" cy=".48" r=".72"><stop offset=".55" stop-color="#0E0904" stop-opacity="0"/><stop offset="1" stop-color="#0E0904" stop-opacity=".75"/></radialGradient>' +
  '<linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF2C8" stop-opacity=".55"/><stop offset="1" stop-color="#FFF2C8" stop-opacity="0"/></linearGradient>' +
  '<linearGradient id="beamx" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFF2C8" stop-opacity=".7"/><stop offset="1" stop-color="#FFF2C8" stop-opacity="0"/></linearGradient>' +
  '<linearGradient id="beamup" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#FFF2C8" stop-opacity=".4"/><stop offset="1" stop-color="#FFF2C8" stop-opacity="0"/></linearGradient>' +
  // Surface patterns
  '<pattern id="brick" width="12" height="6" patternUnits="userSpaceOnUse"><rect width="12" height="6" fill="#4A3517"/><path d="M0 .5H12M0 3.5H12M3 .5V3.5M9 3.5V6.5" stroke="#1E1509" stroke-width=".7" opacity=".8"/></pattern>' +
  '<pattern id="cobble" width="10" height="5" patternUnits="userSpaceOnUse"><rect width="10" height="5" fill="#2E2110"/><ellipse cx="2.5" cy="1.5" rx="2.2" ry="1.1" fill="#4A3517"/><ellipse cx="7.5" cy="1.5" rx="2.2" ry="1.1" fill="#3E2C14"/><ellipse cx="5" cy="4" rx="2.2" ry="1.1" fill="#45321A"/><ellipse cx="0" cy="4" rx="2.2" ry="1.1" fill="#3A2A12"/><ellipse cx="10" cy="4" rx="2.2" ry="1.1" fill="#3A2A12"/></pattern>' +
  '<pattern id="planks" width="40" height="8" patternUnits="userSpaceOnUse"><rect width="40" height="8" fill="#3A2A12"/><path d="M0 .4H40M14 0V8M34 0V8" stroke="#140D05" stroke-width=".8"/><path d="M2 4H12M18 5H30" stroke="#5E4520" stroke-width=".4" opacity=".7"/></pattern>' +
  '<pattern id="pin" width="3" height="10" patternUnits="userSpaceOnUse"><rect width="3" height="10" fill="#1E1509"/><path d="M1.5 0V10" stroke="#5E4520" stroke-width=".35"/></pattern>' +
  '<pattern id="deco" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#3A2A12"/><path d="M8 1L15 8L8 15L1 8Z" fill="none" stroke="#8A6A34" stroke-width=".6"/><path d="M8 4L12 8L8 12L4 8Z" fill="#5E4520"/></pattern>' +
  '<pattern id="blinds" width="20" height="6" patternUnits="userSpaceOnUse"><rect width="20" height="3.4" fill="#F2D995" opacity=".85"/></pattern>' +
  '<pattern id="corn" width="8" height="10" patternUnits="userSpaceOnUse"><path d="M4 10V2M4 5L1 2M4 6L7 3M4 8L1 6" stroke="#5E4520" stroke-width=".8" fill="none"/></pattern>' +
  // Filters
  '<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter>' +
  '<filter id="blur1" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation=".8"/></filter>' +
  '<filter id="haze8" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>' +
  '<filter id="smoke" x="-40%" y="-40%" width="180%" height="180%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="4" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="18"/><feGaussianBlur stdDeviation="2.4"/></filter>' +
  '</defs></svg>';

export { ART_DEFS };
