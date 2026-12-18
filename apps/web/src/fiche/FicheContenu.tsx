import type { ActionCode, EffectiveSafetyStatusDto, ScanResponse } from '@app/contracts';
import type { AccessMode, SafetyStatus, VerdictTitle } from '@app/domain';
import {
  ArchiveX,
  ArrowRightLeft,
  Check,
  ClipboardCheck,
  HandHelping,
  Hourglass,
  MessageSquareWarning,
  OctagonX,
  Pencil,
  TriangleAlert,
  Undo2,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router';
import { newIdempotencyKey } from '../api/client';
import { declareLabelMissing, scanQuery } from '../api/queries';
import { rebutHref } from '../anomalie/texte';
import { formatDate, placeLabel } from '../format';
import {
  AVAILABILITY_LABELS,
  EFFECTIVE_SAFETY_STATUS_LABELS,
  NOT_AUTHORIZED_REASON_LABELS,
  PHYSICAL_CONDITION_LABELS,
  SAFETY_STATUS_LABELS,
} from '../labels';
import { AjoutPanier } from '../panier/AjoutPanier';
import { Feuille } from '../ui/Feuille';
import { Lieu } from '../ui/Lieu';
import { ChoisirListe } from './ChoisirListe';
import { DonnerDureeDeVie } from './DonnerDureeDeVie';
import { FAMILY_ICON, Verdict } from './Verdict';
import { VERDICT_FAMILIES, type VerdictFamily } from './verdictText';

export const SAFETY_PASTILLE: Readonly<
  Record<SafetyStatus, { className: string; Icon: LucideIcon }>
> = {
  authorized: { className: 'ep-pastille--autorise', Icon: Check },
  to_inspect: { className: 'ep-pastille--controle', Icon: TriangleAlert },
  immobilized: { className: 'ep-pastille--immobilise', Icon: OctagonX },
  disposed: { className: 'ep-pastille--rebute', Icon: ArchiveX },
};

/** La pastille de « Non autorisé », par la gravité du verdict (composant Icones). */
const FAMILY_PASTILLE: Readonly<Partial<Record<VerdictFamily, string>>> = {
  attente: 'ep-pastille--controle',
  stop: 'ep-pastille--immobilise',
  rebute: 'ep-pastille--rebute',
};

/**
 * La pastille du statut de sécurité effectif ([VALIDÉ le 07/12], design system, Verdict) : celle
 * d'un statut enregistré, ou « Non autorisé », avec la couleur et l'icône de la famille du
 * verdict, suivi de sa raison et de « automatique » en légende. L'API donne le statut ; l'écran ne
 * le déduit pas. Le statut enregistré n'y figure pas : il est dans l'historique.
 */
export function PastilleSecurite({
  safety,
  verdictTitle,
}: {
  safety: EffectiveSafetyStatusDto;
  verdictTitle: VerdictTitle;
}) {
  if (safety.status !== 'not_authorized') {
    const pastille = SAFETY_PASTILLE[safety.status];
    return (
      <span className={`ep-pastille ${pastille.className} etiquette`}>
        <pastille.Icon className="ep-icone" />
        {SAFETY_STATUS_LABELS[safety.status]}
      </span>
    );
  }
  const family = VERDICT_FAMILIES[verdictTitle];
  const Icon = FAMILY_ICON[family];
  return (
    <>
      <span className={`ep-pastille ${FAMILY_PASTILLE[family] ?? ''} etiquette`}>
        <Icon className="ep-icone" />
        {EFFECTIVE_SAFETY_STATUS_LABELS.not_authorized}
      </span>
      <span className="legende texte-doux fiche__raison">
        {`${NOT_AUTHORIZED_REASON_LABELS[safety.reason]} · automatique`}
      </span>
    </>
  );
}

interface PrimaryAction {
  readonly code: ActionCode;
  readonly label: string;
  readonly Icon?: LucideIcon;
  readonly path: string;
}

/**
 * Le bouton principal adapté au verdict (composant FicheRapide) : Prêter si Prêtable,
 * Enregistrer le retour si Emprunté, Contrôler si À contrôler ; Traiter l'anomalie pour un
 * équipement immobilisé (phase B, fiche équipement) ; Retour de maintenance pour un équipement en
 * maintenance (section 4). Seules les actions que l'API permet
 * apparaissent. « À compléter » se complète depuis la trace du verdict (demande du 06/12, H124).
 */
function primaryAction({ equipment, actions }: ScanResponse): PrimaryAction | undefined {
  const { verdict } = equipment;
  if (verdict.loanable && actions.includes('loan')) {
    return { code: 'loan', label: 'Prêter', Icon: HandHelping, path: 'pret' };
  }
  if (actions.includes('return')) {
    return { code: 'return', label: 'Enregistrer le retour', Icon: Undo2, path: 'retour' };
  }
  if (actions.includes('return_from_maintenance')) {
    return {
      code: 'return_from_maintenance',
      label: 'Retour de maintenance',
      Icon: Wrench,
      path: 'retour-maintenance',
    };
  }
  if (verdict.title === 'to_inspect' && actions.includes('inspect')) {
    return { code: 'inspect', label: 'Contrôler', Icon: ClipboardCheck, path: 'controle' };
  }
  if (actions.includes('decide_anomaly')) {
    return { code: 'decide_anomaly', label: "Traiter l'anomalie", path: 'anomalie' };
  }
  return undefined;
}

/**
 * « Étiquette manquante » (demande du 06/12, H104), avec label.print (Q93, H231) : l'équipement revient
 * « à étiqueter », et le journal le note. Ce n'est pas une anomalie : le verdict ne change pas.
 * Demande du 06/12 ([VALIDÉ le 06/12], H110, modifie H104) : une feuille demande confirmation,
 * comme les autres actions qui écrivent au journal ; « Annuler » ne fait rien.
 */
function EtiquetteManquante({
  equipmentId,
  code,
  onDone,
}: {
  equipmentId: string;
  code: string;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  // La feuille s'ouvre sur l'écran, pas dans la piste du glissement, qui défile et se déplace.
  const [confirming, setConfirming] = useState<Element>();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();
  const key = useRef(newIdempotencyKey());
  const title = `Marquer l’étiquette de ${code} comme manquante ?`;
  const declare = async () => {
    setPending(true);
    setFailure(undefined);
    try {
      const done = await declareLabelMissing(equipmentId, key.current);
      setConfirming(undefined);
      onDone();
      queryClient.setQueryData(scanQuery(code).queryKey, (old) =>
        old
          ? {
              ...old,
              equipment: done.equipment,
              actions: old.actions.filter((a) => a !== 'declare_label_missing'),
            }
          : old,
      );
      void queryClient.invalidateQueries({ queryKey: ['equipment'] });
      void queryClient.invalidateQueries({ queryKey: ['scan', code] });
    } catch {
      setFailure("L'étiquette manquante n'a pas pu être notée. Réessayez dans un instant.");
    } finally {
      setPending(false);
    }
  };
  return (
    <>
      <button
        type="button"
        className="ep-bouton ep-bouton--pleine corps-fort"
        onClick={(e) => {
          setFailure(undefined);
          setConfirming(e.currentTarget.closest('.ecran') ?? document.body);
        }}
      >
        Étiquette manquante
      </button>
      {confirming &&
        createPortal(
          <Feuille
            label={title}
            onClose={() => {
              if (!pending) setConfirming(undefined);
            }}
          >
            <h2 className="titre-section sans-marge">{title}</h2>
            <div className="feuille__section">
              <p className="corps sans-marge">Elle repassera « à étiqueter ».</p>
              {failure && (
                <div className="ep-message ep-message--stop" role="alert">
                  <p className="corps sans-marge">{failure}</p>
                </div>
              )}
              <button
                type="button"
                className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
                disabled={pending}
                onClick={() => void declare()}
              >
                {pending ? 'Enregistrement…' : 'Marquer manquante'}
              </button>
              <button
                type="button"
                className="ep-bouton ep-bouton--pleine corps-fort"
                disabled={pending}
                onClick={() => {
                  setConfirming(undefined);
                }}
              >
                Annuler
              </button>
            </div>
          </Feuille>,
          confirming,
        )}
    </>
  );
}

/**
 * Le contenu de la fiche rapide (OPS-02), dans l'ordre du design system : nom et emplacement,
 * verdict, trois pastilles, puis les actions en bas. C'est ce panneau qui glisse.
 */
export function FicheContenu({
  data,
  afterScan,
  banner,
}: {
  data: ScanResponse;
  afterScan: boolean;
  /** Un message en tête de fiche, par exemple la fin de la série sur le site. */
  banner?: ReactNode;
}) {
  const navigate = useNavigate();
  const { equipment, actions } = data;
  const [labelNoted, setLabelNoted] = useState(false);
  const primary = primaryAction(data);
  const base = `/equipement/${equipment.code}`;
  const place = [equipment.siteName, equipment.locationName].filter(Boolean).join(' · ');
  // OPS-03, 05/12 : le lieu de retour de l'emprunt en cours, s'il est renseigné (H90).
  const returnPlace = equipment.currentLoan?.returnPlace;

  return (
    <div className="fiche">
      {banner}
      <div>
        {/* [HYPOTHÈSE H216] Le nom interne, s'il y en a un, au-dessus du modèle. */}
        <h2 className="titre-carte sans-marge">{equipment.internalName ?? equipment.modelName}</h2>
        {equipment.internalName && (
          <p className="legende texte-doux sans-marge">{equipment.modelName}</p>
        )}
        <p className="legende texte-doux sans-marge">
          <Lieu color={equipment.placeColor}>{place}</Lieu>
        </p>
        {returnPlace && (
          <p className="legende texte-doux sans-marge">
            {'Lieu de retour : '}
            <Lieu color={returnPlace.placeColor}>{placeLabel(returnPlace)}</Lieu>
          </p>
        )}
      </div>
      <Verdict equipment={equipment} afterScan={afterScan} historyHref={`${base}/historique`} />
      {/* Demande du club du 07/12 : les trois pastilles côte à côte, alignées par le haut ; la
          raison de « Non autorisé » sous la pastille de sécurité, sans décaler les deux autres. */}
      <div className="fiche__dimensions">
        <div className="fiche__dimension">
          <PastilleSecurite
            safety={equipment.safetyStatus}
            verdictTitle={equipment.verdict.title}
          />
        </div>
        <div className="fiche__dimension">
          <span
            className={`ep-pastille etiquette${equipment.availability === 'reserved' ? ' ep-pastille--info' : ''}`}
          >
            {AVAILABILITY_LABELS[equipment.availability]}
          </span>
        </div>
        <div className="fiche__dimension">
          <span className="ep-pastille etiquette">
            {PHYSICAL_CONDITION_LABELS[equipment.physicalCondition]}
          </span>
        </div>
      </div>
      <div className="fiche__actions">
        {equipment.pendingDisposal && (
          // Demande du 07/12 : le rebut attend un administrateur ; aucune décision sur l'anomalie ne
          // passe d'ici là. Avec disposal.approve, la validation s'ouvre d'ici.
          <div className="ep-message ep-message--attente" role="status">
            <p className="ep-message__titre corps-fort sans-marge">
              <Hourglass className="ep-icone" />
              Rebut en attente
            </p>
            <p className="corps sans-marge">
              {`Proposé par ${equipment.pendingDisposal.proposedBy.displayName} le ${formatDate(equipment.pendingDisposal.proposedOn)}. Un administrateur le valide ou le refuse.`}
            </p>
          </div>
        )}
        {equipment.pendingDisposal && actions.includes('approve_disposal') && (
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={() => {
              if (equipment.pendingDisposal) {
                void navigate(rebutHref(equipment.pendingDisposal.id));
              }
            }}
          >
            Valider ou refuser le rebut
          </button>
        )}
        {primary && (
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={() => {
              // R22 : le mode d'accès à la fiche suit l'opération qu'elle ouvre.
              const state: { access: AccessMode } = { access: afterScan ? 'scan' : 'swipe' };
              void navigate(`${base}/${primary.path}`, { state });
            }}
          >
            {primary.Icon && <primary.Icon className="ep-icone" />}
            {primary.label}
          </button>
        )}
        {actions.includes('choose_checklist') && (
          // Demande du 07/12 : la ligne Sécurité dit « Liste de contrôle manquante ».
          <ChoisirListe typeId={equipment.typeId} typeName={equipment.typeName} />
        )}
        {actions.includes('set_lifespan') && (
          // Décision du 16/12 ([HYPOTHÈSE H217]) : son type, un EPI, n'a aucune durée de vie.
          <DonnerDureeDeVie typeId={equipment.typeId} typeName={equipment.typeName} />
        )}
        {actions.includes('report_anomaly') && (
          <button
            type="button"
            className="ep-bouton ep-bouton--pleine corps-fort"
            onClick={() => {
              // R22 : le signalement garde le mode d'accès à la fiche.
              const state: { access: AccessMode } = { access: afterScan ? 'scan' : 'swipe' };
              void navigate(`${base}/signalement`, { state });
            }}
          >
            <MessageSquareWarning className="ep-icone" />
            Signaler une anomalie
          </button>
        )}
        {actions.includes('add_to_basket') && <AjoutPanier code={equipment.code} />}
        {actions.includes('move') && (
          // OPS-10, décision du 16/12 : déplacer cet équipement, comme le mouvement groupé du sac.
          <button
            type="button"
            className="ep-bouton ep-bouton--pleine corps-fort"
            onClick={() => void navigate(`${base}/deplacer`)}
          >
            <ArrowRightLeft className="ep-icone" />
            Déplacer
          </button>
        )}
        {actions.includes('edit') && (
          // Décision du 16/12 : « Modifier l'équipement », avec equipment.write (INV-03).
          <button
            type="button"
            className="ep-bouton ep-bouton--pleine corps-fort"
            onClick={() => void navigate(`${base}/modifier`)}
          >
            <Pencil className="ep-icone" />
            Modifier l&apos;équipement
          </button>
        )}
        {actions.includes('propose_disposal') && (
          // [PROPOSITION du 07/12, H126] En Fin de vie, avec disposal.propose (P8).
          <button
            type="button"
            className="ep-bouton ep-bouton--pleine ep-bouton--danger corps-fort"
            onClick={() => void navigate(`${base}/rebut`)}
          >
            <ArchiveX className="ep-icone" />
            Proposer le rebut
          </button>
        )}
        {actions.includes('declare_label_missing') && (
          <EtiquetteManquante
            equipmentId={equipment.id}
            code={equipment.code}
            onDone={() => {
              setLabelNoted(true);
            }}
          />
        )}
        {labelNoted && (
          <div className="ep-message ep-message--info" role="status">
            <p className="corps sans-marge">
              {`Étiquette notée manquante : ${equipment.code} revient dans « À étiqueter ».`}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
