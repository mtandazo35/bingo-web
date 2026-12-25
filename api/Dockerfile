FROM golang:1.27-alpine AS compilar
WORKDIR /src
# go.sum no existe hasta que se añade la primera dependencia: el comodín lo hace opcional.
COPY go.mod go.sum* ./
RUN go mod download
COPY . .
ARG VERSION=desarrollo
ARG COMMIT=
ARG FECHA=
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w -X bingo-web.local/api/internal/version.Version=$VERSION -X bingo-web.local/api/internal/version.Commit=$COMMIT -X bingo-web.local/api/internal/version.Fecha=$FECHA" -o /salida/api ./cmd/api

FROM alpine:3
# Usuario sin privilegios: el servidor no necesita root.
RUN adduser -D -u 10001 app
USER app
COPY --from=compilar /salida/api /usr/local/bin/api
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/api"]
