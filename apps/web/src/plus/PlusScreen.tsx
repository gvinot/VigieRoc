import type { Role } from '@app/domain';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { chooseDemoProfile, resetDemo, useDemoProfiles, useMe } from '../api/queries';
import { ADHERENTS_HREF } from '../adherents/AdherentsScreen';
import { A_PROPOS_HREF } from '../demo/BandeauDemo';
import { DIAGNOSTIC_CAMERA_HREF } from './DiagnosticCamera';
import { chooseTheme, readThemeChoice, type ThemeChoice } from '../theme';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { QuitterSaisie } from '../ui/QuitterSaisie';

/** Les six rôles par défaut (phase B section 7, révision 119, validé le 07/12). */
const ROLE_LABELS: Readonly<Record<Role, string>> = {
  administrator: 'Administrateur',
  president: 'Président',
  equipment_manager: 'Responsable du matériel',
  instructor: 'Encadrant',
  treasurer: 'Trésorier',
  member: 'Adhérent',
};

/** « Trésorier et encadrant » : les rôles cumulés (phase B section 7). */
export function rolesText(roles: readonly Role[]): string {
  const [first, ...others] = roles.map((r) => ROLE_LABELS[r]);
  if (first === undefined) return 'Aucun rôle';
  const last = others.pop();
  if (last === undefined) return first;
  return `${[first, ...others.map((l) => l.toLowerCase())].join(', ')} et ${last.toLowerCase()}`;
}

const THEME_LABELS: Readonly<Record<ThemeChoice, string>> = {
  system: 'Comme le téléphone',
  clair: 'Clair',
  sombre: 'Sombre',
};

/**
 * L'espace « Plus », sur téléphone (phase B section 2). Le prototype n'y met ni la Finance, hors
 * prototype, ni les Paramètres du club, sur ordinateur seulement ([HYPOTHÈSE H60]) : le profil
 * (PAR-10), « À propos de la démonstration » (Q56), la connexion simulée et la réinitialisation
 * de la démonstration (section 9), le thème.
 */
export function PlusScreen() {
  return (
    <div className="ecran">
      <EnTete title="Plus" racine />
      <main className="ecran__contenu">
        <MonProfil />
        <Adherents />
        <APropos />
        <ProfilDemonstration />
        <Reinitialisation />
        <Theme />
        <Diagnostic />
      </main>
      <BarreNavigation current="plus" />
    </div>
  );
}

/** Une section titrée de l'espace « Plus ». */
function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="plus__section" aria-labelledby={id}>
      <h2 id={id} className="titre-section sans-marge">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * PAR-10 · Mon profil, en version simplifiée : qui est connecté, ses rôles et son habilitation
 * EPI, et l'aide à l'installation sur l'écran d'accueil. [HYPOTHÈSE H61] Sans notifications dans le
 * prototype (section 9), il n'y a pas encore de préférences à régler.
 */
function MonProfil() {
  const me = useMe().data;
  return (
    <Section title="Mon profil">
      {me ? (
        <dl className="ep-liste" aria-label="Mon profil">
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Nom</dt>
            <dd className="ep-liste__valeur etiquette">{me.displayName}</dd>
          </div>
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Rôles</dt>
            <dd className="ep-liste__valeur etiquette">{rolesText(me.roles)}</dd>
          </div>
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Habilitation EPI</dt>
            <dd className="ep-liste__valeur etiquette">
              {me.ppeQualified ? 'Habilité' : 'Non habilité'}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="corps texte-doux sans-marge" role="status">
          Chargement du profil…
        </p>
      )}
      <p className="corps sans-marge">
        Pour ouvrir PeakMat comme une application, ajoutez-le à l&apos;écran d&apos;accueil. Sur
        iPhone : Partager, puis « Sur l&apos;écran d&apos;accueil ». Sur Android : le menu du
        navigateur, puis « Ajouter à l&apos;écran d&apos;accueil ».
      </p>
      <p className="legende texte-doux sans-marge">
        Préférences de notification : les notifications ne sont pas dans le prototype.
      </p>
    </Section>
  );
}

/**
 * Section 11 ([HYPOTHÈSE H160]) : la liste des adhérents, pour noter licences et cotisations
 * (`membership.write`) ou inviter un adhérent (`users.manage`).
 */
function Adherents() {
  const permissions = useMe().data?.permissions ?? [];
  if (!permissions.includes('membership.write') && !permissions.includes('users.manage')) {
    return null;
  }
  return (
    <Section title="Adhérents">
      <p className="corps texte-doux sans-marge">
        Licence et cotisation de l&apos;exercice, invitations à créer un compte.
      </p>
      <Link className="lien-action corps-fort" to={ADHERENTS_HREF}>
        Adhérents
        <ChevronRight className="ep-icone" aria-hidden="true" />
      </Link>
    </Section>
  );
}

