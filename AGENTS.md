# Teco — continuidade entre Codex e Claude

Este arquivo é a fonte de contexto compartilhada. Leia-o no início de cada sessão e atualize-o quando concluir uma entrega ou deixar trabalho pendente.

## Objetivo
POC jogável de burquinha em 3D, para avaliar se conseguimos reproduzir a sensação de jogar na rua. O proprietário é Vinicius. A direção artística aprovada em 22/12/2026 é a de uma rua brasileira de terra, no fim da tarde, com câmera em primeira pessoa a partir da posição de quem está agachado. A mão fechada repousa de lado no solo, com o indicador dobrado sustentando a burquinha e o polegar pronto para disparar. A imagem conceitual aprovada está na Library do usuário sob o nome Ready to Flick: Brazilian Marble Game.png. Ela é uma referência visual e não um asset do jogo.

## Acordos técnicos
- Renderização Three.js / GLSL, física Rapier determinística, TypeScript e Vite sobre Node.js. Interface SVG/CSS e sons WebAudio.
- Construir os visuais por código. Não importar texturas, fotos, modelos, áudio ou outros assets. Exceção pedida por Vinicius em 02/01/2027: a música `src/street/musica.mp3`. A animação da mão deve ser tridimensional e mostrar a pegada real.
- Priorizar fluidez em celular e alternativas de qualidade visual. Suportar retrato e paisagem.
- Usar a mesma matriz de alturas para malha e colisor. Testar atrito, relevo, pedras, colisões e CCD sob força máxima.
- Preservar a aparência das bolinhas e o comportamento já aprovado; alterações pontuais com regressões testadas. A V1 é referência histórica; suas bibliotecas e logs antigos não são usados pelo build novo.
- Manter dependências fixadas e lockfile versionado. Instalar via npm ci; scripts automáticos de instalação desabilitados. Ao mudar dependências, verificar npm audit e, quando possível, assinaturas. Relatar limitações. Sem dados pessoais, credenciais ou assets nesta POC. Backend só para o jogo online aprovado por Vinicius, na pasta `server/` (ver `reference/online/PEDIDO.md`).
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
| Mão 3D — protótipo isolado (`/hand.html`) | V0.2 preservada como baseline |
| Cena completa e rodada (`/rua.html`) — mão nova, chão, luz, vidro, cenário, HUD | V0.3 na `main`; mão aprovada por Vinicius em 23/12/2026 |
| Mecânicas da V1 | Clássico, mira, carga, colisão, pontos, combo e cinco tecos portados. Substituídas pela partida em turnos de Vinicius, com relevo, pedras e meio-fio (branch de Claude). Tremor, Mão Firme, controle de puxar e jogar de pé ou agachado prontos. Pendentes: Cozinho de Galinha, Punho Firme, Rosca, convite por link |
| Desempenho em dispositivo físico | Vinicius relatou que a V0.3 roda liso no celular dele; modelo, FPS e tempo de carregamento não medidos |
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

### 2026-12-23 — Claude — V0.3, a rua (`claude/laughing-tesla-c8n5ug`)
- Pedido de Vinicius: sair da V0.2 e chegar o mais perto possível da imagem aprovada. Entregue em página nova, `/rua.html`, sem alterar o comportamento de `/hand.html`.
- **Método:** `src/street/view.ts` contém a câmera calibrada sobre a referência (1672×941, foco 720 px, horizonte na linha 180, olho a 16,8 cm). Articulações, unhas, vincos e objetos do cenário são declarados em (pixel x, pixel y, profundidade) e convertidos para 3D. Para ajustar uma forma, compare um recorte da referência com `?crop=x,y,w,h` e mova o marco correspondente.
- **Mapa:** `sdf.ts` (campo implícito e surface nets), `hand.ts` (anatomia, vincos, unhas, ossos), `skin.ts` (pele e unha), `bake.ts` (texturas calculadas na GPU no carregamento), `light.ts` (sol, luz filtrada pela copa, ambiente), `ground.ts` (terra, giz, sombra e foco de luz das bolinhas), `marble.ts` (vidro traçado por fragmento), `scenery.ts` (rua, casas, mangueira, muro, portão, bicicleta, detritos), `round.ts` (regras e física, sem dependência de tela), `sound.ts`, `main.ts` (estados, câmera, entrada, HUD).
- **Decisões:** alvos com raio 2,65 cm e atiradora com 0,92 cm, porque é a proporção da imagem; as massas são próximas para o teco funcionar. O cenário é um diorama em escala reduzida, pois a perspectiva da imagem não é fisicamente consistente. Rapier roda em decímetros: em metros, a burquinha atravessava os alvos. O próximo teco sai de onde ela parou só se houver alvo à frente e espaço para a mão; senão, volta à marca.
- **Validação:** build; 8/8 em `npm run test:geometry` (inclui colisão em cinco forças, determinismo, fim da rodada e malha fechada); Playwright com toque em 393×852 e 852×393. Chromium com renderização por software: cada quadro custa cerca de 2× o da V0.2 nesse ambiente. **Não foi testado em celular físico; FPS e tempo de carregamento reais são desconhecidos.** Há redução automática de resolução, malha e texturas menores em telas de toque.
- Corrigido: 404 de favicon que fazia `tests/hand.spec.ts` falhar no Chromium completo.
- **Limitações:** chão plano na física (o relevo é só visual); pedras, folhas e muros não colidem; mão sem colisores, com disparo por impulso sincronizado à animação; folhagem parada. Sem dependências novas nem assets externos.
- **Próximo passo sugerido:** Vinicius testa no celular e avalia mão e fluidez; depois, relevo com a mesma matriz para malha e colisor, e os outros três estilos.

### 2026-12-23 — Vinicius avaliou a V0.3; integração na `main`
- Vinicius testou no próprio celular: roda liso e a mão convence. Autorizou levar a V0.3 para a `main`. O relato é dele; não há medição de FPS, tempo de carregamento nem modelo do aparelho.
- **Próxima etapa, escolhida por Vinicius (ainda não iniciada):**
  1. Relevo do chão na física: hoje o colisor é plano e o relevo é só visual. Usar a mesma matriz de alturas para malha e colisor.
  2. Pedras e muros devem rebater a bolinha: hoje não têm colisor.
  3. Tamanhos das bolinhas: hoje os alvos têm raio de 2,65 cm e a atiradora 0,92 cm (`TARGET_RADIUS` em `src/street/main.ts`, `shooterRadius` em `src/street/hand.ts`). Falta confirmar com Vinicius a proporção desejada; mudar o tamanho afeta massas, pegada, sombras e a semelhança com a imagem.
- Cozinho de Galinha, Punho Firme, Rosca e seeds continuam pendentes, depois dessa etapa.

### 2026-12-23 — Regras da partida, ditadas por Vinicius (ainda não implementadas)
**Decidido por Vinicius:**
- Cada pessoa começa com 7 burquinhas e 1 jogadeira. Tamanhos aleatórios: algumas bem pequenas, outras iguais, poucas "maiorzonas".
- Os adversários decidem juntos quantas põem no círculo: 3, 4 ou todas.
- Ordem: todos jogam de trás da linha. Começa quem tirar mais; se ninguém tirar, quem chegar mais perto.
- Tirou burquinha e a jogadeira saiu do círculo: continua de onde ela parou.
- Jogadeira parou dentro do círculo: devolve as que matou e, na próxima vez, joga de trás da linha.
- Ganha quem tiver mais burquinhas.
- Quer dificuldade contra força total o tempo todo, sem espantar jogadores, e um especial para quem vai acertando.

**Proposto por Claude, aguardando resposta de Vinicius:** errou e parou fora, passa a vez e depois joga de onde parou; devolver só as daquela vez; no máximo 3 tecos na primeira vez de cada um; fim com círculo vazio ou 6 rodadas; jogadeira rival sem prêmio na primeira versão; tremor visível da mão acima de ~75% de força; especial "Mão Firme" (um teco sem tremor).

**Medido em simulação (primeiro teco da marca, chão plano, código da V0.3):** força total é praticamente a única que tira burquinha. Com erro de mira de 1,5° (desvio padrão, 250 tecos por força): a 50%, 0% tiram alguma e 92% param dentro; a 100%, 68% tiram, 79% param dentro e só 8% tiram e saem. Outra simulação, com outro sorteio de mira, deu 61%, 42% e 23% a 100%: os valores mudam com o método, a conclusão não. Reduzir só o círculo (90 → 28 cm, tamanhos parecidos) não resolve: a 50%, 14% tiram. **Recalibrar tamanho, círculo, atrito e força antes de acrescentar punição à força total.**

### 2026-12-23 — Vinicius responde às propostas; Claude — etapa 1 (tamanhos, círculo e força)
**Regras confirmadas por Vinicius** (a mensagem veio por ditado; as duas primeiras são a interpretação de Claude e precisam de confirmação):
- "Revolve tudo": entendido como *devolve tudo* o que matou na partida quando a jogadeira para dentro.
- "Errou, não começou nada": entendido como passa a vez, sem ganhar nem perder.
- Acaba quando o círculo esvazia. Conta tudo o que cada um tem, inclusive as que não foram para o círculo.
- Acertou a jogadeira do outro: fica com tudo o que ele tirou naquela rodada. **(substituída em 24/12: leva tudo o que ele ganhou na partida)**

