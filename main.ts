// Rubik's Cube solver for make.fun rubiks-cube-solver-01-run-20261206.
// Kociemba two-phase search written for this contest: phase 1 enumerates
// subgroup entries by increasing depth (pruned by twist/flip/slice tables
// plus corner-permutation and slice-projection lower bounds), phase 2 is
// solved optimally for each promising entry, and the best total is kept.
// The search also runs on the inverse cube and on two whole-cube rotations
// (different phase-1 subgroups). All budgets are node counts, never the
// clock, so two runs write identical bytes. Tables are generated at
// startup; nothing is read except /input/<id>/cube.txt.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FACES = 'URFDLB';
// Corners URF UFL ULB UBR DFR DLF DBL DRB; edges UR UF UL UB DR DF DL DB FR FL BL BR.
const CF = [[8,9,20],[6,18,38],[0,36,47],[2,45,11],[29,26,15],[27,44,24],[33,53,42],[35,17,51]];
const EF = [[5,10],[7,19],[3,37],[1,46],[32,16],[28,25],[30,43],[34,52],[23,12],[21,41],[50,39],[48,14]];
const CC = ['URF','UFL','ULB','UBR','DFR','DLF','DBL','DRB'];
const EC = ['UR','UF','UL','UB','DR','DF','DL','DB','FR','FL','BL','BR'];
// Quarter turns U R F D L B as cubie perms (cp/co/ep/eo), kit conventions.
const BASIC = [
  {cp:[3,0,1,2,4,5,6,7],co:[0,0,0,0,0,0,0,0],ep:[3,0,1,2,4,5,6,7,8,9,10,11],eo:[0,0,0,0,0,0,0,0,0,0,0,0]},
  {cp:[4,1,2,0,7,5,6,3],co:[2,0,0,1,1,0,0,2],ep:[8,1,2,3,11,5,6,7,4,9,10,0],eo:[0,0,0,0,0,0,0,0,0,0,0,0]},
  {cp:[1,5,2,3,0,4,6,7],co:[1,2,0,0,2,1,0,0],ep:[0,9,2,3,4,8,6,7,1,5,10,11],eo:[0,1,0,0,0,1,0,0,1,1,0,0]},
  {cp:[0,1,2,3,5,6,7,4],co:[0,0,0,0,0,0,0,0],ep:[0,1,2,3,5,6,7,4,8,9,10,11],eo:[0,0,0,0,0,0,0,0,0,0,0,0]},
  {cp:[0,2,6,3,4,1,5,7],co:[0,1,2,0,0,2,1,0],ep:[0,1,10,3,4,5,9,7,8,2,6,11],eo:[0,0,0,0,0,0,0,0,0,0,0,0]},
  {cp:[0,1,3,7,4,5,2,6],co:[0,0,1,2,0,0,2,1],ep:[0,1,2,11,4,5,6,10,8,9,3,7],eo:[0,0,0,1,0,0,0,1,0,0,1,1]},
];
const IDENT = {cp:[0,1,2,3,4,5,6,7],co:[0,0,0,0,0,0,0,0],ep:[0,1,2,3,4,5,6,7,8,9,10,11],eo:[0,0,0,0,0,0,0,0,0,0,0,0]};
function mul(a,b){const cp=new Array(8),co=new Array(8),ep=new Array(12),eo=new Array(12);
  for(let i=0;i<8;i++){cp[i]=a.cp[b.cp[i]];co[i]=(a.co[b.cp[i]]+b.co[i])%3;}
  for(let i=0;i<12;i++){ep[i]=a.ep[b.ep[i]];eo[i]=(a.eo[b.ep[i]]+b.eo[i])&1;}
  return {cp,co,ep,eo};}
const MOVES=[]; // 18 moves: face*3+power (0 quarter,1 half,2 counter)
for(let f=0;f<6;f++){let m=IDENT;for(let p=0;p<3;p++){m=mul(m,BASIC[f]);MOVES.push(m);}}
const PHASE2_MOVES=[0,1,2,9,10,11,4,7,13,16];
const ALL18=[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17];
const moveName=m=>FACES[(m/3)|0]+['','2',"'"][m%3];

