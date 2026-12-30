// Career Guider: vertical video for a job, an education call or another opportunity. Drawing helpers are the ones of the UGC Myth Busters videos.
const C={bg:'#0b1740',mid:'#16265c',line:'#33457f',y:'#fbbf24',ink:'#1b1302',w:'#fff',soft:'#c3cdee',red:'#f87171',green:'#4ade80',sky:'#60a5fa'};
const cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),lerp=(a,b,k)=>a+(b-a)*k;
const P=(t,a,b)=>cl((t-a)/(b-a)),io=k=>k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2,out=k=>1-Math.pow(1-k,3),back=k=>{const c=1.7;return k<=0?0:1+(c+1)*Math.pow(k-1,3)+c*Math.pow(k-1,2)};
const E=(t,a,b)=>io(P(t,a,b)),O=(t,a,b)=>out(P(t,a,b)),B=(t,a,b)=>back(P(t,a,b));
const T=(x,y,s,txt,o={})=>`<text x="${x}" y="${y}" font-size="${s}" font-weight="${o.w||700}" fill="${o.f||C.w}" text-anchor="${o.a||'middle'}" opacity="${o.o??1}">${txt}</text>`;
const G=(x,y,s,inner,o=1,r=0)=>o<=0?'':`<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})" opacity="${cl(o)}">${inner}</g>`;
const R=(x,y,w,h,r,f,e='')=>`<rect x="${x}" y="${y}" width="${Math.max(0,w)}" height="${Math.max(0,h)}" rx="${r}" fill="${f}" ${e}/>`;
const tick=(x,y,s,c=C.green)=>`<path d="M${x-s} ${y}l${s*.7} ${s*.7}L${x+s} ${y-s*.7}" fill="none" stroke="${c}" stroke-width="${s*.38}" stroke-linecap="round" stroke-linejoin="round"/>`;
const cross=(x,y,s,c=C.red)=>`<path d="M${x-s} ${y-s}L${x+s} ${y+s}M${x+s} ${y-s}L${x-s} ${y+s}" fill="none" stroke="${c}" stroke-width="${s*.4}" stroke-linecap="round"/>`;
// a person, feet at 0,0, about 250 high. m: 1 glad, 0 plain, -1 sad. a: right arm up 0..1. st: step phase
function man(o={}){const m=o.m??0,a=o.a??0,st=Math.sin((o.st||0)*Math.PI*2)*(o.st?16:0),girl=o.girl,sk='#c98a5b',sh=o.sh||'#fff',tr=o.tr||'#1e3a8a',bl=o.t%3.1<.12?.12:1,br=Math.sin((o.t||0)*2.2)*1.6;
const leg=girl?`<path d="M-34 -84L34 -84L46 -14L-46 -14Z" fill="${sh}"/><path d="M-16 -14v10M16 -14v10" stroke="${sk}" stroke-width="13"/>`:`<path d="M-14 -88L${-14-st} -8M14 -88L${14+st} -8" stroke="${tr}" stroke-width="25" stroke-linecap="round"/>`;
const shoe=`<ellipse cx="${-18-(girl?0:st)}" cy="-3" rx="19" ry="8" fill="#0f172a"/><ellipse cx="${18+(girl?0:st)}" cy="-3" rx="19" ry="8" fill="#0f172a"/>`;
const ang=lerp(12,-150,a),head=`<g transform="translate(0 ${-205+br+(m<0?6:0)}) rotate(${m<0?7:0})">${girl?`<path d="M-50 6C-52 -58 52 -58 50 6C54 58 40 74 34 82L-34 82C-40 74 -54 58 -50 6Z" fill="${o.sc||'#fff'}"/>`:''}<circle r="39" fill="${sk}"/>${girl?`<path d="M-41 2C-40 -46 40 -46 41 2C24 -26 -24 -26 -41 2Z" fill="${o.sc||'#fff'}"/>`:`<path d="M-41 -4C-44 -52 44 -54 41 -4C30 -22 8 -24 -14 -20C-28 -18 -36 -14 -41 -4Z" fill="#1c1410"/>`}<ellipse cx="-13" cy="2" rx="4.6" ry="${5.6*bl}" fill="#1c1410"/><ellipse cx="13" cy="2" rx="4.6" ry="${5.6*bl}" fill="#1c1410"/>${m<0?'<path d="M-21 -11L-8 -15M21 -11L8 -15" stroke="#1c1410" stroke-width="3.6" stroke-linecap="round"/>':''}<path d="M-13 ${m<0?22:17}Q0 ${17+m*13} 13 ${m<0?22:17}" fill="none" stroke="#1c1410" stroke-width="4" stroke-linecap="round"/></g>`;
return leg+shoe+`<path d="M-36 -160L-50 -100" stroke="${sk}" stroke-width="15" stroke-linecap="round"/><path d="M-37 ${-164+br}Q0 ${-180+br} 37 ${-164+br}L34 -82L-34 -82Z" fill="${sh}"/>${girl&&!o.sc?`<path d="M-4 -166L4 -166L7 -110L0 -100L-7 -110Z" fill="#1e3a8a"/>`:''}<path d="M-34 ${-160+br}L-44 -128" stroke="${sh}" stroke-width="21" stroke-linecap="round"/><g transform="translate(34 ${-158+br}) rotate(${ang})"><path d="M0 0L6 58" stroke="${sk}" stroke-width="15" stroke-linecap="round"/><path d="M0 0L3 28" stroke="${sh}" stroke-width="21" stroke-linecap="round"/></g>`+head}
function uni(k=0,c='#e8edff'){// university building, base at 0,0, 300 wide; k door open
return `<path d="M-165 -150L0 -232L165 -150Z" fill="${C.y}"/>${R(-150,-150,300,150,0,c)}${[-118,-66,66,118].map(x=>R(x-11,-134,22,134,3,'#aebbe6')).join('')}${R(-36,-104,72,104,4,'#0b1740')}<g>${R(-36,-104,36*(1-k*.85),104,2,'#7c4a21')}${R(36-36*(1-k*.85),-104,36*(1-k*.85),104,2,'#8d5628')}</g><circle cy="-184" r="17" fill="#0b1740"/><path d="M0 -194v11l7 5" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/>`}
// ---------- Career Guider daily template ----------
// window.V = the queue item, window.D = seconds of each scene (after the voice)
const LOOK={job:{c:C.sky,d:'#06122f',label:'வேலைவாய்ப்பு',ic:'bag'},education:{c:C.green,d:'#06281a',label:'கல்வி வாய்ப்பு',ic:'cap'},opportunity:{c:C.y,d:C.ink,label:'புதிய வாய்ப்பு',ic:'star'}};
const L=()=>LOOK[V.kind];
const icon={bag:(c,d)=>R(-120,-60,240,170,26,c)+`<path d="M-50 -60v-30q0 -22 22 -22h56q22 0 22 22v30" fill="none" stroke="${c}" stroke-width="20"/>`+R(-120,8,240,14,0,d)+R(-22,-6,44,42,8,d),
cap:(c,d)=>`<path d="M0 -100L170 -30L0 40L-170 -30Z" fill="${c}"/><path d="M-95 14V80Q0 130 95 80V14L0 54Z" fill="${c}" opacity=".75"/><path d="M150 -22V70" stroke="${c}" stroke-width="12" stroke-linecap="round"/><circle cx="150" cy="82" r="16" fill="${c}"/>`,
star:(c)=>`<path d="${[...Array(10)].map((_,i)=>{const r=i%2?58:130,a=-Math.PI/2+i*Math.PI/5;return(i?'L':'M')+(r*Math.cos(a)).toFixed(1)+' '+(r*Math.sin(a)).toFixed(1)}).join('')}Z" fill="${c}" stroke="${c}" stroke-width="18" stroke-linejoin="round"/>`};
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
const ctx=document.createElement('canvas').getContext('2d');
const wide=(s,z,w=800)=>{ctx.font=`${w} ${z}px "Anek Tamil Variable"`;return ctx.measureText(s).width};
/** Breaks a text into lines that fit, making it smaller until at most `max` lines are needed. */
function fit(s,W,z,max,w=800,min=22){for(;;z-=2){const out=[];let l='';for(const x of String(s).split(' ')){const n=l?l+' '+x:x;if(l&&wide(n,z,w)>W){out.push(l);l=x}else l=n}out.push(l);if((out.length<=max&&out.every(x=>wide(x,z,w)<=W))||z<=min)return{z,out}}}
function para(x,y,s,W,z,max,o={}){const f=fit(s,W,z,max,o.w||800),h=f.z*1.32;return{svg:f.out.map((l,i)=>T(x,y+f.z*.95+i*h,f.z,esc(l),o)).join(''),h:f.out.length*h}}
const SCN={
hook(t,d,s){const a=O(t,.1,.6),p=para(540,360,s.big,920,104,3,{f:C.w}),q=para(540,380+p.h,s.small||'',900,62,3,{f:L().c});
return G(0,lerp(40,0,a),1,p.svg,a)+G(0,lerp(40,0,O(t,1,1.5)),1,q.svg,O(t,1,1.5))+G(215,1450,1.75,man({t,m:1,sh:C.y,tr:'#334155',a:.0}))+G(450,1450,1.35,man({t:t+1,m:1,a:B(t,1.2,1.9)*.95}))+G(690,1450,1.7,man({t:t+2,m:1,girl:1,sh:'#0d9488',sc:'#5eead4'}))
+G(905,1290,B(t,.7,1.3)*(.85+.03*Math.sin(t*4)),icon[L().ic](L().c,L().d))},
title(t,d,s){const a=B(t,.1,.7),k=O(t,.5,1),p=fit(s.big,800,82,3),h=p.z*1.32,H=330+p.out.length*h,q=O(t,1.1,1.6);let y=430;
let g=R(80,y,920,H+(s.small?90:0),36,'#fff')+R(80,y,920,150,36,L().c)+R(80,y+90,920,60,0,L().c)+G(190,y+78,.42,icon[L().ic](L().d,L().c))+T(280,y+97,54,L().label,{a:'start',f:L().d,w:800});
g+=p.out.map((l,i)=>T(540,y+250+i*h,p.z,esc(l),{f:C.ink,w:800,o:k})).join('');const r=para(540,y+215+p.out.length*h,s.small||'',820,46,2,{f:'#1e3a8a',w:700,o:q});g+=r.svg;
return G(540,700,lerp(.9,1,a),`<g transform="translate(-540 -700)">${g}</g>`,a)+G(540,1440,1.35,man({t,m:1,a:B(t,1,1.6)*.95}))},
list(t,d,s){const n=s.items.length,gap=(d*.72)/n;let y=350;const p=para(540,y,s.head,920,72,2,{f:L().c,o:O(t,.1,.5)});y+=p.h+60;let o=p.svg;
s.items.forEach((x,i)=>{const at=.5+i*gap,k=B(t,at,at+.55),f=fit(x,690,50,3,700,32),h=f.z*1.3,H=Math.max(150,f.out.length*h+70);if(k>0)o+=G(540,y+H/2,Math.min(k,1.03),R(-460,-H/2,920,H,26,'#fff')+`<circle cx="-375" r="46" fill="${L().c}"/>`+(s.steps?T(-375,19,54,i+1,{f:L().d}):tick(-375,4,24,L().d))+f.out.map((l,j)=>T(-290,-(f.out.length*h)/2+f.z*.98+j*h,f.z,esc(l),{a:'start',f:C.ink,w:700})).join(''));y+=H+32});return o},
date(t,d,s){const a=B(t,.1,.7),k=B(t,.7,1.3),p=para(540,350,s.head||'விண்ணப்ப முடிவுத் திகதி',940,60,1,{f:C.w,o:O(t,.1,.5)});
let g=R(-300,-290,600,600,44,'#fff')+R(-300,-290,600,160,44,C.red)+R(-300,-190,600,60,0,C.red)+`<path d="M-160 -335v90M160 -335v90" stroke="#fff" stroke-width="28" stroke-linecap="round"/>`+T(0,-180,66,esc(s.month),{f:'#3b0505'})+G(0,120,k*(1+.02*Math.sin(t*5)),T(0,40,250,esc(s.day),{f:'#b91c1c'}))+T(0,268,50,esc(s.year),{f:'#51608f'});
const n=s.note?para(540,1230,s.note,900,54,2,{f:C.y,o:O(t,1.6,2.1)}).svg:'';return p.svg+G(540,850,a,g)+n},
end(t,d,s){const f=B(t,.2,.8),q=B(t,.9,1.5),h=B(t,2,2.6);
return T(540,400,58,'இன்னும் பல வாய்ப்புகள்',{o:O(t,.1,.5)})+T(540,475,58,'நம்ம website ல',{o:O(t,.1,.5)})+G(540,750,q,R(-215,-215,430,430,30,'#fff')+`<image href="qr.svg" x="-195" y="-195" width="390" height="390"/>`)
+T(540,1040,48,'careerguider.pages.dev',{f:C.y,o:O(t,1.1,1.6)})+G(540,1160,f*(1+.03*Math.sin(t*5)),R(-190,-60,380,120,60,C.y)+T(0,18,56,'Follow',{f:C.ink}))+G(540,1330,h,R(-430,-75,860,150,40,C.green)+para(0,-28,'தேவையானவங்களுக்கு share பண்ணுங்க',760,46,1,{f:'#06281a'}).svg)}
};
window.total=()=>D.reduce((a,b)=>a+b,0);
window.draw=T0=>{let s0=0,i=0;for(;i<D.length-1;i++){if(T0<s0+D[i])break;s0+=D[i]}
const s=V.scenes[i],d=D[i],t=T0-s0,f=(i?cl(t/.25):1)*(i<D.length-1?cl((d-t)/.2):1);
let h=`<g opacity="${f}">${SCN[s.type](t,d,s)}</g>`;
const w=wide(L().label,38)+70;
h+=para(540,1528,V.source_line,920,34,1,{f:C.soft,w:600}).svg+T(540,1608,28,'அறிவிப்பை வாசித்த பிறகே விண்ணப்பியுங்கள். AI குரல்.',{f:'#8e9cc9',w:500});
h+=R(80,1690,920,10,5,C.line)+R(80,1690,920*cl(T0/total()),10,5,L().c);
document.getElementById('s').innerHTML=`<rect width="1080" height="1920" fill="${C.bg}"/><clipPath id="lg"><circle cx="92" cy="182" r="44"/></clipPath><image href="logo.svg" x="48" y="138" width="88" height="88" clip-path="url(#lg)"/>`+T(154,196,42,'Career Guider',{a:'start'})+R(1032-w,142,w,80,40,L().c)+T(1032-w/2,195,38,L().label,{f:L().d})+h};
