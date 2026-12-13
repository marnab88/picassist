import { Fragment, type ReactNode } from 'react';

/** Renders Pia's simple formatting safely: **bold**, [link](/path), "- " bullets, "1. " numbered lists, line breaks. */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<strong key={`${key}b${i++}`}>{m[1]}</strong>);
    else {
      const href = m[3];
      const safe = href.startsWith('/') || href.startsWith('https://') || href.startsWith('mailto:') || href.startsWith('tel:');
      out.push(
        safe ? (
          <a key={`${key}a${i++}`} href={href} target={href.startsWith('https://') ? '_blank' : undefined} rel="noopener noreferrer" style={{ color: '#B45309', fontWeight: 700 }}>
            {m[2]}
          </a>
        ) : (
          m[2]
        ),
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export default function RichText({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const items = list.items.map((it, j) => <li key={j} style={{ marginBottom: 3 }}>{inline(it, `l${blocks.length}-${j}`)}</li>);
    blocks.push(
      list.ordered ? (
        <ol key={`o${blocks.length}`} style={{ margin: '4px 0', paddingLeft: 20 }}>{items}</ol>
      ) : (
        <ul key={`u${blocks.length}`} style={{ margin: '4px 0', paddingLeft: 18 }}>{items}</ul>
      ),
    );
    list = null;
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    const bullet = /^\s*[-•]\s+(.*)$/.exec(line);
    const num = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || num) {
      const ordered = !!num;
      if (!list || list.ordered !== ordered) {
        flush();
        list = { ordered, items: [] };
      }
      list.items.push((bullet || num)![1]);
      continue;
    }
    flush();
    if (line.trim() === '') continue;
    blocks.push(<p key={`p${blocks.length}`} style={{ margin: '0 0 6px' }}>{inline(line, `p${blocks.length}`)}</p>);
  }
  flush();
  return <Fragment>{blocks}</Fragment>;
}
