# Teco online: sala, link e sincronização
24/12/2026 (UTC). Código lido no commit `cb0a81b`. Nada foi alterado no projeto.
Marcas: **[medido]** rodei aqui; **[fonte]** li em página pública hoje; **[estimativa]** é conta ou opinião minha.

## Resposta curta
- **Dá para fazer, e o jogo já ajuda muito.** Quem joga manda só o teco (cerca de 44 bytes; 65 com o envelope). Cada celular refaz a jogada sozinho, com animação lisa.
- **Servidor recomendado:** uma "sala" em Cloudflare Durable Objects. O site continua na Vercel. **Custo: R$ 0 para o grupo; se um dia passar do grátis, US$ 5 por mês.**
- **Antes de tudo:** trocar as contas de seno, ângulo e distância por contas próprias. Hoje dois navegadores já discordam na última casa decimal.
- **Rede de segurança:** depois de cada teco, quem jogou manda um "retrato" pequeno da partida. Se algum aparelho deu diferente, ele adota o retrato.
- **Primeira fatia:** dois amigos, um link, sem voz e sem enfeite. A partida é a mesma de hoje.

---

## 1. Sincronização

### Mandar o teco ou mandar posições?
| | Só o teco (recomendado) | Posições o tempo todo |
|---|---|---|
| Dados | 44 bytes por teco [medido, média de 1.608]; retrato de até 790 bytes no teste | 15 bolinhas × 20 vezes/s ≈ 3 a 4 KB/s [estimativa] |
| Internet ruim | começa um pouco depois, mas a bolinha rola lisa | a bolinha engasga |
| Quem volta no meio | recebe o retrato e continua | precisa de retrato também |
| Risco | aparelhos calcularem diferente (resolvido abaixo) | quase nenhum |

O teco dura em média 1,4 s, com 95% abaixo de 1,8 s [medido, robôs]. Por isso, um atraso de um quarto de segundo não atrapalha quem assiste.

### Provas feitas [medido]
Motores testados: Node 22 e 24, Chromium 159 e o JavaScriptCore, que é o motor do Safari, dentro do Bun 1.4.5, que já estava instalado. **Não testei iPhone, Safari de verdade, Firefox nem processador ARM.** O Bun aqui usa a biblioteca matemática do Linux; o Safari usa a da Apple.

**A. As contas cruas** (200 mil valores por função):
| Função | Node 22 × Chromium | Chromium × motor do Safari |
|---|---|---|
| sin / cos | 3,4% diferentes | 0,15% / 0,11% |
| atan2 | 17,7% | 0,09% |
| hypot (2 números) | igual | **35%** |
| potência (`**`) | 9 a 10% | até 45% |
| raiz quadrada | igual | igual |

A diferença é sempre na última casa (até 2 unidades).

**B. As mesmas partidas refeitas em cada motor, código de hoje:**
| Comparação | Partidas / tecos | Trajeto diferente | Placar diferente | Posição com última casa diferente |
|---|---|---|---|---|
| Node 22 × Node 24 | 30 / 1.608 | 0 | 0 | 0 |
| Node 22 × Chromium | 30 / 1.608 | 0 | 0 | 39 tecos (sorteio inicial em 6 partidas) |
| Chromium × motor do Safari | 130 / 6.736 | 0 | 0 | 2 tecos |

O Rapier deu igual em tudo. Ele guarda números mais curtos, o que apaga quase toda diferença de última casa. **Quase:** é sorte provável, não garantia.

**C. Pior caso, de propósito:** fiz as contas errarem a última casa em dois terços das chamadas. Em 30 partidas, **6 tiveram trajeto diferente e 3 mudaram a regra ou o placar**, com bolinha a até 144 cm do lugar certo. Aparelhos reais erram bem menos que isso, mas quando acontece estraga a partida.

**D. Com contas próprias** (`exact.ts`, só + − × ÷ e raiz): Node 24, Chromium e motor do Safari ficaram **iguais em todos os bits** nos 1.608 tecos, inclusive com as contas do aparelho sabotadas. A conta de distância ficou mais rápida (30 contra 326 ms em 10 milhões). Numa cópia fora do repositório, os 24 testes de partida, rodada e terreno passaram. Não rodei os testes de equilíbrio, efeito e ajuda nessa cópia.

