// Item icons, drawn as 24x24 line art and used as masks so they follow the theme colour.
const iconPaths = {
  scrap:
    '<path d="M3 19.5h18"/><path d="M4.5 19.5l2-5.5 3.5 2 2.5-5 3 3.5 3-2.5.5 7.5"/><circle cx="8" cy="7.5" r="2.4"/><circle cx="8" cy="7.5" r=".6"/><path d="M14 4.5l3.5 1-1 3.5-2.5-1z"/>',
  cloth:
    '<ellipse cx="7" cy="12" rx="3" ry="7"/><ellipse cx="7" cy="12" rx=".9" ry="2"/><path d="M7 5h10c1.7 0 3 3.1 3 7s-1.3 7-3 7H7"/><path d="M17 19c1 1 2 1.6 3.5 1.8"/>',
  leather:
    '<path d="M7 3.5L3.5 7l2 3.5-1 4 3 2.5 1 3.5h7l1-3.5 3-2.5-1-4 2-3.5L17 3.5l-2 2h-6z"/><path d="M8.5 9.5l-.5 6.5M15.5 9.5l.5 6.5" stroke-dasharray="1.2 1.8"/>',
  corn:
    '<path d="M12 3c3.2 2.4 4 8.5 0 14.5C8 11.5 8.8 5.4 12 3z"/><path d="M10 7.5h4M9.6 10.5h4.8M10 13.5h4"/><path d="M12 17.5c-2.5-.5-5-2.5-6-6 2.5.8 4.5 2.5 6 6zM12 17.5c2.5-.5 5-2.5 6-6-2.5.8-4.5 2.5-6 6zM12 17.5V21"/>',
  leaf:
    '<path d="M12 21.5C6 17.5 4.5 11 7.5 3.5c3.5 2 9.5 4.5 9.5 10.5 0 3.5-2 5.5-5 7.5z"/><path d="M12 21.5C11 15.5 10 10.5 7.5 3.5M10.8 15.5l-3.5-1.5M11.4 18.5l3-2M9.8 11l3.4-1.2M9 7.5l-1.8-.3"/>',
  herb:
    '<path d="M12 21.5V8"/><path d="M12 13.5c-4 0-5.5-3-5.5-5.5 3 0 5.5 2.2 5.5 5.5zM12 17c4 0 5.5-3 5.5-5.5-3 0-5.5 2.2-5.5 5.5zM12 8c-.5-2.6.5-4.2 2.2-5.5 1 1.6 1 4-2.2 5.5z"/><path d="M8 21.5h8"/>',
  paper:
    '<path d="M5 6.5h11l3 3v12H5z"/><path d="M8 3.5h11v15"/><path d="M8 11.5h8M8 14.5h8M8 17.5h5"/>',
  wood:
    '<ellipse cx="17" cy="12" rx="3.6" ry="6.5"/><ellipse cx="17" cy="12" rx="1.6" ry="3"/><path d="M17 5.5H6.5C4.5 5.5 3 8.4 3 12s1.5 6.5 3.5 6.5H17"/><path d="M7 9h5M6 14.5h6"/>',
  brass:
    '<path d="M2.5 19.5l2-4.5h6.5l2 4.5z"/><path d="M11.5 19.5l2-4.5H20l2 4.5z"/><path d="M7 15l2-4.5h6.5L17.5 15"/><path d="M10 6l1-2M13.5 6.5l1.5-1.8M7.5 7.5L6 6"/>',
  knuckles:
    '<circle cx="5.5" cy="8.5" r="2.4"/><circle cx="10.4" cy="8.5" r="2.4"/><circle cx="15.3" cy="8.5" r="2.4"/><circle cx="19.8" cy="9" r="2"/><path d="M3.2 10.5c0 4.5 3.5 8 9 8s8-3 9.5-7"/><path d="M8.5 15h7"/>',
  lockpick:
    '<circle cx="6.5" cy="6.5" r="3.6"/><circle cx="6.5" cy="6.5" r="1.2"/><path d="M9.2 9.2L20.5 20.5M15.5 15.5l2.3-2.3M18 18l2.3-2.3"/>',
  blade:
    '<path d="M3 21l4.5-4.5"/><path d="M5.6 18.4L4 16.8l3.4-3.4 1.6 1.6z"/><path d="M8.8 14.8L20.5 3.5l-1.6 7.1-6.6 6.6z"/><path d="M12 13l5.5-5.5"/>',
  revolver:
    '<path d="M21 7.5H9.5V10H21z"/><path d="M9.5 7.5H6.5l-1-1-1 1V12h3l-2.2 8H9l1.6-6h2.6c.8 0 1.3-.6 1.3-1.4V10"/><rect x="9.5" y="9.2" width="5" height="3.6" rx="1"/><path d="M10.6 14c.2 1.6 1 2.4 2.4 2.4"/>',
  chopper:
    '<path d="M2 10h3.5l1.5-1h10v1.5h5.5V12H17v1.5H7.5L5.5 15H2z"/><circle cx="11" cy="16.5" r="3.2"/><circle cx="11" cy="16.5" r="1"/><path d="M16 13.5l.8 4h1.6l-.6-4M9 9V7.5M18.5 10.5v-1M20.5 10.5v-1"/>',
  suit:
    '<path d="M8 3L3 6.5l1.5 4.5V21h15V11L21 6.5 16 3l-4 5z"/><path d="M12 8v13M8 3l2.5 8L12 8l1.5 3L16 3"/><path d="M15.5 12.5h2M12 14.5v.1M12 17.5v.1"/>',
  vest:
    '<path d="M7.5 3L12 9l4.5-6L20 6.5V21h-6.5L12 19l-1.5 2H4V6.5z"/><path d="M12 9v10M14.5 12.5h2.5M14.5 16h2.5"/><circle cx="10.6" cy="12.5" r=".5"/><circle cx="10.6" cy="15.5" r=".5"/>',
  overcoat:
    '<path d="M8 2.5L4 5.5v16h7.5V8M16 2.5l4 3v16h-7.5V8"/><path d="M8 2.5l4 5.5 4-5.5M4 13.5h16"/><path d="M14.5 10.5h.1M14.5 17h.1"/>',
  whiskey:
    '<path d="M10 2h4v2.2h-4z"/><path d="M10.5 4.2V8C8.2 9 7 10.5 7 12.5V21.5h10v-9c0-2-1.2-3.5-3.5-4.5V4.2"/><rect x="8.6" y="13" width="6.8" height="5" rx=".5"/><path d="M10.5 15.5h3"/>',
  rye:
    '<path d="M7 3h10c1.6 3 1.6 15 0 18H7C5.4 18 5.4 6 7 3z"/><path d="M5.8 7.5h12.4M5.8 16.5h12.4M10 3v18M14 3v18"/><circle cx="12" cy="12" r="1.2"/>',
  cigar:
    '<path d="M3.5 16.5l13.5-6c1.6-.7 3.2.2 3.2 1.8 0 1-.6 1.9-1.6 2.2L5 20z"/><path d="M14 11.8l1.6 3.6"/><path d="M5 13.5c-1.3-1.8.8-3.2-.4-5.2M8 12c-1.3-1.8.8-3.2-.4-5.2"/>',
  havana:
    '<path d="M3 10.5h18v9H3z"/><path d="M3 10.5L5 6h14l2 4.5"/><path d="M8.5 13.2h7v3.6h-7z"/><path d="M5.5 19.5v-9M18.5 19.5v-9"/>',
  tonic:
    '<path d="M9.5 2.5h5v3l2.5 3.5v12.5H7V9l2.5-3.5z"/><path d="M9.5 5.5h5"/><path d="M12 11.5v6M9 14.5h6"/>',
  salve:
    '<rect x="4.5" y="10" width="15" height="10" rx="2"/><path d="M4 7.5h16v2.5H4z"/><path d="M8.5 15h7M12 13v4"/>',
  papers:
    '<rect x="5" y="2.5" width="14" height="19" rx="1"/><circle cx="12" cy="9.5" r="3"/><path d="M7.5 18.5c.6-2.6 2.3-4 4.5-4s3.9 1.4 4.5 4"/><path d="M5 5.5h14"/>',
  permit:
    '<rect x="2.5" y="5.5" width="19" height="13" rx="1"/><path d="M5.5 9.5h8M5.5 12.5h6M5.5 15.5h4"/><circle cx="17" cy="13" r="2.6"/><path d="M15.6 15.2l-.8 2.8 2.2-1 2.2 1-.8-2.8"/>',
  hospital:
  '<path stroke-width="3" d="M1.5 11.5 L21.5 11.5" class="cls-1"/><path stroke-width="3" d="M11.5 1.5 L11.5 21.5" class="cls-1"/>',
  prison:
    '<path d="M0.5 0.704 L24.025 0.704 L24.025 24.059 L0.5 24.059 Z" class="cls-1"/><path d="M5.015 0.5 L4.709 24.059" class="cls-2"/><path d="M12.483 0.5 L12.178 24.228" class="cls-2"/><path d="M18.22 0.704 L17.914 24.059" class="cls-2"/>',
  vault: 
  '<path d="M0.2 12.2 C0.2 5.6 5.6 0.2 12.2 0.2 C18.9 0.2 24.2 5.6 24.2 12.2 C24.2 18.9 18.9 24.2 12.2 24.2 C5.6 24.2 0.2 18.9 0.2 12.2 Z" fill="none" stroke="#000000" stroke-width="0.5" stroke-miterlimit="10"/>'+
    '<path d="M3.2 12.3 C3.2 7.3 7.3 3.3 12.2 3.3 C17.2 3.3 21.2 7.3 21.2 12.3 C21.2 17.2 17.2 21.2 12.2 21.2 C7.3 21.2 3.2 17.2 3.2 12.3 Z" fill="none" stroke="#000000" stroke-width="0.5" stroke-miterlimit="10"/>'+
    '<path d="M8.2 12.3 C8.2 10 10 8.3 12.2 8.3 C14.5 8.3 16.2 10 16.2 12.3 C16.2 14.5 14.5 16.2 12.2 16.2 C10 16.2 8.2 14.5 8.2 12.3 Z" fill="#000000" stroke="#000000" stroke-width="0.5" stroke-miterlimit="10"/>'+
    '<path d="M10.2 12.3 C10.2 11.1 11.1 10.3 12.2 10.3 C13.4 10.3 14.2 11.1 14.2 12.3 C14.2 13.4 13.4 14.3 12.2 14.3 C11.1 14.3 10.2 13.4 10.2 12.3 Z" fill="none" stroke="#000000" stroke-width="0.5" stroke-miterlimit="10"/>'+
    '<path d="M12.2 5.3 L12.2 9.3" fill="none" stroke="#000000" stroke-width="2" stroke-miterlimit="10"/>'+
    '<path d="M12.2 15.2 L12.2 19.2" fill="none" stroke="#000000" stroke-width="2" stroke-miterlimit="10"/>'+
    '<path d="M9.2 12.2 L5.3 12.3" fill="none" stroke="#000000" stroke-width="2" stroke-miterlimit="10"/>'+
    '<path d="M19.2 12.2 L15.3 12.3" fill="none" stroke="#000000" stroke-width="2" stroke-miterlimit="10"/>'
  };

const unknownIcon = '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .9-1 1.7"/><path d="M12 16.3v.2"/>'

export { iconPaths, unknownIcon };
