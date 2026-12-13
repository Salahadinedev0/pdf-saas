# PDF SaaS Converter — Convertisseur PDF vers Word Haute Fidélité & Compression

Application SaaS full-stack de conversion de **PDF vers Word (`.docx`)** et de **compression PDF**, conçue pour préserver fidèlement la mise en page, les **tableaux**, les **images intégrées** et la typographie **arabe / RTL**, tout en restant hautement scalable grâce à l'OCR côté navigateur et au découplage asynchrone API / Workers.

---

## Fonctionnalités principales

- **Conversion PDF vers Word (`.docx`) haute fidélité**
  - **Mode Standard (100 % navigateur)** : extraction géométrique via `PDF.js` et OCR local via `Tesseract.js` (WebAssembly / Web Workers) sans surcharger le processeur serveur.
  - **Mode Analyse Visuelle par IA** : reconstruction multimodale avancée des formulaires doubles, zones à remplir, tableaux complexes et illustrations via l'API Gemini (`/api/gemini/analyze`).
  - **Vrais tableaux & images dans Word** : détection de colonnes et de tableaux Markdown transformés en véritables tableaux OpenXML (`<w:tbl>`), et extraction/intégration des images natives ou recadrées (`ImageRun`).
  - **Support avancé de l'arabe et du RTL** : reconstruction logique des glyphes visuels PDF (Presentation Forms), alignement paragraphe droite-à-gauche et tableaux bidirectionnels (`w:bidiVisual`).
- **Compression PDF serveur** : réduction de taille configurable avec traitement asynchrone par file d'attente.
- **Interface multilingue & SEO** : support `fr`, `en`, `es`, `de` avec préfixes d'URL, balises `hreflang`, `sitemap.xml` et `robots.txt` dynamiques.
- **Sécurité & Conformité** :
  - Limitation de débit (Rate Limiting), validation stricte par `Zod`, protection anti-bot Cloudflare Turnstile.
  - Quarantaine et inspection de sécurité PDF (détection JavaScript embarqué / fichiers chiffrés).
  - Route RGPD (`/api/gdpr/delete-my-ip`) et signalement d'abus (`/api/abuse/report`).
- **Architecture prête pour la montée en charge** :
  - Découplage API / Worker via la variable `ROLE` (`unified`, `api`, `worker`).
  - Stockage objet **Cloudflare R2** (ou disque local en développement), cache **Upstash Redis**, file distribuée **Upstash QStash**, base **Turso (LibSQL)** avec **Drizzle ORM** et observabilité **Sentry**.

---

## Stack technique

| Couche | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, Motion, Lucide Icons |
| **Traitement PDF & OCR client** | `PDF.js`, `Tesseract.js`, `docx` |
| **Backend & Workers** | Node.js, Express, `tsx`, `pdfjs-dist`, `@napi-rs/canvas`, `Piscina`, `@google/genai` |
| **Base de données** | Turso (LibSQL) + Drizzle ORM (fallback SQLite local `file:local.db` en dev) |
| **Infra Cloud (Prod)** | Cloudflare R2, Upstash Redis, Upstash QStash, Google Cloud Run, Sentry |
| **Tests & Charge** | Playwright (E2E), `tsx` tests unitaires/infra, `k6` (tests de charge) |

---

## Structure du projet

```text
├── api/                         # Point d'entrée serverless (Vercel)
├── k6/                          # Scripts de tests de charge k6
├── migrations/                  # Migrations Drizzle SQL
├── scripts/                     # Vérification env & suite de sécurité
├── src/
│   ├── __tests__/               # Tests DB, infra, sécurité et E2E Playwright
│   ├── db/                      # Schéma Drizzle, client LibSQL et dépôt jobs
│   ├── lib/
│   │   ├── cache/               # Adaptateur Redis / cache local
│   │   ├── convert/             # Extracteur PDF & images côté navigateur
│   │   ├── queue/               # Adaptateur QStash / file locale
│   │   ├── safety/              # Inspection sécurité des PDF
│   │   ├── storage/             # Adaptateur Cloudflare R2 / stockage local
│   │   ├── validators/          # Schémas Zod de protection
│   │   └── workers/convert/     # Pipeline serveur (parser, RTL, tables, images, DOCX, compression)
│   ├── messages/                # Fichiers de traduction
│   ├── App.tsx                  # Interface utilisateur principale & moteur client
│   └── locales.ts               # Dictionnaires de langues
├── CLOUD_RUN_AUTOSCALING.md     # Guide de déploiement et autoscaling Cloud Run
├── drizzle.config.ts            # Configuration Drizzle Kit
├── server.ts                    # Serveur Express + middleware Vite / API / Workers
└── vercel.json                  # Configuration de routage Vercel
```

---

## Installation & Démarrage local

### Prérequis

- **Node.js** `>= 20`
- **npm** `>= 9`

