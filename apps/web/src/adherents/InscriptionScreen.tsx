import type { InvitationAccepted, InvitationAcceptance } from '@app/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleCheckBig, KeyRound } from 'lucide-react';
import { useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  acceptInvitation,
  chooseDemoProfile,
  invitationQuery,
  useQualificationTypes,
} from '../api/queries';
import { Arret } from '../anomalie/commun';
import { Champ, useEnvoi } from '../sortie/commun';
import { EnTete } from '../ui/EnTete';

type Errors = Partial<Record<'firstName' | 'lastName' | 'password', string>>;

/** Le mot de passe demandé ([HYPOTHÈSE H159] : 8 caractères au moins, comme l'API). */
const PASSWORD_MIN = 8;

/**
 * L'inscription sur invitation (phase B, section 11, validée le 07/12) : l'adhérent ouvre le lien
 * de l'email et saisit son nom, son prénom, « Je suis majeur » (au lieu de la date de
 * naissance), ses diplômes facultatifs dans la liste du club, et son mot de passe. Son compte a le
 * rôle Adhérent et se relie à sa fiche d'emprunteur. [HYPOTHÈSE H159] La connexion reste simulée
 * (section 9) : le mot de passe n'est ni vérifié ni gardé ; « Se connecter » choisit le profil.
 */
export function InscriptionScreen() {
  const token = useParams()['token'] ?? '';
  const invitation = useQuery(invitationQuery(token));
  const qualifications = useQualificationTypes().data ?? [];
  const base = useId();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [adult, setAdult] = useState(false);
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [accepted, setAccepted] = useState<InvitationAccepted>();
  const [prefilled, setPrefilled] = useState(false);
  const send = useEnvoi(
    (body: InvitationAcceptance, key: string) => acceptInvitation(token, body, key),
    "L'inscription n'a pas pu être enregistrée. Vérifiez la connexion, puis recommencez.",
  );

  // Invité depuis sa fiche : le nom et le prénom connus du club sont proposés.
  const known = invitation.data?.borrower;
  if (known && !prefilled) {
    setPrefilled(true);
    setFirstName(known.firstName);
    setLastName(known.lastName);
  }

  if (accepted) return <InscriptionFaite accepted={accepted} />;

  const submit = async () => {
    const next: Errors = {
      ...(firstName.trim() ? {} : { firstName: 'Saisissez votre prénom.' }),
      ...(lastName.trim() ? {} : { lastName: 'Saisissez votre nom.' }),
      ...(password.length >= PASSWORD_MIN
        ? {}
        : {
            password: `Choisissez un mot de passe d'au moins ${String(PASSWORD_MIN)} caractères.`,
          }),
    };
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    const created = await send.submit({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      adultConfirmed: adult,
      qualificationIds: [...chosen],
      password,
    });
    if (created) setAccepted(created);
  };

  const id = (key: string) => `${base}-${key}`;
  const described = (key: keyof Errors) =>
    errors[key] ? { 'aria-invalid': true, 'aria-describedby': `${id(key)}-aide` } : {};

  return (
    <div className="ecran">
      <EnTete title="Créer mon compte" racine />
      <main className="ecran__contenu">
        {invitation.error ? (
          <Arret title="Invitation introuvable">
            Ce lien d&apos;inscription n&apos;est pas valable. Demandez au club une nouvelle
            invitation.
          </Arret>
        ) : !invitation.data ? (
          <p className="corps texte-doux sans-marge" role="status">
            Chargement de l&apos;invitation…
          </p>
        ) : invitation.data.status === 'accepted' ? (
          <Arret title="Invitation déjà utilisée">
            Un compte a déjà été créé avec cette invitation.
          </Arret>
        ) : (
          <>
            <p className="corps sans-marge">
              {`Le club vous invite à créer votre compte PeakMat avec l'adresse ${invitation.data.email}.`}
            </p>
            <Champ id={id('firstName')} label="Prénom" error={errors.firstName}>
              <div className="ep-champ__boite">
                <input
                  id={id('firstName')}
                  type="text"
                  autoComplete="given-name"
                  value={firstName}
                  {...described('firstName')}
                  onChange={(e) => {
                    setFirstName(e.target.value);
                  }}
                />
              </div>
            </Champ>
            <Champ id={id('lastName')} label="Nom" error={errors.lastName}>
              <div className="ep-champ__boite">
                <input
                  id={id('lastName')}
                  type="text"
                  autoComplete="family-name"
                  value={lastName}
                  {...described('lastName')}
                  onChange={(e) => {
                    setLastName(e.target.value);
                  }}
                />
              </div>
            </Champ>
            <label className="ep-choix">
              <input
                type="checkbox"
                checked={adult}
                onChange={(e) => {
                  setAdult(e.target.checked);
                }}
              />
              <span className="ep-choix__textes">
                <span className="corps-fort">Je suis majeur</span>
                <span className="ep-choix__aide legende">
                  Sans cette confirmation, vous ne pourrez pas réserver de matériel pour une sortie
                  perso.
                </span>
              </span>
            </label>
            <fieldset className="liste-choix">
              <legend className="ep-champ__libelle legende">Diplômes (facultatif)</legend>
              {qualifications.map((q) => (
                <label key={q.id} className="ep-choix">
                  <input
                    type="checkbox"
                    checked={chosen.includes(q.id)}
                    onChange={(e) => {
                      setChosen((c) =>
                        e.target.checked ? [...c, q.id] : c.filter((x) => x !== q.id),
                      );
                    }}
                  />
                  <span className="ep-choix__textes">
                    <span className="corps">{q.name}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <Champ
              id={id('password')}
              label="Mot de passe"
              error={errors.password}
              help={`Au moins ${String(PASSWORD_MIN)} caractères. Démonstration : il n'est pas gardé.`}
            >
              <div className="ep-champ__boite">
                <KeyRound className="ep-icone" aria-hidden="true" />
                <input
                  id={id('password')}
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  {...described('password')}
                  onChange={(e) => {
                    setPassword(e.target.value);
                  }}
                />
              </div>
            </Champ>
          </>
        )}
      </main>
      {invitation.data?.status === 'pending' && (
        <footer className="ecran__pied">
          {send.failure && (
            <div className="ep-message ep-message--stop" role="alert">
              <p className="corps sans-marge">{send.failure}</p>
            </div>
          )}
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            disabled={send.pending}
            onClick={() => void submit()}
          >
            Créer mon compte
          </button>
        </footer>
      )}
    </div>
  );
}

/** Le compte est créé ; la démonstration s'y connecte (section 9 : connexion simulée). */
function InscriptionFaite({ accepted }: { accepted: InvitationAccepted }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [failed, setFailed] = useState(false);
  const connect = async () => {
    try {
      await chooseDemoProfile(accepted.userId);
      await queryClient.resetQueries();
      void navigate('/inventaire', { replace: true });
    } catch {
      setFailed(true);
    }
  };
  return (
    <div className="ecran">
      <EnTete title="Compte créé" racine />
      <main className="ecran__contenu">
        <div className="pret-fait">
          <CircleCheckBig className="ep-icone pret-fait__icone" />
          <h2 className="titre-ecran sans-marge">{`Bienvenue, ${accepted.displayName}`}</h2>
          <p className="corps texte-doux sans-marge">
            Votre compte est créé et relié à votre fiche d&apos;emprunteur.
          </p>
        </div>
        {failed && (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">La connexion a échoué. Réessayez dans un instant.</p>
          </div>
        )}
      </main>
      <footer className="ecran__pied">
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          onClick={() => void connect()}
        >
          Se connecter
        </button>
      </footer>
    </div>
  );
}
