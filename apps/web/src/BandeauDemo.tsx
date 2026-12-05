/**
 * Phase B, section 9 : « Un bandeau "Démonstration" reste visible en permanence. » Il surmonte
 * chaque écran tant que le frontend parle à l'API simulée.
 */
export function BandeauDemo() {
  return (
    <p className="bandeau-demo mini capitales" role="note">
      Démonstration
    </p>
  );
}
