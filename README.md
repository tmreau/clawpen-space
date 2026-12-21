# clawpp — Open plan

**clawpp** = **claw**-**p**en-**p**lan : un *open plan* (bureau paysager) pour les pinces d'OpenClaw.

Plugin OpenClaw « feature plugin » qui ajoute une page native **Open plan** dans la barre latérale du Control UI.

- Une pièce par agent (`host.agents`), un bureau par session (`host.sessions.observe`) avec personnage pixel-art (session, sous-agent, robot pour une automation).
- Filtre « Sessions » : 24 h (par défaut) / 7 jours / toutes. Les sessions actives, en attente ou bloquées restent toujours visibles ; un agent sans session dans la période n'a pas de pièce, sauf en mode « toutes ».
- Vue hôtel (à droite de la vue liste, toujours affichée, **pleine hauteur** : la vue liste défile dans sa colonne ; en dessous sur un écran étroit) : open plan isométrique façon Habbo Hotel. Bureau de direction vitré pour `main` (îlot en bois sombre, fauteuils en cuir, bibliothèque, canapé) un pôle dev et 5 pôles d'agents dans l'open plan. Chaque agent a sa couleur (t-shirts, chaises, tapis, plaque, légende) ; la direction est en costume. Déco en mobis façon Habbo : canapés et fauteuils Club (HC), trône, lampes Club, bonsaïs, ventilateurs rares, téléporteur, machine à glaces, coussins rares, table basse en verre, Mochamaster ; plus coin café, frigo, ping-pong, babyfoot, tableau blanc et affiche clawpen encadrée. Pôle dev (`</>`, près du tableau blanc : bureaux noirs, double écran avec du code, fauteuils gamer, baie de serveurs, canard en caoutchouc) : toute session de développement y va, quel que soit son agent, et ses personnages portent un casque audio. Une session est « dev » si elle a un worktree/dépôt, travaille dans un dossier de code (`/worktrees/`, `/repos/`, `/src/`…), appartient à un groupe « dev », mentionne un skill de dev Make.org (`make-feature`, `make-plan-executor`, `make-commit`…) ou un vocabulaire de dev dans son titre ou son résumé d'activité (feature, code, implémentation, commit, MR/PR, build, plugin, app, projet, web, React, Vite, Docker, conteneur, dépôt, prototype…), travaille sous `~/Workspace/`, ou a été lancée par une session dev. Les automations et les sessions principales d'agent n'y vont jamais. Une session active (au travail, en attente, bloquée) s'assoit à un bureau de son pôle ; une session en pause va en zone de détente (canapés HC, ping-pong, bar, babyfoot, coussins, machine à glaces, fontaine ; la direction profite d'abord du trône et du coin salon de son bureau) et revient à son bureau quand elle se remet au travail. Toute session qui devient visible (nouvelle, invoquée, ou révélée par un filtre) entre par la porte ; toute session masquée (filtre, archivage) sort par la porte. Déplacements par recherche de chemin sur la grille de la pièce (contournement du mobilier, passage par la porte vitrée de la direction). Bulles et écrans selon l'état ; clic sur un personnage = sélection.
- Vue du haut : la tuile de l'agent par défaut (`main`) est fixe, toujours affichée en premier ; la tuile « </> Pôle dev » est fixe, toujours affichée en second et regroupe les sessions de développement de tous les agents (même règle que la vue hôtel) ; les autres pôles d'agents suivent, triés par activité, et n'apparaissent que s'ils ont des sessions dans la période (ou en mode « toutes »).
- **Immeuble à étages** (depuis 0.3.0) — la vue hôtel montre un étage à la fois (onglets **RDC**, **+1**, **+2**…, avec le nombre de personnages) ; les personnages changent d'étage par l'**ascenseur** (mur du fond, voyant d'étage) :
  - **RDC** : la **direction** (agent par défaut de la Gateway, un seul pôle, bureau vitré) et la **salle de détente** (bar, salon Club, ping-pong, babyfoot), où vont les sessions en pause de **tous** les étages. Les nouvelles sessions entrent par la porte du RDC et prennent l'ascenseur ; celles qui disparaissent redescendent et sortent par la porte.
  - **Plans** : le RDC est une bande compacte (bureau de direction vitré à gauche, entrée, ascenseur, bar, salon Club et jeux) ; chaque étage de travail est une salle presque carrée (15 × 17) avec une **allée centrale dans l'axe de l'ascenseur** et **3 îlots de chaque côté** (pôle dev à gauche, près de l'ascenseur, du tableau blanc et de la baie de serveurs).
  - **+1 — open plan** : les agents **sans famille**, avec un **pôle dev** à l'emplacement 1, tenu par l'agent `dev` (sinon pôle dev générique).
  - **+2, +3… — une salle par famille** configurée, dans l'ordre de la config, avec **son propre pôle dev** tenu par l'agent `<préfixe>dev` (ex. `make-dev`). Un groupe qui dépasse son nombre de pôles continue à l'étage suivant.
  - **Travail de développement** : une session « dev » va au pôle dev de **sa famille** (celle de son agent), ou, pour la direction et les agents sans famille, de la famille dont un fragment de chemin (`paths`) apparaît dans son dossier de travail ; sinon au pôle dev de l'open plan.
  - **Détection dev** : indices structurels (worktree/dépôt, dossier de code, `~/Workspace/`, groupe « dev », lancée par une session dev), skills `make-*` de dev, et quelques mots propres au développement (feature, implémentation, refacto, MR/PR, merge/pull request, hotfix, bugfix, worktree).
  - **Vue liste** (à gauche) : pôles **groupés par étage**, comme un immeuble — le plus haut étage en premier, le **RDC en bas** ( avec le nombre de sessions au travail par étage) ; dans chaque étage, la direction ou le pôle dev d'abord, puis les autres agents par activité ; les couleurs sont celles de la vue hôtel. Le panneau de détail indique le pôle et l'étage.
- **Icône** : un immeuble (`assets/navigation-icon.svg`, déclaré par `controlUi.navigationIcon`), distinct de l'icône « Personnes » du Control UI ; variante pleine (`assets/navigation-icon-selected.svg`) quand l'entrée est sélectionnée, comme les icônes intégrées.
- **Détail d'une session** : en cliquant un bureau (vue liste) ou un personnage (vue hôtel), le détail s'ouvre **sous le pôle** de la session, sur toute la largeur de l'étage ; bouton **×** (ou Échap) pour le fermer.
- États : au travail, en attente, bloquée/interrompue, en pause. Métriques, légende, panneau de détail.
- Liens d'invocation (`spawnedBy`, ou `parentSessionKey` pour les clés `:subagent:`) : flèches SVG courbes animées, accent entre agents différents, vertes dans le même agent ; sélecteur en cours (par défaut) / + récents (< 15 min) / tous / masqués ; flash « main invoque doc » à l'apparition d'un enfant.
- Temps réel : la requête observée de l'hôte suit les événements de session ; un rafraîchissement anti-rebond est forcé sur l'événement Gateway `sessions.changed`, avec un secours toutes les 12 s (onglet visible et page affichée).
- « Ouvrir à côté » via `host.dock.openSession` si l'hôte le propose, et « Aller à la session » via `host.sessions.open`.


## Configuration

Dans la config OpenClaw, sous `plugins.entries.clawpp.config` (prise en compte sans réinstaller, relue toutes les minutes par la page) :

```json5
{
  title: "Whisky Corp",          // titre de la page et de l'entrée de barre latérale ; par défaut « <nom de l'agent par défaut> Corp »
  polesPerFloor: 6,              // pôles par étage, pôle dev compris (1 à 6) ; la direction a toujours un seul pôle
  openPlanLabel: "Open plan",  // nom de l'étage +1
  families: [
    {
      id: "makeorg",             // identifiant stable
      label: "Make.org",         // nom de l'étage
      prefix: "make-",           // agents dont l'id commence par ce préfixe
      emoji: "🏢",
      paths: ["/Workspace/makeorg"], // le travail de dev fait dans ces dossiers va au pôle dev de la famille
      polesPerFloor: 6,          // optionnel : remplace la valeur globale
    },
  ],
}
```

```sh
openclaw config set plugins.entries.clawpp.config '{"families":[{"id":"makeorg","label":"Make.org","prefix":"make-","emoji":"🏢","paths":["/Workspace/makeorg"]}]}' --strict-json
```

Le plugin expose une seule opération serveur, en lecture (`layout`), qui renvoie cette configuration normalisée à la page. Aucun outil d'agent.

## Installer depuis GitHub

```sh
openclaw plugins install git:github.com/tmreau/clawpp
# ou une version précise
openclaw plugins install git:github.com/tmreau/clawpp@<tag-ou-commit>
```

Mise à jour à chaud : `openclaw plugins install --force git:github.com/tmreau/clawpp` (`openclaw plugins update clawpp` exige que la gateway soit arrêtée).

Le dossier `dist/` est versionné : l'installation depuis git ne lance pas de build.

## Développer

```sh
npm install
npm run build      # régénère dist/ et le manifeste (schéma de config compris), à committer
npm run validate
openclaw plugins install --force .
```

Après une modification côté navigateur : `npm run build`, puis **Plugins → Advanced → Customize UI → Reload plugin UI**.
