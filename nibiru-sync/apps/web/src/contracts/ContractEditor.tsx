import { useLocale } from '../i18n/locale'
import { useState, type FormEvent } from 'react'
import { statusLabels, type Contract, type ContractData, type Evidence, type Obligation, type Rights } from './model'

function replace<T>(items: T[], index: number, item: T) {
  return items.map((value, position) => position === index ? item : value)
}

function remove<T>(items: T[], index: number) {
  return items.filter((_, position) => position !== index)
}

function TextField({ label, value, onChange, required = false, maxLength = 120 }: {
  label: string
  value: string | null
  onChange: (value: string) => void
  required?: boolean
  maxLength?: number
}) {
  return <label>{label}
    <input required={required} maxLength={maxLength} value={value ?? ''} onChange={event => onChange(event.target.value)} />
  </label>
}

function DateField({ label, value, required = false, onChange }: {
  label: string
  value: string | null
  required?: boolean
  onChange: (value: string) => void
}) {
  return <label>{label}
    <input type="date" required={required} value={value ?? ''} onChange={event => onChange(event.target.value)} />
  </label>
}

function QuantityField({ label, value, onChange }: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return <label>{label}
    <input type="number" required min="0.01" max="1000000" step="0.01" value={value} onChange={event => onChange(event.target.value)} />
  </label>
}

function EvidenceFields({ item, index, unit, onChange, onRemove }: {
  item: Evidence
  index: number
  unit: string
  onChange: (item: Evidence) => void
  onRemove: () => void
}) {
  const { t } = useLocale()
  return <fieldset className="nib-contract-group">
    <legend>{t('Dovadă', 'Evidence')} {index + 1}</legend>
    <TextField label={t('Descrierea dovezii', 'Evidence description')} required value={item.description} onChange={description => onChange({ ...item, description })} />
    <TextField label={t('Referință sau marcaj temporal', 'Reference or timestamp')} required maxLength={300} value={item.reference} onChange={reference => onChange({ ...item, reference })} />
    <QuantityField label={t('Cantitate dovedită', 'Verified quantity') + (unit ? ' (' + unit + ')' : '')} value={item.quantity} onChange={quantity => onChange({ ...item, quantity })} />
    <button className="nib-offer-secondary" type="button" onClick={onRemove}>{t('Elimină dovada', 'Remove evidence')} {index + 1}</button>
  </fieldset>
}

function ObligationFields({ item, index, onChange, onRemove }: {
  item: Obligation
  index: number
  onChange: (item: Obligation) => void
  onRemove: () => void
}) {
  const { t } = useLocale()
  return <fieldset className="nib-contract-group">
    <legend>{t('Obligație', 'Obligation')} {index + 1}</legend>
    <label>{t('Descrierea obligației', 'Obligation description')}
      <textarea required maxLength={1000} rows={2} value={item.description}
        onChange={event => onChange({ ...item, description: event.target.value })} />
    </label>
    <DateField label={t('Termenul obligației', 'Obligation due date')} value={item.dueDate} onChange={dueDate => onChange({ ...item, dueDate: dueDate || null })} />
    <div className="nib-contract-pair">
      <QuantityField label={t('Cantitate agreată', 'Agreed quantity')} value={item.quantity} onChange={quantity => onChange({ ...item, quantity })} />
      <TextField label={t('Unitate', 'Unit')} required maxLength={40} value={item.unit} onChange={unit => onChange({ ...item, unit })} />
    </div>
    {item.evidence.map((entry, position) =>
      <EvidenceFields key={position} item={entry} index={position} unit={item.unit}
        onChange={value => onChange({ ...item, evidence: replace(item.evidence, position, value) })}
        onRemove={() => onChange({ ...item, evidence: remove(item.evidence, position) })} />)}
    <div className="nib-offer-row nib-offer-actions">
      <button className="nib-offer-secondary" type="button" disabled={item.evidence.length >= 20}
        onClick={() => onChange({ ...item, evidence: [...item.evidence, { description: '', reference: '', quantity: '' }] })}>{t('Adaugă dovadă', 'Add evidence')}</button>
      <button className="nib-offer-secondary" type="button" onClick={onRemove}>{t('Elimină obligația', 'Remove obligation')} {index + 1}</button>
    </div>
  </fieldset>
}

