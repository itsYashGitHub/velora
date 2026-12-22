# ---- Build Stage ----
FROM maven:3.9-eclipse-temurin-21-alpine AS build
WORKDIR /app

# Cache Maven dependencies before copying application source
COPY pom.xml .
RUN mvn -B -q dependency:go-offline

COPY src ./src
RUN mvn -B -DskipTests package \
    && rm -f target/*.original \
    && mv target/velora-backend-*.jar /app/velora-backend.jar

# ---- Runtime Stage ----
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

# Run as a non-root user
RUN addgroup -S velora && adduser -S velora -G velora

COPY --from=build --chown=velora:velora /app/velora-backend.jar /app/app.jar

USER velora

# Tuned for Render Free tier (512 MB RAM, single vCPU)
ENV JAVA_OPTS="-Xms128m -Xmx320m -XX:+UseSerialGC -XX:MaxMetaspaceSize=128m"

EXPOSE 8085

# Bind dynamically to Render's $PORT (falls back to 8085 locally)
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -Dserver.port=${PORT:-8085} -jar /app/app.jar"]
