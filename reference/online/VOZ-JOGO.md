# Voz dentro do jogo

**Decisão de 27/12/2026:** o piloto passou. Vinicius testou um Xiaomi e um iPhone 13 juntos: ouviram bem, e o som do jogo continuou normal com o microfone ligado. A voz entra no jogo.

## Divisão
- **Codex:** o serviço de voz, em `voz/`, a partir do piloto. Não mexe em `src/`, `server/`, `main` nem Vercel.
- **Claude:** os botões no jogo e a parte de `server/` que confere a sala e chama o serviço.

## Serviço `teco-voz`
Worker **sem endereço público** (`workers_dev: false`, sem rota). Só o `teco-sala` o alcança, por Service Binding, chamando três métodos de um `WorkerEntrypoint` chamado `Voz`. Sem PIN e sem página.

```ts
entrar({ sala: string, membro: string, lugar: number }): Promise<{ ok: true, token: string, expira: number } | { ok: false, motivo: 'cheia' | 'teto' | 'fora' }>
sair({ sala: string, membro: string }): Promise<void>
encerrar({ sala: string }): Promise<void>
```
- `sala`: identificador opaco de até 64 letras hexadecimais, nunca o código do convite. `membro`: UUID. `lugar`: de 1 a 5.
- **Uma reunião do RealtimeKit por sala**, criada na primeira entrada. Um Durable Object por sala cuida dela.
- Nome enviado à Cloudflare: só `Jogador 1` a `Jogador 5`. A Cloudflare guarda registros de participantes por tempo indeterminado; o jogo já sabe o nick de cada um.
- Mesmo `membro` entrando de novo: apaga o participante antigo e devolve outro token. Serve para reconexão e troca de celular.
- Token de 60 minutos. **Token vencido não derruba quem já está na chamada**: o alarme apaga o participante, o que também o tira da sessão. Sala vazia: reunião `INACTIVE` e estado apagado.
- Cliente que continuar na partida pede `entrar` de novo antes de vencer.
- **Teto mensal:** um Durable Object soma os minutos de todos e reserva antes de liberar. Em 9.000 minutos no mês (UTC), `entrar` responde `teto`. A cota grátis é 10.000 e o excedente é cobrado.
- `sair` de quem não está não grava nada. Isso corrige o `/api/leave` do piloto, que grava em toda chamada.
- Chamada lenta à API não pode prender as outras pessoas da sala. Tempo máximo de 8 s.
- Registro só com eventos técnicos, no formato de `server/src/registro.ts`. `invocation_logs` e traces desligados.
- Segredo `RTK_API_TOKEN` cadastrado por Vinicius no Worker novo. Preset só áudio, sem câmera, tela, chat, gravação ou transcrição.

## Testes do serviço
Sexta pessoa recusada; mesma pessoa voltando; saída inventada sem gravação; sala vazia encerra; API fora do ar ou lenta; teto do mês e virada do mês; nenhum segredo, nick ou token em registro.

## Depois, no jogo (Claude)
- Botão de microfone desligado ao entrar; silenciar cada pessoa; indicador de quem fala; sair da sala desliga a voz.
- Falha de voz nunca atrapalha a partida: a chamada fica fora da fila da sala e tem limite de tentativas próprio.
- A guarda da página (`vite.config.ts`, `guard`) precisará liberar os endereços do RealtimeKit.
- O SDK só é baixado quando a pessoa toca no microfone.

## Revisão (Claude, 27/12)
**`f012d36` aprovado no código:** corrige o ponto abaixo; 12/12 refeitos aqui e a falha simulada de uma sala não trava mais as outras. RealtimeKit real ainda não testado. No instante em que uma hora vence, outra sala pode receber `fora` até o alarme acertar a conta: o jogo renova antes e tenta de novo.

Histórico, em `ba4202a`: uma única remoção que falha em uma sala faz `Budget.reserve` recusar todas as salas, com o motivo errado (`teto`). A hora inteira já está reservada, então a trava não é necessária enquanto `now < expires`. Travar só depois do vencimento, se a pessoa ainda não saiu, e responder `fora` nesse caso.

**Para a integração:** `entrar` responde `fora` por alguns segundos enquanto a reunião anterior fecha; o jogo tenta de novo com calma. O servidor das salas precisa chamar `sair` quando a pessoa cai ou sai, senão a hora inteira conta no teto.

## No jogo (Claude, 28/12, branch `claude/laughing-tesla-c8n5ug`; ainda não publicado)
**Servidor das salas (`server/src/sala.ts`)**
- Mensagem `{type:'voice',on}`. A sala só reserva o lugar dentro da fila; a chamada ao `teco-voz` corre por fora, com limite de 30 s, e um pedido por vez para cada pessoa. Assim um `sair` nunca ultrapassa o `entrar` anterior.
- Identificador da sala: o do Durable Object, que não revela o convite. O passe vai só para quem pediu; o estado público leva apenas `voice:[{id,lugar}]`.
- Limite próprio: seis pedidos de uma vez, depois um a cada 20 s por pessoa.
- `sair` na hora para quem deixa a sala ou vira espectador; quem só caiu durante a partida tem 20 s. `encerrar` quando a sala vence.
- Sem o binding `VOZ` o estado não traz `voice`, e o jogo não mostra botão nenhum. Site e servidor podem ser publicados em momentos diferentes.

**Jogo (`src/street/voz.ts`; SDK isolado em `voz-sdk.ts`)**
- Primeiro toque: entra ouvindo. Os seguintes ligam e desligam o microfone. Na sala há o painel "Voz"; na partida, o microfone e a lista de pessoas ao lado dos outros botões. O nome de quem fala acende no placar.
- Quem fala é medido pelo volume no próprio aparelho: o `activeSpeaker` do SDK só avisa quando a pessoa muda.
- Sair da tela desliga o microfone. Depois de uma queda, a voz volta com ele desligado. Na renovação do passe, quem estava falando continua falando.
- Falhou: até quatro novas tentativas (3, 6, 12 e 20 s), depois avisa e para. Começa pelo relay, que foi o caminho do teste nos celulares, e alterna com o automático.
- `tracing: false`: o SDK não manda registro de uso. `uuid` fixado em 11.1.1 por `overrides`, por causa do aviso de segurança da 8.
- Guarda da página: só `api.realtime.cloudflare.com` (https e wss), como diz a lista oficial da versão 2.1 em diante, e `worker-src blob:` para o relógio interno do SDK.

**Conferido:** `server/test/voz.test.ts` roda a sala e o `teco-voz` de verdade juntos, com só a API da Cloudflare simulada; `tests/voz.spec.ts` testa os botões com sala e SDK simulados. O SDK verdadeiro, no build com a guarda, chegou à Cloudflare com um passe falso e nada foi barrado. **Falta:** conversa de verdade em iPhone e Android, só possível depois de publicar o serviço.

**Ordem de publicação:** `teco-voz` (app próprio, preset `teco_voice`, `RTK_API_TOKEN` cadastrado por Vinicius) → `teco-sala` → site na `main`, com novo OK de Vinicius. O `teco-sala` novo não publica sem o `teco-voz` no ar.
