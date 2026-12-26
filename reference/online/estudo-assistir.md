# Jogar com a turma: o que vê quem assiste, telas da sala e regras de 3 a 6

Base: `c0fa99e`. Nada foi commitado. Folha para mostrar: `folha.png`.

## Protótipo (sem rede)
- `rua.html?assistir=6` só assiste a robôs. `rua.html?turma=4` joga com o dedo e assiste à vez dos outros 3 (robôs). `&aposta=1..5`. `&nomes=todas` é a comparação.
- `assistir.patch`: tela de quem assiste, nomes, placar para 6, sacola de 5 configurável. `regra-leva-tudo.patch`: a regra nova, mínima, só para simular. Aplicar nessa ordem. Se a regra já tiver entrado por outro caminho, usar só o primeiro.
- Arquivos novos: `src/street/watch.ts` (câmera e andamento), `names.ts` (etiquetas), `robot.ts` (só demonstração). Em rede, `watch.plan` recebe o ângulo e a força que hoje vêm do robô.
- Quem assiste: sem mão nem controles. A câmera fica do mesmo lado da rua e enquadra a jogadeira da vez e o círculo. Em pé, o teco corre de baixo para cima; deitado, é visto de lado. O teco só sai depois que a câmera chega.
- Nomes: tamanho fixo, cor da pessoa, fio até a bolinha quando precisam se afastar, sem receber toque. Quem está na vez fica maior e pintado. Durante a puxada eles clareiam.
- Placar: total e, em dourado, quanto a pessoa perde se baterem na jogadeira dela.
- Recomendação: nome só na jogadeira. A burquinha ganha sai do chão, então não há onde pôr nome; um "+1" na cor de quem tirou resolve. Em todas as burquinhas, com 3 de cada um e 6 pessoas, vira bagunça (`img/nomes-em-todas.png`).
- `MAX_MARBLES` era 16. A partir de 3 pessoas com todas no círculo a tela quebraria; passou para 36.

### Medido
- Chromium com desenho por software, 393x852, 852x393 e 568x320, seis jogadores, em duas arrumações montadas: nenhum nome sobre a mão, sobre os controles nem recebendo toque. Uma partida de turma foi jogada com toque simulado, com a vez indo e voltando 4 vezes.
- Quadro com 30 bolinhas no chão contra 16: 515 contra 460 ms, cerca de 12% (só a luz do chão; máquina ocupada; não vale como tempo de celular).
- Não medi se `MAX_MARBLES` 36 muda algo no jogo normal de dois.
- Não testado em celular físico.

## Simulação
Robôs com a regra "leva tudo", sacola de 5, erro de mira de 1,8° e ajuda desligada. 60 partidas por linha com aposta até 2 (40 em 6 com aposta 2 e em 3 com aposta 1), 40 com aposta 3, 20 com todas. Limite de 300 tecos. O robô mira de propósito em quem tem mais a perder, se compensar.

