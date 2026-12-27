# Roda atrás do muro — estudo para a V1 da trilha do Teco

27/12/2026. Nada foi mudado no jogo. Protótipo, amostras e medidas estão nesta pasta.

Como ler: **[medido]** foi medido aqui, neste computador; **[documentado]** tem fonte no fim; **[suposto]** é escolha ou estimativa minha. Eu não ouço: gosto, "cara de roda" e balanço quem julga é o dono.

## 1. Recomendação única

Fazer a V1 com **a música inteira composta e sintetizada num worker próprio, em blocos de 4 s já com o muro aplicado**, e tocá-la no jogo com um caminho mínimo: `fonte → filtro → ganho → mestre`. O recuo do teco é só mexer nesse ganho e nesse filtro.

Por quê:
- O fio de áudio do celular quase não trabalha. Quem calcula é o worker, com folga e fora do quadro 3D.
- O motor real de cordas precisa de atraso menor que o WebAudio permite em laço de nós (seção 6). No worker isso não existe.
- Dez minutos de música custaram **4,2 s de cálculo** no Node e **4,7 s num Worker do Chromium** daqui [medido]. Supondo um celular de 3 a 5 vezes mais lento, dá 1,3 a 2,4 s de processador por minuto de música, ou 2 a 4% de um núcleo [suposto; falta medir em aparelho].
- Todo o som sai de código: nenhuma amostra, MIDI ou arquivo.

Correção ao pedido: o cavaquinho tem quatro cordas de aço **simples** (ré-sol-si-ré). Corda dupla é de bandolim e viola. O protótipo usa cordas simples.

## 2. O que ouvir

Em `amostras/`, cada uma em WAV, M4A e MP3:

| Arquivo | O que tem |
|---|---|
| `roda-60s` | Mistura como no jogo. Violão abre; conversa violão/cavaquinho; **teco aos 8 s**; parada de cerca de 15 a 21 s; cavaquinho puxa a volta; **teco aos 39 s**; fecho perto de 57 s |
| `roda-60s-so-musica` | A mesma, sem tecos nem recuo |
| `timbres` | 8 s por instrumento. De perto: violão 0, cavaquinho 8, caixa de fósforos 16, madeira 24, chocalho 32. Atrás do muro: na mesma ordem, a partir de 40 s |
| `roda-10min` (só WAV) | Material da análise de repetição; também serve para o teste da régua |

Ouça no **alto-falante do celular**, em volume de jogo. É o teste que decide.

## 3. Medidas

| Item | Resultado [medido] | Leitura |
|---|---|---|
| Afinação, nota por nota, de 73 a 1.319 Hz | pior desvio 0,40 centavo | Nenhuma nota desafina; o desvio é parecido em todas |
| Estalo ao soltar a corda | começou 6,8 vezes acima do próprio som; corrigido para 0,99 | O primeiro motor estalava. Sem sinal de estalo agora |
| Pico e saturação | -6,2 dBFS; zero amostra saturada | Sobra espaço para os sons do jogo |
| Volume médio da música | -27 LUFS | Fundo, não destaque. É regulável |
| Energia acima de 400 Hz | 57% | A roda não depende do grave |
| Perda no celular simulado (corte em 450 Hz, 24 dB/oitava) | conjunto -3,0 dB; cavaquinho -0,2; violão -3,0; caixa -2,4; chocalho -0,1; **madeira -9,6** | Tudo sobrevive, menos o corpo da batida na mesa |
| Balanço gerado (chocalho, 50 min) | 22,9 / 23,5 / 22,7 / 30,9% do tempo | Bate com o estudo usado (seção 5) |
| Recuo | -14 a -16 dB; volta reta em 5 s | Como pedido |
| Sustentação da fundamental (T60) | violão 2,0 s no grave a 1,2 s no agudo; cavaquinho 1,4 a 0,9 s | Violão seco, sem piano de cauda |
| Autocorrelação em 10 min | pico 0,31 (já no menor intervalo testado, 6 s); um laço de 60 s, de controle, dá 1,00 | Não há laço |
| Trecho de 8 s mais parecido com outro | mediana 0,44, máximo 0,79; no laço de controle, 1,00 | Há **estilo** repetido, não trecho repetido |
| Sequências de 8 notas (intervalos) | 163 analisadas, 2 repetidas, uma delas a mesma nota tocada em série | Sem refrão |
| 100 sementes de 10 min | 2 a 7 paradas (típico 5); silêncio 14 a 22%; maior silêncio 16 s; 7 a 9 músicas | A roda respira sempre |
| Notas longas fora do acorde | violão 7%, cavaquinho 3%; choque de semitom em cerca de 1% dos pares | Proporção de tempero, não de erro; falta ouvido |

