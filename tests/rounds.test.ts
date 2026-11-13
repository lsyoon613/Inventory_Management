import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { assetsForSession, recordsForSession, latestAuditRecords } from '../shared/auditScope';
import { exportOfficialAuditResultExcel, exportToLegacyExcel } from '../src/utils/excelUtils';
import { gasHarness } from './gasHarness';

const asset = (code: string, ids: string[] = []) => ({ 자산코드: code, 자산명: code, 자산분류: '비품', 자산위치: '공통 위치', 운영부서: '관리부서', 용도: '', 취득일자: '2025-01-01', 취득수량: 1, 현재수량: 1, 자산금액: 100, 잔존가액: 100, 감가상각충당금: 0, 자산상태: '정상', auditSessionIds: ids }) as any;
const audit = (id: string, round: string, code: string, result = '정상') => ({ id, sessionId: round, sessionName: round, assetCode: code, assetName: code, auditDate: '2026-11-13', auditTimestamp: '2026-11-13T00:00:00Z', result, actualLocation: round + ' 위치', registeredLocation: '공통 위치', memo: round + ' 메모', isCompleted: true }) as any;

test('repeated round switching keeps common assets and isolates latest results, pending writes and completion counts', () => {
  const assets = [asset('shared', ['A','B']), asset('onlyA',['A']), asset('onlyB',['B']), asset('unassigned')];
  assets[0].최근재물조사결과 = '수리필요'; assets[0].최근재물조사일 = '2026-11-13';
  const records = [audit('A1','A','shared')];
  for (let i=0; i<100; i++) {
    const a = assetsForSession(assets, records, 'A');
    const b = assetsForSession(assets, records, 'B');
    assert.deepEqual(a.map(x=>x.자산코드),['shared','onlyA','onlyB','unassigned']);
    assert.deepEqual(b.map(x=>x.자산코드),['shared','onlyA','onlyB','unassigned']);
    assert.equal(a[0].최근재물조사결과,'정상');
    assert.equal(b[0].최근재물조사결과,'미조사'); assert.equal(b[0].최근재물조사일,null);
    assert.equal(assetsForSession(assets, records, 'EMPTY').length,4);
  }
  const newer = { ...audit('A2','A','shared','위치불일치'), auditTimestamp: '2026-11-13T01:00:00Z' };
  records.push(newer, audit('B1','B','shared','수리필요'));
  assert.equal(latestAuditRecords(recordsForSession(assets,records,'A')).length,1);
  assert.equal(assetsForSession(assets,records,'A')[0].최근재물조사결과,'위치불일치');
  assert.equal(assetsForSession(assets,records,'B')[0].최근재물조사결과,'수리필요');
  assert.equal(assets[0].자산위치,'공통 위치','projection must not mutate common master');
  assert.equal(assetsForSession(assets,records,null).length,4);
});

test('legacy membership and exclusions cannot hide common assets or round history', () => {
  const legacy = asset('old'); delete legacy.auditSessionIds;
  const records = [audit('oldA','A','old'),audit('oldB','B','old')];
  assert.equal(assetsForSession([legacy],records,'A').length,1);
  assert.equal(assetsForSession([legacy],records,'C').length,1);
  legacy.excludedAuditSessionIds=['A'];
  assert.equal(assetsForSession([legacy],records,'A').length,1);
  assert.equal(recordsForSession([legacy],records,'A').length,1);
  assert.equal(assetsForSession([legacy],records,'B').length,1);
  assert.equal(records.length,2);
});

test('round Excel contains the common master and only that rounds memo, even for a shared asset', async () => {
  const dir=await mkdtemp(path.join(os.tmpdir(),'round-export-'));
  const assets=[asset('shared',['A','B']),asset('onlyB',['B'])];
  const records=[audit('a','A','shared'),audit('b','B','shared','수리필요'),audit('b2','B','onlyB')];
  const targets=assetsForSession(assets,records,'A'); const scoped=recordsForSession(assets,records,'A');
  const file=path.join(dir,'A.xlsx');
  exportOfficialAuditResultExcel(targets,file,scoped);
  const wb=XLSX.read(await readFile(file));
  const rows:any[]=XLSX.utils.sheet_to_json(wb.Sheets['재물조사이력']);
  assert.equal(rows.length,1); assert.equal(rows[0].조사메모,'A 메모'); assert.equal(rows[0].회차명,'A');
  const legacy=path.join(dir,'legacy.xlsx');
  exportToLegacyExcel(targets,legacy,{includeAuditSheet:true,auditRecords:scoped,sessionName:'A'});
  const out=XLSX.read(await readFile(legacy));
  assert.equal(XLSX.utils.sheet_to_json(out.Sheets['자산대장']).length,2);
});