function fromFacelets(s){
  if(!/^[URFDLB]{54}$/.test(s))return null;
  for(let i=0;i<6;i++)if(s[9*i+4]!==FACES[i])return null;
  const c={cp:[],co:[],ep:[],eo:[]};const seenC=new Set(),seenE=new Set();
  for(let i=0;i<8;i++){let o=0;while(o<3&&s[CF[i][o]]!=='U'&&s[CF[i][o]]!=='D')o++;
    if(o===3)return null;
    const j=CC.findIndex(cc=>cc[0]===s[CF[i][o]]&&cc[1]===s[CF[i][(o+1)%3]]&&cc[2]===s[CF[i][(o+2)%3]]);
    if(j<0||seenC.has(j))return null;seenC.add(j);c.cp[i]=j;c.co[i]=o;}
  for(let i=0;i<12;i++){const a=s[EF[i][0]],b=s[EF[i][1]];
    let j=EC.findIndex(ec=>ec[0]===a&&ec[1]===b),o=0;
    if(j<0){j=EC.findIndex(ec=>ec[0]===b&&ec[1]===a);o=1;}
    if(j<0||seenE.has(j))return null;seenE.add(j);c.ep[i]=j;c.eo[i]=o;}
  return c;
}
function toFacelets(c){const out=new Array(54);
  for(let i=0;i<6;i++)out[9*i+4]=FACES[i];
  for(let i=0;i<8;i++)for(let n=0;n<3;n++)out[CF[i][(n+c.co[i])%3]]=CC[c.cp[i]][n];
  for(let i=0;i<12;i++)for(let n=0;n<2;n++)out[EF[i][(n+c.eo[i])&1]]=EC[c.ep[i]][n];
  return out.join('');}
function inverse(c){const cp=new Array(8),co=new Array(8),ep=new Array(12),eo=new Array(12);
  for(let i=0;i<8;i++){cp[c.cp[i]]=i;co[c.cp[i]]=(3-c.co[i])%3;}
  for(let i=0;i<12;i++){ep[c.ep[i]]=i;eo[c.ep[i]]=c.eo[i];}
  return {cp,co,ep,eo};}
function applyMoves(c,moves){let r=c;for(const m of moves)r=mul(r,MOVES[m]);return r;}
function isSolved(c){for(let i=0;i<8;i++)if(c.cp[i]!==i||c.co[i])return false;
  for(let i=0;i<12;i++)if(c.ep[i]!==i||c.eo[i])return false;return true;}

// ---- coordinates ----
const Cnk=[];for(let n=0;n<=12;n++){Cnk.push(new Array(13).fill(0));Cnk[n][0]=1;for(let k=1;k<=n;k++)Cnk[n][k]=Cnk[n-1][k-1]+Cnk[n-1][k];}
const FACT=[1,1,2,6,24,120,720,5040,40320];
const twistOf=c=>{let t=0;for(let i=6;i>=0;i--)t=t*3+c.co[i];return t;};
const flipOf=c=>{let t=0;for(let i=10;i>=0;i--)t=t*2+c.eo[i];return t;};
// Slice coordinate: 0 when the four slice edges sit in the slice positions (8..11).
function sliceOf(c){let a=0,x=0;for(let i=0;i<12;i++)if(c.ep[i]>=8){x++;a+=Cnk[i][x];}return 494-a;}
function permCoord(p){let v=0;const n=p.length;
  for(let i=0;i<n;i++){let k=0;for(let j=i+1;j<n;j++)if(p[j]<p[i])k++;v+=k*FACT[n-1-i];}return v;}
function coordPerm(v,n){const p=new Array(n),avail=[];for(let i=0;i<n;i++)avail.push(i);
  for(let i=0;i<n;i++){const k=(v/FACT[n-1-i])|0;v-=k*FACT[n-1-i];p[i]=avail[k];avail.splice(k,1);}return p;}
const cornerOf=c=>permCoord(c.cp);
const udEdgeOf=c=>permCoord(c.ep.slice(0,8));
const slicePermOf=c=>permCoord(c.ep.slice(8,12).map(v=>v-8));
// Relative order of the slice edges (defined for any cube).
function sliceRelOf(c){const p=[];for(let i=0;i<12;i++)if(c.ep[i]>=8)p.push(c.ep[i]-8);return permCoord(p);}
function slicePositions(v){const pos=[];let x=4,rem=494-v;
  for(let i=11;i>=0&&x>0;i--){if(Cnk[i][x]<=rem){rem-=Cnk[i][x];pos.push(i);x--;}}
  return pos.reverse();}

