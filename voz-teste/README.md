# Teco — piloto isolado de voz

Página: https://teco-voz-teste.viniciusfarineli.workers.dev/ (sem Vercel nem integração com o jogo).
App, preset `teco_voice` (API `AUDIO_ROOM`, sem vídeo, tela, chat, gravador ou transcrição) e reunião fixa na Cloudflare. O Worker não cria salas adicionais.

## Instalar e testar
Node 24; dentro de `voz-teste/`:
```sh
npm ci --ignore-scripts
npm run build
npm test
npm run dev
```
A página funciona sem credenciais para o teste dos efeitos sonoros; a API de entrada fica fechada enquanto os segredos não forem definidos. Os testes unitários simulam a API externa; não medem áudio WebRTC real. Wrangler local usa `.dev.vars` ignorado no Git, nunca um token real em teste automatizado. Para testar com RealtimeKit, use os valores da instância do piloto, não do jogo.

## Configurar pelo painel (somente teco-voz-teste)
1. Crie token personalizado no [painel de API tokens](https://dash.cloudflare.com/profile/api-tokens), somente permissão **Realtime → Realtime Admin**, restrito à conta do piloto. Se o painel solicitar cartão ou contratação, pare.
2. Worker **teco-voz-teste → Settings → Variables and Secrets**: Secret `RTK_API_TOKEN` recebe a chave; outro Secret `VOZ_PIN` recebe o PIN escolhido (mínimo 8 caracteres; prefira aleatório). Nunca compartilhe a chave da API nem ponha os segredos no repositório.
3. As variáveis públicas de configuração `RTK_ACCOUNT_ID`, `RTK_APP_ID` e `RTK_MEETING_ID` foram cadastradas no Worker na publicação; não é preciso alterá-las. Em novo deploy preserve os bindings (inclusive os segredos existentes).
4. Ao finalizar, retire o acesso revogando o token e desative/apague exclusivamente o Worker e o app de teste após autorização.

## Contenção e privacidade
Piloto fechado por PIN, uma reunião, cinco reservas serializadas num Durable Object SQLite, 12 tentativas por endereço por minuto (100 globais) e 60 emissões de token no piloto inteiro. O token de participante vence em quinze minutos e o alarme do servidor tenta expulsá-lo e excluí-lo, com nova tentativa se a API falhar. Um token não equivale a uma conta verificada; não compartilhe-o. Nenhuma API de voz é chamada sem PIN válido e chave configurada. Não gravamos a conversa nem armazenamos o PIN, token bruto ou IP no Durable Object; usamos hashes e contadores temporários. O SDK/Cloudflare processa a conexão e estatísticas necessárias à chamada. O relatório do navegador não contém apelidos, IPs ou tokens. Não há garantia de limite financeiro absoluto se a API de encerramento falhar ou tokens forem compartilhados; há limites de emissão e duração. 
Fonte: [voz-only](https://developers.cloudflare.com/realtime/realtimekit/audio-calls/), [preços](https://developers.cloudflare.com/realtime/realtimekit/platform/pricing/), [Core SDK](https://developers.cloudflare.com/realtime/realtimekit/humans/core/).

## Testes no celular
Roteiro completo: [VOZ.md](../reference/online/VOZ.md). Verifique sobretudo se WebAudio fica abafado quando liga microfone no iPhone. O botão Música gera apenas um tom sintético contínuo de diagnóstico, sem obra musical. Os efeitos são uma cópia de `src/street/sound.ts` com um getter de diagnóstico; o original continua intacto. Relatório indica indisponível quando o SDK/RTC não disponibiliza estatísticas, em vez de inventar latência.

## Dependências
RealtimeKit 2.2.0 fixado, lockfile versionado. npm audit: dois registros moderados para uma mesma causa transitiva, `uuid@8.3.2` [GHSA-w5hq-g745-h8pq](https://github.com/advisories/GHSA-w5hq-g745-h8pq), funções v3/v5/v6 com buffer fornecido. Nosso código não chama essas funções. Não forçamos downgrade/override incompatível. Zero alto/crítico na auditoria. Não afirmamos que a dependência inteira foi auditada independentemente.

## Piloto 2: falha de mídia
O código 0014 indica que o SDK não estabeleceu WebRTC; não significa PIN incorreto. A tela permite comparar **Via relay (TURN)** (padrão deste piloto após falhas repetidas) e **Automática**. A opção relay é o override documentado `forceRelay`, não contrata serviço TURN separado. Copie o relatório após uma falha: código do SDK, modo, etapa e últimos estados de sinalização/mídia permanecem acessíveis. Em caso de falha em ambas as opções, verifique o [pré-teste oficial](https://test.realtime.cloudflare.com/) e tente outra rede. [Documentação dos overrides](https://developers.cloudflare.com/realtime/realtimekit/humans/core/overrides/).

## Piloto 3: reprodução após a conexão
A rota TURN chegou a conectar no Android, mas o código anterior chamava o gerenciador opcional de playback do SDK sem habilitá-lo. Agora as faixas remotas são reproduzidas por elementos de áudio nativos, com mute local e tratamento de autoplay sem encerrar a sala. Dois testes unitários novos e regressão Chromium com SDK simulado (audio indefinido) passaram. Teste auditivo real permanece pendente.
