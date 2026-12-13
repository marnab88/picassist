/** PicAssist logo: chat bubble with AI spark, and the wordmark with the amber dot on the i. */
export default function Logo({ size = 48, dark = false }: { size?: number; dark?: boolean }) {
  const bubble = dark ? '#FFFFFF' : '#0F172A';
  const spark = dark ? '#0E9F6E' : '#34D399';
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: size * 0.25 }}>
      <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
        <path d="M32 6 C50 6 58 14 58 30 C58 46 50 54 32 54 C28 54 24.5 53.6 21.5 52.8 L10 58.5 L12.5 47.5 C8 43 6 37.5 6 30 C6 14 14 6 32 6 Z" fill={bubble} />
        <path d="M31 16 C32.4 25.6 34.4 27.6 44 29 C34.4 30.4 32.4 32.4 31 42 C29.6 32.4 27.6 30.4 18 29 C27.6 27.6 29.6 25.6 31 16 Z" fill={spark} />
        <path d="M44 13 C44.5 16.5 45.5 17.5 49 18 C45.5 18.5 44.5 19.5 44 23 C43.5 19.5 42.5 18.5 39 18 C42.5 17.5 43.5 16.5 44 13 Z" fill="#F5A524" />
      </svg>
      <span style={{ fontSize: size * 0.62, fontWeight: 800, letterSpacing: '-0.035em', color: dark ? '#FFFFFF' : '#0F172A' }}>
        P
        <span style={{ position: 'relative', display: 'inline-block' }}>
          ı
          <span style={{ position: 'absolute', left: '50%', top: '0.2em', width: '0.17em', height: '0.17em', marginLeft: '-0.085em', borderRadius: '50%', background: '#F5A524' }} />
        </span>
        c<span style={{ color: dark ? '#6EE7B7' : '#047857' }}>Assist</span>
      </span>
    </span>
  );
}
