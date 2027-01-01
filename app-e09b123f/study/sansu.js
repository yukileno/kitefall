let R = Math.random;
const UNITS=[];
function U(g,no,name,fn){UNITS.push({g,no,name,fn});}
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const int=(a,b)=>a+Math.floor(R()*(b-a+1));
const pick=a=>a[Math.floor(R()*a.length)];
const shuf=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(R()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const gcd=(a,b)=>b?gcd(b,a%b):a;
/* m を分母とする、約分できない分子（1〜max） */
const co=(m,max)=>{let a;do{a=int(1,max||m-1);}while(gcd(a,m)!==1||a===m);return a;};
const lcm=(a,b)=>a/gcd(a,b)*b;
/* 小数：整数 n を 10^p でわった数 */
const d=(n,p)=>String(Number((n/10**p).toFixed(p)));
const cm=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,',');
/* 分数 {分子/分母}。帯分数は 1{2/3} */
function fr(n,m){const g=gcd(n,m)||1;n/=g;m/=g;if(m===1)return String(n);if(n>m)return Math.floor(n/m)+`{${n%m}/${m}}`;return `{${n}/${m}}`;}
const raw=(n,m)=>`{${n}/${m}}`;
/* 式（答えの紙に1行だけ出す）。e を渡さなければ、「12÷8＝」「7＋□＝10」の形の問題から自動で作る */
function autoE(q,a){
  const N='[\\d{}\\/.,]+',O='[＋−×÷]';
  q=q.split('\n').pop();
  let m=q.match(new RegExp('^((?:'+N+'|[（）＋−×÷])+)＝$'));
  if(m)return m[1]+'＝'+a;
  m=q.match(new RegExp('^('+N+')('+O+')□＝('+N+')$'));
  if(m){const[,p,o,c]=m;return o==='＋'?`${c}−${p}＝${a}`:o==='−'?`${p}−${c}＝${a}`:o==='×'?`${c}÷${p}＝${a}`:`${p}÷${c}＝${a}`;}
  m=q.match(new RegExp('^□('+O+')('+N+')＝('+N+')$'));
  if(m){const[,o,p,c]=m;return o==='＋'?`${c}−${p}＝${a}`:o==='−'?`${c}＋${p}＝${a}`:o==='×'?`${c}÷${p}＝${a}`:`${c}×${p}＝${a}`;}
  return '';
}
const x=(q,a,f,e)=>{a=String(a);return {q,a,f:f||'',e:e||autoE(q,a)};};const xe=e=>(q,a,f)=>x(q,a,f,e);

const svg=(w,h,body)=>`<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" fill="none" stroke="#000" stroke-width="1.2">${body}</svg>`;
const tx=(x_,y,s,size,anchor)=>`<text x="${x_}" y="${y}" font-size="${size||12}" text-anchor="${anchor||'middle'}" fill="#000" stroke="none">${s}</text>`;
const ln=(a,b,c,e,w,dash)=>`<line x1="${a}" y1="${b}" x2="${c}" y2="${e}"${w?` stroke-width="${w}"`:''}${dash?' stroke-dasharray="4 3"':''}/>`;
const rc=(a,b,w,h,fill)=>`<rect x="${a}" y="${b}" width="${w}" height="${h}"${fill?` fill="${fill}"`:''}/>`;
const ci=(a,b,r,fill)=>`<circle cx="${a}" cy="${b}" r="${r}"${fill?` fill="${fill}"`:''}/>`;
const pg=(pts,fill)=>`<polygon points="${pts.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' ')}"${fill?` fill="${fill}"`:''}/>`;
function clock(h,m){
  let s=ci(50,50,46);
  for(let i=1;i<=12;i++){const a=i*Math.PI/6;s+=tx(50+36*Math.sin(a),54-36*Math.cos(a),i,10);}
  for(let i=0;i<60;i++){const a=i*Math.PI/30,r=i%5?43:41;s+=ln(50+r*Math.sin(a),50-r*Math.cos(a),50+46*Math.sin(a),50-46*Math.cos(a),.6);}
  const ha=(h%12+m/60)*Math.PI/6,ma=m*Math.PI/30;
  s+=ln(50,50,50+21*Math.sin(ha),50-21*Math.cos(ha),3.4)+ln(50,50,50+38*Math.sin(ma),50-38*Math.cos(ma),1.8)+ci(50,50,2.5,'#000');
  return svg(100,100,s);
}
function dots(n,shape){
  const per=n>10?10:5,rows=Math.ceil(n/per);let s='';
  for(let i=0;i<n;i++){const px=12+(i%per)*20+(per===10&&i%per>4?6:0),py=12+Math.floor(i/per)*20;
    s+=shape===1?rc(px-7,py-7,14,14):shape===2?pg([[px,py-8],[px+8,py+7],[px-8,py+7]]):ci(px,py,8);}
  return svg(per*20+(per===10?10:4),rows*20+4,s);
}
function bars(labels,vals,unit,step){
  const max=Math.ceil(Math.max(...vals)/step+0.5)*step,H=90,W=40+labels.length*30;
  let s=ln(30,10,30,100)+ln(30,100,W,100)+tx(14,8,unit,9);
  for(let v=0;v<=max;v+=step){const y=100-v/max*H;s+=ln(30,y,W,y,.4,1)+tx(26,y+3,v,9,'end');}
  vals.forEach((v,i)=>{const h=v/max*H;s+=rc(36+i*30,100-h,18,h,'#bbb')+tx(45+i*30,112,labels[i],10);});
  return svg(W+4,116,s);
}
function lineGraph(labels,vals,unit,lo,hi,step){
  const W=34+labels.length*28,Y=v=>100-(v-lo)/(hi-lo)*90;
  let s=ln(30,8,30,100)+ln(30,100,W,100)+tx(14,8,unit,9);
  for(let v=lo;v<=hi;v+=step)s+=ln(30,Y(v),W,Y(v),.4,1)+tx(26,Y(v)+3,v,9,'end');
  s+=`<polyline points="${vals.map((v,i)=>(44+i*28)+','+Y(v)).join(' ')}" stroke-width="1.8"/>`;
  vals.forEach((v,i)=>{s+=ci(44+i*28,Y(v),2.6,'#000')+tx(44+i*28,112,labels[i],10);});
  return svg(W+4,116,s);
}
function table(rows){
  const cw=rows[0].map((_,j)=>Math.max(...rows.map(r=>String(r[j]).length))*11+14),W=cw.reduce((a,b)=>a+b,0);
  let s='',y=1;
  rows.forEach(r=>{let px=1;r.forEach((c,j)=>{s+=rc(px,y,cw[j],20)+tx(px+cw[j]/2,y+14,c,11);px+=cw[j];});y+=20;});
  return svg(W+2,y+1,s);
}
/* 長方形（よこ w、たて h の表示）*/
function box2(wl,hl,ratio){
  const w=Math.max(50,Math.min(120,70*(ratio||1.5))),h=70;
  return svg(w+60,h+26,rc(10,6,w,h)+tx(10+w/2,h+20,wl)+tx(w+14,6+h/2+4,hl,12,'start'));
}
function tri(bl,hl){return svg(150,96,pg([[10,76],[120,76],[80,10]])+ln(80,10,80,76,1,1)+rc(80,69,7,7)+tx(65,90,bl)+tx(84,48,hl,12,'start'));}
function para(bl,hl){return svg(160,96,pg([[34,10],[144,10],[120,76],[10,76]])+ln(34,10,34,76,1,1)+rc(34,69,7,7)+tx(68,90,bl)+tx(38,46,hl,12,'start'));}
function trapz(a,b,h){return svg(160,110,pg([[45,22],[105,22],[145,86],[15,86]])+ln(45,22,45,86,1,1)+rc(45,79,7,7)+tx(75,16,a)+tx(80,101,b)+tx(49,58,h,12,'start'));}
function rhom(a,b){return svg(160,120,pg([[80,8],[140,58],[80,108],[20,58]])+ln(20,58,140,58,1,1)+ln(80,8,80,108,1,1)+tx(112,54,b,11)+tx(77,34,a,11,'end'));}
function cuboid(w,h,dp){return svg(170,116,pg([[14,40],[104,40],[104,98],[14,98]])+pg([[14,40],[44,14],[134,14],[104,40]])+pg([[104,40],[134,14],[134,72],[104,98]])+tx(59,112,w)+tx(124,96,dp,12,'start')+tx(138,45,h,12,'start'));}
function angle(deg,label){
  const a=deg*Math.PI/180,cx0=80,cy0=80,L=65;
  let s=ln(cx0,cy0,cx0+L,cy0,1.6)+ln(cx0,cy0,cx0+L*Math.cos(a),cy0-L*Math.sin(a),1.6);
  const r=18;s+=`<path d="M ${cx0+r} ${cy0} A ${r} ${r} 0 ${deg>180?1:0} 0 ${cx0+r*Math.cos(a)} ${cy0-r*Math.sin(a)}"/>`;
  s+=tx(cx0+32*Math.cos(a/2),cy0-32*Math.sin(a/2)+4,label||'あ',12);
  return svg(160,deg>180?155:96,s);
}
function circle(label,dia){return svg(120,104,ci(60,52,46)+ci(60,52,2,'#000')+(dia?ln(14,52,106,52)+tx(60,46,label):ln(60,52,106,52)+tx(83,46,label)));}
function ngon(n){const p=[];for(let i=0;i<n;i++){const a=-Math.PI/2+i*2*Math.PI/n;p.push([60+48*Math.cos(a),54+48*Math.sin(a)]);}return svg(120,108,pg(p));}
function prism(n,cyl){
  if(cyl)return svg(120,120,'<ellipse cx="60" cy="24" rx="40" ry="14"/><path d="M20 24 V94 A40 14 0 0 0 100 94 V24"/>');
  const t=[],b=[];for(let i=0;i<n;i++){const a=i*2*Math.PI/n+0.3;t.push([60+44*Math.cos(a),26+16*Math.sin(a)]);b.push([60+44*Math.cos(a),90+16*Math.sin(a)]);}
  let s=pg(t)+pg(b);t.forEach((p,i)=>{s+=ln(p[0],p[1],b[i][0],b[i][1]);});return svg(120,112,s);
}
/* 合同な2つの三角形。頂点 A B C と、うら返して回した D E F */
function congr(map,la){
  const P=[[30,12],[8,82],[92,82]],Q=P.map(p=>[210-p[0],94-p[1]]);
  let s=pg(P)+pg(Q);
  const lab=(pts,names)=>{const gx=(pts[0][0]+pts[1][0]+pts[2][0])/3,gy=(pts[0][1]+pts[1][1]+pts[2][1])/3;
    pts.forEach((p,i)=>{const dx=p[0]-gx,dy=p[1]-gy,l=Math.hypot(dx,dy);s+=tx(p[0]+dx/l*9,p[1]+dy/l*9+4,names[i],11);});};
  lab(P,['A','B','C']);lab(Q,map);
  if(la)s+=la;
  return svg(220,96,s).replace('viewBox="0 0 220 96"','viewBox="-8 0 236 98"');
}
function band(parts){
  let s='',px=5;parts.forEach((p,i)=>{const w=p[1]*2;s+=rc(px,18,w,26,['#ddd','#fff','#bbb','#eee','#fff'][i])+tx(px+w/2,35,p[0],10);px+=w;});
  for(let i=0;i<=10;i++)s+=ln(5+i*20,44,5+i*20,49,.8)+tx(5+i*20,59,i*10,8);
  return svg(212,64,tx(196,12,'（％）',9)+s);
}
function numberLine(start,step,n,mark,label){
  let s=ln(8,30,212,30);
  for(let i=0;i<=n*10;i++){const px=10+i*200/(n*10),big=i%10===0;s+=ln(px,30,px,big?19:25,big?1.2:.6);if(big)s+=tx(px,46,d(Math.round((start+step*i/10)*1000),3),10);}
  const mx=10+mark*200/(n*10);s+=pg([[mx,17],[mx-4,9],[mx+4,9]],'#000')+tx(mx,8,label,10);
  return svg(222,52,s);
}
function cubes(a,b){let s='';for(let i=0;i<a;i++)s+=rc(10+i*18,10,18,18);for(let i=0;i<b;i++)s+=rc(10+i*18,38,18,18);return svg(Math.max(a,b)*18+20,62,s);}
function tape(a,b,la,lb){return svg(220,66,rc(10,8,a,18,'#ccc')+rc(10,38,b,18,'#ccc')+tx(a+16,22,la,12,'start')+tx(b+16,52,lb,12,'start'));}
const SHAPES={
  'さんかく':(cx_,cy)=>pg([[cx_,cy-17],[cx_+18,cy+15],[cx_-18,cy+15]]),
  'しかく':(cx_,cy)=>rc(cx_-16,cy-15,32,30),
  'まる':(cx_,cy)=>ci(cx_,cy,17)
};
function shapeRow(list){return svg(list.length*44+4,44,list.map((k,i)=>SHAPES[k](24+i*44,22)).join(''));}
const solidDraw=[
  ['はこの　かたち',px=>rc(px-23,28,38,16)+pg([[px-23,28],[px-15,20],[px+23,20],[px+15,28]])+pg([[px+15,28],[px+23,20],[px+23,36],[px+15,44]])],
  ['つつの　かたち',px=>`<ellipse cx="${px}" cy="14" rx="15" ry="5"/><path d="M${px-15} 14 V40 A15 5 0 0 0 ${px+15} 40 V14"/>`],
  ['ボールの　かたち',px=>ci(px,28,18)+`<ellipse cx="${px}" cy="28" rx="18" ry="5" stroke-dasharray="3 3"/>`],
  ['さいころの　かたち',px=>rc(px-16,20,24,24)+pg([[px-16,20],[px-7,11],[px+17,11],[px+8,20]])+pg([[px+8,20],[px+17,11],[px+17,35],[px+8,44]])]
];

