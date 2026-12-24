# backend/Dockerfile
# Builds the backend in two stages:
#   1) "build": a big image with Maven + JDK compiles the code into a .jar
#   2) final:   a small image with only the Java runtime runs that .jar
# So the final image doesn't carry Maven, the source code or the build cache.

# ---------- Stage 1: build ----------
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app

COPY pom.xml .
COPY src ./src

# --mount=type=cache keeps Maven's download folder (/root/.m2) between builds.
# Libraries are downloaded once and reused, even when pom.xml changes.
# No -q: Maven prints what it downloads, so you can see it's not stuck.
RUN --mount=type=cache,target=/root/.m2 mvn -B -DskipTests package

# ---------- Stage 2: run ----------
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app/target/recheck-backend-0.1.0.jar app.jar

# The app listens on port 8080 inside the container
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
