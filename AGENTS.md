# Teco — continuidade entre Codex e Claude

Este arquivo é a fonte de contexto compartilhada. Leia-o no início de cada sessão e atualize-o quando concluir uma entrega ou deixar trabalho pendente.

## Objetivo
POC jogável de burquinha em 3D, para avaliar se conseguimos reproduzir a sensação de jogar na rua. O proprietário é Vinicius. A direção artística aprovada em 22/12/2026 é a de uma rua brasileira de terra, no fim da tarde, com câmera em primeira pessoa a partir da posição de quem está agachado. A mão fechada repousa de lado no solo, com o indicador dobrado sustentando a burquinha e o polegar pronto para disparar. A imagem conceitual aprovada está na Library do usuário sob o nome Ready to Flick: Brazilian Marble Game.png. Ela é uma referência visual e não um asset do jogo.

## Acordos técnicos
- Renderização Three.js / GLSL, física Rapier determinística, TypeScript e Vite sobre Node.js. Interface SVG/CSS e sons WebAudio.
- Construir os visuais por código. Não importar texturas, fotos, modelos, áudio ou outros assets. A animação da mão deve ser tridimensional e mostrar a pegada real.
- Priorizar fluidez em celular e alternativas de qualidade visual. Suportar retrato e paisagem.
- Usar a mesma matriz de alturas para malha e colisor. Testar atrito, relevo, pedras, colisões e CCD sob força máxima.
- Preservar a aparência das bolinhas e o comportamento já aprovado; alterações pontuais com regressões testadas. A V1 é referência histórica; suas bibliotecas e logs antigos não são usados pelo build novo.
- Manter dependências fixadas e lockfile versionado. Instalar via npm ci; scripts automáticos de instalação desabilitados. Ao mudar dependências, verificar npm audit e, quando possível, assinaturas. Relatar limitações. Sem dados pessoais, credenciais, backend ou assets nesta POC.
- Projeto `teco` vinculado à Vercel; preview automático por branch. Publicar quando solicitado pelo usuário.

## Controles decididos
- Arrastar para mirar, segurar para carregar, soltar para disparar, toque e mouse.
- Após o teco, jogar de onde a bolinha parou se estiver dentro da área válida; caso contrário, retornar ao ponto inicial.
- Rosca: depois do disparo, tocar e segurar à esquerda ou à direita para controlar o spin.
- Quatro estilos: Teco Clássico, Cozinho de Galinha, Punho Firme e Rosca. Cinco tecos por rodada, pontos por alvo retirado, combo e opção de novo seed.

## Como trabalhar em paralelo ou em sequência
1. Leia este arquivo e confira o git status, a branch atual, o SHA e as mudanças recentes. Nunca sobrescreva alterações de outro agente que não façam parte de sua tarefa.
2. Se houver trabalho simultâneo, cada agente usa uma branch e um escopo independente (por exemplo, codex/hand e claude/terrain). Evite commits concorrentes no mesmo arquivo. Se houver conflito de escopo, combine com Vinicius antes de integrar.
3. Registre o que assumiu, o que alterou, como testou e o próximo passo na seção de passagem abaixo. Faça commits pequenos e use PRs para integrar mudanças simultâneas; em sessão sequencial, retome a partir do HEAD confirmado.
4. Valide build e teste aplicáveis. Não declare que testou celular real sem tê-lo testado. Não promova versões automaticamente além da solicitada.
5. A última decisão de Vinicius prevalece sobre estas anotações. Proponha mudanças quando necessárias, com a razão e o impacto.

## Estado atual
| Etapa | Estado |
| --- | --- |
| V0 — bootstrap das dependências, auditoria, tela diagnóstica e testes | Implementado localmente e validado |
| V1 histórica — fonte autoral do protótipo | Preservada em reference/v1/ |
| Mão 3D — protótipo isolado de geometria, pegada e teco | V0.2 concluída e testada; integração na main autorizada, revisão visual ainda aberta |
| Chão, iluminação, bolinhas e cenário | Pendente de evolução |
| Portabilidade das mecânicas anteriores à base modular | Pendente |
| Desempenho em dispositivo físico | Pendente |
| Deploy Vercel | Projeto Teco criado, estudo da mão publicado para avaliação |

