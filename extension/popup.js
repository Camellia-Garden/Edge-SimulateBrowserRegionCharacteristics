const el=id=>document.getElementById(id);
let busy=false;
async function sync(changes={}) {
  if(busy)return;
  busy=true;
  for(const id of ['enabled','us','check'])el(id).disabled=true;
  try {
    const state=await chrome.runtime.sendMessage(changes);
    const {enabled,region,error,count,us}=state;
    el('enabled').checked=enabled;
    el('us').value=us||'P';
    document.querySelector('section').classList.toggle('warn',!!error);
    el('status').textContent=error||(!enabled?'已暂停':count?'已同步 '+count+' 个页面':'已就绪 · 打开目标网页后同步');
    el('place').textContent=region?new Intl.DisplayNames(['zh-CN'],{type:'region'}).of(region.code)+(region.fallback?' · 默认时区':''):'使用浏览器默认设置';
    el('detail').textContent=region?region.lang+'   /   '+region.timeZone:'';
    el('stamp').textContent='上次检查 '+new Date().toLocaleTimeString('zh-CN');
  }catch{el('status').textContent='扩展未响应，请重新打开面板'}
  finally{busy=false;for(const id of ['enabled','us','check'])el(id).disabled=false}
}
el('enabled').onchange=e=>sync({enabled:e.target.checked});
el('us').onchange=e=>sync({us:e.target.value});
el('check').onclick=()=>sync();
sync();
setInterval(sync,6000);
