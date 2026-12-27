// Page-local formatting only. No DOM, storage, cookies, form data or network access.
(() => {
  const pending=Symbol.for('clashlocale.pending'), restore=Symbol.for('clashlocale.restore');
  const profile=globalThis[pending];
  delete globalThis[pending];
  if(!profile)return;
  const {lang,timeZone}=profile;
  if(globalThis[restore]?.zone===timeZone && globalThis[restore]?.lang===lang)return;
  if(typeof globalThis[restore]==='function')globalThis[restore]();
  const NativeDate=Date, Fmt=Intl.DateTimeFormat, proto=NativeDate.prototype;
  const undo=[];
  function change(obj,name,props) {
    const original=Object.getOwnPropertyDescriptor(obj,name);
    Object.defineProperty(obj,name,{configurable:true,enumerable:original?.enumerable??false,...props});
    undo.push(()=>original?Object.defineProperty(obj,name,original):delete obj[name]);
  }
  function method(obj,name,value){change(obj,name,{value,writable:true})}
  function reset(){while(undo.length)undo.pop()();delete globalThis[restore]}
  Object.defineProperty(globalThis,restore,{value:Object.assign(reset,{zone:timeZone,lang}),configurable:true});
  try {
    const langs=Object.freeze([lang,lang.split('-')[0]]);
    change(navigator,'language',{get:()=>lang});
    change(navigator,'languages',{get:()=>langs});
    const zoneFormat=new Fmt('en-US',{timeZone,timeZoneName:'longOffset',hour:'2-digit'});
    const zoneName=new Fmt('en-US',{timeZone,timeZoneName:'long',hour:'2-digit'});
    const namePart=(f,ms)=>f.formatToParts(ms).find(p=>p.type==='timeZoneName').value;
    const offsetCache=new Map();
    function east(ms) {
      if(!Number.isFinite(ms))return NaN;
      if(offsetCache.has(ms))return offsetCache.get(ms);
      const m=/GMT([+-])(\d\d):(\d\d)/.exec(namePart(zoneFormat,ms));
      const result=m?(m[1]==='-'?-1:1)*(Number(m[2])*60+Number(m[3])):0;
      if(offsetCache.size>=64)offsetCache.clear();
      offsetCache.set(ms,result);
      return result;
    }
    const offset=ms=>east(ms)*60000;
    const local=ms=>new NativeDate(ms+offset(ms));
    // Resolve wall time. For gaps advance by the gap, for folds use the first occurrence.
    function instant(wall) {
      if(!Number.isFinite(wall))return NaN;
      const first=wall-offset(wall-86400000), second=wall-offset(wall+86400000);
      if(first===second || first+offset(first)===wall)return first;
      return second+offset(second)===wall ? second : first;
    }
    const time=proto.getTime;
    method(proto,'getTimezoneOffset',function(){return -east(time.call(this))});
    for(const suffix of ['FullYear','Month','Date','Day','Hours','Minutes','Seconds','Milliseconds']){
      const get=proto['getUTC'+suffix],set=proto['setUTC'+suffix];
      method(proto,'get'+suffix,function(){return get.call(local(time.call(this)))});
      if(set)method(proto,'set'+suffix,function(...args){
        const wall=local(time.call(this));
        return this.setTime(instant(set.apply(wall,args)));
      });
    }
    method(proto,'getYear',function(){return this.getFullYear()-1900});
    method(proto,'setYear',function(y){y=Number(y);return this.setFullYear(y>=0&&y<100?1900+Math.trunc(y):y)});
    function parse(value){
      const str=String(value).trim();
      // Only ISO date-times without a zone represent local time. Keep date-only ISO values UTC.
      if(/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?$/.test(str))
        return instant(NativeDate.parse(str.replace(' ','T')+'Z'));
      return NativeDate.parse(str);
    }
    const dateProxy=new Proxy(NativeDate,{
      apply(){return new NativeDate().toString()},
      get(target,key,receiver){return key==='parse'?parse:Reflect.get(target,key,receiver)},
      construct(target,args,newTarget) {
        if(args.length>=2)args=[instant(NativeDate.UTC(...args))];
        else if(typeof args[0]==='string')args=[parse(args[0])];
        return Reflect.construct(target,args,newTarget);
      }
    });
    const pad=n=>String(n).padStart(2,'0');
    method(proto,'toDateString',function(){
      if(!Number.isFinite(time.call(this)))return 'Invalid Date';
      const d=local(time.call(this));
      const day='Sun Mon Tue Wed Thu Fri Sat'.split(' ')[d.getUTCDay()];
      const month='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getUTCMonth()];
      const year=d.getUTCFullYear();
      return [day,month,pad(d.getUTCDate()),(year<0?'-':'')+String(Math.abs(year)).padStart(4,'0')].join(' ');
    });
    method(proto,'toTimeString',function(){
      const ms=time.call(this);
      if(!Number.isFinite(ms))return 'Invalid Date';
      const n=east(ms),a=Math.abs(n);
      const clock=[this.getHours(),this.getMinutes(),this.getSeconds()].map(pad).join(':');
      return clock+' GMT'+(n<0?'-':'+')+pad(Math.floor(a/60))+pad(a%60)+' ('+namePart(zoneName,ms)+')';
    });
    method(proto,'toString',function(){return Number.isFinite(time.call(this))?this.toDateString()+' '+this.toTimeString():'Invalid Date'});
    function defaults(locales,opts){
      if(opts===null)return [locales,null];
      const o=Object.create(opts===undefined?null:Object(opts));
      if(opts?.timeZone===undefined)Object.defineProperty(o,'timeZone',{value:timeZone});
      return [locales===undefined?lang:locales,o];
    }
    for(const key of ['toLocaleString','toLocaleTimeString','toLocaleDateString']){
      const original=proto[key];
      method(proto,key,function(...args){return original.apply(this,defaults(...args))});
    }
    method(globalThis,'Date',dateProxy);
    method(proto,'constructor',dateProxy);
    method(Intl,'DateTimeFormat',new Proxy(Fmt,{
      apply(t,receiver,args){return Reflect.apply(t,receiver,defaults(...args))},
      construct(t,args,n){return Reflect.construct(t,defaults(...args),n)}
    }));
  }catch(err){reset();throw err}
})();
