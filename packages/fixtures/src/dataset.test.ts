import {
  ALERT_TYPES,
  addDays,
  DEFAULT_ALERT_HORIZONS,
  VERDICT_TITLES,
  addMonths,
  daysBetween,
  effectiveLoanMode,
  effectivePermissions,
  equipmentAlerts,
  evaluateVerdict,
  fiscalYearOf,
  isoDate,
  labelStateOf,
  loanAlerts,
  parseInternalCode,
  type EquipmentState,
  type LoanKind,
} from '@app/domain';
import { describe, expect, it } from 'vitest';
import { buildDemoDataset } from './dataset';
import type { DemoDataset, EquipmentRow } from './model';

const today = isoDate('2026-12-02');
const data = buildDemoDataset(today);

const typeOf = (eq: EquipmentRow) => {
  const model = data.models.find((m) => m.id === eq.modelId);
  const type = data.types.find((t) => t.id === model?.typeId);
  if (!model || !type) throw new Error(eq.internalCode);
  return { model, type };
};

function state(eq: EquipmentRow): EquipmentState {
  const { model, type } = typeOf(eq);
  const parent = data.equipment.find((p) => p.id === eq.parentEquipmentId);
  const components = data.equipment.filter((c) => c.parentEquipmentId === eq.id);
  return {
    code: eq.internalCode,
    safety: {
      recordedStatus: eq.safetyStatus,
      inspectionRequired: type.inspectionTemplateId !== undefined,
      ...(eq.nextInspectionDueOn ? { nextInspectionDueOn: eq.nextInspectionDueOn } : {}),
    },
    endOfLife: eq.endOfLife,
    availability: eq.availability,
    loanEnabled: eq.isLoanable,
    loanMode: effectiveLoanMode(type.loanMode, model.loanModeOverride),
    ...(parent ? { parentCode: parent.internalCode } : {}),
    ...(components.length > 0 ? { components: components.map(state) } : {}),
  };
}

const byCode = (code: string) => {
  const eq = data.equipment.find((e) => e.internalCode === code);
  if (!eq) throw new Error(`Inconnu : ${code}`);
  return eq;
};
const verdictOf = (code: string, loanKind?: LoanKind) =>
  evaluateVerdict(state(byCode(code)), today, loanKind ? { loanKind } : {});
const settings = { ...DEFAULT_ALERT_HORIZONS, longLoanDays: data.settings.longLoanDays };
const alertsOf = (code: string) => {
  const eq = byCode(code);
  const s = state(eq);
  return equipmentAlerts(s, evaluateVerdict(s, today), { lengthUnknown: false }, today, settings);
};
const scenario = (id: keyof DemoDataset['scenarios']) => data.scenarios[id];
const first = (id: keyof DemoDataset['scenarios']) => {
  const code = scenario(id).equipmentCodes[0];
  if (!code) throw new Error(id);
  return code;
};

