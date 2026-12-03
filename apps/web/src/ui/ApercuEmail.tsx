import type { EmailPreview } from '@app/contracts';
import { useId } from 'react';

/**
 * L'aperçu d'un email rangé dans la boîte d'envoi par l'API. Rien n'est envoyé (phase B,
 * section 9) : l'écran montre le message tel qu'il partirait.
 */
export function ApercuEmail({ title, email }: { title: string; email: EmailPreview }) {
  const id = useId();
  return (
    <section className="apercu-email" aria-labelledby={id}>
      <h3 id={id} className="titre-section sans-marge">
        {title}
      </h3>
      <p className="legende texte-doux sans-marge">
        Démonstration : rien n&apos;est envoyé. Voici le message rangé dans la boîte d&apos;envoi.
      </p>
      <dl className="ep-liste">
        <div className="ep-liste__ligne">
          <dt className="ep-liste__libelle legende">À</dt>
          <dd className="ep-liste__valeur etiquette">{email.to}</dd>
        </div>
        <div className="ep-liste__ligne">
          <dt className="ep-liste__libelle legende">Objet</dt>
          <dd className="ep-liste__valeur etiquette">{email.subject}</dd>
        </div>
      </dl>
      <div className="apercu-email__texte corps">{email.text}</div>
    </section>
  );
}
