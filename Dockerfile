# Image de production (ADR 0008) : une seule image, l'API sert aussi le front.
# Même base Node que le dev container. Aucun secret ici : DATABASE_URL est
# fournie par l'hébergeur au démarrage.
FROM node:24-trixie-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY web/package.json web/

FROM deps AS build
# --ignore-scripts : le script « prepare » (husky) ne sert qu'au développement
RUN npm ci --ignore-scripts
COPY api api
COPY web web
RUN npm run build

FROM deps
ENV NODE_ENV=production
RUN npm ci --omit=dev --ignore-scripts --workspace api
COPY --from=build /app/api/dist api/dist
COPY --from=build /app/web/dist web/dist
# Réponses du modèle enregistrées à l'avance (ADR 0009)
COPY api/cache/reponses-ia.json api/cache/parcours-demo.json api/cache/
# Ajouts à la base, rejoués au démarrage (ADR 0011, 0013) : même liste que
# SCRIPTS dans api/src/migrations.ts
COPY db/init/007-retours-demo.sql db/init/008-catalogue-parfums.sql db/init/
WORKDIR /app/api
USER node
CMD ["node", "dist/index.js"]
