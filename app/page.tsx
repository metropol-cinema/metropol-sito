import { Clock, MapPin, Ticket } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { FasciaCorso } from '@/components/fascia-corso';
import { FasciaSerata } from '@/components/fascia-serata';
import { FilmRow } from '@/components/film-row';
import { HeroCarousel } from '@/components/hero-carousel';
import { HeroClosed } from '@/components/hero-closed';
import { HeroFilm } from '@/components/hero-film';
import { HeroUpcoming } from '@/components/hero-upcoming';
import { InvitoSoci } from '@/components/invito-soci';
import { MediaSlide } from '@/components/media-slide';
import { LoadError } from '@/components/page-header';
import { fetchCorsi, inMenuWindow } from '@/lib/corsi-client';
import { fetchImpostazioni } from '@/lib/impostazioni-client';
import {
  addDaysToKey,
  currentWeekRange,
  fetchProgrammazione,
  romeDayKey,
  splitWeekUpcoming,
  type PublicFilm,
} from '@/lib/programmazione-client';
import { SERATE, serataInEvidenza } from '@/lib/serate';
import { BOX_OFFICE_NOTE, SITE } from '@/lib/site';
import { fetchSlideshow, type SlideshowItem } from '@/lib/slideshow-client';
import { formatEuro } from '@/lib/utils';

// Rigenera la pagina al massimo ogni 10 minuti (la programmazione cambia ~1/giorno).
export const revalidate = 600;

/** Quante slide al massimo nell'hero: oltre, il carosello smette di essere leggibile. */
const MAX_HERO_SLIDES = 5;

/**
 * Fin quanto indietro un'ultima proiezione fa ancora dire «il programma è in
 * arrivo» invece di «il proiettore riposa». Due settimane: copre il buco fra
 * la fine di una settimana e la pubblicazione della successiva anche quando
 * salta un fine settimana; oltre, è una pausa vera (l'estate, le feste).
 */
const GIORNI_PAUSA_SETTIMANALE = 14;

interface Slide {
  node: ReactNode;
  duration: number;
}

function weekLabel(): string {
  const { monday, sunday } = currentWeekRange();
  const day = (key: string, withMonth: boolean) =>
    new Intl.DateTimeFormat('it-IT', {
      timeZone: 'UTC',
      day: 'numeric',
      ...(withMonth ? { month: 'long' } : {}),
    }).format(new Date(`${key}T12:00:00Z`));
  return `${day(monday, false)} — ${day(sunday, true)}`;
}

/** Timeline usata quando la dashboard non ne ha (ancora) configurata una. */
const DEFAULT_TIMELINE: SlideshowItem[] = [
  { id: -1, kind: 'current_programming', durationSeconds: 12, mediaUrl: null, caption: null, fallbackOnly: false },
  { id: -2, kind: 'future_programming', durationSeconds: 15, mediaUrl: null, caption: null, fallbackOnly: false },
];

/** Cosa mostrerà una slide, prima di diventare JSX. */
type SlideSpec =
  | { kind: 'film'; film: PublicFilm; duration: number }
  | { kind: 'upcoming'; films: PublicFilm[]; duration: number }
  | { kind: 'media'; id: number; media: 'video' | 'image'; src: string; caption: string | null; duration: number };

/**
 * L'hero è la timeline di "Sito Web → Slideshow", nell'ordine deciso in
 * dashboard. Qui ogni riga diventa una o più slide:
 *
 * - `current_programming` si apre a ventaglio in **una slide per film della
 *   settimana** (in ordine di proiezione più vicina), non una sola;
 * - `future_programming` diventa il pannello dei film in arrivo;
 * - `video`/`image` diventano la slide media caricata.
 *
 * Una riga senza contenuto viene saltata (niente film in settimana, nessun
 * media caricato): meglio una slide in meno di una slide vuota.
 *
 * Con i film della settimana in cartellone, i film in arrivo non stanno
 * nell'hero: si raggiungono dalla pagina /prossimamente (voce di menu). Il
 * pannello compare solo a settimana vuota (decisione di Mauro, nov 2026).
 *
 * `fallbackOnly` è l'interruttore "solo come riserva": quelle righe compaiono
 * SOLO se nessuna riga di programmazione ha prodotto contenuto — è così che si
 * tiene un video di scorta senza che copra il film in cartellone.
 */