// ---- move + pruning tables ----
function buildMoveTable(size,rep,coordOf){const t=new Uint16Array(size*18);
  for(let v=0;v<size;v++){const c=rep(v);for(let m=0;m<18;m++)t[v*18+m]=coordOf(mul(c,MOVES[m]));}return t;}
let twistM,flipM,sliceM,cornerM,udEdgeM,slicePermM,sliceProjM;
let twistSliceP,flipSliceP,cornerSliceP,edgeSliceP,twistFlipP,cornerFullP,sliceProjP;
function bfsPrune(sizeA,sizeB,moveA,moveB,moves,maxDepth){const t=new Uint8Array(sizeA*sizeB).fill(255);
  const q=new Int32Array(sizeA*sizeB);let qh=0,qt=0;t[0]=0;q[qt++]=0;
  while(qh<qt){const cur=q[qh++];const a=(cur/sizeB)|0,b=cur%sizeB;const d=t[cur]+1;
    if(maxDepth!==undefined&&d>maxDepth)continue;
    for(const m of moves){const na=moveA[a*18+m],nb=moveB[b*18+m];const idx=na*sizeB+nb;
      if(t[idx]===255){t[idx]=d;q[qt++]=idx;}}}
  if(maxDepth!==undefined)for(let i=0;i<t.length;i++)if(t[i]===255)t[i]=maxDepth;
  return t;}
function bfs1D(size,trans){const t=new Uint8Array(size).fill(255);
  const q=new Int32Array(size);let qh=0,qt=0;t[0]=0;q[qt++]=0;
  while(qh<qt){const cur=q[qh++];const d=t[cur]+1;
    for(let m=0;m<18;m++){const nx=trans[cur*18+m];
      if(t[nx]===255){t[nx]=d;q[qt++]=nx;}}}
  return t;}
function initTables(){
  twistM=buildMoveTable(2187,v=>{const c={cp:IDENT.cp.slice(),co:new Array(8).fill(0),ep:IDENT.ep.slice(),eo:IDENT.eo.slice()};
    let s=0;for(let i=0;i<7;i++){c.co[i]=v%3;s+=c.co[i];v=(v/3)|0;}c.co[7]=(3-s%3)%3;return c;},twistOf);
  flipM=buildMoveTable(2048,v=>{const c={cp:IDENT.cp.slice(),co:IDENT.co.slice(),ep:IDENT.ep.slice(),eo:new Array(12).fill(0)};
    let s=0;for(let i=0;i<11;i++){c.eo[i]=v&1;s+=c.eo[i];v>>=1;}c.eo[11]=s&1;return c;},flipOf);
  sliceM=buildMoveTable(495,v=>{const pos=slicePositions(v);const ep=new Array(12);let u=0,s=0;
    for(let i=0;i<12;i++)ep[i]=pos.includes(i)?8+(s++):(u++);
    return {cp:IDENT.cp.slice(),co:IDENT.co.slice(),ep,eo:IDENT.eo.slice()};},sliceOf);
  cornerM=buildMoveTable(40320,v=>({cp:coordPerm(v,8),co:IDENT.co.slice(),ep:IDENT.ep.slice(),eo:IDENT.eo.slice()}),cornerOf);
  udEdgeM=buildMoveTable(40320,v=>{const p=coordPerm(v,8);return {cp:IDENT.cp.slice(),co:IDENT.co.slice(),ep:p.concat([8,9,10,11]),eo:IDENT.eo.slice()};},udEdgeOf);
  slicePermM=buildMoveTable(24,v=>{const p=coordPerm(v,4).map(x=>x+8);return {cp:IDENT.cp.slice(),co:IDENT.co.slice(),ep:[0,1,2,3,4,5,6,7].concat(p),eo:IDENT.eo.slice()};},slicePermOf);
  sliceProjM=new Uint16Array(495*24*18);
  for(let sl=0;sl<495;sl++){const pos=slicePositions(sl);
    for(let sp=0;sp<24;sp++){const order=coordPerm(sp,4).map(x=>x+8);
      const ep=new Array(12);let u=0,s=0;
      for(let i=0;i<12;i++)ep[i]=pos.includes(i)?order[s++]:(u++);
      const c={cp:IDENT.cp.slice(),co:IDENT.co.slice(),ep,eo:IDENT.eo.slice()};
      for(let m=0;m<18;m++){const c2=mul(c,MOVES[m]);sliceProjM[(sl*24+sp)*18+m]=sliceOf(c2)*24+sliceRelOf(c2);}}}
  twistSliceP=bfsPrune(2187,495,twistM,sliceM,ALL18);
  flipSliceP=bfsPrune(2048,495,flipM,sliceM,ALL18);
  twistFlipP=bfsPrune(2187,2048,twistM,flipM,ALL18,10);
  cornerSliceP=bfsPrune(40320,24,cornerM,slicePermM,PHASE2_MOVES);
  edgeSliceP=bfsPrune(40320,24,udEdgeM,slicePermM,PHASE2_MOVES);
  cornerFullP=bfs1D(40320,cornerM);
  sliceProjP=bfs1D(495*24,sliceProjM);
}