/* ================= 1年 ================= */
const obj1=['りんご','みかん','あめ','えんぴつ','おはじき','どんぐり','いろがみ','くり'];
U(1,1,'かずと すうじ',(L)=>{
  if(L===0){const n=int(1,10);return x('かずは いくつですか。',n,dots(n,int(0,2)));}
  if(L===1){const n=int(2,9),t=pick([0,1]);return t?x(`${n}より １ おおきい かずは？`,n+1):x(`${n}より １ ちいさい かずは？`,n-1);}
  const a=int(0,6),s=[a,a+1,a+2,a+3,a+4],h=int(0,4),a_=s[h];s[h]='□';return x(`□に はいる かずは？\n${s.join('、')}`,a_);
});
U(1,2,'なんばんめ',(L)=>{
  const n=int(5,8),k=int(1,n),left=pick([true,false]);
  let s='';for(let i=0;i<n;i++)s+=ci(12+i*22,22,9,(left?i===k-1:i===n-k)?'#000':'');
  const f=svg(n*22+4,44,tx(14,9,'ひだり',9)+tx(n*22-10,9,'みぎ',9)+s);
  if(L<2)return x(`くろい まるは、${left?'ひだり':'みぎ'}から なんばんめ？`,`${k}ばんめ`,f);
  const k2=left?n-k+1:n-k+1;return x(`くろい まるは、${left?'ひだり':'みぎ'}から ${k}ばんめです。${left?'みぎ':'ひだり'}からは なんばんめ？`,`${k2}ばんめ`,f);
});
U(1,3,'いくつと いくつ',(L)=>{
  const n=L===0?int(4,7):L===1?int(7,10):10,a=int(1,n-1);
  if(L===2&&R()<.5){const b=int(1,8),c=int(1,9-b);return x(`10は ${b}と ${c}と いくつ？`,10-b-c);}
  return pick([true,false])?xe(`${n}−${a}＝${n-a}`)(`${n}は ${a}と □`,n-a):xe(`${n}−${a}＝${n-a}`)(`${n}は □と ${a}`,n-a);
});
U(1,4,'いろいろな かたち',(L)=>{
  /* はこ(0)と さいころ(3)は どちらか一方だけ */
  const t=shuf([pick([0,3]),1,2]),k=int(0,t.length-1);
  const f=svg(t.length*52,60,t.map((s,i)=>solidDraw[s][1](26+i*52)+tx(26+i*52,58,'アイウエ'[i],11)).join(''));
  return x(`${solidDraw[t[k]][0]}は どれ？`,'アイウエ'[k],f);
});
U(1,5,'ふえたり へったり',(L)=>{
  const a=int(2,L?7:5),b=int(1,L?10-a:4),c=int(1,Math.min(a+b,5));
  if(L===0)return pick([true,false])?xe(`${a}＋${b}＝${a+b}`)(`${a}にん います。\n${b}にん きました。\nなんにんに なった？`,`${a+b}にん`):xe(`${a+b}−${b}＝${a}`)(`${a+b}こ あります。\n${b}こ たべました。\nのこりは？`,`${a}こ`);
  return xe(`${a}＋${b}−${c}＝${a+b-c}`)(`バスに ${a}にん。\n${b}にん のって、${c}にん おりました。\nなんにん？`,`${a+b-c}にん`);
});
function addQ(a,b){return x(`${a}＋${b}＝`,a+b);}
function subQ(a,b){return x(`${a}−${b}＝`,a-b);}
U(1,6,'たしざん（1）',(L)=>{
  if(L<2){const a=int(1,L?8:4),b=int(1,(L?10:5)-a);return addQ(a,b);}
  const a=int(2,7),b=int(1,9-a),o=pick(obj1);return xe(`${a}＋${b}＝${a+b}`)(`${o}が ${a}こと ${b}こ あります。\nあわせて なんこ？`,`${a+b}こ`);
});
U(1,7,'ひきざん（1）',(L)=>{
  if(L<2){const a=int(L?6:2,L?10:6),b=int(1,a-1);return subQ(a,b);}
  const a=int(5,10),b=int(1,a-1),o=pick(obj1);return xe(`${a}−${b}＝${a-b}`)(`${o}が ${a}こ あります。\n${b}こ あげると、\nのこりは なんこ？`,`${a-b}こ`);
});
U(1,8,'かずしらべ',(L)=>{
  const names=['いぬ','ねこ','とり','うま'],v=shuf([1,2,3,4,5,6,7]).slice(0,4);
  let s='';names.forEach((n,i)=>{for(let k=0;k<v[i];k++)s+=ci(20+i*34,84-k*12,5);s+=tx(20+i*34,104,n,10);});
  const f=svg(146,108,s+ln(4,92,142,92));
  if(L===0){const i=int(0,3);return x(`${names[i]}は いくつ？`,v[i],f);}
  if(L===1){const big=pick([true,false]),m=big?Math.max(...v):Math.min(...v);return x(`いちばん ${big?'おおい':'すくない'}のは？`,names[v.indexOf(m)],f);}
  const [i,j]=shuf([0,1,2,3]);const [p,q]=v[i]>v[j]?[i,j]:[j,i];return xe(`${v[p]}−${v[q]}＝${v[p]-v[q]}`)(`${names[p]}は ${names[q]}より いくつ おおい？`,v[p]-v[q],f);
});
U(1,9,'10より おおきい かず',(L)=>{
  if(L===0){const n=int(11,20);return x('かずは いくつですか。',n,dots(n,int(0,2)));}
  const a=int(1,9);
  if(L===1)return pick([0,1])?xe(`10＋${a}＝${10+a}`)(`10と ${a}で □`,10+a):xe(`${10+a}−10＝${a}`)(`${10+a}は 10と □`,a);
  const b=int(1,9-a||1);return a+b<10?pick([addQ(10+a,b),subQ(10+a+b,b)]):xe(`${10+a}−10＝${a}`)(`${10+a}は 10と □`,a);
});
U(1,10,'なんじ なんじはん',(L)=>{
  const h=int(1,12),m=L===0?0:pick([0,30]);
  if(L<2)return x('とけいは なんじ？（なんじはん）',m?`${h}じはん`:`${h}じ`,clock(h,m));
  const h2=h%12+1;return x(`とけいの １じかん あとは？`,m?`${h2}じはん`:`${h2}じ`,clock(h,m));
});
U(1,11,'おおきさくらべ（1）',(L)=>{
  if(L<2){const a=int(5,9),b=int(2,a-1),t=pick([true,false]);
    return x('ながいのは、うえと したの どちら？',t?'うえ':'した',tape((t?a:b)*18,(t?b:a)*18,'',''));}
  const a=int(5,12),b=int(2,a-1);return xe(`${a}−${b}＝${a-b}`)(`えんぴつは ますの ${a}こぶん、\nけしごむは ${b}こぶんです。\nちがいは ますの なんこぶん？`,`${a-b}こぶん`);
});
U(1,12,'3つの かずの けいさん',(L)=>{
  const t=pick(L===0?['++','--']:['++','--','+-','-+']);
  let a,b,c;
  if(t==='++'){a=int(1,5);b=int(1,4);c=int(1,10-a-b);}
  else if(t==='--'){a=int(6,10);b=int(1,3);c=int(1,a-b-1);}
  else if(t==='+-'){a=int(2,6);b=int(1,10-a);c=int(1,a+b-1);}
  else{a=int(4,10);b=int(1,a-1);c=int(1,10-a+b);}
  if(L===2&&R()<.6){b=int(1,9);a=10-b;c=int(1,9);return x(`${a}＋${b}＋${c}＝`,10+c);}
  const s1=t[0]==='+'?'＋':'−',s2=t[1]==='+'?'＋':'−';
  return x(`${a}${s1}${b}${s2}${c}＝`,`${a}${t[0]}${b}${t[1]}${c}`.match(/[+-]?\d+/g).reduce((n, v) => n + Number(v), 0));
});
U(1,13,'たしざん（2）くりあがり',(L)=>{
  const a=int(2,9),b=int(11-a,9);
  if(L<2)return addQ(a,b);
  if(R()<.5)return x(`${a}＋□＝${a+b}`,b);
  return xe(`${a}＋${b}＝${a+b}`)(`あかい はなが ${a}ほん、\nしろい はなが ${b}ほん。\nぜんぶで なんぼん？`,`${a+b}ほん`);
});
U(1,14,'かたちづくり',(L)=>{
  const k=pick(['さんかく','しかく','まる']),n=L===0?4:6;
  let list=[];do{list=[];for(let i=0;i<n;i++)list.push(pick(['さんかく','しかく','まる']));}while(!list.includes(k));
  const c=list.filter(v=>v===k).length;
  if(L<2)return x(`${k}は いくつ ありますか。`,c,shapeRow(list));
  const m=int(2,4);return xe(`${Array(m).fill(3).join('＋')}＝${m*3}`)(`ぼうで さんかくを ${m}こ、\nはなして つくります。\nぼうは なんぼん いる？`,m===2?'6ぽん':`${m*3}ほん`,shapeRow(['さんかく']));
});
U(1,15,'ひきざん（2）くりさがり',(L)=>{
  const a=int(11,18),b=int(a-9,9);
  if(L<2)return subQ(a,b);
  if(R()<.5)return x(`${a}−□＝${a-b}`,b);
  return xe(`${a}−${b}＝${a-b}`)(`こどもが ${a}にん います。\n${b}にん かえりました。\nのこりは なんにん？`,`${a-b}にん`);
});
U(1,16,'0の たしざんと ひきざん',(L)=>{
  const a=int(1,L?15:9);
  if(L===2)return pick([x(`${a}＋□＝${a}`,0),x(`${a}−□＝0`,a),x(`□−0＝${a}`,a),x(`□＋0＝${a}`,a),x(`${a}−□＝${a}`,0)]);
  return pick([addQ(a,0),addQ(0,a),subQ(a,0),subQ(a,a)]);
});
U(1,17,'ものと ひとの かず',(L)=>{
  const n=int(3,8),r=int(1,6);
  if(L===0)return xe(`${n+r}−${n}＝${r}`)(`いすが ${n+r}こ、こどもが ${n}にん。\nひとりずつ すわると、\nいすは なんこ あまる？`,`${r}こ`);
  if(L===1)return xe(`${n}＋${r}＝${n+r}`)(`${n}にんに ひとつずつ あめを\nくばると、${r}こ のこりました。\nあめは はじめ なんこ？`,`${n+r}こ`);
  const a=int(2,6),b=int(2,6);return xe(`${a}＋${b}＋1＝${a+b+1}`)(`こどもが １れつに ならんでいます。\nゆいさんの まえに ${a}にん、\nうしろに ${b}にん。みんなで？`,`${a+b+1}にん`);
});
U(1,18,'大きい かず',(L)=>{
  const t=int(2,9),o=int(0,9),n=t*10+o;
  if(L===0)return xe(`${t*10}＋${o}＝${n}`)(`10が ${t}こと 1が ${o}こで □`,n);
  if(L===1)return pick([x(`${n}の 十のくらいの すうじは？`,t),x(`${n}は 10が □こと 1が ${o}こ`,t),xe(`${n}＋1＝${n+1}`)(`${n}より 1 大きい かずは？`,n+1),x(`10が 10こで □`,100)]);
  const b=int(100,115),s=[b,b+1,b+2,b+3],h=int(0,3),a=s[h];s[h]='□';return x(`□に はいる かずは？\n${s.join('、')}`,a);
});
U(1,19,'なんじなんぷん',(L)=>{
  const h=int(1,12),m=L===0?int(1,11)*5:int(1,59);
  if(L<2)return x('とけいは なんじなんぷん？',`${h}じ${m}ぷん`.replace(/([10])ぷん/,'$1ぷん').replace(/([2579])ぷん/,'$1ふん'),clock(h,m));
  const mm=int(1,5)*5,add=int(1,4)*5;return x(`とけいの ${add}ぷん あとは？`.replace(/([2579])ぷん あと/,'$1ふん あと'),`${h}じ${mm+add}${(mm+add)%10===5?'ふん':'ぷん'}`,clock(h,mm));
});
U(1,20,'おなじ かずずつ',(L)=>{
  const a=int(2,5),b=int(2,L?5:3),o=pick(['あめ','クッキー','いちご']);
  if(L===0)return xe(`${Array(b).fill(a).join('＋')}＝${a*b}`)(`${a}こずつ ${b}にんに くばります。\n${o}は なんこ いる？`,`${a*b}こ`,'');
  if(L===1)return x(`${o}が ${a*b}こ あります。\n${b}にんで おなじ かずずつ\nわけると、ひとり なんこ？`,`${a}こ`);
  return x(`${o}が ${a*b}こ あります。\nひとりに ${a}こずつ あげると、\nなんにんに あげられる？`,`${b}にん`);
});
U(1,21,'100までの かずの けいさん',(L)=>{
  const t=int(1,8),u=int(1,10-t),o=int(1,6),p=int(1,9-o);
  if(L===0)return pick([addQ(t*10,u*10),subQ((t+u)*10,u*10)]);
  if(L===1)return pick([addQ(t*10+o,p),subQ(t*10+o+p,p),addQ(t*10,o),subQ(t*10+o,o)]);
  return pick([x(`${t*10}＋□＝${t*10+u*10}`,u*10),x(`□−${p}＝${t*10+o}`,t*10+o+p),xe(`${t*10}＋${u*10}＝${(t+u)*10}`)(`${t*10}えんの ガムと ${u*10}えんの\nあめを かいます。\nあわせて なんえん？`,`${(t+u)*10}えん`)]);
});
U(1,22,'おおい ほう すくない ほう',(L)=>{
  const a=int(5,12),b=int(1,4),o=pick(['あかい はな','いぬ','どんぐり','シール']);
  if(L===0)return xe(`${a}＋${b}＝${a+b}`)(`たろうさんは ${a}こ。\nはなこさんは それより ${b}こ おおい。\nはなこさんは なんこ？`,`${a+b}こ`);
  if(L===1)return xe(`${a}−${b}＝${a-b}`)(`しろい はなは ${a}ほん。\nあかい はなは それより ${b}ほん\nすくない。あかは なんぼん？`,`${a-b}${[1,6,8,10].includes(a-b)?'ぽん':a-b===3?'ぼん':'ほん'}`);
  return xe(`${a}−${b}＝${a-b}`)(`${o}が ${a}こ あります。\nこれは ひろとさんより ${b}こ おおい。\nひろとさんは なんこ？`,`${a-b}こ`);
});
U(1,23,'大きさくらべ（2）かさ・ひろさ',(L)=>{
  const a=int(6,12),b=int(2,a-1),f=pick([true,false]),p=f?a:b,q=f?b:a;
  if(L===0)return x(`みずが、アは コップ ${p}はい、\nイは コップ ${q}はい はいります。\nたくさん はいるのは？`,f?'ア':'イ');
  if(L===1)return x(`ばしょとりで、あかは ます ${p}こ、\nあおは ます ${q}こ とりました。\nひろいのは どちら？`,f?'あか':'あお');
  return xe(`${a}−${b}＝${a-b}`)(`アの みずは コップ ${a}はい、\nイは コップ ${b}はいです。\nちがいは コップ なんはい？`,`${a-b}${[1,6,8,10].includes(a-b)?'ぱい':a-b===3?'ばい':'はい'}`);
});

