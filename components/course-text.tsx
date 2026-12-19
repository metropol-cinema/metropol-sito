import { Fragment, type ReactNode } from 'react';

/**
 * Il testo di un corso, come lo si scrive in dashboard (Sito Web → Corsi).
 *
 * Il campo è testo semplice, e tre convenzioni bastano a farne una pagina:
 *
 *   - i paragrafi sono separati da una riga vuota (com'era già);
 *   - un paragrafo che comincia con «## » è un titoletto;
 *   - un paragrafo fatto di righe che cominciano con «- » è un elenco;
 *   - *testo fra asterischi* va in corsivo: i titoli dei film.
 *
 * NIENTE HTML: il testo diventa elementi React, mai `dangerouslySetInnerHTML`.
 * Un `<script>` scritto in dashboard resta testo da leggere.
 */

type Blocco =
  | { tipo: 'titolo'; testo: string }
  | { tipo: 'elenco'; voci: string[] }
  | { tipo: 'paragrafo'; testo: string };

export function blocchiDelTesto(testo: string): Blocco[] {
  const blocchi: Blocco[] = [];
  for (const grezzo of testo.replace(/\r\n/g, '\n').split(/\n\s*\n/)) {
    const righe = grezzo
      .split('\n')
      .map((r) => r.trim())
      .filter(Boolean);
    if (righe.length === 0) continue;

    if (righe[0].startsWith('## ')) {
      blocchi.push({ tipo: 'titolo', testo: righe[0].slice(3).trim() });
      // Chi va a capo subito dopo il titoletto, senza riga vuota, scrive già il paragrafo.
      if (righe.length > 1) blocchi.push({ tipo: 'paragrafo', testo: righe.slice(1).join(' ') });
    } else if (righe.every((r) => r.startsWith('- '))) {
      blocchi.push({ tipo: 'elenco', voci: righe.map((r) => r.slice(2).trim()) });
    } else {
      blocchi.push({ tipo: 'paragrafo', testo: righe.join(' ') });
    }
  }
  return blocchi;
}

/** Lo stesso testo senza i segni: per la descrizione nei motori di ricerca. */
export function testoPiano(testo: string): string {
  return blocchiDelTesto(testo)
    .map((b) => (b.tipo === 'elenco' ? b.voci.join('; ') : b.testo))
    .join(' ')
    .replace(/\*([^*\n]+)\*/g, '$1');
}

/** *corsivo* → <em>. Un asterisco spaiato resta un asterisco. */
function inLinea(testo: string): ReactNode[] {
  return testo.split(/\*([^*\n]+)\*/g).map((pezzo, i) =>
    i % 2 === 1 ? <em key={i}>{pezzo}</em> : <Fragment key={i}>{pezzo}</Fragment>
  );
}

export function CourseText({ text }: { text: string }) {
  return (
    <div className="max-w-2xl space-y-4 text-base leading-relaxed text-cinema-text-muted">
      {blocchiDelTesto(text).map((b, i) => {
        if (b.tipo === 'titolo') {
          return (
            <h2
              key={i}
              className="!mt-10 text-2xl font-black leading-none text-cinema-text first:!mt-0 sm:text-3xl"
            >
              {inLinea(b.testo)}
            </h2>
          );
        }
        if (b.tipo === 'elenco') {
          return (
            <ul key={i} className="list-disc space-y-1.5 pl-5 marker:text-cinema-ticket-ink">
              {b.voci.map((v, j) => (
                <li key={j}>{inLinea(v)}</li>
              ))}
            </ul>
          );
        }
        return <p key={i}>{inLinea(b.testo)}</p>;
      })}
    </div>
  );
}
