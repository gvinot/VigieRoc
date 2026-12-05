# Onglets

Les sections de la fiche complète sur ordinateur (INV-02), les deux vues de l'Accueil et les files de travail d'Opérations sur téléphone (OPS-11).

## Ce que fournit l'écran

- `role="tablist"` avec `aria-label`, des `<button role="tab" aria-selected>`, et un panneau `role="tabpanel"` relié par `aria-controls`.
- Les flèches gauche et droite passent d'un onglet à l'autre.

## À faire, à éviter

- Masquer un onglet sans objet (Composition pour un équipement seul) ou sans permission (Finance).
- Sur téléphone, quand les onglets ne tiennent pas (par exemple quatre files avec leurs compteurs à 390 px), la rangée défile horizontalement ; un onglet ne passe jamais à la ligne, et l'onglet actif est ramené en entier dans la vue.
- Libellés courts dans l'onglet (« Contrôles », « Rebuts ») ; le titre de la liste garde le nom complet (« Contrôles à faire »).