**O que ficou ruim ou incerto**
1. **Melodia é o maior risco.** As frases estão certas na harmonia, mas são improviso por regra. Podem soar como passeio de escala, sem "assunto". Número nenhum resolve isso.
2. **Forma ainda previsível:** seções de 4 e 8 compassos trocam a cada 5 a 11 s.
3. **Madeira some no celular** (de -31 para -43 dB dentro da roda).
4. **Parada é silêncio digital absoluto** (-180 dB). Sem um fundo de rua pode parecer defeito.
5. As ressonâncias do cavaquinho e a maior parte das do violão são escolha minha; não achei medição de cavaquinho.
6. "Celular simulado" é um filtro. Não substitui aparelho.

Imagens: `medidas/painel.png` (60 s, celular simulado e 10 min) e `medidas/timbres.png`.

## 4. Como o som é feito

### Cordas
Karplus–Strong estendido, uma simulação por nota:

- **Afinação fracionária:** o laço raramente cabe num número inteiro de amostras. Interpolação de 3ª ordem, descontando o atraso do filtro de perda e da rigidez.
- **Perda que depende da altura:** o filtro é calculado para dar o tempo de queda desejado no grave e no agudo, em vez de um "brilho" fixo.
- **Dois planos de vibração** com quedas diferentes e 0,8 centavo entre si: a nota cai rápido e depois sustenta.
- **Ataque por força:** pulso de dedo ou palheta que fica mais curto e claro quando forte; posição e aspereza variam a cada nota; a tensão sobe um pouco no ataque.
- **Gestos:** abafada, morta, arraste de semitom ou tom, ruído de dedo, soltura gradual.
- **Caixa:** ressonâncias em paralelo. Ar do violão perto de 100 Hz e tampo perto de 200 Hz são [documentado]; o resto é [suposto].

| | Violão de nylon | Cavaquinho |
|---|---|---|
| Ataque | dedo, 0,6 ms, corte perto de 2,3 kHz | palheta, 0,34 ms, corte perto de 3 kHz, mais ruído |
| Rigidez da corda | nenhuma | harmônicos levemente abertos, de aço |
| Região | 73 a cerca de 700 Hz; baixaria no polegar | 294 a cerca de 1.170 Hz, com acordes possíveis em quatro cordas |
| Papel | baixo, levada, baixaria, pergunta | centro com palhetada, resposta, solo, tremolo raro |

Violão de 7 fica para depois: no celular as notas mais graves só apareceriam pelos harmônicos.

O que afasta do "MIDI barato" é menos o timbre e mais o conjunto: nenhuma nota é cópia de outra; acorde é sempre rasgado (1,5 a 7 ms por corda); cada músico tem mania de tempo; e **um violonista só faz o que duas mãos fazem** — quando ele sola, a levada rareia. O mesmo vale para o único cavaquinho.

