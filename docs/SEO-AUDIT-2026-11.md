# Audit SEO et plan de visibilité Maison Miroir

Date de l'audit : 25 novembre 2026

## Résumé

Le site de production répond en HTTPS et sert déjà le contenu de la nouvelle boutique. L'ancien titre mariage rapporté dans Brave ne correspond pas au HTML actuellement reçu : il s'agit très probablement d'une ancienne donnée d'index ou d'un ancien extrait. Seuls Google Search Console et les outils de Brave peuvent confirmer l'état de leurs index.

Les principales anomalies vérifiées dans la production étaient les métadonnées génériques sur les fiches produits et la catégorie, l'absence de canonique, le favicon `.ico` en 404, une entrée newsletter dans le sitemap malgré une directive `noindex`, et des anciennes fiches produits non publiées qui répondaient en HTTP 200.

Les corrections sont présentes dans le dépôt et ont été testées sur le build local. Elles ne sont pas encore en production.

## Audit initial de la production

Observations effectuées sur `https://maison-miroir.fr` avant les changements :

- La page d'accueil, les pages produit, le catalogue, `robots.txt` et `sitemap.xml` répondaient en HTTP 200.
- HTTP et `www.maison-miroir.fr` redirigeaient en HTTP 308 vers `https://maison-miroir.fr`.
- Le titre d'accueil était `MAISON MIROIR - Première collection`. La description mentionnait déjà les deux tote bags, pas l'ancienne décoration de mariage.
- Les pages produit et catégorie héritaient du titre et de l'image Open Graph génériques. Aucune URL canonique ni donnée JSON-LD n'était rendue sur ces pages.
- L'image Open Graph d'accueil mesurait 941 × 1672 pixels, un format portrait peu adapté aux aperçus sociaux horizontaux.
- `/favicon.ico` renvoyait HTTP 404. Le monogramme `/email-assets/monogram.png` était servi en HTTP 200.
- Le sitemap incluait `/newsletter`, alors que la réponse de cette page portait `X-Robots-Tag: noindex, nofollow`. Il générait aussi un `lastmod` égal à l'heure de chaque requête, et non à la date d'une modification réelle.
- `robots.txt` était accessible et autorisait le site, avec `/admin` et `/api` exclus.
- Les anciennes fiches `/product/delices-du-mariage` et `/product/certificat-mariage-religieux` répondaient en HTTP 200 malgré le fait que ces produits ne soient plus publiés. Les exemples `/mariage` et `/decoration-mariage` renvoyaient déjà HTTP 404.
- Les pages publiques inspectées rendaient leur texte côté serveur et leurs produits étaient lisibles sans exécuter le JavaScript.
- Les variantes HTTPS et `www` fonctionnaient comme attendu. Le serveur annonce Nginx. Le fichier Nginx du dépôt prévoit les redirections observées, mais je n'ai pas eu d'accès shell au VPS pour comparer sa configuration active.
- L'API PageSpeed Insights a répondu HTTP 429. Aucun score LCP, CLS, INP ou score Lighthouse n'est donc rapporté. Aucun accès Search Console ou CrUX n'était disponible pour les données terrain.

Le résultat Brave décrit par le propriétaire est donc cohérent avec un extrait ancien : le HTML de production observé porte le nouveau nom d'activité, tandis que le moteur peut conserver son index jusqu'à une nouvelle exploration.

## Changements réalisés dans le dépôt

