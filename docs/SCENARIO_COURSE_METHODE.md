# Méthode du scénario de course — Suivi Turf Turbo V4

Date : 2026-12-09

## État constaté avant développement

- Le moteur des sept perspectives lit actuellement `scenarioSuitability`, un indice 0–100 saisi manuellement.
- Le modèle de données conserve l'historique des chevaux (date, discipline, distance, place, nombre de partants, hippodrome, terrain et surface).
- Le modèle conserve aussi la corde et le type de départ de la course.
- Il ne contient pas encore de données structurées et vérifiées sur le style tactique des chevaux, leurs positions intermédiaires ou leurs chronos de passage.
- Les historiques actuels ne permettent donc pas, à eux seuls, de déduire le rythme réel d'une course.

## Principe de sécurité analytique

Ne jamais déduire un scénario précis à partir du seul numéro de corde, de la forme récente, du jockey ou de la place à l'arrivée. Ces informations ne prouvent pas le style de course ni la vitesse initiale.

Tant que les données tactiques ne sont pas disponibles et suffisamment documentées, le résultat doit être :
**« Scénario non évaluable — données tactiques insuffisantes »**.

## Données à ajouter progressivement

Pour chaque cheval :
- profil tactique documenté : animateur, allant de l'avant, attentiste, finisseur ou inconnu ;
- provenance : source, URL si disponible, date de collecte ;
- statut de vérification : vérifié, corroboré, non vérifié, périmé ou contradictoire.

Pour la course :
- discipline, distance, type de départ, nombre de partants confirmés ;
- éventuellement données de vitesse/positions intermédiaires si une source autorisée les fournit.

## Calcul prévu

1. N'utiliser que les profils tactiques vérifiés ou corroborés et compatibles avec la discipline.
2. Vérifier la couverture des profils parmi les partants confirmés.
3. Si la couverture est insuffisante ou si les données sont contradictoires, ne pas produire de rythme probable.
4. Si les données sont suffisantes, produire une lecture prudente du rythme (peu soutenu, régulier ou potentiellement soutenu), en exposant les éléments qui la justifient.
5. Ne pas transformer une hypothèse de rythme en probabilité de victoire.
6. Ne calculer un avantage individuel lié au scénario que si une règle testée et documentée permet de le justifier ; sinon afficher une analyse qualitative sans score.

## Tests d'acceptation avant intégration

- Aucun profil tactique : scénario non évaluable.
- Profils importés non vérifiés : exclus du calcul.
- Données contradictoires : alerte et scénario non évaluable.
- Couverture insuffisante : scénario non évaluable.
- Couverture suffisante : rythme décrit avec justification et liste des profils retenus.
- Données manquantes : aucune valeur de remplacement ni score inventé.
- Persistance : profils et provenance conservés après export/import JSON et réouverture de la course.
- Non-régression : les critères forme, aptitude, conditions, valeur handicap, les statuts de partants et les sauvegardes restent inchangés.

## Limite des sources

Aucun collecteur automatique n'est autorisé à ce stade. Les données doivent provenir d'une saisie ou d'un import utilisateur licite, ou d'une API dont l'accès et la réutilisation auront été explicitement autorisés. La documentation de l'automatisation des sources reste applicable.
