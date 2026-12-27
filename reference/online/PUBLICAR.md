# Publicar o online do Teco (para Codex, no computador do Vinicius)

**Objetivo:** Vinicius e os primos jogando juntos em https://teco.fariv.com.br/rua.html (o endereço antigo da Vercel saiu em 27/12). O código está pronto e testado em `claude/laughing-tesla-c8n5ug`; falta publicar o servidor, ligar o site a ele e provar que funciona pela internet. Não mude regras, física nem visual.

## 1. Servidor na Cloudflare
1. `git fetch origin`; crie `codex/publicar` a partir de `origin/claude/laughing-tesla-c8n5ug`.
2. Node 24. `npm ci --ignore-scripts` na raiz e em `server/`. Se o wrangler reclamar da falta do `workerd` ou do `esbuild`, siga o README.
3. Em `server/`: `npx wrangler whoami`. Sem acesso, `npx wrangler login` e Vinicius autoriza no navegador.
4. `npx wrangler deploy`. Cria `teco-sala`, com SQLite do plano grátis. **Se pedir cartão ou plano pago, pare e avise.** Não toque em nenhum outro programa da conta.
5. Abra `https://teco-sala.<subdomínio>.workers.dev/saude`: tem de responder `ok: true`. Endereço novo pode demorar um ou dois minutos.

## 2. Ligar o site
1. Crie `.env.production` na raiz com uma linha só: `VITE_SALA_URL=https://teco-sala.<subdomínio>.workers.dev`. O arquivo é público: só esse endereço, nenhum segredo.
2. `npm run build` tem de passar.

## 3. Provar pela internet, antes da main
1. `npm run build -- --outDir dist-online`
2. Com `TECO_BROWSER_ONLINE=1` e `TECO_TEST_SERVER=https://teco-sala.<subdomínio>.workers.dev`, rode `npx playwright test --config playwright.online.config.ts --trace off`. São dois navegadores e três clientes jogando no servidor de verdade. Os nicks de teste ficam na lista do dono; não faz mal.
3. Rode também `npm run test:geometry` e `npx playwright test --fully-parallel --workers=3 --trace off` (não ao mesmo tempo que o passo 2).
4. **Falhou algo: não mexa na `main`.** Corrija só se for configuração; se for do jogo, registre e devolva a Vinicius o erro completo.

## 4. Pôr no ar
Só com tudo acima passando, e porque Vinicius pediu ao mandar este roteiro:
1. Registre em `AGENTS.md` o que fez, o endereço e os resultados. Commit e push de `codex/publicar`.
2. Anote o commit atual da `main` (era `52078ca`), para poder voltar. Avance a `main` até `codex/publicar` sem forçar (`git merge --ff-only`) e faça push. Se não for avanço direto, pare e avise.
3. Espere a Vercel terminar. Abra o link público em duas janelas separadas (uma anônima), crie uma sala em uma, entre pelo link na outra, mande uma mensagem e dê um teco.
4. Se o link público quebrar, volte com `git revert` (nunca force push) e avise.

## 5. Senha do dono (não bloqueia o jogo)
Vinicius cria sozinho, sem mostrar a você: painel da Cloudflare → Workers & Pages → `teco-sala` → Settings → Variables and Secrets → Add → tipo **Secret**, nome `DONO`, 12 caracteres ou mais. Ela abre `rua.html?dono`. Nunca peça, escreva ou registre essa senha.

## Responda a Vinicius
Endereço do servidor, resultado de cada teste, se o link público já está com o online e o que não foi testado (celular de verdade, iPhone).
