/* Original composition and foley, deterministic, no external samples or melodies.
   Run node design-lab/cinematic/score.cjs [output directory]. */
const fs = require('node:fs'), path = require('node:path');
const sr=32000, tau=Math.PI*2, out=process.argv[2]||__dirname;
let seed=0x54322; function rand(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296-.5}
const freq=n=>440*2**((n-69)/12);
function wave(name,a){const ab=Buffer.alloc(44+a.length*2);ab.write('RIFF');ab.writeUInt32LE(ab.length-8,4);ab.write('WAVEfmt ',8);ab.writeUInt32LE(16,16);ab.writeUInt16LE(1,20);ab.writeUInt16LE(1,22);ab.writeUInt32LE(sr,24);ab.writeUInt32LE(sr*2,28);ab.writeUInt16LE(2,32);ab.writeUInt16LE(16,34);ab.write('data',36);ab.writeUInt32LE(a.length*2,40); let peak=0;for(const v of a)peak=Math.max(peak,Math.abs(v));const gain=Math.min(1,.88/peak);for(let i=0;i<a.length;i++)ab.writeInt16LE(Math.max(-32767,Math.min(32767,Math.round(a[i]*gain*32767))),44+2*i);fs.writeFileSync(path.join(out,name+'.wav'),ab)}
function add(a,t,d,fn){let at=Math.floor(t*sr),n=Math.floor(d*sr);for(let i=0;i<n;i++){const j=(at+i)%a.length;a[j]+=fn(i/sr,i)}}
function pluck(a,t,n,len,amp,bright=.45){const f=freq(n), period=Math.round(sr/f),buf=new Float32Array(period);for(let i=0;i<period;i++)buf[i]=rand()*2;let idx=0;add(a,t,len,(x,i)=>{const k=buf[idx],next=buf[(idx+1)%period];buf[idx]=(k*.51+next*.49)*(.995-bright*.004);idx=(idx+1)%period;return amp*(k*.65+Math.sin(tau*f*x)*Math.exp(-x*8)*.35)*Math.min(1,x*120)*Math.min(1,(len-x)*40)})}
function drum(a,t,amp,kind){let prev=0;add(a,t,kind==='kick'?.43:.23,(x)=>{const n=rand()*2,hi=n-prev;prev=n;return amp*(kind==='kick'?Math.sin(tau*(46*x+30*(1-Math.exp(-x*18))/18))*Math.exp(-x*14):hi*Math.exp(-x*(kind==='hat'?30:15))*.45+Math.sin(tau*174*x)*Math.exp(-x*24)*.4)*Math.min(1,x*220)})}
function chord(a,t,ns,amp,d){ns.forEach((v,i)=>pluck(a,t+i*.018,v,d,amp,.25))}
function score(name,slow){const beat=60/(slow?84:110),bars=16,N=Math.round(sr*beat*4*bars),a=new Float32Array(N);
const roots=[45,45,43,48,45,41,43,45,50,50,48,43,41,43,44,45];
const harmony=[[57,60,64],[57,59,64],[55,62,65],[55,60,64],[57,60,64],[53,57,60],[55,59,62],[57,60,64],[57,62,65],[57,60,65],[55,60,64],[55,59,62],[53,57,60],[55,59,62],[56,59,64],[57,60,64]];
const phrases=[[[0,69],[.75,72],[1.5,71],[2.75,64]],[[.5,67],[2,69],[3,60]],[[0,67],[1.25,70],[2.5,65]],[[.5,76],[1.5,72],[3,67]],[[0,69],[1,64],[2.5,71]],[[.5,65],[1.5,69],[3,72]],[[0,67],[1.75,74],[3,71]],[[0,69],[1.25,72],[2.25,64]],[[0,74],[1.5,77],[2.75,72]],[[.5,69],[2,74]],[[1,72],[2.5,67]],[[.5,71],[2,67],[3.25,62]],[[0,65],[1.5,69],[3,72]],[[0,67],[2,71]],[[.5,68],[1.25,71],[2.5,76]],[[0,69],[2,64]]];
for(let b=0;b<bars;b++){const t=beat*4*b,root=roots[b];[0,1.5,2,3.25].forEach((x,i)=>pluck(a,t+x*beat,root+(i===1?7:i===3?12:0),beat*(i===0?1.4:.7),slow?.19:.25,.16));
if(!slow){drum(a,t,.40,'kick');drum(a,t+2*beat,.32,'kick');drum(a,t+beat,.21,'snare');drum(a,t+3*beat,.25,'snare');for(let j=0;j<8;j++)drum(a,t+j*beat/2,.05+(j%2)*.026,'hat');}
else{drum(a,t,.17,'kick');drum(a,t+3*beat,.09,'hat');}
chord(a,t+beat*(slow?0:1),harmony[b],slow?.12:.085,beat*2.85);
phrases[b].forEach(([x,n])=>{pluck(a,t+x*beat,n+(slow?-12:0),beat*(slow?1.65:1.05),.25,.42);pluck(a,t+x*beat+.19,n+(slow?-12:0),beat*.8,.07,.48)})
}
const orig=a.slice();for(let i=0;i<N;i++){a[i]=Math.tanh((orig[i]+.16*orig[(i+N-Math.round(.24*sr))%N]+.09*orig[(i+N-Math.round(.41*sr))%N])*1.2)*.72}
wave(name,a)}
score('paper-and-steel',false);score('long-horizon',true);
function fx(name,d,fn){const a=new Float32Array(Math.floor(sr*d));add(a,0,d,fn);wave(name,a)}
let lp=0;fx('slice',.62,(t)=>{let n=rand()*2;lp+=(n-lp)*.07;const env=Math.sin(Math.PI*Math.min(1,t/.48))**2;return (n-lp)*env*.36*Math.exp(-t*1.5)+Math.sin(tau*(3750*t-1800*t*t))*.12*Math.exp(-t*11)+Math.sin(tau*1540*t)*.06*Math.exp(-t*8)});
fx('splice',.43,t=>{let n=rand()*2;return n*.25*(Math.exp(-Math.abs(t-.04)*130)+Math.exp(-Math.abs(t-.21)*90))+Math.sin(tau*730*t)*.1*Math.exp(-t*12)});
fx('turn',.86,t=>{let n=rand()*2;return .22*n*Math.sin(Math.PI*t/.86)**3+Math.sin(tau*(390*t+180*t*t))*Math.exp(-t*3)*.11*Math.sin(Math.PI*t/.86)});
fx('stamp',.48,t=>Math.sin(tau*(58*t+35*(1-Math.exp(-t*18))/18))*.55*Math.exp(-t*11)*Math.min(1,t*150)+(rand()*2)*.13*Math.exp(-t*38));
fx('uncover',.48,t=>{let n=rand()*2;return .22*n*Math.exp(-t*9)*Math.min(1,t*90)+Math.sin(tau*(820*t-420*t*t))*Math.exp(-t*8)*.12});
