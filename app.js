const $=id=>document.getElementById(id), R=Math.PI/180, mod=a=>((a+180)%360+360)%360-180;
// Sonnenstand (Näherung, etwa 0,01° Genauigkeit)
function sun(ms){
  const n=ms/864e5+2440587.5-2451545, L=280.46+.9856474*n, g=(357.528+.9856003*n)*R;
  const l=(L+1.915*Math.sin(g)+.02*Math.sin(2*g))*R, e=(23.439-4e-7*n)*R;
  const ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l))/R;
  return {dec:Math.asin(Math.sin(e)*Math.sin(l))/R, lon:mod(ra-280.46061837-360.98564736629*n), eot:4*mod(L-ra)};
}
const ymd=(ms,tz)=>new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).format(ms);
const hm=(ms,tz)=>new Intl.DateTimeFormat('de-DE',{timeZone:tz,hour:'2-digit',minute:'2-digit'}).format(ms);
const dur=h=>{const m=Math.round(h*60);return `${Math.floor(m/60)} h ${String(m%60).padStart(2,'0')} min`};
function day(p,t){
  const date=ymd(t,p.tz);
  let noon=Date.parse(date+'T12:00:00Z')-p.lng*24e4;
  const d=ymd(noon,p.tz); if(d<date)noon+=864e5; if(d>date)noon-=864e5;
  noon-=sun(noon).eot*6e4;
  const dec=sun(noon).dec*R, lat=p.lat*R;
  const half=h=>{const c=(Math.sin(h*R)-Math.sin(lat)*Math.sin(dec))/(Math.cos(lat)*Math.cos(dec));return Math.acos(Math.max(-1,Math.min(1,c)))/R/15};
  const a=half(-.833), tw=half(-6);
  const polar=a>=12?'Polartag':a<=0?'Polarnacht':'';
  return {len:2*a, night:24-2*a, twi:2*(tw-a), polar,
    rise:polar?'–':hm(noon-a*36e5,p.tz), set:polar?'–':hm(noon+a*36e5,p.tz)};
}
let cities=[], favs=[], sel={name:'Berlin',lat:52.52,lng:13.405,tz:'Europe/Berlin'}, base=Date.now(), live=true;
try{favs=JSON.parse(localStorage.favs||'[]')}catch(e){}
const when=()=>base+$('slider').value*36e5;

// Karte
const gl=$('c').getContext('webgl');
const sh=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);return s};
const pr=gl.createProgram();
gl.attachShader(pr,sh(gl.VERTEX_SHADER,'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0,1);}'));
gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,`precision highp float;varying vec2 v;uniform sampler2D d,n,w;uniform vec2 s;uniform float cl;
void main(){float lon=(v.x-.5)*6.2831853,lat=(.5-v.y)*3.1415927;
float h=sin(lat)*sin(s.y)+cos(lat)*cos(s.y)*cos(lon-s.x);
float k=smoothstep(-.105,.05,h),c=texture2D(w,v).a*cl;
vec3 dc=mix(texture2D(d,v).rgb,vec3(1),c*.85),nc=texture2D(n,v).rgb*(1.-c*.5);
gl_FragColor=vec4(mix(nc,dc,k),1);}`));
gl.linkProgram(pr);gl.useProgram(pr);
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
const U=k=>gl.getUniformLocation(pr,k);
const tex=['d','n','w'].map((k,i)=>{const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);
  for(const [a,b] of [['WRAP_S','CLAMP_TO_EDGE'],['WRAP_T','CLAMP_TO_EDGE'],['MIN_FILTER','LINEAR']])gl.texParameteri(gl.TEXTURE_2D,gl['TEXTURE_'+a],gl[b]);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));gl.uniform1i(U(k),i);return t});
function load(i,url,done){const im=new Image();im.crossOrigin='anonymous';
  im.onload=()=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex[i]);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);done&&done();draw()};
  im.onerror=()=>$('status').textContent='Bild nicht geladen: '+url;im.src=url}
