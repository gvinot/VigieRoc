# LigneEquipement

Un équipement dans une liste : son identifiant, son verdict en `Pastille`, son nom et son lieu.

## Variantes

- Lien vers la fiche : `<a class="ep-ligne">` avec la flèche `chevron-right`.
- Refus dans une opération : `ep-ligne--refus` et la raison dans `ep-ligne__refus`, avec l'icône `octagon-x`.
- Sélection pour une action groupée : `<label class="ep-ligne">` avec une case à cocher ; cochée, la ligne prend le contour et le fond bleus.
- Une action sur la ligne (retirer, signaler) : `ep-ligne__action` avec `aria-label`.

## La ligne d'un équipement emprunté (inventaire)

Demande du club du 06/12 : « Lieu · Emplacement · emprunté · retour le JJ/MM/AA · P. Nom », par exemple « Aplemont · Coffre · emprunté · retour le 12/12/26 · L. Bernard ».

- Sans emplacement, la ligne s'en passe : « Aplemont · emprunté · retour le 12/12/26 · L. Bernard ».
- La date de retour en **JJ/MM/AA** : exception voulue à la règle JJ/MM/AAAA (Rédaction), pour cette ligne seulement. La fiche, l'historique et les autres dates gardent JJ/MM/AAAA.
- « P. Nom » (initiale du prénom, nom) seulement avec l'accès à l'annuaire des emprunteurs (`borrower.read`, phase B section 7) : l'API ne le donne pas sinon, et la ligne s'arrête à la date. Pour une sortie officielle, c'est le responsable de sortie.

## À faire, à éviter

- Toujours l'identifiant, en `code` : c'est ce qui est écrit sur l'étiquette.
- Un seul verdict, en pastille ; jamais le composant `Verdict` dans une liste.
