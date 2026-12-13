type Mood = 'wave' | 'booked' | 'thinking' | 'night';

const MOUTHS: Record<Mood, string> = {
  wave: 'M88 110 Q100 120 112 110',
  booked: 'M86 108 Q100 124 114 108',
  thinking: 'M92 114 Q100 110 108 114',
  night: 'M90 111 Q100 119 110 111',
};

/** Pia, the PicAssist mascot. Four poses, drawn as SVG so she stays sharp at any size. */
export default function Pia({ mood = 'wave', size = 240, className }: { mood?: Mood; size?: number; className?: string }) {
  const height = Math.round((size * 214) / 200);
  const is = (m: Mood) => (mood === m ? 1 : 0);
  const waveOp = is('wave') || is('booked');
  const restOp = is('thinking') || is('night');
  const openOp = is('wave') || is('night');
  const happyOp = is('booked');
  const thinkOp = is('thinking');
  const bookedOp = is('booked');
  const nightOp = is('night');
  const mouth = MOUTHS[mood];
  return (
    <svg className={className} viewBox="0 0 200 214" width={size} height={height} role="img" aria-label="Pia, the PicAssist mascot">
        <ellipse cx="100" cy="204" rx="54" ry="7" fill="#0F172A" opacity="0.12"></ellipse>
        <circle cx="100" cy="17" r="15" fill="#F59E0B" opacity="0.25"></circle>
        <line x1="100" y1="44" x2="100" y2="22" stroke="#064E3B" strokeWidth="5" strokeLinecap="round"></line>
        <circle cx="100" cy="17" r="8" fill="#F59E0B"></circle>
        <ellipse cx="40" cy="132" rx="10" ry="19" fill="#047857" transform="rotate(24 40 132)"></ellipse>
        <g opacity={waveOp}>
          <ellipse cx="168" cy="82" rx="10" ry="20" fill="#047857" transform="rotate(32 168 82)"></ellipse>
        </g>
        <g opacity={restOp}>
          <ellipse cx="160" cy="132" rx="10" ry="19" fill="#047857" transform="rotate(-24 160 132)"></ellipse>
        </g>
        <path d="M44 120 L40 186 L88 156 Z" fill="#0E9F6E"></path>
        <rect x="40" y="40" width="120" height="124" rx="50" fill="#0E9F6E"></rect>
        <path d="M52 96 C52 58 72 40 100 40" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" fill="none" opacity="0.18"></path>
        <path d="M44 92 C44 52 66 34 100 34 C134 34 156 52 156 92" stroke="#064E3B" strokeWidth="6" fill="none" strokeLinecap="round"></path>
        <rect x="32" y="78" width="16" height="32" rx="8" fill="#064E3B"></rect>
        <rect x="152" y="78" width="16" height="32" rx="8" fill="#064E3B"></rect>
        <rect x="58" y="66" width="84" height="62" rx="28" fill="#0B1F2A"></rect>
        <g opacity={openOp}>
          <ellipse cx="83" cy="94" rx="7.5" ry="10" fill="#D1FAE5"></ellipse>
          <ellipse cx="117" cy="94" rx="7.5" ry="10" fill="#D1FAE5"></ellipse>
          <circle cx="85.5" cy="90" r="2.5" fill="#FFFFFF"></circle>
          <circle cx="119.5" cy="90" r="2.5" fill="#FFFFFF"></circle>
        </g>
        <g opacity={happyOp}>
          <path d="M75 97 Q83 85 91 97" stroke="#D1FAE5" strokeWidth="5" fill="none" strokeLinecap="round"></path>
          <path d="M109 97 Q117 85 125 97" stroke="#D1FAE5" strokeWidth="5" fill="none" strokeLinecap="round"></path>
        </g>
        <g opacity={thinkOp}>
          <ellipse cx="83" cy="91" rx="7.5" ry="9" fill="#D1FAE5"></ellipse>
          <ellipse cx="117" cy="91" rx="7.5" ry="9" fill="#D1FAE5"></ellipse>
          <circle cx="86" cy="86" r="2.5" fill="#0B1F2A"></circle>
          <circle cx="120" cy="86" r="2.5" fill="#0B1F2A"></circle>
        </g>
        <path d={mouth} stroke="#D1FAE5" strokeWidth="4" fill="none" strokeLinecap="round"></path>
        <circle cx="68" cy="140" r="6" fill="#FBBF24" opacity="0.55"></circle>
        <circle cx="132" cy="140" r="6" fill="#FBBF24" opacity="0.55"></circle>
        <path d="M40 104 C40 130 50 140 70 141" stroke="#064E3B" strokeWidth="4" fill="none" strokeLinecap="round"></path>
        <circle cx="73" cy="141" r="5" fill="#064E3B"></circle>
        <g opacity={bookedOp}>
          <circle cx="164" cy="168" r="20" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="4"></circle>
          <path d="M154 168 L161 175 L174 161" stroke="#FFFFFF" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round"></path>
        </g>
        <g opacity={thinkOp}>
          <rect x="146" y="18" width="50" height="28" rx="14" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="2"></rect>
          <circle cx="160" cy="32" r="3.5" fill="#0E9F6E"></circle>
          <circle cx="171" cy="32" r="3.5" fill="#0E9F6E"></circle>
          <circle cx="182" cy="32" r="3.5" fill="#0E9F6E"></circle>
        </g>
        <g opacity={nightOp}>
          <path d="M172 20 A18 18 0 1 0 190 46 A14 14 0 1 1 172 20 Z" fill="#FCD34D"></path>
          <path d="M26 30 L28 36 L34 38 L28 40 L26 46 L24 40 L18 38 L24 36 Z" fill="#FCD34D"></path>
          <circle cx="40" cy="58" r="2.5" fill="#FCD34D"></circle>
        </g>
      </svg>
  );
}

export type { Mood };
