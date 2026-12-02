# LigneEquipement

Un équipement dans une liste : son identifiant, son verdict en `Pastille`, son nom et son lieu.

## Variantes

- Lien vers la fiche : `<a class="ep-ligne">` avec la flèche `chevron-right`.
- Refus dans une opération : `ep-ligne--refus` et la raison dans `ep-ligne__refus`, avec l'icône `octagon-x`.
- Sélection pour une action groupée : `<label class="ep-ligne">` avec une case à cocher ; cochée, la ligne prend le contour et le fond bleus.
- Une action sur la ligne (retirer, signaler) : `ep-ligne__action` avec `aria-label`.

## À faire, à éviter

- Toujours l'identifiant, en `code` : c'est ce qui est écrit sur l'étiquette.
- Un seul verdict, en pastille ; jamais le composant `Verdict` dans une liste.
