"""A no-build, read-only operator screen for the private Preview."""
import secrets

from fastapi.responses import HTMLResponse

STYLE = """
:root{color-scheme:dark;font:16px/1.5 system-ui;background:#040308;color:#f4f1ff}
*{box-sizing:border-box} main{max-width:740px;margin:auto;padding:36px 20px}
h1{font-size:clamp(2rem,7vw,3rem);line-height:1.04;letter-spacing:-.04em;margin:10px 0}
p{margin:0 0 16px;color:#c5bbde} form,li{background:#160430;border:1px solid #4d3771;border-radius:16px;padding:20px;margin:12px 0}
form{display:grid;gap:14px} label{display:grid;gap:4px} strong{color:#f4f1ff}
button,select,input,.cta{font:inherit;min-height:44px;padding:8px 12px;border-radius:10px;border:1px solid #806c9b;background:#0f0320;color:#f4f1ff}
button,.cta{display:inline-flex;align-items:center;width:fit-content;background:#2ffe00;color:#040308;font-weight:700;cursor:pointer}
button:disabled{opacity:.55;cursor:progress} :focus-visible{outline:3px solid #a173ff;outline-offset:3px}
a{color:#accce2} ol{padding:0;list-style:none} small{color:#c5bbde}
.consent{display:flex;align-items:center;gap:8px}.consent input{min-height:0} li img{display:block;width:min(100%,240px);max-height:210px;object-fit:contain;background:#080310;border-radius:12px;margin:9px 0}
"""
FORM = """
<form id="search">
<label>Numele evenimentului<input name="title" type="text" required maxlength="120" autocomplete="off"></label>
<label>Ce cauți<select name="targetKind"><option value="brand">Branduri</option><option value="artist">Artiști</option><option value="creator">Creatori</option></select></label>
<label>Nișă<select name="category"><option>Muzică și festivaluri</option><option>Sport și fitness</option><option>Business și tehnologie</option><option>Food și lifestyle</option><option>Cultură și comunitate</option></select></label>
<label>Piața partenerilor
<select name="market"><option value="RO">România</option><option value="GB">Regatul Unit</option><option value="US">SUA</option><option value="FR">Franța</option><option value="DE">Germania</option><option value="NL">Țările de Jos</option><option value="ES">Spania</option><option value="IT">Italia</option><option value="BE">Belgia</option></select>
</label>
<label>Locația evenimentului
<select name="city"><option>România</option><option>București</option><option>Cluj-Napoca</option><option>Constanța</option><option>Timișoara</option><option>Iași</option></select>
</label>
<label>Gen ori interes (opțional)<input name="genre" type="text" maxlength="60" placeholder="Exemple: Pop, Trap, Fitness, Hidratare"></label>
<label>Obiectiv<select name="goal"><option>Expunere</option><option>Clienți noi</option><option>Finanțare</option><option>Produse și servicii</option></select></label>
<p>Folosește sursele publice Wikidata cu analiză Gemini. Nu confirmă disponibilitatea, prețurile sau condițiile unei colaborări.</p>
<label class="consent"><input id="consent" type="checkbox" required> Confirm o căutare Gemini. Poate consuma din cota proiectului.</label>
<button type="submit">Caută live</button>
</form>
<p id="feedback" aria-live="polite"></p><ol id="results" aria-label="Rezultate live"></ol>
"""
SCRIPT = r"""
const form=document.querySelector('#search'), status=document.querySelector('#feedback'), results=document.querySelector('#results');
const button=form.querySelector('button'), consent=document.querySelector('#consent');
form.querySelector('[name=market]').addEventListener('change',()=>{consent.checked=false});
const text=(tag,value,parent)=>{const el=document.createElement(tag);el.textContent=String(value??'');parent.append(el);return el};
function link(title,url,parent){
  try{
    const parsed=new URL(url);
    if(parsed.protocol!=='https:'||parsed.username||parsed.password)return;
    const a=text('a',title,parent);a.href=parsed.href;a.target='_blank';a.rel='noopener noreferrer';
  }catch{}
}
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(button.disabled||!consent.checked)return;
  consent.checked=false;
  button.disabled=true; results.replaceChildren(); status.textContent='Căutăm surse publice…';
  try{
    const draft=Object.fromEntries(new FormData(form));
    for(const key of Object.keys(draft))draft[key]=draft[key].trim();
    const response=await fetch('/api/v1/partners/live',{
      method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...draft,webResearch:true}),cache:'no-store'
    });
    const data=await response.json();
    if(!response.ok||data.mode!=='live')throw new Error(typeof data.detail==='string'?data.detail:'Căutarea nu a putut fi finalizată.');
    status.textContent=data.partners.length?data.notice:'Nu am găsit profiluri confirmate de sursă. Nu afișăm rezultate din catalog.';
    for(const item of data.partners){
      const row=document.createElement('li');results.append(row);
      text('strong',item.name,row);
      const media=item.media;
      if(media&&typeof media.thumbnailUrl==='string'&&
        /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\//.test(media.thumbnailUrl)&&
        typeof media.sourceUrl==='string'&&media.sourceUrl.startsWith('https://commons.wikimedia.org/wiki/File:')&&
        typeof media.licenseUrl==='string'&&media.licenseUrl.startsWith('https://creativecommons.org/')){
        const photo=document.createElement('img');photo.src=media.thumbnailUrl;photo.alt='';
        photo.referrerPolicy='no-referrer';photo.loading='lazy';row.append(photo);
        photo.addEventListener('error',()=>photo.remove(),{once:true});
        const credit=text('small',media.artist+' · ',row);link(media.license,media.licenseUrl,credit);
        text('span',' · ',credit);link('Sursă imagine',media.sourceUrl,credit);
      }
      text('p',item.rationale,row);text('p',item.activation,row);
      for(const source of item.evidence??[]){
        const detail=document.createElement('p');row.append(detail);link(source.title,source.url,detail);
      }
    }
  }catch(error){status.textContent=error instanceof Error?error.message:'Căutarea nu a putut fi finalizată.'}
  finally{button.disabled=false}
});
"""


def page(*, configured: bool, signed_in: bool, allowed: bool, live_ready: bool) -> HTMLResponse:
    nonce = secrets.token_urlsafe(24)
    if not configured:
        content = "<p>Pilotul privat nu este configurat. Nicio cerere nu este trimisă către Gemini.</p>"
    elif not signed_in:
        content = """<p>Preview privat. Autentifică-te cu Vercel pentru a folosi pilotul.</p><a class="cta" href="/api/v1/login">Intră cu Vercel</a>"""
    elif not allowed:
        content = """<p>Te-ai autentificat. Contul nu este încă autorizat pentru cercetare.</p><a href="/api/v1/pilot/status">Stare și identitate (dacă este activată)</a>"""
    elif not live_ready:
        content = "<p>Căutarea live nu este activă pentru acest cont. Verifică setările Preview.</p>"
    else:
        content = FORM + f'<script nonce="{nonce}">{SCRIPT}</script>'
    return HTMLResponse(
        f'''<!doctype html><html lang="ro"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Nibiru Sync · Cercetare live</title><style nonce="{nonce}">{STYLE}</style><main><small>NIBIRU SYNC · PILOT PRIVAT</small>
<h1>Cercetare live</h1>{content}</main></html>''',
        headers={
            "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow",
            "X-Content-Type-Options": "nosniff", "Content-Security-Policy":
                f"default-src 'none'; script-src 'nonce-{nonce}'; style-src 'nonce-{nonce}'; "
                "connect-src 'self'; img-src https://upload.wikimedia.org; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
        },
    )
