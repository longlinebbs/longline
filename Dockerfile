FROM node:24-slim
RUN apt-get update && apt-get install -y --no-install-recommends bsdutils ffmpeg && rm -rf /var/lib/apt/lists/*
COPY bin /opt/longline/bin
COPY lib /opt/longline/lib
COPY web /opt/longline/web
COPY modules /opt/longline/modules
COPY package.json LICENSE CREDITS.md THIRD-PARTY.md /opt/longline/
RUN install -d -o node -g node -m 750 /data
USER node
# Inside a container the board has to answer on every address. What the world can reach is decided by the ports you publish.
ENV LONGLINE_DATA=/data LONGLINE_HTTP=0.0.0.0:8023 LONGLINE_TELNET=0.0.0.0:2323 LONGLINE_SSH=0.0.0.0:2222
VOLUME /data
EXPOSE 8023 2222 2323
HEALTHCHECK --interval=30s --timeout=5s CMD ["node", "-e", "fetch('http://127.0.0.1:8023/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["/opt/longline/bin/longline", "start"]
