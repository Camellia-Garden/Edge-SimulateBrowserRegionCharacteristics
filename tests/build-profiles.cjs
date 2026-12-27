const fs=require('fs'),path=require('path'),vm=require('vm');
const dir=path.resolve(__dirname,'../extension');
const {catalog,zones,resolveRegion}=vm.runInNewContext(fs.readFileSync(path.join(dir,'regions.js'),'utf8')+'\n;({catalog,zones,resolveRegion})');
fs.mkdirSync(path.join(dir,'profiles'),{recursive:true});
for(const code of Object.keys(catalog)){
  for(const zone of code==='US'?Object.keys(zones):['']){
    const {lang,timeZone}=resolveRegion({code,zone});
    new Intl.DateTimeFormat(lang,{timeZone});
    const name=code+(zone?'-'+zone:'');
    fs.writeFileSync(path.join(dir,'profiles',name+'.js'),'globalThis[Symbol.for("clashlocale.pending")] = '+JSON.stringify({lang,timeZone})+';\n');
  }
}