**E. Duas pessoas jogando por um servidorzinho local, trocando só tecos** (versão com contas próprias):
| Teste | Resultado |
|---|---|
| Chromium × Chromium, 3 partidas | 137 de 137 tecos iguais, zero correção |
| Chromium × motor do Safari, 3 partidas | 171 de 171 iguais, zero correção |
| Um aparelho com bolinha 0,5 cm fora, de propósito | 1 correção pelo retrato; fim igual |
| Cair e voltar | voltou e terminou igual: 1 ms pelo retrato; 93 a 429 ms refazendo 6 a 8 tecos |
| Terceiro em sala de dois / versão diferente | barrados com aviso |

Não houve internet de verdade nem tela 3D nesse teste.

**Erro que a prova revelou:** no começo, um aparelho jogava assim que a conta dele terminava, antes do retrato oficial, e jogava duas vezes. Regra necessária: **só joga depois do retrato do teco anterior, e o servidor recusa teco fora de ordem.**

### Pontos de risco no código
Linhas de `cb0a81b`. `match.ts` está sendo mudado por outra pessoa; procure pelas funções.

| Prioridade | Onde | O quê |
|---|---|---|
| Alta | `round.ts:144, 149–151` | sin/cos da direção e do giro de saída |
| Alta | `round.ts:159` (e `field.ts:20, 31`, via `height`) | hypot a cada passo: freio da terra e altura do chão |
| Alta | `round.ts:46–47` | cos/sin/hypot no sorteio dos lugares |
| Alta | `field.ts:39, 45` | sin/cos/hypot na altura da mão |
| Alta | `match.ts:115, 128`; `round.ts:186, 190` | hypot que decide dentro, fora e parado |
| Média | `round.ts:88, 91, 66–67`; `field.ts:56, 91` | pedras e meio-fio: cos, sin, atan2, hypot, potência `.25` |
| Média | `field.ts:67–69, 77, 88` | sorteio e filtro das pedras |
| Média | `round.ts:129–130` | potência `** 3` no peso; trocar por multiplicação |
| Baixa | `match.ts:84, 90, 94` | mira da ajuda; só roda em quem joga e o resultado vai no teco |
| Baixa | `round.ts:139, 160, 201, 205` | velocidade para som e ajuda, e mira de apoio |
| Nenhum | `view.ts`, `nerve.ts`, `gesture.ts`, `main.ts` | só desenho ou quem joga; ângulo e força saem arredondados (`match.ts:25`) |

**Correção:** arquivo novo `src/street/exact.ts` com `sin, cos, atan2, asin, hypot`, usado em `match`, `round` e `field` (61 trocas na prova). Só arredondar não basta: um valor bem no limite ainda pode cair para lados diferentes. Um teste novo deve proibir `Math.sin` e parentes nesses três arquivos. A documentação do Rapier confirma: mesma versão, mesma ordem de criação e nada de `Math.sin`/`Math.cos` na preparação [fonte 1].

### Celulares com versões diferentes do jogo
É mais perigoso que as casas decimais: se uma regra ou força mudou, o resultado é outro.
- O jogo passa a ter um número de versão das regras (`RULES`), gerado na construção a partir de `match`, `round`, `field`, `nerve`, `exact` e da versão do Rapier.
- A sala guarda a versão de quem criou. Quem entra com outra vê "Tem versão nova, atualizando" e a página recarrega uma vez.
- Se publicarem no meio de uma partida, quem está com a página aberta segue normal. Se alguém recarregar e a versão não bater, todos recarregam e a partida **continua do último retrato**, sem refazer tecos antigos.
- Evitar publicar mudança de regra durante partida.

---

## 2. Servidor
"Custo do grupo" supõe algumas noites por semana [estimativa].

