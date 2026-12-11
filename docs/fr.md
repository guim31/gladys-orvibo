# Orvibo

Pilotez les prises Wi-Fi **Orvibo S20** (application WiWo) depuis Gladys, par leur protocole UDP
local : ni compte Orvibo, ni cloud. Chaque prise devient un interrupteur dans Gladys, et un appui
sur son propre bouton s'y voit aussitôt.

> **Développée sans le matériel : vos retours sont les bienvenus.** Cette intégration parle le
> protocole de la bibliothèque python-orvibo utilisée par Home Assistant, trame par trame, et a été
> testée contre une prise simulée qui répond les mêmes octets. Dites-nous comment elle fonctionne
> chez vous : https://github.com/guim31/gladys-orvibo/issues

## Ce qu'il vous faut

- Gladys 5.2 ou plus récent.
- Des prises Orvibo S20 installées sur votre Wi-Fi (2,4 GHz) avec l'application WiWo, sur le même
  réseau local que Gladys.
- Le port UDP 10000 non filtré entre Gladys et les prises.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis installez **Orvibo** depuis le store (ou **Installer
   depuis GitHub** avec `https://github.com/guim31/gladys-orvibo`).
2. Ouvrez l'onglet **Découverte** : Gladys diffuse la requête de découverte Orvibo sur le réseau et
   liste les prises qui répondent. Ajoutez celles que vous voulez.
3. Une prise n'est pas trouvée (autre sous-réseau, diffusion filtrée) ? Saisissez son adresse IP
   dans **Adresses IP des prises Orvibo**, puis lancez **Rechercher les prises Orvibo**. Donnez-lui
   une adresse fixe dans votre box.

Réglages :

- **Découverte automatique** : activée par défaut. Désactivez-la pour n'utiliser que les adresses
  saisies.
- **Adresses IP des prises Orvibo** : facultatif, séparées par des virgules. Une prise qui ne
  répond à aucune recherche peut être donnée avec son adresse MAC : `192.168.1.41=AC:CF:23:12:34:56`
  (imprimée sur la prise ou affichée dans l'application WiWo).
- **Intervalle de rafraîchissement** : rythme de lecture de chaque prise ajoutée (5 s, 10 s, 30 s
  ou 1 min).
- **Langue des noms de fonctionnalités** : utilisée à l'ajout d'une prise.

## Les appareils dans Gladys

Chaque prise ajoutée a une fonctionnalité, **Marche/arrêt** (un interrupteur). Son nom est « Prise
Orvibo » suivi de la fin de son adresse MAC ; renommez-la dans Gladys si vous le souhaitez.

L'intégration s'abonne à chaque prise en la lisant : la prise signale alors d'elle-même un appui
sur son bouton, et Gladys l'affiche dans la seconde. Un changement que la prise ne signale pas est
vu à la lecture suivante. Le badge de chaque prise indique si elle répond (local) ou non
(injoignable).

La S20 ne mesure rien d'autre : ni puissance, ni énergie, ni température.

## Widget du tableau de bord

**Prises Orvibo** : toutes les prises d'un coup d'œil, avec leur état (allumée, éteinte, ne répond
pas), et un bouton **Tout éteindre** (avec confirmation) pour quand vous partez ou allez dormir.

Réglages du widget : **Prises affichées** (vide pour toutes, 10 au plus) et **Afficher le bouton
Tout éteindre**.

## Scènes

### Déclencheurs

- **Une prise Orvibo ne répond plus** : plus de réponse de la prise depuis 90 secondes, ou trois
  intervalles de rafraîchissement si c'est plus long (débranchée, coupure de courant, Wi-Fi perdu).
  Filtre facultatif sur la prise ; la variable `name` contient son nom.
- **Une prise Orvibo répond de nouveau** : la prise est revenue après une absence.

Rien ne se déclenche pour une prise déjà injoignable au démarrage de l'intégration.

### Actions

- **Inverser une prise Orvibo** : éteinte si elle est allumée, allumée si elle est éteinte,
  d'après l'état lu sur la prise à ce moment-là. Sortie : `on`.

Allumer ou éteindre une prise passe par l'action de scène habituelle de Gladys sur sa
fonctionnalité.

### Idées de scènes

- Un bouton Zigbee : **Inverser une prise Orvibo** de la lampe du salon.
- **Une prise Orvibo ne répond plus** sur la prise du congélateur : envoyer un message.

## Dépannage

- **Introuvable dans Découverte** : vérifiez que la prise est sur le même réseau que Gladys, puis
  saisissez son adresse IP dans les réglages ; si elle ne répond toujours pas à une recherche,
  ajoutez `=MAC` après l'adresse.
- **« La prise ne répond pas »** : la prise est débranchée, hors de portée du Wi-Fi ou a changé
  d'adresse IP ; tant qu'une prise ne répond pas, l'intégration la recherche toutes les 10 minutes.
  Une adresse fixe dans la box l'évite.
- Journaux : réglez `LOG_LEVEL=debug` sur l'intégration pour voir chaque échange.

## Limites

- Réseau local seulement : le cloud Orvibo n'est jamais utilisé, et les prises doivent d'abord être
  installées avec l'application WiWo.
- Seulement les prises S20 (et les autres prises Orvibo WiWo qui parlent le même protocole). La
  télécommande infrarouge AllOne et les appareils Orvibo plus récents (HomeMate, passerelles ZigBee)
  ne sont pas pris en charge.
- Les minuteries et comptes à rebours restent dans l'application WiWo.
- Le protocole local n'est pas chiffré : toute personne sur votre réseau peut piloter les prises,
  comme avec l'application WiWo.
- Développée sans le matériel (voir plus haut).

Orvibo et WiWo sont des marques d'Orvibo. Cette intégration n'est ni affiliée à Orvibo ni approuvée
par Orvibo. Protocole : python-orvibo de happyleavesaoc (MIT), utilisé par Home Assistant.