function planHero(
  timeline: SlideshowItem[],
  weekFilms: PublicFilm[],
  upcomingFilms: PublicFilm[]
): SlideSpec[] {
  const resolved: Array<{ item: SlideshowItem; specs: SlideSpec[] }> = [];

  for (const item of timeline) {
    const duration = item.durationSeconds;
    let specs: SlideSpec[] = [];

    if (item.kind === 'current_programming') {
      specs = weekFilms.map((film) => ({ kind: 'film', film, duration }));
    } else if (item.kind === 'future_programming' && upcomingFilms.length > 0) {
      specs = [{ kind: 'upcoming', films: upcomingFilms, duration }];
    } else if ((item.kind === 'video' || item.kind === 'image') && item.mediaUrl) {
      specs = [
        { kind: 'media', id: item.id, media: item.kind, src: item.mediaUrl, caption: item.caption, duration },
      ];
    }

    if (specs.length > 0) resolved.push({ item, specs });
  }

  const haSettimana = resolved.some((r) => r.item.kind === 'current_programming');
  const inHero = haSettimana
    ? resolved.filter((r) => r.item.kind !== 'future_programming')
    : resolved;

  const haProgrammazione = inHero.some(
    (r) => r.item.kind === 'current_programming' || r.item.kind === 'future_programming'
  );
  const visibili = inHero.filter((r) => !r.item.fallbackOnly || !haProgrammazione);

  return visibili.flatMap((r) => r.specs).slice(0, MAX_HERO_SLIDES);
}

/**
 * La slide vera e propria. `first` vale solo per la prima dell'hero: il
 * backdrop è l'immagine più pesante della pagina, e marcarle tutte prioritarie
 * significa rallentarle tutte.
 */
function renderSlide(spec: SlideSpec, first: boolean): ReactNode {
  // Le slide finiscono in un array passato al carosello: la key va messa qui,
  // dove si sa cosa distingue una slide dall'altra.
  switch (spec.kind) {
    case 'film':
      return <HeroFilm key={`film-${spec.film.id}`} film={spec.film} priority={first} />;
    case 'upcoming':
      return <HeroUpcoming key="upcoming" films={spec.films} />;
    case 'media':
      return (
        <MediaSlide
          key={`media-${spec.id}`}
          kind={spec.media}
          src={spec.src}
          caption={spec.caption}
        />
      );
  }
}

/**
 * Il cartellone è vuoto, ma da poco: c'è stata una proiezione negli ultimi
 * `GIORNI_PAUSA_SETTIMANALE` giorni. Vuol dire che la settimana dopo non è
 * ancora stata pubblicata, non che la sala ha chiuso.
 *
 * Se la chiamata fallisce si risponde `false`, cioè il messaggio di sempre:
 * «nessuna proiezione in calendario» resta vero anche così.
 */
async function inPausaSettimanale(): Promise<boolean> {
  const oggi = romeDayKey(new Date().toISOString());
  try {
    const recenti = await fetchProgrammazione({
      from: addDaysToKey(oggi, -GIORNI_PAUSA_SETTIMANALE),
      to: oggi,
      posters: false,
    });
    return recenti.some((f) => f.showtimes.length > 0);
  } catch {
    return false;
  }
}

function SectionHeading({
  eyebrow,
  title,
  action,
}: {
  eyebrow: string;
  title: string;
  action?: { href: string; label: string };
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="mt-2 text-3xl font-black leading-none text-cinema-text sm:text-4xl">
          {title}
        </h2>
      </div>
      {action && (
        <Link
          href={action.href}
          className="tap-area shrink-0 border-b border-cinema-border-strong pb-1 font-utility text-xs font-semibold uppercase tracking-wider text-cinema-text-muted transition-colors hover:border-cinema-ticket-ink hover:text-cinema-ticket-ink"
        >
          {action.label}
        </Link>
      )}
    </header>
  );
}

