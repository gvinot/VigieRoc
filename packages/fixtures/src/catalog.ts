/**
 * Référentiels du jeu fictif : catégories, types, fabricants, modèles, règles, checklists, sites,
 * utilisateurs et emprunteurs. Tout est inventé ; les fabricants s'appellent « Fabricant A » à
 * « Fabricant D » pour qu'aucune règle ne passe pour celle d'une vraie marque.
 */
import {
  DEFAULT_OUTING_MARGIN_DAYS,
  DEFAULT_REQUEST_EXPIRY_DAYS,
  addMonths,
  isoDate,
  type IsoDate,
  type PlaceColor,
} from '@app/domain';
import type {
  BorrowerRow,
  CategoryRow,
  ClubSettingsRow,
  EquipmentTypeRow,
  InspectionTemplateRow,
  LifespanRuleRow,
  LocationRow,
  ManufacturerRow,
  ModelComponentRow,
  ModelRow,
  QualificationTypeRow,
  SiteRow,
  UserRow,
} from './model';

/** Paramètres du club pour la démonstration. */
export const DEMO_SETTINGS: ClubSettingsRow = {
  clubName: 'Club de démonstration',
  fiscalYearStartMonth: 10,
  // Montant de démonstration : le club le saisira dans ses paramètres (PAR-09).
  participationAmountCents: 3000,
  obsolescenceN1Months: 12,
  obsolescenceN2Months: 24,
  inspectionSoonDays: 30,
  // Q44 : aucune valeur dans les sources ; 30 jours pour la démonstration.
  longLoanDays: 30,
  reminderDaysBeforeDue: 2,
  nearEndOfLifeDays: 15,
  scanRequired: false,
  // Q28 : 3 ans après le dernier emprunt par défaut, paramétrable [VALIDÉ le 03/12].
  borrowerRetentionYears: 3,
  // [HYPOTHÈSE H113] « Marge avant une sortie » : 0 jour par défaut, à confirmer par le club (Q62).
  outingMarginDays: DEFAULT_OUTING_MARGIN_DAYS,
  // Q67 : [PROPOSITION, phase B section 11] 7 jours par défaut, paramètre du club.
  reservationRequestExpiryDays: DEFAULT_REQUEST_EXPIRY_DAYS,
};

/**
 * Q22 : les listes de contrôle viennent des recommandations EPI de la FFME de 2009, en attendant
 * la liste officielle de la FFCAM. Les libellés sont ceux de docs/listes-controle.md.
 */
export const FFME_SOURCE = 'Recommandations EPI FFME 2009';

/** Le point commun aux équipements textiles (FFME, p. 9-10), en dernier de chaque liste. */
const TEXTILE_COMMON = 'Ni produit chimique ni chaleur anormale connus';
const CORROSION = 'Pas de corrosion';
const CORE_NEVER_VISIBLE = 'Âme jamais visible';
const ENDS_BONDED = 'Extrémités : âme et gaine solidaires';
const SHEATH_NOT_BURNT = 'Gaine : aucune brûlure qui la rigidifie';
const EVEN_SUPPLENESS = 'Souplesse régulière, sans hernie';
const SEAMS = 'Coutures : ni coupure ni brûlure';
const WORKS = 'Fonctionne correctement';
const NO_CRACK = 'Ni fissure ni déformation';
const NORMAL_WEAR = 'Usure normale';

/** Baudrier, section « Harnais » (p. 14). Validée le 03/12. */
export const HARNESS_POINTS = [
  "Points d'encordement : ni coupure ni brûlure",
  'Sangles porteuses : ni coupure ni brûlure',
  'Coutures de sécurité : ni coupure ni brûlure',
  'Bouclerie : ni déformation ni fissure',
  'Boucles : fermeture et réglage corrects',
  'Aucune pièce manquante',
  TEXTILE_COMMON,
] as const;