| Jogam | Aposta | Tecos: mediana (10% a 90%) | Acabou | Espera em tecos: mediana / 90% / pior | Quem começou ganhou (justo) | Último na metade ainda ganha (justo) | Nada ganho no fim |
|---|---|---|---|---|---|---|---|
| 2 | 2 | 15 (8 a 33) | 100% | 1 / 2 / 4 | 46% (50) | 44% (50) | 30% |
| 2 | 3 | 24 (13 a 37) | 100% | 1 / 3 / 6 | 55% (50) | 50% (50) | 36% |
| 2 | 5 | 39 (15 a 79) | 100% | 1 / 3 / 6 | 35% (50) | 47% (50) | 45% |
| 3 | 1 | 12 (9 a 22) | 100% | 2 / 4 / 5 | 31% (33) | 25% (33) | 48% |
| 3 | 2 | 26 (13 a 43) | 100% | 3 / 5 / 8 | 32% (33) | 33% (33) | 54% |
| 3 | 3 | 37 (14 a 68) | 100% | 3 / 5 / 9 | 35% (33) | 29% (33) | 60% |
| 3 | 5 | 70 (36 a 171) | 100% | 3 / 5 / 9 | 25% (33) | 47% (33) | 65% |
| 4 | 1 | 16 (10 a 34) | 100% | 4 / 6 / 9 | 26% (25) | 21% (25) | 59% |
| 4 | 2 | 41 (20 a 71) | 100% | 4 / 7 / 11 | 19% (25) | 31% (25) | 67% |
| 4 | 3 | 60 (30 a 146) | 100% | 4 / 7 / 14 | 18% (25) | 22% (25) | 71% |
| 4 | 5 | 174 (77 a 300+) | 85% | 5 / 8 / 17 | 35% (25) | 26% (25) | 75% |
| 5 | 1 | 23 (15 a 44) | 100% | 6 / 8 / 12 | 29% (20) | 18% (20) | 68% |
| 5 | 2 | 58 (29 a 131) | 100% | 6 / 9 / 17 | 13% (20) | 19% (20) | 78% |
| 5 | 3 | 87 (38 a 201) | 100% | 6 / 9 / 18 | 23% (20) | 20% (20) | 78% |
| 5 | 5 | 272 (114 a 300+) | 55% | 6 / 10 / 17 | 45% (20) | 18% (20) | 77% |
| 6 | 1 | 32 (18 a 57) | 100% | 7 / 10 / 14 | 17% (17) | 14% (17) | 73% |
| 6 | 2 | 67 (35 a 176) | 100% | 8 / 11 / 21 | 8% (17) | 16% (17) | 80% |
| 6 | 3 | 142 (75 a 300+) | 88% | 8 / 12 / 20 | 17% (17) | 18% (17) | 82% |
| 6 | 5 | passou de 300 | 45% | 8 / 13 / 25 | 11% (17) | 18% (17) | 82% |

As porcentagens de vitória têm margem de uns 10 a 13 pontos com 60 partidas, e mais de 20 com 20. Não há vantagem clara de começar nem prejuízo claro de estar em último. "Espera" conta os tecos dos outros entre duas vezes suas.

**Tempo (estimado):** 1,4 s de bolinha rolando por teco é medido. 12 s por teco no total é suposição minha (8 s para pensar e mirar, o resto de animação e troca). Com gente rápida, 8 s; devagar, 16 s.

- **Quem está na frente fica marcado.** Entre 80 e 95% dos roubos atingem quem lidera, em parte porque o robô procura isso. Com 4 jogadores e aposta 2, quem lidera na metade ganha 12% das vezes, menos que na sorte (25%). Com robôs que erram mais (3°), 38%.
- **O vencedor leva quase tudo:** em média 85 a 100% do que estava em jogo. Em 4 com aposta 2, dois em cada três jogadores acabam sem nada ganho, e em 86% das partidas houve roubo na reta final (últimas duas voltas de tecos).
- **O que alonga não é a punição de parar dentro.** Devolver só as da vez deu a mesma duração (41 contra 41 tecos em 4/2). O que alonga é a aposta, junto com roubo e devolução.
- **Bater em duas jogadeiras no mesmo teco:** raro, 12 em 2.358 tecos (4/2) e 41 em 5.967 (6/3). O código leva o que as duas tiverem; se só uma tiver algo, leva dela e continua jogando.
- **Jogadeiras no caminho:** 1 a 3% dos tecos têm outra jogadeira na frente do alvo; bater nela sem querer, até 5%. A mão sobe por algum obstáculo em 20 a 30% dos tecos, com 2 ou com 6.
- **Cabem todas:** 400 sorteios de 30 burquinhas, sem sobreposição, no máximo 3,7 ms.
- **Habilidade ainda conta:** um robô bom (1,2°) contra três medianos (2,4°) ganhou 49% (justo: 25%).
- **Parar em 8 voltas** (proposta, calculada sobre as mesmas partidas): em 4/2 cortaria 22%, e 8% dessas empatariam. Em 5/2, 35% e 14%. Em 6/2, 40%.