**Feito** (`/rua.html`, ainda no modo de cinco tecos):
- `round.ts`: cada burquinha tem raio próprio e massa proporcional ao volume. `deal(seed, n, ring)` sorteia tamanhos e posições: pequena 1,1 cm (30%), igual à jogadeira 1,5 (55%), maiorzona 2,25 (15%). `?seed=N` repete um sorteio; "Jogar de novo" sorteia outro.
- A jogadeira tem 0,92 cm na mão (a pegada não mudou) e chega a 1,5 cm nos primeiros 160 ms de voo; na física é 1,5 desde a saída.
- Círculo de 90 → 56 cm e mais perto (`RING` em `ground.ts`). `TUNING`: saída até 7 m/s, freio da terra 2,5 m/s².
- A mira parte do meio do círculo; antes já vinha apontada para um alvo.
- Trava contra afundar: burquinha prensada entrava até 3 mm no chão. Ao fazer o relevo, a trava deve usar a altura do terreno.
- **Resultado** (100 primeiros tecos por força, erro de mira de 1,5°): 50% tira em 79 e para dentro em 39; 75% tira em 90 e para dentro em 14; 100% tira em 83 e **some da área em 80**, porque passa por cima das próximas. `checks/street-balance.test.ts` protege esse equilíbrio; `TUNE='{"fast":6}' node --experimental-strip-types checks/street-balance.test.ts` compara outros valores.
- Para o exagero custar algo na partida, sair da área precisa passar a vez e voltar à linha (proposta, falta confirmar).

**Partidas simuladas** (dois jogadores iguais, sem roubo por acertar a jogadeira; máximo de 150 tecos):
| Burquinhas de cada | Devolve tudo: mediana / 90% até | Só as da vez: mediana / 90% até |
| --- | --- | --- |
| 3 | 16–17 / 46–52 tecos | 12–14 / 25–26 |
| 4 | 32 / 128 | 18 / 38 |
| 7 | não terminou em 10 de 14 | 44 / 70 |

**Próximo:** etapa 2, relevo com a mesma matriz para malha e colisor, pedras e muros; depois a partida em turnos; depois tremor visível e Mão Firme.

### 2026-12-23 — Claude — etapa 2 (relevo, pedras e meio-fio)
**Decidido por Vinicius:** parou dentro, devolve tudo o que pegou na partida. A jogadeira nunca some: bate e volta, com um meio-fio no fim. (Substitui a proposta de "sumiu, perde a vez".)

**Feito** (`/rua.html`, ainda no modo de cinco tecos):
- `src/street/field.ts` é a fonte única do terreno: `height(x, z)`, `STONES`, `ARENA`/`curbPath()` e `room(x, z)` (distância até o meio-fio). A malha do chão e o colisor usam a mesma grade de 2,5 cm. Mudou ali, muda no desenho e na física.
- Relevo de cerca de ±0,9 cm, com inclinação máxima de 0,16: desvia a burquinha em movimento e não faz descer sozinha a que está parada. Plano sob a mão na marca inicial e junto ao meio-fio.
- Pedras com 0,3 cm ou mais colidem com a forma desenhada. Cascalho menor, folhas, graveto e a textura fina da terra são só desenho.
- Meio-fio em volta de toda a área (2,10 × 1,94 m), à frente de muros, árvore e bicicleta, que por isso nunca são atingidos. O colisor é mais alto que o desenho para nada passar por cima. Som próprio de batida.
- **Equilíbrio** (120 primeiros tecos por força, erro de mira de 1,5°, meio-fio devolvendo 0,4 a 0,6): 50% tira em 67; **70% tira em 93**; 100% tira em cerca de 69. Variar o quanto o meio-fio devolve quase não muda isso; ficou 0,5.
- `checks/street-field.test.ts`: altura desenhada igual à física, desvio em pedra e 48 tecos de força total em todas as direções sem nada escapar.

**Pendências para a etapa 3 (partida em turnos):**
- Jogar de onde parou em qualquer lado do círculo. Hoje, se a jogadeira para além do círculo, ela ainda volta à linha.
- Para isso falta cenário atrás do jogador: hoje só há céu e terra nessa direção.
- Definir o que fazer quando ela para encostada no meio-fio e não cabe a mão.
- "Devolve tudo" com 7 burquinhas de cada um ficou longo nas simulações da etapa 1; medir de novo com este terreno.

### 2026-12-23 — Claude — etapa 3 (partida em turnos)
**Decidido por Vinicius:** primeiro, dois jogadores no mesmo celular; no futuro, organizar partida e convidar por link. Jogadeira encostada no meio-fio: a mão se eleva, com a física acompanhando.

**Feito** (`/rua.html`; o modo de cinco tecos saiu):
- `src/street/match.ts`: regras sem dependência de tela. Aposta de 3, 4 ou 7, tira-início, continuar de onde parou, parou dentro devolve tudo, roubo ao acertar a jogadeira rival, fim com círculo vazio. `round.ts` ficou só com a física de um teco; o corpo 0 é sempre a jogadeira da vez.
- Mão elevada: `lift()` em `field.ts` sobe o punho até 5 cm quando há meio-fio (ou outra bolinha) embaixo dele, conforme a direção da mira. O teco sai mais alto e inclinado para baixo e toca o chão à mesma distância de um teco comum (29,4 contra 27,8 cm).
- Joga-se de qualquer lado. `acrossTheStreet()` em `scenery.ts` é o outro lado da rua; a calçada fica na altura do meio-fio.
- Telas: aposta com resumo das regras, cartão de passar o celular, resultado, revanche, e menu que não perde a partida.
- **Base do convite por link:** a partida inteira é `seed + stake + log` de tecos, e um teste confirma que refazê-la dá o mesmo resultado. Um link por jogada funcionaria sem servidor; tempo real exige um. Antes disso, falta provar o mesmo resultado entre navegadores diferentes: o Rapier é determinístico, mas `Math.sin`/`atan2`/`hypot` podem variar.

**Interpretações de Claude, a confirmar com Vinicius:**
- Roubar do rival conta como tirar: se a jogadeira saiu do círculo, joga de novo. O roubo exige toque direto.
- Jogadeira rival empurrada para dentro do círculo: o dono volta para a linha, sem devolver nada.
- O tira-início só decide a ordem; as burquinhas voltam ao lugar. "Mais perto" é a distância até o centro do círculo.
- As burquinhas apostadas são sorteadas, sem escolha manual. Total igual é empate.

**Validação:** 22 testes de física e regras, com 24 partidas completas de 3 ou 4 burquinhas jogadas por robôs (mediana de 29 tecos, de 6 a 101); 7 de navegador. Custo por quadro cerca de 6% acima da V0.3 em renderização por software, no mesmo ambiente. O chão precisa ser desenhado depois do resto (`renderOrder`): sem isso eram 31%. **Não testado em celular físico.**

**Próximo:** etapa 4, tremor visível acima de ~75% de força e especial Mão Firme.

### 2026-12-23 — Claude — etapa 4 (tremor e Mão Firme)
**Decidido por Vinicius:** etapa 3 levada para a `main` (`b919267`); seguir com a etapa 4; pesquisar em paralelo um controle melhor. Queixas dele: a mão gira pouco (hoje ±54° em torno do círculo), o que atrapalha caçar a jogadeira rival; encostar na tela já carrega a força; e não dá para diminuir a força.

**Feito:**
- `src/street/nerve.ts`: acima de 75% de força a mira balança, até ±3,4° com força total. Não há sorteio: a linha de mira acompanha, e o teco sai para onde ela aponta ao soltar. Nas duas primeiras partidas do aparelho treme pela metade, com aviso. O contador fica em `localStorage` (`teco.partidas`).
- Mão Firme: três tecos certeiros enchem a barra. Errar tira um ponto, parar dentro zera, e tirar duas ou mais na mesma vez zera a do rival. O teco especial não treme, sai rasteiro (toca o chão a 12 cm; do meio-fio sai como um teco comum, senão quicava a 7 cm e passava por cima das bolinhas) e a jogadeira pesa 3 vezes mais. Usar gasta a barra, mesmo errando.
- `Shot.firm` entra no `log`, e a mira gravada já inclui o tremor: a partida continua refazível por semente e tecos.
- Em 100 primeiros tecos com mira de erro pequeno: Mão Firme com força total tira 159 burquinhas, contra 127 do teco comum a 70%. As simulações de força não incluem o tremor.

**Validação:** 26 testes de física e regras e 8 de navegador. **Não testado em celular físico.** Observado: um grupo de pedrinhas dentro do círculo, perto de x=-2, z=-50, faz de rampa e lança a bolinha a até 11 cm. Mantido, porque Vinicius pediu pedras que rebatem.

**Interpretações de Claude, a confirmar:** os valores e as regras da barra acima, em especial zerar a do rival.

**Controle:** três propostas apresentadas; Vinicius escolheu "pega na mão e puxa" (etapa 5).

### 2026-12-23 — Claude — etapa 5 (controle, espaço e postura)
**Decidido por Vinicius:** controle "pega na mão e puxa"; sem linha de mira, porque na rua ela não existe; girar livremente; mais espaço; terreno mais acidentado; linha bem mais longe do círculo; escolher jogar de pé ou agachado.

**Feito:**
- **Controle** (`main.ts`): arrastar o cenário gira 360° e olha para cima e para baixo, sem nunca disparar. Pegar na mão e puxar para trás dá força pela distância; voltar diminui; voltar à origem desiste. Vale a leitura de 70 ms antes de soltar. Setas na borda viram para a jogadeira rival e para o círculo. Deitado, há uma pega extra à direita. Teclado: setas, Shift (ajuste fino), espaço, Esc, C (postura), Q (rival/círculo).
- **Mira:** a linha pontilhada saiu. Volta em "Ajuda de mira", no menu, desligada por padrão (`localStorage` `teco.ajuda`). Olho, burquinha e alvo ficam no mesmo plano vertical, e quem treme é a mão, não a câmera.
- **Postura:** agachado, olho a 28 cm, burquinha rente ao chão. De pé, olho a 128 cm e mão a 76 cm; a força define onde a burquinha cai (25 a 210 cm) e a mão treme mais que agachado. `Shot.up` entra no `log`.
- **Espaço** (`field.ts`): área de 3,3 × 3,7 m; da linha à borda do círculo, 98 cm (eram 16). Relevo de até ±2,1 cm. Dentro do círculo não há pedra maior que 0,34 cm. As casas foram afastadas e ampliadas por `TOWN`.
- **Balanço** (`checks/street-balance.test.ts`, 80 tecos da linha, erro de 1,5°): agachado, 70% de força é o melhor (71% tiram); de pé, 35%, mas a jogadeira fica presa no círculo em 5%, contra 13%. Mão Firme: 75%, e 118 burquinhas contra 95. Ela deixou de sair rasteira, o que piorava o teco nesta distância: agora pesa 3 vezes mais e tem a força máxima contida (`FIRM`). Rebote das pedras de .45 para .3.

