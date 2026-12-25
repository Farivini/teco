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
O teste de navegador local executa a compilação previamente produzida por `npm run build`. Por padrão o Playwright usa o Chromium que ele instala. O arquivo `vercel.json` prepara uma publicação estática quando ela for solicitada; não há backend, credenciais, ou serviço remoto necessário para executar.

## Continuidade
O arquivo [AGENTS.md](AGENTS.md) registra acordos, estado das etapas e passagem de trabalho entre Codex e Claude. O arquivo [CLAUDE.md](CLAUDE.md) aponta para a mesma fonte.

## Teco na rua
Abra `/rua.html`. Partida para dois no mesmo celular: cada nick tem um saquinho que começa com 5 burquinhas e acumula, e os dois combinam quantas põem no círculo (`?dono` abre a página que põe mais). Arraste o cenário para virar; pegue na mão, puxe para trás e empurre, ou só solte, para o teco. Voltar o dedo devagar diminui a força ou desiste. Há três pegadas: Reto segue em frente, Volta bate e recua, Curva passa por fora (toque de novo para trocar o lado; no teclado, 1, 2 e 3). Dá para jogar agachado ou de pé. No teclado: setas para virar e dar força, Shift para ajuste fino, espaço para tecar, Esc para desistir, C para trocar a postura e Q para virar para o rival ou o círculo. As regras aparecem na abertura e estão em `src/street/match.ts`. O relevo e as pedras desviam as burquinhas, e o meio-fio as devolve. Tudo é gerado por código, sem imagens, modelos ou áudio externos. Parâmetros de inspeção: `?seed=N` repete um sorteio, `?camera=x,y,z` move a câmera e `?debug` expõe a cena e a partida em `window.teco`.

`npm run test:geometry` cobre a mão e a física da rodada; `npm test` cobre as telas.

## Estudo da mão 3D (branch codex/hand)
Abra `/hand.html` a partir do servidor Vite. Segure e solte no botão ou na cena para lançar. Use Ver de lado para inspecionar a pegada. A geometria é gerada integralmente por código. Execute `npm run test:geometry` para verificar a integridade topológica e os pontos de apoio; os testes Playwright verificam a tela e a interação.
