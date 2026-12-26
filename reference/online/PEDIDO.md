# Pedido ao Codex: Teco online para 5, com menu, sala e chat

Escrito por Claude em 26/12/2026, a pedido de Vinicius. **Codex constrói e testa tudo localmente; Claude só configura a publicação depois** (Cloudflare, segredo do dono e endereço do servidor na Vercel).

Pedido dele: "Jogo já deve nascer pronto pra 05", "menuzinho nem que seja mínimo", "chat livre no lobby", na Cloudflare dele.

## Antes de começar
- Leia `AGENTS.md`, principalmente a seção de 25/12 (regras atuais, saquinho, força e ordem).
- Crie `codex/online` a partir de `claude/laughing-tesla-c8n5ug`. Trabalhe e suba só nela. Não leve à `main`: Vinicius testa no celular antes.
- Material de apoio nesta pasta. **Se algo divergir, vale este arquivo, e acima dele a última palavra de Vinicius.**
  - `exact.ts`: contas de seno, ângulo e distância iguais em todo aparelho. Já provado; é para usar.
  - `estudo-sala.md`: sincronização, provas entre navegadores, riscos e segurança. Ficou velho em: 6 pessoas, "primeiro dois amigos", aposta 3, 7 burquinhas e linhas de código citadas.
  - `estudo-assistir.md` e `assistir.patch`: tela de quem assiste, nomes sobre as jogadeiras e placar da turma. O patch é sobre `c0fa99e`, antigo: **use como referência, não aplique direto.** `robot.ts` é só demonstração. As regras do estudo mudaram.
- O repositório é público: nenhum segredo, chave, e-mail ou dado pessoal em arquivo, commit ou log.

## O que a pessoa vê
1. **Menu:** `Criar sala`, `Entrar na sala` (código) e `Mesmo celular` (o jogo de hoje, sem perder nada), mais `Ver regras`. Sem servidor configurado ou sem internet, `Mesmo celular` continua funcionando e as outras opções explicam o motivo.
2. **Link** `rua.html?sala=CODIGO`: abre, escolhe nick e jogadeira (reaproveite `cards.ts`, que já é de uma pessoa só) e cai na sala. Sem conta.
3. **Sala de espera:** até 5 lugares com nick, jogadeira, saquinho e pronto/não pronto; `Mandar link` (compartilhar do celular, com `Copiar link` de reserva); aposta escolhida por quem criou; `Estou pronto`; quem criou toca `Começar` com 2 ou mais, todos prontos. Se quem criou sair, o próximo da lista assume.
4. **Chat livre na sala de espera:** texto livre, até 200 caracteres, últimas 50 mensagens para quem entra. Volta a aparecer entre uma partida e outra; durante a partida fica fora da tela. O teclado do celular não pode cobrir o campo nem as mensagens.
5. **Partida:** na minha vez, igual a hoje, sem o cartão de passar o celular. Na vez dos outros: sem mão e sem controles, só as bolinhas rolando, câmera de quem assiste, nome em cima de cada jogadeira, "Vez de Fulano" e o relógio da vez. Aviso claro de `Sua vez`, com som. Placar com os 5.
6. **Fim:** quem ganhou, quanto cada um tirou, como ficou o saquinho, e `Jogar de novo` na mesma sala, com o chat.
7. Retrato e paisagem, celular primeiro, textos em português simples. Nick longo não pode quebrar o placar.

## Regras que mudam no online
As demais são as de `match.ts` e não mudam. Física, força, jogadeiras e aparência também não.
- **De 2 a 5 jogando.** Quem chega com a partida em andamento ou com a sala cheia só assiste (até 7 assistindo) e pode entrar na próxima se houver lugar.
- **Aposta:** com 5, o padrão é 1 de cada. Limites: 2 pessoas, até 7; 3 pessoas, até 5; 4 ou 5 pessoas, até 3. Nunca mais do que tem quem tem menos. Com alguém zerado, a partida inteira é amistosa: joga com 1 de cada e não muda saquinho nem vitória.
- **60 s por vez, contados pelo servidor.** Estourou, perde a vez. No tira-início, quem estoura fica por último.
- **Caiu:** volta ao mesmo lugar se reconectar. Se perder a vez desconectado, ou 3 vezes seguidas mesmo conectado, sai da partida: as burquinhas que ganhou voltam ao círculo, a jogadeira some do chão e a vez pula. O que ele apostou continua em jogo. Se voltar, assiste.
- **Sobrou um:** a partida acaba na hora, como no fim do tempo.
- **10 minutos por partida,** no relógio do servidor, a partir do fim do tira-início e sem parar. No zero, o teco da vez é o último (ou a vez perdida). O que ficou no círculo volta a quem pôs.
- **Mão Firme:** tirar duas na mesma vez zera só a barra de quem foi acertado, não a de todos. No mesmo celular, com dois, fica como está.
- **No máximo 5 partidas ao mesmo tempo** no servidor. A sexta espera, com aviso.

