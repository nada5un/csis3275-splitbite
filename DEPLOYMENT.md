# SplitBite deployment

The deployment runs the existing Vue app and Java 25 / Spring Boot API together on one Render web service. Neon PostgreSQL stores live bills independently of Render restarts. Local development still uses the existing H2 file. Local records are not automatically uploaded or migrated.

## Free deployment

Use a **Free Render web service** and a **Free Neon project**, both in Oregon. The repository includes `Dockerfile` and `render.yaml`; neither provisions a paid database or disk. Hosting quotas and plans can change: check [Render Free](https://render.com/docs/free) and [Neon pricing](https://neon.com/pricing) before creating resources. Free Render services sleep after idle periods and may take about a minute to wake. Open the site before a presentation. Neon also suspends idle compute; its free quota is suitable for development and small demonstrations.

1. Push this repository, including the deployment files, to GitHub.
2. In a Free Neon organization, create a PostgreSQL project named `splitbite`, with database `splitbite` and a database owner role. Use the Java connection option in Neon’s Connect dialog.
3. In Render, create a Web Service from the repository using **Docker**, or create a Blueprint from `render.yaml`. Keep the repository root as the Docker context; leave Root Directory empty. Select **Free**, Oregon. Do not create Render Postgres or attach a paid disk.
4. Set the private environment variables below. The JDBC URL contains the host/database and TLS options, while username/password are separate values.
5. Deploy. Render assigns the public HTTPS URL; no custom domain is needed. The `deploy` profile serves Vue routes, assets and `/api` from that origin. Do not set `VITE_API_BASE_URL` for this combined deployment.

| Render environment variable | Value |
| --- | --- |
| `SPRING_PROFILES_ACTIVE` | `deploy` |
| `SPLITBITE_DATABASE_URL` | `jdbc:postgresql://NEON_HOST/splitbite?sslmode=require&channelBinding=require` |
| `SPLITBITE_DATABASE_USERNAME` | Neon database role |
| `SPLITBITE_DATABASE_PASSWORD` | Neon database password |

Copy the host/database from Neon’s actual connection details. Do not paste `postgresql://user:password@...` directly into the JDBC field. Do not commit credentials or put database credentials in frontend environment variables; `VITE_` values become public browser code.

The Docker build runs frontend tests/build, packages the resulting frontend and local OCR files into Spring Boot, and runs backend tests. The runtime uses an unprivileged user and a constrained JVM heap. The database driver switches to PostgreSQL only under `deploy`; missing deployment credentials fail startup rather than silently using an ephemeral H2 file. H2 Console is disabled on the deployment.

If creating the service directly rather than using the Blueprint, set its health-check path to `/api/health` in the dashboard. Auto-deployment is intentionally disabled in `render.yaml`; deploy a reviewed commit manually after changes.

## Verify the published app

Open `/api/health`, the landing page and `/create`. Create a live bill, add items and tax/tip, then use the ordinary Share link in a second browser/device to join. Check shared claims and totals, personal summary exports, host-only controls and participant removal. Refresh a nested URL such as `/bill/CODE/claim`: it should still open the Vue app. The `/demo` sample stays browser-local and does not demonstrate cross-device synchronization.

Verify `/ocr/eng.traineddata` and OCR worker files load from the same site, then scan/review a receipt on the phone. Secure HTTPS makes supported clipboard features available. Missing `/api` or asset paths must remain 404s, not return `index.html`.

Restart/redeploy the service and reopen the private host link: the bill, participants, claims and host identity should persist in Neon. Local H2 Console cannot inspect deployed data; use Neon’s SQL Editor for that database. Keep the private host link private, and use the ordinary Share link for invitations.

## Checks

Run `npm test` and `npm run build` in `frontend/`, and `./mvnw test` in `backend/`. The routing integration test activates `deploy` with a separate H2 test database, so it does not need cloud credentials. Live PostgreSQL connectivity and cloud Docker builds require the configured deployment services and are verified separately.
