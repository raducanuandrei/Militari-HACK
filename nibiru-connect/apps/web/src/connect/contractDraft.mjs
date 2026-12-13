const text=v=>typeof v==='string'?v.trim():'';
export const types={
 'brand-brand':{
  title:'Proiect de contract · Brand ↔ Brand',roles:['Brand A','Brand B'],
  check:[
   'Contribuția fiecărui brand: produse, buget, distribuție și costuri asumate.',
   'Materiale comune, utilizarea mărcilor și aprobarea fiecărei versiuni.',
   'Canale, calendar și responsabilul pentru fiecare livrabil.',
   'Indicatori de rezultat, dovezi și modul de raportare între parteneri.'
  ]
 },
 'brand-creator':{
  title:'Proiect de contract · Brand ↔ Creator de conținut',roles:['Brand','Creator de conținut / reprezentant'],
  check:[
   'Platforme, formate, număr de materiale și date de publicare.',
   'Brief, număr de revizii, aprobare și marcarea colaborării.',
   'Reutilizarea materialelor și promovarea plătită: titulari, perioadă și canale.',
   'Durata menținerii postărilor și dovezile de publicare și performanță.'
  ]
 },
 'brand-festival':{title:'Proiect de contract · Brand ↔ Festival',roles:['Brand','Organizator / Festival'],check:['Natura acordului: sponsorizare sau activare comercială, de stabilit înainte de semnare.','Amplasament, suprafață, program și obligații de montaj/demontaj.','Avize, acces, siguranță, marcă și procedura de aprobare.','Contribuții în bani/barter și criterii de dovadă a expunerii.']},
 'brand-artist':{title:'Proiect de contract · Brand ↔ Artist',roles:['Brand','Artist / reprezentant'],check:['Titular, nume, imagine, voce, materiale, canale, teritoriu și durată.','Cine aprobă materialele și până când.','Exclusivitate față de competitori: categorie, durată și excepții.','Încetare reputațională, procedură și efecte financiare, numai dacă sunt agreate.']},
 'artist-festival':{title:'Proiect de contract · Artist ↔ Festival',roles:['Artist / reprezentant','Organizator / Festival'],check:['Data, locația, durata prestației și programul de soundcheck.','Rider tehnic și de ospitalitate: versiune, costuri și responsabilități.','Filmarea și utilizarea înregistrărilor; responsabilitățile privind drepturile.','Anulare, vreme nefavorabilă, reprogramare și efectele financiare.','Clauză de rază, dacă se negociază: teritoriu, perioadă și excepții.']}
};
export function getAccepted(deal){
 if(!deal?.threadId||!deal.dossierId||!Number.isSafeInteger(deal.acceptedVersion)||deal.acceptedVersion<1||!Array.isArray(deal.versions))return null;
 const matches=deal.versions.filter(x=>x.version===deal.acceptedVersion);
 if(matches.length!==1)return null;
 const t=matches[0].terms??{};
 const date=text(t.deadline), valid=/^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date;
 if(!text(t.service)||!text(t.deliverables)||!valid||!Number.isSafeInteger(t.feeCents)||t.feeCents<0)return null;
 return {version:deal.acceptedVersion,threadId:deal.threadId,dossierId:deal.dossierId,terms:{service:text(t.service),deliverables:text(t.deliverables),deadline:date,feeCents:t.feeCents,rights:text(t.rights),exclusivity:text(t.exclusivity)}};
}
const fields={name:'Nume / denumire legală',address:'Domiciliu / sediu',registration:'Registru, nr. și CUI/CIF (dacă se aplică)',representative:'Reprezentant și calitate (dacă se aplică)',payment:'Date de facturare / plată (dacă se aplică)'};
const unknown='[DE COMPLETAT ȘI VALIDAT]';
export function makeDraft(deal,type,admin={}){
 const agreed=getAccepted(deal);
 if(!agreed)throw new Error('Nu există o ofertă acceptată și validă în dosarul Connect.');
 if(!Object.hasOwn(types,type))throw new Error('Alege tipul colaborării.');
 const {title,roles,check}=types[type], t=agreed.terms;
 const version='v'+agreed.version, euro=new Intl.NumberFormat('ro-RO',{style:'currency',currency:'EUR'}).format(t.feeCents/100);
 const date=t.deadline?new Intl.DateTimeFormat('ro-RO',{dateStyle:'long',timeZone:'UTC'}).format(new Date(t.deadline+'T00:00:00Z')):null;
 const party=(k,i)=>[roles[i]+':',...Object.entries(fields).map(([field,label])=>label+': '+(text(admin?.[k]?.[field])||unknown))].join('\n');
 const unresolved=[...check,'Condiții de plată, facturare, TVA sau barter, dacă sunt aplicabile.','Durata acordului și data intrării în vigoare. Termenul de livrare nu stabilește automat durata contractului.','Confidențialitate și protecția datelor, dacă sunt necesare.','Răspundere, forță majoră, modificare, încetare și litigii.'];
 if(!t.rights)unresolved.push('Drepturi de utilizare: nespecificate în versiunea acceptată.');
 if(!t.exclusivity)unresolved.push('Exclusivitate: nespecificată în versiunea acceptată.');
 return {title, version, adminFields:fields, source:agreed, sections:[
 ['Art. 1. Părțile',party('a',0),party('b',1)],
 ['Art. 2. Obiectul colaborării',t.service],
 ['Art. 3. Livrabile și termen',t.deliverables,date?'Termen de livrare convenit: '+date+'.':'Termen de livrare: [NESPECIFICAT ÎN OFERTĂ].'],
 ['Art. 4. Condiții financiare','Valoarea din oferta acceptată: '+euro+'.','Scadențe, facturare și regim fiscal: '+unknown+'.'],
 ['Art. 5. Drepturi și exclusivitate','Drepturi: '+(t.rights||'[NESPECIFICATE ÎN OFERTĂ]'),'Exclusivitate: '+(t.exclusivity||'[NESPECIFICATĂ ÎN OFERTĂ]')],
 ['Art. 6. Puncte de clarificat înainte de semnare',...unresolved.map(v=>'• '+v)],
 ['Art. 7. Semnături',roles[0]+': _________________________',roles[1]+': _________________________'],
 ['Referință Connect','Proveniența termenilor: oferta '+version+' acceptată în conversație. Acceptarea ofertei în Connect nu reprezintă semnarea acestui document.']
 ],number:text(admin.number)||'[NR.]',issued:text(admin.issued)||'[DATA]'};
}
