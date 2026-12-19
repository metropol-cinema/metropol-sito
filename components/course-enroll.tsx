'use client';

import { CreditCard, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useState } from 'react';

/**
 * Il modulo di adesione a un corso: chi partecipa, poi il pagamento.
 *
 * Chiede nome, cognome ed email (obbligatori) e il telefono (facoltativo, solo
 * per avvisare se una lezione salta). Se il corso ha un prezzo soci, chiede
 * anche quale quota si paga.
 *
 * «SOCIO» È UNA DICHIARAZIONE. Il sito non controlla il libro soci, e non deve:
 * se rispondesse «questa email non è di un socio», chiunque potrebbe provare
 * l'indirizzo di un altro e saperlo. La verifica la fa l'associazione in
 * dashboard, e chi non risulta lo si sistema alla prima lezione.
 *
 * Il prezzo non viene mai mandato da qui: arriva solo la dichiarazione, e il
 * gestionale sceglie fra i due prezzi salvati sul corso. Nel browser non c'è
 * niente da manomettere.
 */

type Campo = 'firstName' | 'lastName' | 'email' | 'phone';

function euro(cents: number): string {
  return new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

// text-base sul telefono: sotto i 16px Safari ingrandisce la pagina al tocco.
const INPUT =
  'w-full rounded-md border bg-cinema-bg px-3 py-2.5 text-base text-cinema-text placeholder:text-cinema-text-subtle focus:border-cinema-ticket-ink focus:outline-none focus:ring-1 focus:ring-cinema-ticket-ink disabled:opacity-60 sm:py-2 sm:text-sm';

export function CourseEnroll({
  slug,
  priceCents,
  memberPriceCents,
}: {
  slug: string;
  priceCents: number;
  memberPriceCents?: number | null;
}) {
  const id = useId();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [member, setMember] = useState(false);
  const [pending, setPending] = useState(false);
  const [errore, setErrore] = useState<{ campo: Campo | null; testo: string } | null>(null);

  // Lo sconto esiste solo se il prezzo soci c'è ed è davvero più basso.
  const conSconto = memberPriceCents != null && memberPriceCents > 0 && memberPriceCents < priceCents;
  const dovuto = conSconto && member ? (memberPriceCents as number) : priceCents;

  const campoId = (c: Campo) => `${id}-${c}`;
  const erroreDi = (c: Campo) => (errore?.campo === c ? errore.testo : null);

  /* Il cursore va dove c'è da correggere: chi usa la tastiera o un lettore di
     schermo non deve cercarlo. In un effetto, dopo il rendering: durante
     l'invio i campi sono disabilitati, e un campo disabilitato il focus lo
     rifiuta senza dire niente. */
  useEffect(() => {
    if (errore?.campo) document.getElementById(`${id}-${errore.campo}`)?.focus();
  }, [errore, id]);

  async function invia(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setErrore(null);
    try {
      const res = await fetch('/api/corsi/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          slug,
          firstName,
          lastName,
          email,
          phone,
          member: conSconto && member,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        url?: string;
        error?: string;
        field?: Campo | null;
      } | null;
      if (json?.ok && json.url) {
        window.location.href = json.url;
        return;
      }
      setErrore({
        campo: json?.field ?? null,
        testo: json?.error ?? 'Impossibile avviare il pagamento. Riprova.',
      });
    } catch {
      setErrore({ campo: null, testo: 'Impossibile avviare il pagamento. Riprova.' });
    } finally {
      setPending(false);
    }
  }

  function campo(
    c: Campo,
    etichetta: string,
    props: React.InputHTMLAttributes<HTMLInputElement> & { value: string; aiuto?: string },
    onChange: (v: string) => void
  ) {
    const { aiuto, ...input } = props;
    const err = erroreDi(c);
    const descritto = [aiuto && `${campoId(c)}-aiuto`, err && `${campoId(c)}-errore`]
      .filter(Boolean)
      .join(' ');
    return (
      <div>
        <label htmlFor={campoId(c)} className="block text-sm font-medium text-cinema-text">
          {etichetta}
        </label>
        <input
          {...input}
          id={campoId(c)}
          onChange={(e) => onChange(e.target.value)}
          disabled={pending}
          aria-invalid={err ? true : undefined}
          aria-describedby={descritto || undefined}
          className={`mt-1 ${INPUT} ${err ? 'border-cinema-danger' : 'border-cinema-border'}`}
        />
        {aiuto && (
          <p id={`${campoId(c)}-aiuto`} className="mt-1 text-xs leading-relaxed text-cinema-text-subtle">
            {aiuto}
          </p>
        )}
        {err && (
          <p id={`${campoId(c)}-errore`} className="mt-1 text-sm text-cinema-danger">
            {err}
          </p>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={invia} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
        {campo(
          'firstName',
          'Nome',
          { value: firstName, required: true, autoComplete: 'given-name', maxLength: 80 },
          setFirstName
        )}
        {campo(
          'lastName',
          'Cognome',
          { value: lastName, required: true, autoComplete: 'family-name', maxLength: 80 },
          setLastName
        )}
      </div>

      {campo(
        'email',
        'Email',
        {
          value: email,
          type: 'email',
          required: true,
          autoComplete: 'email',
          maxLength: 200,
          placeholder: 'nome@esempio.it',
          aiuto: 'Ti arrivano qui la conferma e la ricevuta del pagamento.',
        },
        setEmail
      )}

      {campo(
        'phone',
        'Telefono (facoltativo)',
        {
          value: phone,
          type: 'tel',
          autoComplete: 'tel',
          inputMode: 'tel',
          maxLength: 30,
          placeholder: '333 1234567',
          aiuto:
            'Consigliato: lo usiamo solo per avvisarti se una lezione salta o cambia orario. Niente newsletter né pubblicità, e lo cancelliamo a corso finito.',
        },
        setPhone
      )}

      {conSconto && (
        <fieldset disabled={pending}>
          <legend className="text-sm font-medium text-cinema-text">Quota</legend>
          <div className="mt-2 space-y-2">
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-cinema-border px-3 py-2.5 text-sm text-cinema-text has-[:checked]:border-cinema-ticket-ink has-[:checked]:bg-cinema-ticket-ink/10">
              <span className="flex items-center gap-2.5">
                <input
                  type="radio"
                  name={`${id}-quota`}
                  checked={!member}
                  onChange={() => setMember(false)}
                  className="h-4 w-4 accent-cinema-ticket-ink"
                />
                Non socio
              </span>
              <span className="tabular-nums font-semibold">{euro(priceCents)}</span>
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-cinema-border px-3 py-2.5 text-sm text-cinema-text has-[:checked]:border-cinema-ticket-ink has-[:checked]:bg-cinema-ticket-ink/10">
              <span className="flex items-center gap-2.5">
                <input
                  type="radio"
                  name={`${id}-quota`}
                  checked={member}
                  onChange={() => setMember(true)}
                  aria-describedby={`${id}-socio-aiuto`}
                  className="h-4 w-4 accent-cinema-ticket-ink"
                />
                Socio del Metropol
              </span>
              <span className="tabular-nums font-semibold">{euro(memberPriceCents as number)}</span>
            </label>
          </div>
          <p id={`${id}-socio-aiuto`} className="mt-2 text-xs leading-relaxed text-cinema-text-subtle">
            Vale con la tessera della stagione in corso. Lo verifichiamo noi sul libro soci: se non
            risulti, alla prima lezione ti chiediamo la tessera o la differenza.
          </p>
        </fieldset>
      )}

      <div>
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cinema-ticket px-5 py-3 font-utility text-sm font-bold uppercase tracking-wider text-cinema-on-ticket transition-colors hover:bg-cinema-ticket-hover disabled:opacity-60"
        >
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <CreditCard className="h-4 w-4" aria-hidden="true" />
          )}
          Iscriviti e paga {euro(dovuto)}
        </button>
        {/* Il girello dice "sta caricando" solo a chi lo vede: chi ascolta la
            pagina ha bisogno che qualcuno glielo dica. */}
        <p role="status" className="sr-only">
          {pending ? 'Attendi: ti stiamo portando alla pagina di pagamento.' : ''}
        </p>
        {errore && !errore.campo && (
          <p role="alert" className="mt-2 text-sm text-cinema-danger">
            {errore.testo}
          </p>
        )}
        <p className="mt-2 text-xs leading-relaxed text-cinema-text-subtle">
          Pagamento con carta gestito da Stripe: il Cinema Metropol non vede né conserva i dati
          della tua carta. Come usiamo i tuoi dati lo spiega l’
          <Link href="/privacy#corsi" className="underline underline-offset-2 hover:text-cinema-ticket-ink">
            informativa privacy
          </Link>
          .
        </p>
      </div>
    </form>
  );
}
