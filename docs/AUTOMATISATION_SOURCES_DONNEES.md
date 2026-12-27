# Audit de l'automatisation des données hippiques — Suivi Turf Turbo V4

Date : 2026-12-27 — audit complémentaire des conditions et des possibilités d'accès

## Objectif

Préparer une collecte automatique progressive des données de course et des performances des chevaux, sans abonnement payant, sans contournement d'accès et sans inventer de données.

## État fonctionnel constaté

- Le contexte de course (notamment terrain et surface) est exploitable dans la branche issue de la PR #12.
- Les performances historiques peuvent être enregistrées et conservées, mais leur saisie/import n'est pas encore une collecte automatique générale.
- Les critères aptitude et conditions peuvent exploiter les historiques seulement lorsque les informations requises sont présentes et suffisamment vérifiées.
- Valeur/handicap et scénario restent à compléter dans une étape distincte.
- Aucun collecteur automatique de données officielles n'est considéré comme opérationnel à ce stade.

## Politique de sources

Sources candidates à examiner, sans présumer qu'une API publique ou un droit de réutilisation existe :

1. PMU — programme, partants, cotes et résultats selon les pages et services officiellement accessibles.
2. LeTROT — courses, partants, performances et résultats des courses de trot.
3. France Galop — courses, partants, performances et résultats des courses de galop.
4. Canalturf — import utilisateur d'une page publique, uniquement dans le respect des conditions du site et des limites techniques.

Avant tout connecteur, vérifier pour chaque source : accès sans compte payant, conditions d'utilisation, autorisation de collecte automatisée, éventuelle API/documentation officielle, fréquence de mise à jour, champs réellement disponibles et possibilité de citer la source.

Aucune extraction derrière authentification, paywall, CAPTCHA, protection technique ou restriction d'accès ne doit être tentée. Si l'autorisation ou la disponibilité est incertaine, la source reste « à valider » et n'est pas automatisée.

## Registre de validation

| Source | Données visées | Accès/API officiel | Automatisation autorisée | Décision |
|---|---|---|---|---|
| PMU | programme, partants, cotes, résultats | Aucun endpoint officiel gratuit et documenté avec droits de réutilisation confirmé dans cet audit | Non confirmée | Pas de collecte automatique ; import manuel de fichiers autorisés |
| LeTROT | partants, performances, résultats trot | Documentation et CGU Infonet à revalider auprès du fournisseur | Non confirmée | Pas de collecte automatique ; import manuel de fichiers autorisés |
| France Galop | partants, performances, résultats galop | Pages publiques et calendrier, mais licence d'extraction/réutilisation non établie | Non confirmée | Pas de collecte automatique ; import manuel de fichiers autorisés |
| Canalturf | programme et pronostics affichés publiquement | Conditions du site à vérifier et autorisation écrite à obtenir | Non confirmée | Connecteur serveur verrouillé par défaut ; import manuel uniquement |

## Références officielles consultées\n\n- PMU, [Informations légales et règlements](https://www.pmu.fr/turf/informations-legales/) ; règlement PMU consulté contenant des restrictions d'exploitation des informations de compte (document daté de 2021, donc à revalider).\n- LeTROT, [CGU Infonet (PDF)](https://pro.letrot.com/infonet-web/resource/cgu-infonet-20170918.pdf) (document daté de 2017, donc à revalider).\n- France Galop, [CGU du site](https://www.france-galop.com/fr/conditions-generales-dutilisation-du-site-web-de-france-galop), [informations officielles disponibles](https://www.france-galop.com/fr/comprendre-les-courses/sinformer) et [calendrier gratuit](https://www.france-galop.com/fr/calendriers) limité à la synchronisation d'un calendrier personnel.\n- Canalturf, [CGU et mentions légales](https://www.canalturf.com/cgv.php).\n\n**Décision technique à ce jour : aucun de ces quatre sites ne doit être utilisé comme source de collecte automatisée dans l'application sans autorisation/licence explicite.** Le fait qu'une page soit publique ou qu'un calendrier soit gratuit ne vaut pas autorisation de réutilisation des bases.\n\n## Architecture cible

