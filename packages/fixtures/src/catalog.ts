/**
 * Référentiels du jeu fictif : catégories, types, fabricants, modèles, règles, checklists, sites,
 * utilisateurs et emprunteurs. Tout est inventé ; les fabricants s'appellent « Fabricant A » à
 * « Fabricant D » pour qu'aucune règle ne passe pour celle d'une vraie marque.
 */
import { addMonths, isoDate, type IsoDate } from '@app/domain';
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
};

export function buildCatalog(id: () => string, today: IsoDate) {
  const categories = {
    climbing: { id: id(), name: 'Escalade', order: 1 },
    snow: { id: id(), name: 'Neige et avalanche', order: 2 },
  } satisfies Record<string, CategoryRow>;

  const pending = 'Grille à fournir : recommandations FFME, en attente (Q22)';
  const templates = {
    harness: {
      id: id(),
      name: 'Baudrier',
      version: 1,
      periodMonths: 12,
      // Les cinq points des maquettes, version « à remplacer » ; le libellé est celui de la
      // maquette OPS-07.
      sourceLabel: "Grille d'exemple, avant la grille FFME (Q22)",
      items: ['Sangles', 'Coutures', 'Boucles et réglages', 'Pontet', 'Marquage lisible'].map(
        (label, i) => ({ order: i + 1, label }),
      ),
    },
    helmet: {
      id: id(),
      name: 'Casque',
      version: 1,
      periodMonths: 12,
      sourceLabel: pending,
      items: [],
    },
    rope: {
      id: id(),
      name: 'Corde à simple',
      version: 1,
      periodMonths: 12,
      sourceLabel: pending,
      items: [],
    },
    quickdraw: {
      id: id(),
      name: 'Dégaine et ses trois composants',
      version: 1,
      periodMonths: 12,
      sourceLabel: pending,
      items: [],
    },
  } satisfies Record<string, InspectionTemplateRow>;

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
      inspectionTemplateId: templates.harness.id,
    }),
    CAS: type('CAS', 'Casque', categories.climbing.id, {
      isPpe: true,
      loanMode: 'personal_allowed',
      inspectionTemplateId: templates.helmet.id,
    }),
    // Le prêt P5 des maquettes refuse une corde « réservée aux sorties officielles ».
    COR: type('COR', 'Corde à simple', categories.climbing.id, {
      isPpe: true,
      loanMode: 'official_outing',
      tracksLength: true,
      inspectionTemplateId: templates.rope.id,
    }),
    DEG: type('DEG', 'Dégaine', categories.climbing.id, {
      isPpe: true,
      loanMode: 'official_outing',
      inspectionTemplateId: templates.quickdraw.id,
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

  const sites = {
    louisBlanc: { id: id(), name: 'Louis Blanc' },
    aplemont: { id: id(), name: 'Aplemont' },
  } satisfies Record<string, SiteRow>;
  const location = (site: SiteRow, name: string): LocationRow => ({
    id: id(),
    siteId: site.id,
    name,
  });
  const locations = {
    lb1: location(sites.louisBlanc, 'Armoire 1'),
    lb2: location(sites.louisBlanc, 'Armoire 2'),
    lbBin: location(sites.louisBlanc, 'Bac 4'),
    lbRopes: location(sites.louisBlanc, 'Étagère cordes'),
    lbSnow: location(sites.louisBlanc, 'Bac neige'),
    ap1: location(sites.aplemont, 'Armoire 1'),
    ap2: location(sites.aplemont, 'Armoire 2'),
    apRopes: location(sites.aplemont, 'Étagère cordes'),
  } satisfies Record<string, LocationRow>;

  const since = (months: number) => ({ grantedOn: addMonths(today, -months) });
  const user = (
    displayName: string,
    email: string,
    roles: UserRow['roles'],
    qualifications: UserRow['qualifications'],
    demoDescription: string,
  ): UserRow => ({ id: id(), displayName, email, roles, qualifications, demoDescription });
  const users = {
    roux: user(
      'A. Roux',
      'a.roux@exemple.invalid',
      ['editor'],
      [since(36)],
      'Responsable du matériel, habilité EPI : prêts, retours, sorties et contrôles.',
    ),
    martin: user(
      'C. Martin',
      'c.martin@exemple.invalid',
      ['editor'],
      [since(36)],
      'Éditeur habilité EPI : contrôles et décisions après une anomalie.',
    ),
    petit: user(
      'L. Petit',
      'l.petit@exemple.invalid',
      ['editor'],
      [since(30)],
      'Éditeur habilité EPI.',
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
      ['reader'],
      [],
      'Lecteur : consulte et signale une anomalie ; ne voit ni emprunteurs ni prix.',
    ),
    morel: user(
      'B. Morel',
      'b.morel@exemple.invalid',
      ['treasurer', 'editor'],
      [],
      'S15 : trésorier et éditeur, sans habilitation EPI. Prête, voit la finance, ne contrôle pas.',
    ),
  } satisfies Record<string, UserRow>;

  const borrower = (
    firstName: string,
    lastName: string,
    kind: BorrowerRow['kind'],
    withEmail: boolean,
  ): BorrowerRow => {
    const base = { id: id(), firstName, lastName, kind };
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

  return {
    categories,
    templates,
    types,
    manufacturers,
    models,
    modelComponents,
    lifespanRules,
    sites,
    locations,
    users,
    borrowers,
  };
}

export type DemoCatalog = ReturnType<typeof buildCatalog>;