**Engasgos** (relatados por Vinicius; investigados por um agente e conferidos):
- Causa principal: o Rapier compilava no instante do primeiro teco. Um teco de ensaio roda agora durante o carregamento. Pior quadro ao soltar, com CPU 4× mais lenta e desenho anulado, duas rodadas: 574 e 832 ms antes, 55 e 44 ms agora.
- O mundo da física era refeito a cada teco: agora é copiado (`restoreSnapshot`) com a cena parada (`prepare()`).
- Materiais compilavam no meio da partida: um quadro com tudo visível roda sob a tela de abertura (`warm()`).
- A resolução caía no meio do voo e não voltava: agora só muda entre jogadas, nos dois sentidos.
- A sombra da mão usa uma cópia com menos triângulos; o cascalho não faz sombra.

**Interpretações de Claude, a confirmar com Vinicius:** distância da linha, alturas do olho e da mão e alcance de pé são estimativas a partir de regras de torneio dos EUA e de medidas de crianças. Não encontrei medida oficial brasileira.

**Validação:** 28 testes de física e regras passaram. 9 de 9 no navegador. Custo por quadro em renderização por software, contra a etapa 4: 4% maior com a cena em movimento e 14% com ela parada. **Não testado em celular físico.**

**Próximo:** ajustar no aparelho com Vinicius; depois, convite por link e outros jeitos de tecar.

### 2026-12-23 — Claude — etapa 5, ajustes de regras e distância
**Decidido por Vinicius:**
1. A linha "ficava longe" do círculo (sem medida; 1,5 m é escolha de Claude, a confirmar no aparelho).
2. Acertar a jogadeira do rival só vale se ele tirou bolinha do círculo. Continua sendo o que ele tirou na rodada; sem nada a levar, a vez passa, com aviso na tela. **(substituída em 24/12: leva tudo o que ele ganhou na partida)**
3. Rival empurrado para dentro do círculo devolve o que ganhou na partida e volta para a linha. O roubo é contado antes: quem acertou fica com o que ele tirou na rodada, e o resto volta ao círculo. A barra de Mão Firme dele não muda. **(desde 24/12, quem bate e empurra fica com todas as ganhas)**
4. Tirar duas ou mais na mesma vez zera a Mão Firme do rival: mantido.

Estas respostas substituem as interpretações anotadas nas etapas 3 e 4.

**Feito:** `Outcome` ganhou `bare`, `sunk` e `sent`. Da linha à borda, 153 cm (eram 98): círculo em z=-185, linha em z=0. Força máxima de 8,5 para 9,5 m/s, Mão Firme até 6 m/s, alcance de pé até 240 cm. Olho agachado a 36 cm em pé e 28 cm deitado; deitado, o seletor de postura fica à esquerda.

**Balanço:** a simulação agora inclui o tremor. Da linha, com 70% de força, 48% dos tecos tiram algo (eram 71% a 98 cm); com 100%, 35%; Mão Firme, 51%, com 88 burquinhas contra 55 em 100 tecos; de pé, 38%. O primeiro teco ficou mais difícil, mas as partidas entre robôs não ficaram mais longas.

**Validação:** 30 testes de física e regras e 10 de navegador passaram. **Não testado em celular físico.**

### 2026-12-23 — Claude — etapa 6 (gesto do dedão e três pegadas), em andamento
As etapas 4 e 5 estão na `main` em `21f0e36`, com autorização de Vinicius.

**Decidido por Vinicius:** o dedo na tela é o dedão: segura a mão, arrasta para trás e solta como num teco de verdade, com uma mão, em pé ou deitado. São três jeitos de segurar, cada um com um efeito na bolinha. Mais força não pode ser mais fácil de matar.

**Gesto** (`gesture.ts`, `checks/street-gesture.test.ts`):
- Empurrar para a frente atira quando o dedo passa pela burquinha; tirar o dedo também atira. Voltar devagar reduz ou desiste. A força vem só do recuo, nunca da velocidade.
- O limite de velocidade do empurrão cresce com o recuo, para desistir de um recuo longo não atirar.
- O navegador não manda eventos com o dedo parado: a posição num instante é a do último evento anterior a ele. Ignorar isso fazia o teco sair com cerca de metade da força armada.
- Folga lateral em cone, porque o dedão anda em arco. Deitado, uma pega de cada lado. Um clique a cada quarto de força.

**Pegadas** (`EFFECT` e `Effect` em `round.ts`, `Shot.grip` no `log`):
- `reto`: rola e segue em frente. `volta`: escorrega e, ao bater em outra burquinha, recua. `esquerda`/`direita`: o caminho é um arco igual com qualquer força. O efeito acaba no primeiro choque.
- São efeitos ajustados para jogar, não física pura: só com a rotação real a `volta` não recuava. O recuo (`pull`) precisa vencer o raio do círculo; com 1,0 m/s a jogadeira ficava presa dentro e a pegada ganhava 3% das partidas.
- Na tela, a escolha é por jogador e fica guardada até trocar. Tocar de novo em Curva muda o lado. Teclado: 1, 2 e 3.

**Balanço** (robôs, erro de mira de 1,5°, ou 2 a 2,2° na curva, que é suposição de Claude):
- Cerca de 105 partidas por par, cada robô preso a uma pegada: volta × reto 48%, volta × curva 42%, curva × reto 37%. Margem de uns 10 pontos.
- Com uma burquinha tapando o alvo, a curva tira em 30 a 48% dos tecos; reto e volta, em 10 a 24%.
- Reto, 100 tecos por ponto: a 50 e a 100 cm da borda, o melhor é 50 a 60% de força, e força total rende menos. Da linha, de 50 a 100% de força o resultado fica entre 35 e 47%, sem tendência clara.

**Interpretações de Claude, a confirmar:** qual pegada das fotos dá qual efeito, os nomes Reto, Volta e Curva, e o lado da curva escolhido por toque.

**Dedão 3D** (`hand.ts`): osso novo na junta do meio e correção de volume calculada na construção. `pose(charge, release)` arma e estala o polegar; `pose(0, 0)` continua igual à mão aprovada. Montar a mão ficou 20 a 35% mais lento, cerca de meio segundo neste ambiente. No meio do estalo há uma prega de pele sob o polegar por poucos quadros.

**Correções depois de `8e23fe1`** (enviado com 2 testes de navegador falhando, por engano de Claude): em tela pequena deitada a pega esquerda cobria o botão Mão Firme, que foi para baixo do placar; e o medidor ficava no valor antigo quando o dedo voltava rápido e parava no meio (`Pull.rest`). Um teste novo confere que nenhum controle cobre outro em 568x320.

**Validação:** 68 testes de física, regras, gesto e mão; 13 de 13 no navegador, um deles repetido depois de corrigir o próprio teste, que saltava o dedo até a origem. No gesto novo isso é um empurrão.

**Mãos de Volta e Curva** (`hand.ts`, a partir das fotos de Vinicius, que não entram no repositório):
- `hand.prepare(grip, ms)` monta uma pegada em fatias; `hand.hold(grip)` pede a troca, que só acontece com a mão parada. `build()` em `main.ts` faz isso no menu, na passagem de vez e na mira, nunca durante a puxada ou o teco. Até ficar pronta aparece a mão anterior.
- Cada mão nova leva cerca de 1,6 s de cálculo neste ambiente. A pior fatia medida foi de 24 ms, e a primeira exibição custa 30 a 37 ms uma única vez.
- Volta e Curva são parecidas no tamanho do celular: diferem no indicador e na abertura dos dedos.
- `surface()` repete em fatias o `polygonize` de `sdf.ts`; vale unificar.

**Validação das três mãos:** 70 testes de física, regras, gesto e mão. No navegador, 12 de 13 na bateria completa; o 13º achou um nome repetido (`data-hold`) entre um marcador interno e os botões. Corrigido o nome, ele e outros dois passaram.

**A confirmar com Vinicius:** se o dedo do meio abre inteiro no estalo, como a mão aberta apoia no chão e se Curva muda o polegar conforme o lado.

**Não testado em celular físico.**

### 2026-12-23 — Claude — etapa 7 (mão mais real, chão e virada no fim)
A etapa 6 está na `main` em `ccc0ef8`: Vinicius testou no celular e autorizou.

**Pedido por Vinicius:** render da mão mais perto do real, com uma imagem-alvo que ele mandou (não entra no repositório); de pé, os dedos estavam em posições erradas; revisar relevo e textura do chão; partida mais competitiva no fim, no espírito do "bug dos 90" do FIFA.

**Decidido por Vinicius:** no fim, quem está perdendo ganha uma chance a mais, feita no código, sem ficar explícita na tela e nem sempre.

