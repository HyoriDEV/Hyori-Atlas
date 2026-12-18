# Garde-robe Hyori

## Déploiement

1. Intégrer d’abord le code Atlas de la branche `dev` à `origin/main`. Le script de déploiement réinitialise son répertoire sur `origin/main` et écrase les modifications locales. L’exécuter uniquement sur le serveur de déploiement. Déployer Atlas avec la migration Prisma `20261214230000_wardrobe_limit` et le client Prisma régénéré. Le déploiement habituel via `./deploy.sh atlas` comprend la migration. Laisser le module web fermé pendant la mise à jour.
2. Remplacer le script Denizen `scripts/clothing/hyori_slim.dsc` et l’ancien JAR HyoriAtlas par la version 1.1.1, puis redémarrer le serveur. Conserver la configuration du plugin et la clé Minecraft existantes. Le prototype HyoriSkinMio est inutile.
3. Dans les paramètres staff, ouvrir **Accès joueurs → Garde-robe → Accès sur Atlas** et enregistrer. L’entrée apparaît dans la rubrique Roleplay de l’espace joueur après actualisation. L’ouverture est globale pour les joueurs whitelistés avec compte Minecraft lié et personnage actif. L’adresse est `/player/wardrobe`.
4. Attendre la confirmation des imports avant de refermer le module et d’enregistrer. Si la fermeture intervient pendant la signature, Atlas refusera l’enregistrement du skin.
5. Pour chaque joueur autorisé, utiliser `/lp user PSEUDO permission set hyori.skin.use true`. La permission peut être donnée avant ou après les imports. Vérifier les permissions héritées des groupes en cas de joker LuckPerms.

## Accès et persistance

| Module web | Permission effective | Gestion sur Atlas | En jeu |
| --- | --- | --- | --- |
| Fermé | Non | Indisponible | Skin de départ |
| Ouvert | Non | Gestion des fichiers | Skin de départ |
| Fermé | Oui | Indisponible | Garde-robe utilisable |
| Ouvert | Oui | Disponible | Garde-robe utilisable |

Le module web est fermé par défaut. Les routes du plugin utilisent le jeton serveur existant. L’application et sa base de données doivent rester en ligne. Seules la page joueur et ses actions dépendent de l’interrupteur.

- `/skin` ouvre le menu. Un clic gauche sur une tête sélectionne le skin. La barrière ou `/skin reset` restaure la texture de départ et efface la sélection.
- Les joueurs doivent retirer un skin équipé en jeu avant de le supprimer sur Atlas.
- Avec la permission `hyori.skin.admin` (OP par défaut), `/skin PSEUDO` ouvre la garde-robe du joueur connecté. La sélection et le retour au skin officiel ignorent le délai. Sans `hyori.skin.use`, la cible conserve le changement pour la session en cours. La sélection reste enregistrée pour une prochaine connexion avec permission.
- La sélection est propre à chaque fiche active. Elle est restaurée à la connexion avec la permission. Le changement de personnage ouvre une autre garde-robe.
- Le retrait de la permission restaure l’apparence de départ en quelques secondes et conserve la sélection en base. Pour annuler une attribution directe, utiliser `/lp user PSEUDO permission unset hyori.skin.use`. Si le groupe accorde déjà la permission, utiliser `set hyori.skin.use false` pour la refuser explicitement.
- Tout le staff peut consulter les garde-robes et leur journal dans **Modération → Skins** (`/staff/skins`). L’onglet **Skins** de la fiche Atlas d’un joueur présente sa garde-robe. Les administrateurs peuvent supprimer un skin, suspendre ou réactiver une garde-robe depuis les deux vues. Une suspension efface la sélection et interdit l’utilisation sur Atlas et en jeu. Elle conserve les skins.
- Les changements de skin se font exclusivement en jeu. La sélection attend la réponse d’Atlas.

## Imports

La limite par personnage se règle sous l’interrupteur et vaut 10 par défaut. La réduire conserve les skins existants. Le menu affiche 10 skins par page. Atlas accepte les PNG 64 × 64 jusqu’à 128 Ko, en modèle classique ou Slim. Choisir le modèle adapté aux bras dans l’aperçu. Les imports sont espacés de 10 secondes et les sélections de 30 secondes. Le retour au skin officiel reste immédiat.

Atlas réencode le PNG, réutilise une texture identique si disponible et demande sinon une signature à MineSkin en visibilité non répertoriée. Une personne connaissant le lien peut consulter la texture. Supprimer un skin dans Atlas ne supprime pas la texture chez les fournisseurs externes. La variable facultative `HYORI_MINESKIN_KEY` se configure sur Atlas uniquement. Les skins enregistrés restent utilisables si MineSkin est indisponible.

Pour interrompre les imports et la gestion web, fermer le module. Pour arrêter également les changements en jeu, retirer la permission aux joueurs concernés ou suspendre leurs garde-robes.