### Percussão
- **Caixa de fósforos:** três gestos — polegar no fundo (`tum`), dedo na tampa (`tec`), sacudida (`chic`) — com palitos batendo em instantes sorteados. O ciclo é o de 16 pulsos (7+9) da família do tamborim, de uso comum; o tocador vira o lado, tira e põe batidas. Não achei descrição acadêmica do toque da caixinha: o vocabulário é [suposto] e merece ouvido de sambista.
- **Madeira:** palma na mesa, com acento no segundo tempo como surdo, e nó do dedo.
- **Chocalho:** grãos sorteados dentro do vai e vem; acento na primeira e na última semicolcheia, como descreve um pandeirista em estudo publicado [documentado]. Entra e sai; não fica o tempo todo.
- **Prato e faca:** fora da V1. O agudo atravessa bem o celular e cansa rápido.

### Muro
O erro comum seria um passa-baixas forte. Isso mataria a trilha: o muro tiraria os agudos e o celular, os graves. A física ajuda. O som passa **por cima** do muro por difração, e a perda cresce devagar.

Com a roda a 4 m do muro, muro de 2,1 m e jogador agachado a 3,2 m, a conta dá, em relação a 250 Hz: -2,9 dB em 500 Hz, -6,2 em 1 kHz, -10,3 em 2 kHz, -16,2 em 4 kHz e -22,8 em 8 kHz. Inclui uma perda extra de agudos por gosto [suposto]. Três filtros simples reproduzem essa curva com erro máximo de 0,23 dB [medido].

Somam-se quatro ecos soltos entre 11 e 103 ms (fachadas e chão) e cauda curta e fraca de 0,42 s. O estéreo é discreto: 1,7 dB para um lado, correlação 0,83. Prender a direção ao muro quando a câmera gira fica para depois.

## 5. Regras musicais

**Balanço.** Haugen e Godøy mediram em pandeiro durações de 23 / 23,6 / 22,8 / 30,7% do tempo para as quatro semicolcheias. Li esses números no resumo devolvido pela busca; o texto completo não abriu. Um segundo estudo, que li inteiro, confirma o sentido: em 396 tempos de tamborim, a terceira semicolcheia cai perto de 0,39–0,48 do tempo e a quarta perto de 0,63–0,70, contra 0,50 e 0,75 na grade reta (faixas lidas por mim no gráfico). Haugen e Danielsen mostram que a proporção muda com o andamento; a V1 não modela isso. São samba, não choro: para choro não achei medida.

Cada músico aplica de 82 a 105% desse balanço, com desvio próprio de 4,5 a 6,5 ms e atraso ou adiantamento de até 5 ms [suposto].

**Harmonia.** Frases de oito compassos montadas de quatro casas: abre, anda, volta e fecha. São funções comuns do samba e do choro (II–V, dominantes secundárias, diminuto de passagem, subdominante menor), sem obra de referência. Muda tom, modo e andamento (80 a 97) a cada música; as últimas 40 progressões são evitadas.

**Conversa.** Um pergunta em dois compassos, o outro responde, às vezes com o mesmo ritmo. Desenhos melódicos usados ficam na memória e são recusados.

**Roteiro.** Alguém puxa → os outros chegam → seções → parada de 4 a 9 s em cerca de 3 de cada 4 músicas → alguém retoma → final, esvaziamento ou "desanda". Entre músicas, 7 a 16 s, às vezes com corda sendo afinada ou batidinha solta. Há nota esbarrada, corda morta e batida que falta.

**Semente.** Própria, criada na hora em cada aparelho, com gerador próprio. **Nunca** tocar no `seed` da `Match`, no sorteio da física nem em mensagem da sala. Cada um ouve a sua roda: sincronizar cinco aparelhos exigiria relógio comum e não traria ganho, porque ninguém ouve a trilha do outro — com voz aberta, aliás, ela não deve vazar pelo microfone.

## 6. Engenharia

