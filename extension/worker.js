importScripts('regions.js');
const patterns = chrome.runtime.getManifest().host_permissions;
const origins = new Set(patterns.map(p=>new URL(p).origin));
const supported = url => {try {return origins.has(new URL(url).origin)} catch {return false}};
const dnr=chrome.declarativeNetRequest;
let registered;
const attached=new Map();
let bridge, waiting, serial=Promise.resolve(), ruleLanguage=null, heartbeat, stopped=false;
const defaults={enabled:true, fallback:'P'};
const errors={proxy:'未检测到 Clash 系统代理或 TUN',rule:'找不到可跟随的 ChatGPT 规则',unknown:'暂不支持此节点地区',
  clash:'Clash 未运行或读取超时',host:'本地组件未连接，请运行安装脚本'};

function disconnect() {
  clearInterval(heartbeat);
  if(bridge)bridge.disconnect();
  bridge=null;
}
function readNode() {
  return new Promise(resolve=>{
    if(!bridge) {
      const port=chrome.runtime.connectNative('local.clashlocale.edge');
      bridge=port;
      port.onMessage.addListener(m=>{if(port===bridge)waiting?.(m)});
      port.onDisconnect.addListener(()=>{
        void chrome.runtime.lastError;
        if(port===bridge){bridge=null;waiting?.({error:'host'})}
      });
    }
    const timer=setTimeout(()=>{disconnect();waiting?.({error:'clash'})},5000);
    waiting=m=>{clearTimeout(timer);waiting=null;resolve(m)};
    try {bridge.postMessage('region')} catch {disconnect();waiting({error:'host'})}
  });
}
async function rules(lang) {
  if(ruleLanguage===lang)return;
  const domain='(chatgpt\\.com|openai\\.com|www\\.openai\\.com|chat\\.openai\\.com)';
  const addRules=lang ? [
    {id:1,priority:1,action:{type:'modifyHeaders',requestHeaders:[{header:'accept-language',operation:'set',value:lang}]},
     condition:{regexFilter:'^https://'+domain+'/',excludedResourceTypes:['websocket']}},
    {id:2,priority:2,action:{type:'redirect',redirect:{regexSubstitution:'https://\\1/\\2'}},
     condition:{regexFilter:'^https://'+domain+'/zh-Hans-CN/(.*)$',resourceTypes:['main_frame'],requestMethods:['get']}},
    {id:3,priority:2,action:{type:'redirect',redirect:{regexSubstitution:'https://\\1/\\2'}},
     condition:{regexFilter:'^https://'+domain+'/zh-Hans-CN(\\?.*|)$',resourceTypes:['main_frame'],requestMethods:['get']}}
  ]:[];
  await dnr.updateSessionRules({removeRuleIds:[1,2,3],addRules});
  ruleLanguage=lang;
}
function profileKey(region) {
  if(!region)return '';
  return region.code==='US' ? 'US-'+Object.keys(zones).find(k=>zones[k]===region.timeZone) : region.code;
}
function files(key) {
  return key ? ['profiles/'+key+'.js','locale.js'] : ['reset.js'];
}
async function register(key) {
  if(registered===key)return;
  const id='clash-locale';
  const exists=(await chrome.scripting.getRegisteredContentScripts({ids:[id]})).length;
  if(!key) {
    if(exists)await chrome.scripting.unregisterContentScripts({ids:[id]});
  } else {
    const spec={id, js:files(key), matches:patterns, world:'MAIN', runAt:'document_start',persistAcrossSessions:false};
    if(exists)await chrome.scripting.updateContentScripts([spec]);
    else await chrome.scripting.registerContentScripts([spec]);
  }
  registered=key;
}
async function applyTab(tab,key) {
  if(attached.get(tab.id)===key)return true;
  if(tab.discarded)return true;
  try {
    await chrome.scripting.executeScript({target:{tabId:tab.id},world:'MAIN',files:files(key),injectImmediately:true});
    attached.set(tab.id,key);
    return true;
  } catch {return false}
}
async function update(idleCheck=false) {
  const prefs=await chrome.storage.local.get(defaults);
  const enabled=prefs.enabled && !stopped;
  const tabs=(await chrome.tabs.query({url:patterns})).filter(t=>supported(t.pendingUrl||t.url));
  const ids=new Set(tabs.map(t=>t.id));
  for(const id of attached.keys())if(!ids.has(id))attached.delete(id);
  if(idleCheck && !tabs.length){disconnect();return}
  const node=enabled ? await readNode() : {};
  const region=enabled && resolveRegion(node,prefs.fallback);
  if(!enabled||!tabs.length||!bridge)disconnect();
  else {
    clearInterval(heartbeat);
    heartbeat=setInterval(()=>queue(),6000);
  }
  const key=profileKey(region);
  await register(key);
  await rules(region?.lang || '');
  let failures=0;
  for(const tab of tabs)if(!await applyTab(tab,key))failures++;
  const error=enabled && !region ? errors[node.error]||errors.unknown :
    failures ? '部分页面未能同步，请保存草稿后刷新' : '';
  const badge=!enabled?'OFF':error?'!':region.code;
  await chrome.action.setBadgeText({text:badge});
  await chrome.action.setBadgeBackgroundColor({color:error?'#b4451d':enabled?'#136459':'#64748b'});
  return {enabled,region,error,count:tabs.length-failures,us:prefs.fallback};
}
function queue(idleCheck=false){
  serial=serial.then(()=>update(idleCheck===true)).catch(async()=>{
    disconnect();
    registered=null;await register('').catch(()=>{});
    attached.clear();
    for(const tab of await chrome.tabs.query({url:patterns}))await applyTab(tab,'');
    ruleLanguage=null;await rules('').catch(()=>{});
    await chrome.action.setBadgeText({text:'!'});
    return {enabled:true,error:'同步失败，请刷新扩展后重试'};
  });
  return serial;
}
let pending;
function schedule(){
  clearTimeout(pending);
  pending=setTimeout(queue,100);
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(sender.url!==chrome.runtime.getURL('popup.html'))return;
  const changes={};
  if(typeof msg.enabled==='boolean'){changes.enabled=msg.enabled;stopped=!msg.enabled}
  if(Object.hasOwn(zones,msg.us))changes.fallback=msg.us;
  chrome.storage.local.set(changes).then(queue).then(reply);
  return true;
});
chrome.tabs.onUpdated.addListener((id,change,tab)=>{
  if(!change.status && !change.url)return;
  const known=attached.has(id);
  if(change.status==='loading'||!supported(tab.pendingUrl||tab.url))attached.delete(id);
  if(known||supported(tab.pendingUrl||tab.url))schedule();
});
chrome.tabs.onRemoved.addListener(id=>{if(attached.delete(id))schedule()});
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='locale')void queue(true)});
async function start(){
  await chrome.alarms.create('locale',{periodInMinutes:0.5});
  schedule();
}
chrome.runtime.onInstalled.addListener(start);
chrome.runtime.onStartup.addListener(start);
