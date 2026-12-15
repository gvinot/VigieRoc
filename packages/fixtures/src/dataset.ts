/**
 * Le jeu de données fictives de la phase C : environ 120 équipements principaux, les 120
 * composants de 40 dégaines, 25 emprunteurs, 3 sorties et deux ans d'historique. Les six sites du
 * registre du club existent (Q48) ; le matériel de sortie perso est à Aplemont et à Louis Blanc,
 * d'où le club le prête (Q59), et chacun des quatre autres sites a du matériel de sortie
 * officielle (H95).
 *
 * Toutes les dates sont relatives au jour de construction : la démonstration montre les mêmes
 * situations quel que soit le jour où on l'ouvre. Le même jour donne toujours le même jeu.
 */
import {
  addDays,
  addMonths,
  compareDates,
  effectiveLoanMode,
  evaluateVerdict,
  fiscalYearOf,
  isoDate,
  type DatePrecision,
  type EquipmentState,
  type IsoDate,
} from '@app/domain';
import { DatasetBuilder } from './builder';
import { CARABINER_POINTS, DEMO_SETTINGS, buildCatalog, type DemoCatalog } from './catalog';
import type {
  DemoDataset,
  EquipmentRow,
  LicenceRow,
  LoanRow,
  LocationRow,
  ModelRow,
  OutingRow,
  ParticipationRow,
  PhysicalIdentifierRow,
  ReservationRow,
  Scenario,
  ScenarioId,
  SiteRow,
} from './model';
import { seededRandom, uuidv7 } from './random';

interface ImportOptions {
  site: SiteRow;
  /** Un équipement peut être sur son site sans emplacement (H42). */
  location?: LocationRow | undefined;
  model: ModelRow;
  /** Dernier contrôle conforme à aujourd'hui ; la chaîne annuelle en découle. */
  lastCompliant?: IsoDate;
  manufacturedOn?: IsoDate | null;
  precision?: DatePrecision;
  firstUsedOn?: IsoDate;
  price?: number | null;
  isLoanable?: boolean;
  notes?: string;
  serial?: string | null;
  lengthM?: number;
  /** Ne pas enregistrer le dernier contrôle de la chaîne (il est écrit par le scénario). */
  skipLastInspection?: boolean;
  /** Avant les contrôles : rattacher les composants, que la liste de l'ensemble couvre (P7). */
  attachParts?: (set: EquipmentRow) => void;
}