### Ajuda escondida com 3 ou mais
- Ela escolhe uma pessoa: quem tem menos quando restam até 3 no círculo. No empate, pega o primeiro da lista. Com a regra nova o último lugar quase sempre está empatado: 38 de 40 partidas com 4 jogadores, 40 de 40 com 6. Escolhidos, por lugar na sala: 28, 10, 2, 0 (4 jogadores) e 29, 8, 3, 0, 0, 0 (6). **Ou seja, ajuda quase sempre quem criou a sala.**
- Com 6 e aposta 1 ela apareceu em 12% das partidas; com 4 e aposta 2, em 40%.
- O efeito não ficou claro: robô bom de 49% para 32%, 60 partidas de cada, dentro da margem.
- Sugestão: desligar com 3 ou mais. O "leva tudo" já traz a virada, sem esconder nada. Para manter, sortear entre os empatados.

### Mão Firme com 3 ou mais
- Continua rara: 2 a 3% dos tecos. Mas tirar duas na mesma vez zera a barra de todos: 67 vezes em 40 partidas com 4, contra 20 em 40 com 2.
- Sugestão: zerar só a de quem foi acertado, ou não zerar ninguém em grupo.

## Recomendações
| Jogam | Cada um põe | Partida (estimada) | Espera (estimada) |
|---|---|---|---|
| 2 | 3 | 5 min | 10 s, às vezes 35 s |
| 3 | 2 | 5 min | 35 s, às vezes 1 min |
| 4 | 2 | 8 min | 50 s, às vezes 1 min 25 s |
| 5 | 1 | 5 min | 1 min 10 s, às vezes 1 min 35 s |
| 6 | 1 | 6 min | 1 min 25 s, às vezes 2 min |

Melhor com 3 ou 4. Limite de 6, com aviso de que demora. Esconder "todas" a partir de 4.

Para quem espera, em ordem de custo: reações de um toque; palpite antes do teco ("tira ou erra?"), que só conta acertos; repetição do melhor teco no fim; relógio de 20 a 30 s por vez.

## Ainda ruim
- Deitado, com alguém jogando da linha, o círculo fica pequeno e longe.
- Deitado, na hora de jogar da linha, com cinco jogadeiras rivais enfileiradas ao longe, duas ou três etiquetas ainda se encostam. A seta de virar pode ficar por cima de uma jogadeira rival (com o nome dela já fora de baixo).
- Quando a vez muda de um lado para o outro do círculo, a câmera gira bastante; ver no celular se incomoda.
- Só um lado aparece: não dá para ver a mira de quem joga. Mostrar isso depende da rede.
- As telas da sala são desenho; só "Sua vez" (som, vibração, nome da aba e câmera) funciona no protótipo. O navegador não vibra no iPhone, e aviso com o celular bloqueado precisa de permissão.
- As cartinhas e a lista de jogadeiras são de outro agente; aqui há só o lugar delas.
- Robô não é gente: não conversa, não perdoa amigo, não persegue ninguém.

## Decisões do dono
1. Limite: 4 ou 6 pessoas?
2. Aposta com 5 e 6: aceita 1 de cada um?
3. Partida em grupo acaba só com o círculo vazio, ou também depois de 8 voltas?
4. Desligar a ajuda escondida com 3 ou mais?
5. Mão Firme em grupo: tirar duas zera a de todos, só a de quem foi acertado, ou de ninguém?
6. Quem caiu: esperar quanto, e o que tinha ganhado volta ao círculo ou fica com ele?
7. Duas pessoas podem escolher a mesma jogadeira? Sugestão: podem, porque a cor do nome é da pessoa.

## Validação
- `npx tsc --noEmit`: sem erros.
- `checks/street-*.test.ts`: 74 passaram e 3 falharam. Os 3 descrevem a regra antiga de roubo ("só o da rodada") e precisam mudar junto com ela.
- Navegador (`tests/rua.spec.ts`, jogo normal de dois): com os dois patches, 8 de 10; os 2 que falham descrevem a regra antiga de roubo. Só com `assistir.patch`, esses 2 passam, e os 16 testes de `street-match` também.

Para repetir: `sim/grupo.ts` (partidas), `sim/soma.mjs` (tabelas), `sim/extra.ts` (ajuda, Mão Firme, espaço), `lib.cjs` e `final.cjs` (imagens). Tabela completa em `tabela.txt`.