let month='', clouds=false;
function loadClouds(){if(navigator.onLine)load(2,'https://clouds.matteason.co.uk/images/2048x1024/clouds-alpha.png?'+Math.floor(Date.now()/108e5),()=>clouds=true)}
function draw(){
  const t=when(), s=sun(t), m=ymd(t,'UTC').slice(5,7);
  if(m!==month){month=m;load(0,`img/day-${m}.jpg`)}
  const show=clouds&&navigator.onLine&&Math.abs(t-Date.now())<108e5;
  gl.uniform2f(U('s'),s.lon*R,s.dec*R);gl.uniform1f(U('cl'),show?1:0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  $('status').textContent=show?'Aktuelle Wolken eingeblendet.':'Ohne Wolken (offline oder mehr als 3 h von jetzt entfernt).';
  $('shown').textContent='Karte: '+new Date(t).toLocaleString('de-DE',{dateStyle:'medium',timeStyle:'short'});
  info(t);
}
const el=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e};
function info(t){
  const r=day(sel,t);
  $('name').textContent=sel.name;
  $('detail').textContent=`${r.polar||'Aufgang '+r.rise+', Untergang '+r.set}. Tag ${dur(r.len)}, Nacht ${dur(r.night)}, davon Dämmerung ${dur(r.twi)}. Ortszeit ${hm(t,sel.tz)}${sel.point?' (Gerätezeit)':''}.`;
  const tb=$('table');tb.textContent='';
  if(favs.length){const h=tb.insertRow();['Favorit','Tag','Nacht','Aufgang','Untergang',''].forEach(x=>h.append(el('th',x)))}
  favs.forEach((p,i)=>{const f=day(p,t),row=tb.insertRow();
    [p.name,dur(f.len),dur(f.night),f.rise,f.set].forEach(x=>row.append(el('td',x)));
    row.onclick=()=>{sel=p;draw()};
    const b=el('button','Entfernen');b.onclick=e=>{e.stopPropagation();favs.splice(i,1);save()};row.insertCell().append(b)});
  $('dots').textContent='';
  for(const p of [...favs,sel]){const d=el('div','');d.className='dot'+(p===sel?' sel':'');d.style.left=(p.lng+180)/3.6+'%';d.style.top=(90-p.lat)/1.8+'%';$('dots').append(d)}
}
function save(){try{localStorage.favs=JSON.stringify(favs)}catch(e){}draw()}
$('fav').onclick=()=>{if(!favs.some(f=>f.name===sel.name)){favs.push(sel);save()}};
$('map').onclick=e=>{const b=$('map').getBoundingClientRect(),lng=(e.clientX-b.left)/b.width*360-180,lat=90-(e.clientY-b.top)/b.height*180;
  sel={name:`${Math.abs(lat).toFixed(1)}° ${lat<0?'S':'N'}, ${Math.abs(lng).toFixed(1)}° ${lng<0?'W':'O'}`,lat,lng,tz:Intl.DateTimeFormat().resolvedOptions().timeZone,point:true};draw()};
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const de={'münchen':'munich','köln':'cologne','wien':'vienna','nürnberg':'nurnberg','hannover':'hannover','genf':'geneva','rom':'rome','mailand':'milan','venedig':'venice','moskau':'moscow','warschau':'warsaw','prag':'prague','lissabon':'lisbon','athen':'athens','kopenhagen':'copenhagen','brüssel':'brussels','kairo':'cairo','peking':'beijing','tokio':'tokyo','neu delhi':'new delhi'};
$('q').oninput=()=>{let q=$('q').value.trim().toLowerCase();q=norm(de[q]||q);$('hits').textContent='';if(q.length<2)return;
  cities.filter(c=>norm(c.name).startsWith(q)).slice(0,8).forEach(c=>{const b=el('button',`${c.name}, ${c.country}`);b.onclick=()=>{sel=c;$('q').value='';$('hits').textContent='';draw()};$('hits').append(b)})};
function setBase(ms){base=ms;$('dt').value=new Date(ms-new Date(ms).getTimezoneOffset()*6e4).toISOString().slice(0,16)}
$('dt').onchange=()=>{const v=Date.parse($('dt').value);if(!isNaN(v)){live=false;base=v;$('slider').value=0;draw()}};
$('slider').oninput=draw;
$('now').onclick=()=>{live=true;$('slider').value=0;setBase(Date.now());draw()};
setInterval(()=>{if(live){setBase(Date.now());draw()}},6e4);
setInterval(loadClouds,108e5);addEventListener('online',loadClouds);addEventListener('offline',draw);
fetch('cities.json').then(r=>r.json()).then(c=>cities=c);
setBase(base);load(1,'img/night.jpg');loadClouds();draw();
if('serviceWorker' in navigator){navigator.serviceWorker.register('sw.js');navigator.serviceWorker.ready.then(()=>$('status').title='offline bereit')}