/* ================= 2年 ================= */
U(2,1,'ひょうと グラフ',(L)=>{
  const names=['いちご','りんご','ぶどう','もも'],v=shuf([2,3,4,5,6,7,8,9]).slice(0,4);
  const f=table([['くだもの',...names],['人数（人）',...v]]);
  if(L===0){const i=int(0,3);return x(`${names[i]}が すきな 人は 何人？`,`${v[i]}人`,f);}
  if(L===1){const [i,j]=shuf([0,1,2,3]),[p,q]=v[i]>v[j]?[i,j]:[j,i];return xe(`${v[p]}−${v[q]}＝${v[p]-v[q]}`)(`${names[p]}と ${names[q]}の 人数の ちがいは？`,`${v[p]-v[q]}人`,f);}
  return xe(`${v[0]}＋${v[1]}＋${v[2]}＋${v[3]}＝${v[0]+v[1]+v[2]+v[3]}`)('みんなで 何人ですか。',`${v[0]+v[1]+v[2]+v[3]}人`,f);
});
U(2,2,'たし算と ひき算',(L)=>{
  const a=int(12,79),b=int(2,9);
  if(L===0)return pick([addQ(a,b),subQ(a,b)]);
  if(L===1){const c=10-a%10||10;return pick([x(`${a}＋${b}＋${c}＝`,a+b+c),addQ(a,b),subQ(a,b),x(`${a}＋（${b}＋${10-b}）＝`,a+10)]);}
  return xe(`${a}−${b}＝${a-b}`)(`色紙が ${a}まい あります。\n${b}まい つかうと、\nのこりは 何まい？`,`${a-b}まい`);
});
U(2,3,'時こくと 時間',(L)=>{
  const h=int(1,10),m=int(0,7)*5,t=int(1,4)*5,hm=(a,b)=>`${a}時${b?b+'分':''}`;
  if(L===0)return pick([x('1時間は 何分？','60分'),x('1日は 何時間？','24時間'),x('午前は 何時間？','12時間'),x(`長いはりが ${m/5||6}を さすと、\n何分ですか。`,`${m||30}分`),x('時計の 時こくは？',hm(h,m),clock(h,m))]);
  if(L===1)return x(`時計の 時こくから ${t}分後は\n何時何分？`,hm(h,m+t),clock(h,m));
  return pick([x(`${hm(h,m)}から ${hm(h,m+t)}までの\n時間は 何分？`,`${t}分`),x(`${hm(h,m+t)}の ${t}分前の\n時こくは？`,hm(h,m)),xe(`60＋${m+5}＝${65+m}`)(`1時間${m+5}分は 何分？`,`${65+m}分`)]);
});
U(2,4,'長さ',null);
UNITS[UNITS.length-1].fn=(L)=>{
  const c=int(2,15),m=int(1,8);
  if(L===0)return pick([x(`${c}cm＝□mm`,c*10),x(`${c*10}mm＝□cm`,c),x(`${c}cm${m}mm＝□mm`,c*10+m)]);
  if(L===1){const c2=int(1,9);return pick([x(`${c}cm${m}mm＋${c2}cm＝`,`${c+c2}cm${m}mm`),x(`${c+c2}cm${m}mm−${c2}cm＝`,`${c}cm${m}mm`),x(`${c*10+m}mm＝□cm□mm`,`${c}cm${m}mm`)]);}
  const n=int(1,9-m);return x(`${c}cm${m}mmの 線と ${n}mmの 線を\nあわせると、何cm何mm？`,`${c}cm${m+n}mm`);
};
function hAdd(a,b){return x(`${a}＋${b}＝`,a+b);}
U(2,5,'たし算と ひき算の ひっ算（1）',(L)=>{
  const a=int(21,69),b=int(11,99-a);
  if(L===0)return pick([hAdd(a,b),subQ(a+b,b)]);
  if(L===1){const p=int(2,8)*10+int(3,9),q=int(1,(99-p)/10|0)*10+int(11-p%10,9)%10;return q>9&&p+q<100?pick([hAdd(p,q),subQ(p+q,q)]):subQ(a+b,b);}
  return pick([xe(`${a}＋${b}＝${a+b}`)(`${a}円の パンと ${b}円の ジュースを\n買います。あわせて 何円？`,`${a+b}円`),xe(`${a+b}−${b}＝${a}`)(`${a+b}ページの 本を ${b}ページ\n読みました。のこりは 何ページ？`,`${a}ページ`)]);
});
U(2,6,'100を こえる 数',(L)=>{
  const h=int(1,9),t=int(0,9),o=int(0,9),n=h*100+t*10+o;
  if(L===0)return pick([xe(`${h*100}＋${t*10}＋${o}＝${n}`)(`100を ${h}こ、10を ${t}こ、\n1を ${o}こ あわせた 数は？`,n),xe(`${h*10+t}×10＝${(h*10+t)*10}`)(`10を ${h*10+t||12}こ あつめた 数は？`,(h*10+t)*10),xe('100×10＝1000')('100を 10こ あつめた 数は？',1000)]);
  if(L===1){const a=int(2,9)*10,b=int(2,9)*10;return pick([addQ(a,b),subQ(a+b,b),addQ(h*100,t*10),x(`${n}は 100を □こ、10を ${t}こ、\n1を ${o}こ あわせた 数`,h)]);}
  const a=int(100,800);return pick([x(`大きい ほうを 書きましょう。\n${n} と ${n+pick([9,90,-9,-90])}`,''),xe(`${a}＋10＝${a+10}`)(`${a}より 10 大きい 数は？`,a+10),xe(`${a}−1＝${a-1}`)(`${a}より 1 小さい 数は？`,a-1)]);
});
UNITS[UNITS.length-1].fn=(function(f){return L=>{if(L<2)return f(L);const a=int(100,800),b=a+pick([9,90,11,101]);return pick([x(`大きい ほうを 書きましょう。\n${a} と ${b}`,b),x(`小さい ほうを 書きましょう。\n${b} と ${a}`,a),xe(`${a}＋10＝${a+10}`)(`${a}より 10 大きい 数は？`,a+10),xe(`${a}−1＝${a-1}`)(`${a}より 1 小さい 数は？`,a-1)]);};})(UNITS[UNITS.length-1].fn);
U(2,7,'かさ',(L)=>{
  const l=int(1,9),dl=int(1,9);
  if(L===0)return pick([x(`${l}L＝□dL`,l*10),x(`${l*10}dL＝□L`,l),x(`${l}dL＝□mL`,l*100),x('1L＝□mL',1000)]);
  if(L===1)return pick([x(`${l}L${dl}dL＝□dL`,l*10+dl),x(`${l*10+dl}dL＝□L□dL`,`${l}L${dl}dL`),x(`${l}L${dl}dL＋${dl}L＝`,`${l+dl}L${dl}dL`)]);
  const a=int(1,9-dl>0?9-dl:1);return x(`ジュースが ${l}L${dl}dL あります。\n${a}dL ふやすと、どれだけ？`,dl+a===10?`${l+1}L`:dl+a>10?`${l+1}L${dl+a-10}dL`:`${l}L${dl+a}dL`);
});
U(2,8,'たし算と ひき算の ひっ算（2）',(L)=>{
  const a=int(35,99),b=int(101-a>12?101-a:12,99);
  if(L===0)return pick([hAdd(a,b),subQ(a+b,b)]);
  if(L===1){const p=int(105,180),q=int(p-99,99);return pick([subQ(p,q),hAdd(a,b),hAdd(int(100,800),int(11,89))]);}
  return pick([xe(`${a}＋${b}＝${a+b}`)(`きのうは ${a}こ、今日は ${b}こ\nひろいました。あわせて 何こ？`,`${a+b}こ`),xe(`${a+b}−${b}＝${a}`)(`${a+b}円 もっています。\n${b}円の ノートを 買うと、\nのこりは 何円？`,`${a}円`),x(`□＋${b}＝${a+b}`,a)]);
});
U(2,9,'しきと 計算',(L)=>{
  const a=int(12,59),b=int(1,9),c=10-b,k=int(2,8)*10;
  if(L===0)return x(`${a}＋（${b}＋${c}）＝`,a+10);
  if(L===1)return pick([x(`${b}＋${a}＋${c}＝`,a+10),x(`${a}＋${k}−${a}＝`,k),x(`（${b}＋${c}）＋${a}＝`,a+10),x(`${k+a%10}−（${b}＋${c}）＝`,k+a%10-10)]);
  return xe(`${a}＋${b}＋${c}＝${a+10}`)(`はじめに ${a}まい ありました。\n${b}まいと ${c}まいを もらうと、\n全部で 何まい？`,`${a+10}まい`);
});
const kuku=(L,dans)=>{
  const a=pick(dans),b=int(1,9),o=pick([['皿','こ','りんご'],['ふくろ','こ','あめ'],['はこ','本','えんぴつ'],['たば','まい','色紙']]);
  if(L===0)return x(`${a}×${b}＝`,a*b);
  if(L===1)return R()<.5?x(`${a}×${b}＝`,a*b):x(`${a}×□＝${a*b}`,b);
  return xe(`${a}×${b}＝${a*b}`)(`1${o[0]}に ${o[2]}が ${a}${o[1]}ずつ。\n${b}${o[0]}分では 全部で 何${o[1]}？`,`${a*b}${o[1]}`);
};
U(2,10,'かけ算（1）2・3・4・5のだん',L=>kuku(L,[2,3,4,5]));
U(2,11,'かけ算（2）6・7・8・9・1のだん',L=>kuku(L,[6,7,8,9,1]));
U(2,12,'三角形と 四角形',(L)=>{
  const sh=pick([['三角形',[[60,8],[10,84],[112,80]]],['四角形',[[14,14],[104,8],[112,84],[8,72]]],['長方形',[[8,18],[112,18],[112,78],[8,78]]],['正方形',[[26,10],[98,10],[98,82],[26,82]]],['直角三角形',[[14,10],[14,82],[110,82]]]]);
  const mark=sh[0]==='直角三角形'?rc(14,72,10,10):(sh[0]==='長方形'?rc(8,18,8,8)+rc(104,18,8,8)+rc(8,70,8,8)+rc(104,70,8,8):sh[0]==='正方形'?rc(26,10,8,8)+rc(90,10,8,8)+rc(26,74,8,8)+rc(90,74,8,8)+tx(62,93,'4cm',10)+tx(102,50,'4cm',10,'start'):'');
  if(L===0)return x('いちばん ぴったりの\n名前は？',sh[0],svg(130,96,pg(sh[1])+mark));
  if(L===1)return pick([x('三角形の へんは 何本？','3本'),x('四角形の ちょう点は 何こ？','4こ'),x('長方形の 直角は 何こ？','4こ'),x('直角三角形の 直角は 何こ？','1こ'),x('正方形の 4つの へんの 長さは、\n同じですか、ちがいますか。','同じ')]);
  const a=int(3,9),b=int(2,a-1);return pick([xe(`（${a}＋${b}）×2＝${2*(a+b)}`)(`たて ${b}cm、よこ ${a}cmの 長方形の\nまわりの 長さは？`,`${2*(a+b)}cm`,box2(`${a}cm`,`${b}cm`)),xe(`${a}×4＝${4*a}`)(`1つの へんが ${a}cmの 正方形の\nまわりの 長さは？`,`${4*a}cm`,box2(`${a}cm`,`${a}cm`,1))]);
});
U(2,13,'かけ算の きまり',(L)=>{
  const a=int(2,9),b=int(3,9);
  if(L===0)return pick([x(`${a}×${b}＝${b}×□`,a),x(`${a}のだんは、かける数が\n1ふえると いくつ ふえる？`,a)]);
  if(L===1)return pick([x(`${a}×${b}＝${a}×${b-1}＋□`,a),x(`${a}×${int(10,12)}＝`,''),x(`${a}×□＝${a*b}`,b),x(`□×${b}＝${a*b}`,a)]);
  const c=int(10,13);return pick([x(`${a}×${c}＝`,a*c),x(`${c}×${a}＝`,a*c),x(`九九の ひょうで、答えが ${a*b}に\nなる 九九を 1つ 書きましょう。`,`(例)${a}×${b}`)]);
});
UNITS[UNITS.length-1].fn=(function(f){return L=>{const r=f(L);if(r.a===''){const m=r.q.match(/(\d+)×(\d+)/);r.a=String(m[1]*m[2]);r.e=r.q+r.a;}return r;};})(UNITS[UNITS.length-1].fn);
U(2,14,'100cmを こえる 長さ',(L)=>{
  const m=int(1,9),c=int(1,99);
  if(L===0)return pick([x(`${m}m＝□cm`,m*100),x(`${m}m${c}cm＝□cm`,m*100+c),x(`${m*100}cm＝□m`,m)]);
  if(L===1){const a=int(1,4),c2=int(1,40);return pick([x(`${m*100+c}cm＝□m□cm`,`${m}m${c}cm`),x(`${m}m${c%50}cm＋${a}m＝`,`${m+a}m${c%50}cm`),x(`${m}m${c%50+1}cm＋${c2}cm＝`,`${m}m${c%50+1+c2}cm`)]);}
  const h=int(1,30);return x(`高さ ${m}m${h}cmの たなの 上に、\n高さ ${c%60+1}cmの はこを おきます。\nあわせた 高さは？`,`${m}m${h+c%60+1}cm`);
});
U(2,15,'1000を こえる 数',(L)=>{
  const a=int(1,9),b=int(0,9),c=int(0,9),e=int(0,9),n=a*1000+b*100+c*10+e;
  if(L===0)return xe(`${a*1000}＋${b*100}＋${c*10}＋${e}＝${n}`)(`1000を ${a}こ、100を ${b}こ、\n10を ${c}こ、1を ${e}こ\nあわせた 数は？`,n);
  if(L===1){const k=int(11,95);return pick([xe(`100×${k}＝${k*100}`)(`100を ${k}こ あつめた 数は？`,k*100),xe(`${k*100}÷100＝${k}`)(`${k*100}は 100を 何こ\nあつめた 数？`,`${k}こ`),xe(`1000×10＝10000`)('1000を 10こ あつめた 数は？',10000),addQ(a*100,(b||5)*100)]);}
  return pick([xe(`${n}＋100＝${n+100}`)(`${n}より 100 大きい 数は？`,n+100),xe(`10000−1＝9999`)('10000より 1 小さい 数は？',9999),xe(`10000−${a*100}＝${10000-a*100}`)(`10000より ${a*100} 小さい 数は？`,10000-a*100),subQ(1000,a*100)]);
});
U(2,16,'はこの 形',(L)=>{
  const a=int(3,9);
  if(L===0)return pick([x('はこの 形の 面は 何こ？','6こ',cuboid('','','')),x('はこの 形の へんは 何本？','12本',cuboid('','','')),x('はこの 形の ちょう点は 何こ？','8こ',cuboid('','',''))]);
  if(L===1)return pick([x('さいころの 形の 面の 形は？','正方形'),x('たて、よこ、高さが ぜんぶ ちがう\nはこの 形では、同じ 大きさの 面は\n何こずつ ありますか。','2こ'),x(`ひごと ねん土玉で さいころの 形を\n作ります。${a}cmの ひごは 何本？`,'12本'),x('はこの 形を 作る ねん土玉は 何こ？','8こ')]);
  return xe(`${a}×12＝${a*12}`)(`1つの へんが ${a}cmの さいころの\n形を ひごで 作ります。\nひごの 長さは 全部で 何cm？`,`${a*12}cm`);
});
U(2,17,'分数（2年）',(L)=>{
  const k=pick([2,3,4,8]),n=int(1,6)*k;
  if(L===0){let s='';const i0=int(0,k-1);for(let i=0;i<k;i++)s+=rc(10+i*(160/k),10,160/k,30,i===i0?'#999':'');return x('色の ついた ところは、\nもとの 大きさの 何分の一？',raw(1,k),svg(180,50,s));}
  if(L===1)return xe(`${n}÷${k}＝${n/k}`)(`${n}この ${raw(1,k)}は 何こ？`,`${n/k}こ`);
  return xe(`${n/k}×${k}＝${n}`)(`ある 数の ${raw(1,k)}は ${n/k}こです。\nもとの 数は 何こ？`,`${n}こ`);
});