**Mão** (`hand.ts`, `sdf.ts`, `skin.ts`):
- As três pegadas usam o mesmo esqueleto e as mesmas medidas. Antes o `reto` só fazia sentido visto de uma câmera: o nó do indicador ficava a 11,5 cm do punho e o do mínimo a 5 cm.
- `hand.stance(t)` inclina a mão em torno da burquinha quando o jogador fica de pé; `gripCenter` não muda.
- A exigência antiga de manter `pose(0, 0)` idêntica à primeira mão aprovada acabou, porque ele pediu para mudar a mão.
- Pele com passagem luz/sombra avermelhada, dois brilhos quebrados por poros, terra e unhas. O atributo por vértice `detail` traz junta, polpa, palma e espessura.
- Os pontinhos claros no contorno vinham do brilho do sol calculado com a luz já "enrolada"; agora usa o n·l verdadeiro.
- Triângulos por pegada: de 101–105 mil para 121–122 mil. Na renderização por software, a pele custou cerca de 1% a mais no quadro, medida com a mão antiga; o quadro com as duas partes juntas não foi medido.

**Chão, visual** (`bake.ts`, `ground.ts`, `light.ts`, `scenery.ts`): grão sem repetição visível, manchas de sol suaves, giz que falha nas frestas, sombra de contato em pedras e folhas. Por software, o quadro ficou 16% a 37% mais leve que o anterior e as texturas ficam prontas em 1,2 s em vez de 3,1 s (medido sem a mão nova e sem as pedras novas). A cintilação caiu longe e subiu perto na câmera que segue a bolinha.

**Pedras, muda a física** (`field.ts`, em commit separado para poder voltar atrás):
- As 61 pedras baixas serviam de rampa; uma delas desviava até 46 cm no caminho da linha ao círculo e a força total voava por cima.
- Agora são 18 pedras de lados quase a prumo, nenhuma no leque da linha ao círculo. O resto é só desenho.
- Tirou da linha, a 30/50/70/85/100% de força (120 tecos): de 3/45/45/51/36 para 5/63/58/51/36. A força total não ficou mais fácil; a média, sim.
- A mão também sobe quando há pedra atrás.
- Salto alto ao pegar pedra de raspão continua raro, como antes.
- Teste novo: Mão Firme com força total saindo dos quatro lados do meio-fio. Em 38 saídas livres, passa em média 95% do trajeto dentro do círculo na altura das bolinhas (comum, 67%; pior saída, 44%). O teste antigo só via três saídas.

**Chance a mais no fim** (`AID` em `match.ts`, uma constante só; `on: false` desliga):
- O jogo não tem texto sobre isso; não escrever também o contrário ("sem ajuda", "100% justo").
- O fim começa quando restam até 3 burquinhas no círculo. Só quem está atrás nesse momento pode receber ajuda, e só enquanto continuar atrás. Quando a ajuda podia ir para os dois, quase não havia mais virada.
- Em 70% dos tecos dele, se a mira passou a até 3° de um alvo e o teco daria errado, ela sai com um desvio de até 1° que daria certo, quando existe um entre os três testados. Erro feio continua erro. O teco de quem está na frente nunca muda.
- O sorteio vem da semente e do número do teco. O desvio fica no `log` (`Shot.aid`): para refazer uma partida, usar `match.replay(shot)`.
- A conta é feita ao soltar, durante o estalo do dedão, com no máximo 450 passos de simulação. Com 900 a virada ficou igual dentro da margem e a pior espera ia de 45 para 70 ms nesta máquina; num celular fraco poderia parecer uma travada e entregar a ajuda.
- Medido com robôs e as pedras novas, aposta 3, margem de 95%: virada entre iguais de 33% para 42% (+8,9 ± 5,0, 90 partidas-base); robô bom (1,5°) contra fraco (3°), de 32% para 37% (+4,9 ± 6,5, 50). Duração igual dentro da margem. Há ajuda em 1 de cada 3 partidas.
- Medido antes, com as pedras antigas: o robô bom seguiu com cerca de 70% das vitórias e segurar o jogo de propósito não compensou. Isso, e as apostas 4 e todas, não foram repetidos com as pedras novas.

**`round.ts`:**
- O muro invisível do meio-fio passou de 95 cm para 595 cm. Com força total, um ressalto podia jogar a jogadeira por cima e ela sumia (35 em 11 mil tecos); agora, nenhuma em 6 mil. O teste usa 24 dos tecos que escapavam.
- `mapNewSoftBodies` do Rapier foi desligado: gastava cerca de um terço do tempo de cada teco e não muda o resultado (idêntico em 205 tecos).

**Ainda fraco:** antebraço sem tendões; Volta e Curva parecidas; sol menos laranja que o da imagem-alvo; falta cascalho miúdo solto.

**Validação:** 78 testes de física, regras, gesto e mão, e 13 de 13 no navegador, com tudo junto. Vinicius testou no celular e autorizou: está na `main` em `cb0a81b`.

**Ideia para depois, a decidir com Vinicius:** gerar as mãos uma vez na construção do projeto, e não no aparelho.

### 2026-12-24 — Claude — revisão do roubo de burquinhas
**Relato de Vinicius:** depois de levar as burquinhas do rival, ser acertado por ele não as devolve.

**Resultado:** a regra e a transferência estão certas (2.310 partidas de robôs, nenhuma violação de dono, total ou `haul`). Batida na vez seguinte devolvia. Se quem roubou já tinha jogado de novo sem tirar nada, não devolvia: era a regra "só o que tirou naquela rodada", e é a causa mais provável do relato.

**Defeito corrigido, só nos textos** (`main.ts`): o cartão dizia "não tirou nenhuma" depois de um roubo seguido de erro; a batida sem efeito dizia que o rival não tinha nada, com o placar mostrando ganhos; roubar e parar dentro escondia o roubo.

**Decidido por Vinicius em 24/12: opção C.** Acertar a jogadeira do rival leva **tudo** o que ele ganhou na partida, em qualquer momento, e quem acertou continua jogando. Se ele não ganhou nada, passa a vez. Isto **substitui** a regra "só o que ele tirou naquela rodada", citada nas etapas anteriores. O que ficou no saquinho sem apostar não é levado. Quem bate no rival e o empurra para dentro fica com as ganhas dele; a devolução ao círculo só acontece quando é outra burquinha que o empurra. Os textos "ganhou essas em outra rodada" e o campo `Outcome.safe` saíram.

Comparação que levou à escolha (robô que conhece a regra, aposta 3, 300 partidas cada; bom contra fraco é a fatia de vitórias do bom):

| Regra | Tecos por partida | Virada | Bom contra fraco |
|---|---|---|---|
| A: só a da rodada (antiga) | 25,8 | 38% | 76% |
| B: a roubada de você pode voltar a qualquer momento; a do círculo, só na rodada | 27,6 | 42% | 73% |
| C: leva tudo o que o rival ganhou | 32,1 | 47% | 67% |

**Visto e não alterado:** 11% dos tecos mirados na jogadeira rival passam por cima sem encostar, mais com força alta e de perto; burquinha empurrada que toca na jogadeira não conta e não dá aviso.

**Ajuda do fim (`AID`), desligada em 25/12 com o ok de Vinicius (`AID.on = false`):** quem está atrás quando restam 3 já vira 52% ± 7 das vezes **sem ajuda** (era 33% com a regra antiga) e 58% ± 7 com ela, entre robôs iguais, aposta 3, 60 partidas-base. No bom contra fraco, 42% ± 10 sem e 52% ± 10 com (40). A partida foi de cerca de 43 para 56 tecos com estes robôs, que caçam muito o rival. Ou seja, estar na frente no fim deixou de ser vantagem; por isso foi desligada. O código e os testes ficaram, para religar se ele pedir.

### 2026-12-24 — Claude — jogar com os amigos, em estudo
**Pedido de Vinicius:** cada um na sua casa, sala com link, 5 burquinhas mais a jogadeira para cada um; quem não está na vez só assiste às bolinhas, com nome em cima de cada uma; escolher a jogadeira; cada bolinha com perfil e nota geral, no estilo das cartinhas do FIFA; chat de voz. O pedido abre a restrição de "sem backend", só para isto e depois de ele escolher o caminho; nada foi contratado nem criado.

Quatro agentes estudaram e propuseram. Vinicius aprovou o plano em 25/12; ver a seção seguinte.

- **Sala e link:** mandar só o teco, cada aparelho refaz a jogada, e um retrato da partida confere e corrige a cada teco. Servidor sugerido: uma sala por link em Cloudflare Durable Objects, com o site na Vercel. Primeiro passo: trocar `Math.sin`, `atan2`, `hypot` e afins de `match`, `round` e `field` por contas próprias, porque Chromium e o motor do Safari diferem na última casa. Só quem joga chama `match.fire`; os outros usam `match.replay`. Só atirar depois do retrato do teco anterior.
- **Voz:** WebRTC direto, até 4 pessoas, com repasse (TURN) da Cloudflare. No iPhone o som do jogo fica abafado com o microfone aberto. Antes de abrir ao público, ver o ECA Digital. Defeito a corrigir: `sound.ts` só religa o áudio no estado `suspended`, e o iPhone também usa `interrupted`.
- **Quem assiste:** protótipo com nome só nas jogadeiras e placar para 6. Melhor com 3 ou 4 pessoas, pondo 2 das 5 burquinhas cada. Com 3 ou mais, a ajuda do fim (`AID`) falha: quase sempre ajuda o primeiro da lista.
- **Jogadeiras:** sete, todas com nota 80 e perfis diferentes, entre 46,8% e 51,9% de vitórias (± 2,3, aposta 3). Nota diferente fica injusta: 85 contra 70 ganhou 63% ± 6. A partida refeita passa a precisar também da escolha de cada um.
- **Alerta:** com a regra "leva tudo", quase toda partida entre robôs que caçam o líder termina com uma pessoa com tudo.

