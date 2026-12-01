# L'Avent des énigmes

Calendrier de l'Avent mathématique : du 1er au 25 décembre, une énigme par jour en trois niveaux (Facile, Modéré, Difficile). Chaque bonne réponse rapporte une étoile, et un classement général départage les joueurs.

- **Front** : React + TypeScript (Vite), dans `src/`
- **Serveur** : Node + Express, dans `server/index.js` — sert l'API et, en production, le site compilé
- **Énigmes** : fichiers Markdown dans `challenges/`
- **Données** : un fichier JSON, `data/db.json`

## Démarrage

Prérequis : Node 20 ou plus récent.

```bash
./start.sh                # dev : Vite (rechargement à chaud) + API, port 5173
./start.sh dev 3000       # dev sur un autre port (l'API prend le port suivant)
./start.sh prod 5173      # build puis un seul serveur Node (site + API)
```

Le script installe les dépendances au premier lancement. Par défaut le site est servi sous `/advent/` (ex. `http://localhost:5173/advent/`).

### Variables d'environnement

| Variable | Défaut | Rôle |
|---|---|---|
| `BASE_PATH` | `/advent/` | Préfixe d'URL du site. `BASE_PATH=/` pour la racine. |
| `ADVENT_OPEN_DAY` | *(date du jour)* | Force le dernier jour ouvert (1 à 25), utile pour tester. |
| `DATA_DIR` | `./data` | Dossier contenant `db.json`. |

Exemple de test avec tous les jours ouverts et une base jetable :

```bash
ADVENT_OPEN_DAY=25 DATA_DIR=/tmp/advent-test ./start.sh
```

## Déploiement derrière Apache

Lancer en mode prod (`./start.sh prod 5173`), puis conserver le préfixe `/advent/` dans le proxy :

```apache
RedirectMatch 301 ^/advent$ /advent/
ProxyPreserveHost On
ProxyPass        /advent/ http://127.0.0.1:5173/advent/
ProxyPassReverse /advent/ http://127.0.0.1:5173/advent/
```

En mode dev derrière un domaine, ce domaine doit figurer dans `server.allowedHosts` de `vite.config.ts` (`home.x-ray.fr` y est déjà).

## Règles du jeu

- Le jour *N* de décembre s'ouvre à minuit (heure du serveur). Hors décembre, tout est fermé.
- Les trois niveaux se débloquent dans l'ordre : l'énoncé du niveau suivant n'est envoyé qu'après la bonne réponse.
- Les réponses sont des entiers (éventuellement négatifs ; un bouton **±** aide sur mobile).
- Après une mauvaise réponse, il faut attendre 5 secondes avant de réessayer.
- **Classement** : par nombre d'étoiles ; à égalité, celui qui a obtenu sa dernière étoile le plus tôt passe devant. Le serveur renvoie le top 100, la page en affiche 10.

## Comptes joueurs

Pas d'inscription : le joueur choisit un pseudo (unique, 2 à 20 caractères) et reçoit une **clé secrète** de 32 caractères. Cette clé :

- est conservée dans le navigateur et visible en cliquant sur son pseudo ;
- permet de retrouver son compte ailleurs (« J'ai déjà une clé ») ;
- n'est **pas** stockée en clair sur le serveur (seulement son empreinte SHA-256) : une clé perdue ne peut pas être retrouvée.

## Énigmes

Les énigmes sont dans `challenges/day-01.md` à `day-25.md` ; le format est décrit dans [challenges/FORMAT.md](challenges/FORMAT.md). En dev, les modifications sont prises en compte sans redémarrer ; en prod, il faut relancer le serveur.

Progression des niveaux scolaires :

| Jours | Facile | Modéré | Difficile |
|---|---|---|---|
| 1 – 7 | CM1/CM2 | 6ᵉ | 5ᵉ |
| 8 – 14 | 6ᵉ | 4ᵉ | 3ᵉ |
| 15 – 20 | 4ᵉ | 3ᵉ | 2nde |
| 21 – 25 | 3ᵉ | 1ʳᵉ | Terminale |

## Thèmes

Trois thèmes au choix en haut de page, mémorisés dans le navigateur : **Noël** (par défaut), **Doux** et **Terminal**. Les couleurs et polices sont des variables CSS dans `src/index.css` ; les effets propres à chaque thème sont en fin de `src/App.css`.

## Administration

Le serveur garde la base en mémoire : **toute modification manuelle de `data/db.json` doit se faire serveur arrêté**, sinon elle sera écrasée.

Supprimer un joueur (une sauvegarde datée `db.json.AAAAMMJJ-HHMMSS.bak` est créée) :

```bash
# arrêter le serveur, puis :
./delete-player.sh <pseudo>
./start.sh prod 5173
```

Pensez à sauvegarder régulièrement le dossier `data/` (il est exclu de git).

## API

Toutes les routes sont sous `<BASE_PATH>api/`. L'authentification se fait avec l'en-tête `Authorization: Bearer <clé>`.

| Méthode | Route | Auth | Description |
|---|---|---|---|
| `POST` | `/register` | – | `{ nickname }` → `{ key, profile }` |
| `GET` | `/me` | requise | Profil et étoiles du joueur |
| `GET` | `/days` | – | Jour ouvert et titres des énigmes disponibles |
| `GET` | `/days/:day` | optionnelle | Énoncés débloqués pour ce joueur |
| `POST` | `/days/:day/answer` | requise | `{ answer }` → `{ correct, profile }` |
| `GET` | `/leaderboard` | – | Top 100 |

## Développement

```bash
npm run build   # vérification TypeScript + build
npm run lint    # ESLint
```