/* ================= 3年 ================= */
U(3,1,'九九の表とかけ算',(L)=>{
  const a=int(2,9),b=int(2,9);
  if(L===0)return pick([x(`${a}×10＝`,a*10),x(`10×${a}＝`,a*10),x(`${a}×0＝`,0),x(`0×${b}＝`,0)]);
  if(L===1)return pick([x(`${a}×□＝${a*b}`,b),x(`${a}×${b}＝${a}×${b-1}＋□`,a),x(`□×${b}＝${a*b}`,a)]);
  const c=int(11,14),s=int(2,c-2);return pick([x(`${a}×${c}＝`,a*c),x(`${c}×${a}＝`,a*c)]);
});
const divQ=(a,b)=>x(`${a*b}÷${a}＝`,b);
U(3,2,'わり算',(L)=>{
  const a=int(2,9),b=int(2,9);
  if(L===0)return divQ(a,b);
  if(L===1)return pick([divQ(a,b),x(`${a}0÷${a}＝`,10),x(`${a*2}0÷${a}＝`,20),x(`0÷${a}＝`,0),x(`${b}÷1＝`,b)]);
  return pick([xe(`${a*b}÷${a}＝${b}`)(`${a*b}このあめを ${a}人で同じ数ずつ\n分けると、1人分は何こ？`,`${b}こ`),xe(`${a*b}÷${a}＝${b}`)(`${a*b}本のえんぴつを 1人に${a}本ずつ\n配ると、何人に配れますか。`,`${b}人`)]);
});
U(3,3,'たし算とひき算の筆算',(L)=>{
  if(L<2){const a=int(123,L?889:499),b=int(105,L?999-a+500:999-a);return pick([hAdd(a,b),subQ(a+b,b)]);}
  const a=int(1200,6800),b=int(350,2900);return pick([hAdd(a,b),subQ(a+b,b),xe(`${cm(10000)}−${cm(a)}＝${cm(10000-a)}`)(`${cm(a)}円の本を買って、${cm(10000)}円\n出しました。おつりは何円？`,`${cm(10000-a)}円`)]);
});
U(3,4,'時こくと時間（3年）',(L)=>{
  const h=int(1,10),m=int(5,55),t=int(12,58),tm=h*60+m+t,f=v=>`${Math.floor(v/60)}時${v%60?v%60+'分':''}`;
  if(L===0)return pick([x(`${t}秒＋${60-t}秒＝□分`,1),x(`${h%5+1}分＝□秒`,(h%5+1)*60),x(`1分${t}秒＝□秒`,60+t),x(`${60+t}秒＝□分□秒`,`1分${t}秒`)]);
  if(L===1)return x(`${h}時${m}分から ${t}分後の\n時こくは？`,f(tm));
  return pick([x(`${f(h*60+m)}から ${f(tm)}までの\n時間は何分？`,`${t}分`),x(`${f(tm)}の ${t}分前の時こくは？`,f(h*60+m))]);
});
U(3,5,'一万をこえる数',(L)=>{
  const a=int(1,9),b=int(0,9),c=int(1,9),n=a*10000+b*1000+c*100;
  if(L===0)return pick([x(`一万を${a}こ、千を${b}こ、百を${c}こ\nあわせた数を数字で書きましょう。`,cm(n)),xe(`${a*10+b}×10＝${(a*10+b)*10}`)(`${a*10+b}を10倍した数は？`,(a*10+b)*10)]);
  if(L===1){const k=int(12,980);return pick([xe(`${k}×100＝${cm(k*100)}`)(`${k}を100倍した数は？`,cm(k*100)),xe(`${k*10}÷10＝${k}`)(`${k*10}を10でわった数は？`,k),xe(`1000×${k}＝${cm(k*1000)}`)(`1000を${k}こ集めた数は？`,cm(k*1000)),xe(`${a}＋${c}＝${a+c}`)(`${a}万＋${c}万＝□万`,a+c)]);}
  return x('↑の目もりが表す数は？',cm(a*10000+c*1000),numberLine(a*10000,10000,3,c,'あ'));
});
U(3,6,'表とグラフ',(L)=>{
  const names=['月','火','水','木'],k=pick([2,5,10]),v=shuf([1,2,3,4,5,6,7]).slice(0,4).map(n=>n*k);
  const f=bars(names,v,'（さつ）',k*(k===10?1:1));
  if(L===0){const i=int(0,3);return x(`かし出した本の数。\n${names[i]}曜日は何さつ？`,`${v[i]}さつ`,f);}
  if(L===1){const [i,j]=shuf([0,1,2,3]),[p,q]=v[i]>v[j]?[i,j]:[j,i];return xe(`${v[p]}−${v[q]}＝${v[p]-v[q]}`)(`${names[p]}曜日は${names[q]}曜日より\n何さつ多い？`,`${v[p]-v[q]}さつ`,f);}
  return xe(`${v[0]}＋${v[1]}＋${v[2]}＋${v[3]}＝${v[0]+v[1]+v[2]+v[3]}`)('4日間で、あわせて何さつ？',`${v[0]+v[1]+v[2]+v[3]}さつ`,f);
});
U(3,7,'たし算とひき算（暗算）',(L)=>{
  const a=int(23,78),b=int(14,69);
  if(L===0)return pick([hAdd(a,b),subQ(a+b,b)]);
  if(L===1)return pick([hAdd(a*10,b*10),subQ((a+b)*10,b*10),subQ(100,a),subQ(1000,a*10)]);
  return pick([x(`${a}＋□＝100`,100-a),x(`□−${b}＝${a}`,a+b),hAdd(a+100,99),subQ(a+200,98)]);
});
U(3,8,'長さ（km）',(L)=>{
  const k=int(1,8),m=int(1,19)*50;
  if(L===0)return pick([x(`${k}km＝□m`,cm(k*1000)),x(`${cm(k*1000)}m＝□km`,k),x(`${k}km${m}m＝□m`,cm(k*1000+m))]);
  if(L===1)return pick([x(`${cm(k*1000+m)}m＝□km□m`,`${k}km${m}m`),x(`${m}m＋${1000-m}m＝□km`,1),x(`${k}km${m}m＋${k}km＝`,`${2*k}km${m}m`),x(`1km−${m}m＝□m`,1000-m)]);
  const a=int(4,9)*100,b=int(2,8)*100+50,t=a+b;return x(`家から駅まで${a}m、駅から公園まで\n${b}mです。道のりはあわせて\n何km何m？`,`${Math.floor(t/1000)}km${t%1000?t%1000+'m':''}`);
});
U(3,9,'あまりのあるわり算',(L)=>{
  const a=int(2,9),b=int(2,9),r=int(1,a-1),n=a*b+r;
  if(L<2)return x(`${n}÷${a}＝`,`${b}あまり${r}`);
  return pick([xe(`${n}÷${a}＝${b}あまり${r}`)(`${n}このりんごを1箱に${a}こずつ\n入れます。全部入れるには、\n箱は何箱いりますか。`,`${b+1}箱`),xe(`${n}÷${a}＝${b}あまり${r}`)(`${n}cmのリボンから${a}cmのリボンは\n何本とれますか。`,`${b}本`),xe(`${n}÷${a}＝${b}あまり${r}`)(`${n}このあめを${a}人で同じ数ずつ\n分けます。1人分と、あまりは？`,`${b}こ あまり${r}こ`)]);
});
U(3,10,'重さ',(L)=>{
  const k=int(1,8),g=int(1,19)*50;
  if(L===0)return pick([x(`${k}kg＝□g`,cm(k*1000)),x(`${cm(k*1000)}g＝□kg`,k),x(`${k}kg${g}g＝□g`,cm(k*1000+g)),x(`${k}t＝□kg`,cm(k*1000))]);
  if(L===1)return pick([x(`${cm(k*1000+g)}g＝□kg□g`,`${k}kg${g}g`),x(`${g}g＋${1000-g}g＝□kg`,1),x(`${k}kg${g}g−${g}g＝`,`${k}kg`)]);
  const b=int(2,9)*50,t=b+g+k*100;return x(`重さ${b}gのかごに、${cm(g+k*100)}gの\nみかんを入れます。\n全体の重さは？`,t>=1000?`${Math.floor(t/1000)}kg${t%1000?t%1000+'g':''}`:`${t}g`);
});
U(3,11,'円と球',(L)=>{
  const r=int(2,12);
  if(L===0)return pick([xe(`${r}×2＝${r*2}`)(`半径${r}cmの円の直径は何cm？`,`${r*2}cm`,circle(`${r}cm`)),xe(`${r*2}÷2＝${r}`)(`直径${r*2}cmの円の半径は何cm？`,`${r}cm`,circle(`${r*2}cm`,1))]);
  if(L===1)return pick([xe(`${r*2}÷2＝${r}`)(`直径${r*2}cmの球の半径は何cm？`,`${r}cm`),xe(`${r}×2＝${r*2}`)(`半径${r}cmの球の直径は何cm？`,`${r*2}cm`),x('球を切った切り口の形は？','円')]);
  const n=int(2,5);return xe(`${r}×2×${n}＝${r*2*n}`)(`半径${r}cmの円を${n}こ、横に\nぴったりならべます。\n全体の横の長さは？`,`${r*2*n}cm`);
});
U(3,12,'何倍でしょう',(L)=>{
  const a=int(3,9),b=int(2,8);
  if(L===0)return xe(`${a}×${b}＝${a*b}`)(`${a}cmの${b}倍は何cm？`,`${a*b}cm`);
  if(L===1)return xe(`${a*b}÷${a}＝${b}`)(`${a*b}mは${a}mの何倍？`,`${b}倍`);
  return xe(`${a*b}÷${b}＝${a}`)(`赤いテープは${a*b}cmで、白いテープの\n${b}倍です。白いテープは何cm？`,`${a}cm`);
});
U(3,13,'計算のじゅんじょ',(L)=>{
  const a=int(2,9),b=int(2,5),c=int(2,5);
  if(L===0)return x(`${a}×${b}×${c}＝`,a*b*c);
  if(L===1){const k=int(12,89);return pick([x(`${k}×5×2＝`,k*10),x(`${k}＋${a*3}＋${100-a*3}＝`,k+100),x(`（${a}×${b}）×${c}＝${a}×（${b}×□）`,c)]);}
  return xe(`${a*10}×${b}×${c}＝${cm(a*10*b*c)}`)(`1こ${a*10}円のおかしを${b}こずつ\n${c}人に配ります。\n代金は全部で何円？`,`${cm(a*10*b*c)}円`);
});
const mul=(a,b)=>x(`${a}×${b}＝`,a*b);
U(3,14,'1けたをかけるかけ算の筆算',(L)=>{
  const k=int(3,9);
  if(L===0)return mul(int(12,49),int(2,5));
  if(L===1)return mul(pick([int(24,99),int(123,489)]),k);
  const p=int(105,398);return pick([mul(int(234,987),k),xe(`${p}×${k}＝${cm(p*k)}`)(`1こ${p}円のケーキを${k}こ買うと、\n代金は何円？`,`${cm(p*k)}円`)]);
});
U(3,15,'式と計算',(L)=>{
  const a=int(2,9),b=int(2,9),c=int(2,9);
  if(L===0)return pick([x(`（${a}＋${b}）×${c}＝`,(a+b)*c),x(`${a}×${c}＋${b}×${c}＝`,(a+b)*c)]);
  if(L===1)return pick([x(`（${a}＋${b}）×${c}＝${a}×${c}＋${b}×□`,c),x(`${a+10}×${c}−${a}×${c}＝`,10*c),x(`（${a+b}−${b}）×${c}＝`,a*c)]);
  return xe(`（${a*10}＋${b*10}）×${c}＝${cm((a+b)*10*c)}`)(`${a*10}円のえんぴつと${b*10}円の消しゴムを\n1組にして、${c}組買います。\n代金は何円？`,`${cm((a+b)*10*c)}円`);
});
const fadd=(n,m,k,op)=>x(`${raw(n,k)}${op}${raw(m,k)}＝`,op==='＋'?(n+m===k?'1':raw(n+m,k)):raw(n-m,k));
U(3,16,'分数（3年）',(L)=>{
  const k=int(4,10),a=int(1,k-2),b=int(1,k-1-a);
  if(L===0)return pick([fadd(a,b,k,'＋'),fadd(a+b,b,k,'−')]);
  if(L===1)return pick([fadd(a,k-a,k,'＋'),x(`1−${raw(a,k)}＝`,raw(k-a,k)),fadd(a,b,k,'＋'),xe(`${raw(1,k)}×${a+1}＝${raw(a+1,k)}`)(`${raw(1,k)}の${a+1}こ分は？`,raw(a+1,k))]);
  return xe(`${raw(a,k)}＋${raw(b,k)}＝${raw(a+b,k)}`)(`テープを${raw(a,k)}m使い、また${raw(b,k)}m\n使いました。あわせて何m使った？`,`${raw(a+b,k)}m`);
});
U(3,17,'三角形（二等辺・正三角形）',(L)=>{
  const a=int(4,9),b=int(2,2*a-1)===a?a+1:int(3,a+2);
  if(L===0){const eq=pick([true,false]);return x('この三角形の、いちばん\nぴったりの名前は？',eq?'正三角形':'二等辺三角形',svg(140,100,pg(eq?[[70,8],[22,91],[118,91]]:[[70,6],[36,92],[104,92]])+(eq?tx(34,50,`${a}cm`,10)+tx(108,50,`${a}cm`,10)+tx(70,99,`${a}cm`,9):tx(42,48,`${a+3}cm`,10)+tx(100,48,`${a+3}cm`,10)+tx(70,100,`${a}cm`,9))));}
  if(L===1)return pick([xe(`${a}×3＝${3*a}`)(`1つの辺が${a}cmの正三角形の\nまわりの長さは？`,`${3*a}cm`),x('正三角形の3つの角の大きさは、\n同じですか、ちがいますか。','同じ'),x('二等辺三角形で、大きさが同じ角は\nいくつありますか。','2つ')]);
  const c=int(2,7);return pick([xe(`${a+c}＋${a+c}＋${c}＝${2*(a+c)+c}`)(`辺の長さが${a+c}cm、${a+c}cm、${c}cmの\n二等辺三角形のまわりの長さは？`,`${2*(a+c)+c}cm`),xe(`${3*a}÷3＝${a}`)(`まわりの長さが${3*a}cmの正三角形の\n1つの辺は何cm？`,`${a}cm`)]);
});
U(3,18,'小数',(L)=>{
  const a=int(2,48),b=int(2,48);
  if(L===0)return pick([x(`${d(a,1)}＋${d(b,1)}＝`,d(a+b,1)),x(`${d(a+b,1)}−${d(b,1)}＝`,d(a,1))]);
  if(L===1)return pick([xe(`0.1×${a+10}＝${d(a+10,1)}`)(`0.1を${a+10}こ集めた数は？`,d(a+10,1)),xe(`${d(a,1)}÷0.1＝${a}`)(`${d(a,1)}は0.1を何こ集めた数？`,`${a}こ`),x(`10−${d(a,1)}＝`,d(100-a,1)),x(`${int(3,19)}cm${b%9+1}mm＝□cm`,'')]);
  return xe(`${d(a+b,1)}−${d(b,1)}＝${d(a,1)}`)(`ジュースが${d(a+b,1)}Lあります。\n${d(b,1)}L飲むと、のこりは何L？`,`${d(a,1)}L`);
});
UNITS[UNITS.length-1].fn=(function(f){return L=>{const r=f(L),m=r.q.match(/^(\d+)cm(\d)mm＝□cm$/);if(m)r.a=m[1]+'.'+m[2];return r;};})(UNITS[UNITS.length-1].fn);
U(3,19,'2けたをかけるかけ算の筆算',(L)=>{
  if(L===0)return pick([mul(int(12,39),int(11,29)),mul(int(2,9),int(2,9)*10)]);
  if(L===1)return mul(int(23,98),int(24,97));
  const p=int(45,298),n=int(12,48);return pick([mul(int(123,687),int(23,79)),xe(`${p}×${n}＝${cm(p*n)}`)(`1こ${p}円のパンを${n}こ買うと、\n代金は何円？`,`${cm(p*n)}円`)]);
});
U(3,20,'□を使った式',(L)=>{
  const a=int(12,68),b=int(12,68),c=int(2,9),e=int(3,9);
  if(L===0)return pick([x(`□＋${a}＝${a+b}`,b),x(`□−${a}＝${b}`,a+b),x(`${a+b}−□＝${a}`,b)]);
  if(L===1)return pick([x(`□×${c}＝${c*e}`,e),x(`□÷${c}＝${e}`,c*e),x(`${c*e}÷□＝${c}`,e)]);
  return pick([xe(`${a+b}−${a}＝${b}`)(`色紙を何まいか持っていて、${a}まい\nもらうと${a+b}まいになりました。\nはじめは何まい？`,`${b}まい`),xe(`${c*e}÷${c}＝${e}`)(`同じ数ずつ${c}人に配ると、全部で\n${c*e}こでした。1人分は何こ？`,`${e}こ`)]);
});

