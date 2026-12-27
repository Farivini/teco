# Teste de voz (para Codex, branch `codex/voz-teste`)

**Objetivo:** descobrir se a voz presta no Poco, no Samsung e no iPhone dos primos **antes** de pôr no jogo. É uma página separada: não mexe no jogo, no `teco-sala`, na Vercel nem na `main`.

**Escolha:** Cloudflare RealtimeKit, só áudio, como Codex propôs. O estudo de Claude preferia o SFU puro por ter mais cota grátis (1.000 GB contra 10.000 minutos por mês), mas lá reconexão, troca de microfone e correções de navegador seriam por nossa conta. 10.000 minutos são cerca de 16 noites de 2 h com 5 pessoas; depois, US$ 0,0005 por minuto de cada pessoa. O tempo conta para quem está conectado, mesmo calado.

## Construir
1. Worker novo e separado, `teco-voz-teste`, na pasta `voz-teste/`. Ele serve a própria página, porque as prévias da Vercel pedem login. Depois do teste, apaga-se.
2. App do RealtimeKit só para isto, com um preset do tipo **Voice**: sem câmera, tela, chat, gravação ou transcrição. **Se pedir cartão ou plano pago, pare e avise Vinicius.**
3. O Worker cria o participante e devolve só o `authToken` dele. A chave da API fica em segredo no Worker, limitada à permissão do Realtime, e **Vinicius a cadastra**: nunca em chat, URL, log ou repositório.
4. A página pede um PIN (outro segredo). Sem ele, qualquer um com o link gastaria a cota. Uma reunião fixa, no máximo 5 pessoas, limite de tentativas por endereço e desconexão automática depois de 15 minutos.
5. `@cloudflare/realtimekit` com versão fixa e lockfile. O `npm audit` acusa um aviso moderado em `uuid`, que só vale para quem passa `buf` às funções v3, v5 e v6; registre.

## A página
- Nick, PIN e **Entrar na voz**. A pessoa entra ouvindo, com o **microfone desligado**; um toque liga e desliga.
- Lista com quem está, quem está falando e botão de silenciar cada um.
- Botões **Som do jogo** (os efeitos de `src/street/sound.ts`) e **Música** (um tom contínuo baixo), tocados por WebAudio: servem para ouvir se o microfone aberto abafa o som do jogo no iPhone. É a pergunta mais importante.
- Mostrar na tela: navegador e sistema, estado do áudio (`running`, `suspended`, `interrupted`), microfone (`live`, `muted`), conexão, atraso e perda. Um botão copia isso como texto, sem IP nem dado pessoal.
- Se não houver microfone (navegador de dentro do WhatsApp, por exemplo), dizer "Abra no Safari ou no Chrome" e copiar o link.
- Religar o áudio também no estado `interrupted`, ao voltar para a página e no primeiro toque.

## Conferir antes de entregar
- Chromium com microfone falso: 5 entram, ouvem, silenciam, saem; um perde a rede e volta; PIN errado não entra; sexta pessoa não entra.
- Nenhum segredo no repositório nem no que o navegador recebe.
- `main`, `teco-sala` e o jogo intactos.

## Roteiro dos primos (15 minutos)
Um iPhone, um Poco e um Samsung, em casas diferentes; pelo menos um no 4G/5G.
1. Abrir o link pelo WhatsApp e ver se o microfone funciona ali mesmo.
2. Todos com microfone desligado, tocar **Som do jogo** e **Música**. Ligar o microfone e repetir: abafou? mudou de alto-falante?
3. Conversar 5 minutos sem fone. Há eco? Atraso? Alguém some?
4. Bloquear a tela, voltar; trocar de Wi-Fi para 4G; receber uma ligação; usar fone Bluetooth.
5. Cada um copia o relatório e manda para Vinicius.

**Segue para o jogo se:** todos se ouvem, sem eco que incomode, a voz volta sozinha depois da tela bloqueada e o som do jogo continua audível no iPhone. Se só o último falhar, a música sai enquanto o microfone estiver aberto no iPhone.
