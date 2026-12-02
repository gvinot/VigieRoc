# Consignes pour travailler sur ce dépôt

- Langue : documentation, commentaires, messages de commit et tests en français. Identifiants du code en anglais, comme les tables (phase C) ; libellés d'écran en français, selon le glossaire de la phase B.
- Références : `docs/README.md` indexe le cadrage (`01`), les phases B, C et D (`02` à `04`), les règles traduites (`06`), les données fictives, le design system et les maquettes. Une règle métier vient toujours d'une de ces sources ; lire la section concernée avant de coder.
- Écrans : suivre `docs/maquettes/` et les modes d'emploi de `docs/design-system/composants/` ; reprendre `docs/design-system/easypi.css` plutôt que réinventer des styles. Le vocabulaire affiché est celui du glossaire (`02-fonctionnel.md`, section 1) et du design system (Rédaction).
- Ne jamais inventer une règle, réglementaire ou métier. Un choix non écrit dans les sources est marqué `[HYPOTHÈSE]`, une proposition `[PROPOSITION]`, une question ouverte `[QUESTION]`, et listé dans `docs/06-regles-metier.md`.
- `packages/domain` : aucune dépendance, aucune lecture de l'horloge, la date du jour passée en paramètre. Chaque règle RM-xx a ses tests par tables de cas. L'automatisme ne peut que restreindre (RM-04).
- L'écran ne calcule jamais un verdict : il affiche celui de `evaluateVerdict`.
- Avant de proposer une modification : `pnpm run check` doit passer.
- Éviter le surdéveloppement : construire seulement ce que le parcours en cours demande.
