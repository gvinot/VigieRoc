import { parseInternalCode } from '@app/domain';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { useId, useRef, useState, type CSSProperties } from 'react';
import { newIdempotencyKey } from '../api/client';
import { useSearchParams } from 'react-router';
import { printLabels, useClub, useMe } from '../api/queries';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import {
  formatText,
  LABEL_FORMATS,
  LABEL_SIZES,
  labelsPerSheet,
  readLabelSize,
  type LabelSize,
} from './gabarits';
import { qrMatrix, qrPath, QUIET_ZONE, type QrMatrix } from './qr';

export const ETIQUETTES_HREF = '/etiquettes';

/** L'adresse de la planche : les codes dans l'ordre de la sélection, gardés au rechargement. */
export function etiquettesHref(codes: readonly string[], fromBasket = false): string {
  const params = new URLSearchParams({ codes: codes.join(',') });
  // Décision du 12/12 : lancée depuis le panier, l'impression en retire les imprimés (H199).
  if (fromBasket) params.set('panier', '1');
  return `${ETIQUETTES_HREF}?${params.toString()}`;
}

/** Les codes valides de l'adresse, sans doublon, dans leur ordre. */
export function readCodes(params: URLSearchParams): string[] {
  const raw = (params.get('codes') ?? '').split(',').map((c) => c.trim());
  return [...new Set(raw.filter((c) => parseInternalCode(c) !== undefined))];
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function QrCode({ code, matrix }: { code: string; matrix: QrMatrix }) {
  const side = matrix.size + 2 * QUIET_ZONE;
  return (
    <svg
      className="etiquette-qr__qr"
      viewBox={`0 0 ${String(side)} ${String(side)}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`QR ${code}`}
    >
      <path d={qrPath(matrix)} />
    </svg>
  );
}

/** Les dimensions du gabarit, lues par app.css (.planche, .etiquette-qr). */
function sheetStyle(size: LabelSize): CSSProperties {
  const f = LABEL_FORMATS[size];
  const mm = (n: number) => `${String(n)}mm`;
  return {
    '--colonnes': String(f.columns),
    '--etiquette-largeur': mm(f.widthMm),
    '--etiquette-hauteur': mm(f.heightMm),
    '--planche-marge-haut': mm(f.marginTopMm),
    '--planche-marge-cote': mm(f.marginSideMm),
    '--etiquette-retrait': mm(f.paddingMm),
    '--etiquette-ecart': mm(f.gapMm),
    '--qr-cote': mm(f.qrMm),
    '--code-corps': `${String(f.codePt)}pt`,
    '--club-corps': `${String(f.clubPt)}pt`,
  } as CSSProperties;
}

/**
 * INV-07 · Étiquettes QR, au plus simple (section 9 : « planche imprimable ») : les équipements
 * choisis dans la sélection de l'inventaire, un QR qui contient le code seul, le code lisible
 * dessous et le nom du club (Q58), imprimés par le navigateur. Pas de maquette : l'écran reste
 * sobre. Demande du club du 05/12 : la taille du QR se choisit, 10, 15 ou 24 mm, 10 mm par
 * défaut ; la planche s'adapte (gabarits.ts, [HYPOTHÈSE H88]). Demande du 06/12 (H103) : « Imprimer »
 * note les équipements de la planche « étiquette imprimée », puis ouvre l'impression.
 */
export function EtiquettesScreen() {
  const back = useRetour();
  const [params, setParams] = useSearchParams();
  const codes = readCodes(params);
  const fromBasket = params.get('panier') === '1';
  const size = readLabelSize(params);
  const perSheet = labelsPerSheet(size);
  const sizeLabelId = useId();
  const me = useMe().data;
  // Q93 (18/12) : imprimer les étiquettes est un droit de rôle, label.print.
  const canPrint = me?.permissions.includes('label.print') ?? false;

  const qr = useQuery({
    queryKey: ['etiquettes', codes],
    queryFn: () => Promise.all(codes.map(qrMatrix)),
    enabled: canPrint && codes.length > 0,
    staleTime: Infinity,
  });
  const sheets = chunk(codes, perSheet);
  // Le nom du club, à côté du QR (phase D, révision de D-24 ; Q58).
  const club = useClub();
  const clubName = club.data?.name;
  const ready = qr.data !== undefined && clubName !== undefined;
  const queryClient = useQueryClient();
  const [printNote, setPrintNote] = useState<{ ok: boolean; text: string }>();
  /** La même planche renvoyée garde sa clé ; une autre en tire une nouvelle. */
  const attempt = useRef<{ codes: string; key: string } | undefined>(undefined);
  const print = async () => {
    const joined = codes.join(',');
    if (attempt.current?.codes !== joined) {
      attempt.current = { codes: joined, key: newIdempotencyKey() };
    }
    try {
      await printLabels(codes, attempt.current.key, fromBasket);
      void queryClient.invalidateQueries({ queryKey: ['basket'] });
      void queryClient.invalidateQueries({ queryKey: ['equipment'] });
      void queryClient.invalidateQueries({ queryKey: ['scan'] });
      setPrintNote({
        ok: true,
        text:
          codes.length > 1
            ? `${String(codes.length)} équipements notés « étiquette imprimée ». Ils seront confirmés au premier scan par la caméra.`
            : `${codes[0] ?? ''} noté « étiquette imprimée ». Il sera confirmé au premier scan par la caméra.`,
      });
    } catch {
      // L'impression ne dépend pas du réseau : la planche s'imprime, l'état reste à noter.
      setPrintNote({
        ok: false,
        text: "L'impression n'a pas pu être notée dans l'inventaire. Réessayez « Imprimer » une fois la connexion revenue.",
      });
    }
    window.print();
  };

  let content;
  if (!me) {
    content = (
      <p className="corps texte-doux sans-marge" role="status">
        Chargement…
      </p>
    );
  } else if (!canPrint) {
    content = (
      <div className="ep-message ep-message--stop" role="alert">
        <p className="corps sans-marge">
          Votre profil ne permet pas d&apos;imprimer les étiquettes.
        </p>
      </div>
    );
  } else if (codes.length === 0) {
    content = (
      <div className="ep-message ep-message--neutre" role="status">
        <p className="corps sans-marge">
          Aucun équipement choisi. Sélectionnez-les dans l&apos;inventaire, puis « Imprimer les
          étiquettes ».
        </p>
      </div>
    );
  } else if (qr.error || club.error) {
    content = (
      <div className="ep-message ep-message--stop" role="alert">
        <p className="corps sans-marge">
          Les étiquettes n&apos;ont pas pu être préparées. Réessayez dans un instant.
        </p>
      </div>
    );
  } else {
    content = (
      <>
        <div className="ep-champ">
          <p id={sizeLabelId} className="ep-champ__libelle legende sans-marge">
            Taille du QR
          </p>
          <div className="ep-puces" role="group" aria-labelledby={sizeLabelId}>
            {LABEL_SIZES.map((s) => (
              <button
                key={s}
                type="button"
                className="ep-puce corps-fort"
                aria-pressed={s === size}
                onClick={() => {
                  const next = new URLSearchParams(params);
                  next.set('taille', String(s));
                  setParams(next, { replace: true });
                }}
              >
                {`${String(s)} mm`}
              </button>
            ))}
          </div>
        </div>
        <p className="corps sans-marge" role="status">
          {`${String(codes.length)} étiquette${codes.length > 1 ? 's' : ''} sur ${String(sheets.length)} planche${sheets.length > 1 ? 's' : ''} A4 de ${String(perSheet)} étiquettes (${formatText(size)}), QR de ${String(size)} mm.`}
        </p>
        <p className="legende texte-doux sans-marge">
          Dans la fenêtre d&apos;impression, choisissez : papier A4, échelle 100 %, marges « Aucune
          ».
        </p>
        {printNote && (
          <div
            className={`ep-message ${printNote.ok ? 'ep-message--info' : 'ep-message--stop'}`}
            role={printNote.ok ? 'status' : 'alert'}
          >
            <p className="corps sans-marge">{printNote.text}</p>
          </div>
        )}
        {ready ? (
          <div className="planches" data-theme="clair" style={sheetStyle(size)}>
            {sheets.map((sheet, s) => (
              <section
                key={sheet[0]}
                className="planche"
                aria-label={`Planche ${String(s + 1)} sur ${String(sheets.length)}`}
              >
                {sheet.map((code, i) => {
                  const matrix = qr.data[s * perSheet + i];
                  return (
                    <div key={code} className="etiquette-qr">
                      {matrix && <QrCode code={code} matrix={matrix} />}
                      <span className="etiquette-qr__code">{code}</span>
                      <span className="etiquette-qr__club">{clubName}</span>
                    </div>
                  );
                })}
              </section>
            ))}
          </div>
        ) : (
          <p className="corps texte-doux sans-marge" role="status">
            Préparation des QR…
          </p>
        )}
      </>
    );
  }

  return (
    <div className="ecran ecran--etiquettes">
      <EnTete title="Étiquettes QR" onBack={back} />
      <main className="ecran__contenu">{content}</main>
      {canPrint && codes.length > 0 && (
        <footer className="ecran__pied">
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            disabled={!ready}
            onClick={() => void print()}
          >
            <Printer className="ep-icone" />
            Imprimer
          </button>
        </footer>
      )}
    </div>
  );
}
