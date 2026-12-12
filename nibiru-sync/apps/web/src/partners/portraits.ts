import { projectAsset } from './previewMode'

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
}
