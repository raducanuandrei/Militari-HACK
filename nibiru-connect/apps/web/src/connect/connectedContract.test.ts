import { describe, expect, it } from 'vitest'
import { acceptedContract } from './connectedContract'
import { makeDraft, types } from './contractDraft.mjs'
import type { ContractKind } from './contractDraft.mjs'
import type { DealState } from './memberDeals'

const v1 = {version:1,mine:false,sentAt:'2026-12-13T00:00:00Z',terms:{
  feeCents:230000, service:'Old service', deliverables:'Old draft', deadline:'2027-05-01',rights:'',exclusivity:'',
}}
const v2 = {...v1,version:2,terms:{...v1.terms,feeCents:180050,service:'Prestația confirmată',deliverables:'Un Reel și trei Story-uri'}}
const state:DealState = {viewer:'a',threadId:'connect-A',dossierId:'dossier-A',acceptedVersion:2,versions:[v1,v2]}

describe('accepted Connect drafts', () => {
  it('only uses the unique accepted snapshot, not an offer for another member/thread or a pending version', () => {
    expect(acceptedContract({...state,acceptedVersion:null},'a','connect-A')).toBeNull()
    expect(acceptedContract({...state,dossierId:null},'a','connect-A')).toBeNull()
    expect(acceptedContract({...state,versions:[v1,v2,v2]},'a','connect-A')).toBeNull()
    expect(acceptedContract(state,'b','connect-A')).toBeNull()
    expect(acceptedContract(state,'a','connect-B')).toBeNull()
    expect(acceptedContract({...state,versions:[v1]},'a','connect-A')).toBeNull()
    expect(acceptedContract(state,'a','connect-A')?.versions).toEqual([{version:2,terms:v2.terms}])
  })
  it.each(Object.keys(types) as ContractKind[])('makes the %s draft without inventing rights, clauses or identity',kind => {
    const input=acceptedContract(state,'a','connect-A')!
    const draft=makeDraft(input,kind,{number:'TEST-42'})
    expect(draft.title).toBe(types[kind].title)
    expect(draft.version).toBe('v2')
    const body=JSON.stringify(draft)
    expect(body).toContain('Un Reel și trei Story-uri')
    expect(body).toContain('[NESPECIFICATE ÎN OFERTĂ]')
    expect(body).toContain('[DE COMPLETAT ȘI VALIDAT]')
    expect(body).not.toContain('Old draft')
  })
})

it('includes role-specific checklist points only in the pending clarification section', () => {
  const input = acceptedContract(state, 'a', 'connect-A')!
  const brands = makeDraft(input, 'brand-brand')
  const creator = makeDraft(input, 'brand-creator')
  expect(brands.sections[1]).toEqual(creator.sections[1])
  expect(brands.sections[2]).toEqual(creator.sections[2])
  expect(brands.sections[3]).toEqual(creator.sections[3])
  expect(brands.sections[5].join(' ')).toContain('Contribuția fiecărui brand')
  expect(creator.sections[5].join(' ')).toContain('dovezile de publicare')
  expect(brands.sections[0][1]).toContain('Brand A:')
  expect(brands.sections[0][2]).toContain('Brand B:')
})
