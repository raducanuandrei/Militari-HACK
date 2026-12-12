import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { LocaleProvider } from '../i18n/locale'
import { ContractEditor } from './ContractEditor'
import { ContractPanel } from './ContractPanel'
import { ContractError, errorMessage, type Contract } from './model'

const contract: Contract = {
  id: 'contract', opportunityId: 'private-id', version: 1, savedAt: '2026-12-10', legalReview: 'pending',
  offerVersion: {
    id: 'version', number: 1, createdAt: '2026-12-09', interestConfirmedAt: '2026-12-10',
    terms: { title: 'Seară', partnerName: 'Grup', cashAmount: null, activation: 'Atelier', deliverables: 'Afiș' },
  },
  data: {
    status: 'in_review', responsible: 'Ștefan', dueDate: '2027-01-15', agreementType: 'Servicii',
    obligations: [{
      description: 'Filmări', quantity: '15', unit: 'min', dueDate: null, verified: '10', unverified: '5',
      evidence: [{ reference: '00:20', description: 'Primul clip', quantity: '10' }],
    }],
    rights: [{ holder: 'Echipă', document: 'Anexă', uses: 'Digital', territory: 'România', startDate: '2027-01-01', endDate: '2027-02-01' }],
  },
}

it.each(['en', 'ro'] as const)('translates contract controls but not status values or recorded evidence (%s)', locale => {
  const html = renderToStaticMarkup(<LocaleProvider initialLocale={locale}>
    <ContractPanel opportunityId="private-id" ownerToken="private-token" canRequest />
    <ContractEditor contract={contract} pending={false} onSave={() => {}} onCancel={() => {}} />
  </LocaleProvider>)
  const en = ['Checking contract file', 'Update contract', 'Under review', 'Verified quantity', 'Rights holder', 'Save version']
  const ro = ['Se verifică dosarul de contract', 'Actualizează contractul', 'În revizuire', 'Cantitate dovedită', 'Titular', 'Salvează versiunea']
  for (const text of locale === 'en' ? en : ro) expect(html).toContain(text)
  for (const text of locale === 'en' ? ro : en) expect(html).not.toContain(text)
  for (const value of ['value="in_review"', 'Ștefan', '2027-01-15', 'Servicii', 'Filmări', 'Primul clip', '00:20', 'Anexă', 'România']) {
    expect(html).toContain(value)
  }
  expect(html).not.toMatch(/private-token|private-id/)
})

it('preserves local error codes when switching locales without surfacing raw server messages', () => {
  for (const status of [401, 403, 409, 413, 422, 500]) {
    const error = new ContractError(status)
    expect(errorMessage(error, 'en')).not.toBe(errorMessage(error, 'ro'))
    expect(error.status).toBe(status)
  }
  expect(errorMessage(new Error('private data'), 'en')).toBe('Connection failed. Try again.')
})