function RightsFields({ item, index, onChange, onRemove }: {
  item: Rights
  index: number
  onChange: (item: Rights) => void
  onRemove: () => void
}) {
  const { t } = useLocale()
  return <fieldset className="nib-contract-group">
    <legend>{t('Drepturi', 'Usage rights')} {index + 1}</legend>
    <TextField label={t('Titular', 'Rights holder')} required value={item.holder} onChange={holder => onChange({ ...item, holder })} />
    <TextField label={t('Referința documentului', 'Document reference')} required maxLength={300} value={item.document} onChange={document => onChange({ ...item, document })} />
    <TextField label={t('Utilizări', 'Permitted uses')} required maxLength={300} value={item.uses} onChange={uses => onChange({ ...item, uses })} />
    <TextField label={t('Teritoriu', 'Territory')} required value={item.territory} onChange={territory => onChange({ ...item, territory })} />
    <div className="nib-contract-pair">
      <DateField label={t('Începutul perioadei', 'Start date')} required value={item.startDate} onChange={startDate => onChange({ ...item, startDate })} />
      <DateField label={t('Sfârșitul perioadei', 'End date')} required value={item.endDate} onChange={endDate => onChange({ ...item, endDate })} />
    </div>
    <button className="nib-offer-secondary" type="button" onClick={onRemove}>{t('Elimină drepturile', 'Remove rights')} {index + 1}</button>
  </fieldset>
}

export function ContractEditor({ contract, pending, onSave, onCancel }: {
  contract: Contract
  pending: boolean
  onSave: (data: ContractData) => void
  onCancel: () => void
}) {
  const { t, locale } = useLocale()
  const [data, setData] = useState<ContractData>(() => ({
    ...contract.data,
    obligations: contract.data.obligations.map(({ description, dueDate, quantity, unit, evidence }) =>
      ({ description, dueDate, quantity, unit, evidence })),
  }))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!pending) onSave({
      ...data,
      responsible: data.responsible?.trim() || null,
      agreementType: data.agreementType?.trim() || null,
    })
  }

  return <form className="nib-offer-form" onSubmit={submit}>
    <fieldset disabled={pending}>
      <legend>{t('Actualizează contractul', 'Update contract')}</legend>
      <div className="nib-contract-pair">
        <label>{t('Stare', 'Status')}
          <select value={data.status} onChange={event => setData({ ...data, status: event.target.value as ContractData['status'] })}>
            {Object.entries(statusLabels(locale)).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
        <TextField label={t('Responsabil', 'Assigned to')} value={data.responsible} onChange={responsible => setData({ ...data, responsible })} />
        <DateField label={t('Termen de revizuire', 'Review deadline')} value={data.dueDate} onChange={dueDate => setData({ ...data, dueDate: dueDate || null })} />
        <TextField label={t('Tip de acord propus', 'Proposed agreement type')} value={data.agreementType} onChange={agreementType => setData({ ...data, agreementType })} />
      </div>
      {data.obligations.map((item, index) => <ObligationFields key={index} item={item} index={index}
        onChange={value => setData({ ...data, obligations: replace(data.obligations, index, value) })}
        onRemove={() => setData({ ...data, obligations: remove(data.obligations, index) })} />)}
      <button type="button" className="nib-offer-secondary" disabled={data.obligations.length >= 20}
        onClick={() => setData({ ...data, obligations: [...data.obligations, { description: '', dueDate: null, quantity: '', unit: '', evidence: [] }] })}>{t('Adaugă obligație', 'Add obligation')}</button>
      {data.rights.map((item, index) => <RightsFields key={index} item={item} index={index}
        onChange={value => setData({ ...data, rights: replace(data.rights, index, value) })}
        onRemove={() => setData({ ...data, rights: remove(data.rights, index) })} />)}
      <button type="button" className="nib-offer-secondary" disabled={data.rights.length >= 20}
        onClick={() => setData({ ...data, rights: [...data.rights, { holder: '', document: '', uses: '', territory: '', startDate: '', endDate: '' }] })}>{t('Adaugă drepturi', 'Add usage rights')}</button>
      <div className="nib-offer-row nib-offer-actions">
        <button className="nib-offer-primary" type="submit">{pending ? t('Se salvează…', 'Saving…') : t('Salvează versiunea', 'Save version')}</button>
        <button className="nib-offer-secondary" type="button" onClick={onCancel}>{t('Renunță', 'Cancel')}</button>
      </div>
    </fieldset>
  </form>
}
