# Open space (`clawpen-space`)

Plugin OpenClaw « feature plugin » qui ajoute une page native **Open space** dans la barre latérale du Control UI.

- Une pièce par agent (`host.agents`), un bureau par session (`host.sessions.observe`) avec personnage pixel-art (session, sous-agent, robot pour une automation).
- Filtre « Sessions » : 24 h (par défaut) / 7 jours / toutes. Les sessions actives, en attente ou bloquées restent toujours visibles ; un agent sans session dans la période n'a pas de pièce, sauf en mode « toutes ».
- Vue hôtel (en bas de page, masquable, état mémorisé) : open space isométrique façon Habbo Hotel. Bureau de direction vitré pour `main` (îlot en bois sombre, fauteuils en cuir, bibliothèque, canapé) un pôle dev et 5 pôles d'agents dans l'open space. Chaque agent a sa couleur (t-shirts, chaises, tapis, plaque, légende) ; la direction est en costume. Déco en mobis façon Habbo : canapés et fauteuils Club (HC), trône, lampes Club, bonsaïs, ventilateurs rares, téléporteur, machine à glaces, coussins rares, table basse en verre, Mochamaster ; plus coin café, frigo, ping-pong, babyfoot, tableau blanc et affiche clawpen encadrée. Pôle dev (`</>`, près du tableau blanc : bureaux noirs, double écran avec du code, fauteuils gamer, baie de serveurs, canard en caoutchouc) : toute session de développement y va, quel que soit son agent, et ses personnages portent un casque audio. Une session est « dev » si elle a un worktree/dépôt, travaille dans un dossier de code (`/worktrees/`, `/repos/`, `/src/`…), appartient à un groupe « dev », mentionne un skill de dev Make.org (`make-feature`, `make-plan-executor`, `make-commit`…) ou un vocabulaire de dev dans son titre ou son résumé d'activité (feature, code, implémentation, commit, MR/PR, build, plugin, app, projet, web, React, Vite, Docker, conteneur, dépôt, prototype…), travaille sous `~/Workspace/`, ou a été lancée par une session dev. Les automations et les sessions principales d'agent n'y vont jamais. Une session active (au travail, en attente, bloquée) s'assoit à un bureau de son pôle ; une session en pause va en zone de détente (canapés HC, ping-pong, bar, babyfoot, coussins, machine à glaces, fontaine ; la direction profite d'abord du trône et du coin salon de son bureau) et revient à son bureau quand elle se remet au travail. Toute session qui devient visible (nouvelle, invoquée, ou révélée par un filtre) entre par la porte ; toute session masquée (filtre, archivage) sort par la porte. Déplacements par recherche de chemin sur la grille de la pièce (contournement du mobilier, passage par la porte vitrée de la direction). Bulles et écrans selon l'état ; clic sur un personnage = sélection.
- Vue du haut : la tuile de l'agent par défaut (`main`) est fixe, toujours affichée en premier ; la tuile « </> Pôle dev » est fixe, toujours affichée en second et regroupe les sessions de développement de tous les agents (même règle que la vue hôtel) ; les autres pôles d'agents suivent, triés par activité, et n'apparaissent que s'ils ont des sessions dans la période (ou en mode « toutes »).
- **Pôles** (depuis 0.2.0) :
  - **Direction** : l'agent par défaut de la Gateway (`host.agents.defaultId`), sinon `main`, sinon le premier agent.
  - **Pôle dev** : s'il existe un agent dont l'id est `dev` ou finit par `-dev` / `_dev` (ex. `make-dev`), le pôle dev **est** son pôle : il porte son nom et son emoji, reçoit toutes ses sessions et les sessions de développement des autres agents. Sans agent dev, un pôle « </> Pôle dev » générique est affiché comme avant.
  - **Autres agents** : îlots regroupés par **famille de préfixe** (partie de l'id avant le premier tiret : `make-product` et `make-ops` côte à côte), dans l'ordre de la config. S'il y a plus d'agents que d'îlots (5), ceux qui ont des sessions sur la période passent d'abord.
  - **Détection dev resserrée** : indices structurels (worktree/dépôt, dossier de code, `~/Workspace/`, groupe « dev », lancée par une session dev), skills `make-*` de dev, et seulement quelques mots propres au développement (feature, implémentation, refacto, MR/PR, merge/pull request, hotfix, bugfix, worktree). Les mots courants (app, api, plugin, projet, web, git, build…) ne suffisent plus.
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
