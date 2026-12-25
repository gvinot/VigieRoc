/**
 * Routes du contrat v0 (phase D, « Ressources du contrat v0 »). Les opérations d'écriture
 * s'ajoutent parcours par parcours ; elles exigent une clé d'idempotence.
 */
import { API_PREFIX } from './common';

export const ROUTES = {
  dashboardSummary: `${API_PREFIX}/dashboard/summary`,
  alerts: `${API_PREFIX}/alerts`,
  /** GET : liste filtrée (INV-01) ; POST : création d'un équipement (INV-03), idempotente. */
  equipmentList: `${API_PREFIX}/equipment`,
  /**
   * Décision du 12/12 (« Quantité à la création ») : POST, plusieurs unités du même modèle, la
   * route de création en série de la phase D. Ajoutée au contrat v0.
   */
  equipmentBatch: `${API_PREFIX}/equipment/batch`,
  /** GET : la fiche ; PATCH : « Modifier l'équipement » (décision du 16/12), dont compléter (H124). */
  equipment: `${API_PREFIX}/equipment/:id`,
  equipmentEvents: `${API_PREFIX}/equipment/:id/events`,
  /** OPS-02, ajoutée au contrat v0 le 02/12 pour le glissement. */
  /**
   * Section 4 : POST, retour de maintenance ([HYPOTHÈSE H46]). Ajoutée au contrat v0 : le départ
   * en maintenance se décide en P8, son retour n'avait pas de route.
   */
  equipmentMaintenanceReturn: `${API_PREFIX}/equipment/:id/maintenance-return`,
  equipmentNeighbors: `${API_PREFIX}/equipment/:id/neighbors`,
  /** Demande du 06/12 (H104) : POST, « Étiquette manquante ». Ajoutée au contrat v0. */
  equipmentLabelMissing: `${API_PREFIX}/equipment/:id/label-missing`,
  /** Demande du 06/12 (H103) : POST, une planche part à l'impression. Ajoutée au contrat v0. */
  labelPrints: `${API_PREFIX}/labels/prints`,
  /** Demande du 06/12 (H103) : POST, un code lu par la caméra. Ajoutée au contrat v0. */
  labelScans: `${API_PREFIX}/labels/scans`,
  scan: `${API_PREFIX}/scan/:code`,
  /** P5 : POST, emprunt perso ; P4 : emprunt d'une sortie officielle. */
  loans: `${API_PREFIX}/loans`,
  /**
   * P5 : POST, les réservations que le prêt perso entamerait, sans rien écrire ([PROPOSITION]
   * H112). Ajoutée au contrat v0, comme les autres aperçus.
   */
  loanPreview: `${API_PREFIX}/loans/preview`,
  /** P5, OPS-13 : GET, recherche d'emprunteurs, avec leur participation de l'exercice. */
  borrowers: `${API_PREFIX}/borrowers`,
  /** P5, OPS-13 : POST, participation de l'exercice (RM-18). */
  borrowerParticipations: `${API_PREFIX}/borrowers/:id/participations`,
  /**
   * OPS-10 : POST, déplacer des équipements vers un site et un emplacement, chacun accepté ou
   * refusé avec sa raison ; le mouvement groupé du panier (décision du 12/12). Ajoutée au contrat
   * v0.
   */
  movements: `${API_PREFIX}/movements`,
  /** P6 : POST, retour d'une liste de codes scannés (RM-21). */
  returns: `${API_PREFIX}/returns`,
  /**
   * P6, OPS-04 : POST, rattachement des codes scannés à leurs emprunts, sans rien écrire. Ajoutée
   * au contrat v0 pour afficher ce qui revient et ce qui manque avant de valider.
   */
  returnPreview: `${API_PREFIX}/returns/preview`,
  /** P7 : POST, enregistrer un contrôle (RM-05, RM-10, RM-30, Q40). */
  inspections: `${API_PREFIX}/inspections`,
  /**
   * P7, OPS-07 : POST, le résultat d'un contrôle avant de l'enregistrer, sans rien écrire. Ajoutée
   * au contrat v0 pour que l'écran affiche le résultat de l'API.
   */
  inspectionPreview: `${API_PREFIX}/inspections/preview`,
  /**
   * GET, un contrôle enregistré, ouvert depuis l'historique ([HYPOTHÈSE H107]). Ajoutée au
   * contrat v0.
   */
  inspection: `${API_PREFIX}/inspections/:id`,
  /** P7, OPS-11 : GET, les contrôles à faire. Ajoutée au contrat v0 pour la file de travail. */
  inspectionsDue: `${API_PREFIX}/inspections/due`,
  /** P7, OPS-07 : GET, la liste de points à appliquer à un équipement, ou le refus du contrôle. */
  equipmentInspectionTemplate: `${API_PREFIX}/equipment/:id/inspection-template`,
  /**
   * P8, OPS-11 : GET, les anomalies ouvertes (ajoutée au contrat v0 pour la file de travail) ;
   * OPS-08 : POST, signaler une anomalie depuis la fiche ([HYPOTHÈSE H55]).
   */
  anomalies: `${API_PREFIX}/anomalies`,
  /** P8, OPS-09 : GET, une anomalie et ce qu'on peut en décider. */
  anomaly: `${API_PREFIX}/anomalies/:id`,
  /** P8 : POST, l'une des quatre décisions (RM-05, RM-06, RM-15, section 4). */
  anomalyDecision: `${API_PREFIX}/anomalies/:id/decision`,
  /**
   * P8, OPS-11 : GET, les rebuts proposés, ajoutée au contrat v0 pour la file de travail ; POST : proposer le rebut d'un équipement en Fin de vie, sans
   * anomalie ([PROPOSITION du 07/12, H126]). Ajoutée au contrat v0.
   */
  disposals: `${API_PREFIX}/disposals`,
  disposal: `${API_PREFIX}/disposals/:id`,
  /** P8 : POST, valider ou refuser un rebut (RM-06, administrateur). */
  disposalApproval: `${API_PREFIX}/disposals/:id/approval`,
  /** P8 : POST, annuler un rebut validé, avec motif (RM-06). Ajoutée au contrat v0. */
  disposalCancellation: `${API_PREFIX}/disposals/:id/cancellation`,
  /**
   * P3 : GET, les sorties à venir, officielles et perso depuis le 08/12 (ajoutée au contrat v0 pour
   * la file) ; POST, créer une sortie officielle.
   */
  outings: `${API_PREFIX}/outings`,
  outing: `${API_PREFIX}/outings/:id`,
  /** P3 : POST, noter la validation par le président (RM-19). */
  outingApproval: `${API_PREFIX}/outings/:id/approval`,
  outingPresidentApproval: `${API_PREFIX}/outings/:id/president-approval`,
  /**
   * P4, OPS-01 en rafale : POST, le verdict de chaque code scanné pour la sortie, sans rien écrire.
   * Ajoutée au contrat v0, comme l'aperçu du retour : l'écran affiche ce que l'API répond.
   */
  outingHandoverPreview: `${API_PREFIX}/outings/:id/handover/preview`,
  /** P3 : POST, réserver des quantités par type, site et période (RM-27). */
  reservations: `${API_PREFIX}/reservations`,
  /**
   * GET, les quantités réservées sur les 30 prochains jours, par sortie, type et site : le bloc
   * derrière la tuile Réservés (demande du 06/12, H111). Ajoutée au contrat v0.
   */
  reservedQuantities: `${API_PREFIX}/reservations/upcoming`,
  /** P3 : GET, la disponibilité par type, site et période (RM-16, RM-27). */
  availability: `${API_PREFIX}/availability`,
  /**
   * Section 9 et phase D : POST, autoriser l'envoi d'une photo au stockage, par une adresse signée.
   * Ajoutée au contrat v0 pour les photos du prêt, de la remise, du signalement et du contrôle.
   */
  photoUploads: `${API_PREFIX}/photo-uploads`,
  sites: `${API_PREFIX}/sites`,
  /**
   * GET : le catalogue des modèles (INV-03) ; POST : créer un modèle, sur téléphone depuis la
   * décision du club du 06/12 (H116).
   */
  models: `${API_PREFIX}/models`,
  /** GET : les types ; POST : créer un type, sur téléphone (décision du club du 06/12, H117). */
  equipmentTypes: `${API_PREFIX}/equipment-types`,
  /**
   * Demande du 07/12 : PATCH, donner une liste de contrôle existante à un type EPI qui n'en a pas,
   * sur téléphone. Ajoutée au contrat v0.
   */
  equipmentType: `${API_PREFIX}/equipment-types/:id`,
  /**
   * Décision du 16/12 ([HYPOTHÈSE H217]) : POST, donner une durée de vie à un type EPI créé sur
   * téléphone, qui n'en a aucune. Ajoutée au contrat v0.
   */
  equipmentTypeLifespan: `${API_PREFIX}/equipment-types/:id/lifespan-rule`,
  /** GET : les catégories, pour un nouveau type. Ajoutée au contrat v0 (H117). */
  categories: `${API_PREFIX}/categories`,
  /** GET : les listes de contrôle existantes (phase D, P7), pour un nouveau type (H117). */
  inspectionTemplates: `${API_PREFIX}/inspection-templates`,
  /** INV-07 : GET, le nom du club imprimé sur les étiquettes (Q58). Ajoutée au contrat v0. */
  club: `${API_PREFIX}/club`,
  /**
   * Phase D, « Connexion » (D-27) : POST, ouvrir et fermer une session. Ces routes et celles des
   * comptes n'existent que dans l'API réelle : l'API simulée se connecte par choix d'un profil.
   * Elles n'ont pas de clé d'idempotence ([HYPOTHÈSE H253]).
   */
  signIn: `${API_PREFIX}/auth/sign-in`,
  signOut: `${API_PREFIX}/auth/sign-out`,
  /** Décision du 24/12 : GET, les comptes ; POST, en créer un (`users.manage`). */
  users: `${API_PREFIX}/users`,
  /** POST : désactiver un compte et fermer ses sessions. */
  userDeactivation: `${API_PREFIX}/users/:id/deactivation`,
  /** Q112, POST : le réactiver, avec ses rôles et un nouveau mot de passe provisoire. */
  userReactivation: `${API_PREFIX}/users/:id/reactivation`,
  /** PUT : lui attribuer des rôles. */
  userRoles: `${API_PREFIX}/users/:id/roles`,
  /** POST : lui remettre un mot de passe provisoire, aussi pour un mot de passe oublié. */
  userPasswordReset: `${API_PREFIX}/users/:id/password-reset`,
  me: `${API_PREFIX}/me`,
  /** POST : changer son mot de passe, seule action permise avec un mot de passe provisoire. */
  myPassword: `${API_PREFIX}/me/password`,
  /** Section 11 : GET, « Mon compte », ses réservations et ses emprunts en cours. */
  myAccount: `${API_PREFIX}/me/account`,
  /**
   * Décision du 12/12 : GET, les pastilles de nombre, ce qui attend une action de l'utilisateur
   * selon ses permissions. Ajoutée au contrat v0.
   */
  myTasks: `${API_PREFIX}/me/tasks`,
  /**
   * Décision du 12/12 (« Panier ») : GET, le panier de l'utilisateur ; DELETE, le vider. Ajoutée au
   * contrat v0.
   */
  myBasket: `${API_PREFIX}/me/basket`,
  /** POST : ajouter au panier, depuis la sélection, la fiche ou une rafale du scanner. */
  myBasketItems: `${API_PREFIX}/me/basket/items`,
  /** DELETE : retirer un équipement du panier. */
  myBasketItem: `${API_PREFIX}/me/basket/items/:code`,
  /**
   * P11 (section 11, validée le 07/12) : GET, les demandes à accepter, avec ce qu'il faut pour
   * décider (`reservation.approve`) ; POST, demander une réservation perso (`reservation.request`).
   */
  personalReservations: `${API_PREFIX}/personal-reservations`,
  /** P11, étape 3 : GET, le réservable pour une sortie perso, sur un site et une période. */
  personalAvailability: `${API_PREFIX}/personal-reservations/availability`,
  /**
   * Q78 ([PROPOSITION de Guillaume, 08/12]) : GET, la fiche d'une sortie perso, ouverte depuis
   * l'onglet Sorties. Ajoutée au contrat v0.
   */
  personalReservation: `${API_PREFIX}/personal-reservations/:id`,
  /** P11, étape 5 : POST, accepter avec le lieu d'emprunt, ou refuser avec un motif. */
  personalReservationDecision: `${API_PREFIX}/personal-reservations/:id/decision`,
  /**
   * Q73 (réponse du club du 12/12) : POST, annuler une réservation perso, par son adhérent ou par
   * le responsable du matériel, avec un motif. Ajoutée au contrat v0.
   */
  personalReservationCancellation: `${API_PREFIX}/personal-reservations/:id/cancellation`,
  /** Section 11 : POST, inviter un adhérent par son email (`users.manage`). */
  invitations: `${API_PREFIX}/invitations`,
  /** Section 11 : GET, l'invitation ouverte par son lien, sans compte. */
  invitation: `${API_PREFIX}/invitations/:token`,
  /** Section 11 : POST, l'inscription de l'adhérent invité. */
  invitationAcceptance: `${API_PREFIX}/invitations/:token/acceptance`,
  /** Section 11 : GET, la liste des diplômes du club. */
  qualificationTypes: `${API_PREFIX}/qualification-types`,
  /** Section 11 : GET, les adhérents et leur situation pour l'exercice. */
  members: `${API_PREFIX}/members`,
  /**
   * Décision du 08/12 : GET, l'historique d'emprunt d'un emprunteur (`borrower.read`), pour sa fiche
   * dans Plus › Adhérents (H172). Ajoutée au contrat v0.
   */
  borrowerLoans: `${API_PREFIX}/borrowers/:id/loans`,
  /** Section 11 : POST, noter la licence ou la cotisation payée (`membership.write`). */
  membershipPayments: `${API_PREFIX}/borrowers/:id/membership-payments`,
  demoProfiles: `${API_PREFIX}/demo/profiles`,
  demoProfile: `${API_PREFIX}/demo/profile`,
  demoReset: `${API_PREFIX}/demo/reset`,
} as const;

/** Remplace les paramètres « :nom » d'une route. */
export function route(template: string, params: Readonly<Record<string, string>> = {}): string {
  return template.replace(/:(\w+)/g, (_, name: string) => {
    const value = params[name];
    if (value === undefined) throw new Error(`Paramètre manquant : ${name}`);
    return encodeURIComponent(value);
  });
}
