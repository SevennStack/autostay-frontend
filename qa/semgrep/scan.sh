#!/usr/bin/env bash
# Ejecuta Semgrep CE dentro de Docker sobre este repositorio (no instala nada en el host).
#
# Uso:
#   qa/semgrep/scan.sh                 # escaneo completo, guarda evidencia en docs/qa/evidence/
#   SEMGREP_FAIL=1 qa/semgrep/scan.sh  # sale con codigo != 0 si hay hallazgos (modo CI)
#   SARIF=1 qa/semgrep/scan.sh         # genera ademas el .sarif (pesa 1-2 MB; lo usa el workflow de CI)
#   qa/semgrep/scan.sh --severity ERROR   # argumentos extra se pasan tal cual a `semgrep scan`
#
# Variables opcionales:
#   SEMGREP_IMAGE   imagen a usar (por defecto, la version fijada abajo)
#   EVIDENCE_DIR    carpeta de salida (por defecto docs/qa/evidence)
set -euo pipefail

SEMGREP_IMAGE="${SEMGREP_IMAGE:-semgrep/semgrep:1.189.0}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
REPO_NAME="$(basename "$REPO_ROOT")"
EVIDENCE_DIR="${EVIDENCE_DIR:-docs/qa/evidence}"
STAMP="$(date +%Y-%m-%d)"
BASE="${EVIDENCE_DIR}/semgrep-${REPO_NAME#autostay-}-${STAMP}"

# Rulesets del registry (verificados: todos responden 200 en https://semgrep.dev/c/p/<nombre>).
RULESETS=(
  p/javascript      # reglas generales JS (incluye Vue en <script>)
  p/typescript
  p/owasp-top-ten   # mapeo a OWASP Top 10
  p/xss             # v-html, innerHTML, sinks DOM
  p/secrets         # credenciales y llaves en codigo/config
  p/github-actions
)

CONFIG_ARGS=()
for r in "${RULESETS[@]}"; do CONFIG_ARGS+=(--config "$r"); done
# Reglas propias (cubren plantillas .vue y el token en Web Storage, que el registry no detecta).
# Se validan con:  semgrep scan --validate --config qa/semgrep/rules   y   semgrep test qa/semgrep/rules
CONFIG_ARGS+=(--config qa/semgrep/rules)

FAIL_ARGS=()
if [[ "${SEMGREP_FAIL:-0}" == "1" ]]; then FAIL_ARGS+=(--error); fi
SARIF_ARGS=()
if [[ "${SARIF:-0}" == "1" ]]; then SARIF_ARGS+=(--sarif-output="${BASE}.sarif"); fi

mkdir -p "$REPO_ROOT/$EVIDENCE_DIR"

# --user evita que los archivos de salida queden como root; HOME=/tmp da a Semgrep un
# directorio escribible para su cache. --metrics=off: no enviar telemetria.
docker run --rm \
  --user "$(id -u):$(id -g)" \
  -e HOME=/tmp \
  -v "$REPO_ROOT:/src" -w /src \
  "$SEMGREP_IMAGE" \
  semgrep scan \
    --metrics=off \
    "${CONFIG_ARGS[@]}" \
    "${FAIL_ARGS[@]}" \
    --text --output="${BASE}.txt" \
    --json-output="${BASE}.json" \
    "${SARIF_ARGS[@]}" \
    "$@" \
    .

echo "Evidencia: ${BASE}.{txt,json}"
