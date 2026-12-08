#!/usr/bin/env bash
# Compila o instalador .exe (stub/) para Windows com icone e dados de versao.
#
# 1. Confere se stub/catalogo.go esta em dia com src/js/apps.js.
# 2. go-winres grava no .syso: manifesto de interface, icone do logo, versao do package.json, nome do
#    produto, descricao e copyright (aparecem em Propriedades > Detalhes).
#    Executavel sem esses dados parece mais suspeito para antivirus.
# 3. go build -> src/assets/bin/winget-toolkit-stub.exe
#
# Nenhum binario vai para o git: o .syso e o .exe sao gerados aqui e no CI.
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
cd "$RAIZ"

node scripts/catalogo-stub.js --check

VERSAO=$(node -p 'require("./package.json").version')
ANO=$(date +%Y)

cd stub
rm -f rsrc_windows_*.syso
go run github.com/tc-hib/go-winres@v0.3.3 simply \
  --arch amd64 \
  --icon ../src/assets/brand/icon-256.png \
  --manifest gui \
  --product-name "WinGet Toolkit" \
  --file-description "WinGet Toolkit: instalador de aplicativos via winget" \
  --copyright "© $ANO Caio Martin do Nascimento. Licença MIT." \
  --original-filename "win-auto.exe" \
  --product-version "$VERSAO.0" \
  --file-version "$VERSAO.0"

# -H=windowsgui: app de janela (sem console). O manifesto "gui" liga os
# controles comuns v6 do Windows, de onde vem a janela de progresso.
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H=windowsgui" \
  -o ../src/assets/bin/winget-toolkit-stub.exe .
rm -f rsrc_windows_*.syso
ls -l ../src/assets/bin/winget-toolkit-stub.exe