### Caminhos comparados
| Caminho | Veredito |
|---|---|
| Laço com `DelayNode` | **Não serve.** Num laço, o atraso mínimo é um bloco de 128 amostras: teto teórico de 375 Hz a 48 kHz e 345 Hz a 44,1 kHz, abaixo de quase todo o cavaquinho. No Chromium o bloco ainda se somou ao pedido: 196 Hz saiu 129; 440 saiu 204; 880 saiu 267 [medido] |
| AudioWorklet em tempo real | Funciona, mas põe o cálculo no fio que não pode atrasar. Dispensável |
| `OfflineAudioContext` | No Chromium não existe dentro de Worker [medido]; obrigaria o preparo na página |
| Banco de notas e centenas de fontes | Mais objetos, mais memória e menos variação |
| **Blocos prontos do worker** | **Escolhido** |

### Desenho
```
roda (worker): Roda → Mesa (cordas, percussão, caixa, muro) → bloco 4 s, 24 kHz, estéreo
página: 2 ou 3 blocos agendados → passa-baixas → ganho do recuo → ganho da música → mestre → saída
```
- **24 kHz** basta porque quase nada sobra acima de 4 kHz, e o navegador converte sozinho para 44,1 ou 48 kHz.
- **A emenda precisa de cruzamento de 12 ms.** Sem ele, o erro chegou a -33 dBFS em 44,1 kHz, risco de estalo; com ele, -78 dBFS [medido].
- **Folga:** 8 a 12 s à frente. Se acabar, a roda "para" e volta depois; nunca engasga.
- **Memória:** 768 KB por bloco, 2 a 3 MB no total [calculado], mais o worker.
- **Tempo de preparo:** bloco mediano 29 ms, pior 99 ms no Chromium daqui [medido].
- **Grafo de áudio:** 58 s custaram 0,14 a 0,24 s de cálculo [medido].
- **Início:** só depois das mãos prontas (`sculptor.ts`), para não disputar processador no carregamento. Pausar a produção durante o rolar da bolinha, como a oficina já faz; a folga cobre.
- **Código:** cerca de 15 KB comprimido com comentários, antes de minificar.
- **Bateria:** não medida.

### Estados
- **iPhone:** o áudio já é liberado no toque por `sound.wake()`. Tratar `interrupted` (por exemplo ligação ou troca de aba) com `statechange`: parar a agenda, `resume()` no próximo toque ou retorno, e recomeçar pela entrada de um músico. Há relatos de contexto preso nesse estado, então o toque seguinte tem de tentar de novo.
- **Aba escondida:** hoje só o rolar é zerado (`main.ts`, linha 321). Com música, é preciso parar o worker e dar `suspend()` (menos com microfone aberto); senão ela pode seguir tocando no Android.
- **Menu:** roda baixa (-6 dB), só depois do primeiro toque. **Fim da partida:** recuo, som do resultado, volta lenta.
- **Botão de som:** segue mudo geral e agora também para o worker. **Recomendo um controle separado de música**, num toque longo ou no menu, salvo em `localStorage`: quem quer ouvir a batida do vidro não deveria perder tudo para calar a trilha.

### Recuo com o teco
| Momento | Ganho | Tempo |
|---|---|---|
| Armou (`arm()`) | -6 dB | cerca de 0,5 s: a roda "percebe" |
| Soltou (`sound.flick`) | -14 dB e filtro mais fechado | constante de 40 ms |
| Bolinhas rolando | mantém | até `phase = 'rest'` |
| Parou | sobe reto em dB | 5 s |
| Desistiu (`cancel()`) | volta | 1,5 s |
| Mão Firme | -14 dB já ao armar | mantém até o fim do teco |

Não achei câmera lenta no código atual; Mão Firme hoje só tira o tremor. Se ela vier, vale manter o recuo, sem desacelerar a música. No online o mesmo recuo vale para o teco dos outros, disparado no replay local.

Ideia para depois: em teco bonito, a roda faz um breque de verdade.

