import { categories, type Precedent } from './model'

const music = categories[0][0]
const culture = categories[4][0]

export const festivals: (Precedent & { city: string; cityKeys: string[]; industries: string[] })[] = [
  {
    id: 'electric-castle', name: 'Electric Castle', role: 'festival', city: 'Bonțida',
    cityKeys: ['bontida', 'cluj', 'cluj-napoca', 'cluj napoca'],
    industries: [music, culture], category: ['Festival de muzică și arte', 'Music and arts festival'],
    why: ['Arhiva organizatorului documentează programele edițiilor din Bonțida, la Castelul Bánffy.',
      'The organiser’s archive documents past programmes at Bánffy Castle in Bonțida.'],
    check: ['Întreabă organizatorul cum primește propunerile pentru lineup sau parteneriate.',
      'Ask the organiser how it accepts lineup or partnership proposals.'],
    source: 'https://electriccastle.ro/previous-editions',
  },
  {
    id: 'jazz-in-the-park', name: 'Jazz in the Park', role: 'festival', city: 'Cluj-Napoca',
    cityKeys: ['cluj', 'cluj-napoca', 'cluj napoca'],
    industries: [music, culture], category: ['Jazz și muzică live', 'Jazz and live music'],
    why: ['Site-ul organizatorului documentează festivalul și programele din Cluj-Napoca.',
      'The organiser’s website documents the festival and programmes in Cluj-Napoca.'],
    check: ['Verifică separat calendarul și condițiile de participare pentru ediția care te interesează.',
      'Check the schedule and application terms for the edition you are interested in.'],
    source: 'https://jazzinthepark.ro/',
  },
  {
    id: 'artmania', name: 'ARTmania', role: 'festival', city: 'Sibiu',
    cityKeys: ['sibiu'],
    industries: [music, culture], category: ['Rock și arte', 'Rock and arts'],
    why: ['Organizatorul documentează concertele din Piața Mare și lineupul ediției din Sibiu.',
      'The organiser documents concerts in the Large Square and the lineup of the Sibiu edition.'],
    check: ['Verifică formatul programului și întreabă despre următoarea selecție sau propunere de parteneriat.',
      'Check the programme format and ask about the next selection or partnership round.'],
    source: 'https://artmaniafestival.ro/',
  },
]