| Caminho | Grátis | Primeiro pago | Do Brasil | Com a Vercel | Trabalho |
|---|---|---|---|---|---|
| **Cloudflare Durable Objects** | 100 mil pedidos/dia; 13.000 GB-s/dia; 5 GB [2] | US$ 5/mês por conta [3] | A sala **não fica na América do Sul**; vai para o leste dos EUA [4] | Sim, endereço separado | Médio |
| **Supabase Realtime** | 2 milhões de mensagens/mês; 200 conexões [5] | US$ 25/mês [6] | **Tem São Paulo** [7]: o mais rápido | Sim | Médio: a "sala que decide" tem de ser feita no banco |
| **Ably** | 6 milhões de mensagens/mês; 500 conexões [8]; 500 usuários/mês [9] | US$ 29/mês (cobrança anual) [9] | Não verifiquei | Sim | Médio, e precisa de lugar para guardar a sala |
| **Pusher** | 200 mil mensagens/dia; 100 conexões [10] | US$ 49/mês [10] | Não verifiquei | Sim | Igual ao Ably |
| **Direto entre celulares (WebRTC)** | Sem servidor de jogo, mas precisa de um para o encontro | Retransmissão da Cloudflare US$ 0,05/GB [11] | Rápido quando conecta | Sim | Alto |
| **Servidor próprio (Railway)** | US$ 5 de uso/mês, dormindo quando parado [12] | US$ 5/mês [12] | Sem região no Brasil; EUA [13] | Sim | Médio, e alguém cuida dele |
| **Na própria Vercel** | Já aceita conexão ao vivo em todos os planos [14] | Não calculei | Dá para escolher a região | É o mesmo lugar | Médio: corta a cada 5 min no grátis [15] e exige um Redis à parte [14] |

**PartyKit não serve mais:** a hospedagem foi desligada em 23/10/2026; a página manda migrar para o PartyServer, que roda em Durable Objects [16].

**Celular com a tela bloqueada:** em qualquer opção, conte que a conexão daquele aparelho cai.
- Cloudflare, Railway: a sala segue viva, com partida guardada (no Railway, se você gravar em disco).
- Supabase, Ably, Pusher: o canal segue, mas quem perdeu mensagens só se recupera se o estado foi guardado à parte.
- Direto entre celulares: o elo se perde; se for o do "dono", a partida para. É o pior caso.
- Há relatos de Safari no iOS 26 em que, ao voltar, a conexão nova fica travada até recarregar a página (testado em rede local) [17]. O jogo precisa de plano B: tentar, esperar, recarregar sozinho e retomar.

### Recomendação: Cloudflare Durable Objects
- Cada sala é um "juiz" único, que põe os tecos em ordem e guarda a partida. É exatamente o que o jogo pede, sem montar banco.
- Quando ninguém joga, ela dorme e não gasta tempo [2]. No Supabase grátis, o projeto **pausa depois de uma semana parado** [6], ruim para quem joga de vez em quando.
- Uma partida de 50 tecos entre dois dá cerca de 100 mensagens de entrada. Mesmo sem o desconto de 20 para 1 [2], cabem centenas de partidas por dia [estimativa].
- **Ponto fraco:** a distância. São Paulo–Virgínia aparece com cerca de 115 ms num comparador de terceiros, que não diz se é ida e volta [18]. Espero 0,15 a 0,3 s até o outro ver o teco [estimativa]. Num jogo por turnos isso não atrapalha; se um dia incomodar, o plano B é Supabase em São Paulo. O protocolo serve para os dois.
- Usar o Durable Object direto, sem biblioteca. O jogo não ganha dependência; o servidor fica em pasta própria.

---

## 3. Fluxo da sala
1. **Criar:** botão "Jogar com amigos", apelido, aposta, "Criar sala". Depois, "Mandar no WhatsApp".
2. **Link:** `/s/K7QM4XW9`. Tocou, escreveu o apelido, entrou. Sem cadastro. O apelido fica no aparelho.
3. **Sala de espera:** lista de nomes, jogadeira de cada um, "Estou pronto". O dono começa com 2 ou mais prontos. Cada um recebe 5 burquinhas e a jogadeira.
4. **Minha vez:** igual a hoje, **sem o cartão de passar o celular**. Na vez do outro: "Vez do Zé" e a bolinha rolando.
5. **Próxima vez:** abre quando todos terminaram de ver, ou depois de uns 4 s.