### Chat de voz
- Abrir microfone no iPhone muda a sessão de áudio. O WebKit tem relato aberto de WebAudio **mais baixo** durante a captura, ainda citado no iOS 26.4, e outro de chiado no iOS 27 com cancelamento de eco, que um testador viu sumir no 27.2 [documentado].
- Regra, igual à do estudo de voz (`scratchpad/voz/estudo.md`): com microfone aberto no iPhone, música começa em 40%; alguém falando, cai para 30% em 0,15 s. Sugiro volta mais lenta para ela, de 3 s.
- O estudo de voz pede **não suspender o contexto de áudio com microfone aberto**, por falha do iPhone. Nesse caso, zere o ganho da música e pare o worker, sem `suspend()`.
- **Se faltar folga de processador, a voz vence:** a roda faz uma parada longa e o worker dorme.
- Testar com alto-falante aberto se a música volta pelo microfone.

## 7. Direitos

**Fato**
- Composição musical é protegida com ou sem letra; autor é a **pessoa física** criadora; ideias, sistemas e métodos não são protegidos; a proteção não depende de registro (Lei 9.610/98, arts. 7º, 8º, 11 e 18).
- As patentes de Karplus–Strong constam como expiradas: US 4.649.783, prevista para 17/03/2004, e US 4.622.877, para 11/06/2005. O próprio Google Patents avisa que esse status não é conclusão jurídica.
- A Biblioteca Nacional registra música por partitura (Instrução Normativa 2/2024). A norma não menciona IA. O registro é facultativo.
- O PL 2.338/2023 teve urgência aprovada na Câmara em 16/12/2026. Não encontrei resultado de votação do mérito até hoje.
- O TJSC (Agravo 5032376-37.2025.8.24.0000, 31/07/2025) manteve cobrança do Ecad em caso de música que se dizia feita por IA, em decisão provisória, **sem** decidir se tal música tem autor ou proteção.

**Dúvida jurídica, sem resposta certa**
- Quanto da saída de um sistema de regras escrito com ajuda de IA é "criação" do dono. Direção, regras, escolhas, recusas e edição humanas fortalecem a tese; não a garantem.
- Se a proteção recai sobre o código (Lei 9.609/98), sobre cada execução, sobre ambos ou nenhum.
- Se o Ecad pode cobrar quando o jogo tocar em local público.
- Portanto: **não anuncie "direitos garantidos" nem "livre de Ecad"**. Diga "composição original, gerada por código próprio, sem gravações de terceiros". Para uso comercial, consulte advogado.

**Semelhança com obra conhecida.** Nada foi copiado e o sistema não consultou repertório. Isso não prova ausência de coincidência. Antes de publicar: (1) dois ouvintes de samba e choro ouvem 30 minutos e anotam "parece com..."; (2) reconhecedor musical em trechos, só se o dono aceitar enviar o áudio; (3) qualquer suspeita vira semente reproduzível, e a frase entra numa lista de recusa.

### Modelo de registro de autoria
> **Obra:** Roda atrás do muro — trilha generativa do jogo Teco. **Versão/commit:** ___. **Data:** ___.
> **Responsável pela criação e direção (pessoa física):** nome completo, documento guardado fora do repositório.
> **Contribuição humana:** conceito, instrumentos e forma ("roda de vizinhos atrás do muro"); regras aprovadas; versões ouvidas e recusadas, com motivo; ajustes feitos em ___.
> **Ferramentas de IA:** assistente ___ (versão), usado para escrever código, regras e testes sob essa direção. Nenhum gerador de música ou áudio por IA foi usado.
> **Materiais de terceiros:** nenhuma gravação, amostra, MIDI, partitura ou letra. Técnicas públicas: Karplus–Strong; estudos de microtempo citados.
> **Fixação:** código-fonte e semente(s) ___; gravação de referência ___; SHA-256 ___.
> **Verificação de semelhança:** ouvintes, datas, trechos e resultado ___.
> **Limite:** este documento registra fatos do processo; não é parecer jurídico.

