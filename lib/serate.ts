/**
 * Serate speciali (film o concerti): appuntamenti che NON passano da Cinebot e quindi non
 * arrivano con la read-API. Il sito non ha un database, quindi stanno qui,
 * scritti a mano, come le condizioni di CineCompleanni in `lib/cinecompleanni.ts`.
 *
 * Una serata si chiude da sola: finita la giornata (ora di Roma) la fascia in
 * home sparisce, e la pagina resta raggiungibile ma parla al passato.
 */

import { IN_PRODUZIONE } from '@/lib/ambiente';

export type FilmSerata = {
  /** Ancora della scheda nella pagina, e chiave React. */
  id: string;
  titolo: string;
  /** «Mediometraggio», «Cortometraggio»… */
  formato: string;
  anno?: number;
  durataMinuti?: number;
  /** Festival, selezioni: una riga sopra il titolo. */
  riconoscimento?: string;
  /** Locandina in `public/`, con le sue misure vere (servono a next/image). */
  locandina?: { src: string; width: number; height: number };
  /** Capoversi della scheda, nell'ordine. */
  testo: string[];
  /**
   * Regia, interpreti e il resto dei titoli. Vuoto = la riga non compare:
   * meglio niente che un nome sbagliato.
   */
  crediti: { ruolo: string; nomi: string }[];
  youtubeId: string;
  /** Fotogramma del trailer salvato in `public/`: la pagina non contatta YouTube prima del clic. */
  fotogramma: string;
  instagram?: { account: string; url: string };
};

/** Quello che ogni serata ha, film o concerto: basta alla fascia in home e alla sitemap. */
export type SerataBase = {
  slug: string;
  titolo: string;
  /** «Serata speciale», «Evento speciale»: apre la fascia in home e l'occhiello della pagina. */
  etichetta: string;
  /** La frase della fascia in home, dopo data e ora. */
  fascia: string;
  /** Il bottone della fascia: «Scopri la serata», «Scopri l’evento». */
  bottone: string;
  /** Riga d'apertura della pagina. */
  presentazione: string[];
  /**
   * Prima di questo istante, in produzione, la serata non esiste: pagina 404,
   * niente fascia, niente sitemap. Così si pubblica in anticipo e compare da
   * sola. L'anteprima la mostra sempre, per poterla controllare.
   * Le pagine sono ISR a 10 minuti: dopo l'ora indicata può servire qualche
   * minuto (e una visita) perché compaia.
   */
  pubblicaDal: string;
  /** Inizio, con fuso esplicito: da novembre a marzo è ora solare (+01:00). */
  inizio: string;
  /** Da qui la serata è passata: la fascia in home sparisce. */
  fine: string;
  ingresso: string;
};

/** Una serata di film. */
export type Serata = SerataBase & {
  films: FilmSerata[];
};

/** Un brano (o un tema) della scaletta di un concerto. */
export type BranoScaletta = {
  /** Il titolo del brano; assente quando si suona «il tema di» un film. */
  brano?: string;
  film: string;
  anno: number;
  /** Il riconoscimento, scritto per intero. Solo se certo. */
  premio?: string;
};

/** Un concerto: musicisti, scaletta, un video. */
export type Concerto = SerataBase & {
  /** Il nome dello spettacolo, sotto il titolo. */
  spettacolo: string;
  /** Il sottotitolo dello spettacolo, come sulla locandina. */
  sottotitolo: string;
  locandina: { src: string; width: number; height: number };
  musicisti: { nome: string; strumento: string }[];
  /** Raggruppata per autore, nell'ordine della locandina. */
  scaletta: { autore: string; brani: BranoScaletta[] }[];
  video: {
    youtubeId: string;
    titolo: string;
    /** Fotogramma salvato in `public/`: la pagina non contatta YouTube prima del clic. */
    fotogramma: string;
  };
};

/**
 * Tutte le serate, per la fascia in home e la sitemap. Vuoto dall'8 dicembre
 * 2026, quando le serate passate sono state tolte. Per la prossima: un oggetto
 * qui sopra e la sua pagina in `app/serate/<slug>/`. I modelli stanno nella
 * storia git: la serata del 21 novembre 2026 per i film, il concerto dell'8
 * dicembre 2026 per la musica.
 */
export const SERATE: SerataBase[] = [];

/** In produzione la serata si vede solo da `pubblicaDal`; altrove sempre. */
export function serataPubblicata(serata: SerataBase, adesso = new Date()): boolean {
  if (!IN_PRODUZIONE) return true;
  return adesso.getTime() >= new Date(serata.pubblicaDal).getTime();
}

/** La fascia in home: pubblicata e non ancora passata. */
export function serataInEvidenza(serata: SerataBase, adesso = new Date()): boolean {
  return serataPubblicata(serata, adesso) && !serataPassata(serata, adesso);
}

export function serataPassata(serata: SerataBase, adesso = new Date()): boolean {
  return adesso.getTime() >= new Date(serata.fine).getTime();
}

const DATA = new Intl.DateTimeFormat('it-IT', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'Europe/Rome',
});
const ORA = new Intl.DateTimeFormat('it-IT', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Rome',
});

/** «sabato 21 novembre» */
export function dataSerata(serata: SerataBase): string {
  return DATA.format(new Date(serata.inizio));
}

/** «21:00» */
export function oraSerata(serata: SerataBase): string {
  return ORA.format(new Date(serata.inizio));
}