/* ================= 4年 ================= */
U(4,1,'一億をこえる数',(L)=>{
  const a=int(2,98),b=int(2,98);
  if(L===0)return pick([x(`1億を${a}こ集めた数は？`,`${a}億`),xe(`${a}×10＝${cm(a*10)}`)(`${a}億を10倍した数は？`,`${cm(a*10)}億`),x(`${a}兆を10でわった数は？`,a%10?`${Math.floor(a/10)}兆${a%10*1000}億`:`${a/10}兆`)]);
  if(L===1)return pick([xe(`${a}＋${b}＝${a+b}`)(`${a}億＋${b}億＝`,`${a+b}億`),xe(`${a}×10＝${cm(a*10)}`)(`${a}兆×10＝`,`${cm(a*10)}兆`),x(`1000億を${a*10}こ集めた数は？`,`${a}兆`)]);
  return pick([x(`${a*100}×${b*100}＝`,cm(a*b*10000)),x(`${a}万×${b}万＝`,(()=>{const v=a*b;return v>=10000?`${Math.floor(v/10000)}兆${v%10000?v%10000+'億':''}`:`${v}億`;})()),mul(int(213,789),int(213,789))]);
});
U(4,2,'折れ線グラフ',(L)=>{
  const months=['4','5','6','7','8'],v=[int(12,16)];for(let i=1;i<5;i++)v.push(v[i-1]+pick([1,2,3,4,5,6,-2]));
  const lo=Math.floor((Math.min(...v)-2)/2)*2,hi=Math.ceil((Math.max(...v)+2)/2)*2,f=lineGraph(months,v,'（度）',lo,hi,2);
  if(L===0){const i=int(0,4);return x(`気温の変わり方。\n${months[i]}月の気温は何度？`,`${v[i]}度`,f);}
  const diffs=v.slice(1).map((n,i)=>n-v[i]),mx=Math.max(...diffs),k=diffs.indexOf(mx);
  if(L===1&&mx>0&&diffs.filter(z=>z===mx).length===1)return x('気温の上がり方がいちばん大きいのは\n何月から何月の間？',`${months[k]}月から${months[k+1]}月`,f);
  const M=Math.max(...v),m=Math.min(...v);return xe(`${M}−${m}＝${M-m}`)('いちばん高い気温と、いちばん低い\n気温の差は何度？',`${M-m}度`,f);
});
U(4,3,'1けたでわるわり算の筆算',(L)=>{
  const a=int(3,9);
  if(L===0){const q=int(12,32),k=int(2,4);return divQ(k,q);}
  const q=int(L===1?14:103,L===1?99:298),r=int(0,a-1),n=a*q+r,o=x(`${n}÷${a}＝`,r?`${q}あまり${r}`:q);
  if(L===1)return o;
  return pick([o,xe(`${a*q}÷${a}＝${q}`)(`${a*q}まいの色紙を${a}人で同じ数ずつ\n分けると、1人分は何まい？`,`${q}まい`)]);
});
U(4,4,'角とその大きさ',(L)=>{
  const deg=int(4,30)*5;
  if(L===0)return pick([x('1直角は何度？','90°'),x('半回転の角は何度？','180°'),x('1回転の角は何度？','360°'),x('4直角は何度？','360°'),x('2直角は何度？','180°'),x('3直角は何度？','270°')]);
  if(L===1){const b=int(4,32)*5;return pick([xe(`180−${b}＝${180-b}`)('あの角度は何度？',`${180-b}°`,svg(170,96,ln(10,80,160,80,1.6)+ln(85,80,85+60*Math.cos(b*Math.PI/180),80-60*Math.sin(b*Math.PI/180),1.6)+tx(85+24*Math.cos(b*Math.PI/360),74-20*Math.sin(b*Math.PI/360),`${b}°`,11)+tx(85+26*Math.cos((180+b)*Math.PI/360),78-26*Math.sin((180+b)*Math.PI/360),'あ',12))),xe(`180−${b}＝${180-b}`)(`${b}°＋□＝180°`,`${180-b}°`)]);}
  const c=pick([[30,45],[60,45],[30,90],[60,90],[45,90],[45,45]]);return pick([xe(`${c[0]}＋${c[1]}＝${c[0]+c[1]}`)(`三角じょうぎの${c[0]}°と${c[1]}°の角を\n重ならないように合わせると何度？`,`${c[0]+c[1]}°`),xe(`360−${deg}＝${360-deg}`)(`360°から${deg}°をひくと何度？`,`${360-deg}°`,angle(deg,`${deg}°`)),xe(`${deg%60||5}×6＝${(deg%60||5)*6}`)(`時計の長いはりは、${deg%60||5}分で\n何度回りますか。`,`${(deg%60||5)*6}°`)]);
});
U(4,5,'垂直・平行と四角形',(L)=>{
  const a=int(4,12),b=int(3,9);
  if(L===0){const s=pick([['台形',[[35,14],[95,14],[125,80],[10,80]]],['平行四辺形',[[38,14],[128,14],[102,80],[12,80]]],['ひし形',[[70,6],[122,48],[70,90],[18,48]]],['長方形',[[15,18],[125,18],[125,80],[15,80]]]]);return x('この四角形の、いちばん\nぴったりの名前は？',s[0],svg(140,96,pg(s[1])));}
  if(L===1)return pick([x('2本の直線が直角に交わるとき、\nこの2本は何といいますか。','垂直'),x('1本の直線に垂直な2本の直線は、\n何といいますか。','平行'),x('向かい合った2組の辺が平行な\n四角形の名前は？','平行四辺形'),x('4つの辺の長さがすべて等しい\n四角形で、角が直角でないものは？','ひし形'),x('向かい合った1組の辺が平行な\n四角形の名前は？','台形')]);
  const g=int(10,17)*5;return pick([xe(`180−${g}＝${180-g}`)(`平行四辺形の1つの角が${g}°のとき、\nとなりの角は何度？`,`${180-g}°`),xe(`（${a}＋${b}）×2＝${2*(a+b)}`)(`となり合う辺が${a}cmと${b}cmの\n平行四辺形のまわりの長さは？`,`${2*(a+b)}cm`),xe(`${a}×4＝${4*a}`)(`1辺が${a}cmのひし形の\nまわりの長さは？`,`${4*a}cm`)]);
});
U(4,6,'小数（4年）',(L)=>{
  const a=int(105,989),b=int(105,989);
  if(L===0)return pick([x(`${d(a,2)}＋${d(b,2)}＝`,d(a+b,2)),x(`${d(a+b,2)}−${d(b,2)}＝`,d(a,2))]);
  if(L===1)return pick([x(`${d(a,2)}＋${d(b,3)}＝`,d(a*10+b,3)),x(`10−${d(a,2)}＝`,d(1000-a,2)),xe(`0.01×${a}＝${d(a,2)}`)(`0.01を${a}こ集めた数は？`,d(a,2)),xe(`${d(a,3)}×10＝${d(a,2)}`)(`${d(a,3)}を10倍した数は？`,d(a,2)),xe(`${d(a,1)}÷10＝${d(a,2)}`)(`${d(a,1)}を10でわった数は？`,d(a,2))]);
  return pick([xe(`${d(a,2)}＋${d(b,2)}＝${d(a+b,2)}`)(`${d(a,2)}kgの箱に${d(b,2)}kgの荷物を\n入れると、全部で何kg？`,`${d(a+b,2)}kg`),x(`${int(2,9)}km${a}m＝□km`,'')]);
});
UNITS[UNITS.length-1].fn=(function(f){return L=>{const r=f(L),m=r.q.match(/^(\d+)km(\d+)m＝□km$/);if(m)r.a=d(Number(m[1])*1000+Number(m[2]),3);return r;};})(UNITS[UNITS.length-1].fn);
U(4,7,'2けたでわるわり算の筆算',(L)=>{
  if(L===0){const a=int(2,9)*10,q=int(2,9);return divQ(a,q);}
  const a=int(12,48),q=int(L===1?3:14,L===1?9:39),r=int(0,a-1),n=a*q+r,o=x(`${n}÷${a}＝`,r?`${q}あまり${r}`:q);
  if(L===1)return o;
  return pick([o,xe(`${a*q}÷${a}＝${q}`)(`${a*q}このボールを1箱に${a}こずつ\n入れると、箱は何箱できますか。`,`${q}箱`)]);
});
U(4,8,'式と計算の順じょ',(L)=>{
  const a=int(3,9),b=int(2,9),c=int(2,9),k=int(11,50);
  if(L===0)return pick([x(`${k}＋${a}×${b}＝`,k+a*b),x(`${k+a*b}−${a}×${b}＝`,k),x(`（${k}＋${b}）×${c}＝`,(k+b)*c)]);
  if(L===1)return pick([x(`${a*b}÷${a}＋${c}×${a}＝`,b+c*a),x(`${k*a}÷（${a+c}−${c}）＝`,k),x(`99×${c}＝`,99*c),x(`25×${a*4}＝`,100*a),x(`102×${b}＝`,102*b)]);
  return pick([x(`${k}＋（${a*c}−${b}×${c>b?1:0}）÷1＝`,k+a*c-(c>b?b:0)),xe(`${a*10}×${b}＋${k*10}＝${cm(a*10*b+k*10)}`)(`1本${a*10}円のジュース${b}本と\n${k*10}円のおかしを買います。\n代金を1つの式で求めると？`,`${cm(a*10*b+k*10)}円`),xe(`1000−${a*10+k}×${Math.min(c,7)}＝${1000-(a*10+k)*Math.min(c,7)}`)(`1,000円で${a*10+k}円の品物を${Math.min(c,7)}こ\n買うと、おつりは何円？`,`${1000-(a*10+k)*Math.min(c,7)}円`)]);
});
U(4,9,'割合（4年・何倍）',(L)=>{
  const a=int(3,12),b=int(2,8);
  if(L===0)return xe(`${a*b}÷${a}＝${b}`)(`${a*b}mは${a}mの何倍？`,`${b}倍`);
  if(L===1)return pick([xe(`${a*10}×${b}＝${cm(a*10*b)}`)(`${a*10}円の${b}倍は何円？`,`${a*10*b}円`),xe(`${a*b}÷${b}＝${a}`)(`ある長さの${b}倍が${a*b}cmです。\nある長さは何cm？`,`${a}cm`)]);
  const p=int(2,5)*10,q=p+int(1,3)*10,f=pick([true,false]),A=f?[p,p*3]:[q,q*2],B=f?[q,q*2]:[p,p*3];return x(`ゴムAは${A[0]}cmが${A[1]}cmに、\nゴムBは${B[0]}cmが${B[1]}cmにのびます。\nよくのびるのは？`,f?'ゴムA':'ゴムB');
});
U(4,10,'面積（4年）',(L)=>{
  const a=int(3,19),b=int(3,19);
  if(L===0)return pick([xe(`${a}×${b}＝${a*b}`)('長方形の面積は？',`${a*b}cm²`,box2(`${b}cm`,`${a}cm`,b/a)),xe(`${a}×${a}＝${a*a}`)(`1辺が${a}cmの正方形の面積は？`,`${a*a}cm²`,box2(`${a}cm`,`${a}cm`,1))]);
  if(L===1)return pick([xe(`${a*b}÷${a}＝${b}`)(`面積が${a*b}cm²で、たてが${a}cmの\n長方形の横は何cm？`,`${b}cm`),x(`${a}m²＝□cm²`,cm(a*10000)),x(`${a}km²＝□m²`,cm(a*1000000)),x(`${a}ha＝□m²`,cm(a*10000)),x(`${a}a＝□m²`,a*100)]);
  const w=int(8,16),h=int(7,12),cw=int(3,w-3),ch=int(2,h-3);
  const s=cw*6,t=ch*6,W=w*9,H=h*7;const p=[[20,10],[20+W*(w-cw)/w,10],[20+W*(w-cw)/w,10+H*ch/h],[20+W,10+H*ch/h],[20+W,10+H],[20,10+H]];
  return xe(`${w}×${h}−${cw}×${ch}＝${w*h-cw*ch}`)('図の形の面積は？',`${w*h-cw*ch}cm²`,svg(W+70,H+30,pg(p)+tx(20+W/2,H+24,`${w}cm`,11)+tx(16,10+H/2,`${h}cm`,11,'end')+tx(p[1][0]+4,10+H*ch/h/2+4,`${ch}cm`,10,'start')+tx((p[2][0]+p[3][0])/2,p[2][1]-4,`${cw}cm`,10)));
});
U(4,11,'がい数とその計算',(L)=>{
  const n=int(12345,98765),ro=(v,p)=>Math.round(v/p)*p;
  if(L===0)return pick([x(`${cm(n)}を四捨五入して、\n千の位までのがい数にしましょう。`,cm(ro(n,1000))),x(`${cm(n)}を四捨五入して、\n一万の位までのがい数にしましょう。`,cm(ro(n,10000)))]);
  if(L===1){const top=v=>{const p=10**(String(v).length-2);return ro(v,p);};return pick([x(`${cm(n)}を四捨五入して、\n上から2けたのがい数にしましょう。`,cm(top(n))),x(`${cm(n)}を百の位で四捨五入すると？`,cm(ro(n,1000)))]);}
  const a=int(1200,8900),b=int(1200,8900);const top1=v=>ro(v,10**(String(v).length-1));
  return pick([xe(`${cm(ro(a,100))}＋${cm(ro(b,100))}＝${cm(ro(a,100)+ro(b,100))}`)(`百の位までのがい数にして、\n和を見積もりましょう。\n${cm(a)}＋${cm(b)}`,cm(ro(a,100)+ro(b,100))),xe(`${top1(a%900+105)}×${top1(b%80+15)}＝${cm(top1(a%900+105)*top1(b%80+15))}`)(`上から1けたのがい数にして、\n積を見積もりましょう。\n${int(0,0)+a%900+105}×${b%80+15}`,cm(top1(a%900+105)*top1(b%80+15))),x(`四捨五入して十の位までの\nがい数にすると${a%90*10+100}になる整数の\nはんいは何以上何以下？`,`${a%90*10+95}以上${a%90*10+104}以下`)]);
});
U(4,12,'小数のかけ算とわり算（×÷整数）',(L)=>{
  const a=int(12,98),k=int(3,9);
  if(L===0)return pick([x(`${d(a,1)}×${k}＝`,d(a*k,1)),x(`${d(a*k,1)}÷${k}＝`,d(a,1))]);
  if(L===1){const b=int(125,897),m=int(12,36);return pick([x(`${d(b,2)}×${k}＝`,d(b*k,2)),x(`${d(a,1)}×${m}＝`,d(a*m,1)),x(`${d(a*m,1)}÷${m}＝`,d(a,1)),x(`${d(b*k,2)}÷${k}＝`,d(b,2))]);}
  return pick([xe(`${d(a,1)}×${k}＝${d(a*k,1)}`)(`${d(a,1)}Lのジュースが${k}本あります。\n全部で何L？`,`${d(a*k,1)}L`),xe(`${d(a*k,1)}÷${k}＝${d(a,1)}`)(`${d(a*k,1)}mのリボンを${k}人で同じ長さに\n分けます。1人分は何m？`,`${d(a,1)}m`)]);
});
U(4,13,'調べ方と整理のしかた',(L)=>{
  const a=int(5,12),b=int(3,9),c=int(3,9),e=int(2,8);
  const f=table([['','犬○','犬×','合計'],['ねこ○',a,b,a+b],['ねこ×',c,e,c+e],['合計',a+c,b+e,a+b+c+e]]);
  if(L===0)return pick([x('犬もねこもかっている人は何人？',`${a}人`,f),x('どちらもかっていない人は何人？',`${e}人`,f)]);
  if(L===1)return pick([x('犬をかっている人は何人？',`${a+c}人`,f),x('ねこだけをかっている人は何人？',`${b}人`,f),xe(`${a}＋${b}＋${c}＋${e}＝${a+b+c+e}`)('調べた人は全部で何人？',`${a+b+c+e}人`,f)]);
  const n=a+b+c+e;return xe(`${n}−（${a+b}＋${a+c}−${a}）＝${e}`)(`${n}人のうち、兄がいる人は${a+b}人、\n弟がいる人は${a+c}人、両方いる人は\n${a}人。どちらもいない人は？`,`${e}人`);
});
U(4,14,'分数（4年・帯分数）',(L)=>{
  const k=int(3,9),a=int(1,k-1),b=int(1,k-1),w=int(1,3),sh=v=>v<k?raw(v,k):v%k?`${Math.floor(v/k)}{${v%k}/${k}}`:String(v/k);
  if(L===0)return pick([x(`${w}{${a}/${k}}を仮分数で表すと？`,raw(w*k+a,k)),x(`${raw(w*k+a,k)}を帯分数で表すと？`,`${w}{${a}/${k}}`)]);
  if(L===1)return pick([x(`${raw(a+k,k)}＋${raw(b,k)}＝`,sh(a+b+k)),x(`${raw(a+b+k,k)}−${raw(b,k)}＝`,sh(a+k))]);
  const t=w*k+a,u=k+b,s=t+u;
  return pick([x(`${w}{${a}/${k}}＋1{${b}/${k}}＝`,sh(s)),x(`${sh(s)}−1{${b}/${k}}＝`,sh(t))]);
});
U(4,15,'変わり方（4年）',(L)=>{
  const n=int(5,15),t=int(16,30);
  if(L===0)return pick([xe(`${t}−${n}＝${t-n}`)(`まわりの長さが${t*2}cmの長方形で、\nたてが${n}cmのとき、横は何cm？`,`${t-n}cm`),xe(`${t}＋3＝${t+3}`)(`弟が${n}才のとき兄は${n+3}才。\n弟が${t}才のとき兄は何才？`,`${t+3}才`)]);
  if(L===1)return xe(`${n}×4＝${4*n}`)(`1辺1cmの正方形を、階段の形に\n${n}だんならべます。\nまわりの長さは何cm？`,`${4*n}cm`);
  return pick([xe(`${n}＋2＝${n+2}`)(`1辺1cmの正三角形を横に1列に\n${n}こつなげます。\nまわりの長さは何cm？`,`${n+2}cm`),xe(`${n}×4＋2＝${4*n+2}`)(`長いすを${n}きゃくつなげます。\n1きゃくに4人、はしに1人ずつ\n座れます。何人座れる？`,`${4*n+2}人`)]);
});
U(4,16,'直方体と立方体',(L)=>{
  const a=int(3,9),b=int(3,9),c=int(3,9);
  if(L===0)return pick([x('直方体の面はいくつ？','6',cuboid('','','')),x('直方体の辺は何本？','12本',cuboid('','','')),x('立方体の頂点はいくつ？','8',cuboid('','',''))]);
  if(L===1)return pick([x('直方体で、1つの面に平行な面は\nいくつありますか。','1つ',cuboid('','','')),x('直方体で、1つの面に垂直な面は\nいくつありますか。','4つ',cuboid('','','')),x('直方体で、1つの辺に平行な辺は\n何本ありますか。','3本',cuboid('','',''))]);
  return xe(`（${a+4}＋${b}＋${c}）×4＝${4*(a+4+b+c)}`)('この直方体の辺の長さを全部\nたすと何cm？',`${4*(a+4+b+c)}cm`,cuboid(`${a+4}cm`,`${b}cm`,`${c}cm`));
});

