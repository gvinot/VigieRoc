import { useId } from 'react';
import { EnTete } from '../ui/EnTete';
import { Marque, Symbole } from '../ui/Logo';
import { useRetour } from '../ui/retour';

interface Ligne {
  readonly sujet: string;
  readonly maintenant: string;
  readonly ensuite: string;
}

/**
 * Le tableau de la phase B, section 9, en langage simple (Q56). Il dit le prototype tel qu'il est :
 * ce que la section prévoit et qui n'est pas encore construit le dit (H76).
 */
const GROUPES: readonly { readonly titre: string; readonly lignes: readonly Ligne[] }[] = [
  {
    titre: 'Ce qui est réel',
    lignes: [
      {
        sujet: 'Écrans, recherche et filtres',
        maintenant: "Ce sont ceux de l'application.",
        ensuite: 'Inchangés.',
      },
      {
        sujet: 'Statuts, verdicts, dates limites et alertes',
        maintenant: "Calculés par les règles qui serviront dans l'application.",
        ensuite: 'Les mêmes règles, sur le serveur.',
      },
      {
        sujet: 'Scan des QR par la caméra',
        maintenant: 'Il lit les étiquettes du club.',
        ensuite: 'Inchangé.',
      },
      {
        sujet: 'Étiquettes QR',
        maintenant: "Une planche à imprimer, depuis la sélection de l'inventaire.",
        ensuite: 'Inchangées.',
      },
    ],
  },
  {
    titre: 'Ce qui est simulé',
    lignes: [
      {
        sujet: 'Les données',
        maintenant:
          "Fictives : équipements, personnes et sorties sont inventés. Vos saisies restent dans ce navigateur, sur cet appareil, jusqu'à « Réinitialiser la démonstration ».",
        ensuite: 'Les données du club, enregistrées en ligne et les mêmes sur tous les appareils.',
      },
      {
        sujet: 'La connexion',
        maintenant:
          'Vous choisissez un profil dans Plus : lecteur, éditeur, trésorier ou administrateur, habilité EPI ou non.',
        ensuite: 'Une vraie connexion, un compte par personne.',
      },
      {
        sujet: 'Les emails',
        maintenant: "Aucun n'est envoyé : l'application en montre l'aperçu.",
        ensuite: 'Envoyés pour de bon.',
      },
      {
        sujet: 'Les photos',
        maintenant: 'Prises et affichées, effacées par la réinitialisation.',
        ensuite: 'Conservées en ligne.',
      },
    ],
  },
  {
    titre: 'Pas encore dans le prototype',
    lignes: [
      {
        sujet: 'Les notifications',
        maintenant: "Reportées : les alertes restent sur l'Accueil.",
        ensuite: 'Des notifications sur le téléphone et des emails.',
      },
      {
        sujet: "L'export de la fiche de vie",
        maintenant: "Prévu par l'impression du navigateur, en PDF.",
        ensuite: 'Un document produit par le serveur.',
      },
      {
        sujet: "L'import Excel",
        maintenant: 'Prévu avec un fichier exemple.',
        ensuite: "L'import du registre du club.",
      },
    ],
  },
];

function Groupe({ titre, lignes }: (typeof GROUPES)[number]) {
  const id = useId();
  return (
    <section className="plus__section" aria-labelledby={id}>
      <h2 id={id} className="titre-section sans-marge">
        {titre}
      </h2>
      <ul className="a-propos__liste">
        {lignes.map((l) => (
          <li key={l.sujet} className="a-propos__ligne">
            <p className="corps-fort sans-marge">{l.sujet}</p>
            <p className="corps sans-marge">{l.maintenant}</p>
            <p className="legende texte-doux sans-marge">Ensuite : {l.ensuite}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** « À propos de la démonstration » : depuis le bandeau et depuis Plus (Q56). */
export function AProposScreen() {
  const back = useRetour();
  return (
    <div className="ecran">
      <EnTete title="À propos de la démonstration" onBack={back} />
      <main className="ecran__contenu">
        {/* Le nom écrit en grand, avec le symbole (décision du club du 06/12, design system Logo). */}
        <div className="a-propos__marque">
          <Symbole className="a-propos__symbole" />
          <Marque />
        </div>
        <p className="corps sans-marge">
          PeakMat vous est présenté avec des données fictives. Ce que vous enregistrez reste dans ce
          navigateur, même après sa fermeture, jusqu&apos;à ce que vous réinitialisiez la
          démonstration depuis Plus.
        </p>
        <p className="corps sans-marge">
          Les situations des données fictives sont calculées pour le jour où la démonstration
          démarre. Les jours suivants, le temps passe pour elles comme pour un vrai parc : des
          contrôles arrivent à échéance, des emprunts deviennent en retard. La réinitialisation les
          recale sur le jour même.
        </p>
        {GROUPES.map((g) => (
          <Groupe key={g.titre} {...g} />
        ))}
      </main>
    </div>
  );
}
