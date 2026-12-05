import { parseInternalCode } from '@app/domain';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { useClub, useMe } from '../api/queries';
import { EnTete } from '../ui/EnTete';
import { qrMatrix, qrPath, QUIET_ZONE, type QrMatrix } from './qr';

export const ETIQUETTES_HREF = '/etiquettes';

/**
 * Le gabarit unique ([HYPOTHÈSE H77]) : une planche A4 de 3 × 8 étiquettes de 70 × 37 mm, sans
 * marge sur les côtés. Les dimensions sont dans app.css (.planche).
 */
export const LABELS_PER_SHEET = 24;

/** L'adresse de la planche : les codes dans l'ordre de la sélection, gardés au rechargement. */
export function etiquettesHref(codes: readonly string[]): string {
  return `${ETIQUETTES_HREF}?${new URLSearchParams({ codes: codes.join(',') }).toString()}`;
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

/**
 * INV-07 · Étiquettes QR, au plus simple (section 9 : « planche imprimable ») : les équipements
 * choisis dans la sélection de l'inventaire, un QR qui contient le code seul, le code lisible
 * dessous et le nom du club (Q58), imprimés par le navigateur. Pas de maquette : l'écran reste sobre ; le choix du
 * gabarit viendra après.
 */
export function EtiquettesScreen() {
  const [params] = useSearchParams();
  const codes = readCodes(params);
  const navigate = useNavigate();
  const location = useLocation();
  const me = useMe().data;
  const canPrint = me?.permissions.includes('equipment.write') ?? false;

  const qr = useQuery({
    queryKey: ['etiquettes', codes],
    queryFn: () => Promise.all(codes.map(qrMatrix)),
    enabled: canPrint && codes.length > 0,
    staleTime: Infinity,
  });
  const sheets = chunk(codes, LABELS_PER_SHEET);
  // Le nom du club, à côté du QR (phase D, révision de D-24 ; Q58).
  const club = useClub();
  const clubName = club.data?.name;
  const ready = qr.data !== undefined && clubName !== undefined;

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
        <p className="corps sans-marge" role="status">
          {`${String(codes.length)} étiquette${codes.length > 1 ? 's' : ''} sur ${String(sheets.length)} planche${sheets.length > 1 ? 's' : ''} A4 de ${String(LABELS_PER_SHEET)} étiquettes (3 × 8, 70 × 37 mm).`}
        </p>
        <p className="legende texte-doux sans-marge">
          Dans la fenêtre d&apos;impression, choisissez : papier A4, échelle 100 %, marges « Aucune
          ».
        </p>
        {ready ? (
          <div className="planches" data-theme="clair">
            {sheets.map((sheet, s) => (
              <section
                key={sheet[0]}
                className="planche"
                aria-label={`Planche ${String(s + 1)} sur ${String(sheets.length)}`}
              >
                {sheet.map((code, i) => {
                  const matrix = qr.data[s * LABELS_PER_SHEET + i];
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
      <EnTete
        title="Étiquettes QR"
        onBack={() => {
          if (location.key === 'default') void navigate('/inventaire');
          else void navigate(-1);
        }}
      />
      <main className="ecran__contenu">{content}</main>
      {canPrint && codes.length > 0 && (
        <footer className="ecran__pied">
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            disabled={!ready}
            onClick={() => {
              window.print();
            }}
          >
            <Printer className="ep-icone" />
            Imprimer
          </button>
        </footer>
      )}
    </div>
  );
}
