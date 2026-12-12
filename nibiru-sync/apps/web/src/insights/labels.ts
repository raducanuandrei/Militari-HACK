export const labels = {
  ro: {
    title: 'Campanii și clasamente', preview: 'Preview · Date fictive',
    load: 'Încarcă exemplul', clear: 'Șterge selecția',
    error: 'Exemplul nu s-a încărcat. Încearcă din nou.',
    empty: 'Date insuficiente', invalid: 'Alege o perioadă validă. Data de început nu poate depăși data finală.',
    campaign: 'Campanie', metric: 'Indicator', definition: 'Definiție', from: 'De la', to: 'Până la',
    deliveries: 'Livrabile dovedite', orders: 'Conversii atribuite', code: 'Cod', utm: 'UTM',
    deliveryUnit: 'livrabile', orderUnit: 'comenzi', delivery: 'livrabil', order: 'comandă', unit: 'Unitate', paid: 'Plăți documentate',
    rank: 'Loc', partner: 'Partener', value: 'Valoare', source: 'Sursă', updated: 'Actualizat',
    details: 'Dovezi', download: 'Exportă CSV', out: 'În afara clasamentului',
    counted: 'Numărăm o singură dată fiecare livrabil verificat din formatul ales, pe baza dovezii.',
    attributed: 'Numărăm o singură dată fiecare comandă atribuită prin metoda aleasă. Nu măsurăm creșterea incrementală.',
    dates: 'Intervalul include ambele zile (UTC). Plățile includ doar costurile achitate, indiferent de indicator.',
    org: 'Organizație', mode: 'Mediu', live: 'Date din module', expenses: 'Documente de plată',
    reset: 'Toată perioada', refresh: 'Citește datele campaniilor', loading: 'Se citesc datele…', ranking: 'Clasament',
    unavailable: 'Nu am putut citi datele din module. Încearcă din nou.', connected: 'Finanțe și obligații',
  },
  en: {
    title: 'Campaigns and rankings', preview: 'Preview · Fictional data',
    load: 'Load example', clear: 'Clear selection',
    error: 'Could not load the example. Try again.',
    empty: 'Insufficient data', invalid: 'Choose a valid period. The start date cannot be after the end date.',
    campaign: 'Campaign', metric: 'Metric', definition: 'Definition', from: 'From', to: 'To',
    deliveries: 'Proven deliverables', orders: 'Attributed conversions', code: 'Code', utm: 'UTM',
    deliveryUnit: 'deliverables', orderUnit: 'orders', delivery: 'deliverable', order: 'order', unit: 'Unit', paid: 'Documented payments',
    rank: 'Rank', partner: 'Partner', value: 'Value', source: 'Source', updated: 'Updated',
    details: 'Evidence', download: 'Export CSV', out: 'Outside the ranking',
    counted: 'Each verified deliverable in the selected format counts once, based on its evidence.',
    attributed: 'Each order attributed via the selected method counts once. This does not measure incremental lift.',
    dates: 'Both days are included (UTC). Payments include paid costs only, regardless of the metric.',
    org: 'Organization', mode: 'Mode', live: 'Module data', expenses: 'Payment records',
    reset: 'Full period', refresh: 'Read campaign data', loading: 'Reading data…', ranking: 'Ranking',
    unavailable: 'Could not read the data from the modules. Try again.', connected: 'Finance and obligations',
  },
}
export type Language = keyof typeof labels

// Owner review is a one-off declaration, not provider settlement or a legal conclusion.
export function reportLabels(lang: Language, mode: string) {
  const l = labels[lang]
  if (mode !== 'owner') return l
  return { ...l, ...(lang === 'ro' ? {
    live: 'Raport privat · Selecție și verificare manuală',
    deliveries: 'Livrabile confirmate de tine', paid: 'Plăți înregistrate manual',
    counted: 'Numărăm fiecare livrabil confirmat de tine o singură dată. Nu însumăm dovezile.',
    dates: 'Interval inclusiv. Doar ieșiri declarate de tine, nu plăți validate de bancă.',
  } : {
    live: 'Private report · Manual selection and review',
    deliveries: 'Deliverables you confirmed', paid: 'Manually recorded payments',
    counted: 'Each item you confirmed counts once. Evidence quantities are never added together.',
    dates: 'Inclusive dates. Only outgoing payments you recorded, not bank-verified payments.',
  }) }
}
