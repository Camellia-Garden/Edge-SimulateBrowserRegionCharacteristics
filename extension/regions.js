const zones = {E:'America/New_York', C:'America/Chicago', M:'America/Denver', P:'America/Los_Angeles'};
const catalog = {
  JP:'ja-JP Asia/Tokyo', HK:'zh-HK Asia/Hong_Kong', TW:'zh-TW Asia/Taipei', MO:'zh-MO Asia/Macau',
  SG:'en-SG Asia/Singapore', KR:'ko-KR Asia/Seoul', US:'en-US America/Los_Angeles',
  MY:'ms-MY Asia/Kuala_Lumpur', TH:'th-TH Asia/Bangkok', VN:'vi-VN Asia/Ho_Chi_Minh',
  PH:'en-PH Asia/Manila', KH:'km-KH Asia/Phnom_Penh', ID:'id-ID Asia/Jakarta', IN:'en-IN Asia/Kolkata',
  AU:'en-AU Australia/Sydney', DE:'de-DE Europe/Berlin', IT:'it-IT Europe/Rome', FR:'fr-FR Europe/Paris',
  CH:'de-CH Europe/Zurich', UA:'uk-UA Europe/Kyiv', TR:'tr-TR Europe/Istanbul', GB:'en-GB Europe/London',
  IS:'is-IS Atlantic/Reykjavik', CA:'en-CA America/Toronto', NO:'nb-NO Europe/Oslo',
  BR:'pt-BR America/Sao_Paulo', MX:'es-MX America/Mexico_City', NG:'en-NG Africa/Lagos',
  AR:'es-AR America/Argentina/Buenos_Aires', ZA:'en-ZA Africa/Johannesburg', AE:'ar-AE Asia/Dubai',
  CN:'zh-CN Asia/Shanghai', NL:'nl-NL Europe/Amsterdam', ES:'es-ES Europe/Madrid', RU:'ru-RU Europe/Moscow',
  NZ:'en-NZ Pacific/Auckland', FI:'fi-FI Europe/Helsinki', SE:'sv-SE Europe/Stockholm', IE:'en-IE Europe/Dublin',
  AT:'de-AT Europe/Vienna', PL:'pl-PL Europe/Warsaw', IL:'he-IL Asia/Jerusalem', PT:'pt-PT Europe/Lisbon',
  CZ:'cs-CZ Europe/Prague', BE:'nl-BE Europe/Brussels', DK:'da-DK Europe/Copenhagen', PK:'en-PK Asia/Karachi'
};
function resolveRegion(node, fallback='P') {
  if (!Object.hasOwn(catalog,node?.code)) return null;
  const [lang, tz]=catalog[node.code].split(' ');
  const us=node.code==='US';
  return {code:node.code, lang, timeZone:us ? zones[node.zone] || zones[fallback] || zones.P : tz,
    fallback:us && !zones[node.zone]};
}