describe('Lieux du registre du club (Q48, H39)', () => {
  const siteName = (id: string | undefined) => data.sites.find((s) => s.id === id)?.name;

  it('six sites, chacun avec sa couleur, dans l’ordre du registre', () => {
    expect(data.sites.map((s) => [s.name, s.color])).toEqual([
      ['Aplemont', 'indigo'],
      ['Louis Blanc', 'sarcelle'],
      ['Descartes', 'moutarde'],
      ['Gonneville-la-Mallet', 'lavande'],
      ['Saint Jo', 'mousse'],
      ['Simone Veil', 'framboise'],
    ]);
  });

  it('quatre emplacements, chacun avec sa couleur', () => {
    expect(data.locations.map((l) => [siteName(l.siteId), l.name, l.color])).toEqual([
      ['Aplemont', 'Coffre', 'ocre'],
      ['Aplemont', 'Local matériel', 'ardoise'],
      ['Louis Blanc', 'Placard sortie', 'vieux-rose'],
      ['Descartes', 'Malle ouverture', 'prune'],
    ]);
  });

  it('aucun équipement sans site (Q53 n’est pas tranchée) ; l’emplacement est sur son site', () => {
    for (const eq of data.equipment) {
      expect(siteName(eq.siteId), eq.internalCode).toBeDefined();
      const location = data.locations.find((l) => l.id === eq.locationId);
      if (eq.locationId !== undefined) expect(location?.siteId, eq.internalCode).toBe(eq.siteId);
    }
  });

  it('le matériel de sortie perso est à Aplemont ou à Louis Blanc (Q59, répondue le 05/12)', () => {
    const personal = data.equipment.filter((e) => {
      const { model, type } = typeOf(e);
      return effectiveLoanMode(type.loanMode, model.loanModeOverride) === 'personal_allowed';
    });
    expect(personal.length).toBeGreaterThan(0);
    for (const eq of personal) {
      expect(siteName(eq.siteId), eq.internalCode).toMatch(/^(Aplemont|Louis Blanc)$/);
    }
  });

  it('aucun site ni emplacement vide : au moins trois lignes dans l’inventaire de chacun (H95)', () => {
    // Les lignes de l'inventaire : les équipements principaux, rebutés compris, sans composant.
    const lines = data.equipment.filter((e) => e.parentEquipmentId === undefined);
    for (const site of data.sites) {
      expect(lines.filter((e) => e.siteId === site.id).length, site.name).toBeGreaterThanOrEqual(3);
    }
    for (const location of data.locations) {
      expect(
        lines.filter((e) => e.locationId === location.id).length,
        location.name,
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it('hors d’Aplemont et de Louis Blanc, du matériel de sortie officielle ou non empruntable (H95)', () => {
    const others = data.equipment.filter(
      (e) => !/^(Aplemont|Louis Blanc)$/.test(siteName(e.siteId) ?? ''),
    );
    expect(others.length).toBeGreaterThan(0);
    for (const eq of others) {
      const { model, type } = typeOf(eq);
      expect(effectiveLoanMode(type.loanMode, model.loanModeOverride), eq.internalCode).not.toBe(
        'personal_allowed',
      );
    }
    const trunk = data.locations.find((l) => l.name === 'Malle ouverture');
    const inTrunk = data.equipment.filter(
      (e) => e.locationId === trunk?.id && e.parentEquipmentId === undefined,
    );
    for (const eq of inTrunk) expect(eq.isLoanable, eq.internalCode).toBe(false);
  });

  it('les équipements des scénarios gardent leurs sites', () => {
    const SITE_OF: Record<keyof DemoDataset['scenarios'], string | undefined> = {
      S1: 'Aplemont',
      S2: 'Louis Blanc',
      S3: 'Aplemont',
      S4: 'Aplemont',
      S5: 'Aplemont',
      S6: 'Louis Blanc',
      S7: undefined,
      S8: undefined,
      S9: 'Louis Blanc',
      S10: 'Aplemont',
      S11: 'Louis Blanc',
      S12: 'Louis Blanc',
      S13: 'Louis Blanc',
      S14: 'Louis Blanc',
      S15: undefined,
      V2: 'Louis Blanc',
      V7: 'Louis Blanc',
      V8: 'Aplemont',
    };
    for (const [id, site] of Object.entries(SITE_OF) as [keyof typeof SITE_OF, string][]) {
      for (const code of scenario(id).equipmentCodes) {
        expect(siteName(byCode(code).siteId), `${id} ${code}`).toBe(site);
      }
    }
  });
});

describe('Volumes de la phase C', () => {
  const isComponentType = (eq: EquipmentRow) => ['MOU', 'SAN'].includes(typeOf(eq).type.code);
  /** Types ajoutés le 03/12 (docs/listes-controle.md), en plus des volumes de la phase C. */
  const ADDED_TYPES = ['LON', 'CDL', 'DES', 'FRE', 'MVR'];
  const isAddedType = (eq: EquipmentRow) => ADDED_TYPES.includes(typeOf(eq).type.code);
  /** Le matériel des quatre autres sites, ajouté le 05/12 (H95), en plus aussi. */
  const OTHER_SITES = ['Descartes', 'Gonneville-la-Mallet', 'Saint Jo', 'Simone Veil'];
  const isOtherSite = (eq: EquipmentRow) =>
    OTHER_SITES.includes(data.sites.find((s) => s.id === eq.siteId)?.name ?? '');
  it('environ 120 équipements principaux', () => {
    const main = data.equipment.filter((e) => !isComponentType(e));
    expect(main.filter((e) => !isAddedType(e) && !isOtherSite(e))).toHaveLength(120);
    // Quelques équipements des cinq types ajoutés le 03/12, après les autres (D-24).
    expect(main.filter(isAddedType)).toHaveLength(11);
    // Une corde et deux dégaines sur chacun des quatre autres sites, créées en dernier (H95).
    expect(main.filter(isOtherSite)).toHaveLength(12);
  });
  it('40 dégaines et leurs 120 composants rattachés, plus 8 dégaines sur les autres sites', () => {
    const sets = data.equipment.filter((e) => typeOf(e).type.code === 'DEG');
    expect(sets.filter((e) => !isOtherSite(e))).toHaveLength(40);
    expect(sets.filter(isOtherSite)).toHaveLength(8);
    expect(data.equipment.filter((e) => e.parentEquipmentId !== undefined)).toHaveLength(144);
    for (const set of sets) {
      expect(data.equipment.filter((c) => c.parentEquipmentId === set.id)).toHaveLength(3);
    }
  });
  it('deux mousquetons libres en réserve à Aplemont, pour remplacer un composant (P8, V8)', () => {
    const free = data.equipment.filter(
      (e) => typeOf(e).type.code === 'MOU' && e.parentEquipmentId === undefined,
    );
    expect(free).toHaveLength(2);
    for (const c of free) {
      expect(c.safetyStatus).toBe('authorized');
      expect(c.availability).toBe('available');
      expect(data.sites.find((s) => s.id === c.siteId)?.name).toBe('Aplemont');
    }
  });
  it('30 emprunteurs (25, plus les 5 comptes adhérents de H158 et H173), 4 sorties (la sortie initiation depuis le 06/12, H114), deux ans d’historique', () => {
    expect(data.borrowers).toHaveLength(30);
    expect(data.outings).toHaveLength(4);
    const oldest = data.events[0]?.recordedAt.slice(0, 10) ?? today;
    expect(oldest).toBe(addMonths(today, -24));
  });
});

describe('Comptes adhérents (phase B section 11, H158)', () => {
  const year = fiscalYearOf(today, data.settings.fiscalYearStartMonth);
  const accountOf = (description: string) => {
    const user = data.users.find((u) => u.demoDescription.startsWith(description));
    const borrower = data.borrowers.find((b) => b.userId === user?.id);
    if (!user || !borrower) throw new Error(description);
    return {
      user,
      borrower,
      licence: data.licences.some((l) => l.borrowerId === borrower.id && l.fiscalYear === year),
      contribution: data.participations.some(
        (p) => p.borrowerId === borrower.id && p.fiscalYear === year,
      ),
    };
  };

  it.each([
    ['Adhérent à jour', true, true, true],
    ['Adhérent sans cotisation', true, true, false],
    ['Adhérent sans licence', true, false, true],
    // Décision du 08/12 : la cotisation d'un mineur ne se note pas (H171).
    ['Adhérent non majeur', false, true, false],
    // Décision du 08/12 : J. Durand reçoit sa fiche d'emprunteur (H173).
    ['Adhérent : consulte', true, true, false],
  ] as const)(
    '%s : majeur %s, licence %s, cotisation %s',
    (label, adult, licence, contribution) => {
      const a = accountOf(label);
      expect(a.user.roles).toEqual(['member']);
      expect(a.borrower.adultConfirmedOn !== undefined).toBe(adult);
      expect(a.licence).toBe(licence);
      expect(a.contribution).toBe(contribution);
      expect(a.borrower.email).toBe(a.user.email);
    },
  );

  it('les emprunteurs sans compte sont majeurs et ont leur licence de l’exercice', () => {
    for (const b of data.borrowers.filter((x) => x.userId === undefined)) {
      expect(b.adultConfirmedOn).toBeDefined();
      expect(data.licences.some((l) => l.borrowerId === b.id && l.fiscalYear === year)).toBe(true);
    }
  });

  it('décision du 08/12 : chaque compte qui n’a que le rôle Adhérent a sa fiche d’emprunteur', () => {
    for (const u of data.users.filter((x) => x.roles.every((r) => r === 'member'))) {
      expect(data.borrowers.filter((b) => b.userId === u.id)).toHaveLength(1);
    }
  });

  it('décision du 08/12 : aucune cotisation pour un emprunteur non majeur (H171)', () => {
    for (const b of data.borrowers.filter((x) => x.adultConfirmedOn === undefined)) {
      expect(data.participations.some((p) => p.borrowerId === b.id)).toBe(false);
    }
  });

  it('une licence au plus par emprunteur et par exercice', () => {
    const keys = data.licences.map((l) => `${l.borrowerId}|${String(l.fiscalYear)}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('une liste courte de diplômes, dans l’ordre', () => {
    expect(data.qualificationTypes.map((q) => q.order)).toEqual([0, 1, 2, 3]);
  });
});

describe('Listes de contrôle (Q22, validées le 03/12)', () => {
  const templateOf = (code: string) => {
    const type = data.types.find((t) => t.code === code);
    const template = data.inspectionTemplates.find((t) => t.id === type?.inspectionTemplateId);
    if (!template) throw new Error(code);
    return template;
  };
  const typeCode = (id: string | undefined) => data.types.find((t) => t.id === id)?.code;

  it.each([
    // type, nombre de points de la liste (docs/listes-controle.md)
    ['BAU', 7],
    ['CAS', 6],
    ['COR', 6],
    ['DEG', 7],
    ['LON', 6],
    ['CDL', 5],
    ['DES', 5],
    ['FRE', 4],
    ['MVR', 5],
  ] as const)('%s : %i points, source FFME « à remplacer »', (code, size) => {
    const template = templateOf(code);
    expect(template.items).toHaveLength(size);
    expect(template.sourceLabel).toBe('Recommandations EPI FFME 2009');
  });

  it('les textiles finissent par le point commun (FFME, p. 9-10)', () => {
    for (const code of ['BAU', 'CAS', 'COR', 'LON', 'CDL']) {
      expect(templateOf(code).items.at(-1)?.label).toBe(
        'Ni produit chimique ni chaleur anormale connus',
      );
    }
  });

  it('la grille d’exemple du baudrier est remplacée', () => {
    const labels = templateOf('BAU').items.map((i) => i.label);
    expect(labels).not.toContain('Pontet');
    expect(labels[0]).toBe("Points d'encordement : ni coupure ni brûlure");
  });

  it('P7, étape 5 : la liste de la dégaine vise ses composants, mousqueton puis sangle', () => {
    expect(templateOf('DEG').items.map((i) => typeCode(i.componentTypeId))).toEqual([
      'MOU',
      'MOU',
      'MOU',
      'MOU',
      'SAN',
      'SAN',
      'SAN',
    ]);
  });

  it('le contrôle d’une dégaine répond aux points de ses trois composants', () => {
    const set = byCode(first('S5'));
    const inspections = data.inspections.filter((i) => i.equipmentId === set.id);
    const parts = data.equipment.filter((c) => c.parentEquipmentId === set.id);
    expect(inspections.length).toBeGreaterThan(0);
    for (const inspection of inspections) {
      expect(inspection.results).toHaveLength(11);
      expect(new Set(inspection.results.map((r) => r.componentId))).toEqual(
        new Set(parts.map((p) => p.id)),
      );
    }
    // S5 : le point non conforme est celui du mousqueton côté corde.
    const last = inspections.at(-1);
    const failed = last?.results.filter((r) => r.result === 'non_compliant');
    expect(failed).toEqual([
      {
        item: "Doigt : revient seul et s'accroche bien au corps",
        componentId: byCode(scenario('S5').equipmentCodes[1] ?? '').id,
        result: 'non_compliant',
        comment: 'Mousqueton côté corde : le doigt ne se referme plus',
      },
    ]);
  });
});

describe('Intégrité', () => {
  it('D-24 : un numéro unique pour tout le parc', () => {
    const numbers = data.equipment.map((e) => parseInternalCode(e.internalCode)?.number);
    expect(new Set(numbers).size).toBe(data.equipment.length);
    expect(numbers.every((n) => n !== undefined)).toBe(true);
  });

  it('des identifiants uuid v7 uniques', () => {
    const ids = [
      ...data.equipment,
      ...data.events,
      ...data.loans,
      ...data.inspections,
      ...data.anomalies,
      ...data.users,
      ...data.borrowers,
      ...data.physicalIdentifiers,
    ].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
  });

  it('aucun événement dans le futur ; journal trié', () => {
    for (const e of data.events) expect(e.occurredAt.slice(0, 10) <= today).toBe(true);
    const recorded = data.events.map((e) => e.recordedAt);
    expect([...recorded].sort()).toEqual(recorded);
  });

  it('chaque équipement a son événement de création', () => {
    const created = new Set(
      data.events.filter((e) => e.eventType === 'created').map((e) => e.equipmentId),
    );
    for (const eq of data.equipment) expect(created.has(eq.id)).toBe(true);
  });

  it('RM-03 : un équipement n’est emprunté qu’une fois à la fois, et « emprunté » ⇔ ligne ouverte', () => {
    const open = data.loans.flatMap((l) =>
      l.lines.filter((x) => x.returnedOn === undefined).map((x) => x.equipmentId),
    );
    expect(new Set(open).size).toBe(open.length);
    for (const eq of data.equipment.filter((e) => e.parentEquipmentId === undefined)) {
      expect(eq.availability === 'on_loan').toBe(open.includes(eq.id));
    }
  });

  it('RM-29 : un composant suit la disponibilité et le site de son ensemble', () => {
    for (const c of data.equipment.filter((e) => e.parentEquipmentId !== undefined)) {
      const set = data.equipment.find((s) => s.id === c.parentEquipmentId);
      expect(c.availability).toBe(set?.availability);
      expect(c.siteId).toBe(set?.siteId);
    }
  });

  it('le même jour donne le même jeu', () => {
    expect(buildDemoDataset(today)).toEqual(data);
  });

  it('les dates suivent le jour de construction', () => {
    const later = buildDemoDataset(isoDate('2027-06-15'));
    const code = later.scenarios.V2.equipmentCodes[0];
    const eq = later.equipment.find((e) => e.internalCode === code);
    expect(eq?.endOfLife.kind === 'known' && daysBetween(later.today, eq.endOfLife.date)).toBe(12);
  });
});

describe('Les étiquettes QR (demande du 06/12, H105)', () => {
  const active = (eq: EquipmentRow) =>
    data.physicalIdentifiers.find((p) => p.equipmentId === eq.id && p.removedAt === undefined);
  const labelOf = (eq: EquipmentRow) => labelStateOf(active(eq));
  const main = data.equipment.filter((e) => e.parentEquipmentId === undefined);

  it('une partie sans étiquette, une partie imprimée, le reste confirmé', () => {
    const count = (state: string) => main.filter((e) => labelOf(e) === state).length;
    expect(count('unlabeled')).toBeGreaterThanOrEqual(15);
    expect(count('printed')).toBeGreaterThanOrEqual(15);
    expect(count('confirmed')).toBeGreaterThan(count('unlabeled') + count('printed'));
  });

  it('RM-12 : au plus un QR actif par équipement, qui porte son code seul', () => {
    const ids = data.physicalIdentifiers.map((p) => p.equipmentId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of data.physicalIdentifiers) {
      expect(p.value).toBe(data.equipment.find((e) => e.id === p.equipmentId)?.internalCode);
      expect(p.kind).toBe('qr');
      if (p.confirmedAt) expect(p.confirmedAt > (p.printedAt ?? '')).toBe(true);
      expect((p.confirmedAt ?? p.createdAt).slice(0, 10) <= today).toBe(true);
    }
  });

  it('le matériel créé ces 30 derniers jours n’a pas encore d’étiquette (S13)', () => {
    for (const code of scenario('S13').equipmentCodes)
      expect(labelOf(byCode(code))).toBe('unlabeled');
  });

  it('le matériel des quatre autres sites a son étiquette imprimée, pas encore confirmée (H95)', () => {
    const others = data.sites
      .filter((s) => !['Aplemont', 'Louis Blanc'].includes(s.name))
      .map((s) => s.id);
    const there = main.filter((e) => others.includes(e.siteId));
    expect(there.length).toBeGreaterThan(0);
    for (const eq of there) expect(labelOf(eq)).not.toBe('confirmed');
  });
});

describe('Les scénarios S1 à S15', () => {
  it('S1 : six baudriers d’Aplemont au contrôle échu', () => {
    const codes = scenario('S1').equipmentCodes;
    expect(codes).toHaveLength(6);
    for (const code of codes) {
      expect(verdictOf(code).restrictions[0]).toMatchObject({
        kind: 'to_inspect',
        cause: 'inspection_overdue',
      });
      expect(data.sites.find((s) => s.id === byCode(code).siteId)?.name).toBe('Aplemont');
      expect(alertsOf(code)).toContain('inspection_overdue');
    }
  });

  it('S2 : casque en obsolescence N-1, date limite dans 8 mois', () => {
    const eq = byCode(first('S2'));
    expect(eq.endOfLife).toMatchObject({ kind: 'known', date: addMonths(today, 8) });
    expect(alertsOf(eq.internalCode)).toContain('obsolescence_n1');
    expect(verdictOf(eq.internalCode).title).toBe('loanable');
  });

  it('S3 : corde de 70 m coupée à 66 m, toujours la même corde', () => {
    const eq = byCode(first('S3'));
    expect(eq.lengthM).toBe(66);
    expect(typeOf(eq).model.lengthM).toBe(70);
    expect(
      data.events.find((e) => e.equipmentId === eq.id && e.eventType === 'length_changed')?.payload,
    ).toEqual({
      fromM: 70,
      toM: 66,
    });
  });

  it('S4 : sangle remplacée, date limite de la dégaine recalculée et tracée', () => {
    const [setCode, oldCode, newCode] = scenario('S4').equipmentCodes;
    const set = byCode(setCode ?? '');
    const oldSling = byCode(oldCode ?? '');
    const newSling = byCode(newCode ?? '');
    expect(oldSling.parentEquipmentId).toBeUndefined();
    expect(oldSling.safetyStatus).toBe('disposed');
    expect(newSling.parentEquipmentId).toBe(set.id);
    const recalc = data.events.find(
      (e) => e.equipmentId === set.id && e.eventType === 'end_of_life_recalculated',
    );
    expect(recalc?.actorUserId).toBeUndefined();
    expect(recalc?.payload['from']).not.toEqual(recalc?.payload['to']);
    expect(set.endOfLife).toMatchObject({ kind: 'known', boundBy: 'component' });
    expect(verdictOf(set.internalCode).usable).toBe(true);
  });

  it('S5 : dégaine immobilisée, son mousqueton aussi', () => {
    const v = verdictOf(first('S5'));
    expect(v.title).toBe('immobilized');
    expect(v.restrictions.map((r) => r.kind)).toEqual(['immobilized', 'component_not_usable']);
    expect(data.anomalies.find((a) => a.equipmentId === byCode(first('S5')).id)?.status).toBe(
      'open',
    );
  });

  it('S6 : raquettes en retard, emprunteur avec email', () => {
    const loan = data.loans.find((l) => l.id === scenario('S6').loanIds?.[0]);
    if (!loan) throw new Error('S6');
    expect(loanAlerts(loan, today, settings)).toEqual(['loan_overdue']);
    expect(data.borrowers.find((b) => b.id === loan.borrowerId)?.email).toBeDefined();
  });

  it('S7 : pas de participation pour l’exercice en cours, mais pour le précédent', () => {
    const id = scenario('S7').borrowerIds?.[0];
    const years = data.participations.filter((p) => p.borrowerId === id).map((p) => p.fiscalYear);
    expect(years).toEqual([2025]);
  });

  it('S8 : sortie validée, 6 cordes et 24 dégaines réservées à Aplemont, toutes disponibles', () => {
    const outing = data.outings.find((o) => o.id === scenario('S8').outingIds?.[0]);
    expect(outing).toMatchObject({ status: 'approved', approvedByName: 'M. Garnier' });
    const reservation = data.reservations.find((r) => r.outingId === outing?.id);
    const aplemont = data.sites.find((s) => s.name === 'Aplemont')?.id;
    expect(reservation?.siteId).toBe(aplemont);
    for (const line of reservation?.lines ?? []) {
      const loanable = data.equipment.filter(
        (e) =>
          e.siteId === aplemont &&
          typeOf(e).type.id === line.typeId &&
          verdictOf(e.internalCode, 'official_outing').loanable,
      );
      expect(loanable.length).toBeGreaterThanOrEqual(line.quantity);
    }
  });

  it('S9 : corde empruntée devenue non utilisable pendant l’emprunt (RM-31)', () => {
    const code = first('S9');
    expect(byCode(code).availability).toBe('on_loan');
    // La sécurité d'abord : l'alerte critique sort en tête.
    expect(alertsOf(code).slice(0, 2)).toEqual(['loaned_not_usable', 'inspection_overdue']);
  });

  it('S10 : baudrier réservé aux sorties officielles, refusé en prêt perso', () => {
    for (const code of scenario('S10').equipmentCodes) {
      expect(verdictOf(code).loanable).toBe(true);
      expect(verdictOf(code, 'personal').loanBlockers).toEqual([
        { kind: 'loan_mode', mode: 'official_outing', requested: 'personal' },
      ]);
    }
  });

  it('S11 : baudrier sans date de fabrication, À compléter', () => {
    expect(verdictOf(first('S11')).title).toBe('to_complete');
    expect(alertsOf(first('S11'))).toContain('record_incomplete');
  });

  it('S12 : rebut proposé, en attente d’un administrateur', () => {
    const eq = byCode(first('S12'));
    expect(verdictOf(eq.internalCode).title).toBe('immobilized');
    expect(data.disposals.find((d) => d.equipmentId === eq.id)?.status).toBe('proposed');
  });

  it('S13 : dix casques neufs à contrôler avant mise en service', () => {
    const codes = scenario('S13').equipmentCodes;
    expect(codes).toHaveLength(10);
    for (const code of codes) {
      expect(verdictOf(code).restrictions).toEqual([{ kind: 'to_inspect', cause: 'recorded' }]);
      expect(byCode(code).firstUseStatus).toBe('never_used');
    }
  });

  it('S14 : DVA introuvable, toujours utilisable, pas prêtable', () => {
    const code = first('S14');
    expect(verdictOf(code)).toMatchObject({ title: 'usable', usable: true, loanable: false });
    expect(alertsOf(code)).toEqual(['missing']);
  });

  it('S15 : trésorier et éditeur sans habilitation', () => {
    const user = data.users.find((x) => x.id === scenario('S15').userIds?.[0]);
    if (!user) throw new Error('S15');
    const p = effectivePermissions(user.roles, user.qualifications, today);
    expect(p.has('finance.read')).toBe(true);
    expect(p.has('loan.write')).toBe(true);
    expect(p.has('inspection.record')).toBe(false);
  });
});

describe('Les cas du composant Verdict', () => {
  it('V2 : Fin de vie proche, dans 12 jours', () => {
    expect(verdictOf(first('V2'))).toMatchObject({
      title: 'end_of_life_near',
      endOfLifeNear: { daysLeft: 12 },
    });
  });
  it('V7 : Fin de vie, date calculée au plus prudent', () => {
    expect(verdictOf(first('V7')).title).toBe('end_of_life');
    expect(byCode(first('V7')).endOfLife).toMatchObject({
      earliestAssumed: 'year',
      date: '2026-01-01',
    });
    expect(alertsOf(first('V7'))).toContain('end_of_life_passed');
  });
  it('V8 : Non utilisable, un mousqueton immobilisé', () => {
    const [setCode, boltCode] = scenario('V8').equipmentCodes;
    expect(verdictOf(setCode ?? '').restrictions).toEqual([
      { kind: 'component_not_usable', components: [{ code: boltCode, title: 'immobilized' }] },
    ]);
  });

  it('la démonstration montre les neuf titres de bandeau', () => {
    const titles = new Set(data.equipment.map((e) => verdictOf(e.internalCode).title));
    expect([...titles].sort()).toEqual([...VERDICT_TITLES].sort());
  });

  it('et toutes les alertes de la phase B', () => {
    const present = new Set([
      ...data.equipment.flatMap((e) => alertsOf(e.internalCode)),
      ...data.loans
        .filter((l) => l.status === 'open')
        .flatMap((l) => loanAlerts(l, today, settings)),
      ...(data.anomalies.some((a) => a.status === 'open') ? (['open_anomaly'] as const) : []),
    ]);
    const expected = ALERT_TYPES.filter((t) => t !== 'inspection_soon' || present.has(t));
    expect([...present].sort()).toEqual([...expected].sort());
  });
});

describe('Dates limites (Q42)', () => {
  it('DVA et raquettes n’ont pas de date limite ; les mousquetons sont illimités', () => {
    for (const eq of data.equipment) {
      const code = typeOf(eq).type.code;
      if (code === 'DVA' || code === 'RAQ')
        expect(eq.endOfLife).toEqual({ kind: 'none', reason: 'not_ppe' });
      if (code === 'MOU') expect(eq.endOfLife).toMatchObject({ kind: 'none', reason: 'unlimited' });
    }
  });
});

describe('L’historique raconte chaque scénario (OPS-12, H108)', () => {
  const journal = (code: string) =>
    data.events.filter((e) => e.equipmentId === byCode(code).id).map((e) => e.eventType);

  it('chaque équipement d’un scénario a plus que sa création au journal, sauf le matériel neuf', () => {
    for (const s of Object.values(data.scenarios)) {
      for (const code of s.equipmentCodes) {
        // S13 : des casques neufs, jamais contrôlés ni prêtés ; leur création est toute l’histoire.
        if (s.id === 'S13') expect(journal(code)).toEqual(['created']);
        else expect(journal(code).length, `${s.id} ${code}`).toBeGreaterThan(1);
      }
    }
  });

  it('S1 : le dernier contrôle conforme date de plus d’un an', () => {
    for (const code of scenario('S1').equipmentCodes) {
      const last = data.events.filter(
        (e) => e.equipmentId === byCode(code).id && e.eventType === 'inspected',
      );
      expect(last.at(-1)?.payload['result']).toBe('compliant');
      expect(String(last.at(-1)?.payload['nextDueOn']) < today).toBe(true);
    }
  });

  it('S1 : un mouvement saisi par glissement, annulé le lendemain ; le baudrier n’a pas bougé (RM-07)', () => {
    const eq = byCode(scenario('S1').equipmentCodes[1] ?? '');
    const events = data.events.filter((e) => e.equipmentId === eq.id);
    const moved = events.find((e) => e.eventType === 'moved');
    const correction = events.find((e) => e.eventType === 'corrected');
    expect(moved?.accessMode).toBe('swipe');
    expect(correction).toMatchObject({ correctsEventId: moved?.id });
    expect(correction?.reason).toBeTruthy();
    expect(data.locations.find((l) => l.id === eq.locationId)?.name).toBe('Local matériel');
  });

  it('S4 : la sangle remplacée, la date limite recalculée automatiquement', () => {
    expect(journal(scenario('S4').equipmentCodes[0] ?? '')).toEqual(
      expect.arrayContaining(['component_replaced', 'end_of_life_recalculated']),
    );
  });

  it('S5 : le contrôle non conforme, l’anomalie et l’immobilisation', () => {
    expect(journal(scenario('S5').equipmentCodes[0] ?? '').slice(-3)).toEqual([
      'inspected',
      'anomaly_reported',
      'immobilized',
    ]);
  });

  it('S8 : la réservation porte sur des quantités, aucun équipement n’a encore d’événement de la sortie', () => {
    const outingId = scenario('S8').outingIds?.[0];
    expect(data.reservations.some((r) => r.outingId === outingId)).toBe(true);
    expect(data.loans.some((l) => l.outingId === outingId)).toBe(false);
    expect(data.events.some((e) => e.payload['outingId'] === outingId)).toBe(false);
  });

  it('S12 : l’anomalie, l’immobilisation, puis le rebut proposé', () => {
    expect(journal(scenario('S12').equipmentCodes[0] ?? '').slice(-3)).toEqual([
      'anomaly_reported',
      'immobilized',
      'disposal_proposed',
    ]);
  });
});

describe('La sortie initiation (06/12, [HYPOTHÈSE] H114)', () => {
  const initiation = () => {
    const outing = data.outings.find((o) => o.title === 'Sortie initiation');
    if (!outing) throw new Error('Sortie initiation');
    return outing;
  };

  it('validée, dans 7 jours, écrite en dernier', () => {
    const o = initiation();
    expect(o).toMatchObject({
      startOn: addDays(today, 7),
      endOn: addDays(today, 8),
      status: 'approved',
      approvedByName: 'M. Garnier',
    });
    expect(data.outings.at(-1)).toBe(o);
  });

  it('réserve tous les baudriers d’Aplemont prêtables aujourd’hui pour une sortie officielle', () => {
    const aplemont = data.sites.find((s) => s.name === 'Aplemont')?.id;
    const loanable = data.equipment.filter(
      (eq) =>
        eq.siteId === aplemont &&
        eq.parentEquipmentId === undefined &&
        typeOf(eq).type.code === 'BAU' &&
        verdictOf(eq.internalCode, 'official_outing').loanable,
    );
    expect(loanable.length).toBeGreaterThan(1);
    const reservations = data.reservations.filter((r) => r.outingId === initiation().id);
    expect(reservations).toHaveLength(1);
    expect(reservations[0]).toMatchObject({
      siteId: aplemont,
      status: 'active',
      lines: [{ typeId: data.types.find((t) => t.code === 'BAU')?.id, quantity: loanable.length }],
    });
  });
});

describe('Emprunts sans sortie (décision du 12/12) : tout emprunt perso en cours a sa sortie perso', () => {
  const open = data.loans.filter((l) => l.kind === 'personal' && l.status === 'open');

  it('chaque emprunt perso en cours porte une réservation perso retirée, créée par le prêt', () => {
    // Julien (sans date de retour), Hugo (S6, en retard) et Léa (dans les temps).
    expect(open).toHaveLength(3);
    for (const loan of open) {
      const outing = data.reservations.find((r) => r.id === loan.reservationId);
      expect(outing).toMatchObject({
        kind: 'personal',
        borrowerId: loan.borrowerId,
        status: 'fulfilled',
        createdByLoan: true,
        loanId: loan.id,
        startOn: loan.loanedOn,
        endOn: loan.dueOn ?? loan.loanedOn,
      });
      // Sans lieu de la sortie : le titre « Sortie perso de P. Nom » se lit à l'API.
      expect(outing?.outingPlace).toBeUndefined();
      expect(outing?.lines.reduce((n, l) => n + l.quantity, 0)).toBe(loan.lines.length);
    }
  });

  it('les emprunts rendus et ceux des sorties officielles n’en reçoivent pas', () => {
    const others = data.loans.filter((l) => !open.includes(l));
    expect(others.length).toBeGreaterThan(0);
    for (const loan of others) expect(loan.reservationId).toBeUndefined();
    expect(data.reservations.filter((r) => r.createdByLoan)).toHaveLength(3);
  });
});