## Passagem de trabalho
### 2026-12-22 — Codex — V0
- Dependências de runtime: Three.js 0.188.0, Rapier determinístico 0.21.0. Dev: Vite 8.4.5, TypeScript 7.1.2, Playwright 1.66.1, tipos Three.js 0.188.0.
- Build e npm ci concluídos com Node 24.24.0 e npm 11.21.3. Auditoria retornou zero vulnerabilidades conhecidas, incluindo transitivas. Assinaturas de 29 pacotes instalados verificadas e 14 atestações verificadas.
- Dois smoke tests de WebGL 2, inicialização WASM e colisão com chão plano passaram em Chromium 133 local, nos tamanhos 393×852 e 852×393. Download do Chromium padrão do Playwright bloqueado por HTTP 403; foi usado navegador isolado já disponível no ambiente, apenas contra localhost. Nenhuma validação de FPS ou qualidade gráfica da V2 foi feita.
- Maior bundle produzido ~4,91 MB (~1,81 MB gzip), devido também ao WASM incorporado. Futuramente medir e dividir carregamento quando necessário.
- Esta entrega deliberadamente não desenvolveu a V2. Próxima tarefa a combinar: protótipo isolado da mão 3D, guiado pela referência aprovada. Atualizar este registro ao avançar.


### 2026-12-22 — Codex — estudo da mão (codex/hand)
- Demo independente em /hand.html, preservando o diagnóstico da V0. A mão é gerada por união suave de formas anatômicas implícitas e extração da superfície. 41.566 vértices, 83.140 triângulos, um componente conectado, zero arestas abertas e zero arestas não-manifold. Cinco unhas curvas também geradas por código.
- Polegar e indicador têm pesos de skinning e ossos animados. A burquinha nasce na pegada e entra na simulação Rapier ao soltar. A gravidade, a queda e a rolagem são testadas sobre um plano simples. Esta demo não porta as mecânicas de rodada nem os demais estilos da V1.
- Com raio de 0,84 cm, as distâncias amostradas até a pele em cada lado da pegada são 0,8195 e 0,8165 cm. A lateral inferior chega ao solo com tolerância inferior a 1 mm. Esses testes medem a geometria estática, não colisão dinâmica entre os dedos e a burquinha.
- Build passou. `npm run test:geometry`: 1/1. `npm test`: 4/4 (2 testes originais e 2 da nova demo com toque em 393×852 e 852×393). Chromium 133 local isolado, não é celular físico. Sem novas dependências ou arquivos de imagem.
- Limitações: realismo ainda abaixo da imagem conceitual, pele e unhas simplificadas, sem colisores individuais dos dedos ou medição de FPS móvel. O chão é apenas o palco de avaliação. O próximo passo depende da aprovação visual e da sensação do teco de Vinicius; a branch main continua preservada.

- Vercel: projeto `teco` (Node 24.x), primeiro deploy do commit `898cb143c7579bcfd9ffee32f27215d758fd78c2` marcado pela plataforma como production, embora seja uma POC isolada. URL validada por HTTP 200: https://teco-17ux5ubxp-farivinis-projects.vercel.app/hand.html. Proteção de acesso padrão mantida, main não alterada e PR #1 em rascunho. O link aponta para o build testado, anterior a esta anotação documental.

