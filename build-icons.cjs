const fs = require('fs');

const svgUri = s => 'data:image/svg+xml;utf8,' + encodeURIComponent(s.replace(/\s+/g, ' ').trim());

const icons = {
  // 0: White boxy tee
  0: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
    <path d="M58 34 L78 26 Q100 38 122 26 L142 34 L180 62 L158 92 L140 80 L140 172 L60 172 L60 80 L42 92 L20 62 Z" fill="#f7f7f5" stroke="#232629" stroke-width="3" stroke-linejoin="round"/>
    <path d="M78 26 Q100 42 122 26" fill="none" stroke="#232629" stroke-width="2.5"/>
    <path d="M60 164 H140" stroke="#d9d7d0" stroke-width="2"/>
  </svg>`),
  // 1: Black heavyweight hoodie
  1: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
    <path d="M74 22 Q100 10 126 22 L134 40 L166 56 L180 128 L156 134 L144 82 L144 174 L56 174 L56 82 L44 134 L20 128 L34 56 L66 40 Z" fill="#22252a" stroke="#111" stroke-width="3" stroke-linejoin="round"/>
    <path d="M74 22 Q100 44 126 22 Q122 48 100 50 Q78 48 74 22 Z" fill="#17191d" stroke="#111" stroke-width="2.5"/>
    <path d="M72 118 H128 L134 156 H66 Z" fill="#1b1e23" stroke="#3c424b" stroke-width="2"/>
    <path d="M56 164 H144" stroke="#3c424b" stroke-width="2"/>
  </svg>`),
  // 2: Navy work shirt (closed)
  2: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
    <path d="M64 34 L82 24 L118 24 L136 34 L178 64 L156 96 L140 84 L140 172 L60 172 L60 84 L44 96 L22 64 Z" fill="#293b52" stroke="#15202e" stroke-width="3" stroke-linejoin="round"/>
    <path d="M82 24 L100 44 L118 24 M100 44 V172" stroke="#15202e" stroke-width="2.5" fill="none"/>
    <rect x="110" y="68" width="22" height="24" rx="2" fill="#223246" stroke="#15202e" stroke-width="2"/>
    <circle cx="100" cy="60" r="2.6" fill="#d8dde4"/><circle cx="100" cy="86" r="2.6" fill="#d8dde4"/><circle cx="100" cy="112" r="2.6" fill="#d8dde4"/><circle cx="100" cy="138" r="2.6" fill="#d8dde4"/>
  </svg>`),
  // 2o: Navy work shirt (open)
  '2o': svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
    <path d="M64 34 L82 24 L86 42 L86 172 L60 172 L60 84 L44 96 L22 64 Z" fill="#293b52" stroke="#15202e" stroke-width="3" stroke-linejoin="round"/>
    <path d="M136 34 L118 24 L114 42 L114 172 L140 172 L140 84 L156 96 L178 64 Z" fill="#293b52" stroke="#15202e" stroke-width="3" stroke-linejoin="round"/>
    <rect x="118" y="68" width="18" height="22" rx="2" fill="#223246" stroke="#15202e" stroke-width="2"/>
    <circle cx="80" cy="62" r="2.3" fill="#d8dde4"/><circle cx="80" cy="92" r="2.3" fill="#d8dde4"/><circle cx="80" cy="122" r="2.3" fill="#d8dde4"/><circle cx="80" cy="152" r="2.3" fill="#d8dde4"/>
  </svg>`),
  // 3: Olive workwear jacket (closed)
  3: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
    <path d="M60 36 L80 24 L120 24 L140 36 L172 58 L182 142 L156 146 L144 84 L144 172 L56 172 L56 84 L44 146 L18 142 L28 58 Z" fill="#5b654c" stroke="#2b3123" stroke-width="3" stroke-linejoin="round"/>
    <path d="M78 24 L100 44 L122 24" fill="#3f4634" stroke="#2b3123" stroke-width="2.5"/>
    <path d="M100 44 V172" stroke="#2b3123" stroke-width="2.5"/>
    <rect x="64" y="88" width="26" height="32" rx="2" fill="#515a43" stroke="#2b3123" stroke-width="2"/>
    <rect x="110" y="88" width="26" height="32" rx="2" fill="#515a43" stroke="#2b3123" stroke-width="2"/>
  </svg>`),
  // 3o: Olive workwear jacket (open)
  '3o': svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
    <path d="M60 36 L80 24 L86 44 L86 172 L56 172 L56 84 L44 146 L18 142 L28 58 Z" fill="#5b654c" stroke="#2b3123" stroke-width="3" stroke-linejoin="round"/>
    <path d="M140 36 L120 24 L114 44 L114 172 L144 172 L144 84 L156 146 L182 142 L172 58 Z" fill="#5b654c" stroke="#2b3123" stroke-width="3" stroke-linejoin="round"/>
    <rect x="62" y="90" width="20" height="30" rx="2" fill="#515a43" stroke="#2b3123" stroke-width="2"/>
    <rect x="118" y="90" width="20" height="30" rx="2" fill="#515a43" stroke="#2b3123" stroke-width="2"/>
  </svg>`),
  // 4: Washed wide jeans
  4: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240">
    <path d="M52 16 H148 L162 222 H112 L100 94 L88 222 H38 Z" fill="#6d8fb4" stroke="#2c3e52" stroke-width="3" stroke-linejoin="round"/>
    <path d="M52 34 H148 M100 16 V74" stroke="#2c3e52" stroke-width="2.5"/>
    <circle cx="100" cy="25" r="3" fill="#c7b28a"/>
    <ellipse cx="70" cy="116" rx="14" ry="38" fill="#89a9cb" opacity=".55"/>
    <ellipse cx="130" cy="116" rx="14" ry="38" fill="#89a9cb" opacity=".55"/>
  </svg>`),
  // 5: Black cargo pants
  5: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240">
    <path d="M52 16 H148 L160 222 H112 L100 94 L88 222 H40 Z" fill="#23262b" stroke="#101215" stroke-width="3" stroke-linejoin="round"/>
    <path d="M52 34 H148" stroke="#3c4149" stroke-width="2.5"/>
    <rect x="38" y="88" width="18" height="42" rx="2" fill="#1c1f24" stroke="#3c4149" stroke-width="2"/>
    <rect x="144" y="88" width="18" height="42" rx="2" fill="#1c1f24" stroke="#3c4149" stroke-width="2"/>
  </svg>`),
  // 6: Classic low-top canvas sneaker
  6: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 140">
    <path d="M36 92 Q28 76 54 68 L106 38 L138 38 L168 62 Q188 68 188 92 Z" fill="#23262b" stroke="#111" stroke-width="3" stroke-linejoin="round"/>
    <path d="M28 92 H192 V112 H28 Z" fill="#f3f1ea" stroke="#23262b" stroke-width="3"/>
    <path d="M28 98 H192" stroke="#23262b" stroke-width="2.5"/>
    <path d="M30 92 Q28 74 56 72 L62 92 Z" fill="#f3f1ea" stroke="#23262b" stroke-width="2.5"/>
    <path d="M92 48 L112 64 M102 44 L122 60" stroke="#f3f1ea" stroke-width="3" stroke-linecap="round"/>
  </svg>`),
  // 7: Minimalist black crossbody bag
  7: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
    <path d="M40 94 Q100 12 160 94" fill="none" stroke="#1b1d21" stroke-width="12" stroke-linecap="round"/>
    <path d="M34 94 Q100 116 166 94 Q172 172 100 174 Q28 172 34 94 Z" fill="#23262b" stroke="#101215" stroke-width="3"/>
    <path d="M50 100 Q100 116 150 100" fill="none" stroke="#454a54" stroke-width="2"/>
  </svg>`),
};

fs.writeFileSync('icons.json', JSON.stringify(icons));
console.log('Generated starter SVG icons:', Object.keys(icons).length);
