# Règles métier

Ces règles sont validées et servent de référence pour l'implémentation. `J` désigne la date de référence.

1. **Source** : uniquement le fichier de transactions (séparateur `;`, BOM UTF-8). Une demande de paiement (`object_id`) est comptée au plus une fois, avec son statut `Success` s'il existe.

2. **Transaction encaissée** : statut `Success` uniquement. Exclus : `FAILED`, `Dropped`, `APIError`, `CANCELLED`, `RequestException`, `CREATED`, `WaitingForPIN`, `Simulated`, statut vide.

3. **Rattachement à une période** : `created_on` (toujours renseigné), interprété en heure Africa/Douala, intervalles semi-ouverts `[début, fin)`. `processed_on` n'est pas utilisé (vide pour 31 % des `Success` ; délai médian de 17 s).

4. **Périodes** (J = date de référence) :
   - **Today** = J 00:00 → maintenant (journée partielle, à signaler). Si une date de référence est fixée (`REFERENCE_DATE` ou paramètre `reference_date`), J est cette date et Today est la journée complète `[J 00:00, J+1 00:00)` ;
   - **Yesterday** = J-1 complet ;
   - **Last week** = 7 jours glissants complets, J-7 → J-1 ;
   - **Last 28 days** = J-28 → J-1 ;
   - **Custom** = deux dates incluses, en journées entières ; début > fin = erreur 422 ; avertissement si la plage sort de la couverture des données.

5. **Identité client** : retirer le préfixe `^\d+\s*-\s*`, mettre en majuscules, réduire les espaces multiples, trim. Ne PAS fusionner les noms purement numériques avec un code de préfixe (`37` ≠ `37 - MEGAHERTZ`). Pas de rapprochement approximatif automatique ; une table d'alias manuelle optionnelle permettra les corrections. Conserver la liste des appellations regroupées.

6. **Classement** : montant encaissé décroissant, puis nombre de transactions décroissant, puis nom croissant. Top N = 10 par défaut.

7. **Indicateurs de base** : rang, client, appellations, montant, part du total (%), nombre de transactions, montant moyen, dernière transaction. Totaux de période : montant total, nombre de transactions, clients actifs, part du top N.

8. **Bonus** (si le temps le permet) : taux de succès, répartition Orange Money / MTN MoMo, variation par rapport à la période précédente, graphique.
   - **Taux de succès** (livré) : par client et par période, `transactions Success / tentatives`. Les tentatives sont les demandes de paiement (dédoublonnées sur `object_id`, règle 1) dont le statut est conclusif : `Success`, `FAILED`, `Dropped`, `APIError`, `CANCELLED`, `RequestException`. Sont ignorés, car non conclusifs : `Simulated`, `CREATED`, `WaitingForPIN`, `INITIATED` (1 ligne dans le fichier, assimilée à `CREATED`) et le statut vide. Le client d'une tentative suit la même identité que les ventes (règle 5).
   - **Répartition Orange Money / MTN MoMo** (livré) : par client, somme des montants `Success` par valeur de la colonne `wallet` (`orange-money`, `mtn-momo`). Les deux montants additionnés font le montant du client.
   - **Variation par rapport à la période précédente** (livré) : en %, `(montant - montant précédent) / montant précédent`, pour le total et pour chaque client affiché. La période précédente a la même durée et précède immédiatement : `yesterday` contre l'avant-veille, `last_week` contre les 7 jours d'avant, `last_28_days` contre les 28 jours d'avant. `today` est comparé à **la veille sur la même durée écoulée** (00:00 → 09:24 contre 00:00 → 09:24 la veille), pour ne pas comparer une journée partielle à une journée complète. Pas de comparaison pour `custom`. La variation est indéfinie (`null`, affichée « nouveau » pour un client) quand le montant précédent est nul.

9. **Hypothèse** : le chiffre d'affaires de la plateforme n'est pas calculable (`fees` = 0 partout). Les montants présentés sont des volumes encaissés, pas des revenus.
