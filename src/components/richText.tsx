import { Fragment, type ReactNode } from "react";

/** Bold and code only. Everything else stays plain text, never HTML. */
function inline(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    const key = i;
    if (/^\*\*.+\*\*$/.test(part))
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    if (/^`.+`$/.test(part)) return <code key={key}>{part.slice(1, -1)}</code>;
    return <Fragment key={key}>{part}</Fragment>;
  });
}
const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());

/** Renders the small Markdown subset the assistant writes. */
export function RichText({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  const take = (test: RegExp) => {
    const found: string[] = [];
    while (i < lines.length && test.test(lines[i])) found.push(lines[i++]);
    return found;
  };
  const bullet = /^\s*[-*•]\s+/,
    numbered = /^\s*\d+[.)]\s+/,
    table = /^\s*\|.*\|\s*$/;
  while (i < lines.length) {
    const key = i;
    const line = lines[i];
    if (!line.trim()) i++;
    else if (bullet.test(line) || numbered.test(line)) {
      const kind = bullet.test(line) ? bullet : numbered;
      const items = take(kind).map((l, n) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: items are static text
        <li key={n}>{inline(l.replace(kind, ""))}</li>
      ));
      out.push(
        kind === bullet ? (
          <ul key={key}>{items}</ul>
        ) : (
          <ol key={key}>{items}</ol>
        ),
      );
    } else if (table.test(line)) {
      const [head, ...body] = take(table)
        .filter((l) => !/^[\s|:-]+$/.test(l))
        .map(cells);
      if (!head) continue;
      out.push(
        <div className="overflow-x-auto" key={key}>
          <table className="plainTable">
            <thead>
              <tr>
                {head.map((c) => (
                  <th key={c}>{inline(c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((r, n) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: rows are static text
                <tr key={n}>
                  {r.map((c, m) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: cells are static text
                    <td key={m}>{inline(c)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else if (/^\s*#{1,6}\s/.test(line)) {
      out.push(<h3 key={key}>{inline(line.replace(/^\s*#+\s*/, ""))}</h3>);
      i++;
    } else {
      out.push(<p key={key}>{inline(line)}</p>);
      i++;
    }
  }
  return <div className="richText">{out}</div>;
}
