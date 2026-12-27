import { getCertificateTheme } from '../lib/certificates';

function cornerStyles(theme) {
  const base = { position: 'absolute', width: '2em', height: '2em', pointerEvents: 'none' };
  const line = `0.28em solid ${theme.accent}`;
  return [
    { ...base, top: '1.16em', left: '1.16em', borderTop: line, borderLeft: line },
    { ...base, top: '1.16em', right: '1.16em', borderTop: line, borderRight: line },
    { ...base, bottom: '1.16em', left: '1.16em', borderBottom: line, borderLeft: line },
    { ...base, bottom: '1.16em', right: '1.16em', borderBottom: line, borderRight: line },
  ];
}

function diamondStyles(theme) {
  const base = {
    position: 'absolute',
    width: '0.62em',
    height: '0.62em',
    background: theme.accent,
    transform: 'rotate(45deg)',
    pointerEvents: 'none',
  };
  return [
    { ...base, top: '1.28em', left: '1.28em' },
    { ...base, top: '1.28em', right: '1.28em' },
    { ...base, bottom: '1.28em', left: '1.28em' },
    { ...base, bottom: '1.28em', right: '1.28em' },
  ];
}

/**
 * A print-quality certificate design made from HTML + CSS, sized with a
 * single em-based scale so it renders identically in the preview and at exact
 * A4 / A3 dimensions in the print dialog.
 */