| Situação | O que acontece |
|---|---|
| Chegar depois que começou | Entra assistindo; joga na revanche |
| Cair e voltar | O aparelho tem uma chave guardada; volta ao mesmo lugar pelo retrato |
| Voltar por outro navegador (sem a chave) | Escolhe "Sou o Zé" se o Zé está desconectado; o dono confirma |
| Cair com a bolinha rolando | O teco já está na sala; após uns 6 s vale o retrato de outro aparelho |
| Demorar | Aviso aos 30 s; aos 60 s pula a vez, sem punir. Desconectado: espera 60 s |
| Pular várias vezes | Após 3 seguidas fica "ausente" e é pulado até voltar |
| Dono sair | O próximo da lista vira dono; a partida não depende dele |
| Sobrar um só | Espera 5 min; depois encerra sem vencedor |
| Sala cheia | Assistir (limite de 6 jogando e 6 assistindo) |
| Expirar | 24 h depois do último movimento, tudo é apagado |

Tempos e limites são sugestões minhas. "Pular a vez" hoje não existe em `Match`; precisa ser um item do `log`, para todos refazerem igual.

**WhatsApp:** em outubro de 2026, o WABetaInfo relatou que o iPhone abre dentro do app links de certas empresas e testa um navegador interno opcional para qualquer link [19]. Não achei fonte segura para o Android. Consequências:
- a chave guardada pode sumir entre o navegador interno e o Safari/Chrome: por isso "Sou o Zé" e o botão "Copiar link";
- voz no navegador interno precisa de teste real, com o agente de voz;
- a página precisa de título e imagem de convite na conversa;
- o link tem de usar o **endereço principal** do site. Os de teste da Vercel podem pedir login com a proteção padrão [20].

---

## 4. Segurança na medida de amigos
- **Quem valida:** o servidor confere se é a vez da pessoa, o número do teco, valores possíveis (força de 0 a 1, ajuda de até 1°) e tamanho da mensagem. A física, os outros aparelhos conferem.
- **Retrato que não bate:** vale o de quem jogou, com registro na sala. Com 3 ou mais, se dois concordam contra um, vale a maioria. Entre dois, um trapaceiro com conhecimento técnico conseguiria mentir; aceitável entre amigos, **não serve para jogo valendo dinheiro ou ranking**.
- **Mira perfeita:** ninguém impede um programa de mirar. Sem solução barata.
- **Link:** 8 letras e números sorteados pelo servidor dão cerca de 1 trilhão de combinações, com limite de tentativas. Quem tem o link entra; o dono pode trancar e tirar alguém.
- **Abuso:** aceitar só o endereço do jogo, limite de salas por hora, de mensagens por segundo e de tamanho.
- **Dados:** apelido, chave aleatória, jogadeira e a partida, apagados em 24 h. Nada de e-mail, telefone ou voz gravada. A hospedagem vê o endereço de internet, como em qualquer site.

### A ajuda escondida (`AID`) no online
- Funciona sem dessincronizar. Só o celular **de quem joga** calcula a ajuda e manda o desvio junto (`Shot.aid`). Os outros usam `match.replay(shot)`, que aplica o valor recebido e não sorteia de novo.
- **Proibido** chamar `match.fire(...)` para o teco dos outros: refaria a conta. Um teste deve travar isso.
- Foi exercitada nas comparações: 18 tecos com ajuda entre os 6.736, iguais.
- **Segredo:** não aparece na tela, mas um amigo que saiba abrir as ferramentas do navegador veria o campo `aid`. Dá para mandar com nome neutro; não esconde de quem investiga.
- Com 3 ou mais, "quem está atrás" é decisão do agente de regras. Basta ser calculado só a partir da partida.

---

## 5. Plano em etapas

| Etapa | O que fica jogável | Arquivos |
|---|---|---|
| **0. Contas iguais** | O jogo de hoje, sem mudança visível | novo `exact.ts`; trocas em `match`, `round`, `field`; teste novo |
| **1. Dois amigos por link** (primeira fatia) | Criar sala, mandar link, jogar até o fim, voltar se cair | abaixo |
| **2. Sala de verdade** | Apelido, pronto, demora, ausente, dono sai, versão, revanche | `room.ts`, servidor, telas em `rua.html` e `style.css` |
| **3. De 3 a 6 pessoas** | Turma inteira, nomes nas bolinhas, assistir | regras em `match.ts`; `main.ts` sem "dois" fixo |
| **4. Jogadeiras e cartinhas** | Cada um leva a sua | campo `shooter` por jogador na entrada da sala |
| **5. Voz** | Conversar na sala | a sala só repassa os avisos para os celulares se acharem; o áudio não passa pelo jogo |