/** Le tableau de la section 9 en langage simple, comme depuis le bandeau (Q56). */
function APropos() {
  return (
    <Section title="À propos de la démonstration">
      <p className="corps texte-doux sans-marge">
        Les données sont fictives. Ce qui fonctionne déjà, ce qui est simulé, ce qui vient ensuite :
      </p>
      <Link className="lien-action corps-fort" to={A_PROPOS_HREF}>
        Ce qui est réel, ce qui est simulé
        <ChevronRight className="ep-icone" aria-hidden="true" />
      </Link>
    </Section>
  );
}

/**
 * La connexion simulée (phase B section 9) : un des profils fictifs, chacun avec ce que son
 * rôle permet. L'API répond ensuite comme pour ce profil ; toutes les lectures sont refaites.
 */
function ProfilDemonstration() {
  const queryClient = useQueryClient();
  const me = useMe().data;
  const profiles = useDemoProfiles().data ?? [];
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const choose = async (userId: string) => {
    setPending(true);
    setFailed(false);
    try {
      await chooseDemoProfile(userId);
      await queryClient.resetQueries();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  };

  return (
    <Section title="Profil de démonstration">
      <p className="corps texte-doux sans-marge">
        La connexion est simulée : choisissez qui utilise l&apos;application.
      </p>
      <div className="plus__profils" role="radiogroup" aria-label="Profil de démonstration">
        {profiles.map((p) => (
          <label key={p.id} className="ep-choix">
            <input
              type="radio"
              name="profil-demonstration"
              checked={me?.id === p.id}
              disabled={pending}
              onChange={() => void choose(p.id)}
            />
            <span className="ep-choix__textes">
              <span className="corps-fort">{p.displayName}</span>
              <span className="ep-choix__aide legende">{p.description}</span>
            </span>
          </label>
        ))}
      </div>
      {failed && (
        <div className="ep-message ep-message--stop" role="alert">
          <p className="corps sans-marge">
            Le profil n&apos;a pas pu être changé. Réessayez dans un instant.
          </p>
        </div>
      )}
    </Section>
  );
}

/** Le bouton de réinitialisation (phase B section 9), après confirmation. */
function Reinitialisation() {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [state, setState] = useState<'idle' | 'pending' | 'done' | 'failed'>('idle');

  const reset = async () => {
    setConfirming(false);
    setState('pending');
    try {
      await resetDemo();
      await queryClient.resetQueries();
      setState('done');
    } catch {
      setState('failed');
    }
  };

  return (
    <Section title="Réinitialiser la démonstration">
      <p className="corps sans-marge">
        Vos saisies restent dans ce navigateur, même après sa fermeture. La réinitialisation revient
        aux données fictives du jour : emprunts, contrôles, photos et autres saisies sont effacés,
        et le profil par défaut revient.
      </p>
      <button
        type="button"
        className="ep-bouton ep-bouton--pleine corps-fort"
        disabled={state === 'pending'}
        onClick={() => {
          setConfirming(true);
        }}
      >
        Réinitialiser la démonstration
      </button>
      {state === 'done' && (
        <p className="corps sans-marge" role="status">
          Démonstration réinitialisée.
        </p>
      )}
      {state === 'failed' && (
        <div className="ep-message ep-message--stop" role="alert">
          <p className="corps sans-marge">
            La démonstration n&apos;a pas pu être réinitialisée. Réessayez dans un instant.
          </p>
        </div>
      )}
      {confirming && (
        <QuitterSaisie
          title="Réinitialiser la démonstration ?"
          stayLabel="Garder les données"
          leaveLabel="Réinitialiser"
          onStay={() => {
            setConfirming(false);
          }}
          onLeave={() => void reset()}
        >
          Toutes les saisies de la démonstration seront effacées.
        </QuitterSaisie>
      )}
    </Section>
  );
}

/**
 * Décision du 07/12 ([HYPOTHÈSE H142]) : ce que la caméra a obtenu, pour comprendre un scan qui
 * ne lit pas sur un téléphone donné.
 */
function Diagnostic() {
  return (
    <Section title="Diagnostic de la caméra">
      <p className="corps texte-doux sans-marge">
        La caméra choisie, sa résolution, sa mise au point et le temps d&apos;une lecture, à copier
        et envoyer si le scan lit mal.
      </p>
      <Link className="lien-action corps-fort" to={DIAGNOSTIC_CAMERA_HREF}>
        Diagnostic de la caméra
        <ChevronRight className="ep-icone" aria-hidden="true" />
      </Link>
    </Section>
  );
}

/** Thème clair ou sombre ([HYPOTHÈSE H62]) : par défaut, celui du téléphone (design system). */
function Theme() {
  const [choice, setChoice] = useState<ThemeChoice>(readThemeChoice);
  return (
    <Section title="Thème">
      <div className="ep-selecteur ep-selecteur--compact" role="group" aria-label="Thème">
        {(Object.keys(THEME_LABELS) as ThemeChoice[]).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={choice === c}
            onClick={() => {
              chooseTheme(c);
              setChoice(c);
            }}
          >
            {THEME_LABELS[c]}
          </button>
        ))}
      </div>
    </Section>
  );
}