- Métadonnées de la page d'accueil, du catalogue, des produits, de l'histoire, de la FAQ et du contact réécrites avec des descriptions uniques, une langue française, des canoniques et des Open Graph propres.
- `metadataBase` fixé au domaine de production afin qu'une valeur d'environnement locale ne puisse pas produire de liens canoniques vers localhost.
- Création d'une image sociale Maison Miroir au format 1200 × 630 et déclaration du monogramme comme icône.
- Données structurées `Organization`, `OnlineStore` et `WebSite`, avec le logo et les comptes sociaux déjà indiqués par le site.
- Données `Product` et `Offer` fondées sur le prix et la disponibilité réellement chargés par le catalogue public du site. Elles ne sont émises qu'après le chargement du catalogue côté client.
- Redirection permanente de `/category/sacs` vers `/catalogue`, car les deux pages présentaient la même collection. Cela évite de partager les mêmes deux produits entre deux pages concurrentes.
- Anciennes fiches produits non publiées transformées en vraies 404, sans redirection artificielle vers l'accueil.
- Médias historiques sous `/images/` conservés, mais envoyés avec `X-Robots-Tag: noindex, nofollow`.
- Newsletter explicitement `noindex` et retirée du sitemap.
- Sitemap limité aux pages canoniques indexables, sans pages privées, transactionnelles, newsletter ou redirections. Les faux `lastmod` dynamiques ont été retirés.
- Notification IndexNow ajoutée après une release réussie par GitHub Actions. Le job ne soumet que les URL publiques touchées par les fichiers modifiés. Le fichier de vérification est public à la racine, comme le requiert le protocole.
- L'ancienne phrase sur la décoration de mariage a été retirée de l'introduction du README. Les données et images d'archives restent conservées, mais les anciennes images ne sont plus destinées à l'indexation.

Les propriétés `MerchantReturnPolicy` et `OfferShippingDetails` ne sont pas ajoutées à ce stade. La page de retours est marquée provisoire et les tarifs de livraison sont configurables. Les exposer en données structurées sans confirmation du texte juridique et des valeurs réellement actives risquerait de publier des informations fausses.

## Métadonnées finales prévues

Les valeurs ci-dessous correspondent au build local validé. Elles ne sont pas encore publiées en production.

| Page | Titre | Description |
|---|---|---|
| `/` | Maison Miroir \| Tote Bags & Modest Fashion | Découvrez Maison Miroir, une marque de tote bags et d'accessoires féminins inspirée par la modestie, l'élégance et l'identité. Explorez notre collection For Modest Girls. |
| `/catalogue` | Tote bags en coton - For Modest Girls \| Maison Miroir | Découvrez deux tote bags femme en toile 100 % coton de 340 GSM, imaginés autour de la modestie et de l'identité. Explorez la collection For Modest Girls. |
| `/product/modest-era` | Modest Era, tote bag noir en coton \| Maison Miroir | Modest Era : tote bag noir en toile 100 % coton de 340 GSM, format 38 × 42 × 15 cm. Découvrez la collection For Modest Girls. |
| `/product/paradise-way` | Paradise Way, tote bag marron en coton \| Maison Miroir | Paradise Way : tote bag marron en toile 100 % coton de 340 GSM, format 38 × 42 × 15 cm. Découvrez la collection For Modest Girls. |
| `/notre-histoire` | Notre histoire \| Maison Miroir | Découvrez l'histoire de Maison Miroir, une marque de mode féminine inspirée par la modestie, l'identité et l'élégance. |
| `/faq` | FAQ tote bags et boutique \| Maison Miroir | Consultez les réponses sur les tote bags en coton, les commandes, la livraison et les retours chez Maison Miroir. |
| `/contact` | Contacter Maison Miroir \| Boutique | Une question sur les tote bags ou la collection For Modest Girls ? Contactez Maison Miroir par e-mail. |
| `/newsletter` | Newsletter \| Maison Miroir | Recevez par e-mail les actualités de Maison Miroir et les informations sur ses collections. Cette page reste `noindex`. |
| `/category/sacs` | Redirection permanente vers `/catalogue` | Cette URL n'est pas une page canonique du sitemap. |

## Sitemap, robots et validation technique

Le build local répond en HTTP 200 sur `/robots.txt` et `/sitemap.xml`. Le sitemap contient l'accueil, le catalogue, l'histoire, la FAQ, le contact et les deux produits. Il ne contient pas la newsletter, les routes privées, les routes de paiement, le panier, ni `/category/sacs`.

Vérifications réalisées sur le build local :