Guarde também o pedido original do dono e as versões recusadas: são a melhor prova de escolha humana.

## 8. Som da rua (proposta, fora do protótipo)
Vale, em dose mínima. Na V1, só **um leito de vento** quase inaudível (perto de -50 dB), que impede o silêncio de parecer defeito. Numa V1.1, eventos raros: bem-te-vi, cachorro longe, panela, um a cada 40 a 90 s, nunca durante o teco e de preferência nas paradas. Bicho sintético mal feito estraga mais que ajuda: cada um só entra se o dono aprovar de ouvido.

## 9. Arquivos que mudariam
| Arquivo | Mudança |
|---|---|
| `src/street/roda/` (novo) | composição, síntese, muro, mesa e worker, portados do protótipo |
| `src/street/trilha.ts` (novo) | agenda dos blocos, recuo, estados, preferência salva |
| `src/street/sound.ts` | expor contexto e mestre; `suspend`; aviso de estado. Sons atuais intactos |
| `src/street/main.ts` | chamadas em armar, soltar, repouso, desistir, menu, fim e aba escondida |
| `rua.html` | controle de música |
| `checks/` (novo teste) | semente, afinação, ausência de repetição, isolamento do sorteio da partida |
| `AGENTS.md` | decisão e registro de autoria |

## 10. Etapas
1. **Ouvido:** dono ouve as amostras no celular e aponta o que incomoda. Ajuste só no protótipo.
2. **Motor no jogo, escondido:** worker e agenda atrás de um parâmetro; medir em 1 iPhone e 1 Android.
3. **Recuo e estados:** teco, menu, aba, ligação, mudo, controle separado, leito de vento.
4. **Régua:** dez minutos jogando de verdade, com o dono e mais duas pessoas.
5. **Registro e publicação**, só com aprovação.
6. **Depois:** voz, bichos da rua, direção pela câmera, prato e faca, breque no teco bonito.

## 11. Critérios de aceite
**A régua, com gente:** após 10 min jogando sem aviso prévio, três pessoas respondem "onde você estava?" e "tinha música? como era?". Passa se ao menos duas falarem em rua, quintal, vizinho ou roda, e **nenhuma** disser "loop", "joguinho" ou cantarolar um trecho repetido. O dono tem veto.

**Medidas de proteção**
- Autocorrelação abaixo de 0,5 em 20 sementes de 10 min; pelo menos 2 paradas em cada.
- Desvio de afinação até 3 centavos; zero saturação; nenhum estalo nas emendas.
- Ao menos 50% da energia acima de 400 Hz.
- Som do teco nunca coberto: música 14 dB abaixo do próprio nível em até 150 ms.
- Partida com e sem trilha termina **idêntica** na mesma semente.
- Quadro mediano não piora mais que 0,3 ms, sem novos engasgos, em aparelho real.
- Zero som com aba escondida; volta certa após ligação no iPhone.

## 12. Riscos
| Risco | Resposta |
|---|---|
| Melodia sem alma | Etapa 1 antes de integrar. Se falhar: menos solo, mais levada e paradas, ou motivos escritos pelo dono ou por um músico |
| Madeira some no celular | Reforçar 400 a 900 Hz, sem tentar grave |
| Android fraco sem folga | Roda para; bloco mais longo; só um instrumento por vez |
| Contexto preso no iPhone | Tentar a cada toque; o jogo segue sem música |
| Cansaço em sessões longas | 17% de silêncio hoje; pode subir a 30% |
| Caricatura do samba | Ouvidos de quem toca samba e choro antes de publicar |

## 13. Decisões do dono
1. As amostras têm a cara certa? O que incomoda primeiro: timbre, melodia, ritmo ou volume?
2. Controle separado de música? Recomendo sim.
3. Leito de vento na V1? Recomendo sim, só ele.
4. Música no menu? Recomendo baixa e após o primeiro toque.
5. Aceita que músicos ouçam antes de publicar?

