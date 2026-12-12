import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'API — ECF XML Validator',
  description:
    'HTTP API for the Dominican Republic DGII e-CF XML validator: POST an e-CF and get the same findings the UI produces, as JSON.',
}

// Static documentation page for the public validation API. Served at /api.
// Server component — no client JS. Styling mirrors the validator's dark theme
// (tokens from globals.css); muted text uses gray-400 to meet AA contrast.

const card = {
  background: 'var(--bg-surface)',
  border: '1px solid var(--border)',
}
const raised = {
  background: 'var(--bg-raised)',
  border: '1px solid var(--border)',
}
const mono = { fontFamily: 'var(--font-mono), ui-monospace, monospace' }

function Code({ children, label }: { children: string; label?: string }) {
  return (
    <pre
      tabIndex={0}
      role="region"
      aria-label={label ?? 'code sample'}
      className="overflow-x-auto rounded-lg p-4 text-[13px] leading-relaxed text-gray-200"
      style={{ ...raised, ...mono }}
    >
      <code>{children}</code>
    </pre>
  )
}

const SEVERITIES: { label: string; color: string; meaning: string }[] = [
  { label: 'error', color: '#f87171', meaning: 'Would be rejected by DGII.' },
  { label: 'discrepancy', color: '#fb923c', meaning: "Amounts or totals that don't add up." },
  { label: 'warning', color: '#fde047', meaning: 'Possible issue worth reviewing.' },
  { label: 'info', color: '#93c5fd', meaning: 'Informational (e.g. pre-signature document).' },
  { label: 'advisory', color: '#cbd5e1', meaning: 'Non-blocking consideration.' },
]

const STATUS: { code: string; when: string }[] = [
  { code: '200', when: 'XML processed. Findings are in the body — an invoice WITH errors is still 200.' },
  { code: '400', when: 'Malformed XML, empty body, or a forbidden DOCTYPE/ENTITY.' },
  { code: '405', when: 'Method other than POST/OPTIONS (Allow header returned).' },
  { code: '413', when: 'Body over the size cap (2 MB).' },
  { code: '415', when: 'Content-Type is not application/xml or text/xml.' },
  { code: '429', when: 'Rate limited (Retry-After and X-RateLimit-* headers returned).' },
  { code: '500', when: 'Unexpected failure.' },
]

const ERRORS: string[] = [
  'unsupported_media_type',
  'payload_too_large',
  'malformed_xml',
  'empty_body',
  'doctype_forbidden',
  'method_not_allowed',
  'rate_limited',
  'internal_error',
]

const RESPONSE_EXAMPLE = `{
  "schemaVersion": "1.0",
  "valid": false,
  "invoiceType": "E-31",
  "hasSignature": true,
  "registry": { "requested": false, "status": "skipped" },
  "counts": {
    "error": 1,
    "discrepancy": 0,
    "warning": 2,
    "info": 0,
    "advisory": 1
  },
  "findings": [
    {
      "severity": "error",
      "field": "MontoTotal",
      "line": 42,
      "message": "MontoTotal no coincide con la suma de las líneas..."
    },
    {
      "severity": "warning",
      "field": "FechaVencimientoSecuencia",
      "line": 18,
      "message": "La secuencia vence pronto..."
    },
    {
      "severity": "advisory",
      "field": "RNCEmisor",
      "line": 6,
      "message": "Actividad económica registrada: ..."
    }
  ]
}`

const CURL_BASIC = `curl -X POST https://ecf-validator.garydelacruz.dev/api/v1/validate \\
  -H "Content-Type: application/xml" \\
  --data-binary @invoice.xml`

const CURL_REGISTRY = `curl -X POST "https://ecf-validator.garydelacruz.dev/api/v1/validate?registry=1" \\
  -H "Content-Type: application/xml" \\
  --data-binary @invoice.xml`