- `npm run lint` : réussi.
- `npm run typecheck` : réussi.
- `npm run build` : réussi.
- Workflow GitHub Actions : YAML valide et job IndexNow présent.
- Script IndexNow : syntaxe valide. Il a conclu qu'aucune URL ne devait être notifiée pour le commit déjà présent et n'a envoyé aucune requête.
- HTML local : titres, descriptions et canoniques contrôlés pour toutes les pages indexables.
- Sitemap et robots : HTTP 200 et contenu vérifié.
- `/category/sacs` : redirection suivie vers `/catalogue`.
- Ancienne fiche produit : HTTP 404 dans le build local.
- `/images/certificat-mariage.jpg` : réponse avec `X-Robots-Tag: noindex, nofollow`.
- `/opengraph-image` : HTTP 200, image PNG.
- `/newsletter` : directive `noindex, nofollow`.

La performance mobile et les Core Web Vitals restent à mesurer après déploiement avec PageSpeed Insights et les rapports terrain Search Console. Le 429 reçu n'est pas un résultat de performance.

## Mots-clés et intentions

Aucun volume n'est avancé : aucun compte Keyword Planner, Search Console ni outil de mesure de volume n'était disponible. Les clusters suivants sont des hypothèses d'intention à confirmer avec les impressions et requêtes réelles.

| Page | Intention principale | Expressions secondaires |
|---|---|---|
| Accueil | Découvrir ou naviguer vers la marque | Maison Miroir, tote bags et modest fashion, accessoires féminins |
| Catalogue | Comparer et acheter un tote bag | tote bag femme en coton, tote bag 340 GSM, sac cabas coton |
| Modest Era | Acheter un tote bag noir précis | tote bag noir femme, tote bag coton noir, Modest Era |
| Paradise Way | Acheter un tote bag marron précis | tote bag marron femme, tote bag coton marron, Paradise Way |
| Notre histoire | Comprendre l'identité de la marque | mode pudique femme, modest fashion, modestie et élégance |
| FAQ | Résoudre une question avant achat | composition tote bag coton, dimensions tote bag, livraison et retours |

Les requêtes « tote bag musulmane » et « accessoires modest fashion » peuvent être testées dans Search Console si elles apparaissent naturellement. Ne pas les répéter artificiellement ni attribuer une identité à la personne qui recherche.

Les résultats consultés montrent une concurrence très large sur « tote bag femme » et « tote bag coton », notamment les marketplaces et des boutiques comme PALÂBA. Les résultats pour la mode pudique font apparaître des marques de vêtements telles que Maison YAFA ou AZDFFEN, qui sont des concurrents de positionnement plus que des vendeurs directement comparables de ces tote bags. Les noms Modest Era et Paradise Way sont des requêtes de marque à travailler avec des pages uniques.

## Indexation par moteur

### Google

1. Dans Search Console, ajouter la propriété de domaine `maison-miroir.fr`.
2. Copier le TXT fourni par Google dans la zone DNS du domaine, sans modifier les enregistrements MX, SPF, DKIM ou DMARC. Vérifier la propriété après propagation.
3. Dans **Sitemaps**, soumettre `https://maison-miroir.fr/sitemap.xml`.
4. Dans **Inspection de l'URL**, tester en direct puis demander l'indexation de `/`, `/catalogue`, `/product/modest-era` et `/product/paradise-way`. Ne pas demander l'indexation de la catégorie qui redirige.
5. Suivre **Indexation des pages** et **Performances > Résultats de recherche**. Les impressions, clics et requêtes permettront de vérifier si l'ancien extrait a disparu.

Une demande d'exploration ne garantit ni l'indexation ni un changement immédiat d'extrait. Google indique que cela peut prendre plusieurs jours ou semaines.

### Bing, DuckDuckGo et moteurs compatibles