### 2026-12-25 — Claude — rumo ao jogo com os amigos
**Aprovado por Vinicius:** jogadeiras com cartinha, todas com nota 80; depois dois amigos por link na conta Cloudflare dele, plano grátis (se pedir cartão, parar e avisar); depois sala para 5 pessoas (são 5 primos), cada um com o seu saquinho, com a tela de quem assiste. Demorou 60 s, perde a vez; quem chega no meio só assiste; quem caiu e não voltou devolve o que ganhou ao círculo; em grupo, tirar duas zera a Mão Firme só de quem foi acertado. As 7 burquinhas por partida acabaram: ver "Saquinho, força e ordem", abaixo.
- **No máximo 5 partidas online ao mesmo tempo.**
- **Partida de até 10 minutos:** se o círculo não esvaziar, ganha quem tem mais. Já está no jogo.
- **Cartinhas logo no início**, depois do nick de cada um, com três supremas em fogo azul que se liberam com vitórias.
- **Não fazer:** botão de mandar a partida com erro; usar a Spawnite (o jogo só poderia ser publicado lá).

**Fila, para depois:** abrir o link e já cair na sala, sem conta. **Ainda não:** jogar com desconhecidos.

**Relógio** (`main.ts`): conta só com a partida em andamento; para no menu, no tira-início e com o jogo minimizado. No zero, o teco da vez é o último, e o que ficou no círculo não conta no placar e volta ao saquinho de quem pôs (`Match.close`, `Match.gain`). `?tempo=segundos` serve para testar.

**Começo do jogo e fluidez** (testado por ele no celular e levado à `main` em 25/12):
- A física sai do JavaScript para um arquivo `.wasm` próprio no build (`vite.config.ts`), e as três mãos são esculpidas num Web Worker (`sculptor.ts`, `boot.ts`), que descansa enquanto a bolinha rola. O menu não espera pelas mãos; o botão `#go` nasce desabilitado e só libera com física e mão prontas. **Nenhuma tela nova pode começar partida com `#go` desabilitado.** Com `?debug`, tudo chega antes do menu.
- Medido sem desenho, mediana de 3: menu de 7,5 para 2,0 s (CPU normal, 4G) e de 16,9 para 6,3 s (CPU 4x mais lenta); maior travada de 8,0 para 1,2 s. Com 6x, o botão Jogar piorou, de 22,6 para 30,8 s. Baixa 1,26 MB em vez de 1,56.
- Perder o contexto WebGL não apaga mais a partida; internet que falha mostra "Tentar de novo"; a resolução automática agora vale para os aparelhos mais lentos.
- **Mãos prontas no build** (aprovado por ele): `vite.config.ts` esculpe as três na malha de celular e grava `mao-*.bin` (0,92 MB cada, formato em `packed.ts`, já em gzip). A oficina (`sculptor.ts`) só baixa e abre; se o arquivo falhar, esculpe como antes. No computador a malha é mais fina e continua sendo esculpida na hora. O build leva uns 9 s. Medido sem desenho, uma abertura de cada, em 4G: o botão Jogar libera em 5,8 s em vez de 11,1 (CPU 4x mais lenta) e em 8,2 s em vez de 23,5 (6x). Na simulação, a freada da oficina não pode contar a espera do download.
- **Menu simples** (aprovado por ele): só o objetivo, a aposta e o botão "Ver regras".
- **Sem cache longo em `/assets`:** a regra do `vercel.json` valia também para respostas 404. Quem abrisse o jogo nos segundos de uma troca de versão podia guardar um "não encontrado" por um ano. O padrão da Vercel, que confere a cada visita, não tem esse risco.
- A Vercel pode barrar navegador automático no endereço público (desafio contra robôs). Para conferir uma publicação, compare os arquivos servidos com os do `dist` testado.
- Relatório, medições e capturas em `scratchpad/inicio/` da sessão.

**Doze técnicas de imagem** (ligadas em 25/12, todas, com o ok de Vinicius): oito já existiam no jogo (ruído, normal, rugosidade, oclusão, sombra suave, luz sob a pele, fresnel e reflexo no vidro). Chaves em `fx-keys.ts` e `fx.ts`, ligadas por padrão. Para comparar: `?fx=nada`, ou só algumas, `?fx=sol,caustica,poeira,nevoa`.
- `sol`: luz dourada, manchas mais nítidas e Khronos Neutral no lugar do ACES. `caustica`: a luz que atravessa o vidro pinta o chão. `poeira`: terra levantada no teco. `nevoa`: poeira dourada ao longe.
- Fora, com motivo: bloom de tela cheia, SSAO, poça com reflexo e neblina volumétrica (peso no celular ou não combinam com a cena).
- Custo só comparado sem placa de vídeo (até uns 9% com tudo, dentro do ruído); Vinicius testou no celular e não reclamou de travada. Para chegar mais perto da imagem-alvo faltam cascalho solto e detalhe na mão, não efeito.

**Nick e cartinha no início** (testado por ele no celular e levado à `main` em 25/12; gostou dos nomes e sentiu o peso da Acinho): aposta → nick e jogadeira do Jogador 1 → do Jogador 2 → partida. O nick é opcional, até 12 letras, e fica lembrado no aparelho (`teco.jogadores` no localStorage). "Repetir a última" vai direto; a revanche não pergunta de novo.
- Arquivos: `shooters.ts` (sete jogadeiras, todas nota 80, e o que cada atributo faz na física), `cards.ts` (tela de uma pessoa só, pronta para o online), `duo.ts` (dois no mesmo celular), `profile.ts`, `art.ts`, `frame.ts`, `cards.css`.
- `Match` recebe `kit`, a jogadeira de cada um: **para refazer uma partida é preciso semente + aposta + `kit` + `log`.**
- Os dois podem escolher a mesma; a do segundo sai na cor reserva e com aro claro no placar.
- Supremas Boitatá, Boca da Noite e Trovoada: liberam com 3, 7 e 15 vitórias do nick no aparelho (aprovado por Vinicius). São só mais bonitas: na física são iguais à Tradicional, e o teste confere. Amistoso não conta vitória.
- Fraco: nick comprido corta no placar; em 568x320 as regras rolam.

**Saquinho, força e ordem** (pedido por Vinicius em 25/12; testado por ele no celular e levado à `main` em 26/12):
- **Quem começa:** cada um joga da linha e fica onde parou. Ninguém tira nem mata nessa rodada; o que foi batido volta ao lugar. Joga primeiro quem parou mais perto da borda do círculo, e a vez segue essa ordem (`Match.turns`). Parou dentro: volta para a linha e joga por último. Vale para qualquer número de jogadores; testado com 5.
- **Força:** máximo de 8 m/s (era 9,5), com a curva da barra mais cheia no começo. **Precisão:** o tremor começa em 40% (era 75%) e cresce até ±8° com tudo (era ±2°). **Cansaço** (`TIRE` em `nerve.ts`): teco acima de 50% cansa a mão, que perde até 60% do alcance; teco fraco descansa. A mão cansada treme pelo esforço, não pela força que sai. A barra fecha no ponto que a mão alcança. A Mão Firme não sente nem causa cansaço; o peso dela baixou de 3 para 2,4 para não ficar forte demais perto do teco comum.
- Medido com robôs (erro de 1,5°, 20 partidas cada): quem joga a 55% ganha de quem joga sempre no máximo por 14 a 5; quem joga a 50% ganha de quem joga sempre a 75% por 13 a 6. Da linha, 100 primeiros tecos: 50% de força tira em 53, 70% em 49, 100% em 28.
- **Saquinho** (`purse.ts`, `teco.saquinhos` no localStorage): por nick e por aparelho. Começa com 5 e acumula. Quem zera ganha 5 no dia seguinte; quem tem alguma fica com o que tem. A aposta não passa do que tem quem tem menos, nem de 7 (`MOST`). O placar da partida mostra só o que se tirou nela. Sair no meio não muda saquinho.
- **Decisões minhas, a confirmar com ele:** com alguém zerado a partida é amistosa, sem mudar saquinho nem vitória; no fim do tempo, o que sobrou no círculo volta para quem pôs.
- **Dono:** `rua.html?dono` abre a página que põe e tira burquinhas de cada nick, só daquele aparelho e sem senha. O controle de verdade depende do servidor do online, que deve guardar saquinhos e vitórias.

### 2026-12-26 — Claude → Codex — online para 5, com menu, sala e chat
**Decisão de Vinicius:** a sala já nasce para 5 (não mais dois primeiro), com menu mínimo e chat livre na sala de espera, na Cloudflare dele. **Codex constrói; Claude só configura a publicação depois.**
- Pedido completo: `reference/online/PEDIDO.md`. Material de apoio na mesma pasta (contas exatas, estudos e o protótipo de quem assiste, que é antigo e serve só de referência).
- Codex trabalha em `codex/online`, criada a partir de `claude/laughing-tesla-c8n5ug`. Enquanto isso, Claude não mexe no código do jogo.
- Nada do online foi implementado ainda. O conector da Cloudflare ligado à sessão só lê os programas da conta, não publica; o caminho previsto é ligar o repositório pelo painel da Cloudflare.
- **Escolhas de Claude, a confirmar com Vinicius:** aposta padrão de 1 com 5 pessoas; saquinho do online separado do "mesmo celular"; o nick fica com o primeiro aparelho que o usar, com código para trocar de celular; 3 vezes perdidas seguidas tiram da partida.

