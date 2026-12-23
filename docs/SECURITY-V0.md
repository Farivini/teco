# Verificação das dependências — V0
Data: 22/12/2026. Node 24.24.0, npm 11.21.3.
- Consulta ao registro oficial npm para as versões exatas.
- Resolução do lockfile antes da instalação, usando --ignore-scripts.
- Instalação via npm ci --ignore-scripts. Sem CDN no build.
- npm audit --json: 0 vulnerabilidades conhecidas em todas as severidades (produção e desenvolvimento); 76 dependências na árvore do relatório, incluindo dependências opcionais de outras plataformas.
- npm audit signatures: 29 pacotes instalados com assinaturas do registro verificadas e 14 atestações verificadas.
- npm run build: sucesso.
- npm test: 2/2 usando Chromium 133 já existente e isolado, somente localhost. A instalação oficial do Chromium do Playwright retornou HTTP 403 neste ambiente. O navegador de teste não integra o projeto nem seu deploy. Não há auditoria do binário antigo de navegador nesta verificação.
- O npm audit verifica advisories conhecidos pelo registro e não garante ausência de vulnerabilidades futuras, malware ou falhas no código. Repetir após mudanças e antes de deploy.

Relatório bruto: [npm-audit-v0.json](npm-audit-v0.json).