1. Créer une propriété dans [Bing Webmaster Tools](https://www.bing.com/webmasters/). Si Search Console est déjà vérifiée, importer le domaine; sinon utiliser la vérification proposée par Bing.
2. Dans **Sitemaps**, soumettre `https://maison-miroir.fr/sitemap.xml`.
3. Dans **URL Submission**, soumettre les URL canoniques de la page d'accueil, du catalogue et des deux produits. Contrôler ensuite les soumissions et l'inspection d'URL.
4. L'IndexNow est préparé pour s'exécuter après une release réussie. Il ne force pas l'indexation Google et ne doit pas être présenté comme un moyen de forcer Brave.
5. DuckDuckGo maintient son propre crawler et ses propres sources, et précise que ses liens et images classiques proviennent largement de Bing. Maintenir Bing et ne pas bloquer DuckDuckBot.

### Brave

Après déploiement, ouvrir [Brave Search - Submit URL](https://search.brave.com/submit-url) et soumettre `https://maison-miroir.fr/` afin de demander une nouvelle exploration de l'URL canonique. Soumettre aussi le catalogue et les deux fiches si nécessaire. Une nouvelle exploration n'est pas une garantie d'indexation ou de positionnement.

## Croissance organique sur 90 jours

### Jours 1 à 30

- Déployer les corrections, puis vérifier les URLs en direct dans les trois interfaces de recherche.
- Demander l'exploration de la page d'accueil et des trois pages commerciales canoniques.
- Vérifier que les résultats affichent le nom d'activité et les descriptions actualisés; consigner les premières impressions et requêtes sans interpréter de faibles volumes.
- Vérifier le flux et les données de Google Merchant Center avant toute mise en avant gratuite des produits. Ne pas ajouter de GTIN ou d'avis inventés.

### Jours 31 à 60

- Publier une page utile sur les dimensions, le coton 340 GSM et l'entretien des sacs, après validation des spécifications.
- Améliorer les descriptions des deux fiches avec des différences réelles de couleur, message et usage, sans dupliquer la même phrase.
- Obtenir quelques liens éditoriaux légitimes via des médias de mode pudique, des créatrices pertinentes ou des partenaires réels. Éviter les achats de liens et les échanges artificiels.
- Confirmer que les profils sociaux liés au site utilisent le même nom et la même présentation.

### Jours 61 à 90

- Comparer les requêtes, impressions, clics et CTR dans Search Console et Bing Webmaster Tools.
- Renforcer uniquement les pages qui reçoivent des impressions qualifiées; ne pas créer de pages quasi identiques par mot-clé.
- Relier les contenus informatifs au catalogue et aux produits avec des liens internes descriptifs.
- Mesurer les conversions organiques avec les outils d'audience déjà consentis et disponibles; ne pas activer de suivi sans consentement.

## Blocages et état de déploiement

- **Pas de déploiement production effectué.** Le dépôt courant est sur `feat/commerce-launch-final` et comporte déjà de nombreux changements non validés touchant le checkout, le panier, les stocks, les paiements, Mondial Relay et d'autres fichiers. Le workflow de release déploie une image vérifiée depuis `main`. Déployer ce worktree risquerait d'inclure ces changements que la mission interdit de modifier.
- Les corrections SEO sont locales et compilent; les résultats actuels de production restent inchangés jusqu'à une release isolée et validée.
- La notification IndexNow n'a pas été envoyée en production. Elle sera active après merge et release réussie sur `main`; le fichier de clé doit alors être accessible sur le domaine.
- Les comptes Google Search Console, Bing Webmaster Tools et Merchant Center doivent être vérifiés par le propriétaire. Aucun TXT DNS n'a été changé.
- Le VPS n'a pas été inspecté par SSH. Les redirections ont été testées depuis l'extérieur, mais la configuration Nginx effective et les journaux d'accès n'ont pas été contrôlés.
- Les anciennes références archivées et les anciennes entrées de produits restent dans le dépôt pour préserver l'historique et l'administration. Les anciens produits ne sont plus des pages publiques indexables.

## Sources de référence

- [Google Search Central - demander une nouvelle exploration](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl)
- [Google Search Central - sitemaps](https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview)
- [Google Search Central - données structurées Product](https://developers.google.com/search/docs/appearance/structured-data/product-snippet)
- [Bing Webmaster Tools - ajouter et vérifier un site](https://www.bing.com/webmasters/help/add-and-verify-site-12184f8b)
- [Bing Webmaster Tools - soumission d'URL](https://www.bing.com/webmasters/help/?topicid=62f2860b)
- [IndexNow - documentation](https://www.indexnow.org/documentation)
- [Brave Search - Submit URL](https://search.brave.com/submit-url)
- [DuckDuckGo - sources des résultats](https://duckduckgo.com/duckduckgo-help-pages/results/sources/)