/** Casque, section « Casques » (p. 12). Validée le 03/12. */
const HELMET_POINTS = [
  'Calotte : ni fissure ni déformation',
  'Jugulaire : fermeture fiable',
  'Réglage complet, rembourrage présent',
  'Sangles : ni coupure ni brûlure',
  SEAMS,
  TEXTILE_COMMON,
] as const;

/** Corde à simple, section « Cordes » (p. 13). Validée le 03/12. */
const ROPE_POINTS = [
  'Marquage du type et de la longueur présent',
  CORE_NEVER_VISIBLE,
  ENDS_BONDED,
  SHEATH_NOT_BURNT,
  EVEN_SUPPLENESS,
  TEXTILE_COMMON,
] as const;

/** Mousqueton de dégaine, section « Connecteurs » (p. 13) : il ne se verrouille pas. Validée le 03/12. */
export const CARABINER_POINTS = [
  "Doigt : revient seul et s'accroche bien au corps",
  'Axe du doigt : ni jeu ni dessertissage',
  'Corps : ni fissure, ni usure, ni entaille',
  CORROSION,
] as const;

/** Sangle de dégaine, section « Sangles et anneaux » (p. 15). Validée le 03/12. */
const SLING_POINTS = ['Sangle : ni coupure ni brûlure', SEAMS, TEXTILE_COMMON] as const;