**Etapa 1 em detalhe**
- `match.ts`: `save()` e `Match.load()`, com o estado do sorteio incluído (`dice` precisa expor seu número); quantidade de burquinhas como opção.
- `src/street/room.ts` (novo): conecta, reconecta, envia teco e retrato, confere resumo. Sem tela.
- `main.ts`: `start` recebe semente da sala; no disparo, envia o teco; no fim (`settle`), envia ou confere o retrato; bloqueia a mão fora da vez; `handOver` só no modo de um celular.
- `rua.html`: "Jogar com amigos" e "Copiar link". `vercel.json`: endereço curto `/s/...`.
- `server/` (novo): uma sala por link, guarda, repassa, recusa fora de ordem, apaga em 24 h.
- Fica fora: voz, lista de espera, limite de tempo, mais de dois.
- O modo de dois no mesmo celular **continua**.

**Onde os outros agentes se encaixam**
- **Voz:** usa a mesma conexão para o "aperto de mão". Áudio direto ou por serviço é decisão dele. Voz caindo nunca pode derrubar a partida.
- **Tela de quem assiste e regras:** recebe da sala nomes, vez, teco e resultado. `main.ts:19, 23, 155` e o uso de `1 - match.who` (208, 298, 300) supõem só dois jogadores.
- **Jogadeiras:** a escolha vai na entrada da sala e trava ao começar. **Se a cartinha mudar peso, tamanho ou força, ela vira parte da física**: tem de estar nos dados da partida, no retrato e na versão. Se for só aparência, não há risco.
- **Regra nova do roubo:** não atrapalha; decorre da partida. O retrato só precisa levar os campos que ela usar.

**Riscos**
1. iPhone real com contas ou conexão diferentes do que testei. Primeiro teste da etapa 1: Android × iPhone, com contagem de correções na tela.
2. Volta depois da tela bloqueada, principalmente no iPhone.
3. Mudança de regra publicada no meio do jogo.
4. Celular fraco ainda rolando a bolinha quando o outro já terminou: por isso esperar todos.
5. Latência real no 4G não medida.

## Decisões do dono
1. Pode criar a sala na **conta Cloudflare** dele (grátis)?
2. **5 burquinhas:** vale só online ou também no mesmo celular (hoje são 7)? Quantas vão ao círculo?
3. Tempo para jogar: sugiro 60 s e pula a vez.
4. Quem chega no meio: sugiro só assistir até a próxima.
5. A ajuda escondida continua ligada contra amigos? Funciona igual; se um deles descobrir, pode reclamar.
6. Cartinha só de aparência ou muda a bolinha de verdade?

## Fontes (lidas em 24/12/2026)
1. https://rapier.rs/docs/user_guides/javascript/determinism
2. https://developers.cloudflare.com/durable-objects/platform/pricing/ (página de 23/12/2026)
3. https://developers.cloudflare.com/workers/platform/pricing/ (21/12/2026)
4. https://developers.cloudflare.com/durable-objects/reference/data-location/ (26/06/2026)
5. https://supabase.com/docs/guides/realtime/pricing
6. https://supabase.com/pricing
7. https://supabase.com/docs/guides/platform/regions
8. https://ably.com/docs/platform/pricing/limits
9. https://ably.com/pricing
10. https://pusher.com/channels/pricing/
11. https://developers.cloudflare.com/realtime/turn/ (25/09/2026)
12. https://docs.railway.com/reference/pricing/plans
13. https://docs.railway.com/reference/regions
14. https://vercel.com/docs/functions/websockets (16/12/2026)
15. https://vercel.com/docs/functions/limitations (11/12/2026)
16. https://docs.partykit.io/how-partykit-works/
17. https://bugs.webkit.org/show_bug.cgi?id=308073 (relato de 17/02/2026)
18. https://www.economize.cloud/resources/aws/latency/sa-east-1-vs-us-east-1/ (visto só no resumo da busca)
19. https://wabetainfo.com/whatsapp-is-testing-an-in-app-browser-for-chats-on-ios/ (19/10/2026)
20. https://vercel.com/docs/deployment-protection (24/11/2026)