// ---- search ----
const axisOf=f=>f%3;
function phase2Search(cpC,epC,slC,maxLen,budget){
  const lb=Math.max(cornerSliceP[cpC*24+slC],edgeSliceP[epC*24+slC]);
  if(lb>maxLen)return null;
  const path=new Int8Array(24);
  const tM=new Int8Array(10),tC=new Int32Array(10),tE=new Int32Array(10),tS=new Int32Array(10),tH=new Int8Array(10);
  const oM=new Int8Array(24*10),oC=new Int32Array(24*10),oE=new Int32Array(24*10),oS=new Int32Array(24*10);
  const cnt=new Int8Array(25);
  const tt=new Map(); // state -> largest remaining depth proven unsolvable
  function dfs(c,e,s,left,prevFace,depth){
    if(++budget.nodes>budget.cap){budget.aborted=true;return false;}
    if(c===0&&e===0&&s===0)return true;
    if(left===0)return false;
    const key=((c*40320+e)*24+s)*7+(prevFace+1);
    const failed=tt.get(key);
    if(failed!==undefined&&left<=failed)return false;
    let n=0;cnt.fill(0);
    for(let i=0;i<10;i++){const m=PHASE2_MOVES[i];const f=(m/3)|0;
      if(prevFace>=0&&axisOf(f)===axisOf(prevFace)&&(f===prevFace||prevFace>f))continue;
      const nc=cornerM[c*18+m],ne=udEdgeM[e*18+m],ns=slicePermM[s*18+m];
      const h=Math.max(cornerSliceP[nc*24+ns],edgeSliceP[ne*24+ns]);
      if(h>left-1)continue;
      tM[n]=m;tC[n]=nc;tE[n]=ne;tS[n]=ns;tH[n]=h;cnt[h]++;n++;}
    let off=0;const base=depth*10;
    for(let h=0;h<25;h++){const c0=cnt[h];cnt[h]=off;off+=c0;}
    for(let i=0;i<n;i++){const j=base+cnt[tH[i]]++;oM[j]=tM[i];oC[j]=tC[i];oE[j]=tE[i];oS[j]=tS[i];}
    for(let i=0;i<n;i++){const j=base+i;path[depth]=oM[j];
      if(dfs(oC[j],oE[j],oS[j],left-1,(oM[j]/3)|0,depth+1))return true;
      if(budget.aborted)return false;}
    if(failed===undefined||left>failed)tt.set(key,left);
    return false;
  }
  for(let d=lb;d<=maxLen;d++){
    if(dfs(cpC,epC,slC,d,-1,0))return Array.from(path.slice(0,d));
    if(budget.aborted)return null;}
  return null;
}
// phase-2 coordinates after applying path[0..len) to cube, allocation-free
const _cp=new Int8Array(8),_co=new Int8Array(8),_ep=new Int8Array(12),_eo=new Int8Array(12);
const _cp2=new Int8Array(8),_co2=new Int8Array(8),_ep2=new Int8Array(12),_eo2=new Int8Array(12);
function permCoordArr(a,off,n,sub){let v=0;
  for(let i=0;i<n;i++){let k=0;const ai=a[off+i]-sub;
    for(let j=i+1;j<n;j++)if(a[off+j]-sub<ai)k++;v+=k*FACT[n-1-i];}return v;}