/* ================= 5年 ================= */
U(5,1,'整数と小数',(L)=>{
  const a=int(102,987);
  if(L===0)return pick([x(`${d(a,2)}×10＝`,d(a,1)),x(`${d(a,2)}×100＝`,a),x(`${a}÷10＝`,d(a,1)),x(`${a}÷100＝`,d(a,2))]);
  if(L===1)return pick([x(`${d(a,3)}×1000＝`,a),x(`${a}÷1000＝`,d(a,3)),xe(`${d(a,2)}÷0.01＝${a}`)(`${d(a,2)}は0.01を何こ集めた数？`,`${a}こ`),xe(`${d(a,3)}×100＝${d(a,1)}`)(`${d(a,3)}を100倍した数は？`,d(a,1))]);
  const ds=shuf([1,2,3,4,5,6,7,8,9]).slice(0,4),big=pick([true,false]),s=ds.slice().sort((p,q)=>big?q-p:p-q);
  return x(`${ds.slice().sort().join('、')}の数字を1回ずつと小数点を\n使って、□.□□□の形の\nいちばん${big?'大きい':'小さい'}数を作りましょう。`,`${s[0]}.${s[1]}${s[2]}${s[3]}`);
});
U(5,2,'体積',(L)=>{
  const a=int(2,12),b=int(2,12),c=int(2,12);
  if(L===0)return pick([xe(`${a}×${b}×${c}＝${a*b*c}`)('直方体の体積は？',`${a*b*c}cm³`,cuboid(`${a}cm`,`${c}cm`,`${b}cm`)),xe(`${a}×${a}×${a}＝${a*a*a}`)(`1辺が${a}cmの立方体の体積は？`,`${a*a*a}cm³`,cuboid(`${a}cm`,`${a}cm`,`${a}cm`))]);
  if(L===1)return pick([x(`${a}m³＝□cm³`,cm(a*1000000)),x(`${a}L＝□cm³`,cm(a*1000)),x(`${a*100}mL＝□cm³`,a*100),xe(`${a*b*c}÷（${a}×${b}）＝${c}`)(`体積${a*b*c}cm³の直方体で、たて${a}cm、\n横${b}cmのとき、高さは何cm？`,`${c}cm`)]);
  const w=a+8,h=b+2,dp=c+2;return xe(`${dp}×${w}×${h}＝${cm(w*h*dp)}`)(`内のりがたて${dp}cm、横${w}cm、深さ${h}cmの\n水そうに入る水は何cm³？`,`${cm(w*h*dp)}cm³`);
});
U(5,3,'比例',(L)=>{
  const p=int(3,15)*10,n=int(3,12);
  if(L===0)return xe(`${p}×${n}＝${cm(p*n)}`)(`1mが${p}円のリボン${n}mの代金は？`,`${cm(p*n)}円`);
  if(L===1){const k=int(2,9);return pick([xe(`${k}×5＝${k*5}`)('○と△は比例しています。\n表のあにあてはまる数は？',k*5,table([['○(本)',1,2,3,5],['△(g)',k,2*k,3*k,'あ']])),xe(`${k}×${n}＝${k*n}`)(`yがxに比例し、xが3のときyは${3*k}。\nxが${n}のときyは？`,k*n)]);}
  const k=int(3,8),m=int(2,6);return xe(`${k*m*5}×3＝${k*m*15}`)(`くぎ${k*10}本の重さは${k*m*5}gです。\nこのくぎ${k*30}本の重さは何g？`,`${k*m*15}g`);
});
U(5,4,'小数のかけ算',(L)=>{
  const a=int(12,98),b=int(12,49);
  if(L===0)return pick([x(`${int(2,9)*10}×${d(b,1)}＝`,''),x(`${d(a,1)}×${d(int(2,9),1)}＝`,'')]);
  if(L===1)return pick([x(`${d(a,1)}×${d(b,1)}＝`,d(a*b,2)),x(`${d(a*3,2)}×${d(b,1)}＝`,d(a*3*b,3))]);
  return pick([xe(`${d(a,1)}×${d(b,1)}＝${d(a*b,2)}`)(`1mの重さが${d(a,1)}gのはり金\n${d(b,1)}mの重さは何g？`,`${d(a*b,2)}g`),xe(`${d(a,1)}×${d(b,1)}＝${d(a*b,2)}`)(`たて${d(a,1)}m、横${d(b,1)}mの花だんの\n面積は何m²？`,`${d(a*b,2)}m²`),x(`2.5×${d(a,1)}×4＝`,d(a*10,1))]);
});
UNITS[UNITS.length-1].fn=(function(f){return L=>{const r=f(L);if(r.a===''){const m=r.q.match(/([\d.]+)×([\d.]+)/);r.a=String(Number((m[1]*m[2]).toFixed(3)));r.e=r.q+r.a;}return r;};})(UNITS[UNITS.length-1].fn);
U(5,5,'小数のわり算',(L)=>{
  const q=int(12,96),b=int(12,48);
  if(L===0){const k=int(2,9);return pick([x(`${q%30+2}÷${d(k,1)}＝`,''),x(`${d(k*q,1)}÷${d(k,1)}＝`,q)]);}
  if(L===1)return pick([x(`${d(q*b,2)}÷${d(b,1)}＝`,d(q,1)),x(`${d(q*b,1)}÷${d(b,1)}＝`,q),x(`${d(q*b,3)}÷${d(b,2)}＝`,d(q,1))]);
  const r=int(1,b-1),n=q*b+r;return pick([x(`商は整数で求め、あまりも出しましょう。\n${d(n,1)}÷${d(b,1)}＝`,`${q}あまり${d(r,1)}`),xe(`${d(q*b,2)}÷${d(b,1)}＝${d(q,1)}`)(`${d(b,1)}mの重さが${d(q*b,2)}kgの鉄の棒\n1mの重さは何kg？`,`${d(q,1)}kg`)]);
});
UNITS[UNITS.length-1].fn=(function(f){return L=>{const r=f(L);if(r.a===''){const m=r.q.match(/([\d.]+)÷([\d.]+)/),v=m[1]/m[2];if(Math.abs(v*100-Math.round(v*100))>1e-7)return x(`${m[2]*20}÷${m[2]}＝`,20);r.a=String(Number(v.toFixed(2)));r.e=r.q+r.a;}return r;};})(UNITS[UNITS.length-1].fn);
U(5,6,'割合（1）何倍',(L)=>{
  const base=pick([5,8,10,12,20,25]),t=pick([15,25,5,12,16,18,22,4,6]),v=base*t/10;
  if(L===0)return xe(`${d(base*t,1)}÷${base}＝${d(t,1)}`)(`${d(base*t,1)}mは${base}mの何倍？`,`${d(t,1)}倍`);
  if(L===1)return pick([xe(`${base*10}×${d(t,1)}＝${base*t}`)(`${base*10}円の${d(t,1)}倍は何円？`,`${base*t}円`),xe(`${base}×${d(t,1)}＝${d(base*t,1)}`)(`${base}Lの${d(t,1)}倍は何L？`,`${d(base*t,1)}L`)]);
  return xe(`${d(base*t,1)}÷${d(t,1)}＝${base}`)(`ある長さの${d(t,1)}倍が${d(base*t,1)}mです。\nある長さは何m？`,`${base}m`);
});
U(5,7,'合同な図形',(L)=>{
  const map=shuf(['D','E','F']),names=['A','B','C'],i=int(0,2),j=(i+int(1,2))%3,f=congr(map);
  if(L===0)return x(`2つの三角形は合同です。\n頂点${names[i]}に対応する頂点は？`,`頂点${map[i]}`,congrMarked(map));
  if(L===1){const side=[map[i],map[j]].sort().join(''),sa=[names[i],names[j]].sort().join(''),len=int(3,9);return pick([x(`2つの三角形は合同です。\n辺${sa}に対応する辺は？`,`辺${side}`,congrMarked(map)),x(`2つの三角形は合同です。辺${sa}が\n${len}cmのとき、辺${side}は何cm？`,`${len}cm`,congrMarked(map))]);}
  const p=int(8,16)*5,q=int(7,12)*5;return pick([xe(`180−${p}−${q}＝${180-p-q}`)(`三角形の2つの角が${p}°と${q}°です。\n残りの角は何度？`,`${180-p-q}°`),xe(`360−${p+20}−${q+30}−${q+20}＝${360-(p+20)-(q+30)-(q+20)}`)(`四角形の3つの角が${p+20}°、${q+30}°、${q+20}°\nです。残りの角は何度？`,`${360-(p+20)-(q+30)-(q+20)}°`),xe(`180−${q}×2＝${180-2*q}`)(`二等辺三角形で、等しい2つの角が\n${q}°ずつ。残りの角は何度？`,`${180-2*q}°`)]);
});
function congrMarked(map){
  const P=[[30,12],[8,82],[92,82]],Q=P.map(p=>[210-p[0],94-p[1]]);
  const marks=pts=>[[0,1,1],[1,2,2],[2,0,3]].map(([a,b,n])=>{const A=pts[a],B=pts[b],mx=(A[0]+B[0])/2,my=(A[1]+B[1])/2,l=Math.hypot(B[0]-A[0],B[1]-A[1]),ux=(B[0]-A[0])/l,uy=(B[1]-A[1])/l;let s='';for(let k=0;k<n;k++){const o=(k-(n-1)/2)*4;s+=ln(mx+ux*o-uy*4,my+uy*o+ux*4,mx+ux*o+uy*4,my+uy*o-ux*4,1);}return s;}).join('');
  return congr(map,marks(P)+marks(Q));
}
U(5,8,'整数（偶数・倍数・約数）',(L)=>{
  const g=int(2,9),p=int(2,5),q=pick([p+1,p+2==p*2?p+3:p+1]),a=g*p,b=g*q;
  if(L===0){const n=int(21,999);return pick([x(`${n}は偶数ですか、奇数ですか。`,n%2?'奇数':'偶数'),x(`${g}の倍数を、小さい順に3つ\n書きましょう。`,`${g}、${2*g}、${3*g}`)]);}
  if(L===1)return pick([x(`${a}と${b}の最小公倍数は？`,lcm(a,b)),x(`${a}と${b}の最大公約数は？`,gcd(a,b)),x(`${g*6}の約数を全部書きましょう。`,Array.from({length:g*6},(_,i)=>i+1).filter(i=>g*6%i===0).join('、'))]);
  return pick([x(`たて${a}cm、横${b}cmの紙を、同じ大きさの\nできるだけ大きい正方形に、あまりなく\n切ります。1辺は何cm？`,`${gcd(a,b)}cm`),x(`バスは${a}分ごと、電車は${b}分ごとに\n出ます。同時に出たあと、次に\n同時に出るのは何分後？`,`${lcm(a,b)}分後`)]);
});
function fracPair(L){
  let m,n;do{m=int(2,L?12:6);n=int(2,L?12:6);}while(m===n);
  return [co(m),m,co(n),n];
}
U(5,9,'分数（約分・通分・たし算ひき算）',(L)=>{
  if(L===0){const m=int(3,9),a=int(1,m-1),k=int(2,6);return gcd(a,m)===1?pick([x(`${raw(a*k,m*k)}を約分しましょう。`,raw(a,m)),xe(`${a}÷${m}＝${raw(a,m)}`)(`${a}÷${m}の商を分数で表すと？`,raw(a,m))]):x(`${raw(a,m)}＝${raw('□',m*k)}　□は？`,a*k);}
  let [a,m,b,n]=fracPair(L-1);const l=lcm(m,n);
  if(L===1){if(R()<.5)return x(`${raw(a,m)}＋${raw(b,n)}＝`,fr(a*(l/m)+b*(l/n),l));if(a/m<b/n)[a,m,b,n]=[b,n,a,m];return a/m===b/n?x(`${raw(a,m)}＋${raw(b,n)}＝`,fr(a*(l/m)+b*(l/n),l)):x(`${raw(a,m)}−${raw(b,n)}＝`,fr(a*(l/m)-b*(l/n),l));}
  const w=int(1,2),t=(w*m+a)*(l/m),u=b*(l/n);
  return pick([x(`${w}{${a}/${m}}＋${raw(b,n)}＝`,fr(t+u,l)),x(`${w}{${a}/${m}}−${raw(b,n)}＝`,fr(t-u,l)),xe(`${w}{${a}/${m}}−${raw(b,n)}＝${fr(t-u,l)}`)(`ジュースが${w}{${a}/${m}}Lあり、${raw(b,n)}L\n飲みました。残りは何L？`,`${fr(t-u,l)}L`)]);
});
U(5,10,'面積（三角形・四角形）',(L)=>{
  const b=int(4,16),h=int(3,12)*1,b2=int(3,b-1);
  if(L===0)return pick([xe(`${b}×${h}÷2＝${d(b*h*5,1)}`)('三角形の面積は？',`${d(b*h*5,1)}cm²`,tri(`${b}cm`,`${h}cm`)),xe(`${b}×${h}＝${b*h}`)('平行四辺形の面積は？',`${b*h}cm²`,para(`${b}cm`,`${h}cm`))]);
  if(L===1)return pick([xe(`（${b2}＋${b}）×${h}÷2＝${d((b+b2)*h*5,1)}`)('台形の面積は？',`${d((b+b2)*h*5,1)}cm²`,trapz(`${b2}cm`,`${b}cm`,`${h}cm`)),xe(`${b}×${h}÷2＝${d(b*h*5,1)}`)('ひし形の面積は？（対角線の長さ）',`${d(b*h*5,1)}cm²`,rhom(`${h}cm`,`${b}cm`))]);
  return pick([xe(`${b*h}÷${b}＝${h}`)(`面積が${b*h}cm²の平行四辺形で、\n底辺が${b}cmのとき高さは何cm？`,`${h}cm`),xe(`${b*h}×2÷${b}＝${2*h}`)(`面積が${b*h}cm²の三角形で、\n底辺が${b}cmのとき高さは何cm？`,`${2*h}cm`)]);
});
U(5,11,'平均とその利用',(L)=>{
  const avg=int(18,40),n=L===0?3:pick([4,5]),v=[];let rest=avg*n;
  for(let i=0;i<n-1;i++){const t=avg+int(-4,4);v.push(t);rest-=t;}v.push(rest);
  if(L<2)return xe(`（${v.join('＋')}）÷${n}＝${avg}`)(`次の数の平均は？\n${v.join('、')}`,avg);
  const s=int(52,66);return pick([xe(`${d(s,2)}×${avg*20}＝${d(s*avg*20,2)}`)(`1歩の平均が${d(s,2)}mの人が、\n${avg*20}歩歩きました。\nおよそ何m？`,`${d(s*avg*20,2)}m`),xe(`（${avg+40}×4＋${avg+50}）÷5＝${avg+42}`)(`4回のテストの平均は${avg+40}点。\n5回目に${avg+50}点をとると、\n5回の平均は何点？`,`${avg+42}点`),xe(`${avg*5}×5＝${avg*25}`)(`5さつの本のページ数の平均が\n${avg*5}ページ。全部で何ページ？`,`${avg*25}ページ`)]);
});
U(5,12,'単位量あたりの大きさ',(L)=>{
  const m=int(4,12),per=int(12,45),n=int(3,9);
  if(L===0)return pick([x(`${m}m²に${d(m*per,1)}人います。\n1m²あたり何人？`,''),xe(`${m*per*5}÷${m}＝${per*5}`)(`${m}本で${m*per*5}円のえんぴつ、\n1本あたり何円？`,`${per*5}円`),xe(`${n*per}÷${n}＝${per}`)(`${n}Lで${n*per}km走る車は、\n1Lあたり何km？`,`${per}km`)]);
  if(L===1)return pick([xe(`${cm(m*n*per*10)}÷${m*n}＝${per*10}`)(`面積${m*n}km²の町に${cm(m*n*per*10)}人が\n住んでいます。\n人口密度は？`,`${per*10}人`),xe(`${d(per,1)}×${m*10}＝${per*m}`)(`1m²あたり${d(per,1)}kgとれる畑${m*10}m²では、\n何kgとれますか。`,`${per*m}kg`)]);
  const p=per*4,q=p+pick([-6,-4,4,6]);return x(`Aは${n}さつで${n*p}円、Bは${n+2}さつで\n${(n+2)*q}円。1さつあたりが\n安いのはどちら？`,p<q?'A':'B');
});
UNITS[UNITS.length-1].fn=(function(f){return L=>{const r=f(L),m=r.q.match(/^(\d+)m²に([\d.]+)人/);if(m){const t=Math.round(m[2]*10),k=Number(m[1]),v=int(2,8);return xe(`${k*v}÷${k}＝${v}`)(`${k}m²に${k*v}人います。\n1m²あたり何人？`,`${v}人`);}return r;};})(UNITS[UNITS.length-1].fn);
U(5,13,'割合（2）百分率',(L)=>{
  const p=int(1,19)*5,base=int(2,30)*20,v=base*p/100;
  if(L===0)return pick([xe(`${d(p,2)}×100＝${p}`)(`${d(p,2)}を百分率で表すと？`,`${p}%`),xe(`${p}÷100＝${d(p,2)}`)(`${p}%を小数で表すと？`,d(p,2)),x(`${Math.floor(p/10)||3}割を百分率で表すと？`,`${(Math.floor(p/10)||3)*10}%`)]);
  if(L===1)return pick([xe(`${base}×${d(p,2)}＝${v}`)(`${base}円の${p}%は何円？`,`${v}円`),xe(`${v}÷${base}×100＝${p}`)(`${v}人は${base}人の何%？`,`${p}%`),xe(`${v}÷${d(p,2)}＝${base}`)(`ある数の${p}%が${v}です。\nある数は？`,base)]);
  return pick([xe(`${base*10}×（100−${p%50||10}）÷100＝${cm(base*10*(100-(p%50||10))/100)}`)(`${cm(base*10)}円の服を${p%50||10}%引きで\n買います。代金は何円？`,`${cm(base*10*(100-(p%50||10))/100)}円`),xe(`${base}×${d(100+p,2)}＝${base+v}`)(`定員${base}人の電車に、定員の${100+p}%の\n人が乗っています。何人？`,`${base+v}人`),xe(`${base}×${d(100+(p%40||20),2)}＝${base*(100+(p%40||20))/100}`)(`${base}gのおかしを${p%40||20}%増量します。\n何gになりますか。`,`${base*(100+(p%40||20))/100}g`)]);
});
U(5,14,'円と正多角形',(L)=>{
  const r=int(2,15),n=pick([5,6,8,9,10,12]);
  if(L===0)return pick([xe(`${r}×3.14＝${d(r*314,2)}`)('円周の長さは？（円周率3.14）',`${d(r*314,2)}cm`,circle(`${r}cm`,1)),xe(`${r}×2×3.14＝${d(r*628,2)}`)('円周の長さは？（円周率3.14）',`${d(r*628,2)}cm`,circle(`${r}cm`))]);
  if(L===1)return pick([xe(`360÷${n}＝${360/n}`)(`正${n===9?9:n}角形の中心のまわりの角を\n等分すると、1つ分は何度？`,`${360/n}°`),x('この正多角形の名前は？',`正${n}角形`,ngon(n)),xe(`${d(r*314,2)}÷3.14＝${r}`)(`円周が${d(r*314,2)}cmの円の直径は？\n（円周率3.14）`,`${r}cm`)]);
  return pick([xe(`${r*2}×3.14÷2＋${r*2}＝${d(r*2*157+r*200,2)}`)('色のない半円の形の、まわりの\n長さは？（円周率3.14）',`${d(r*2*157+r*200,2)}cm`,svg(130,80,`<path d="M10 66 A55 55 0 0 1 120 66 Z"/>`+tx(65,78,`${r*2}cm`,11))),xe(`${r*10}×3.14×${n}＝${d(r*10*n*314,2)}`)(`直径${r*10}cmの車輪が${n}回転すると、\n何cm進みますか。（円周率3.14）`,`${d(r*10*n*314,2)}cm`)]);
});
U(5,15,'割合のグラフ',(L)=>{
  const a=int(7,9)*5,b=int(4,5)*5,c=int(2,3)*5,rest=100-a-b-c,tot=pick([200,300,400,500,600,800]);
  const f=band([['カレー',a],['めん',b],['パン',c],['他',rest]]);
  if(L===0){const i=int(0,2),nm=['カレー','めん','パン'][i],v=[a,b,c][i];return x(`すきな給食調べ。\n${nm}は全体の何%？`,`${v}%`,f);}
  if(L===1)return xe(`${tot}×${d(a,2)}＝${tot*a/100}`)(`全体が${tot}人のとき、\nカレーは何人？`,`${tot*a/100}人`,f);
  return pick([x('カレーはパンの何倍？\n（小数で答えましょう）',Math.abs(a/c*100-Math.round(a/c*100))<1e-9?`${d(Math.round(a/c*100),2)}倍`:`${fr(a,c)}倍`,f),xe(`${tot}×${d(b+c,2)}＝${tot*(b+c)/100}`)(`全体が${tot}人のとき、\nめんとパンは合わせて何人？`,`${tot*(b+c)/100}人`,f)]);
});
U(5,16,'角柱と円柱',(L)=>{
  const n=int(3,8),k=['','','','三','四','五','六','七','八'][n];
  if(L===0)return pick([x('この立体の名前は？',`${k}角柱`,prism(n)),x('この立体の名前は？','円柱',prism(0,true))]);
  if(L===1)return pick([xe(`${n}＋2＝${n+2}`)(`${k}角柱の面の数は？`,n+2,prism(n)),xe(`${n}×2＝${n*2}`)(`${k}角柱の頂点の数は？`,n*2,prism(n)),xe(`${n}×3＝${n*3}`)(`${k}角柱の辺の数は？`,n*3,prism(n)),x(`${k}角柱の側面の形は？`,'長方形',prism(n))]);
  const r=int(2,9),h=int(4,15);return xe(`${r*2}×3.14＝${d(r*628,2)}`)(`底面の直径${r*2}cm、高さ${h}cmの円柱の\n展開図で、側面の長方形の横の長さは？\n（円周率3.14）`,`${d(r*628,2)}cm`,prism(0,true));
});
U(5,17,'速さ',(L)=>{
  const v=int(3,18)*5,t=int(2,6);
  if(L===0)return pick([xe(`${v*t}÷${t}＝${v}`)(`${v*t}kmを${t}時間で進む車の時速は？`,`時速${v}km`),xe(`${v}×${t}＝${v*t}`)(`時速${v}kmで${t}時間進むと何km？`,`${v*t}km`),xe(`${v*4}×${t*3}＝${cm(v*4*t*3)}`)(`分速${v*4}mで${t*3}分歩くと何m？`,`${cm(v*4*t*3)}m`)]);
  if(L===1)return pick([xe(`${v*t}÷${v}＝${t}`)(`時速${v}kmで${v*t}km進むのに\nかかる時間は？`,`${t}時間`),xe(`${v*6}÷60＝${d(v,1)}`)(`時速${v*6}kmは分速何km？`,`分速${d(v,1)}km`),xe(`${v*4}÷60＝${fr(v*4,60)}`)(`分速${v*4}mは秒速何m？`,`秒速${fr(v*4,60)}m`),xe(`${t*2}×3600÷1000＝${d(t*2*36,1)}`)(`秒速${t*2}mは時速何km？`,`時速${d(t*2*36,1)}km`)]);
  const m=pick([15,20,30,40,45]),s=v*12;return xe(`${s}×${m}÷60＝${d(s*m/6,1)}`)(`時速${s}kmの電車が${m}分で\n進む道のりは何km？`,`${d(s*m/6,1)}km`);
});
U(5,18,'変わり方（5年）',(L)=>{
  const n=int(6,30);
  if(L===0)return xe(`${n}×3＋1＝${3*n+1}`)(`ぼうで正方形を横に1列につなげます。\n正方形が${n}こ分では、\nぼうは何本？`,`${3*n+1}本`,svg(130,50,[0,1,2].map(i=>rc(15+i*34,8,34,34)).join('')));
  if(L===1)return xe(`${n}×2＋1＝${2*n+1}`)(`ぼうで正三角形を横に1列につなげます。\n三角形が${n}こ分では、\nぼうは何本？`,`${2*n+1}本`,svg(130,50,pg([[10,44],[30,8],[50,44]])+pg([[30,8],[50,44],[70,8]])+pg([[50,44],[70,8],[90,44]])));
  return pick([xe(`（${3*n+1}−1）÷3＝${n}`)(`ぼうで正方形を横につなげると、\n${3*n+1}本使いました。\n正方形は何こ？`,`${n}こ`),xe(`${n}×5＋1＝${5*n+1}`)(`ぼうで正六角形を横に1列に\n${n}こつなげます。\nぼうは何本？`,`${5*n+1}本`)]);
});

