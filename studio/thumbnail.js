function shade(hex, factor) {
  const amount = parseInt(hex.slice(1),16);
  return '#'+[16,8,0].map(shift=>Math.round(Math.min(255,((amount>>shift)&255)*factor)).toString(16).padStart(2,'0')).join('');
}
const cached = new Map();
export function thumbnail(item) {
  if(item.photo) return item.photo;
  const key=item.id||item.cut+item.color;
  if(cached.has(key)) return cached.get(key);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=192;
  const ctx=canvas.getContext('2d');
  ctx.scale(1.6,1.6);
  const {cut,color,category}=item;
  const ink=shade(color,.72), seam=shade(color,1.25);
  const textile=ctx.createLinearGradient(22,26,100,104);
  textile.addColorStop(0,shade(color,1.10));
  textile.addColorStop(.44,color);
  textile.addColorStop(1,shade(color,.83));
  function fill(path,paint=textile,stroke=ink) {
    ctx.fillStyle=paint;
    ctx.strokeStyle=stroke;
    ctx.lineWidth=.7;
    const lines=new Path2D(path);
    ctx.fill(lines);
    ctx.stroke(lines);
  }
  function line(path,paint=ink,width=.8) {
    ctx.strokeStyle=paint;
    ctx.lineWidth=width;
    ctx.stroke(new Path2D(path));
  }
  function square(x,y,w,h,paint) {
    ctx.fillStyle=paint;
    ctx.fillRect(x,y,w,h);
  }
  ctx.shadowColor='rgba(32,25,18,.16)';
  ctx.shadowOffsetY=3;
  ctx.shadowBlur=5;
  if(category==='top') {
    const long=['stripe','shirt','work','long','cardigan','zip','hood'].includes(cut);
    const end=cut==='crop'?83:98;
    const arm=long?'107 88 94 94 84 56':'101 55 88 64 78 54';
    const opposite=long?'36 56 26 94 13 88':'42 54 32 64 19 55';
    const width=['work','hood','box','camp'].includes(cut)?81:78;
    fill('M48 26 Q60 34 72 26 L88 32 '+arm+' '+width+' '+end+' Q62 '+(end+3)+' '+(120-width)+' '+end+' L'+opposite+' 32 32 Z');
    ctx.shadowColor='transparent';
    line('M48 26 Q60 40 72 26',ink,2.2);
    line('M41 '+(end-4)+' Q60 '+(end-1)+' 79 '+(end-4),seam);
    line('M36 36 L42 55 M84 36 L78 55',ink);
    if(cut==='stripe') {
      for(let y=44;y<end-3;y+=9) {square(42,y,36,3,'#394658');}
      for(let y=49;y<84;y+=9) {line('M'+(34-(y-49)*.29)+' '+y+' l-12 -3 M'+(86+(y-49)*.29)+' '+y+' l12 -3','#394658',2.2);}
    }
    if(['polo','camp','shirt','work'].includes(cut)) {
      fill('M48 26 L60 36 L48 46 L42 30 Z',color);
      fill('M72 26 L60 36 L72 46 L78 30 Z',color);
    }
    if(['shirt','work','camp','polo','zip','cardigan','hood'].includes(cut)) {
      if(cut==='hood') fill('M49 26 Q44 9 60 10 Q76 9 71 26 L60 37 Z',color);
      const short=['polo','zip'].includes(cut);
      line('M60 36 L60 '+(short?58:end-2),ink,1.2);
      for(let y=43;y<(short?58:end-4);y+=9) square(60,y,2.1,2.1,seam);
    }
    if(cut==='pocket' || cut==='work') {
      fill('M66 48 H77 V59 L72 63 L66 59 Z',color);
      line('M66 51 H77',seam);
      if(cut==='work') fill('M43 48 H54 V59 L48 63 L43 59 Z',color);
    }
    if(['long','hood','zip','cardigan'].includes(cut)) {
      line('M17 83 L28 87 M92 87 L103 83',ink,1.3);
      line('M42 '+(end-7)+' H78',ink);
    }
  } else if(category==='bottom') {
    const skirt=['skirt','skort','midi','pleatSkirt'].includes(cut);
    const short=['skirt','skort','short','cargoShort'].includes(cut);
    const y=short?76:cut==='midi'||cut==='pleatSkirt'?98:cut==='culotte'?102:110;
    const edge={taper:44,jog:44,balloon:42,straight:39,ankle:40,denim:38,flare:32,pleat:35,cargo:35,culotte:31}[cut]||32;
    const arc=cut==='balloon'?'29 85 27 73':'';
    const rightArc=cut==='balloon'?'93 73 91 85':'';
    if(skirt) {
      fill('M42 15 Q59 18 78 15 L'+(cut==='pleatSkirt'?89:86)+' '+y+' Q60 '+(y+6)+' 31 '+y+' Z');
    } else {
      fill('M40 13 Q60 16 80 13 L87 34 '+rightArc+' '+(120-edge)+' '+y+' L64 '+y+' 60 45 56 '+y+' '+edge+' '+y+' '+arc+' 33 34 Z');
    }
    ctx.shadowColor='transparent';
    line('M40 21 Q60 24 80 21 M60 23 L60 37 Q59 42 55 44',ink,1);
    line('M40 25 Q44 31 49 31 M80 25 Q76 31 71 31',seam);
    square(59,17,2.6,2.6,ink);
    if(cut==='pleatSkirt') for(let x=42;x<=80;x+=8) line('M'+(60+(x-60)*.72)+' 24 L'+x+' '+(y-3),ink);
    if(cut==='pleat') line('M47 26 L45 101 M73 26 L75 101',seam);
    if(cut.startsWith('cargo')) {
      for(const x of [36,71]) {fill('M'+x+' 48 h13 v15 h-13 Z',color);line('M'+x+' 51 h13',seam);}
    }
    if(cut==='jog') line('M44 104 H55 M65 104 H76',ink,2);
  } else {
    const outline=cut==='runner'?'M14 72 Q24 60 30 60 L52 59 66 39 76 45 89 46 96 61 99 74 Q78 83 43 82 L19 82 Z':
      cut==='court'?'M13 71 Q24 62 42 59 L62 43 72 45 83 42 94 49 98 72 Q80 81 46 82 L18 81 Z':
      'M13 72 Q20 62 41 61 L60 48 72 44 86 48 95 53 98 74 Q80 80 44 81 L18 81 Z';
    fill(outline);
    ctx.shadowColor='transparent';
    const sole=cut==='samba'?'#826749':'#e6dec8';
    fill('M13 72 Q44 78 98 72 L97 83 Q45 90 15 82 Z',sole,shade(sole,.7));
    if(cut==='canvas') fill('M13 72 Q21 63 31 63 L35 76 Q22 76 13 72 Z',sole);
    if(cut==='runner') line('M20 71 L38 67 50 68 65 51 M73 58 L84 51 91 62',ink,3.2);
    if(cut==='court') line('M34 66 Q57 74 83 59 M72 51 86 50 92 70',seam,1.5);
    if(cut==='samba') {
      line('M18 69 Q27 65 41 66 L51 60',ink,1.6);
      line('M57 63 l-7 8 M64 60 l-8 11 M71 58 l-9 12','#424447',2.3);
    }
    for(let i=0;i<4;i++) line('M'+(43+i*4)+' '+(60-i*3)+' l9 1','#f3ead8',1.6);
  }
  const image=canvas.toDataURL('image/webp',.86);
  cached.set(key,image);
  return image;
}