function phase2Coords(cube,path,len){
  for(let i=0;i<8;i++){_cp[i]=cube.cp[i];_co[i]=cube.co[i];}
  for(let i=0;i<12;i++){_ep[i]=cube.ep[i];_eo[i]=cube.eo[i];}
  let cp=_cp,co=_co,ep=_ep,eo=_eo,cp2=_cp2,co2=_co2,ep2=_ep2,eo2=_eo2;
  for(let k=0;k<len;k++){const mv=MOVES[path[k]];
    for(let i=0;i<8;i++){cp2[i]=cp[mv.cp[i]];co2[i]=(co[mv.cp[i]]+mv.co[i])%3;}
    for(let i=0;i<12;i++){ep2[i]=ep[mv.ep[i]];eo2[i]=(eo[mv.ep[i]]+mv.eo[i])&1;}
    const t1=cp,t2=co,t3=ep,t4=eo;cp=cp2;co=co2;ep=ep2;eo=eo2;cp2=t1;co2=t2;ep2=t3;eo2=t4;}
  return [permCoordArr(cp,0,8,0),permCoordArr(ep,0,8,0),permCoordArr(ep,8,4,8)];
}
function solveView(cube,cap,best){
  let bestLen=best?best.length:25;
  let bestMoves=best?best.slice():null;
  const budget={nodes:0,cap,aborted:false};
  const tw0=twistOf(cube),fl0=flipOf(cube),sl0=sliceOf(cube);
  const h1=(tw,fl,sl)=>Math.max(twistSliceP[tw*495+sl],flipSliceP[fl*495+sl],twistFlipP[tw*2048+fl]);
  const lb1=h1(tw0,fl0,sl0);
  const path=new Int8Array(24);
  // Leaves are batched and tried in phase-2 lower-bound order, so the
  // budget reaches promising leaves before expensive failing searches.
  const BATCH=512;
  const leafPath=new Int8Array(BATCH*24),leafLb=new Int8Array(BATCH);
  const leafCp=new Int32Array(BATCH),leafEp=new Int32Array(BATCH),leafSl=new Int32Array(BATCH);
  const leafOrd=new Int32Array(BATCH);
  let leafN=0,leafD1=0;
  function processBatch(){
    if(leafN===0)return;
    for(let i=0;i<leafN;i++)leafOrd[i]=i;
    const ord=Array.from(leafOrd.slice(0,leafN)).sort((a,b)=>leafLb[a]-leafLb[b]||a-b);
    for(const i of ord){
      if(budget.aborted)break;
      if(leafD1+leafLb[i]>=bestLen)continue;
      const sol2=phase2Search(leafCp[i],leafEp[i],leafSl[i],bestLen-leafD1-1,budget);
      if(sol2){bestMoves=Array.from(leafPath.slice(i*24,i*24+leafD1)).concat(sol2);bestLen=bestMoves.length;}
    }
    leafN=0;
  }
  function leaf(d1){
    budget.nodes+=16;
    if(budget.nodes>budget.cap){budget.aborted=true;return;}
    const [cpC,epC,slC]=phase2Coords(cube,path,d1);
    const lb2=Math.max(cornerSliceP[cpC*24+slC],edgeSliceP[epC*24+slC]);
    if(d1+lb2>=bestLen)return;
    leafD1=d1;
    leafPath.set(path.slice(0,d1),leafN*24);
    leafLb[leafN]=lb2;leafCp[leafN]=cpC;leafEp[leafN]=epC;leafSl[leafN]=slC;leafN++;
    if(leafN>=BATCH)processBatch();
  }
  function dfs1(tw,fl,sl,left,prevFace,d1,lb){
    if(++budget.nodes>budget.cap){budget.aborted=true;return;}
    const depth=d1-left;
    if(left===0){if(tw===0&&fl===0&&sl===0)leaf(d1);return;}
    if(lb>left||depth+lb>=bestLen)return;
    for(let m=0;m<18;m++){const f=(m/3)|0;
      if(prevFace>=0&&axisOf(f)===axisOf(prevFace)&&(f===prevFace||prevFace>f))continue;
      const nt=twistM[tw*18+m],nf=flipM[fl*18+m],ns=sliceM[sl*18+m];
      const h=Math.max(twistSliceP[nt*495+ns],flipSliceP[nf*495+ns],twistFlipP[nt*2048+nf]);
      if(h>left-1||depth+1+h>=bestLen)continue;
      path[depth]=m;
      dfs1(nt,nf,ns,left-1,f,d1,h);
      if(budget.aborted)return;}
  }
  let proven=false;
  for(let d1=lb1;d1<bestLen;d1++){
    dfs1(tw0,fl0,sl0,d1,-1,d1,lb1);
    processBatch();
    if(budget.aborted)break;
    if(bestLen<=14){proven=true;break;}
    if(d1+1>=bestLen)proven=true;
  }
  return {moves:bestMoves,nodes:budget.nodes,aborted:budget.aborted,proven};
}
// merge adjacent same-face moves (can only shorten)
function simplify(moves){const st=[];
  for(const m of moves){const f=(m/3)|0;let q=[1,2,3][m%3];
    if(st.length&&((st[st.length-1]/3)|0)===f){q=([1,2,3][st.pop()%3]+q)%4;
      if(q===0)continue;}
    st.push(f*3+(q-1));}
  return st;}