### 2026-12-26 — Codex — online para cinco (branch `codex/online`, sem publicação)
- Base confirmada por git fetch: `claude/laughing-tesla-c8n5ug` no commit `50824e025e10a3e46616099d2fd4272f920a6300`. Segui `reference/online/PEDIDO.md`; nenhuma alteração na main.
- Etapas em commits separados: contas determinísticas de `exact.ts` (trigonometria, cubos e raiz de pedra, potência de carga equivalente); `Match.save/load` (inclusive sorteio, tiros em andamento por replay, fatos de vez/perda/tempo, resumo); lugares e placar para N; servidor independente; integração de menu, sala, espectador e replay.
- `server/wrangler.jsonc`: `teco-sala`, `workers_dev: true`, DOs SQLite `Sala/SALA` e `Portaria/PORTARIA`, `ORIGENS`, segredo `DONO`, URL de build `VITE_SALA_URL`. Sem dependência de servidor no site. Server lockfile pinado; não fiz login na Cloudflare, não publiquei Worker, não alterei conta/billing, Vercel ou suas variáveis. Sem chave real ou dado pessoal novo.
- A sala tem código e versão gerados/checados, espera, chat texto (últimas 50), até cinco lugares e sete espectadores, aposta limitada, prontidão condicionada à física e mão, turnos por relógio do servidor, reconexão e replay com retrato/consenso. A Portaria guarda saquinhos online, nicks por hash, transferência única, vitórias/supremas, cinco reservas paralelas e acerto idempotente. O dono usa cabeçalho e chave apenas em memória da aba. O modo Mesmo celular permanece separado. Não há voz nem matchmaking.
- Garantia de integridade: o servidor valida sequência, vez, parâmetros, forma do retrato e conservação de saldo; a física é executada nos aparelhos, não no Worker. Não tratar como anti-cheat à prova de clientes maliciosos. Se nenhum aparelho recupera uma jogada, libera reserva sem mudar saquinho; se reserva foi solta pelo dono ou expirada, não anuncia resultado pago nem repete acerto indefinidamente.
- Como rodar: Node 24, `npm ci --ignore-scripts` na raiz e em `server/`; `cd server && npm run dev`; `VITE_SALA_URL=http://127.0.0.1:8787 npm run dev` em outro terminal. README traz alternativa PowerShell, comandos completos de testes, variáveis e passos da publicação. Wrangler local na nuvem precisou de um ajuste temporário de rede em loopback devido a `uv_interface_addresses`; não faz parte do repositório.
- Verificação: `npm run build`, TypeScript site e servidor, `npm run test:geometry` com 104 testes sem falha, `npm audit` site e servidor sem vulnerabilidades conhecidas. Testes de servidor em SQLite local e Wrangler: 5 clientes WebSocket e jogadeiras distintas, chat HTML como texto pelo navegador, rejeição de teco fora da vez/repetido, consenso, reconexão, recuperação do teco após desconexão, saída até sobrar um, revanche, partida natural com o círculo vazio (9 tecos em uma execução, saldo final total 25), alarme real de 60 s disparando uma vez, confirmação da visualização antes do novo prazo, persistência de sala/chat/prazo/retrato/identidades/saquinhos após parar e reiniciar Wrangler, reserva de cinco e rejeição da sexta, chave incorreta, transferência de nick e acerto repetido sem duplicação. Também teste negativo de cancelamento após reserva inválida. Teste Playwright online em Chromium local com dois contextos (393×852 e 852×393) e três clientes de protocolo completou criar, entrar por código no link, chat, cinco no placar, teco, assistir, saída e revanche.
- Limitações: não testei celular físico, Safari/WebKit independente, latência de internet, hibernação automática efetiva em produção (apenas reinício local persistente), vencimento real dos 10 minutos completos ou limpeza de 24 h em tempo real. A instalação do Chromium padrão do Playwright retornou HTTP 403; foi utilizado Chromium 158 temporário obtido pelo npm, fora das dependências e do repo.
- Próxima etapa com Claude: ler este handoff e README, sincronizar apenas `codex/online`; Vinicius valida primeiro a experiência em celulares. Configurar Cloudflare no Free (parar se pedir cartão), segredo DONO no painel, ORIGENS e VITE_SALA_URL da prévia Vercel. Só integrar main após aprovação.
- Bateria final de navegador: **22/22 testes existentes** passaram em Chromium (primeiros 13 na execução completa, últimos 9 em execução paralela, sem alterar as asserções) e **1/1 online** passou novamente após os últimos ajustes de conexão. Servidor: 9/9 no conjunto integrado (inclui timeout real e reinício) e teste adicional de reserva inválida passou isoladamente (10 verificações distintas). Build final passou. Nenhum teste em aparelho físico.

### 2026-12-26 — Claude — revisão do online e correções (branch `claude/laughing-tesla-c8n5ug`, sem publicação)
- Partiu de `codex/online` (`afc7b4d`), lido inteiro e jogado com 5 (dois navegadores e três clientes) com 300 ms de ida e volta.
- **Câmera de quem joga:** nova fase `sent` (o teco foi para a sala e a burquinha espera na mão; sem resposta em 4 s, volta a mirar). `ownView()` decide entre a visão da mão e a de quem assiste; `shown` garante que `seen` só sai depois do resultado na tela.
- **Câmera de quem assiste:** `watch.ts` enquadra a jogadeira da vez e o círculo e desliza; `spectator.ts` empilha nomes que se encostam e fica atrás dos botões. Só desenho.
- **Tela em pé com 5:** vez e relógio na primeira linha, placar na segunda; cores dos lugares 3 a 5; três jogadeiras iguais ganham aparências diferentes (`outfits`).
- **Sala:** código fica no endereço (recarregar volta para a sala); nick e jogadeira são lembrados ao sair; sala inexistente avisa e para de tentar (`code: 'missing'`); quem criou volta ao comando se cair na espera; duas colunas com o celular deitado; ↻ no meio da partida pede confirmação; avisos dizem de quem foi a jogada.
- **Dono:** botão "Código" devolve um nick a quem trocou de celular ou perdeu a chave do navegador; só chave errada conta no limite, por aparelho; `DONO` com menos de 12 caracteres não abre.
- **Não testado:** celular físico, Safari, internet real, publicação na Cloudflare.
- **Publicação:** `server/` não importa nada de fora da pasta. A `main` ainda não tem `server/`; a Cloudflare usa a branch padrão no primeiro build, que falharia por isso. O endereço `VITE_SALA_URL` é público e pode ir em `.env.production` da branch.
- **Verificação:** build e tipos (site e servidor); física 104/104; servidor 12 verificações sem falha (vez de 60 s, partida inteira e reinício incluídos); navegador 22/22; online no navegador 1/1.
- **Decisão de Vinicius (26/12):** deixar pronto para jogar com os primos; Codex tem acesso à conta e publica. Roteiro: `reference/online/PUBLICAR.md` (branch `codex/publicar`). Ele inclui avançar a `main`, só com os testes pela internet passando.
- Com o online ligado, `?dono` cuida dos saquinhos da internet e `?dono=aparelho`, dos daquele celular. Os testes de navegador passam com `VITE_SALA_URL` preenchido ou vazio.

### 2026-12-26 — Codex — publicação autorizada (branch `codex/publicar`)
- Base: `ac9f3cbe5cb231257ae6e93d5557743644da7e36` da branch Claude, conforme `reference/online/PUBLICAR.md`. Main anterior: `52078cade8dfd5c7101c831d38ac384e7efb2249` (ancestral direto). Nenhuma mudança de regra, física ou visual.
- Worker `teco-sala` publicado na conta Cloudflare existente, com a configuração exata do Wrangler (DOs SQLite Sala/Portaria, ORIGENS, migração v1) via conector; bundle gerado por `wrangler deploy --dry-run`. Workers.dev habilitado somente nele. Não contratamos plano, não alteramos cobrança, nem tocamos outros Workers. `DONO` fica exclusivamente para Vinicius cadastrar no painel.
- Servidor: https://teco-sala.viniciusfarineli.workers.dev — GET `/saude` HTTP 200, `{"ok":true,"version":"sala-1"}`. `.env.production` contém somente o endereço público em `VITE_SALA_URL`.
- Node 24, npm ci sem scripts em raiz e servidor; os dois builds passaram (`dist` e `dist-online`). Playwright online contra o servidor público: 1/1 em 1,2 min, dois contextos Chromium (393x852 e 852x393) e três clientes WebSocket; sala por link, chat literal, cinco jogadores, teco, visão de quem joga/assiste, passagem de vez, resultado por saída e revanche. A primeira tentativa falhou pela rede do ambiente (certificado do proxy e DNS). Repetido com CA do proxy no perfil temporário Chromium e agente HTTPS nativo do Node configurado para o proxy; sem modificar código ou asserções.
- Regressão após o online: geometria/física/regras 104/104; Playwright geral com 3 workers 22/22 (o 1 opt-in online foi executado separadamente e passou). Sem teste em celular físico, Safari/iPhone ou partida natural inteira pela internet (esta última foi testada localmente no handoff anterior).
- Próximo passo: fast-forward da main sem force somente após todos os testes acima, confirmar deploy Vercel e o fluxo público em dois contextos isolados no endereço https://teco-bice.vercel.app/rua.html. Reverter se houver falha do site publicado.

