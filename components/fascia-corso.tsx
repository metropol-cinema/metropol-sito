import { ArrowRight, GraduationCap } from 'lucide-react';
import Link from 'next/link';

import type { PublicCourse } from '@/lib/corsi-client';

/**
 * Fascia in home per un corso di cinema, sotto l'hero, accanto a quelle delle
 * serate. Porta dritto alla pagina del corso, dove ci sono programma e
 * iscrizione.
 *
 * Quando compare lo decide chi la chiama, con la stessa finestra della voce
 * «Corsi» nel menu (`inMenuWindow`): il corso si accende e si spegne dalla
 * dashboard, senza toccare il sito.
 */
export function FasciaCorso({ course }: { course: PublicCourse }) {
  const idTitolo = `fascia-corso-${course.slug}`;
  return (
    <aside aria-labelledby={idTitolo} className="border-b border-cinema-border bg-cinema-surface-2">
      <div className="container flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <div className="flex items-start gap-3">
          <GraduationCap className="mt-0.5 h-5 w-5 shrink-0 text-cinema-ticket-ink" aria-hidden="true" />
          {/* Il sottotitolo va a capo e non dopo i due punti: in dashboard si
              scrive con la maiuscola, come una frase a sé. */}
          <div className="text-sm leading-relaxed text-cinema-text-muted">
            <p>
              <strong id={idTitolo} className="font-semibold text-cinema-text">
                {course.title}
              </strong>
            </p>
            {course.subtitle && <p className="mt-1">{course.subtitle}</p>}
            {course.venue && <p className="mt-1 text-cinema-text-subtle">{course.venue}</p>}
          </div>
        </div>
        <Link
          href={`/corsi/${course.slug}`}
          className="inline-flex shrink-0 items-center gap-2 self-start rounded-lg border border-cinema-ticket-ink px-5 py-2.5 font-utility text-sm font-bold uppercase tracking-wider text-cinema-ticket-ink transition-colors hover:bg-cinema-ticket hover:text-cinema-on-ticket sm:self-auto"
        >
          Scopri il corso
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </aside>
  );
}