// ---- whole-cube rotations (views) ----
function faceletGeom(idx){const face=(idx/9)|0,r=((idx%9)/3)|0,c=idx%3;
  switch(face){
    case 0:return {p:[c-1,1,r-1],n:[0,1,0]};
    case 1:return {p:[1,1-r,1-c],n:[1,0,0]};
    case 2:return {p:[c-1,1-r,1],n:[0,0,1]};
    case 3:return {p:[c-1,-1,1-r],n:[0,-1,0]};
    case 4:return {p:[-1,1-r,c-1],n:[-1,0,0]};
    default:return {p:[1-c,1-r,-1],n:[0,0,-1]};}}
const GEOM=[];for(let i=0;i<54;i++)GEOM.push(faceletGeom(i));
const GEOM_INDEX=new Map();GEOM.forEach((g,i)=>GEOM_INDEX.set(g.p.join(',')+'|'+g.n.join(','),i));
const NORMALS=[[0,1,0],[1,0,0],[0,0,1],[0,-1,0],[-1,0,0],[0,0,-1]];
function makeRotation(rot){
  const perm=new Array(54),faceMap=new Array(6),faceMapInv=new Array(6);
  for(let f=0;f<6;f++){const rn=rot(NORMALS[f]);
    faceMap[f]=NORMALS.findIndex(n=>n[0]===rn[0]&&n[1]===rn[1]&&n[2]===rn[2]);}
  for(let f=0;f<6;f++)faceMapInv[faceMap[f]]=f;
  for(let i=0;i<54;i++){const rp=rot(GEOM[i].p),rn=rot(GEOM[i].n);
    perm[i]=GEOM_INDEX.get(rp.join(',')+'|'+rn.join(','));}
  return {perm,faceMap,faceMapInv};}
const ROTX=makeRotation(([x,y,z])=>[x,z,-y]); // UD axis -> FB axis
const ROTZ=makeRotation(([x,y,z])=>[-y,x,z]); // UD axis -> RL axis
function rotatedCube(cube,rot){const s=toFacelets(cube);const out=new Array(54);
  for(let i=0;i<54;i++)out[rot.perm[i]]=FACES[rot.faceMap[FACES.indexOf(s[i])]];
  return fromFacelets(out.join(''));}
function mapMovesBack(moves,rot){return moves.map(m=>rot.faceMapInv[(m/3)|0]*3+(m%3));}
function mapMovesFwd(moves,rot){return moves.map(m=>rot.faceMap[(m/3)|0]*3+(m%3));}
function invertMoves(moves){return moves.slice().reverse().map(m=>((m/3)|0)*3+[2,1,0][m%3]);}

// Node budgets: pass 1 solves every cube; pass 2 spends a shared budget
// on the cubes with the longest current solutions.
const PASS1_CAP=900000;
const PASS2_BUDGET=19000000;
function runView(cube,viewCube,cap,best,toOrig,toView){
  const r=solveView(viewCube,cap,best?toView(best):null);
  let improved=false;
  if(r.moves){const cand=simplify(toOrig(r.moves));
    if(isSolved(applyMoves(cube,cand))&&(!best||cand.length<best.length)){best=cand;improved=true;}}
  return {best,proven:r.proven,nodes:r.nodes,improved};
}
const I=process.env.MAKEFUN_INPUT_DIR??'/input';
const O=process.env.MAKEFUN_OUTPUT_DIR??'/output';
initTables();
const entries=[];
for(const id of readdirSync(I).sort()){
  let cube=null;
  try{cube=fromFacelets(readFileSync(join(I,id,'cube.txt'),'utf8').trim());}catch(e){}
  entries.push({id,cube,best:null,proven:false});
}
function writeEntry(e){
  mkdirSync(join(O,e.id),{recursive:true});
  writeFileSync(join(O,e.id,'solution.txt'),e.best?e.best.map(moveName).join(' ')+'\n':'\n');
}
for(const e of entries){
  if(!e.cube){writeEntry(e);continue;}
  if(isSolved(e.cube)){e.best=[];e.proven=true;writeEntry(e);continue;}
  try{
    const r=runView(e.cube,e.cube,PASS1_CAP,null,m=>m,m=>m);
    e.best=r.best;e.proven=r.proven;
    if(!e.best){const r2=runView(e.cube,e.cube,20000000,null,m=>m,m=>m);e.best=r2.best;e.proven=r2.proven;}
  }catch(err){}
  writeEntry(e);
}
let budgetLeft=PASS2_BUDGET;
const order=entries.filter(e=>e.cube&&e.best&&!e.proven&&e.best.length>14)
  .sort((a,b)=>b.best.length-a.best.length||(a.id<b.id?-1:1));
