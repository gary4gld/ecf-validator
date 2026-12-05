import { describe, it, expect, vi } from 'vitest'

import {
  checkRNCRegistry,
  type RNCApiResponse,
} from '@/lib/validators/registry-checks'
import { buildValidationResult } from '@/lib/validate-result'
import type { ParsedXml, ValidationIssue } from '@/lib/types'

// Two checksum-valid RNCs (9-digit mod-11) so checkSingleRNC proceeds to the
// fetcher instead of skipping on a bad checksum.
const RNC_EMISOR = '131880681'
const RNC_COMPRADOR = '132746767'
const RAW = `<ECF><Encabezado><Emisor><RNCEmisor>${RNC_EMISOR}</RNCEmisor></Emisor><Comprador><RNCComprador>${RNC_COMPRADOR}</RNCComprador></Comprador></Encabezado></ECF>`

const activeRecord = (name: string): RNCApiResponse => ({
  error: false,
  codigo_http: 200,
  mensaje: 'OK',
  estado: 'ACTIVO',
  facturador_electronico: 'SI',
  nombre_razon_social: name,
  actividad_economica: '', // keep empty so no advisory business-context hint fires
})

function stubParsed(overrides: Partial<ParsedXml> = {}): ParsedXml {
  return { raw: '', beautified: '', lines: [], invoiceType: 'E-31', hasSignature: false, issues: [], ...overrides }
}

describe('checkRNCRegistry fetcher injection', () => {
  it('uses the injected fetcher (no network) and stays silent when both RNCs are ACTIVO', async () => {
    const fetcher = vi.fn(async (rnc: string, timeoutMs: number): Promise<RNCApiResponse | null> => {
      void timeoutMs
      return activeRecord(`Org ${rnc}`)
    })

    const issues = await checkRNCRegistry(RAW, 'E-31', 4000, fetcher)

    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(fetcher).toHaveBeenCalledWith(RNC_EMISOR, 4000)
    expect(fetcher).toHaveBeenCalledWith(RNC_COMPRADOR, 4000)
    expect(issues).toHaveLength(0)
  })

  it('degrades gracefully to non-blocking notes when the registry is unreachable', async () => {
    const fetcher = vi.fn(async (): Promise<RNCApiResponse | null> => null)

    const issues = await checkRNCRegistry(RAW, 'E-31', 4000, fetcher)

    expect(issues.length).toBeGreaterThan(0)
    expect(issues.every((i) => i.severity === 'blue')).toBe(true)
    expect(issues.some((i) => /no se pudo verificar/i.test(i.message))).toBe(true)
  })

  it('flags an RNC the registry does not recognize as an error', async () => {
    const fetcher = vi.fn(async (): Promise<RNCApiResponse | null> => ({
      error: true,
      codigo_http: 404,
      mensaje: 'No encontrado',
    }))

    const issues = await checkRNCRegistry(RAW, 'E-31', 4000, fetcher)

    expect(issues.some((i) => i.severity === 'red' && /no está registrado/i.test(i.message))).toBe(true)
  })
})

describe('buildValidationResult registry metadata', () => {
  it('defaults to a skipped registry', () => {
    const res = buildValidationResult(stubParsed(), [])
    expect(res.registry).toEqual({ requested: false, status: 'skipped' })
  })

  it('carries the registry status and folds registry findings into counts/valid', () => {
    const registryIssues: ValidationIssue[] = [
      { id: 'r1', severity: 'red', field: 'RNCEmisor', line: null, message: 'no está registrado' },
    ]
    const res = buildValidationResult(stubParsed(), registryIssues, { requested: true, status: 'ok' })

    expect(res.registry).toEqual({ requested: true, status: 'ok' })
    expect(res.counts.error).toBe(1)
    expect(res.valid).toBe(false)
  })

  it('an unavailable registry adds only non-blocking info, leaving valid intact', () => {
    const registryIssues: ValidationIssue[] = [
      { id: 'r1', severity: 'blue', field: 'RNCEmisor', line: null, message: 'No se pudo verificar' },
    ]
    const res = buildValidationResult(stubParsed(), registryIssues, { requested: true, status: 'unavailable' })

    expect(res.registry.status).toBe('unavailable')
    expect(res.counts.info).toBe(1)
    expect(res.valid).toBe(true)
  })
})