### 1. Cloner et installer les dépendances

```bash
git clone <URL_DU_REPO>
cd <NOM_DU_DOSSIER>
npm install
```

### 2. Configurer les variables d'environnement

Copiez le fichier d'exemple et renseignez vos clés (en développement local, le stockage, le cache, la file d'attente et la base de données basculent automatiquement sur les pilotes locaux si les variables cloud ne sont pas définies) :

```bash
cp .env.example .env
```

Variable principale pour le mode Analyse Visuelle IA :
- `GEMINI_API_KEY` : clé API utilisée côté serveur par la route `/api/gemini/analyze`.

### 3. Lancer le serveur de développement

```bash
npm run dev
```

L'application est accessible par défaut sur `http://localhost:3000`.

---

## Variables d'environnement principales

Consultez `.env.example` pour la liste complète :

| Variable | Description | Défaut / Remarque |
| :--- | :--- | :--- |
| `PORT` | Port HTTP du serveur Express | `3000` |
| `NODE_ENV` | Environnement (`development` \| `production`) | `development` en dev |
| `ROLE` | Rôle du processus (`unified` \| `api` \| `worker`) | `unified` |
| `GEMINI_API_KEY` | Clé API Gemini (côté serveur uniquement) | Requis pour le mode IA |
| `STORAGE_DRIVER` | Pilote de stockage (`local` \| `r2`) | `local` en dev si R2 absent |
| `CACHE_DRIVER` | Pilote de cache (`local` \| `redis`) | `local` en dev si Redis absent |
| `QUEUE_DRIVER` | Pilote de file (`local` \| `qstash`) | `local` en dev si QStash absent |
| `TURSO_DATABASE_URL` | URL de base Turso LibSQL | Requis en production |
| `TURSO_AUTH_TOKEN` | Jeton d'authentification Turso | Requis en production |
| `R2_*` | Identifiants Cloudflare R2 | Requis si `STORAGE_DRIVER=r2` |
| `UPSTASH_REDIS_*` | Identifiants Upstash Redis | Requis si `CACHE_DRIVER=redis` |
| `QSTASH_*` | Identifiants et clés de signature Upstash QStash | Requis si `QUEUE_DRIVER=qstash` |
| `SENTRY_DSN` | DSN Sentry pour le suivi des erreurs | Optionnel |
| `TURNSTILE_SECRET_KEY` | Clé secrète Cloudflare Turnstile | Optionnel |

---

## Scripts disponibles

| Commande | Action |
| :--- | :--- |
| `npm run dev` | Lance le serveur Express avec Vite en mode développement |
| `npm run build` | Compile le frontend (`vite build`) et le serveur (`dist/server.cjs`) |
| `npm start` | Démarre l'application compilée en production (`node dist/server.cjs`) |
| `npm run lint` | Vérifie le typage TypeScript (`tsc --noEmit`) |
| `npm test` | Exécute les tests de stockage et de base de données |
| `npm run test:e2e` | Lance les tests end-to-end Playwright |
| `npm run db:generate` | Génère les migrations Drizzle |
| `npm run db:migrate` | Applique les migrations sur la base de données |

---

## Déploiement & Scalabilité (API vs Workers)

Le serveur prend en charge le découplage asynchrone via la variable `ROLE` :

- **`ROLE=unified`** : mode tout-en-un (interface web + API + workers dans le même processus).
- **`ROLE=api`** : sert uniquement l'interface utilisateur et les routes API légères.
- **`ROLE=worker`** : expose uniquement `/api/health` et `/api/jobs/process` pour exécuter les tâches lourdes en arrière-plan.

Pour la configuration détaillée de l'autoscaling horizontal sur **Google Cloud Run** (API et Workers séparés), consultez [`CLOUD_RUN_AUTOSCALING.md`](./CLOUD_RUN_AUTOSCALING.md).

---

## Routes API principales

- `GET /api/health` — État de santé du service et des dépendances
- `POST /api/gemini/analyze` — Analyse visuelle multimodale d'une page PDF (tableaux, formulaires, zones d'images)
- `POST /api/upload` — Téléversement sécurisé et inspection PDF
- `POST /api/convert` — Soumission d'un job asynchrone (conversion / compression)
- `POST /api/jobs/process` — Webhook de traitement worker (signé par QStash en production)
- `GET /api/jobs/:id` — Statut du job et URL de téléchargement
- `GET /api/jobs/:id/preview` — Aperçu image de la première page du PDF
- `GET /api/ocr/languages` — Langues OCR disponibles (incluant `ara` pour l'arabe)
- `POST /api/gdpr/delete-my-ip` — Suppression des données et fichiers liés à l'IP cliente
- `POST /api/abuse/report` — Signalement d'abus

---

## Licence

Ce projet est distribué sous licence **MIT**. Consultez le fichier [`LICENSE`](./LICENSE) pour plus d'informations.

