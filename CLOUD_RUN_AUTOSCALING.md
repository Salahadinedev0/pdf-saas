# Autoscaling Horizontal sur Google Cloud Run

Pour votre SaaS de conversion de documents, l'autoscaling horizontal est géré de manière native et automatique par **Google Cloud Run**. Grâce aux deux optimisations majeures que nous venons d'implémenter :
1. **Délégation de l'OCR au navigateur (Tesseract.js côté client)** : Soulage drastiquement le processeur du serveur.
2. **Découplage asynchrone (Rôles API vs Workers via la variable `ROLE`)** : Permet de calibrer et de scaler l'API et les Workers indépendamment.

Voici le guide complet pour configurer et activer de manière optimale l'autoscaling horizontal sur Cloud Run pour vos deux services.

---

## 1. Principes d'Autoscaling sur Cloud Run

Cloud Run ajuste automatiquement le nombre d'instances de conteneur en fonction du trafic (requêtes simultanées). 

Pour optimiser le fonctionnement de votre SaaS sans surcoût inutile, nous recommandons de séparer le déploiement en **deux services Cloud Run distincts** utilisant la même image Docker mais configurés différemment.

---

## 2. Configuration recommandée pour le service API (`ROLE=api`)

Le service API gère le site web, l'interface utilisateur et la réception des requêtes de conversion légères. Il est très rapide et peu gourmand en CPU.

*   **Min instances** : `0` (pour réduire les coûts à zéro en l'absence de trafic) ou `1` (pour éliminer les "cold starts" sur l'interface utilisateur).
*   **Max instances** : `10` à `100` (selon vos besoins de trafic).
*   **Concurrency (Simultanéité)** : `80` (valeur par défaut recommandée). Une instance peut traiter jusqu'à 80 requêtes en même temps avant de déclencher le démarrage d'une nouvelle instance.

### Commande de déploiement CLI :
```bash
gcloud run deploy pdf-saas-api \
  --image=gcr.io/VOTRE_PROJECT_ID/pdf-saas \
  --platform=managed \
  --region=europe-west2 \
  --set-env-vars="ROLE=api,NODE_ENV=production" \
  --concurrency=80 \
  --min-instances=0 \
  --max-instances=50 \
  --cpu=1 \
  --memory=1Gi
```

---

## 3. Configuration recommandée pour le service Worker (`ROLE=worker`)

Le service Worker écoute la file d'attente (comme QStash ou un webhook) et exécute les tâches lourdes de conversion locale. Il est très gourmand en CPU et en mémoire.

*   **Min instances** : `0` (s'éteint complètement si aucune tâche n'est en cours).
*   **Max instances** : `30` (limité pour protéger votre base de données et votre budget).
*   **Concurrency (Simultanéité)** : `1` à `5`. **C'est le paramètre le plus important.** En réglant la simultanéité sur une valeur basse (par ex. `2`), vous forcez Cloud Run à démarrer immédiatement de nouvelles instances en parallèle (Autoscaling Horizontal) dès que plus de 2 conversions sont lancées en même temps, évitant ainsi qu'un gros fichier ne bloque les autres.

### Commande de déploiement CLI :
```bash
gcloud run deploy pdf-saas-worker \
  --image=gcr.io/VOTRE_PROJECT_ID/pdf-saas \
  --platform=managed \
  --region=europe-west2 \
  --set-env-vars="ROLE=worker,NODE_ENV=production" \
  --concurrency=2 \
  --min-instances=0 \
  --max-instances=20 \
  --cpu=2 \
  --memory=2Gi \
  --no-allow-unauthenticated
```

---

## 4. Fichiers de Déclaration YAML (Infrastructure-as-Code)

Si vous préférez déployer en utilisant des fichiers de configuration YAML (`gcloud run services replace`), voici les modèles :

### `api-service.yaml`
```yaml
apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: pdf-saas-api
  labels:
    cloud.googleapis.com/location: europe-west2
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/minScale: "0"
        autoscaling.knative.dev/maxScale: "50"
    spec:
      containerConcurrency: 80
      containers:
        - image: gcr.io/VOTRE_PROJECT_ID/pdf-saas:latest
          resources:
            limits:
              cpu: "1000m"
              memory: 1024Mi
          env:
            - name: ROLE
              value: "api"
            - name: NODE_ENV
              value: "production"
```

### `worker-service.yaml`
```yaml
apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: pdf-saas-worker
  labels:
    cloud.googleapis.com/location: europe-west2
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/minScale: "0"
        autoscaling.knative.dev/maxScale: "20"
    spec:
      containerConcurrency: 2
      containers:
        - image: gcr.io/VOTRE_PROJECT_ID/pdf-saas:latest
          resources:
            limits:
              cpu: "2000m"
              memory: 2048Mi
          env:
            - name: ROLE
              value: "worker"
            - name: NODE_ENV
              value: "production"
```

---

## 5. Pourquoi cette architecture est hautement scalable ?

1. **Aucun goulot d'étranglement CPU sur l'API** : L'API ne fait pratiquement aucun calcul lourd. Elle répond instantanément avec une utilisation CPU proche de 0%, permettant à une seule petite instance de gérer des milliers d'utilisateurs.
2. **Horizontalement élastique** : Si 10 utilisateurs lancent des conversions en même temps, le service Worker passe automatiquement et en quelques secondes de `0` à `5` ou `10` instances de conteneurs isolées pour traiter la charge en parallèle.
3. **Zéro coût au repos** : La nuit ou pendant les périodes creuses, les deux services scalent à `0` instance, réduisant votre facture Google Cloud à **exactement 0 €**.
