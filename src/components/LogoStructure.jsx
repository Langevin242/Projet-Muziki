import { useState } from 'react';

export default function LogoStructure({ variant = 'header' }) {
  const [imgOk, setImgOk] = useState(true);
  const isEcrit = variant === 'ecrit';

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: isEcrit ? 8 : 6,
        opacity: isEcrit ? 0.92 : 0.72,
        transition: 'opacity 0.2s ease',
      }}
      onMouseEnter={(e) => {
        if (!isEcrit) e.currentTarget.style.opacity = '1';
      }}
      onMouseLeave={(e) => {
        if (!isEcrit) e.currentTarget.style.opacity = '0.72';
      }}
    >
      {imgOk ? (
        <img
          src="/logo-m.png"
          alt="Logo de la structure"
          onError={() => setImgOk(false)}
          style={{
            height: isEcrit ? 34 : 24,
            width: 'auto',
            maxWidth: isEcrit ? 44 : 28,
            objectFit: 'contain',
            borderRadius: 6,
          }}
        />
      ) : (
        <span
          aria-hidden="true"
          style={{
            width: isEcrit ? 32 : 22,
            height: isEcrit ? 32 : 22,
            borderRadius: 6,
            background: '#1e293b',
            color: '#f8fafc',
            fontSize: isEcrit ? 12 : 10,
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          MZ
        </span>
      )}
      {isEcrit && (
        <span style={{ fontSize: 12, fontWeight: 600, color: '#334155' }}>
          Muziki • Document officiel
        </span>
      )}
    </span>
  );
}
