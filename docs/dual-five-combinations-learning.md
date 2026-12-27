# V4 — Double pronostic à cinq chevaux et apprentissage après-course

Statut : proposition isolée pour revue — ne pas fusionner ni déployer sans validation.

## Objectif
Produire, en complément du pronostic initial à 5 chevaux et de la combinaison finale à 7 chevaux, deux sélections distinctes de 5 chevaux :
- A — Équilibrée : deux bases solides, deux chances régulières et un outsider argumenté.
- B — Offensive : deux bases solides, un cheval à potentiel/progression et deux outsiders argumentés.

Les profils sont des objectifs de construction, pas des quotas qui obligent à retenir un cheval sans arguments. Si les données ne justifient pas un profil, le moteur l'indique et explique l'écart.

## Construction
1. Évaluer tous les partants avec les six facteurs et les sept perspectives existantes.
2. Produire les notes multicritères et les incertitudes, sans assimiler la note à une probabilité.
3. Construire A et B séparément ; éviter de simplement copier les cinq favoris.
4. Justifier chaque cheval, le rôle attribué, les risques et les différences entre A et B.
5. Conserver un instantané horodaté des deux sélections avant le départ. Une correction ultérieure doit créer une nouvelle version et conserver l'original.

## Contrôle des données
- Vérifier course, date, partants et non-partants avant verrouillage.
- Distinguer cotes PMU, cotes presse et autres estimations.
- Ne jamais inventer les performances ou les données absentes.
- Ne pas utiliser l'arrivée officielle pour construire ou modifier un pronostic pré-course.

## Évaluation après-course
Après saisie ou import de l'arrivée officielle, comparer séparément A, B, le pronostic initial à 5 et la combinaison à 7.
Mesures minimales :
- nombre de chevaux de la sélection présents dans les 5 premiers (0 à 5) ;
- présence du gagnant et nombre de chevaux du podium trouvés ;
- précision de la sélection : chevaux de la sélection retrouvés dans le Top 5 / 5 ;
- couverture du Top 5 : chevaux du Top 5 présents dans la sélection / 5 ;
- outsider(s) détecté(s) parmi le Top 5 ;
- données manquantes et statut de validation de l'arrivée.

Ne pas appeler « réussite Quinté » une sélection ayant seulement trouvé 3 chevaux sur 5. Distinguer couverture, précision et ordre exact. Ne pas calculer de rentabilité sans mises, rapports et type de pari réels.

## Apprentissage des sept experts
Attribuer les chevaux proposés à chaque rôle/expert avant course et mesurer après-course leurs résultats : Top 5, podium, gagnant et outsiders trouvés. Dédupliquer les évaluations d'une même course ; une réanalyse ne compte pas comme une nouvelle course.
- Première phase : collecte descriptive sur au moins 5 courses distinctes exploitables.
- Avant ce seuil : aucune modification de poids.
- Après ce seuil : présenter des propositions de pondération plafonnées selon les règles existantes, avec justification et échantillon visible ; ne pas les appliquer automatiquement.
- Éviter le surapprentissage : conserver les résultats par discipline, type de départ et niveau de course lorsque l'échantillon le permet ; afficher « données insuffisantes » sinon.

## Historique et interface
Afficher simplement les deux sélections, leur justification courte, leur état pré-course/verrouillé, puis leur bilan après-course. Conserver les anciens pronostics, arrivées, évaluations et sauvegardes. L'import d'une arrivée ne doit jamais écraser le pronostic pré-course.

## Tests d'acceptation
1. A et B contiennent exactement cinq numéros distincts appartenant à la course.
2. Les rôles A/B sont affichés ; les écarts aux profils cibles sont explicités.
3. Les deux sélections et leurs notes sont persistées après fermeture/réouverture.
4. Une arrivée officielle ajoutée après course calcule les métriques séparément pour A, B, le pronostic initial et la combinaison à 7.
5. Une arrivée non vérifiée est marquée comme telle et ne nourrit pas l'apprentissage validé.
6. Une réévaluation de la même course ne gonfle pas le nombre de courses distinctes.
7. Avant cinq courses distinctes, les poids restent inchangés.
8. Aucun pronostic pré-course n'est modifié par la saisie de l'arrivée.
9. Import/export et restauration conservent les deux sélections et leur historique.
10. Interface mobile lisible, sans validation superflue.

## Protection et périmètre
- Suivi Turf Turbo V4 uniquement.
- Branche isolée et sauvegarde préalable créées.
- Aucun changement de production, aucun merge et aucun déploiement dans cette étape.
