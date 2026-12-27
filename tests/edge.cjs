// Run with playwright-core and installed Edge. All page traffic goes to local fixtures.
const {chromium}=require('playwright-core');
const path=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),https=require('node:https');
const {execFileSync}=require('node:child_process');
const dir=path.resolve(__dirname,'../extension');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const state=page=>page.evaluate(()=>({language:navigator.language,languages:navigator.languages,
  tz:new Intl.DateTimeFormat().resolvedOptions().timeZone,locale:new Intl.DateTimeFormat().resolvedOptions().locale,
  winter:new Date('2026-01-12T12:00:00Z').getTimezoneOffset(),summer:new Date('2026-07-12T12:00:00Z').getTimezoneOffset()}));
(async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'locale-fixture-'));
 const requests=[];
 let ctx,server;
 try {
  fs.writeFileSync(path.join(tmp,'test.cnf'),'[req]\ndistinguished_name=dn\n[dn]\n');
  execFileSync('openssl',['req','-x509','-nodes','-newkey','rsa:2048','-keyout','test.key','-out','test.crt','-days','1','-subj','/CN=localhost','-config','test.cnf'],{cwd:tmp,stdio:'pipe'});
  server=https.createServer({key:fs.readFileSync(path.join(tmp,'test.key')),cert:fs.readFileSync(path.join(tmp,'test.crt'))},(req,res)=>{
    if(req.headers['sec-fetch-dest']==='document')requests.push([req.headers.host+req.url,req.headers['accept-language']]);
    res.writeHead(200,{'content-type':'text/html','Cache-Control':'no-store'});
    res.end('<!doctype html><title>Local fixture</title><script>window.initialLanguage=navigator.language</script>sample');
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  ctx=await chromium.launchPersistentContext('',{channel:'msedge',headless:true,ignoreHTTPSErrors:true,
   args:['--disable-extensions-except='+dir,'--load-extension='+dir,'--disable-background-networking','--no-proxy-server',
    '--host-resolver-rules=MAP * 127.0.0.1:'+server.address().port,'--disable-quic']});
  const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:8000});
  const id=new URL(sw.url()).host;
  assert.equal(id,'ogoponlicjdmjlbnplfdcbccibajennn');
  const ui=await ctx.newPage();await ui.goto('chrome-extension://'+id+'/popup.html');
  await ui.waitForFunction(()=>!document.querySelector('#enabled').disabled);
  const result=await sw.evaluate(()=>queue());
  console.log('Native + Edge:',result);
  assert.ok(result.region);
  const p=await ctx.newPage();
  await p.goto('https://chatgpt.com/zh-Hans-CN/demo?test=42');
  await pause(800);
  console.log('Actual page:',await state(p),p.url(),requests);
  console.log('Status:',await sw.evaluate(()=>queue()));
  assert.equal(p.url(),'https://chatgpt.com/demo?test=42');
  assert.equal(await p.evaluate(()=>window.initialLanguage),result.region.lang);
  assert.equal(requests[0][1],result.region.lang);
  assert.equal((await state(p)).tz,result.region.timeZone);
  assert.equal((await state(p)).language,result.region.lang);
  // With the popup shut, verify that the background poll alone applies a new node.
  await ui.close();
  await sw.evaluate(()=>{readNode=async()=>({code:'DE',zone:''})});
  await p.waitForFunction(()=>navigator.language==='de-DE',null,{timeout:12000});
  assert.equal((await state(p)).tz,'Europe/Berlin');
  console.log('Automatic switch with popup closed: PASS');
  const panel=await ctx.newPage();
  await panel.goto('chrome-extension://'+id+'/popup.html');
  await panel.waitForFunction(()=>!document.querySelector('#enabled').disabled);
  const other=await ctx.newPage();await other.goto('https://example.org/zh-Hans-CN/demo');
  const before=await state(other);
  console.log('Other domain:',before);
  await sw.evaluate(()=>{disconnect();readNode=async()=>({code:'US',zone:''})});
  for(const [zone,winter,summer] of [['E',300,240],['C',360,300],['M',420,360],['P',480,420]]){
    await panel.selectOption('#us',zone);await panel.waitForFunction(()=>!document.querySelector('#us').disabled);
    const actual=await state(p);
    console.log(zone,actual);
    assert.equal(actual.winter,winter);assert.equal(actual.summer,summer);
    assert.equal(actual.language,'en-US');assert.equal(actual.locale,'en-US');
    assert.deepEqual(await p.evaluate(()=>{
      const d=new Date(2026,0,15,10,20,30);
      return [d.getHours(),d.getMinutes(),d.getTime()===Date.parse('2026-01-15T10:20:30'),
        new Intl.DateTimeFormat('en-GB',{timeZone:'UTC'}).resolvedOptions().timeZone,
        new Date('2026-01-01T00:00:00Z').toISOString()];
    }),[10,20,true,'UTC','2026-01-01T00:00:00.000Z']);
  }
  await p.goto('https://openai.com/zh-Hans-CN/?a=b');
  await pause(450);
  assert.equal(p.url(),'https://openai.com/?a=b');
  console.log('Request samples',requests);
  assert.equal(requests.at(-1)[1],'en-US');
  assert.deepEqual(await state(other),before);
  await p.goto('https://example.org/zh-Hans-CN/demo');await pause(400);
  assert.deepEqual(await state(p),before);
  await p.goto('https://chatgpt.com/');await pause(650);
  assert.equal((await state(p)).language,'en-US');
  await sw.evaluate(()=>{readNode=async()=>({error:'clash'});return queue()});
  assert.deepEqual(await state(p),before);
  assert.equal(await sw.evaluate(async()=>(await dnr.getSessionRules()).length),0);
  await sw.evaluate(()=>{readNode=async()=>({code:'US',zone:'E'});return queue()});
  assert.equal((await state(p)).tz,'America/New_York');
  await panel.uncheck('#enabled');await panel.waitForFunction(()=>!document.querySelector('#enabled').disabled);
  assert.deepEqual(await state(p),before);
  assert.equal(await sw.evaluate(async()=>(await dnr.getSessionRules()).length),0);
  console.log('PASS');
 }finally{
   await ctx?.close();server?.close();
   for(const file of ['test.cnf','test.key','test.crt'])fs.rmSync(path.join(tmp,file),{force:true});
   fs.rmdirSync(tmp);
 }
})().catch(e=>{console.error(e);process.exitCode=1});
