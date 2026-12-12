const projectAsset = (path: string) => import.meta.env.BASE_URL + path.replace(/^[/]+/, '')

export const portraits: Record<string, { url: string; credit: string; creditUrl: string; logo?: boolean }> = {
  'artist-killa-fonic': {
    url: projectAsset('/partner-portraits/artist-killa-fonic.jpg'),
    credit: 'Foto: Global Records · CC BY-SA 4.0',
    creditUrl: projectAsset('/partner-portraits/credits.html#artist-killa-fonic'),
  },
  'artist-delia': {
    url: projectAsset('/partner-portraits/artist-delia.jpg'),
    credit: 'Foto: Nuță Lucian · CC BY-SA 2.0',
    creditUrl: projectAsset('/partner-portraits/credits.html#artist-delia'),
  },
  'artist-inna': {
    url: projectAsset('/partner-portraits/artist-inna.jpg'),
    credit: 'Foto: Virgin Radio Romania · CC BY 3.0',
    creditUrl: projectAsset('/partner-portraits/credits.html#artist-inna'),
  },
  'artist-irina-rimes': {
    url: projectAsset('/partner-portraits/artist-irina-rimes.jpg'),
    credit: 'Foto: Nuță Lucian · CC BY-SA 2.0',
    creditUrl: projectAsset('/partner-portraits/credits.html#artist-irina-rimes'),
  },
  'brand-lidl-romania': {
    url: projectAsset('/partner-portraits/brand-lidl-romania.png'),
    credit: 'Siglă: Lidl România · sursă Wikimedia Commons',
    creditUrl: projectAsset('/partner-portraits/credits.html#brand-lidl-romania'),
    logo: true,
  },
  'brand-orange-romania': {
    url: projectAsset('/partner-portraits/brand-orange-romania.png'),
    credit: 'Siglă: Orange România · sursă Wikimedia Commons',
    creditUrl: projectAsset('/partner-portraits/credits.html#brand-orange-romania'),
    logo: true,
  },
  'brand-banca-transilvania': {
    url: projectAsset('/partner-portraits/brand-banca-transilvania.png'),
    credit: 'Siglă: Banca Transilvania · sursă Wikimedia Commons',
    creditUrl: projectAsset('/partner-portraits/credits.html#brand-banca-transilvania'),
    logo: true,
  },
  'brand-decathlon': {
    url: projectAsset('/partner-portraits/brand-decathlon.png'),
    credit: 'Siglă: Decathlon · sursă Wikimedia Commons',
    creditUrl: projectAsset('/partner-portraits/credits.html#brand-decathlon'),
    logo: true,
  },
  'brand-visa': {
    url: projectAsset('/partner-portraits/brand-visa.png'),
    credit: 'Siglă: Visa · sursă Wikimedia Commons',
    creditUrl: projectAsset('/partner-portraits/credits.html#brand-visa'),
    logo: true,
  },
  'brand-wizz-air': {
    url: projectAsset('/partner-portraits/brand-wizz-air.png'),
    credit: 'Siglă: Wizz Air · sursă Wikimedia Commons',
    creditUrl: projectAsset('/partner-portraits/credits.html#brand-wizz-air'),
    logo: true,
  },
  'artist-dj-project': {
    url: projectAsset('/partner-portraits/artist-dj-project.jpg'),
    credit: 'DJ Project în concert, 2010 · ataraxis · CC BY 2.0',
    creditUrl: projectAsset('/partner-portraits/credits.html#artist-dj-project'),
  },
  'brand-mega-image': {
    url: projectAsset('/partner-portraits/brand-mega-image.jpg'),
    credit: 'Mega Image · DimiTalen · CC0 1.0',
    creditUrl: projectAsset('/partner-portraits/credits.html#brand-mega-image'),
  },
  'brand-carrefour-romania': {
    url: projectAsset('/partner-portraits/brand-carrefour-romania.jpg'),
    credit: 'Carrefour România · GD137NB · CC BY 4.0',
    creditUrl: projectAsset('/partner-portraits/credits.html#brand-carrefour-romania'),
  },
  'brand-raiffeisen-bank-romania': {
    url: projectAsset('/partner-portraits/brand-raiffeisen-bank-romania.png'),
    credit: 'Raiffeisen Bank România · Raiffeisen Bank · domeniu public (siglă)',
    creditUrl: projectAsset('/partner-portraits/credits.html#brand-raiffeisen-bank-romania'),
    logo: true,
  },
  'artist-byron': {
    url: projectAsset('/partner-portraits/artist-byron.jpg'),
    credit: 'Arhivă 2010 · Foto: Moonshine26 at en.wikipedia · CC BY-SA 3.0',
    creditUrl: projectAsset('/partner-portraits/credits.html#artist-byron'),
  },
  'artist-smiley': {
    url: projectAsset('/partner-portraits/artist-smiley.jpg'),
    credit: 'Foto: CristinaHaHaHa · CC BY-SA 4.0',
    creditUrl: projectAsset('/partner-portraits/credits.html#artist-smiley'),
  },
  'artist-nicoleta-matei': {
    url: projectAsset('/partner-portraits/artist-nicoleta-matei.png'),
    credit: 'Foto: Cezar Popescu · CC BY-SA 4.0',
    creditUrl: projectAsset('/partner-portraits/credits.html#artist-nicoleta-matei'),
  },
  'artist-miss-platnum': {
    url: projectAsset('/partner-portraits/artist-miss-platnum.jpg'),
    credit: 'Foto: Fjludo · CC BY 2.0',
    creditUrl: projectAsset('/partner-portraits/credits.html#artist-miss-platnum'),
  },
  'artist-exploit': {
    url: projectAsset('/partner-portraits/artist-exploit.jpg'),
    credit: 'Foto: Exploit · CC BY-SA 4.0',
    creditUrl: projectAsset('/partner-portraits/credits.html#artist-exploit'),
  },
  'artist-olivia-addams': {
    url: projectAsset('/partner-portraits/artist-olivia-addams.jpg'),
    credit: 'Foto: Global Records, LLC · CC BY-SA 4.0',
    creditUrl: projectAsset('/partner-portraits/credits.html#artist-olivia-addams'),
  },
  'brand-digi': {
    url: projectAsset('/partner-portraits/brand-digi.png'),
    credit: 'Siglă: Digi Communications N.V. · Wikimedia Commons',
    creditUrl: projectAsset('/partner-portraits/credits.html#brand-digi'),
    logo: true,
  },
  'brand-vodafone-romania': {
    url: projectAsset('/partner-portraits/brand-vodafone-romania.png'),
    credit: 'Siglă: Vodafone Group · Wikimedia Commons',
    creditUrl: projectAsset('/partner-portraits/credits.html#brand-vodafone-romania'),
    logo: true,
  },
  'brand-focus-sat': {
    url: projectAsset('/partner-portraits/brand-focus-sat.png'),
    credit: 'Siglă: M7 Group · Wikimedia Commons',
    creditUrl: projectAsset('/partner-portraits/credits.html#brand-focus-sat'),
    logo: true,
  },
}
