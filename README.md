# Teco
Experimento de jogo de burquinha 3D para navegador e celular.

## V0
A V0 contém somente as ferramentas de desenvolvimento, uma verificação de renderização e física, e o código autoral do protótipo anterior em `reference/v1/`. A cena de verificação não é uma proposta visual do jogo.

## Executar
Requer Node.js 24.x e npm. Use as versões fixadas no lockfile.
```sh
npm ci
npm run dev
npm run build
npm run audit
npx playwright install chromium
npm test
```
O teste de navegador local executa a compilação previamente produzida por `npm run build`. Por padrão o Playwright usa o Chromium que ele instala. O arquivo `vercel.json` prepara uma publicação estática quando ela for solicitada; o modo local não precisa de backend, credenciais nem serviço remoto. O servidor online tem instalação própria em `server/`.

## Continuidade
O arquivo [AGENTS.md](AGENTS.md) registra acordos, estado das etapas e passagem de trabalho entre Codex e Claude. O arquivo [CLAUDE.md](CLAUDE.md) aponta para a mesma fonte.

## Teco na rua
Abra `/rua.html`. Partida para dois no mesmo celular: cada nick tem um saquinho que começa com 5 burquinhas e acumula, e os dois combinam quantas põem no círculo (quando o servidor online não estiver configurado, `?dono` abre a administração apenas local). Arraste o cenário para virar; pegue na mão, puxe para trás e empurre, ou só solte, para o teco. Voltar o dedo devagar diminui a força ou desiste. Há três pegadas: Reto segue em frente, Volta bate e recua, Curva passa por fora (toque de novo para trocar o lado; no teclado, 1, 2 e 3). Dá para jogar agachado ou de pé. No teclado: setas para virar e dar força, Shift para ajuste fino, espaço para tecar, Esc para desistir, C para trocar a postura e Q para virar para o rival ou o círculo. As regras aparecem na abertura e estão em `src/street/match.ts`. O relevo e as pedras desviam as burquinhas, e o meio-fio as devolve. Tudo é gerado por código, sem imagens, modelos ou áudio externos. Parâmetros de inspeção: `?seed=N` repete um sorteio, `?camera=x,y,z` move a câmera e `?debug` expõe a cena e a partida em `window.teco`.

`npm run test:geometry` cobre a mão e a física da rodada; `npm test` cobre as telas.

## Estudo da mão 3D (branch codex/hand)
Abra `/hand.html` a partir do servidor Vite. Segure e solte no botão ou na cena para lançar. Use Ver de lado para inspecionar a pegada. A geometria é gerada integralmente por código. Execute `npm run test:geometry` para verificar a integridade topológica e os pontos de apoio; os testes Playwright verificam a tela e a interação.

## Online (ainda sem publicação)

A rua abre um menu com Criar sala, Entrar na sala, Mesmo celular e Ver regras. Só quem tiver o link/código entra; 2–5 jogam, até 7 assistem, 5 partidas simultâneas. O chat é da espera e da revanche. Os saquinhos do online ficam no servidor e **não** são importados do aparelho. O nick pertence ao primeiro dispositivo que o registrou; no lobby, o código de transferência vale uma vez por 10 minutos. A chave real do dono nunca vai no URL, Git ou log.

### Rodar localmente — dois terminais, sem conta Cloudflare

Terminal 1 (na raiz):
```sh
npm ci --ignore-scripts
cd server
npm ci --ignore-scripts
npm run dev
```
O Wrangler roda localmente (sem publicar) em `http://127.0.0.1:8787`. Confirme `GET /saude`. Não use `wrangler deploy` nem `wrangler login` nesta etapa.

Terminal 2 (na raiz):
```sh
VITE_SALA_URL=http://127.0.0.1:8787 npm run dev
```
No PowerShell, primeiro `$env:VITE_SALA_URL="http://127.0.0.1:8787"`, depois `npm run dev`. Abra o /rua.html no endereço indicado pelo Vite. Para testar os dois aparelhos no mesmo computador, use dois perfis de navegador distintos (ou janelas de contextos isolados) para que cada dispositivo tenha a sua chave. Sem `VITE_SALA_URL`, o modo Mesmo celular continua sem backend.

O servidor local não possui `DONO` por padrão; a administração online fica bloqueada. Se for necessário testar diretamente o admin, configure um valor **temporário de teste** por fora do repositório, em `server/.dev.vars` (ignorado pelo Git), nunca use a chave real.

### Testes

```sh
npm run build
npm run test:geometry
npm test
npm run audit
cd server
npm run check
npm test
npm run audit
```

Com o Wrangler local ativo, a partir de `server/`:
```sh
TECO_TEST_SERVER=http://127.0.0.1:8787 TECO_TEST_FULL=1 TECO_TEST_TIMEOUT=1 TECO_TEST_RESTART=1 npm test
```

Para o teste Playwright online (a partir da raiz, com o servidor local ativo):
```sh
VITE_SALA_URL=http://127.0.0.1:8787 npm run build -- --outDir dist-online
TECO_BROWSER_ONLINE=1 TECO_TEST_SERVER=http://127.0.0.1:8787 npx playwright test --config playwright.online.config.ts
```
Quase todos os testes de navegador estão em um arquivo só, que roda em fila por padrão. Com 4 núcleos, `npx playwright test --fully-parallel --workers=3` usa a máquina toda.

No Windows use `$env:NOME="valor"` antes do comando. O teste online usa dois contextos de navegador e três clientes WebSocket de teste. O Chromium de Playwright pode ser substituído por um binário local via `PLAYWRIGHT_CHROMIUM_EXECUTABLE`, sem alterar dependências do site.

### Publicação (ainda não realizada)

Servidor `teco-sala`, root `server/`, migração SQLite das classes `Sala` e `Portaria`, bindings `SALA` e `PORTARIA`, `workers_dev: true`. Confirme o plano Free antes, pare se pedir cartão. Configure `ORIGENS` com as origens exatas autorizadas e `DONO` (12 caracteres ou mais) no painel; o site só precisa de `VITE_SALA_URL` no build. Não configure tracking/deploy da main sem Vinicius e não use URLs de preview que não correspondam à lista de origens. Verifique `/saude` e uma partida em celulares reais antes de integrar.

A sincronização é cliente-replay + retrato e consenso, não uma física executada no servidor; amigos com link são a premissa e não é um ranking competitivo público. O servidor valida sequência, posse, prazos, retrato e saldo; se ninguém conseguir recuperar um teco após as tentativas, encerra a reserva sem alterar saquinhos, em vez de inventar resultado.
