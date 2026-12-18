# Optional container fallback for a complete Next.js/Playwright runtime.
# Use this on a reviewed staging host if serverless PDF or upload limits block Vercel.
FROM node:22.18.0-bookworm-slim
WORKDIR /app
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --include=dev && npx playwright install --with-deps chromium
COPY . .
# Next.js public values are build-time configuration. Never use build args for secrets.
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=${NEXT_PUBLIC_SUPABASE_URL}
ENV NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}
ENV NEXT_PUBLIC_CEYLON_LOCAL_AUTH=0
ENV NEXT_PUBLIC_CEYLON_VERCEL_UPLOAD_LIMIT=0
RUN npm run build && chown -R node:node /app/.next /ms-playwright
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["npm", "run", "start", "--", "--hostname", "0.0.0.0"]
