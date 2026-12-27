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