## 14. Refazer o protótipo
Em `prototipo/`: `node render.mjs timbres`, `node render.mjs roda60 41`, `node render.mjs roda10 7`. Medidas: `node afinacao.mjs`, `python3 m1.py`, `python3 m3.py`, `python3 repete.py`; navegador: `CH=/opt/pw-browsers/chromium node navegador.mjs`. Mesma semente, mesma música neste computador.

## 15. Não confirmado
- Qualquer coisa em celular físico: processador, bateria, alto-falante, `interrupted`, silencioso do iPhone.
- `OfflineAudioContext` em Worker no Safari.
- Texto completo de Haugen e Godøy, Haugen e Danielsen, Naveda e colegas e Gouyon (acesso recusado ou fora do ar).
- Corte real do alto-falante de iPhone: não achei medição confiável; usei 300 e 450 Hz.
- Ressonâncias do cavaquinho; técnica escrita da caixa de fósforos; microtempo do choro.
- Votação final do PL 2.338/2023 e prática da Biblioteca Nacional com obra assistida por IA.

## 16. Fontes
- Balanço: [Haugen e Godøy (2014)](https://www.academia.edu/30519093/Rhythmical_structures_in_music_and_body_movement_in_samba_performance) · [Haugen, SysMus14](https://bjmh.gold.ac.uk/index.php/sysmus14/article/view/233) · [Fuentes et al., ISMIR 2019](https://archives.ismir.net/ismir2019/paper/000029.pdf) · [Haugen e Danielsen (2020)](https://www.tandfonline.com/doi/full/10.1080/09298215.2020.1767655) · [Naveda et al.](https://repositorio.inesctec.pt/items/953130a9-8137-4ebd-b6f0-15a1e892ff61) · [acento da semicolcheia](https://www.cambridge.org/core/product/BBC410F9849DB982AEBFACEA14D38F32/core-reader)
- Caixa de fósforos, história: [Correio Braziliense](https://blogs.correiobraziliense.com.br/paulopestana/nas-batucadas-da-vida/)
- Violão: [aspectos acústicos, RBEF](https://www.scielo.br/j/rbef/a/FScDmND9Jb9svfyvth7WNRb/?lang=pt) · [Richardson et al.](https://www.ioa.org.uk/system/files/proceedings/be_richardson_sah_bryant_j_rolph_w_weston_plucked_string_sound_analysis_and_perception.pdf)
- Karplus–Strong: [página de Kevin Karplus](https://users.soe.ucsc.edu/~karplus/digitar.html) · [US 4.649.783](https://patents.google.com/patent/US4649783A/en) · [US 4.622.877](https://patents.google.com/patent/US4622877A/en)
- Muro: [difração de barreiras, Arup](https://strutt.arup.com/help/Environmental_Noise/EnviroBarrierAtten.htm)
- WebAudio e iPhone: [especificação](https://www.w3.org/TR/webaudio-1.1/) · [estado do contexto, MDN](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/state) · [WebKit 236219](https://bugs.webkit.org/show_bug.cgi?id=236219) · [WebKit 326286](https://bugs.webkit.org/show_bug.cgi?id=326286) · [WebKit 273511](https://bugs.webkit.org/show_bug.cgi?id=273511)
- Direitos: [Lei 9.610/98](https://www.planalto.gov.br/ccivil_03/leis/l9610.htm) · [IN FBN 2/2024](https://www.normasbrasil.com.br/norma/instrucao-normativa-2-2024_470402.html) · [caso TJSC](https://legalblogs.wolterskluwer.com/copyright-blog/can-collective-management-presume-copyright-in-ai-generated-music-lessons-from-brazil/) · [ConJur, 03/2026](https://www.conjur.com.br/2026-mar-22/musica-criada-por-inteligencia-artificial-autoria-e-responsabilidade/) · [urgência do PL](https://mobiletime.com.br/noticias/16/12/2026/camara-urgencia-votar-ia)
