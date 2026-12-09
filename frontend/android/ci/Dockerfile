# Imagen de build nativa (ARM64 en Raspberry Pi, o amd64 en PC/Cloud)
# JDK 21 + Android SDK + Node 22 + fastlane
FROM eclipse-temurin:21-jdk-jammy

ENV ANDROID_HOME=/opt/android-sdk \
    ANDROID_SDK_ROOT=/opt/android-sdk \
    DEBIAN_FRONTEND=noninteractive \
    LANG=C.UTF-8
ENV PATH=$PATH:/opt/android-sdk/cmdline-tools/latest/bin:/opt/android-sdk/platform-tools

# 1. Herramientas nativas del sistema + Node 22 + fastlane
RUN apt-get update && apt-get install -y --no-install-recommends \
      curl unzip git ca-certificates build-essential ruby-full qemu-user-static binfmt-support \
    && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
    && apt-get install -y nodejs \
    && gem install fastlane -N \
    && rm -rf /var/lib/apt/lists/*

# 2. Soporte multi-arch en nodos ARM64 (p. ej. Raspberry Pi):
# Google solo distribuye binarios x86_64 para aapt2; en ARM64 instalamos librerías amd64 para ejecutarlos con qemu-user-static.
# En nodos ya x86_64 (amd64) este paso no es necesario y se omite para no alterar /etc/apt/sources.list.
RUN if [ "$(dpkg --print-architecture)" = "arm64" ]; then \
      dpkg --add-architecture amd64 \
      && sed -i 's/^deb /deb [arch=arm64] /' /etc/apt/sources.list \
      && cp /etc/apt/sources.list /etc/apt/sources.list.d/amd64.list \
      && sed -i 's/arch=arm64/arch=amd64/' /etc/apt/sources.list.d/amd64.list \
      && sed -i 's|ports.ubuntu.com/ubuntu-ports|archive.ubuntu.com/ubuntu|' /etc/apt/sources.list.d/amd64.list \
      && apt-get update \
      && apt-get install -y --no-install-recommends libc6:amd64 libstdc++6:amd64 zlib1g:amd64 \
      && rm -rf /var/lib/apt/lists/*; \
    fi

# 3. Android command-line tools
RUN mkdir -p $ANDROID_HOME/cmdline-tools \
    && curl -fsSL https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip -o /tmp/cmdtools.zip \
    && unzip -q /tmp/cmdtools.zip -d $ANDROID_HOME/cmdline-tools \
    && mv $ANDROID_HOME/cmdline-tools/cmdline-tools $ANDROID_HOME/cmdline-tools/latest \
    && rm /tmp/cmdtools.zip \
    && yes | sdkmanager --licenses > /dev/null \
    && sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0"

# 4. aapt2 en nodos ARM64 SIN depender de binfmt_misc del host
# Google solo publica aapt2 para Linux x86_64. Instalar qemu-user-static en la imagen NO registra
# binfmt_misc (es una función del kernel del host y se pierde al reiniciar), por eso Gradle fallaba con
# "aapt2: 1: Syntax error: \")\" unexpected". Aquí se descarga el aapt2 exacto de AGP y se envuelve en un
# script que invoca qemu-x86_64-static directamente (emulación en espacio de usuario, sin privilegios).
# Jenkinsfile.android lo pasa a Gradle con -Pandroid.aapt2FromMavenOverride=/opt/aapt2/aapt2.
# IMPORTANTE: mantener AAPT2_VERSION alineada con com.android.tools.build:gradle (frontend/android/build.gradle).
ARG AAPT2_VERSION=9.2.1-15009934
RUN if [ "$(dpkg --print-architecture)" = "arm64" ]; then \
      mkdir -p /opt/aapt2-x86_64 /opt/aapt2 \
      && curl -fsSL "https://dl.google.com/dl/android/maven2/com/android/tools/build/aapt2/${AAPT2_VERSION}/aapt2-${AAPT2_VERSION}-linux.jar" -o /tmp/aapt2.jar \
      && unzip -q -o /tmp/aapt2.jar aapt2 -d /opt/aapt2-x86_64 \
      && chmod +x /opt/aapt2-x86_64/aapt2 \
      && rm /tmp/aapt2.jar \
      && printf '#!/bin/sh\nexec /usr/bin/qemu-x86_64-static -L / /opt/aapt2-x86_64/aapt2 "$@"\n' > /opt/aapt2/aapt2 \
      && chmod +x /opt/aapt2/aapt2 \
      && /opt/aapt2/aapt2 version \
      && printf 'quit\n\n' | /opt/aapt2/aapt2 daemon; \
    fi