/* ================= 6年 ================= */
U(6,1,'対称な図形',(L)=>{
  const list=[['正三角形',3,0],['正方形',4,1],['正五角形',5,0],['正六角形',6,1],['正八角形',8,1],['正七角形',7,0],['正九角形',9,0],['正十角形',10,1]],s=pick(list);
  if(L===0)return x(`${s[0]}の対称の軸は何本？`,`${s[1]}本`,ngon(s[1]));
  if(L===1)return x(`${s[0]}は点対称な形ですか。`,s[2]?'点対称である':'点対称でない',ngon(s[1]));
  const k=int(3,12);return pick([x(`線対称な図形で、対応する点を結ぶ\n直線は、対称の軸とどう交わる？`,'垂直に交わる'),xe(`${k}×2＝${k*2}`)(`点対称な図形で、点Aから対称の中心\nまで${k}cm。対応する点までは\n点Aから何cm？`,`${k*2}cm`),xe(`${k}×2＝${k*2}`)(`線対称な図形で、点Bから対称の軸まで\n${k}cm。対応する点Cと点Bの間は？`,`${k*2}cm`),x('長方形の対称の軸は何本？','2本'),x('ひし形は線対称ですか、点対称ですか。','両方')]);
});
U(6,2,'文字と式',(L)=>{
  const a=int(3,12),b=int(3,15),v=int(4,20);
  if(L===0)return pick([xe(`${a*v}÷${a}＝${v}`)(`x×${a}＝${a*v}\nxにあてはまる数は？`,v),xe(`${b+v}−${b}＝${v}`)(`x＋${b}＝${b+v}\nxは？`,v),xe(`${v}＋${b}＝${v+b}`)(`x−${b}＝${v}\nxは？`,v+b),xe(`${v}×${a}＝${v*a}`)(`x÷${a}＝${v}\nxは？`,v*a)]);
  if(L===1)return pick([xe(`${v}×${a}＋${b}＝${v*a+b}`)(`y＝x×${a}＋${b}で、\nxが${v}のときのyは？`,v*a+b),xe(`（${v*a+b}−${b}）÷${a}＝${v}`)(`x×${a}＋${b}＝${v*a+b}\nxは？`,v),xe(`（${v*a-b}＋${b}）÷${a}＝${v}`)(`x×${a}−${b}＝${v*a-b}\nxは？`,v)]);
  return pick([xe(`（${cm(a*v*5+b*10)}−${b*10}）÷${a}＝${v*5}`)(`1本x円のえんぴつ${a}本と${b*10}円の消しゴムの\n代金は${cm(a*v*5+b*10)}円。\nxは？`,v*5),xe(`${a*v}×2÷${a*2}＝${v}`)(`底辺xcm、高さ${a*2}cmの三角形の\n面積は${a*v}cm²。xは？`,v)]);
});
U(6,3,'分数×整数、分数÷整数',(L)=>{
  const m=int(3,12),a=co(m),k=int(2,9);
  if(L===0)return x(`${raw(a,m)}×${k}＝`,fr(a*k,m));
  if(L===1)return pick([x(`${raw(a,m)}÷${k}＝`,fr(a,m*k)),x(`${raw(a,m)}×${k}＝`,fr(a*k,m)),x(`${raw(a*k,m)}÷${k}＝`,fr(a,m))]);
  return pick([xe(`${raw(a,m)}×${k}＝${fr(a*k,m)}`)(`1dLで${raw(a,m)}m²ぬれるペンキ${k}dLでは、\n何m²ぬれますか。`,`${fr(a*k,m)}m²`),xe(`${raw(a,m)}÷${k}＝${fr(a,m*k)}`)(`${raw(a,m)}Lの牛にゅうを${k}人で等分すると、\n1人分は何L？`,`${fr(a,m*k)}L`)]);
});
function two(){let m,n,a,b;do{m=int(2,9);n=int(2,9);a=co(m,m+1);b=co(n,n+1);}while(a*n===b*m);return [a,m,b,n];}
U(6,4,'分数×分数',(L)=>{
  const [a,m,b,n]=two();
  if(L===0)return x(`${raw(a,m)}×${raw(b,n)}＝`,fr(a*b,m*n));
  if(L===1)return pick([x(`${raw(a,m)}×${raw(b,n)}＝`,fr(a*b,m*n)),x(`1{${1}/${m}}×${raw(b,n)}＝`,fr((m+1)*b,m*n)),x(`${int(2,9)}×${raw(b,n)}＝`,'')]);
  return pick([xe(`${raw(a,m)}×${raw(b,n)}＝${fr(a*b,m*n)}`)(`1mの重さが${raw(a,m)}kgの棒${raw(b,n)}mの\n重さは何kg？`,`${fr(a*b,m*n)}kg`),x(`${raw(a,m)}の逆数は？`,fr(m,a))]);
});
UNITS[UNITS.length-1].fn=(function(f){return L=>{const r=f(L);if(r.a===''){const z=r.q.match(/^(\d+)×\{(\d+)\/(\d+)\}/);r.a=fr(z[1]*z[2],Number(z[3]));r.e=r.q+r.a;}return r;};})(UNITS[UNITS.length-1].fn);
U(6,5,'分数÷分数',(L)=>{
  const [a,m,b,n]=two();
  if(L===0)return x(`${raw(a,m)}÷${raw(b,n)}＝`,fr(a*n,m*b));
  if(L===1){const k=int(2,9);return pick([x(`${raw(a,m)}÷${raw(b,n)}＝`,fr(a*n,m*b)),x(`${k}÷${raw(b,n)}＝`,fr(k*n,b)),x(`${d(k,1)}÷${raw(b,n)}＝`,fr(k*n,10*b))]);}
  return pick([xe(`${raw(a,m)}÷${raw(b,n)}＝${fr(a*n,m*b)}`)(`${raw(b,n)}mの重さが${raw(a,m)}kgの棒\n1mの重さは何kg？`,`${fr(a*n,m*b)}kg`),xe(`${raw(a,m)}÷${raw(b,n)}＝${fr(a*n,m*b)}`)(`${raw(a,m)}Lは、${raw(b,n)}Lの何倍？`,`${fr(a*n,m*b)}倍`),x(`${raw(a,m)}×${raw(b,n)}÷${raw(a,m)}＝`,fr(b,n))]);
});
U(6,6,'場合の数（順序よく整理して）',(L)=>{
  const n=int(3,6),f=k=>k<2?1:k*f(k-1);
  if(L===0)return pick([xe(`${[...Array(Math.min(n,4))].map((_,i)=>Math.min(n,4)-i).join('×')}＝${f(Math.min(n,4))}`)(`${Math.min(n,4)}人がリレーで走る順番は\n何通り？`,`${f(Math.min(n,4))}通り`),xe(`${Array(n%2+2).fill(2).join('×')}＝${2**(n%2+2)}`)(`コインを${n%2+2}回投げます。表と裏の\n出方は何通り？`,`${2**(n%2+2)}通り`),x(`A、B、Cから2つを選ぶ\n組み合わせは何通り？`,'3通り')]);
  if(L===1)return pick([xe(`${n+1}×${n}÷2＝${n*(n+1)/2}`)(`${n+1}チームが、どのチームとも1回ずつ\n試合をします。全部で何試合？`,`${n*(n+1)/2}試合`),xe(`${n}×${n-1}＝${n*(n-1)}`)(`${n}人の中から委員長と副委員長を\n1人ずつ選びます。何通り？`,`${n*(n-1)}通り`),xe(`${n}×${n-1}÷2＝${n*(n-1)/2}`)(`${n}種類のくだものから2種類を\n選ぶ組み合わせは何通り？`,`${n*(n-1)/2}通り`)]);
  return pick([x(`0、1、2、3のカードで3けたの整数を\n作ります。何通り？`,'18通り'),x(`1、2、3、4の4まいから2まい並べて\nできる2けたの偶数は何通り？`,'6通り'),x(`${n+2}種類の中から${n+1}種類を選ぶ\n組み合わせは何通り？`,`${n+2}通り`),x(`大小2つのさいころの目の和が\n${n+2}になるのは何通り？`,`${n+1<=6?n+1:13-n-2}通り`)]);
});
U(6,7,'円の面積',(L)=>{
  const r=int(2,15);
  if(L===0)return pick([xe(`${r}×${r}×3.14＝${d(r*r*314,2)}`)('円の面積は？（円周率3.14）',`${d(r*r*314,2)}cm²`,circle(`${r}cm`)),xe(`${r}×${r}×3.14＝${d(r*r*314,2)}`)('円の面積は？（円周率3.14）',`${d(r*r*314,2)}cm²`,circle(`${r*2}cm`,1))]);
  if(L===1)return pick([xe(`${r}×${r}×3.14÷2＝${d(r*r*157,2)}`)('半円の面積は？（円周率3.14）',`${d(r*r*157,2)}cm²`,svg(130,80,`<path d="M10 66 A55 55 0 0 1 120 66 Z"/>`+tx(65,78,`${r*2}cm`,11))),xe(`${r}×${r}×3.14÷4＝${d(r*r*785,3)}`)('円の4分の1の形の面積は？\n（円周率3.14）',`${d(r*r*785,3)}cm²`,svg(100,100,`<path d="M14 84 L84 84 A70 70 0 0 0 14 14 Z"/>`+tx(48,97,`${r}cm`,11)))]);
  const a=r*2;return xe(`${a}×${a}−${r}×${r}×3.14＝${d(a*a*100-r*r*314,2)}`)('正方形から円を切り取った残り\n（色の部分）の面積は？（円周率3.14）',`${d(a*a*100-r*r*314,2)}cm²`,svg(120,112,rc(12,4,92,92,'#ccc')+ci(58,50,46,'#fff')+tx(58,109,`${a}cm`,11)));
});
U(6,8,'立体の体積（角柱・円柱）',(L)=>{
  const s=int(6,30),h=int(3,15),r=int(2,10);
  if(L===0)return xe(`${s}×${h}＝${s*h}`)(`底面積${s}cm²、高さ${h}cmの角柱の\n体積は？`,`${s*h}cm³`,prism(int(3,6)));
  if(L===1)return pick([xe(`${r}×${r}×3.14×${h}＝${d(r*r*314*h,2)}`)(`底面の半径${r}cm、高さ${h}cmの円柱の\n体積は？（円周率3.14）`,`${d(r*r*314*h,2)}cm³`,prism(0,true)),xe(`${s}×${r}÷2×${h}＝${d(s*r*h*5,1)}`)(`底面が底辺${s}cm、高さ${r}cmの三角形で、\n高さ${h}cmの三角柱の体積は？`,`${d(s*r*h*5,1)}cm³`,prism(3))]);
  return xe(`${s*h}÷${s}＝${h}`)(`体積${s*h}cm³の角柱の底面積が${s}cm²の\nとき、高さは何cm？`,`${h}cm`);
});
U(6,9,'データの整理と活用',(L)=>{
  const base=int(15,30),v=[];for(let i=0;i<7;i++)v.push(base+int(0,8));
  v[1]=v[4];const mode=v[4];v.forEach((n,i)=>{if(i!==1&&i!==4&&n===mode)v[i]=mode+9+i;});
  [0,2,3,5,6].forEach((i,k)=>{if([0,2,3,5,6].slice(0,k).some(j=>v[j]===v[i]))v[i]+=20+k;});
  const s=v.slice().sort((a,b)=>a-b),list=shuf(v).join('、');
  if(L===0)return pick([x(`ソフトボール投げ(m)の最頻値は？\n${list}`,`${mode}m`),x(`ソフトボール投げ(m)の中央値は？\n${list}`,`${s[3]}m`)]);
  if(L===1){const sum=v.reduce((a,b)=>a+b,0),adj=(7-sum%7)%7,w=v.slice();w[0]+=adj;return xe(`（${w.join('＋')}）÷7＝${(sum+adj)/7}`)(`次の記録(m)の平均値は？\n${shuf(w).join('、')}`,`${(sum+adj)/7}m`);}
  const c=[int(2,5),int(6,11),int(5,9),int(1,4)],N=c.reduce((a,b)=>a+b,0);
  const f=table([['記録(m)','人数'],['10以上20未満',c[0]],['20〜30',c[1]],['30〜40',c[2]],['40〜50',c[3]]]);
  return pick([xe(`${c[2]}＋${c[3]}＝${c[2]+c[3]}`)('30m以上の人は何人？',`${c[2]+c[3]}人`,f),x('人数がいちばん多い階級は？','20m以上30m未満',c[1]>c[2]?f:table([['記録(m)','人数'],['10以上20未満',c[0]],['20〜30',c[1]+8],['30〜40',c[2]],['40〜50',c[3]]])),xe(`${c[0]}＋${c[1]}＋${c[2]}＋${c[3]}＝${N}`)('全部で何人？',`${N}人`,f)]);
});
U(6,10,'比とその利用',(L)=>{
  let a=int(1,9),b=int(2,9);if(gcd(a,b)!==1||a===b){a=3;b=a+int(1,2)*2-1;}if(gcd(a,b)!==1){a=2;b=5;}const k=int(2,9);
  if(L===0)return pick([x(`${a*k}：${b*k}を簡単にしましょう。`,`${a}：${b}`),x(`${a}：${b}の比の値は？`,fr(a,b))]);
  if(L===1)return pick([xe(`${b}×${k}＝${b*k}`)(`${a}：${b}＝${a*k}：x\nxは？`,b*k),xe(`${a}×${k}＝${a*k}`)(`${a}：${b}＝x：${b*k}\nxは？`,a*k),x(`${d(a,1)}：${d(b,1)}を簡単にしましょう。`,`${a}：${b}`),x(`${raw(1,a+1)}：${raw(1,b+1)}を簡単にしましょう。`,`${(b+1)/gcd(a+1,b+1)}：${(a+1)/gcd(a+1,b+1)}`)]);
  return pick([xe(`${a*k*10}÷${a}×${b}＝${b*k*10}`)(`酢とサラダ油を${a}：${b}で混ぜます。\n酢が${a*k*10}mLのとき、油は何mL？`,`${b*k*10}mL`),xe(`${(a+b)*k*10}÷（${a}＋${b}）×${Math.min(a,b)}＝${Math.min(a,b)*k*10}`)(`${(a+b)*k*10}cmのリボンを${a}：${b}に分けます。\n短いほうは何cm？`,`${Math.min(a,b)*k*10}cm`)]);
});
U(6,11,'図形の拡大と縮小',(L)=>{
  const a=int(3,12),k=int(2,5);
  if(L===0)return pick([xe(`${a}×${k}＝${a*k}`)(`${a}cmの辺は、${k}倍の拡大図では\n何cm？`,`${a*k}cm`,tri(`${a}cm`,'')),xe(`${a*k}÷${k}＝${a}`)(`${a*k}cmの辺は、${raw(1,k)}の縮図では\n何cm？`,`${a}cm`)]);
  if(L===1)return pick([x(`${k}倍の拡大図で、角の大きさは\nもとの図の何倍？`,'1倍（変わらない）'),xe(`${a}×${k*100}÷100＝${a*k}`)(`縮尺${raw(1,k*100)}の地図で${a}cmの長さは、\n実際には何m？`,`${a*k}m`),xe(`${a*10}×100÷500＝${a*2}`)(`実際の${a*10}mを、縮尺${raw(1,500)}で表すと\n何cm？`,`${a*2}cm`)]);
  return pick([xe(`${d(k*5*a,1)}÷${d(k*5,1)}＝${a}`)(`高さ1mの棒のかげが${d(k*5,1)}mのとき、\nかげが${d(k*5*a,1)}mの木の高さは？`,`${a}m`),xe(`${a}×25000÷100÷1000＝${d(a*25,2)}`)(`縮尺${raw(1,25000)}の地図で${a}cmの道のりは、\n実際には何km？`,`${d(a*25,2)}km`),xe(`${k}×${k}＝${k*k}`)(`${k}倍の拡大図の面積は、\nもとの図の面積の何倍？`,`${k*k}倍`)]);
});
U(6,12,'比例と反比例',(L)=>{
  const k=int(2,12),n=int(3,12);
  if(L===0)return pick([xe(`${k}×${n}＝${k*n}`)(`y＝${k}×xで、x＝${n}のときのyは？`,k*n),xe(`${k*n}÷${n}＝${k}`)(`y＝${k*n}÷xで、x＝${n}のときのyは？`,k)]);
  if(L===1){const m=pick([24,36,48,60]);return pick([x('yはxに反比例しています。\nあにあてはまる数は？',m/6,table([['x',1,2,3,6],['y',m,m/2,m/3,'あ']])),x(`yがxに比例し、x＝4のときy＝${4*k}。\nyをxの式で表すと？`,`y＝${k}×x`),x(`yがxに反比例し、x＝3のときy＝${k*4}。\nyをxの式で表すと？`,`y＝${12*k}÷x`)]);}
  return pick([xe(`${k*20}×${n*3}÷${k*30}＝${n*2}`)(`分速${k*20}mで${n*3}分かかる道のりを、\n分速${k*30}mで進むと何分？`,`${n*2}分`),xe(`${n}×${k*2}÷${n*2}＝${k}`)(`${n}人で${k*2}日かかる仕事を、\n${n*2}人ですると何日？`,`${k}日`),xe(`${n*10}×${n*k*12}÷${n*k*4}＝${n*30}`)(`同じ紙${n*10}まいの重さが${n*k*4}g。\n重さ${n*k*12}gでは何まい？`,`${n*30}まい`)]);
});
U(6,13,'およその形と大きさ',(L)=>{
  const a=int(3,15),b=int(3,15),c=int(2,9);
  if(L===0)return xe(`${a*10}×${b*10}＝${cm(a*b*100)}`)(`公園を、たて${a*10}m、横${b*10}mの長方形と\nみると、面積は約何m²？`,`約${cm(a*b*100)}m²`);
  if(L===1)return pick([xe(`${a}×${a}×3.14＝${d(a*a*314,2)}`)(`池を半径${a}mの円とみると、\n面積は約何m²？（円周率3.14）`,`約${d(a*a*314,2)}m²`),xe(`${a*4}×${b*2}÷2＝${cm(a*b*4)}`)(`土地を底辺${a*4}m、高さ${b*2}mの三角形と\nみると、面積は約何m²？`,`約${cm(a*b*4)}m²`)]);
  return xe(`${a*2}×${b*3}×${c*2}＝${cm(a*2*b*3*c*2)}`)(`かばんを、たて${a*2}cm、横${b*3}cm、高さ${c*2}cmの\n直方体とみると、容積は約何cm³？`,`約${cm(a*2*b*3*c*2)}cm³`);
});
export { UNITS, fr, gcd, table };