const JS_EXAMPLE = `const xml = await fs.readFile("invoice.xml", "utf8");

const res = await fetch(
  "https://ecf-validator.garydelacruz.dev/api/v1/validate",
  {
    method: "POST",
    headers: { "Content-Type": "application/xml" },
    body: xml,
  },
);

const result = await res.json();
if (result.valid) {
  console.log("No blocking issues found.");
} else {
  for (const f of result.findings) {
    console.log(\`[\${f.severity}] \${f.field}: \${f.message}\`);
  }
}`

const ERROR_EXAMPLE = `{
  "error": "rate_limited",
  "message": "Rate limit exceeded. Try again in 42s.",
  "retryAfterSeconds": 42
}`

function H({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="text-lg font-semibold text-white mt-12 mb-3">
      {children}
    </h2>
  )
}

export default function ApiDocsPage() {
  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-base)' }}>
      {/* Header */}
      <header
        className="flex items-center justify-between px-6 py-4"
        style={{ borderBottom: '1px solid var(--border)' }}
      >
        <Link href="/" className="text-sm text-gray-300 hover:text-white transition-colors">
          ← ECF XML Validator
        </Link>
        <span className="text-[11px] text-gray-400 tracking-wide" style={mono}>
          API v1
        </span>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-white mb-2">Validation API</h1>
        <p className="text-gray-400 leading-relaxed">
          Validate Dominican Republic DGII e-CF invoice XML programmatically. The API runs the
          same checks as the web tool and returns the findings as JSON. It&rsquo;s free to use;
          validation runs on the server and no invoice data is stored.
        </p>

        <H id="endpoint">Endpoint</H>
        <Code label="endpoint">{'POST /api/v1/validate'}</Code>
        <p className="text-gray-400 leading-relaxed mt-3">
          Send the raw e-CF XML as the request body with{' '}
          <code style={mono} className="text-gray-200">
            Content-Type: application/xml
          </code>{' '}
          (or <code style={mono} className="text-gray-200">text/xml</code>). The endpoint is
          CORS-enabled for any origin.
        </p>

        <H id="registry">Registry lookup (optional)</H>
        <p className="text-gray-400 leading-relaxed">
          By default the call is deterministic and offline. Add{' '}
          <code style={mono} className="text-gray-200">?registry=1</code> to also check the emisor
          and comprador RNCs against the DGII registry. That reaches an external service, so it has
          its own timeout and degrades gracefully: if the registry can&rsquo;t be reached, you still
          get the structural findings plus a non-blocking note, and{' '}
          <code style={mono} className="text-gray-200">registry.status</code> reports{' '}
          <code style={mono} className="text-gray-200">unavailable</code>. Without the flag,{' '}
          <code style={mono} className="text-gray-200">registry.status</code> is{' '}
          <code style={mono} className="text-gray-200">skipped</code>.
        </p>

        <H id="response">Response</H>
        <p className="text-gray-400 leading-relaxed mb-3">
          Always <code style={mono} className="text-gray-200">application/json</code>. The shape is
          stable for v1 — fields may be added, never renamed or removed.
        </p>
        <Code label="example response">{RESPONSE_EXAMPLE}</Code>
        <p className="text-gray-400 leading-relaxed mt-3">
          <code style={mono} className="text-gray-200">valid</code> is{' '}
          <code style={mono} className="text-gray-200">true</code> when there are no{' '}
          <span style={{ color: '#f87171' }}>error</span>- or{' '}
          <span style={{ color: '#fb923c' }}>discrepancy</span>-level findings. It&rsquo;s a
          structural pre-check — not a guarantee that DGII will accept the document.
        </p>

        <H id="severities">Severities</H>
        <div className="rounded-lg overflow-hidden" style={card}>
          {SEVERITIES.map((s, i) => (
            <div
              key={s.label}
              className="flex items-baseline gap-3 px-4 py-3"
              style={i > 0 ? { borderTop: '1px solid var(--border)' } : undefined}
            >
              <span
                className="text-[13px] font-medium shrink-0 w-28"
                style={{ ...mono, color: s.color }}
              >
                {s.label}
              </span>
              <span className="text-sm text-gray-400">{s.meaning}</span>
            </div>
          ))}
        </div>

        <H id="status">Status codes</H>
        <div className="rounded-lg overflow-hidden" style={card}>
          {STATUS.map((s, i) => (
            <div
              key={s.code}
              className="flex items-baseline gap-3 px-4 py-3"
              style={i > 0 ? { borderTop: '1px solid var(--border)' } : undefined}
            >
              <span className="text-[13px] font-medium text-white shrink-0 w-12" style={mono}>
                {s.code}
              </span>
              <span className="text-sm text-gray-400">{s.when}</span>
            </div>
          ))}
        </div>

        <H id="errors">Error responses</H>
        <p className="text-gray-400 leading-relaxed mb-3">
          Every non-2xx response is JSON with a machine-readable{' '}
          <code style={mono} className="text-gray-200">error</code> code and a human{' '}
          <code style={mono} className="text-gray-200">message</code>. A{' '}
          <code style={mono} className="text-gray-200">429</code> adds{' '}
          <code style={mono} className="text-gray-200">retryAfterSeconds</code>.
        </p>
        <Code label="example error">{ERROR_EXAMPLE}</Code>
        <p className="text-gray-400 leading-relaxed mt-3 text-sm">
          Error codes:{' '}
          {ERRORS.map((e, i) => (
            <span key={e}>
              <code style={mono} className="text-gray-300">
                {e}
              </code>
              {i < ERRORS.length - 1 ? ', ' : '.'}
            </span>
          ))}
        </p>

        <H id="limits">Rate limits</H>
        <p className="text-gray-400 leading-relaxed">
          Up to roughly 30 requests per minute per IP. When exceeded you get a{' '}
          <code style={mono} className="text-gray-200">429</code> with{' '}
          <code style={mono} className="text-gray-200">Retry-After</code> and{' '}
          <code style={mono} className="text-gray-200">X-RateLimit-Remaining</code> headers. Back off
          until the window resets.
        </p>

        <H id="privacy">Privacy</H>
        <p className="text-gray-400 leading-relaxed">
          Invoice XML is validated in memory and discarded — it is never persisted, and request logs
          record only metadata (status, size, detected type), never the document or its RNCs. With{' '}
          <code style={mono} className="text-gray-200">?registry=1</code>, only the RNC numbers are
          sent to the DGII registry service to check their status.
        </p>

        <H id="examples">Examples</H>
        <p className="text-sm text-gray-400 mb-2">Basic validation:</p>
        <Code label="curl example">{CURL_BASIC}</Code>
        <p className="text-sm text-gray-400 mb-2 mt-5">With the registry lookup:</p>
        <Code label="curl example with registry">{CURL_REGISTRY}</Code>
        <p className="text-sm text-gray-400 mb-2 mt-5">JavaScript (fetch):</p>
        <Code label="javascript example">{JS_EXAMPLE}</Code>

        <p className="text-gray-400 leading-relaxed mt-12 text-sm">
          Questions or issues?{' '}
          <a
            href="https://github.com/gary4gld/ecf-validator"
            target="_blank"
            rel="noopener noreferrer"
            className="text-gray-300 hover:text-white underline underline-offset-2"
          >
            Open the repository
          </a>
          .
        </p>
      </main>

      <footer
        className="px-6 py-4 text-xs text-gray-400 flex items-center justify-between flex-wrap gap-2"
        style={{ borderTop: '1px solid var(--border)' }}
      >
        <span>ECF XML Validator — Gary De la Cruz</span>
        <Link href="/" className="hover:text-gray-200 transition-colors">
          Free to use
        </Link>
      </footer>
    </div>
  )
}