export default async function HomePage() {
  let films: PublicFilm[] = [];
  let error: string | null = null;
  try {
    // Una sola chiamata per tutta la home: settimana + film in arrivo.
    films = await fetchProgrammazione({ days: 180 });
  } catch (e) {
    error = e instanceof Error ? e.message : 'Errore di caricamento';
  }

  const { weekFilms, upcomingFilms } = splitWeekUpcoming(films);
  const [timeline, impostazioni, corsi] = await Promise.all([
    fetchSlideshow(),
    fetchImpostazioni(),
    // fetchCorsi non lancia mai: ritorna [] se l'API non risponde.
    fetchCorsi(),
  ]);
  // Stessa finestra della voce «Corsi» nel menu; a posti esauriti non si invita.
  const corsiInEvidenza = corsi.filter((c) => inMenuWindow(c) && !c.soldOut);
  const specs = planHero(
    timeline && timeline.length > 0 ? timeline : DEFAULT_TIMELINE,
    weekFilms,
    upcomingFilms
  );
  // Solo a cartellone vuoto: l'unico caso in cui serve sapere cosa c'è stato.
  const pausaSettimanale = specs.length === 0 && !error && (await inPausaSettimanale());
  const slides: Slide[] =
    specs.length > 0
      ? specs.map((spec, i) => ({ node: renderSlide(spec, i === 0), duration: spec.duration }))
      : [
          {
            node: (
              <HeroClosed
                key="closed"
                campagnaSoci={impostazioni.campagnaSoci}
                pausaSettimanale={pausaSettimanale}
              />
            ),
            duration: 15,
          },
        ];

  return (
    <main>
      {/* h1 della pagina per screen reader: le slide mostrano i titoli come h2. */}
      <h1 className="sr-only">
        Cinema Metropol — film in programmazione a Villafranca di Verona
      </h1>

      {slides.length === 1 ? (
        slides[0].node
      ) : (
        <HeroCarousel
          slides={slides.map((s) => s.node)}
          durations={slides.map((s) => s.duration)}
        />
      )}

      {/* Filo dell'insegna: separa l'hero dal contenuto. Prima lo faceva il
          bordo del quadro settimana, tolto perché ripeteva le stesse date che
          stanno già sopra gli orari di ogni film — e con proiezioni solo nel
          fine settimana mostrava quattro caselle spente su sette. */}
      <div className="h-px w-full marquee-rule" aria-hidden="true" />

      {/* Serata speciale fuori da Cinebot: dalla data di pubblicazione a fine serata. */}
      {SERATE.filter((serata) => serataInEvidenza(serata)).map((serata) => (
        <FasciaSerata key={serata.slug} serata={serata} />
      ))}

      {/* Corso di cinema: dalla dashboard, nella finestra in cui è nel menu. */}
      {corsiInEvidenza.map((course) => (
        <FasciaCorso key={course.slug} course={course} />
      ))}

      {/* «Diventa socio» a campagna aperta. Non quando l'hero è `HeroClosed`,
          che il bottone lo porta già: due inviti uno sotto l'altro. */}
      {impostazioni.campagnaSoci && specs.length > 0 && <InvitoSoci />}

      <div className="container py-12 sm:py-16">
        {error ? (
          <LoadError error={error} />
        ) : weekFilms.length > 0 ? (
          <section>
            <SectionHeading
              eyebrow={weekLabel()}
              title="Questa settimana"
              action={{ href: '/programmazione', label: 'Giorno per giorno' }}
            />
            <div className="space-y-5">
              {weekFilms.map((film) => (
                <FilmRow key={film.id} film={film} />
              ))}
            </div>
          </section>
        ) : null}

        {/* Le due domande che arrivano sempre in cassa: quanto costa, e dove
            siete. La risposta sta qui, non dietro un link. */}
        <div className="mt-16 grid gap-4 sm:grid-cols-2">
          <section
            aria-labelledby="prezzi-titolo"
            className="rounded-2xl border border-cinema-border bg-cinema-surface p-6"
          >
            <Ticket className="h-6 w-6 text-cinema-ticket-ink" aria-hidden="true" />
            <h2 id="prezzi-titolo" className="mt-4 text-xl font-bold text-cinema-text">
              Prezzi dei biglietti
            </h2>
            <dl className="mt-4 space-y-2 text-sm">
              {impostazioni.listinoPrezzi.map((price, i) => (
                <div
                  key={`${i}-${price.label}`}
                  className="flex items-baseline justify-between gap-4 border-b border-cinema-border/60 pb-2 last:border-0 last:pb-0"
                >
                  <dt className="text-cinema-text-muted">{price.label}</dt>
                  <dd className="shrink-0 font-display font-black tabular-nums text-cinema-text">
                    {formatEuro(price.amount)}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 flex items-start gap-2 text-sm leading-relaxed text-cinema-text-muted">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-cinema-ticket-ink" aria-hidden="true" />
              {BOX_OFFICE_NOTE}
            </p>
            <p className="mt-3 text-xs leading-relaxed text-cinema-text-subtle">
              Per eventi e proiezioni speciali fa fede il prezzo indicato accanto all&apos;orario.
            </p>
            <Link
              href="/info#prezzi"
              className="tap-area mt-4 inline-block border-b border-cinema-border-strong pb-0.5 font-utility text-xs font-semibold uppercase tracking-wider text-cinema-text-muted transition-colors hover:border-cinema-ticket-ink hover:text-cinema-ticket-ink"
            >
              Info e prezzi
            </Link>
          </section>

          <section
            aria-labelledby="dove-titolo"
            className="rounded-2xl border border-cinema-border bg-cinema-surface p-6"
          >
            <MapPin className="h-6 w-6 text-cinema-ticket-ink" aria-hidden="true" />
            <h2 id="dove-titolo" className="mt-4 text-xl font-bold text-cinema-text">
              Dove siamo
            </h2>
            <address className="mt-4 not-italic leading-relaxed text-cinema-text-muted">
              {SITE.venueName}
              <br />
              {SITE.venueAddress}
            </address>
            {/* Serve a spiegare il "Castello Scaligero" che compare accanto a
                certi orari: d'estate non si proietta qui. */}
            <p className="mt-4 text-sm leading-relaxed text-cinema-text-subtle">
              D&apos;estate la rassegna si sposta al Castello di Villafranca: quando succede, il
              luogo è indicato accanto all&apos;orario.
            </p>
            <a
              href={SITE.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-cinema-ticket px-4 py-2.5 font-utility text-sm font-bold uppercase tracking-wider text-cinema-on-ticket transition-colors hover:bg-cinema-ticket-hover"
            >
              <MapPin className="h-4 w-4" aria-hidden="true" />
              Apri in Google Maps
              <span className="sr-only"> (si apre in una nuova scheda)</span>
            </a>
          </section>
        </div>
      </div>
    </main>
  );
}
