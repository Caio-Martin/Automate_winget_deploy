#!/usr/bin/env bash
# Barra termos proibidos no que vai para o git: nomes de arquivo, conteúdo
# versionado e mensagens de commit. O site não cita concorrentes nem o site de
# referência de layout. Os termos ficam partidos de propósito, para este
# próprio arquivo não conter o texto que ele procura.
#
# Uso:
#   scripts/termos-proibidos.sh arvore              confere os arquivos do índice
#   scripts/termos-proibidos.sh mensagem <arquivo>  confere uma mensagem de commit
#   scripts/termos-proibidos.sh historico <base>    confere os commits de <base>..HEAD
set -euo pipefail
TERMO="win""stall|nin""ite"

falha() { echo "ERRO: termo proibido encontrado: $1" >&2; exit 1; }

case "${1:-}" in
  arvore)
    if git ls-files | grep -E -i -- "$TERMO"; then falha "em nome de arquivo"; fi
    if git grep -E --cached -I -n -i -- "$TERMO"; then falha "em arquivo versionado"; fi
    # binários (imagens etc.) também, sem imprimir o conteúdo
    if git grep -E --cached -l -a -i -- "$TERMO"; then falha "em arquivo binário"; fi
    ;;
  mensagem)
    if grep -E -i -n -- "$TERMO" "$2"; then falha "na mensagem do commit"; fi
    ;;
  historico)
    if git log --format='%H%n%an%n%B' "$2..HEAD" | grep -E -i -- "$TERMO"; then falha "em mensagem de commit"; fi
    for c in $(git rev-list "$2..HEAD"); do
      if git grep -E -l -i -- "$TERMO" "$c" >/dev/null; then falha "no conteúdo do commit $c"; fi
    done
    ;;
  *)
    echo "uso: $0 arvore | mensagem <arquivo> | historico <base>" >&2; exit 2 ;;
esac
echo "ok: nenhum termo proibido"