1. **Connecteurs isolés par source** : aucun connecteur ne doit être activé sans validation des conditions et du format.
2. **Données brutes traçables** : conserver source, URL, date/heure de collecte, date de la course et statut de vérification.
3. **Normalisation** : convertir les champs vers le modèle V4 sans écraser les données déjà saisies.
4. **Contrôles qualité** : identité du cheval, date passée/future, discipline, distance, hippodrome, terrain, surface, statut de course et cohérence des valeurs.
5. **Déduplication** : une même performance ne doit pas être ajoutée plusieurs fois.
6. **Gestion des conflits** : conserver la provenance et signaler les divergences entre sources ; ne pas choisir silencieusement une valeur.
7. **Mode dégradé** : si une source est indisponible ou non autorisée, garder l'import manuel et signaler les champs manquants.
8. **Aucune invention** : les champs absents restent inconnus ; aucune note, cote ou probabilité n'est fabriquée.

## Ordre de réalisation proposé

- Étape A : terminer la vérification documentaire des sources et remplir le registre ci-dessus avec des références officielles.
- Étape B : choisir une seule source dont l'accès et la réutilisation sont explicitement permis, puis réaliser un connecteur en lecture seule.
- Étape C : tester sur des courses passées et comparer les données importées aux pages officielles ; contrôler doublons, fraîcheur et erreurs.
- Étape D : étendre aux autres sources seulement après validation.
- Étape E : intégrer progressivement valeur/handicap et scénario à partir de champs documentés, sans attribuer de note lorsque les données sont absentes.

## Critères d'acceptation d'un connecteur

- Source et URL conservées pour chaque donnée importée.
- Date/heure de collecte et fraîcheur visibles.
- Pas d'écrasement silencieux des données existantes.
- Pas de doublon lors d'un second import identique.
- Données non vérifiées exclues des calculs qui exigent une source vérifiée.
- Erreurs et champs absents signalés clairement.
- Tests sur plusieurs courses passées réussis.
- Aucun abonnement payant ni contournement de restriction.

## Limites de cet audit

Ce document est un cadrage technique, pas une preuve que les sources citées autorisent l'extraction automatisée. Aucun accès/API ni droit de réutilisation n'est déclaré acquis sans vérification officielle complémentaire.


## Verrou technique Canalturf

Le point d'entrée serveur `api/canalturf.js` répond désormais `403 permission-required` par défaut. Il ne lance aucune requête externe tant que la variable d'environnement `TURF_CANALTURF_AUTOMATION_AUTHORIZED` n'est pas explicitement définie à `true`. Cette variable ne doit être activée qu'après obtention et vérification d'une autorisation écrite couvrant la collecte automatisée et la réutilisation des données. Elle n'est pas configurée par le code et ne doit pas être ajoutée aux environnements de déploiement en l'absence de cette autorisation. L'import manuel reste disponible sous réserve des conditions applicables.


## Décision après audit du 27 décembre 2026

Aucune des sources PMU, LeTROT, France Galop ou Canalturf n'est approuvée pour une collecte automatisée dans cette version. Cette décision est conservatrice : elle signifie que l'autorisation n'a pas été établie par les documents examinés, et non que toute consultation manuelle est interdite.

Le connecteur Canalturf est protégé par le verrou décrit ci-dessus. Pour PMU, LeTROT et France Galop, aucun connecteur automatique n'est activé. Les données peuvent être importées depuis des fichiers obtenus légalement par l'utilisateur, sous réserve des droits applicables. Leur provenance et leur date réelle de collecte doivent rester explicites ; une date d'import ne doit jamais être présentée comme une date de collecte.

Prochaine voie technique prioritaire : renforcer les imports locaux (PDF, CSV et JSON), avec prévisualisation, déduplication, conservation des champs inconnus utiles, et rapport des champs manquants avant intégration.
