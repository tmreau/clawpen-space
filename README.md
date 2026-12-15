# Open space (`clawpen-space`)

Plugin OpenClaw « feature plugin » qui ajoute une page native **Open space** dans la barre latérale du Control UI.

- Une pièce par agent (`host.agents`), un bureau par session (`host.sessions.observe`) avec personnage pixel-art (session, sous-agent, robot pour une automation).
- Filtre « Sessions » : 24 h (par défaut) / 7 jours / toutes. Les sessions actives, en attente ou bloquées restent toujours visibles ; un agent sans session dans la période n'a pas de pièce, sauf en mode « toutes ».
- Vue hôtel (en bas de page, masquable, état mémorisé) : open space isométrique façon Habbo Hotel. Bureau de direction vitré pour `main` (îlot en bois sombre, fauteuils en cuir, bibliothèque, canapé) et 6 pôles d'agents dans l'open space. Chaque agent a sa couleur (t-shirts, chaises, tapis, plaque, légende) ; la direction est en costume. Déco en mobis façon Habbo : canapés et fauteuils Club (HC), trône, lampes Club, bonsaïs, ventilateurs rares, téléporteur, machine à glaces, coussins rares, table basse en verre, Mochamaster ; plus coin café, frigo, ping-pong, babyfoot, tableau blanc et affiche clawpen encadrée. Une session invoquée (`spawnedBy`) entre par la porte, traverse la pièce et s'assoit à un bureau libre de son pôle ; une session qui disparaît repart par la porte. Bulles et écrans selon l'état ; clic sur un personnage = sélection.
- États : au travail, en attente, bloquée/interrompue, en pause. Métriques, légende, panneau de détail.
- Liens d'invocation (`spawnedBy`, ou `parentSessionKey` pour les clés `:subagent:`) : flèches SVG courbes animées, accent entre agents différents, vertes dans le même agent ; sélecteur en cours (par défaut) / + récents (< 15 min) / tous / masqués ; flash « main invoque doc » à l'apparition d'un enfant.
- Temps réel : la requête observée de l'hôte suit les événements de session ; un rafraîchissement anti-rebond est forcé sur l'événement Gateway `sessions.changed`, avec un secours toutes les 12 s (onglet visible et page affichée).
- « Ouvrir à côté » via `host.dock.openSession` si l'hôte le propose, et « Aller à la session » via `host.sessions.open`.

Aucune opération serveur ni outil d'agent : `src/index.ts` ne déclare qu'un contrat vide.

## Installer depuis GitHub

```sh
openclaw plugins install git:github.com/tmreau/clawpen-space
# ou une version précise
openclaw plugins install git:github.com/tmreau/clawpen-space@<tag-ou-commit>
```

Mise à jour à chaud : `openclaw plugins install --force git:github.com/tmreau/clawpen-space` (`openclaw plugins update clawpen-space` exige que la gateway soit arrêtée).

Le dossier `dist/` est versionné : l'installation depuis git ne lance pas de build.

## Développer

```sh
npm install
npm run build      # régénère dist/ et le manifeste, à committer
npm run validate
openclaw plugins install --force .
```

Après une modification côté navigateur : `npm run build`, puis **Plugins → Advanced → Customize UI → Reload plugin UI**.
