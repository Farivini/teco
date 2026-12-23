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

## Teco na rua (V0.3)
Abra `/rua.html`. Arraste para mirar, segure para carregar e solte para o teco (no teclado: setas e espaço). São cinco tecos por rodada; cada burquinha que sai do círculo vale 100, com combo no mesmo teco. Tamanhos e posições são sorteados a cada rodada; `?seed=N` repete um sorteio. O relevo e as pedras desviam as burquinhas, e o meio-fio em volta da área as devolve. Tudo é gerado por código, sem imagens, modelos ou áudio externos. Parâmetros de inspeção: `?camera=x,y,z` move a câmera e `?debug` expõe a cena em `window.teco`.

`npm run test:geometry` cobre a mão e a física da rodada; `npm test` cobre as telas.

## Estudo da mão 3D (branch codex/hand)
Abra `/hand.html` a partir do servidor Vite. Segure e solte no botão ou na cena para lançar. Use Ver de lado para inspecionar a pegada. A geometria é gerada integralmente por código. Execute `npm run test:geometry` para verificar a integridade topológica e os pontos de apoio; os testes Playwright verificam a tela e a interação.