### 2026-12-27 — Claude — domínio, voz (só plano) e trilha (no jogo)
- **Endereço oficial:** https://teco.fariv.com.br/rua.html. O da Vercel continua valendo. A linha de `ORIGENS` do commit `19e4acd` já está nesta branch: não publicar o servidor sem ela.
- **Quem joga:** cinco adultos, com Poco, Samsung e iPhone.
- **Voz:** RealtimeKit da Cloudflare, só áudio, opcional, microfone desligado ao entrar, sem gravação. Primeiro uma página de teste separada: `reference/online/VOZ.md`. Voz nunca pode travar a partida.
- **Trilha "Roda atrás do muro":** aprovada na versão mais longe, com o murmúrio do bar, "mas audível", e autorizada por Vinicius a entrar direto no jogo oficial.
  - `src/street/roda/`: `roda.ts` compõe, `sintese.ts` faz cordas e percussão, `bar.ts` faz o salão, a rua, o vento, a conversa sem palavra e os copos, `banda.ts` junta e `worker.ts` entrega blocos de 2,5 s. `src/street/music.ts` enfileira. Nenhum arquivo de áudio.
  - A semente é própria e muda a cada visita; nunca usa o sorteio da partida nem entra em `__TECO_VERSION__`.
  - Começa no primeiro toque, recua no teco e volta em uns 5 s, para em segundo plano. Botão próprio, guardado em `teco.musica`; o botão de som cala tudo.
  - Protótipo, medidas e estudo em `reference/trilha/`. Falta ouvir e medir bateria em celular real, inclusive iPhone.
- **Direitos da trilha:** composição por regras próprias, sem obra de referência. A lei brasileira não é clara sobre música feita com ajuda de IA: não prometer direitos garantidos.

### 2026-12-27 — Claude — segurança antes de abrir (branch `claude/laughing-tesla-c8n5ug`; ainda não publicado)
- **Contexto:** ninguém de fora jogou ainda. Vinicius quer o jogo grátis, com cosméticos pagos no futuro, "robusto sem canhão para matar pombo". Ele avisa quando puder divulgar.
- **Servidor:** só aceita `https://teco.fariv.com.br`; portas locais entram por `--var ORIGENS` (já em `npm run dev`). Limites contam a rede IPv6 inteira (/64). `FREIO` (Rate Limiting) antes da Portaria. Tetos por dia em `DAILY` (300 nicks, 30 por aparelho ou rede, 300 salas), que não afetam nick existente. Código de sala inventado não grava nada; sala vencida se apaga por completo; partidas acertadas somem depois de uma semana.
- **Registro:** `server/src/registro.ts`, só eventos técnicos. `divergencia` avisa quando os celulares discordam do resultado de um teco: sem trapaça, indica diferença de física entre aparelhos.
- **Site:** `guard` em `vite.config.ts` põe a Content-Security-Policy com a conta de cada script; atributo `onclick=` no HTML quebra o build de propósito. Cabeçalhos em `vercel.json`. O endereço antigo da Vercel e a raiz do domínio levam a `/rua.html` no oficial.
- **Consequência:** prévias da Vercel e `vite preview` não entram mais no online de verdade; testar com o servidor local.
- **Não resolvido:** o limite de 100 mil pedidos por dia do plano grátis vale para a conta toda, e pedido recusado também conta. Firewall na frente exigiria DNS na Cloudflare; hoje está na Vercel.
- **Antes de vender qualquer coisa:** conta com login de verdade; item comprado registrado no servidor; física conferida no servidor (com dois jogadores, em desacordo vale o retrato de quem atirou). Cosmético só muda a aparência, com preço fixo e à vista: sem caixa surpresa. Burquinha não se compra nem vira dinheiro. Consultar advogado, inclusive sobre menores, voz e chat.
- **Voz:** aprovada para o jogo depois do teste com Xiaomi e iPhone 13. Contrato e divisão em `reference/online/VOZ-JOGO.md`.
- **Testado em 27/12:** servidor 13/13 e mais os 5 com Wrangler local (cinco clientes, vez vencida, partida inteira, reinício, sala inexistente); navegador 24/24 com a guarda ligada; online com servidor local 1/1. **Falta:** abrir em iPhone e Android com a guarda ligada, e ver cabeçalhos e redirecionamentos no ar (só existem depois da publicação na Vercel).
- **Ordem de publicação:** primeiro o servidor (`teco-sala`, pelo Codex, a partir desta branch); depois o site na `main`, com novo OK de Vinicius.
- **Servidor no ar (27/12):** Codex publicou `528ad9b` no `teco-sala`. Claude conferiu: código publicado idêntico ao build local, oficial 204, localhost, prévia e domínio antigo 403. O segredo `DONO` ainda não existe, então o painel do dono não abre. O site com a guarda **ainda não** está na `main`.
- **Voz (`codex/voz`, `ba4202a`):** revisada por Claude, 11/11 refeitos aqui; RealtimeKit real não testado. Um ajuste antes de publicar está em `VOZ-JOGO.md`, "Revisão".
- **Site no ar (27/12):** com o OK de Vinicius, `7872c3d` foi para a `main`. Conferido em `teco.fariv.com.br`: cabeçalhos, guarda, redirecionamento do domínio antigo (mantém `?sala=`), carga completa e resposta do `teco-sala`, inclusive a partir de outra rede.
- **Atenção ao testar no ar:** muitas aberturas seguidas de navegador automático fazem a Vercel responder 403 com `x-vercel-mitigated: challenge` em arquivos soltos, e o jogo mostra "A internet falhou no meio do caminho". Não é a guarda. Fazer poucas aberturas. Se um jogador relatar essa tela, olhar o Firewall da Vercel.
- **Falta:** iPhone e Xiaomi com esta versão, local e online.

### 2026-12-28 — Claude — voz dentro do jogo (branch `claude/laughing-tesla-c8n5ug`; ainda não publicado)
- **Vinicius testou o site com a guarda no iPhone e no Xiaomi:** funciona. A música não voltou depois de travar a tela.
- **Voz:** botões, servidor e guarda prontos; detalhes, testes e ordem de publicação em `reference/online/VOZ-JOGO.md`, "No jogo". A pasta `voz/` (`f012d36`, do Codex) foi juntada sem mudança.
- **Música:** não foi possível repetir o defeito aqui, então a causa no celular não está confirmada. Três reforços: sem resposta por 15 s, outro worker assume; cada toque confere se a música ficou para trás; se o som diz que está ligado mas o relógio dele não anda, desliga e liga. Conferir no celular.
- **Testado:** servidor 22/22 (inclui os longos, com `teco-sala` e `teco-voz` juntos no Wrangler local), `voz/` 12/12, navegador 29/29, online com servidor local 1/1, regras e física 107/107. **Falta:** RealtimeKit real e celulares de verdade, depois da publicação.
- **Servidores no ar (28/12):** Codex publicou `teco-voz` e o `teco-sala` com voz, a partir de `41cd687`. Claude conferiu: os dois idênticos ao build local, oficial 204, localhost e domínio antigo 403, `teco-voz` e o piloto sem página pública. Segundo o Codex, passes reais do RealtimeKit funcionaram.
- **Site com voz:** Vinicius autorizou levar esta branch para a `main` em 28/12. Falta ouvir áudio de verdade no jogo entre dois celulares.

### 2027-01-01 — Claude — quatro correções e três efeitos (publicado)
Pedido de Vinicius: "pode fazer as quatro correções e depois os três efeitos". Depois de testar no celular, autorizou a `main`: `42de740` no ar em 01/01. Codex publicou o `teco-sala` a partir do mesmo commit (versão `db99aeca`, anterior `025f3a16`), sem tocar no `teco-voz`.
- **Microfone** (`voz.ts`): sair da tela enquanto o microfone ainda abria deixava ele aberto. Agora quem termina de abrir confere se a pessoa saiu e desliga; se não conseguir desligar, a chamada cai.
- **Duas abas** (`online.ts`): a mesma sala em duas abas ficava uma derrubando a outra. Agora vale a última, e a outra mostra "Jogo aberto em outro lugar" com "Jogar aqui". Funciona com o servidor que já está no ar.
- **Conexão insistente** (`server/src/sala.ts`): o limite de ritmo vem antes de ler a mensagem. Cada recusa soma um ponto, que some em 5 s; com 30 pontos o servidor desliga (código 1008) e anota `conexao-cortada`, sem nick nem sala.
- **Revanche** (`server/src/sala.ts`): só o dono, e só depois do fim. Estas duas dependem de o Codex publicar o `teco-sala`.
- **Efeitos** (`fx-keys.ts`), só imagem, com chave própria: `cor` (sombra mais fria, terra menos laranja, folha e vidro com mais cor), `rastro` (fita com a cor da bolinha acima de 90 cm/s, `Trail` em `fx.ts`), `fachos` (seis fachos de sol atrás do meio-fio, numa só chamada de desenho, `sunShafts`). Para comparar: `?fx=sol,caustica,poeira,nevoa` é a imagem de antes.
- O rastro é uma fita separada; a bolinha em si não é esticada, porque o vidro é traçado como esfera e deformaria.
- Os fachos usam uma mistura que não estoura o céu (soma simples deixava tudo branco). Aparecem com o celular em pé; deitado e agachado o fundo quase não entra na tela.
- **Testado:** servidor 26/26 (com os longos), `voz/` 12/12, regras e física 109/109, navegador 31/31, online com servidor local 2/2 (inclui duas abas reais). O teste da música olhava o volume antes de a bolinha sair; agora anota o menor volume. Custo dos efeitos sem placa de vídeo: menos de 1% por quadro.
- **Não medido:** peso em celular real. Se travar, desligar primeiro `fachos`.
- Ordem para publicar, só com o ok de Vinicius: voz → servidor → site.
- **Em estudo, sem código:** skins para a mão (agente) e a música do mapa de favela do CS que Vinicius lembra (agente). Música de terceiros só com autorização.
- **Estudos entregues:** a música é o "Rap dos Terceiro" do cs_rio; não usar (autoria desconhecida e letra de facção). Proposta: funk original por código, ao longe. Mão: palma para cima, pulso fora da tela deitado e mão dos outros invisível no online; ordem sugerida é tom de pele (grátis), terra/manga/giz, unha, guache. Esperando respostas de Vinicius.