for(const e of order){
  if(budgetLeft<=0)break;
  const views=[
    {vc:inverse(e.cube),cap:600000,toOrig:invertMoves,toView:invertMoves},
  ];
  const rcx=rotatedCube(e.cube,ROTX),rcz=rotatedCube(e.cube,ROTZ);
  if(rcx)views.push({vc:rcx,cap:450000,toOrig:m=>mapMovesBack(m,ROTX),toView:m=>mapMovesFwd(m,ROTX)});
  if(rcz)views.push({vc:rcz,cap:450000,toOrig:m=>mapMovesBack(m,ROTZ),toView:m=>mapMovesFwd(m,ROTZ)});
  views.push({vc:e.cube,cap:800000,toOrig:m=>m,toView:m=>m});
  if(rcx)views.push({vc:inverse(rcx),cap:200000,toOrig:m=>mapMovesBack(invertMoves(m),ROTX),toView:m=>invertMoves(mapMovesFwd(m,ROTX))});
  if(rcz)views.push({vc:inverse(rcz),cap:200000,toOrig:m=>mapMovesBack(invertMoves(m),ROTZ),toView:m=>invertMoves(mapMovesFwd(m,ROTZ))});
  for(const v of views){
    if(budgetLeft<=0||e.proven||(e.best&&e.best.length<=14))break;
    try{
      const r=runView(e.cube,v.vc,Math.min(v.cap,budgetLeft),e.best,v.toOrig,v.toView);
      e.best=r.best;if(r.proven)e.proven=true;budgetLeft-=r.nodes;
    }catch(err){break;}
  }
  writeEntry(e);
}

// Deep rounds for cubes still at 20+ moves: escalate view caps in
// rounds so every stuck cube shares the deep budget.
let deepLeft=14000000;
const deepCubes=entries.filter(e=>e.cube&&e.best&&!e.proven&&e.best.length>=20)
  .sort((a,b)=>b.best.length-a.best.length||(a.id<b.id?-1:1));
for(const e of deepCubes){e._rcx=rotatedCube(e.cube,ROTX);e._rcz=rotatedCube(e.cube,ROTZ);}
const deepRounds=[
  e=>({vc:e.cube,cap:1500000,toOrig:m=>m,toView:m=>m}),
  e=>({vc:inverse(e.cube),cap:1500000,toOrig:invertMoves,toView:invertMoves}),
  e=>e._rcx?{vc:e._rcx,cap:1000000,toOrig:m=>mapMovesBack(m,ROTX),toView:m=>mapMovesFwd(m,ROTX)}:null,
  e=>e._rcz?{vc:e._rcz,cap:1000000,toOrig:m=>mapMovesBack(m,ROTZ),toView:m=>mapMovesFwd(m,ROTZ)}:null,
  e=>({vc:e.cube,cap:2500000,toOrig:m=>m,toView:m=>m}),
  e=>({vc:inverse(e.cube),cap:2500000,toOrig:invertMoves,toView:invertMoves}),
];
for(const mkView of deepRounds){
  if(deepLeft<=0)break;
  for(const e of deepCubes){
    if(deepLeft<=0)break;
    if(e.proven||(e.best&&e.best.length<=18))continue;
    const v=mkView(e);if(!v)continue;
    try{
      const r=runView(e.cube,v.vc,Math.min(v.cap,deepLeft),e.best,v.toOrig,v.toView);
      e.best=r.best;if(r.proven)e.proven=true;deepLeft-=r.nodes;
    }catch(err){}
    writeEntry(e);
  }
}
