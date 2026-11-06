# Build the same Vue app used locally, including its self-hosted OCR assets.
FROM node:22-bookworm-slim AS frontend
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm test && npm run build

# Spring Boot serves the compiled frontend and /api from the same HTTPS origin.
FROM eclipse-temurin:25-jdk-jammy AS backend
WORKDIR /build/backend
COPY backend/.mvn/ .mvn/
COPY backend/mvnw backend/pom.xml ./
RUN chmod +x mvnw && ./mvnw -B dependency:go-offline
COPY backend/src/ src/
COPY --from=frontend /build/frontend/dist/ src/main/resources/static/
RUN ./mvnw -B package

FROM eclipse-temurin:25-jre-jammy
WORKDIR /app
RUN groupadd --system splitbite && useradd --system --gid splitbite --home-dir /app splitbite
COPY --from=backend --chown=splitbite:splitbite /build/backend/target/backend-0.0.1-SNAPSHOT.jar app.jar
USER splitbite
ENV SPRING_PROFILES_ACTIVE=deploy
# Leave space for metaspace, native memory and Tomcat on a small free instance.
ENV JAVA_TOOL_OPTIONS="-Xms64m -Xmx192m -XX:MaxMetaspaceSize=128m -XX:ReservedCodeCacheSize=48m -XX:MaxDirectMemorySize=32m -Xss512k -XX:+UseSerialGC -XX:ActiveProcessorCount=2 -XX:TieredStopAtLevel=1"
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