export function buildCatalog(id: () => string, today: IsoDate) {
  const categories = {
    climbing: { id: id(), name: 'Escalade', order: 1 },
    snow: { id: id(), name: 'Neige et avalanche', order: 2 },
  } satisfies Record<string, CategoryRow>;

  // Les identifiants des modèles de contrôle, tirés avant ceux des types qui les visent ; leurs
  // points, plus bas, visent des types de composants.
  const templateIds = { harness: id(), helmet: id(), rope: id(), quickdraw: id() };

  const type = (
    code: string,
    name: string,
    categoryId: string,
    extra: Partial<EquipmentTypeRow> & Pick<EquipmentTypeRow, 'isPpe' | 'loanMode'>,
  ): EquipmentTypeRow => ({
    id: id(),
    code,
    name,
    categoryId,
    unit: 'piece',
    tracksLength: false,
    ...extra,
  });
  const types = {
    BAU: type('BAU', 'Baudrier', categories.climbing.id, {
      isPpe: true,
      loanMode: 'personal_allowed',
      inspectionTemplateId: templateIds.harness,
    }),
    CAS: type('CAS', 'Casque', categories.climbing.id, {
      isPpe: true,
      loanMode: 'personal_allowed',
      inspectionTemplateId: templateIds.helmet,
    }),
    // Le prêt P5 des maquettes refuse une corde « réservée aux sorties officielles ».
    COR: type('COR', 'Corde à simple', categories.climbing.id, {
      isPpe: true,
      loanMode: 'official_outing',
      tracksLength: true,
      inspectionTemplateId: templateIds.rope,
    }),
    DEG: type('DEG', 'Dégaine', categories.climbing.id, {
      isPpe: true,
      loanMode: 'official_outing',
      inspectionTemplateId: templateIds.quickdraw,
    }),
    // Composants : contrôlés avec leur dégaine (P7), jamais prêtés seuls (RM-29).
    MOU: type('MOU', 'Mousqueton', categories.climbing.id, {
      isPpe: true,
      loanMode: 'not_loanable',
    }),
    SAN: type('SAN', 'Sangle de dégaine', categories.climbing.id, {
      isPpe: true,
      loanMode: 'not_loanable',
    }),
    // Le club dira si le DVA est suivi comme un EPI : ici, non (donnée de démonstration).
    DVA: type('DVA', 'DVA', categories.snow.id, { isPpe: false, loanMode: 'personal_allowed' }),
    RAQ: type('RAQ', 'Raquettes', categories.snow.id, {
      isPpe: false,
      loanMode: 'personal_allowed',
      unit: 'pair',
    }),
  } satisfies Record<string, EquipmentTypeRow>;

  // Listes de contrôle (Q22), validées par le club le 03/12 : docs/listes-controle.md.
  const template = (
    templateId: string,
    name: string,
    items: readonly (string | readonly [string, EquipmentTypeRow])[],
  ): InspectionTemplateRow => ({
    id: templateId,
    name,
    version: 1,
    periodMonths: 12,
    sourceLabel: FFME_SOURCE,
    items: items.map((item, i) =>
      typeof item === 'string'
        ? { order: i + 1, label: item }
        : { order: i + 1, label: item[0], componentTypeId: item[1].id },
    ),
  });
  const templates = {
    harness: template(templateIds.harness, 'Baudrier', HARNESS_POINTS),
    helmet: template(templateIds.helmet, 'Casque', HELMET_POINTS),
    rope: template(templateIds.rope, 'Corde à simple', ROPE_POINTS),
    // P7, étape 5 : la liste de la dégaine couvre ses trois composants, chacun avec la sienne.
    quickdraw: template(templateIds.quickdraw, 'Dégaine et ses trois composants', [
      ...CARABINER_POINTS.map((p) => [p, types.MOU] as const),
      ...SLING_POINTS.map((p) => [p, types.SAN] as const),
    ]),
  } satisfies Record<string, InspectionTemplateRow>;

  const manufacturers = {
    A: { id: id(), name: 'Fabricant A', country: 'FR' },
    B: { id: id(), name: 'Fabricant B', country: 'FR' },
    C: { id: id(), name: 'Fabricant C', country: 'FR' },
    D: { id: id(), name: 'Fabricant D', country: 'FR' },
  } satisfies Record<string, ManufacturerRow>;

  const model = (
    m: ManufacturerRow,
    t: EquipmentTypeRow,
    reference: string,
    name: string,
    extra: Partial<ModelRow> = {},
  ): ModelRow => ({ id: id(), manufacturerId: m.id, typeId: t.id, reference, name, ...extra });
  const models = {
    harnessS: model(manufacturers.A, types.BAU, 'BR-S', 'Baudrier réglable, taille S', {
      replacementPriceCents: 6500,
    }),
    harnessM: model(manufacturers.A, types.BAU, 'BR-M', 'Baudrier réglable, taille M', {
      replacementPriceCents: 6500,
    }),
    harnessL: model(manufacturers.A, types.BAU, 'BR-L', 'Baudrier réglable, taille L', {
      replacementPriceCents: 6500,
    }),
    // S10 et RM-28 : ce modèle est réservé aux sorties officielles.
    harnessChild: model(manufacturers.A, types.BAU, 'BC-E', 'Baudrier complet, enfant', {
      loanModeOverride: 'official_outing',
      replacementPriceCents: 7900,
    }),
    helmet: model(manufacturers.B, types.CAS, 'CE-U', "Casque d'escalade, taille unique", {
      replacementPriceCents: 5900,
    }),
    rope60: model(manufacturers.C, types.COR, 'CS-60', 'Corde à simple, 60 m', {
      lengthM: 60,
      replacementPriceCents: 16900,
    }),
    rope70: model(manufacturers.C, types.COR, 'CS-70', 'Corde à simple, 70 m', {
      lengthM: 70,
      replacementPriceCents: 18900,
    }),
    quickdraw: model(manufacturers.A, types.DEG, 'DG-12', 'Dégaine 12 cm', {
      replacementPriceCents: 1800,
    }),
    carabinerBolt: model(manufacturers.A, types.MOU, 'MP-1', 'Mousqueton côté point'),
    carabinerRope: model(manufacturers.A, types.MOU, 'MC-1', 'Mousqueton côté corde'),
    sling: model(manufacturers.A, types.SAN, 'SD-12', 'Sangle de dégaine 12 cm'),
    transceiver: model(manufacturers.D, types.DVA, 'DV-3', 'DVA trois antennes', {
      replacementPriceCents: 32000,
    }),
    snowshoes: model(manufacturers.D, types.RAQ, 'RQ-1', 'Raquettes à neige', {
      replacementPriceCents: 13900,
    }),
  } satisfies Record<string, ModelRow>;

  const modelComponents: ModelComponentRow[] = [
    { setModelId: models.quickdraw.id, componentModelId: models.carabinerBolt.id, quantity: 1 },
    { setModelId: models.quickdraw.id, componentModelId: models.carabinerRope.id, quantity: 1 },
    { setModelId: models.quickdraw.id, componentModelId: models.sling.id, quantity: 1 },
  ];

  const source = 'Notice du fabricant (données de démonstration)';
  const rule = (
    m: ManufacturerRow,
    t: EquipmentTypeRow,
    durations: LifespanRuleRow['durations'],
  ): LifespanRuleRow => ({
    id: id(),
    source: 'manufacturer',
    sourceLabel: source,
    scope: { level: 'manufacturer_type', manufacturerId: m.id, typeId: t.id },
    durations,
    validFrom: isoDate('2000-01-01'),
  });
  const lifespanRules: LifespanRuleRow[] = [
    rule(manufacturers.A, types.BAU, { fromManufactureMonths: 120 }),
    rule(manufacturers.A, types.SAN, { fromManufactureMonths: 120 }),
    // Q42 : durée de vie illimitée selon la notice.
    rule(manufacturers.A, types.MOU, 'unlimited'),
    rule(manufacturers.B, types.CAS, { fromManufactureMonths: 120 }),
    rule(manufacturers.C, types.COR, { fromManufactureMonths: 120, fromFirstUseMonths: 60 }),
  ];

  // Q48 (répondue le 03/12) : les six sites et les quatre emplacements du registre du club, dans
  // son ordre. Couleurs de la planche « Couleurs des lieux » (H39). H59 corrigée par le club le
  // 05/12 : le jaune de la ligne Aplemont est celui du Coffre seul ; le site prend l'indigo.
  // Décision du club du 06/12 (RM-03 restreint) : Aplemont et Louis Blanc prêtent du matériel,
  // les quatre autres sites non.
  const site = (name: string, color: PlaceColor, lendsEquipment: boolean): SiteRow => ({
    id: id(),
    name,
    color,
    lendsEquipment,
  });
  const sites = {
    aplemont: site('Aplemont', 'indigo', true),
    louisBlanc: site('Louis Blanc', 'sarcelle', true),
    descartes: site('Descartes', 'moutarde', false),
    gonneville: site('Gonneville-la-Mallet', 'lavande', false),
    saintJo: site('Saint Jo', 'mousse', false),
    simoneVeil: site('Simone Veil', 'framboise', false),
  } satisfies Record<string, SiteRow>;
  const location = (at: SiteRow, name: string, color: PlaceColor): LocationRow => ({
    id: id(),
    siteId: at.id,
    name,
    color,
  });
  const locations = {
    apChest: location(sites.aplemont, 'Coffre', 'ocre'),
    apStore: location(sites.aplemont, 'Local matériel', 'ardoise'),
    lbCupboard: location(sites.louisBlanc, 'Placard sortie', 'vieux-rose'),
    dsTrunk: location(sites.descartes, 'Malle ouverture', 'prune'),
  } satisfies Record<string, LocationRow>;

  const since = (months: number) => ({ grantedOn: addMonths(today, -months) });
  const user = (
    displayName: string,
    email: string,
    roles: UserRow['roles'],
    qualifications: UserRow['qualifications'],
    demoDescription: string,
  ): UserRow => ({ id: id(), displayName, email, roles, qualifications, demoDescription });
  // Les six rôles par défaut (validé le 07/12), un profil chacun ; B. Morel cumule (S15, D-11).
  // L'ordre ne change pas : aucun identifiant ne bouge. M. Garnier, le président qui valide les
  // sorties, prend la place de L. Petit ([HYPOTHÈSE H146]).
  const users = {
    roux: user(
      'A. Roux',
      'a.roux@exemple.invalid',
      ['equipment_manager'],
      [since(36)],
      "Responsable du matériel, habilité EPI : équipements, étiquettes, prêts, sorties, contrôles, l'onglet Rebuts.",
    ),
    martin: user(
      'C. Martin',
      'c.martin@exemple.invalid',
      ['instructor'],
      [since(36)],
      "Encadrant, habilité EPI : prêts, retours, sorties, contrôles et décisions ; ne crée pas d'équipement.",
    ),
    garnier: user(
      'M. Garnier',
      'm.garnier@exemple.invalid',
      ['president'],
      [],
      'Président : consulte tout, valide lui-même une sortie officielle en attente.',
    ),
    leroy: user(
      'A. Leroy',
      'a.leroy@exemple.invalid',
      ['administrator'],
      [],
      'Administrateur : valide les rebuts et gère les comptes. Sans habilitation EPI.',
    ),
    durand: user(
      'J. Durand',
      'j.durand@exemple.invalid',
      ['member'],
      [],
      'Adhérent : consulte et signale une anomalie ; ne voit ni emprunteurs ni prix.',
    ),
    morel: user(
      'B. Morel',
      'b.morel@exemple.invalid',
      ['treasurer', 'instructor'],
      [],
      'Trésorier et encadrant, sans habilitation EPI (S15) : prête, voit la finance, ne contrôle pas.',
    ),
  } satisfies Record<string, UserRow>;

  const borrower = (
    firstName: string,
    lastName: string,
    kind: BorrowerRow['kind'],
    withEmail: boolean,
  ): BorrowerRow => {
    // [HYPOTHÈSE H158] Un emprunteur du jeu est majeur (glossaire) : le club l'a confirmé en le
    // créant. Seul un adhérent inscrit coche lui-même « Je suis majeur » (section 11).
    const base = { id: id(), firstName, lastName, kind, adultConfirmedOn: addMonths(today, -14) };
    if (!withEmail) return base;
    const slug = `${firstName}.${lastName}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    return { ...base, email: `${slug}@exemple.invalid`, emailInformedOn: addMonths(today, -14) };
  };
  const borrowers = {
    lea: borrower('Léa', 'Bernard', 'member', true),
    paul: borrower('Paul', 'Lemoine', 'instructor', true),
    hugo: borrower('Hugo', 'Lambert', 'member', true),
    ines: borrower('Inès', 'Robin', 'member', false),
    claire: borrower('Claire', 'Fournier', 'instructor', true),
    julien: borrower('Julien', 'Roche', 'instructor', true),
    laura: borrower('Laura', 'Arnaud', 'instructor', false),
    thomas: borrower('Thomas', 'Perrin', 'member', true),
    manon: borrower('Manon', 'Dupuis', 'member', true),
    lucas: borrower('Lucas', 'Mercier', 'member', false),
    sarah: borrower('Sarah', 'Leclerc', 'member', true),
    antoine: borrower('Antoine', 'Marchand', 'member', false),
    juliette: borrower('Juliette', 'Colin', 'member', true),
    maxime: borrower('Maxime', 'Barbier', 'member', true),
    romain: borrower('Romain', 'Giraud', 'member', false),
    pauline: borrower('Pauline', 'Rey', 'member', true),
    kevin: borrower('Kevin', 'Masson', 'member', false),
    marie: borrower('Marie', 'Fontaine', 'member', true),
    nicolas: borrower('Nicolas', 'Caron', 'member', true),
    alice: borrower('Alice', 'Picard', 'member', false),
    theo: borrower('Théo', 'Renard', 'member', true),
    lucie: borrower('Lucie', 'Brun', 'member', true),
    quentin: borrower('Quentin', 'Lemaire', 'member', false),
    margaux: borrower('Margaux', 'Noël', 'member', true),
    zoe: borrower('Zoé', 'Lacroix', 'member', true),
  } satisfies Record<string, BorrowerRow>;

  // --- Types ajoutés le 03/12 (docs/listes-controle.md) ---------------------------------------
  // Codes de type LON, CDL, DES, FRE et MVR [VALIDÉ le 05/12] par le club. Listes validées par le
  // club le 04/12. Créés après le reste : les identifiants d'avant
  // ne bougent pas.
  const addedIds = {
    lanyard: id(),
    cord: id(),
    descender: id(),
    belayDevice: id(),
    lockingCarabiner: id(),
  };
  // [HYPOTHÈSE] Données de démonstration : ces EPI s'empruntent en prêt perso, comme le baudrier.
  const added = (code: string, name: string, templateId: string) =>
    type(code, name, categories.climbing.id, {
      isPpe: true,
      loanMode: 'personal_allowed',
      inspectionTemplateId: templateId,
    });
  const addedTypes = {
    LON: added('LON', 'Longe', addedIds.lanyard),
    CDL: added('CDL', 'Cordelette', addedIds.cord),
    DES: added('DES', 'Descendeur', addedIds.descender),
    FRE: added('FRE', "Frein d'assurage", addedIds.belayDevice),
    MVR: added('MVR', 'Mousqueton à verrouillage', addedIds.lockingCarabiner),
  } satisfies Record<string, EquipmentTypeRow>;
  const addedTemplates = {
    // Section « Longes », p. 15.
    lanyard: template(addedIds.lanyard, 'Longe', [
      'Sangle ou corde : ni coupure ni brûlure',
      SEAMS,
      CORE_NEVER_VISIBLE,
      ENDS_BONDED,
      SHEATH_NOT_BURNT,
      TEXTILE_COMMON,
    ]),
    // Section « Cordelettes », p. 13.
    cord: template(addedIds.cord, 'Cordelette', [
      CORE_NEVER_VISIBLE,
      ENDS_BONDED,
      SHEATH_NOT_BURNT,
      EVEN_SUPPLENESS,
      TEXTILE_COMMON,
    ]),
    // Section « Descendeurs », p. 14.
    descender: template(addedIds.descender, 'Descendeur', [
      'Complet : aucun élément manquant',
      WORKS,
      NO_CRACK,
      NORMAL_WEAR,
      CORROSION,
    ]),
    // Section « Freins d'assurage », p. 14.
    belayDevice: template(addedIds.belayDevice, "Frein d'assurage", [
      WORKS,
      NO_CRACK,
      NORMAL_WEAR,
      CORROSION,
    ]),
    // Section « Connecteurs », p. 13 : les points du mousqueton de dégaine, plus le verrouillage.
    lockingCarabiner: template(addedIds.lockingCarabiner, 'Mousqueton à verrouillage', [
      ...CARABINER_POINTS,
      'Verrouillage : se ferme à fond, sans aide',
    ]),
  } satisfies Record<string, InspectionTemplateRow>;
  const addedModels = {
    lanyard: model(manufacturers.A, addedTypes.LON, 'LG-2', 'Longe double', {
      replacementPriceCents: 3500,
    }),
    cord: model(manufacturers.C, addedTypes.CDL, 'CD-7', 'Cordelette 7 mm, 5 m', {
      replacementPriceCents: 1200,
    }),
    descender: model(manufacturers.B, addedTypes.DES, 'DS-8', 'Descendeur en huit', {
      replacementPriceCents: 2500,
    }),
    belayDevice: model(manufacturers.B, addedTypes.FRE, 'FA-T', "Frein d'assurage tube", {
      replacementPriceCents: 2900,
    }),
    lockingCarabiner: model(
      manufacturers.A,
      addedTypes.MVR,
      'MV-H',
      'Mousqueton à verrouillage, à vis',
      { replacementPriceCents: 1400 },
    ),
  } satisfies Record<string, ModelRow>;
  // Durées de vie de démonstration, comme les autres : textile 10 ans, métal illimité (Q42).
  const addedLifespanRules: LifespanRuleRow[] = [
    rule(manufacturers.A, addedTypes.LON, { fromManufactureMonths: 120 }),
    rule(manufacturers.C, addedTypes.CDL, { fromManufactureMonths: 120 }),
    rule(manufacturers.B, addedTypes.DES, 'unlimited'),
    rule(manufacturers.B, addedTypes.FRE, 'unlimited'),
    rule(manufacturers.A, addedTypes.MVR, 'unlimited'),
  ];

  // --- Comptes adhérents (phase B section 11, validée le 07/12) ------------------------------
  // Créés après tout le reste : aucun identifiant d'avant ne bouge. Quatre profils avec le seul
  // rôle Adhérent, chacun relié à sa fiche d'emprunteur ([HYPOTHÈSE H158]). Leurs licences et
  // cotisations sont écrites avec le jeu (dataset.ts).
  const memberUsers = {
    girard: user(
      'N. Girard',
      'nina.girard@exemple.invalid',
      ['member'],
      [],
      'Adhérent à jour : licence et cotisation payées ; réserve pour une sortie perso.',
    ),
    vidal: user(
      'S. Vidal',
      'samuel.vidal@exemple.invalid',
      ['member'],
      [],
      'Adhérent sans cotisation : licence payée ; sa réservation part avec un rappel.',
    ),
    dumas: user(
      'P. Dumas',
      'pierre.dumas@exemple.invalid',
      ['member'],
      [],
      'Adhérent sans licence : sa réservation est refusée, avec la raison.',
    ),
    henry: user(
      'L. Henry',
      'louise.henry@exemple.invalid',
      ['member'],
      [],
      'Adhérent non majeur : majorité non confirmée, ne peut pas réserver (Q65).',
    ),
  } satisfies Record<string, UserRow>;
  const memberBorrower = (
    account: UserRow,
    firstName: string,
    lastName: string,
    adult: boolean,
  ): BorrowerRow => ({
    id: id(),
    firstName,
    lastName,
    kind: 'member',
    email: account.email,
    // L'adresse vient du compte : l'adhérent l'a donnée en s'inscrivant (H159).
    emailInformedOn: addMonths(today, -2),
    userId: account.id,
    ...(adult ? { adultConfirmedOn: addMonths(today, -2) } : {}),
  });
  const memberBorrowers = {
    girard: memberBorrower(memberUsers.girard, 'Nina', 'Girard', true),
    vidal: memberBorrower(memberUsers.vidal, 'Samuel', 'Vidal', true),
    dumas: memberBorrower(memberUsers.dumas, 'Pierre', 'Dumas', true),
    henry: memberBorrower(memberUsers.henry, 'Louise', 'Henry', false),
  } satisfies Record<string, BorrowerRow>;
  // [HYPOTHÈSE H158] Une liste courte de diplômes pour la démonstration ; le club paramétrera la
  // sienne sur ordinateur (phase C, `qualification_types`).
  const qualificationTypes: QualificationTypeRow[] = [
    'Initiateur escalade',
    'Initiateur alpinisme',
    'Initiateur ski de randonnée',
    'Brevet de secourisme',
  ].map((name, order) => ({ id: id(), name, order }));
  // Décision du 08/12 : un compte d'adhérent a toujours sa fiche d'emprunteur, créée à
  // l'inscription. J. Durand, adhérent d'avant la section 11, reçoit la sienne, créée après tout le
  // reste pour qu'aucun identifiant ne bouge ; majeur, comme un emprunteur du jeu ([HYPOTHÈSE H173]).
  const durandBorrower = memberBorrower(users.durand, 'Jeanne', 'Durand', true);

  return {
    categories,
    templates: { ...templates, ...addedTemplates },
    types: { ...types, ...addedTypes },
    manufacturers,
    models: { ...models, ...addedModels },
    modelComponents,
    lifespanRules: [...lifespanRules, ...addedLifespanRules],
    sites,
    locations,
    users: { ...users, ...memberUsers },
    borrowers,
    memberBorrowers: { ...memberBorrowers, durand: durandBorrower },
    qualificationTypes,
  };
}

export type DemoCatalog = ReturnType<typeof buildCatalog>;