export function buildDemoDataset(today: IsoDate, seed = 2026): DemoDataset {
  const m = (n: number) => addMonths(today, n);
  const dd = (n: number) => addDays(today, n);
  const importOn = m(-24);

  const refRandom = seededRandom(seed ^ 0x5eed);
  const refId = () => uuidv7(Date.parse(`${importOn}T00:00:00.000Z`), refRandom);
  const c: DemoCatalog = buildCatalog(refId, today);
  const typeById = new Map(Object.values(c.types).map((t) => [t.id, t]));

  const b = new DatasetBuilder(
    today,
    {
      types: Object.values(c.types),
      models: Object.values(c.models),
      modelComponents: c.modelComponents,
      lifespanRules: c.lifespanRules,
      inspectionTemplates: Object.values(c.templates),
      categoryOfType: (typeId) => typeById.get(typeId)?.categoryId ?? '',
    },
    seed,
  );
  const { users: u, borrowers: br, sites, locations: loc, models: md, types } = c;
  const inspectors = [u.roux.id, u.martin.id, u.martin.id, u.martin.id];

  const typeOf = (model: ModelRow) => {
    const t = typeById.get(model.typeId);
    if (!t) throw new Error(`Type inconnu pour ${model.name}`);
    return t;
  };
  const serial = (prefix: string) => `${prefix}${String(b.int(100000, 999999))}`;
  const randomDay = (from: IsoDate, to: IsoDate) => {
    const span = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000));
    return addDays(from, b.int(0, span));
  };

  /** Chaîne annuelle de contrôles conformes finissant à `last` : seuls ceux d'après l'import sont saisis. */
  function inspectionChain(last: IsoDate) {
    const inApp: IsoDate[] = [];
    let date = last;
    while (compareDates(date, importOn) >= 0) {
      inApp.unshift(date);
      date = addMonths(last, -12 * inApp.length);
    }
    // Le dernier contrôle connu à l'import, que RM-26 lit pour fixer le statut de départ.
    return { lastKnown: date, inApp };
  }

  /** Import du fichier du club (INV-06, RM-26), il y a deux ans. */
  function importItem(o: ImportOptions): EquipmentRow {
    const type = typeOf(o.model);
    const manufacturedOn =
      o.manufacturedOn === null ? undefined : (o.manufacturedOn ?? randomDay(m(-84), m(-30)));
    const firstUsedOn = o.firstUsedOn ?? addDays(manufacturedOn ?? m(-40), b.int(30, 120));
    const chain = type.inspectionTemplateId
      ? inspectionChain(o.lastCompliant ?? dd(-b.int(25, 360)))
      : undefined;
    const price =
      o.price === null
        ? undefined
        : (o.price ?? (b.random() < 0.85 ? o.model.replacementPriceCents : undefined));
    const eq = b.create({
      type,
      model: o.model,
      siteId: o.site.id,
      ...(o.location ? { locationId: o.location.id } : {}),
      createdOn: importOn,
      createdBy: u.roux.id,
      source: 'import',
      ...(chain ? { lastKnownInspectionOn: chain.lastKnown } : {}),
      ...(manufacturedOn ? { manufacturedOn } : {}),
      manufacturedOnPrecision: o.precision ?? (b.random() < 0.15 ? 'month' : 'day'),
      firstUseStatus: 'in_service',
      firstUsedOn,
      ...(o.serial === null ? {} : { serialNumber: o.serial ?? serial(type.code) }),
      ...(o.lengthM !== undefined
        ? { lengthM: o.lengthM }
        : o.model.lengthM
          ? { lengthM: o.model.lengthM }
          : {}),
      physicalCondition: b.random() < 0.8 ? 'good' : 'worn',
      ...(price ? { purchasePriceCents: price } : {}),
      ...(o.isLoanable === false ? { isLoanable: false } : {}),
      ...(o.notes ? { notes: o.notes } : {}),
    });
    o.attachParts?.(eq);
    if (chain) {
      const dates = o.skipLastInspection ? chain.inApp.slice(0, -1) : chain.inApp;
      for (const date of dates) b.inspect(eq, date, b.pick(inspectors));
    }
    return eq;
  }

  /** Une dégaine et ses trois composants, numérotés à la suite (D-24). */
  function importQuickdraw(
    site: SiteRow,
    location: LocationRow | undefined,
    extra: Partial<ImportOptions> = {},
  ) {
    const manufacturedOn = randomDay(m(-84), m(-30));
    const firstUsedOn = addDays(manufacturedOn, b.int(30, 120));
    let parts: EquipmentRow[] = [];
    const set = importItem({
      site,
      location,
      model: md.quickdraw,
      manufacturedOn,
      firstUsedOn,
      serial: null,
      ...extra,
      attachParts: (created) => {
        const lot = `L${String(b.int(1000, 9999))}`;
        parts = [md.carabinerBolt, md.carabinerRope, md.sling].map((model) =>
          b.create({
            type: typeOf(model),
            model,
            siteId: site.id,
            ...(location ? { locationId: location.id } : {}),
            createdOn: importOn,
            createdBy: u.roux.id,
            source: 'import',
            manufacturedOn,
            firstUseStatus: 'in_service',
            firstUsedOn,
            lotNumber: lot,
            serialMissingReason: 'not_provided',
            physicalCondition: 'good',
            parent: created,
          }),
        );
      },
    });
    const [bolt, rope, sling] = parts;
    if (!bolt || !rope || !sling) throw new Error('Composants manquants');
    return { set, bolt, rope, sling };
  }

  const scenarios: Partial<Record<ScenarioId, Scenario>> = {};
  const scenario = (s: Scenario) => {
    scenarios[s.id] = s;
  };
  const codes = (items: readonly EquipmentRow[]) => items.map((e) => e.internalCode);

  // --- Import, il y a deux ans : baudriers -----------------------------------------------
  const harnessModels = [md.harnessS, md.harnessM, md.harnessM, md.harnessL];
  const lbHarnesses: EquipmentRow[] = [];
  const apHarnesses: EquipmentRow[] = [];

  // V2 : Fin de vie proche, date limite dans 12 jours (RM-33).
  const nearEnd = dd(12);
  const v2 = importItem({
    site: sites.louisBlanc,
    location: loc.lbCupboard,
    model: md.harnessM,
    manufacturedOn: addMonths(nearEnd, -120),
    precision: 'day',
    firstUsedOn: addMonths(nearEnd, -117),
  });
  lbHarnesses.push(v2);

  // V7 : Fin de vie ; seule l'année de fabrication est connue (RM-32).
  const oldYear = m(-121).slice(0, 4);
  const v7 = importItem({
    site: sites.louisBlanc,
    location: loc.lbCupboard,
    model: md.harnessL,
    manufacturedOn: isoDate(`${oldYear}-07-01`),
    precision: 'year',
    firstUsedOn: isoDate(`${oldYear}-09-01`),
  });
  lbHarnesses.push(v7);

  // S11 : baudrier importé sans date de fabrication (RM-08).
  const s11 = importItem({
    site: sites.louisBlanc,
    model: md.harnessS,
    manufacturedOn: null,
    firstUsedOn: m(-40),
    notes: 'Date de fabrication absente du fichier importé.',
  });
  lbHarnesses.push(s11);

  // Les trois derniers sont à Aplemont, sans emplacement : le matériel de sortie perso est à
  // Louis Blanc ou à Aplemont (Q59, répondue le 05/12), et Louis Blanc garde ses baudriers.
  for (let i = 0; i < 7; i++) {
    // Sans emplacement ou au placard : le tirage garde la suite du jeu (null, pas undefined).
    const location = b.pick([null, loc.lbCupboard]) ?? undefined;
    lbHarnesses.push(
      importItem(
        i < 4
          ? { site: sites.louisBlanc, location, model: b.pick(harnessModels) }
          : { site: sites.aplemont, model: b.pick(harnessModels) },
      ),
    );
  }

  // S1 : six baudriers d'Aplemont dont le contrôle annuel est échu (RM-02).
  const s1: EquipmentRow[] = [];
  for (let i = 0; i < 6; i++) {
    const eq = importItem({
      site: sites.aplemont,
      location: loc.apStore,
      model: b.pick(harnessModels),
      lastCompliant: addDays(m(-13), b.int(0, 15)),
    });
    s1.push(eq);
    apHarnesses.push(eq);
  }
  for (let i = 0; i < 6; i++) {
    const location = b.pick([loc.apChest, loc.apStore]);
    apHarnesses.push(importItem({ site: sites.aplemont, location, model: b.pick(harnessModels) }));
  }

  // --- Casques ---------------------------------------------------------------------------
  // S2 : casque dont la date limite tombe dans 8 mois (obsolescence N-1, RM-22).
  const s2 = importItem({
    site: sites.louisBlanc,
    location: loc.lbCupboard,
    model: md.helmet,
    manufacturedOn: addMonths(m(8), -120),
    precision: 'day',
  });
  const lbHelmets = [s2];
  for (let i = 0; i < 6; i++)
    lbHelmets.push(
      importItem({ site: sites.louisBlanc, location: loc.lbCupboard, model: md.helmet }),
    );
  const apHelmets: EquipmentRow[] = [];
  for (let i = 0; i < 5; i++)
    apHelmets.push(importItem({ site: sites.aplemont, location: loc.apChest, model: md.helmet }));

  // --- Cordes : la règle compte aussi depuis la première utilisation ----------------------
  const ropeDates = () => {
    const manufacturedOn = randomDay(m(-48), m(-30));
    return { manufacturedOn, firstUsedOn: addDays(manufacturedOn, b.int(30, 120)) };
  };
  const apRopes: EquipmentRow[] = [];
  for (let i = 0; i < 8; i++) {
    apRopes.push(
      importItem({
        site: sites.aplemont,
        location: loc.apStore,
        model: i < 4 ? md.rope70 : md.rope60,
        ...ropeDates(),
      }),
    );
  }
  const s3 = apRopes[0];
  // S9 : corde dont l'échéance de contrôle tombe pendant l'emprunt (RM-31).
  const s9 = importItem({
    site: sites.louisBlanc,
    location: loc.lbCupboard,
    model: md.rope60,
    lastCompliant: addMonths(dd(-3), -12),
    ...ropeDates(),
  });
  const lbRopeOuting = importItem({
    site: sites.louisBlanc,
    location: loc.lbCupboard,
    model: md.rope70,
    ...ropeDates(),
  });
  importItem({
    site: sites.louisBlanc,
    model: md.rope60,
    isLoanable: false,
    notes: "Réservée à l'encadrement du mur.",
    ...ropeDates(),
  });
  importItem({ site: sites.louisBlanc, model: md.rope70, ...ropeDates() });

  // --- Dégaines et leurs composants --------------------------------------------------------
  const apQuickdraws: ReturnType<typeof importQuickdraw>[] = [];
  // S4 : dégaine dont la sangle a été remplacée l'an dernier.
  const s4LastCompliant = addDays(m(-11), 1);
  const s4 = importQuickdraw(sites.aplemont, loc.apChest, {
    lastCompliant: s4LastCompliant,
    skipLastInspection: true,
  });
  apQuickdraws.push(s4);
  for (let i = 0; i < 25; i++) apQuickdraws.push(importQuickdraw(sites.aplemont, loc.apChest));
  const lbQuickdraws: ReturnType<typeof importQuickdraw>[] = [];
  for (let i = 0; i < 14; i++) lbQuickdraws.push(importQuickdraw(sites.louisBlanc, loc.lbCupboard));
  const s5 = apQuickdraws[3];
  const v8 = apQuickdraws[4];
  if (!s3 || !s5 || !v8) throw new Error('Jeu incomplet');

  // --- Neige : DVA et raquettes, sans contrôle ni date limite (Q42) -------------------------
  const transceivers: EquipmentRow[] = [];
  for (let i = 0; i < 6; i++)
    transceivers.push(
      importItem({ site: sites.louisBlanc, location: loc.lbCupboard, model: md.transceiver }),
    );
  const lbSnowshoes: EquipmentRow[] = [];
  for (let i = 0; i < 8; i++)
    lbSnowshoes.push(
      importItem({
        site: sites.louisBlanc,
        location: loc.lbCupboard,
        model: md.snowshoes,
        serial: null,
      }),
    );
  for (let i = 0; i < 4; i++)
    importItem({
      site: sites.louisBlanc,
      location: loc.lbCupboard,
      model: md.snowshoes,
      serial: null,
    });

  // --- Il y a onze mois : S4, la sangle remplacée (RM-15) -----------------------------------
  const s4Day = m(-11);
  const s4Anomaly = b.reportAnomaly(
    s4.set,
    s4Day,
    u.martin.id,
    'Sangle usée au niveau du mousqueton côté corde',
    {
      severity: 'major',
      immobilize: true,
    },
  );
  const newSling = b.create({
    type: types.SAN,
    model: md.sling,
    siteId: sites.aplemont.id,
    locationId: loc.apChest.id,
    createdOn: addDays(s4Day, 1),
    createdBy: u.roux.id,
    source: 'purchase',
    manufacturedOn: m(-12),
    purchasedOn: addDays(s4Day, 1),
    firstUseStatus: 'in_service',
    firstUsedOn: addDays(s4Day, 1),
    lotNumber: `L${String(b.int(1000, 9999))}`,
    serialMissingReason: 'not_provided',
    physicalCondition: 'new',
  });
  b.replaceComponent(s4.set, s4.sling, newSling, addDays(s4Day, 1), u.martin.id);
  b.decide(
    s4Anomaly,
    addDays(s4Day, 1),
    u.martin.id,
    'component_replaced',
    'Sangle remplacée, ancienne mise au rebut.',
  );
  const oldSlingDisposal = b.proposeDisposal(
    s4.sling,
    addDays(s4Day, 1),
    u.martin.id,
    'Sangle usée, retirée de la dégaine',
  );
  b.approveDisposal(oldSlingDisposal, addDays(s4Day, 3), u.leroy.id);
  b.inspect(s4.set, s4LastCompliant, u.martin.id, { kind: 'after_repair' });

  // --- Il y a dix mois : achat de six baudriers, dont deux « enfant » (S10, RM-28) -----------
  const purchaseOn = m(-10);
  const purchased: EquipmentRow[] = [];
  for (let i = 0; i < 6; i++) {
    const child = i >= 4;
    const eq = b.create({
      type: types.BAU,
      model: child ? md.harnessChild : b.pick([md.harnessS, md.harnessM, md.harnessL]),
      // Tous à Aplemont (Q59) : S10 au Local matériel, les quatre autres sans emplacement.
      ...(child
        ? { siteId: sites.aplemont.id, locationId: loc.apStore.id }
        : { siteId: sites.aplemont.id }),
      createdOn: purchaseOn,
      createdBy: u.roux.id,
      source: 'purchase',
      manufacturedOn: m(-14),
      purchasedOn: purchaseOn,
      firstUseStatus: 'never_used',
      serialNumber: serial('BAU'),
      physicalCondition: 'new',
      purchasePriceCents: child ? 7900 : 6500,
    });
    // RM-26 : contrôle de mise en service avant toute utilisation.
    b.inspect(eq, addDays(purchaseOn, 2), u.martin.id, { kind: 'commissioning' });
    purchased.push(eq);
    (child ? apHarnesses : lbHarnesses).push(eq);
  }
  const s10 = purchased.slice(4);

  // --- Un baudrier rebuté il y a six mois (RM-06), visible avec « Tout voir » ---------------
  const retired = lbHarnesses[4];
  if (!retired) throw new Error('Jeu incomplet');
  const retiredAnomaly = b.reportAnomaly(
    retired,
    m(-6),
    u.durand.id,
    'Sangle de cuisse entaillée sur 1 cm',
    {
      severity: 'major',
      immobilize: true,
      immobilizedBy: u.martin.id,
    },
  );
  b.decide(
    retiredAnomaly,
    addDays(m(-6), 1),
    u.martin.id,
    'disposal_proposed',
    'Sangle porteuse entaillée : non réparable.',
  );
  const retiredDisposal = b.proposeDisposal(
    retired,
    addDays(m(-6), 1),
    u.martin.id,
    'Sangle porteuse entaillée',
  );
  b.approveDisposal(retiredDisposal, addDays(m(-6), 3), u.leroy.id);

  // --- Sorties officielles et réservations (P3, P4) -----------------------------------------
  const outing = (o: Omit<OutingRow, 'id'>): OutingRow => ({
    id: b.id(o.approvedOn ?? today),
    ...o,
  });
  const o1 = outing({
    title: 'Sortie raquettes',
    startOn: dd(-26),
    endOn: dd(-25),
    place: 'Massif enneigé (lieu de démonstration)',
    leaderBorrowerId: br.claire.id,
    approvedByName: 'M. Garnier',
    approvedOn: dd(-40),
    approvalKind: 'noted',
    notedBy: u.roux.id,
    notedAt: `${dd(-40)}T18:00:00.000Z`,
    status: 'done',
  });
  const o3 = outing({
    title: 'Sortie couenne',
    startOn: dd(-4),
    endOn: dd(-2),
    place: 'Falaise (lieu de démonstration)',
    leaderBorrowerId: br.paul.id,
    approvedByName: 'M. Garnier',
    approvedOn: dd(-15),
    approvalKind: 'noted',
    notedBy: u.roux.id,
    notedAt: `${dd(-15)}T18:00:00.000Z`,
    status: 'done',
  });
  // S8 : sortie falaise validée, 6 cordes et 24 dégaines réservées à Aplemont (RM-19, RM-27).
  const o2 = outing({
    title: 'Sortie falaise',
    startOn: dd(4),
    endOn: dd(5),
    place: 'Falaise (lieu de démonstration)',
    leaderBorrowerId: br.paul.id,
    approvedByName: 'M. Garnier',
    approvedOn: dd(-7),
    // Validée par le président lui-même dans l'application (07/12, H145).
    approvalKind: 'president',
    approvedBy: u.garnier.id,
    status: 'approved',
  });
  const reservation = (r: Omit<ReservationRow, 'id'>): ReservationRow => ({ id: b.id(), ...r });
  const reservations = [
    reservation({
      outingId: o1.id,
      siteId: sites.louisBlanc.id,
      startOn: o1.startOn,
      endOn: o1.endOn,
      status: 'fulfilled',
      createdBy: u.roux.id,
      lines: [
        { typeId: types.RAQ.id, quantity: 8 },
        { typeId: types.DVA.id, quantity: 5 },
      ],
    }),
    reservation({
      outingId: o3.id,
      siteId: sites.louisBlanc.id,
      startOn: dd(-5),
      endOn: o3.endOn,
      status: 'fulfilled',
      createdBy: u.roux.id,
      lines: [
        { typeId: types.DEG.id, quantity: 12 },
        { typeId: types.COR.id, quantity: 2 },
      ],
    }),
    reservation({
      outingId: o2.id,
      siteId: sites.aplemont.id,
      startOn: o2.startOn,
      endOn: o2.endOn,
      status: 'active',
      createdBy: u.roux.id,
      lines: [
        { typeId: types.COR.id, quantity: 6 },
        { typeId: types.DEG.id, quantity: 24 },
      ],
    }),
  ];

  // --- Emprunts passés, pour l'historique ---------------------------------------------------
  const pastLoans: [EquipmentRow[], string, IsoDate][] = [
    [lbSnowshoes.slice(0, 1), br.thomas.id, m(-10)],
    [
      [lbHarnesses[5], lbHelmets[2]].filter((e): e is EquipmentRow => e !== undefined),
      br.manon.id,
      m(-9),
    ],
    [apHarnesses.slice(7, 8), br.lucas.id, m(-3)],
  ];
  for (const [items, borrowerId, on] of pastLoans) {
    const loan = b.loan({
      kind: 'personal',
      borrowerId,
      items,
      on,
      dueOn: addDays(on, 10),
      by: u.roux.id,
    });
    b.returnItems(loan, items, addDays(on, b.int(6, 10)), u.roux.id);
  }

  // Sortie raquettes : rendue en entier, puis un DVA introuvable au local (S14).
  const o1Items = [...lbSnowshoes.slice(0, 8), ...transceivers.slice(0, 5)];
  const o1Loan = b.loan({
    kind: 'official_outing',
    borrowerId: br.claire.id,
    outingId: o1.id,
    items: o1Items,
    on: dd(-27),
    dueOn: o1.endOn,
    by: u.roux.id,
  });
  b.returnItems(o1Loan, o1Items, dd(-24), u.roux.id);
  const s14 = transceivers[2];
  if (!s14) throw new Error('Jeu incomplet');
  b.declareMissing(s14, dd(-20), u.roux.id, 'Introuvable au local après la sortie raquettes');

  // Emprunt long sans date de retour (RM-20).
  const longLoanItem = transceivers[5];
  if (!longLoanItem) throw new Error('Jeu incomplet');
  b.loan({
    kind: 'personal',
    borrowerId: br.julien.id,
    items: [longLoanItem],
    on: dd(-45),
    by: u.roux.id,
  });

  // S6 : raquettes prêtées en perso, en retard, emprunteur avec email (RM-25).
  const s6Item = lbSnowshoes[0];
  const maintenanceItem = lbSnowshoes[1];
  if (!s6Item || !maintenanceItem) throw new Error('Jeu incomplet');
  const s6Loan = b.loan({
    kind: 'personal',
    borrowerId: br.hugo.id,
    items: [s6Item],
    on: dd(-20),
    dueOn: dd(-6),
    by: u.roux.id,
  });
  b.sendToMaintenance(
    maintenanceItem,
    dd(-10),
    u.roux.id,
    'Fixation cassée, envoyée en réparation',
  );

  // Sortie couenne : 12 dégaines et 2 cordes de Louis Blanc, pas encore rendues (P6).
  const o3Items = [...lbQuickdraws.slice(0, 12).map((q) => q.set), s9, lbRopeOuting];
  const o3Loan = b.loan({
    kind: 'official_outing',
    borrowerId: br.paul.id,
    outingId: o3.id,
    items: o3Items,
    on: dd(-5),
    dueOn: o3.endOn,
    by: u.roux.id,
    pickedUpByName: 'Sarah Leclerc',
  });

  // Prêt perso en cours, dans les temps.
  const leaItems = [lbHarnesses[6], lbHelmets[3]].filter((e): e is EquipmentRow => e !== undefined);
  b.loan({
    kind: 'personal',
    borrowerId: br.lea.id,
    items: leaItems,
    on: dd(-3),
    dueOn: dd(12),
    by: u.roux.id,
  });

  // --- Sécurité : anomalies en cours (P8) ----------------------------------------------------
  // S3 : corde de 70 m coupée à 66 m (RM-23).
  b.cutLength(s3, m(-4), u.martin.id, 66, 'Usure en bout de corde : 4 m coupés');

  // S5 : contrôle de la dégaine non conforme sur un mousqueton, l'ensemble est immobilisé (RM-10).
  b.inspect(s5.set, dd(-12), u.martin.id, {
    nonCompliant: {
      description: 'Mousqueton côté corde : le doigt ne se referme plus',
      severity: 'major',
      item: CARABINER_POINTS[0],
      component: s5.rope,
    },
  });
  b.immobilize(
    s5.rope,
    dd(-12),
    u.martin.id,
    `Contrôle de la dégaine ${s5.set.internalCode} non conforme`,
  );

  // V8 : un composant immobilisé, l'ensemble est Non utilisable.
  b.reportAnomaly(
    v8.bolt,
    dd(-10),
    u.durand.id,
    'Mousqueton côté point : marque de choc sur le doigt',
    {
      severity: 'major',
      immobilize: true,
      immobilizedBy: u.martin.id,
    },
  );

  // S12 : casque fêlé, rebut proposé en attente d'un administrateur (RM-06).
  const s12 = lbHelmets[1];
  if (!s12) throw new Error('Jeu incomplet');
  const s12Anomaly = b.reportAnomaly(
    s12,
    dd(-15),
    u.durand.id,
    'Fêlure sur la coque, côté gauche',
    {
      severity: 'critical',
      immobilize: true,
      immobilizedBy: u.martin.id,
    },
  );
  b.decide(
    s12Anomaly,
    dd(-14),
    u.martin.id,
    'disposal_proposed',
    'Coque fêlée : casque non réparable.',
  );
  b.proposeDisposal(s12, dd(-14), u.martin.id, 'Coque fêlée : casque non réparable', s12Anomaly);

  // Anomalie mineure, sans immobilisation.
  const minor = apHarnesses[8];
  if (!minor) throw new Error('Jeu incomplet');
  b.reportAnomaly(minor, dd(-2), u.roux.id, 'Étiquette presque illisible', { severity: 'minor' });

  // --- S13 : dix casques neufs, à contrôler avant mise en service (RM-26) --------------------
  const s13: EquipmentRow[] = [];
  for (let i = 0; i < 10; i++) {
    s13.push(
      b.create({
        type: types.CAS,
        model: md.helmet,
        siteId: sites.louisBlanc.id,
        createdOn: dd(-3),
        createdBy: u.roux.id,
        source: 'purchase',
        manufacturedOn: m(-5),
        purchasedOn: dd(-4),
        firstUseStatus: 'never_used',
        serialNumber: serial('CAS'),
        physicalCondition: 'new',
        purchasePriceCents: 5900,
      }),
    );
  }

  // --- Types ajoutés le 03/12 : deux équipements par type (docs/listes-controle.md) ----------
  // Importés en dernier, ils prennent les numéros suivants : les codes d'avant ne bougent pas.
  // Un frein d'assurage a son échéance dépassée : sa liste se montre dans la file (OPS-11).
  // Matériel de sortie perso : un par type à Louis Blanc, un à Aplemont (Q59).
  for (const [model, site, location] of [
    [md.lanyard, sites.louisBlanc, loc.lbCupboard],
    [md.lanyard, sites.aplemont, undefined],
    [md.cord, sites.aplemont, loc.apStore],
    [md.cord, sites.louisBlanc, undefined],
    [md.descender, sites.louisBlanc, undefined],
    [md.descender, sites.aplemont, undefined],
    [md.belayDevice, sites.louisBlanc, undefined],
    [md.belayDevice, sites.aplemont, loc.apChest],
    [md.lockingCarabiner, sites.louisBlanc, undefined],
    [md.lockingCarabiner, sites.aplemont, undefined],
  ] as const) {
    importItem({ site, location, model });
  }
  importItem({
    site: sites.louisBlanc,
    model: md.belayDevice,
    lastCompliant: addMonths(dd(-6), -12),
  });

  // --- P8 : deux mousquetons neufs en réserve à Aplemont, pour remplacer un composant --------
  // Créés en dernier : les codes d'avant ne bougent pas. Le type Mousqueton n'a pas de modèle de
  // contrôle (H6) : ils sont autorisés dès leur création, et se contrôlent avec leur dégaine.
  for (const model of [md.carabinerBolt, md.carabinerRope]) {
    b.create({
      type: typeOf(model),
      model,
      siteId: sites.aplemont.id,
      locationId: loc.apChest.id,
      createdOn: dd(-20),
      createdBy: u.roux.id,
      source: 'purchase',
      manufacturedOn: m(-3),
      purchasedOn: dd(-20),
      firstUseStatus: 'never_used',
      lotNumber: `L${String(b.int(1000, 9999))}`,
      serialMissingReason: 'not_provided',
      physicalCondition: 'new',
    });
  }

  // --- Les quatre autres sites : du matériel de sortie officielle (05/12, H95) ---------------
  // Créé en dernier : les codes d'avant ne bougent pas. Une corde et deux dégaines par site, rien
  // de « sortie perso autorisée » (Q59). À Descartes, le matériel d'ouverture de la Malle ne se
  // prête pas. Contrôles et dates limites loin des horizons d'alerte : les files de travail et les
  // alertes de l'Accueil ne changent pas.
  const otherSites = [
    { site: sites.saintJo, rope: md.rope60 },
    { site: sites.gonneville, rope: md.rope70 },
    { site: sites.descartes, location: loc.dsTrunk, rope: md.rope70, isLoanable: false },
    { site: sites.simoneVeil, rope: md.rope60 },
  ];
  for (const { site, location, rope, isLoanable } of otherSites) {
    const setting =
      isLoanable === false ? { isLoanable, notes: "Matériel d'ouverture des voies." } : {};
    importItem({
      site,
      location,
      model: rope,
      manufacturedOn: m(-20),
      precision: 'day',
      firstUsedOn: m(-18),
      lastCompliant: dd(-b.int(60, 300)),
      ...setting,
    });
    for (let i = 0; i < 2; i++)
      importQuickdraw(site, location, { lastCompliant: dd(-b.int(60, 300)), ...setting });
  }

  b.finalize();

  // --- Participations (RM-18) : S7 n'a pas payé l'exercice en cours -------------------------
  const currentYear = fiscalYearOf(today, DEMO_SETTINGS.fiscalYearStartMonth);
  const yearStart = (year: number) =>
    isoDate(`${String(year)}-${String(DEMO_SETTINGS.fiscalYearStartMonth).padStart(2, '0')}-01`);
  const participations: ParticipationRow[] = [];
  const unpaid = new Set([br.ines.id, br.kevin.id, br.quentin.id]);
  for (const borrower of Object.values(br)) {
    for (const year of [currentYear - 1, currentYear]) {
      if (year === currentYear && unpaid.has(borrower.id)) continue;
      const start = yearStart(year);
      const paidOn = year === currentYear ? randomDay(start, today) : addDays(start, b.int(0, 60));
      participations.push({
        id: b.id(paidOn),
        borrowerId: borrower.id,
        fiscalYear: year,
        paidOn,
        amountCents: DEMO_SETTINGS.participationAmountCents,
        recordedBy: u.roux.id,
      });
    }
  }

  // --- Registre des scénarios ---------------------------------------------------------------
  scenario({
    id: 'S1',
    title: "Baudriers d'Aplemont au contrôle annuel échu",
    illustrates: 'P1, P7 ; RM-02',
    equipmentCodes: codes(s1),
  });
  scenario({
    id: 'S2',
    title: 'Casque dont la date limite tombe dans 8 mois',
    illustrates: 'P10 ; RM-22',
    equipmentCodes: codes([s2]),
  });
  scenario({
    id: 'S3',
    title: 'Corde de 70 m coupée à 66 m',
    illustrates: 'P2 ; RM-23',
    equipmentCodes: codes([s3]),
  });
  scenario({
    id: 'S4',
    title: "Dégaine dont la sangle a été remplacée l'an dernier, date limite recalculée",
    illustrates: 'P8 ; RM-15',
    equipmentCodes: codes([s4.set, s4.sling, newSling]),
  });
  scenario({
    id: 'S5',
    title: 'Dégaine avec un mousqueton non conforme, ensemble immobilisé',
    illustrates: 'P7 ; RM-10',
    equipmentCodes: codes([s5.set, s5.rope]),
  });
  scenario({
    id: 'S6',
    title: 'Emprunt perso de raquettes en retard, emprunteur avec email',
    illustrates: 'P6, notifications ; RM-25',
    equipmentCodes: codes([s6Item]),
    borrowerIds: [br.hugo.id],
    loanIds: [s6Loan.id],
  });
  scenario({
    id: 'S7',
    title: "Adhérent sans participation pour l'exercice en cours",
    illustrates: 'P5 ; RM-18',
    equipmentCodes: [],
    borrowerIds: [br.ines.id],
  });
  scenario({
    id: 'S8',
    title: 'Sortie falaise validée : 6 cordes et 24 dégaines réservées',
    illustrates: 'P3, P4 ; RM-19, RM-27',
    equipmentCodes: [],
    outingIds: [o2.id],
  });
  scenario({
    id: 'S9',
    title: "Corde empruntée dont l'échéance de contrôle est passée pendant l'emprunt",
    illustrates: 'P1 ; RM-31',
    equipmentCodes: codes([s9]),
    loanIds: [o3Loan.id],
  });
  scenario({
    id: 'S10',
    title: 'Emprunt perso refusé : baudrier réservé aux sorties officielles',
    illustrates: 'P5 ; RM-17, RM-28',
    equipmentCodes: codes(s10),
  });
  scenario({
    id: 'S11',
    title: 'Baudrier importé sans date de fabrication',
    illustrates: 'P1 ; RM-08',
    equipmentCodes: codes([s11]),
  });
  scenario({
    id: 'S12',
    title: "Rebut proposé en attente d'un administrateur",
    illustrates: 'P8 ; RM-06',
    equipmentCodes: codes([s12]),
  });
  scenario({
    id: 'S13',
    title: 'Dix casques neufs à contrôler avant mise en service',
    illustrates: 'P9 ; RM-26',
    equipmentCodes: codes(s13),
  });
  scenario({
    id: 'S14',
    title: 'DVA introuvable après la sortie raquettes',
    illustrates: 'P1 ; disponibilité',
    equipmentCodes: codes([s14]),
  });
  scenario({
    id: 'S15',
    title: 'Trésorier et éditeur, sans habilitation EPI',
    illustrates: 'Droits ; cumul de rôles',
    equipmentCodes: [],
    userIds: [u.morel.id],
  });
  scenario({
    id: 'V2',
    title: 'Fin de vie proche : date limite dans 12 jours',
    illustrates: 'Verdict ; RM-33',
    equipmentCodes: codes([v2]),
  });
  scenario({
    id: 'V7',
    title: "Fin de vie : date limite dépassée, seule l'année est connue",
    illustrates: 'Verdict ; RM-32',
    equipmentCodes: codes([v7]),
  });
  scenario({
    id: 'V8',
    title: "Non utilisable : un composant de l'ensemble est immobilisé",
    illustrates: 'Verdict ; RM-10',
    equipmentCodes: codes([v8.set, v8.bolt]),
  });

  // --- Les étiquettes QR (demande du 06/12, H105) -------------------------------------------
  // Construites en dernier : aucun identifiant ni code d'avant ne bouge. Sans étiquette : le
  // matériel créé depuis moins de 30 jours (S13, les mousquetons de réserve) et un équipement sur
  // six ; imprimée : le matériel des quatre autres sites (H95) et un sur six ; les autres, confirmée.
  const recent = dd(-30);
  const physicalIdentifiers: PhysicalIdentifierRow[] = [];
  const otherSiteIds = new Set(otherSites.map((o) => o.site.id));
  b.equipment.forEach((eq, i) => {
    const createdOn = isoDate(eq.createdAt.slice(0, 10));
    if (compareDates(createdOn, recent) > 0 || i % 6 === 0) return;
    const printedOn = dd(-5);
    const printed = otherSiteIds.has(eq.siteId) || i % 6 === 1;
    const labelOn = compareDates(createdOn, importOn) > 0 ? createdOn : importOn;
    physicalIdentifiers.push({
      id: b.id(printed ? printedOn : labelOn),
      equipmentId: eq.id,
      kind: 'qr',
      value: eq.internalCode,
      createdAt: `${printed ? printedOn : labelOn}T09:00:00.000Z`,
      printedAt: `${printed ? printedOn : labelOn}T09:00:00.000Z`,
      printedBy: u.roux.id,
      ...(printed
        ? {}
        : { confirmedAt: `${addDays(labelOn, 7)}T10:00:00.000Z`, confirmedBy: u.roux.id }),
    });
  });

  // --- S1 : un mouvement saisi par erreur, puis annulé (RM-07, R22 ; 06/12, H108) ------------
  // Écrit en dernier : aucun identifiant ni code d'avant ne bouge. C. Martin range le Coffre et
  // note par glissement (« Non scannée ») un mouvement sur un baudrier resté au Local matériel ;
  // il l'annule le lendemain. Le mouvement reste au journal, marqué annulé ; le baudrier n'a pas
  // bougé.
  const s1Moved = s1[1];
  if (!s1Moved) throw new Error('Jeu incomplet');
  const wrongMove = b.move(
    s1Moved,
    dd(-40),
    u.martin.id,
    { siteId: sites.aplemont.id, locationId: loc.apChest.id },
    'swipe',
  );
  b.correct(
    wrongMove,
    dd(-39),
    u.martin.id,
    "Saisi sur le mauvais équipement : le baudrier n'a pas quitté le Local matériel",
  );
  // --- Une sortie qui réserve tous les baudriers prêtables d'Aplemont (06/12, H114) -----------
  // Écrite en dernier : aucun identifiant ni code d'avant ne bouge, aucun scénario ne change.
  // Dans 7 jours, la sortie initiation réserve autant de baudriers d'Aplemont qu'une sortie
  // officielle peut en emprunter aujourd'hui (RM-16, RM-27, le verdict d'evaluateVerdict) : un
  // prêt perso d'un baudrier d'Aplemont rendu pendant la sortie montre l'avertissement de P5
  // ([PROPOSITION] H112). Les baudriers empruntés aujourd'hui ne comptent pas, même rendus avant.
  const loanableFor = (eq: EquipmentRow): boolean => {
    const model = Object.values(c.models).find((m) => m.id === eq.modelId);
    const type = Object.values(c.types).find((t) => t.id === model?.typeId);
    if (!model || !type) throw new Error(`Modèle inconnu : ${eq.internalCode}`);
    const state: EquipmentState = {
      code: eq.internalCode,
      safety: {
        recordedStatus: eq.safetyStatus,
        inspectionRequired: type.inspectionTemplateId !== undefined,
        ...(eq.nextInspectionDueOn ? { nextInspectionDueOn: eq.nextInspectionDueOn } : {}),
      },
      endOfLife: eq.endOfLife,
      availability: eq.availability,
      loanEnabled: eq.isLoanable,
      loanMode: effectiveLoanMode(type.loanMode, model.loanModeOverride, eq.loanModeOverride),
    };
    return evaluateVerdict(state, today, { loanKind: 'official_outing' }).loanable;
  };
  const apHarnessesLoanable = b.equipment.filter(
    (eq) =>
      eq.siteId === sites.aplemont.id &&
      eq.parentEquipmentId === undefined &&
      Object.values(c.models).find((m) => m.id === eq.modelId)?.typeId === types.BAU.id &&
      loanableFor(eq),
  ).length;
  const o4 = outing({
    title: 'Sortie initiation',
    startOn: dd(7),
    endOn: dd(8),
    place: 'Falaise école (lieu de démonstration)',
    leaderBorrowerId: br.claire.id,
    approvedByName: 'M. Garnier',
    approvedOn: dd(-3),
    approvalKind: 'noted',
    notedBy: u.roux.id,
    notedAt: `${dd(-3)}T18:00:00.000Z`,
    status: 'approved',
  });
  reservations.push(
    reservation({
      outingId: o4.id,
      siteId: sites.aplemont.id,
      startOn: o4.startOn,
      endOn: o4.endOn,
      status: 'active',
      createdBy: u.roux.id,
      lines: [{ typeId: types.BAU.id, quantity: apHarnessesLoanable }],
    }),
  );

  b.sortJournal();

  // --- Licences et cotisations des adhérents (phase B section 11, [HYPOTHÈSE H158]) ----------
  // Écrites en dernier : rien d'avant ne change. Tout emprunteur du jeu a sa licence de
  // l'exercice ; parmi les comptes adhérents, P. Dumas n'en a pas, et S. Vidal n'a pas payé sa
  // cotisation (la participation de RM-18). Décision du 08/12 : L. Henry, non majeure, n'a pas de
  // cotisation, qui ne peut pas être notée (H171) ; J. Durand, qui reçoit sa fiche, a sa licence et
  // pas de cotisation (H173).
  const mb = c.memberBorrowers;
  const licences: LicenceRow[] = [];
  const licencePaidOn = yearStart(currentYear);
  for (const borrower of [...Object.values(br), mb.girard, mb.vidal, mb.henry]) {
    licences.push({
      id: b.id(licencePaidOn),
      borrowerId: borrower.id,
      fiscalYear: currentYear,
      paidOn: licencePaidOn,
      recordedBy: u.morel.id,
    });
  }
  for (const borrower of [mb.girard, mb.dumas]) {
    const paidOn = addDays(licencePaidOn, 14);
    participations.push({
      id: b.id(paidOn),
      borrowerId: borrower.id,
      fiscalYear: currentYear,
      paidOn: compareDates(paidOn, today) > 0 ? today : paidOn,
      amountCents: DEMO_SETTINGS.participationAmountCents,
      recordedBy: u.morel.id,
    });
  }
  licences.push({
    id: b.id(licencePaidOn),
    borrowerId: mb.durand.id,
    fiscalYear: currentYear,
    paidOn: licencePaidOn,
    recordedBy: u.morel.id,
  });

  // --- Emprunts sans sortie (décision du 12/12) ---------------------------------------------
  // Tout prêt perso est une sortie perso (P5) : chaque emprunt perso en cours sans réservation
  // reçoit la sienne, retirée, aux dates du prêt ; sans lieu de la sortie, elle s'appelle
  // « Sortie perso de P. Nom ». Écrites en dernier : les identifiants d'avant ne changent pas.
  // [HYPOTHÈSE H191] Un emprunt sans date de retour (avant RM-20 modifiée le 05/12) donne une
  // sortie d'un jour, celui du prêt ; son lieu d'emprunt est le site du premier équipement.
  const typeIdOf = (equipmentId: string): string => {
    const eq = b.equipment.find((e) => e.id === equipmentId);
    const model = Object.values(c.models).find((x) => x.id === eq?.modelId);
    if (!eq || !model) throw new Error(`Équipement inconnu : ${equipmentId}`);
    return model.typeId;
  };
  const loans = b.loans.map((loan) => {
    if (loan.kind !== 'personal' || loan.status !== 'open' || loan.reservationId) return loan;
    const first = b.equipment.find((e) => e.id === loan.lines[0]?.equipmentId);
    if (!first) throw new Error(`Emprunt vide : ${loan.id}`);
    const counts = new Map<string, number>();
    for (const line of loan.lines) {
      const typeId = typeIdOf(line.equipmentId);
      counts.set(typeId, (counts.get(typeId) ?? 0) + 1);
    }
    const outing = reservation({
      kind: 'personal',
      borrowerId: loan.borrowerId,
      siteId: first.siteId,
      requestedSiteIds: [first.siteId],
      startOn: loan.loanedOn,
      endOn: loan.dueOn ?? loan.loanedOn,
      status: 'fulfilled',
      createdBy: loan.handedOverBy,
      createdAt: `${loan.loanedOn}T09:00:00.000Z`,
      createdByLoan: true,
      loanId: loan.id,
      lines: [...counts].map(([typeId, quantity]) => ({ typeId, quantity })),
    });
    reservations.push(outing);
    const attached: LoanRow = { ...loan, reservationId: outing.id };
    return attached;
  });

  return {
    today,
    settings: DEMO_SETTINGS,
    categories: Object.values(c.categories),
    types: Object.values(c.types),
    manufacturers: Object.values(c.manufacturers),
    models: Object.values(c.models),
    modelComponents: c.modelComponents,
    lifespanRules: c.lifespanRules,
    inspectionTemplates: Object.values(c.templates),
    sites: Object.values(c.sites),
    locations: Object.values(c.locations),
    users: Object.values(c.users),
    borrowers: [...Object.values(c.borrowers), ...Object.values(c.memberBorrowers)],
    participations,
    licences,
    qualificationTypes: c.qualificationTypes,
    outings: [o1, o3, o2, o4],
    reservations,
    loans,
    inspections: b.inspections,
    anomalies: b.anomalies,
    disposals: b.disposals,
    equipment: b.equipment,
    physicalIdentifiers,
    events: b.events,
    scenarios: scenarios as Record<ScenarioId, Scenario>,
  };
}
