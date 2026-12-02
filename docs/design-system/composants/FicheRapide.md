# FicheRapide

L'écran qui s'ouvre après le scan d'un équipement : un exemple d'assemblage des composants, à suivre pour tous les écrans de fiche.

## Ordre de lecture

1. `EnTete` avec le code de l'équipement.
2. Nom de l'équipement en `titre-carte`, emplacement en `legende`.
3. `Verdict`, consigne repliée derrière le bouton i, avec sa trace : qui a décidé et jusqu'à quand. Elle remplace les lignes « Dernier contrôle » et « Prochain contrôle ».
4. Les trois dimensions en `Pastille` : sécurité, disponibilité, état physique.
5. En bas, le `Bouton` principal adapté au verdict, puis « Signaler une anomalie ».
6. `BarreNavigation`.

## À faire, à éviter

- Adapter le bouton principal au verdict : Prêter si Prêtable, Enregistrer le retour si Emprunté, Contrôler si À contrôler, Compléter la fiche si À compléter. Aucun bouton Prêter si la réponse Prêter est Non.
- Les boutons portent leur icône du vocabulaire `Icones` : `hand-helping` pour Prêter, `message-square-warning` pour Signaler une anomalie.
- Poser `ep-verdict--scan` sur le verdict quand la fiche s'ouvre après un scan.
- Laisser « Signaler une anomalie » sur toutes les fiches, quel que soit le verdict.
- Tout doit tenir sur un écran de téléphone sans défiler jusqu'au bouton principal.