test('old Google Sheet column layout upgrades atomically without losing records or identity', () => {
  const gas=gasHarness();
  const state:any={admin:{name:'test'},assets:[asset('old',['A'])],auditRecords:[audit('r','A','old')],auditSessions:[{id:'A',name:'A'}],assetHistories:[],moveRecords:[],disposalRecords:[],categories:[],masterCodes:[],mutations:{},sessions:{}};
  assert.equal(gas.call({action:'commitState',expectedRevision:0,state}).status,'success');
  gas.prepareOldRoundColumns();
  const oldHeaders=gas.rows('자산대장')[0];
  assert.ok(!oldHeaders.includes('회차ID목록'));
  const expected = JSON.parse(JSON.stringify(state)); delete expected.assets[0].auditSessionIds;
  assert.deepEqual(gas.call({action:'readState'}).state,expected);
  gas.fail();
  assert.equal(gas.call({action:'commitState',expectedRevision:1,state}).status,'error');
  assert.deepEqual(gas.rows('자산대장')[0],oldHeaders);
  assert.equal(gas.call({action:'commitState',expectedRevision:1,state}).status,'success');
  assert.ok(!gas.rows('자산대장')[0].includes('회차ID목록'));
  assert.ok(gas.rows('재물조사결과표')[0].includes('회차ID'));
  assert.deepEqual(gas.call({action:'readState'}).state,expected);
});