### 2026-12-22 — Codex — mão V0.2 (codex/hand)
- Vinicius comparou a primeira demo com a imagem aprovada. A primeira estava com a pegada aberta, aparência lisa/plástica e câmera alta. V0.2 fecha os dedos contra a palma, remodela o volume tenar, a lateral do punho e o antebraço, diminui as unhas e abaixa a câmera. Vista lateral alterada para verificar a pegada pelo lado dos dedos.
- Pele gerada por shader com micro-relevo, rugosidade variável, vincos, tonalidade e oclusão local amostrada do campo implícito. Ajuste de iluminação e do material de terra exclusivamente no palco da mão; não é terreno físico de jogo.
- A animação agora retrai o polegar, retorna ao contato na soltura e estende após disparar. A transferência da burquinha ao Rapier ainda é por impulso programado, não por contato físico de um colisor de dedo.
- Validação: 42.242 vértices, 84.484 triângulos, 126.726 arestas com incidência de duas faces, um componente fechado. Raio 0,84 cm; distância de contato de cada lado 0,8218 e 0,8376 cm; recuo do polegar a 1,1059 cm e retorno a 0,8376 cm; extensão a 1,8638 cm. Apoio no solo dentro de 0,52 mm. Build OK, testes de geometria 2/2 e navegador 4/4, incluindo carga, teco, queda e reset em retrato e paisagem. Capturas locais inspecionadas em retrato, paisagem e carga. Sem novas bibliotecas.
- Ainda não fotorrealista: malha/sombras/animação simplificadas e sem verificação de 60 FPS em aparelho físico. O cenário brasileiro e a física de terreno não fazem parte da entrega. A avaliação visual final e o desempenho em celular físico continuam pendentes. A autorização posterior de integração está registrada abaixo.

### 2026-12-23 — Passagem Codex → Claude
- Vinicius autorizou integrar o PR #1 (`codex/hand` → `main`) e pediu que Claude assuma a próxima sessão. A partir da integração, o ponto de partida é a `main` atualizada; não reiniciar pela V1 histórica nem pela primeira demo da mão. A autorização de merge não é confirmação de fotorrealismo ou aprovação definitiva da mão.
- Código V0.2 validado: commit `09b82c1e3e56c82430d3e79442769a259bf91e55`. Preview READY com HTTP 200: https://teco-9y6irfl3q-farivinis-projects.vercel.app/hand.html. Nenhuma dependência adicionada nessa revisão. Os seis testes passaram (2 de geometria + 4 Playwright).
- Mapa de código: `src/hand/model.ts` (anatomia procedural, malha, unhas, pele e ossos); `src/hand/surface.ts` (campo implícito e extração da superfície); `src/hand/demo.ts` (câmera, luz, burquinha, entrada e Rapier); `src/hand/style.css` e `hand.html` (interface); `checks/hand-geometry.test.ts` e `tests/hand.spec.ts` (regressão). `index.html` continua sendo o diagnóstico V0.
- Claude: leia este arquivo e `CLAUDE.md`, sincronize a main, confira o último SHA e abra uma branch própria para o próximo trabalho. Reproduza o build e os testes usando Node 24, `npm ci --ignore-scripts`, `npm run build`, `npm run test:geometry` e `npm test` (Chromium Playwright disponível). Preserve a demo atual como baseline de comparação. Confirme com Vinicius o escopo da próxima iteração; a prioridade sugerida é continuar refinando a mão/teco conforme a referência visual e só depois evoluir terreno e rodada. A referência é a imagem conceitual aprovada, não uma textura para importar. Se não tiver acesso à imagem, solicite-a ao usuário.
- Dívidas explícitas: a pele e a anatomia ainda têm aspecto estilizado; colisores dos dedos não existem; disparo é impulso programado sincronizado com animação; o chão da demo é plano; ainda não há testes de relevo, pedras, seis alvos, CCD sob força máxima ou FPS em celular real. Não alegar esses testes como feitos. A física e os estilos completos da V1 histórica não foram portados. Sem assets externos, sem reescritas gerais, sem mexer no visual das bolinhas sem solicitação.
- Responsável pela próxima iteração: Claude. Codex encerra esta etapa; mantenha o registro de decisões, alterações/testes e pendências para a próxima passagem.