### 2027-01-02 — Claude — rua com coisas e batida mais gostosa (branch `claude/laughing-tesla-c8n5ug`; ainda não publicado)
Pedido de Vinicius: "pode fazer a ambientação e a batida deixe mais gostoso". Nada foi para a `main`.
- **Rua** (chave `rua`, `props.ts`): cachorro caramelo dormindo, carrinho de rolimã, bola, chinelos, tampinhas, caixote de mangas e pipa presa na mangueira; do outro lado, caixote, banquinho, bola e chinelos. Tudo por código, fora do meio-fio (há teste) e sem física. Uma malha por lado, cor por vértice; as sombras entram em `contacts()` por `SHADES`. Amarelinha de giz foi tentada e tirada: do ângulo de quem joga não se vê.
- **Batida** (chave `batida`, `Spark`, `punch` e `spring` em `fx.ts`): clarão e cacos de luz com a cor dos dois vidros, anel dourado na que sai do círculo, freada de 2 a 4 quadros no choque forte (no máximo uma a cada 450 ms), balanço leve da câmera e da mão. Quem pede menos movimento no aparelho não tem freada nem balanço. Som da batida forte com mais corpo, tom variando um pouco, e vibração conforme a força no Android.
- O lugar da batida é calculado na tela a partir das posições, para **não mexer em `round.ts`**: a versão da sala não muda e a simulação anda nos mesmos passos.
- Comparar com a imagem anterior: `?fx=sol,caustica,poeira,nevoa,cor,rastro,fachos`. Custo sem placa de vídeo: nenhuma diferença medida; peso em celular real não medido.
- **Testado:** navegador 31/31, regras e física 113/113, online com servidor local 2/2.
- **Aviso falso de internet na prévia:** a Vercel injeta a barra de comentários (`vercel.live`) nas prévias, a CSP bloqueia e `rua.html` mostrava "A internet falhou". Agora só conta arquivo da mesma origem; há teste. Vinicius pediu PR para testar pela prévia.
- **Revisão do Codex no PR #2 (procedente, corrigida):** o lugar da faísca era procurado no fim do quadro, depois de todos os passos da física; em celular lento o par já estava longe. Agora `main.ts` guarda as posições no passo do choque, sem mexer em `round.ts`. Teste com a física real: 24/24 certos; 50 ms depois, 22 errariam.
- **Na lista:** skins da mão, mão visível no online e conquistas.

### 2027-01-02 — Claude — funk, marca na terra e poeira no sol (mesma branch, PR #2; **não juntar na `main`**)
Vinicius: "Detalhes pequenos: marca da bolinha na terra e poeira boiando… pode fazer no funk, trocar essa música… mesma batida do CS… só que sem letra… já deram ok… não faça merge na principal ainda. Eu quero fazer com tudo já".
- **Funk no lugar da roda de samba** (`src/street/baile/`): bateria eletrônica, atabaque, grave e tema, tudo sintetizado, 126 a 133 bpm, sem voz. É a levada do gênero, **não** a gravação nem cópia nota a nota do "Rap dos Terceiro": nenhum agente ouviu a faixa, e o projeto não importa áudio. Vinicius disse que tem autorização; o documento não está no repositório. `music.ts` (fila, botão, recuo no teco) não mudou. Murmúrio de gente mantido. A roda antiga está no histórico do Git e em `reference/trilha/`.
- Medidas: 60 ms para cada 2,5 s de música; perto de -24 dB na saída do worker, com mais médio para o alto-falante do celular. Falta ouvir em aparelho real.
- **Marca na terra** (chave `marca`, `marks.ts`): sulco raso no rastro e covinha na queda, 1.200 trechos que dão a volta; limpa em partida nova. Lê as posições da tela; não mexe na física.
- **Poeira no sol** (chave `boia`): pontinhos nos fachos e nas manchas de luz. Com a tela parada, redesenha a uns 15 quadros por segundo só nos 25 s depois do último movimento, e desiste no aparelho que não dá conta (`Breath`). Não mexe para quem pede menos movimento.
- **Testado:** navegador 32/32 (2 pulados de costume), regras, física e som 119/119, online com servidor local 2/2. Custo por quadro sem placa de vídeo: nenhuma diferença medida. **Falta:** som, peso e bateria em celular real.

### 2027-01-02 — Claude — poeira de verdade e menos engasgo (mesma branch, PR #2; **não juntar na `main`**)

Vinicius: "a poeira parece mais vagalume ou algo espectral… deu umas engasgadas jogando no mesmo celular… Tenta otimizar sem perder". Troca o que a entrada anterior diz sobre a chave `boia`.

- **Poeira:** sem piscar e sem ponto brilhante. O facho ganhou um véu de pó que anda devagar (`air` em `light.ts`, `sunShafts`) e 420 grãos miúdos, só dentro dele (`Motes`). Ela se move quando a cena já ia ser desenhada; **não há mais redesenho com a tela parada** (`Breath` saiu).
- **Batida:** a parada de 22 a 60 ms parecia engasgo. Virou câmera lenta de 0,15 s que nunca para, e não acontece em aparelho abaixo de uns 33 quadros por segundo.
- **Resolução automática** (`adapt`): olha o quadro que 3 em cada 4 alcançam, e não mais a mediana, e não volta ao degrau que já engasgou.
- **Cena mais leve, mesma imagem:** chão e folhagem em pedaços que a câmera pula, peças fixas do mesmo material numa malha só (`join`; `rest` guarda a posição original para a textura), posições fixas calculadas uma vez e molde da sombra da mão fora da imagem. Mirando, 448 mil triângulos viraram 401 mil; no voo, 298 mil viraram 260 mil; chamadas de desenho, de 57 para 67 e de 45 para 51. Comparação em quatro ângulos com a versão anterior: diferença média 0,0.
- **Sombra** só é refeita no voo enquanto a mão aparece. **Música:** a banda não compõe com a bolinha andando, a não ser que restem menos de 2 s na fila (`rest` em `music.ts`).
- **Testado:** navegador 32/32 (2 pulados de costume), regras, física e som 119/119, online com servidor local 2/2.
- Ferramentas de medida ficaram fora do repositório. **Falta:** celular real; aqui não há placa de vídeo.

### 2027-01-02 — Claude — a batida que Vinicius mandou e conquistas online (mesma branch, PR #2; **não juntar na `main`**)

Vinicius mandou o áudio "batida-sem-voz-a-partir-3s" e disse: "Essa música mais baixinho"; conquistas só com vitória online: "sim"; "Sua mão" e mão visível na sala: "guarde mais pra frente".

- **Música:** `src/street/musica.mp3` (300 KB) substitui o funk feito por código (`baile/`, que fica no histórico do Git). `reference/trilha/prepara.ts` corta uma volta de 37,17 s sem emenda a partir dos 3,5 s, passa pela rua (`rua.ts`, mesmo efeito de longe) e põe o murmúrio. O áudio original não está no repositório. Volume: `VOLUME` em `music.ts`; está uns 6 dB abaixo do funk anterior.
- **Tocador** (`music.ts`): baixa só depois do primeiro toque, tenta de novo se a internet falhar e dá voltas sozinho. Não há mais compositor trabalhando durante o jogo.
- **Direitos:** Vinicius diz que tem a autorização; não há documento no repositório. **Guardar por escrito antes de vender qualquer coisa no jogo.** O repositório é público, então o arquivo fica visível para todos.
- **Conquistas:** o servidor já contava só vitória online. Agora o fim da partida online avisa a suprema liberada e quantas vitórias faltam para a próxima (`conquest` em `profile.ts`). Sem mudança no servidor. No "Mesmo celular", as supremas continuam liberando com as vitórias do aparelho, até Vinicius dizer o contrário.
- **Guardado para depois:** "Sua mão" e mão dos outros na sala de espera.
- **Testado:** navegador 32/32 (2 pulados de costume), regras e física 116/116, online com servidor local 2/2. **Falta:** ouvir em celular real.

### 2027-01-02 — Claude — tudo junto no site oficial

Vinicius testou a prévia e autorizou: "Show aprovado / Pode levar pro oficial". O PR #2 inteiro (rua, batida, marca na terra, poeira, otimização, música e conquistas online) foi para a `main`; os avisos "não juntar na `main`" acima ficam vencidos. Autorização usada: o próximo envio precisa de outra. Servidor, voz, regras e versão da sala não mudaram, então `teco-sala` e `teco-voz` não precisam de nova publicação. As supremas seguem liberando também no "Mesmo celular". Para voltar atrás: `42de740`.

### 2027-01-02 — Claude — ícone na tela inicial e tela cheia (branch `claude/laughing-tesla-c8n5ug`; **ainda não publicado**)

Vinicius perguntou quanto custa um app pelo Expo (sem loja: R$ 0; Google US$ 25 uma vez; Apple US$ 99 por ano) e escolheu começar de graça pelo ícone. Entre sete opções, fechou na de três bolinhas.

- `public/app.webmanifest` e `public/icone-*.png`; etiquetas em `rua.html`. Abre em `/rua.html`, tela cheia. `icone-recorte-512.png` tem mais margem, para o Android que corta em círculo.
- O ícone é a própria cena do jogo: bolinhas transparente, laranja e vermelha em triângulo perto de x 25, z -180, no sol e com o risco do círculo atrás, renderizadas em 1024 px pelo `?debug`. Nada veio de fora.
- **iPhone:** o jogo aberto pelo ícone guarda os dados separado do Safari. Quem já tem nick usa "Gerar código para outro celular" uma vez. Aberto pelo ícone, o jogo não lembra o endereço da sala: entra-se pelo código.
- Sem modo offline.
- **Ideias conversadas, só para pensar:** empréstimo de 1 a 3 bolinhas na sala para quem zerou, devolvendo o que der e sem dívida; rank por bolinhas ganhas jogando, com temporada mensal. As duas mexem no servidor. A chave `DONO` ainda não consta como criada.