## Como construir
### 1. Contas iguais em todo aparelho (primeiro, em commit próprio)
Leve `exact.ts` para `src/street/` e use em `match.ts`, `round.ts` e `field.ts` no lugar de `Math.sin/cos/atan2/asin/hypot`. Troque também as potências: `** 3` por multiplicação e `** .25` por duas raízes. Teste que proíba essas chamadas nos três arquivos. As partidas de teste podem mudar na última casa; nenhum teste deve ser afrouxado para passar.

### 2. `Match` pronta para rede
- `save()` e `Match.load()` com tudo que influi no futuro, inclusive o estado do sorteio (`dice`) e os campos privados. Teste: salvar e carregar no meio, em vários pontos, e terminar idêntico.
- `log` passa a aceitar, além do teco, **perder a vez**, **sair da partida** e **acabar o tempo**. São fatos da partida: todos refazem igual.
- O teco de outra pessoa usa `replay`, nunca `fire`. A ajuda `AID` fica desligada.
- Um resumo curto do estado, para comparar aparelhos.

### 3. `main.ts` sem "dois jogadores" fixos
Hoje ele depende de `PLAYERS = 2`, `1 - match.who`, `toRival`, `t0/t1`, `f0/f1`, `standing`, `held` e `MOST * PLAYERS`. Passe para N lugares. O arquivo é grande e denso: separe tela de assistir, nomes, sala e rede em arquivos próprios. `MAX_MARBLES` em `light.ts` é 16 e precisa ir a 20 (4 ou 5 pessoas com 3, mais as jogadeiras). `toRival` com vários: vai ao próximo rival, um por toque.
**Nenhuma tela pode começar partida com `#go` desabilitado** (física e mão ainda carregando); na sala, "pronto" só vale depois disso.

### 4. Servidor em `server/`
Pasta própria com `package.json` e lockfile próprios, versões fixas. **O site não ganha dependência nova**, e a instalação da Vercel não toca no `server/`. TypeScript puro, sem framework.

Nomes fixos, porque a configuração depende deles:

| Item | Nome |
| --- | --- |
| Worker | `teco-sala` |
| Configuração | `server/wrangler.jsonc`, com `workers_dev: true` |
| Sala, uma por código | classe `Sala`, ligação `SALA` |
| Limite de partidas, saquinhos e donos de nick, uma só | classe `Portaria`, ligação `PORTARIA` |
| Migração | `new_sqlite_classes: ["Sala", "Portaria"]` |
| Endereços aceitos | variável `ORIGENS` |
| Chave do dono | segredo `DONO`: só o nome aparece no código |
| Endereço do servidor, no site | `VITE_SALA_URL`, lido no build; vazio = sem online |

- **Plano grátis:** só Durable Objects com SQLite. WebSocket com hibernação (`ctx.acceptWebSocket`), ping automático, nada de `setTimeout`/`setInterval`. Tudo que importa vai ao SQLite, porque a sala pode dormir e acordar a qualquer momento. Cada objeto tem um só alarme: guarde os prazos (vez, partida, faxina) e arme o mais próximo.
- **`GET /saude`** responde versão e "ok", sem dado de ninguém. Vou usar para conferir a publicação.
- **Código da sala** sorteado no servidor com `crypto`, 8 letras e números sem os que se confundem. Criar sala não gasta vaga; a vaga é reservada no `Começar` e devolvida no fim, com validade para nunca ficar presa. Sala parada por 24 h é apagada, com o chat.

### 5. Como a partida anda
1. Quem joga manda o teco com o número da jogada. A sala confere vez, número e valores e repassa na hora. Fora de ordem ou repetido é recusado.
2. Cada aparelho refaz o teco sozinho.
3. Quem jogou manda o retrato (`save()`). A sala guarda e repassa. Quem deu diferente adota o retrato; se dois ou mais aparelhos concordam contra quem jogou, vale o deles. Registre cada correção.
4. Quem jogou caiu com a bolinha rolando: em 6 s a sala pede o retrato a outro aparelho.
5. **A próxima vez só abre depois do retrato** e de todos terminarem de ver, ou de 4 s. Só então correm os 60 s.
6. Quem reconecta recebe retrato, vez, tempo restante e placar. O celular que volta de tela bloqueada tenta de novo com espera crescente; se travar, recarrega uma vez e retoma.
7. **Versão:** gere no build um resumo dos arquivos de regra e física e da versão do Rapier. A sala guarda a de quem criou. Quem entra com outra vê "Tem versão nova", recarrega uma vez e, se continuar diferente, recebe um aviso claro, sem laço.

