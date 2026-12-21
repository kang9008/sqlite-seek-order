// Rebuild three short notes and retrieve them through the official stdio server.
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createKnowledgeImageV5, mountPackFromBuffer } from '@knolo/core';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const cases = [
  ['mixed', '"ascending tiebreaker"'],
  ['nulls', '"missing-score bucket"'],
  ['collation', '"collation mismatch"']
];
const save = (p,v) => writeFileSync(p, JSON.stringify(v,null,2)+'\n');
const cli = (...args) => execFileSync(process.execPath, ['node_modules/@knolo/cli/bin/knolo.mjs', ...args], {encoding:'utf8',timeout:25000});
const out = process.argv.includes('--record') ? 'proof' : 'replay';
mkdirSync(out,{recursive:true});
mkdirSync('.local',{recursive:true});
const local = mkdtempSync('.local/run-');
const policy = {version:1,default:'deny',rules:['read','query'].map(action=>({action,principal:'reader',effect:'allow'}))};
// CLI 6.2.11 produces an intermediate pack. Copy only the exact three
// indexed blocks into a V5 image with an explicit read-only policy.
cli('build');
const index=await mountPackFromBuffer(Uint8Array.from(readFileSync('.local/notes.knolo')).buffer);
assert.deepEqual([...index.docIds].sort(),cases.map(([name])=>'guides/'+name+'.md').sort());
const objects = cases.map(([name])=>{
  const path='guides/'+name+'.md';
  const block=index.blocks[index.docIds.indexOf(path)].replaceAll('\r\n','\n');
  assert.equal(block,readFileSync(path,'utf8').replaceAll('\r\n','\n'));
  return {kind:'chunk',bytes:Buffer.from(block),meta:{path,title:name}};
});
const image=createKnowledgeImageV5({objects,policy,actor:'seek-order'});
const pin={sha256:createHash('sha256').update(image.bytes).digest('hex'),stateRoot:image.stateRoot};
const pack=out+'/order.v5';
writeFileSync(pack,image.bytes);
save(out+'/pin.json',pin);
console.log(pin);
if(out==='replay' && existsSync('proof/pin.json')){
  assert.deepEqual(pin,JSON.parse(readFileSync('proof/pin.json','utf8')));
  for(const [name] of cases){
    for(const action of ['verify','cite']){
      const actual=JSON.parse(cli('receipt',action,'proof/'+name+'.receipt.json','--pack',pack));
      assert.deepEqual(actual, JSON.parse(readFileSync('proof/'+name+'.'+action+'.txt','utf8')));
    }
  }
  console.log('All original receipts verified against rebuilt pack.');
}
const config=resolve(local,'reader.json');
save(local+'/policy.json',policy);
cli('mount','add','sha256:'+pin.sha256,'--config',config,'--policy',resolve(local,'policy.json'),
  '--path',resolve(pack),'--agent','reviewer','--id','orders','--audit-dir',resolve(local,'audit'));

const server=spawn(process.execPath,['node_modules/@knolo/mcp/bin/knolo-mcp.mjs','--config',config],
  {stdio:['pipe','pipe','inherit']});
const reader=createInterface({input:server.stdout,crlfDelay:Infinity});
const stream=reader[Symbol.asyncIterator]();
const timeout=setTimeout(()=>server.kill(),45000);
let serial=0;
function send(value){server.stdin.write(JSON.stringify({jsonrpc:'2.0', ...value})+'\n');}
async function call(method,params){
  const id=++serial;
  send({method,params,id});
  while(true){
    const {value,done}=await stream.next();
    if(done)throw Error('MCP closed before responding.');
    const reply=JSON.parse(value);
    if(reply.id!==id)continue;
    if(reply.error||reply.result?.isError)throw Error(JSON.stringify(reply.error??reply.result));
    return reply.result;
  }
}
async function tool(name,args){
  const r=await call('tools/call',{name,arguments:args});
  return r.structuredContent??JSON.parse(r.content[0].text);
}
try{
  await call('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'seek-order',version:'1.0.0'}});
  send({method:'notifications/initialized'});
  for(const [name,query] of cases){
    const data=await tool('knolo_search',{query,limit:3});
    assert.equal(data.hits.length,1,name);
    const hit=data.hits[0];
    const result=await tool('knolo_get',{imageId:'orders',stateRoot:pin.stateRoot,objectId:hit.objectId});
    const source=readFileSync('guides/'+name+'.md','utf8').replaceAll('\r\n','\n');
    assert.equal(result.content,source);
    assert.equal(data.receipts.length,1);
    const receiptId=data.receipts[0].receiptId;
    if (!receiptId) throw Error(JSON.stringify(data.receipts).slice(0,260));
    const receipt=out+'/'+name+'.receipt.json';
    cli('receipt','export',receiptId,'--config',config,'--out',receipt,'--redact');
    for(const action of ['verify','cite']){
      const raw=cli('receipt',action,receipt,'--pack',pack);
      const report=JSON.parse(raw);
      if(action==='verify'){
        assert.equal(report.ok,true);
        assert.equal(report.redactedCaller,true);
        assert.equal(report.decision,'allow');
      }else{
        assert.equal(report.pack.stateRoot,pin.stateRoot);
        assert.equal(report.pack.byteSha256,pin.sha256);
      }
      writeFileSync(out+'/'+name+'.'+action+'.txt',raw);
    }
    console.log('PASS',name,query,receiptId,'exact note, verify, cite');
  }
}finally{
  clearTimeout(timeout);
  reader.close();
  server.stdin.end();
  server.kill();
}