test('two server instances and fresh restarts share all assets and reject moving an existing record across rounds', async t => {
  const gas=gasHarness();
  const remote=http.createServer((req,res)=>{
    let raw=''; req.setEncoding('utf8'); req.on('data',b=>raw+=b);
    req.on('end',()=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(gas.post(JSON.parse(raw))));});
  });
  remote.listen(0,'127.0.0.1'); await once(remote,'listening');
  const children:ReturnType<typeof spawn>[]=[];
  t.after(async()=>{for(const c of children) if(c.exitCode===null){const done=once(c,'exit');c.kill();await done;} await new Promise<void>(r=>remote.close(()=>r()));});
  const start=async()=>{
    const socket=http.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=(socket.address() as any).port;await new Promise<void>(r=>socket.close(()=>r()));
    const child=spawn(process.execPath,['--import','tsx','server.ts'],{cwd:path.resolve('.'),windowsHide:true,env:{...process.env,NODE_ENV:'test',PORT:String(port),HOST:'127.0.0.1',STORAGE_BACKEND:'google-sheets',GOOGLE_SHEET_URL:`http://127.0.0.1:${(remote.address() as any).port}/exec`,GOOGLE_SHEET_SECRET:gas.secret,ADMIN_INITIAL_PASSWORD:'test-only-password',K_SERVICE:'test'},stdio:['ignore','pipe','pipe']});
    children.push(child);let log='';child.stdout!.on('data',b=>log+=b);child.stderr!.on('data',b=>log+=b);
    const base=`http://127.0.0.1:${port}`;
    for(let i=0;i<100;i++){try{if((await fetch(base+'/api/assets')).ok)return base;}catch{} if(child.exitCode!==null)throw new Error(log);await new Promise(r=>setTimeout(r,100));}
    throw new Error(log);
  };
  const get=(base:string,route:string)=>fetch(base+route).then(r=>r.json());
  let n=0;
  const post=async(base:string,route:string,body:any,id=`request-${++n}`)=>{const r=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json','X-Mutation-Id':id},body:JSON.stringify(body)});return {status:r.status,data:await r.json()};};
  const a=await start(),b=await start();
  for(const id of ['A','B','EMPTY']) assert.equal((await post(a,'/api/audit-sessions',{id,name:id,status:'active'})).status,200);
  await post(a,'/api/assets/batch',{assets:[asset('shared'),asset('onlyA')],sessionId:'A'});
  await post(b,'/api/audit-records',audit('a','A','shared'));
  // Upload with duplicate policy "keep": only membership is added for shared.
  const uploadB = await post(b,'/api/assets/batch',{assets:[asset('onlyB')],sessionId:'B',targetCodes:['shared','onlyB']});
  assert.equal(uploadB.status,200,JSON.stringify(uploadB));
  let master=(await get(a,'/api/assets')).assets;let records=(await get(a,'/api/audit-records')).records;
  assert.equal(master.length,3);assert.equal(assetsForSession(master,records,'B')[0].최근재물조사결과,'미조사');
  assert.equal((await post(b,'/api/audit-records',audit('other','B','onlyA'))).status,200);
  assert.equal((await post(b,'/api/audit-records',audit('missing','','shared'))).status,400);
  assert.equal((await post(b,'/api/asset/inspect',{assetCode:'shared'})).status,400);
  assert.equal((await post(b,'/api/audit-records',audit('b','B','shared','수리필요'))).status,200);
  assert.equal((await post(a,'/api/audit-records',audit('a','B','shared'))).status,409,'record identity may not be moved to another round');
  await post(a,'/api/assets',{...asset('shared'),자산명:'공통 이름 수정',action:'updateAsset'});
  const c=await start();
  for(let i=0;i<12;i++){
    const base=[a,b,c][i%3];master=(await get(base,'/api/assets')).assets;records=(await get(base,'/api/audit-records')).records;
    assert.equal(assetsForSession(master,records,'A')[0].최근재물조사결과,'정상');
    assert.equal(assetsForSession(master,records,'B')[0].최근재물조사결과,'수리필요');
    assert.equal(assetsForSession(master,records,'EMPTY').length,3);
    assert.deepEqual(assetsForSession(master,records,'A').map(x=>x.자산코드),['shared','onlyA','onlyB']);
    assert.deepEqual(assetsForSession(master,records,'B').map(x=>x.자산코드),['shared','onlyA','onlyB']);
  }
  assert.equal((await post(b,'/api/audit-sessions/B/assets/remove',{codes:['shared']})).status,409);
  assert.equal((await get(c,'/api/assets')).assets.length,3);
  assert.ok((await get(c,'/api/assets')).assets.every((a: any) => !a.auditSessionIds && !a.excludedAuditSessionIds));
  assert.equal((await post(a,'/api/assets/batch',{assets:[asset('new-common')],sessionId:'obsolete-round'})).status,200);
  assert.equal((await get(c,'/api/assets')).assets.length,4);
  const remove = async (token: string, name: string) => {
    const response = await fetch(b+'/api/audit-sessions/A', {method:'DELETE',headers:{'Content-Type':'application/json',...(token ? {Authorization:`Bearer ${token}`} : {})},body:JSON.stringify({confirmName:name})});
    return {status:response.status,data:await response.json()};
  };
  assert.equal((await remove('','A')).status,401);
  assert.equal((await remove('invalid','A')).status,403);
  const login=await post(a,'/api/auth/login',{username:'admin',password:'test-only-password'});
  const token=login.data.token; assert.ok(token);
  assert.equal((await remove(token,'wrong name')).status,400);
  const before=await get(a,'/api/inventory-state');
  gas.fail(); assert.equal((await remove(token,'A')).status,503);
  assert.deepEqual((await get(a,'/api/inventory-state')).records,before.records);
  assert.ok((await get(a,'/api/inventory-state')).sessions.some((s:any)=>s.id==='A'));
  assert.equal((await remove(token,'A')).status,200);
  const after=await get(c,'/api/inventory-state');
  assert.equal(after.assets.length,before.assets.length);
  assert.deepEqual(after.records,before.records.filter((r:any)=>r.sessionId!=='A'));
  assert.deepEqual(after.sessions,before.sessions.filter((s:any)=>s.id!=='A'));
  assert.equal(after.assets[0].최근재물조사결과,'수리필요');
  assert.equal((await post(a,'/api/audit-sessions',{id:'A',name:'stale'})).status,409);
  assert.equal((await post(a,'/api/audit-records',audit('stale','A','shared'))).status,400);
  assert.equal((await remove(token,'A')).status,404);

});


test('membership sheet migrates to common master atomically; audit round IDs and records survive', () => {
  const gas=gasHarness();
  const a=asset('common'); delete a.auditSessionIds;
  const state:any={admin:{name:'test'},assets:[a],auditRecords:[audit('r','A','common')],auditSessions:[{id:'A',name:'A'}],assetHistories:[],moveRecords:[],disposalRecords:[],categories:[],masterCodes:[],mutations:{},sessions:{}};
  assert.equal(gas.call({action:'commitState',expectedRevision:0,state}).status,'success');
  gas.prepareMembershipColumns();
  const before=gas.rows('자산대장');
  assert.deepEqual(gas.call({action:'readState'}).state,state);
  gas.fail();
  assert.equal(gas.call({action:'commitState',expectedRevision:1,state}).status,'error');
  assert.deepEqual(gas.rows('자산대장'),before);
  assert.equal(gas.call({action:'commitState',expectedRevision:1,state}).status,'success');
  const rows=gas.rows('자산대장');
  assert.ok(!rows[0].includes('회차ID목록'));
  assert.equal(rows[0].at(-1),''); assert.equal(rows[1].at(-1),'');
  assert.ok(gas.rows('재물조사결과표')[0].includes('회차ID'));
  assert.deepEqual(gas.call({action:'readState'}).state,state);
});