export default function CertificateArtwork({
  certificate,
  orientation = 'landscape',
  unit,
  colorMode = 'color',
}) {
  const cert = certificate || {};
  const theme = getCertificateTheme(cert.theme);
  const portrait = orientation === 'portrait';
  const serif = 'Georgia, "Times New Roman", serif';
  const sans = '"Plus Jakarta Sans Variable", "Plus Jakarta Sans", sans-serif';

  const organization = (cert.organization || 'Your Organisation').trim();
  const title = (cert.title || 'Certificate Title').trim();
  const subtitle =
    (cert.subtitle || 'This certificate is proudly presented to').trim();
  const recipient = (cert.recipient || 'Recipient Name').trim();
  const description = (cert.description || '').trim();
  const date = (cert.date || '').trim();
  const signatory = (cert.signatory || 'Authorised Signatory').trim();
  const signatoryTitle = (cert.signatoryTitle || '').trim();
  const certNo = (cert.certificateNo || '').trim();
  const titleFont = theme.titleSerif ? serif : sans;

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        containerType: 'inline-size',
        overflow: 'hidden',
        background: theme.bg,
      }}
    >
      <div
        className="cert-art"
        style={{
          position: 'absolute',
          inset: 0,
          overflow: 'hidden',
          backgroundColor: theme.bg,
          color: theme.ink,
          fontFamily: sans,
          fontSize: unit || (portrait ? '1.74cqw' : '1.62cqw'),
          lineHeight: 1.35,
          filter: colorMode === 'bw' ? 'grayscale(1)' : 'none',
          printColorAdjust: 'exact',
          WebkitPrintColorAdjust: 'exact',
        }}
      >
        {/* Soft decorative background shapes */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: '-6em',
            right: '-6em',
            width: '20em',
            height: '20em',
            borderRadius: '999px',
            background: theme.panel,
            opacity: 0.85,
          }}
        />
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            bottom: '-8em',
            left: '-7em',
            width: '22em',
            height: '22em',
            borderRadius: '999px',
            border: `0.07em solid ${theme.border}`,
            opacity: 0.35,
          }}
        />
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: '16em',
            height: '16em',
            marginLeft: '-8em',
            marginTop: '-8em',
            borderRadius: '999px',
            border: `0.09em solid ${theme.border}`,
            boxShadow: `0 0 0 0.42em ${theme.bg}, 0 0 0 0.48em ${theme.border}`,
            opacity: 0.065,
          }}
        />

        {/* Double border frame */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: '0.92em',
            border: `0.17em solid ${theme.border}`,
            borderRadius: theme.style === 'modern' ? '0.35em' : '0.12em',
          }}
        />
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: '1.32em',
            border: `0.045em solid ${theme.accent}`,
            borderRadius: theme.style === 'modern' ? '0.22em' : '0.05em',
            opacity: 0.9,
          }}
        />

        {cornerStyles(theme).map((style, index) => (
          <span key={`corner-${index}`} aria-hidden="true" style={style} />
        ))}
        {theme.style === 'ornate' &&
          diamondStyles(theme).map((style, index) => (
            <span key={`diamond-${index}`} aria-hidden="true" style={style} />
          ))}

        {/* Main content */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            padding: portrait ? '2.75em 3.4em 2.1em' : '2.35em 5.6em 1.9em',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.6em',
              maxWidth: '92%',
              marginTop: '0.2em',
            }}
          >
            <span
              aria-hidden="true"
              style={{ width: '2.3em', height: '0.06em', background: theme.accent, flexShrink: 0 }}
            />
            <span
              style={{
                fontSize: '0.76em',
                fontWeight: 800,
                letterSpacing: '0.24em',
                textTransform: 'uppercase',
                color: theme.accentDark,
                lineHeight: 1.4,
              }}
            >
              {organization}
            </span>
            <span
              aria-hidden="true"
              style={{ width: '2.3em', height: '0.06em', background: theme.accent, flexShrink: 0 }}
            />
          </div>

          <div
            aria-hidden="true"
            style={{
              width: '3.4em',
              height: '0.15em',
              borderRadius: '999px',
              background: theme.accent,
              marginTop: '0.62em',
              flexShrink: 0,
            }}
          />

          <h1
            style={{
              margin: 0,
              marginTop: portrait ? '0.4em' : '0.34em',
              maxWidth: '94%',
              fontFamily: titleFont,
              fontSize: portrait ? '2.22em' : '2.72em',
              fontWeight: theme.titleSerif ? 700 : 800,
              lineHeight: 1.08,
              letterSpacing: theme.titleSerif ? '0.01em' : '-0.025em',
              color: theme.ink,
              textWrap: 'balance',
            }}
          >
            {title}
          </h1>

          <p
            style={{
              margin: 0,
              marginTop: '0.62em',
              fontSize: '0.92em',
              fontWeight: 500,
              color: theme.ink,
              opacity: 0.72,
            }}
          >
            {subtitle}
          </p>

          <div
            style={{
              marginTop: portrait ? '0.34em' : '0.24em',
              maxWidth: '94%',
              padding: '0 0.65em 0.04em',
              borderBottom: `0.045em solid ${theme.border}`,
            }}
          >
            <span
              style={{
                display: 'inline-block',
                fontFamily: serif,
                fontStyle: 'italic',
                fontWeight: 700,
                fontSize: portrait ? '1.98em' : '2.3em',
                lineHeight: 1.18,
                color: theme.ink,
              }}
            >
              {recipient}
            </span>
          </div>

          {description ? (
            <p
              style={{
                margin: 0,
                marginTop: portrait ? '0.55em' : '0.58em',
                maxWidth: portrait ? '90%' : '78%',
                fontSize: portrait ? '0.95em' : '0.98em',
                lineHeight: 1.55,
                fontWeight: 500,
                color: theme.ink,
                opacity: 0.88,
              }}
            >
              {description}
            </p>
          ) : null}

          <div style={{ flex: 1, minHeight: '0.9em' }} />

          {/* Date · Seal · Signature */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr auto 1fr',
              alignItems: 'end',
              columnGap: portrait ? '0.9em' : '1.6em',
              width: '100%',
              padding: `0 ${portrait ? '1.1em' : '2.1em'}`,
            }}
          >
            <div style={{ minWidth: 0, paddingBottom: '0.15em' }}>
              <div
                style={{
                  borderTop: `0.045em solid ${theme.border}`,
                  paddingTop: '0.45em',
                  fontSize: '0.88em',
                  fontWeight: 800,
                  lineHeight: 1.3,
                  color: theme.ink,
                }}
              >
                {date || 'Date'}
              </div>
              <div
                style={{
                  marginTop: '0.3em',
                  fontSize: '0.58em',
                  fontWeight: 800,
                  letterSpacing: '0.18em',
                  textTransform: 'uppercase',
                  color: theme.accentDark,
                }}
              >
                Date
              </div>
            </div>

            <div
              aria-hidden="true"
              style={{
                width: portrait ? '3.55em' : '3.85em',
                height: portrait ? '3.55em' : '3.85em',
                borderRadius: '999px',
                padding: '0.22em',
                boxSizing: 'border-box',
                border: `0.085em solid ${theme.accent}`,
                backgroundColor: theme.bg,
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  borderRadius: '999px',
                  background: `radial-gradient(circle at 32% 26%, ${theme.accent} 0%, ${theme.seal} 46%, ${theme.seal} 100%)`,
                  color: theme.sealInk,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  lineHeight: 1.05,
                }}
              >
                <span style={{ fontFamily: serif, fontSize: '1.22em', fontWeight: 700 }}>★</span>
                <span
                  style={{
                    marginTop: '0.32em',
                    fontSize: '0.43em',
                    fontWeight: 800,
                    letterSpacing: '0.16em',
                    textTransform: 'uppercase',
                  }}
                >
                  Verified
                </span>
                <span
                  style={{
                    marginTop: '0.26em',
                    fontSize: '0.34em',
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    opacity: 0.9,
                  }}
                >
                  My Smart Print
                </span>
              </div>
            </div>

            <div style={{ minWidth: 0, paddingBottom: '0.15em' }}>
              <div
                style={{
                  borderTop: `0.045em solid ${theme.border}`,
                  paddingTop: '0.45em',
                }}
              >
                <div
                  style={{
                    fontFamily: serif,
                    fontStyle: 'italic',
                    fontSize: '1.02em',
                    fontWeight: 700,
                    lineHeight: 1.2,
                    color: theme.ink,
                  }}
                >
                  {signatory}
                </div>
                {signatoryTitle ? (
                  <div
                    style={{
                      marginTop: '0.32em',
                      fontSize: '0.58em',
                      fontWeight: 800,
                      letterSpacing: '0.13em',
                      textTransform: 'uppercase',
                      color: theme.accentDark,
                      lineHeight: 1.4,
                    }}
                  >
                    {signatoryTitle}
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {certNo ? (
            <p
              style={{
                margin: 0,
                marginTop: portrait ? '0.75em' : '0.6em',
                fontSize: '0.6em',
                fontWeight: 700,
                letterSpacing: '0.1em',
                color: theme.accentDark,
                opacity: 0.82,
              }}
            >
              Certificate No. {certNo}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