### 6. Saquinhos, vitórias e dono
- No online, valem os do servidor. Os de `Mesmo celular` continuam no aparelho, separados, e a tela deixa isso claro. **Não importe os do aparelho:** qualquer um pode alterá-los.
- Começa com 5, acumula, zerou recebe 5 no dia seguinte (dia de São Paulo), como em `purse.ts`. As supremas usam as vitórias do servidor, e ele confere.
- **Nick sem conta:** o primeiro aparelho a usar um nick fica com ele, por uma chave aleatória guardada no aparelho; o servidor guarda só o resumo dela. Para usar em outro celular, a pessoa mostra um código de uso único que vale 10 minutos. Nick de outra pessoa: aviso e outro nick.
- **Acerto de contas uma vez só** por partida, mesmo com mensagem repetida ou servidor reiniciado. Um nick não aposta em duas partidas ao mesmo tempo. Confira antes de gravar: a soma dos ganhos é zero e ninguém perde mais do que apostou.
- **Dono:** `rua.html?dono` pede a chave, guarda só na aba e manda em cabeçalho, nunca no endereço. Lista nicks, põe e tira burquinhas, `+5 para todos` e solta um nick preso. Tentativas limitadas e comparação em tempo constante. Sem `DONO` configurado, a página fica fechada.

### 7. Segurança na medida
- Tudo que vem do outro lado entra na tela por `textContent`, chat e nick inclusive. Nunca `innerHTML`.
- Limites no servidor: tamanho de mensagem, mensagens por segundo, 1 chat por segundo com pequena folga, salas criadas por hora, tentativas de código. Mensagem inválida nunca derruba a sala.
- Só aceite as origens de `ORIGENS`: `https://teco-bice.vercel.app`, prévias `https://teco-git-*-farivinis-projects.vercel.app` e `localhost`. Confira o endereço inteiro, não um pedaço.
- Não registre chat, nick nem chave nos logs.

## Fora deste pedido
Voz, jogar com desconhecidos, conta/senha, ranking, física nova, visual novo da mão ou do chão, botão de "deu ruim".

## Testes
- Os existentes continuam passando (hoje 98 em `checks/` e 22 no navegador). Rode `npm run build` antes do Playwright; ele testa o `dist`.
- Regras com 3, 4 e 5 pessoas: perder a vez, sair com e sem ganhos, sobrar um, fim do tempo, Mão Firme só de quem foi acertado.
- Servidor local com `npx wrangler dev` (não precisa de conta; não publique nem faça login) e 5 clientes: partida inteira; todos terminam com o mesmo resumo; cair e voltar; quem joga cair com a bolinha rolando; sala dormir no meio; sexta partida barrada; acerto repetido não paga duas vezes; nick alheio e chave errada recusados; chat com HTML aparece como texto.
- No navegador, dois ou mais contra o servidor local, com tela de verdade: criar, entrar pelo link, conversar, jogar, assistir, terminar e jogar de novo. Em retrato e paisagem, com 5 na tela.
- `npm audit` no site e no `server/`.
- Diga o que não foi testado. **Não diga que testou em celular real.**

## Entrega
Commits pequenos, na ordem acima; cada etapa deixa o jogo funcionando. Ao terminar, atualize `AGENTS.md` (o que mudou, como rodar o servidor local, testes com resultado e pendências) e `README.md`, suba `codex/online` e avise Vinicius. **Não publique o servidor, não mexa na conta Cloudflare nem nas variáveis da Vercel:** essa parte é de Claude.

## Depois, com Claude
1. Revisar `server/wrangler.jsonc` e ligar o repositório à Cloudflare (raiz `server`), com Vinicius, só no plano grátis. Se pedir cartão, parar e avisar.
2. Vinicius cria o segredo `DONO` no painel da Cloudflare.
3. Pôr `VITE_SALA_URL` na Vercel e gerar a prévia.
4. Conferir `/saude` e uma partida pela internet; Vinicius e os primos testam no celular; só então `main`.
