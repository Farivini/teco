# Teco — serviço privado de voz
Contrato: [VOZ-JOGO.md](../reference/online/VOZ-JOGO.md). Base 528ad9b; derivado do piloto 3 (token, timeout, remoção, alarme e eventos técnicos).

## Integração futura (Claude)
Worker `teco-voz` sem rota, sem workers.dev e sem Version URLs. O único export RPC público para Service Binding é `Voz`; HTTP retorna 404. O chamador valida identidade/lugar/sala, limita tentativas e não inclui voz na fila da partida. No futuro, em `server/wrangler.jsonc`, o responsável pela integração acrescentará:
```json
{"services":[{"binding":"VOZ","service":"teco-voz","entrypoint":"Voz"}]}
```
Métodos: `entrar({sala,membro,lugar})`, `sair({sala,membro})`, `encerrar({sala})`. Identificador de sala hexadecimal opaco (1–64 caracteres), UUID do membro, lugares 1–5. O retorno de entrada é `{ok:true,token,expira}` com expiração epoch ms ou `{ok:false,motivo:"cheia"|"teto"|"fora"}`. Não passe convite, nick, dados pessoais, segredo ou PIN. O SDK só entra no cliente quando solicitado; novo token deve ser requerido antes de expirar. Cada ciclo ocupado de sala tem uma reunião; reunião vazia é desativada e removida do estado. Se alguém voltar depois de vazia, cria nova reunião.

## Configuração (só após autorização de publicação)
- Criar app RealtimeKit **separado de produção**, não usar app do piloto. Configurar preset `teco_voice`, AUDIO_ROOM, áudio permitido, vídeo, tela, gravação, livestream, chat, transcrição, resumo, plugins e permissões administrativas negados. Validar o preset pelo painel antes de ligar a integração.
- Variáveis `RTK_ACCOUNT_ID` e `RTK_APP_ID` no painel do Worker (IDs não são segredo, mas sem dados reais neste repositório).
- Secret `RTK_API_TOKEN` no painel, somente conta necessária, permissão Realtime; não copiar para chat, arquivo ou git. Não foi cadastrado.
- Não publicar piloto, servidor ou Vercel como parte desta entrega. Não expor domínio do serviço de voz.
- Eventos estruturados somente nomes técnicos; desligados logs automáticos de pedidos e traces. Não armazena áudio nem token de participante; só ID técnico, reserva, expiração e lugar. O RTK retém metadados.

## Teto e falhas
Orçamento global em DO, transações atômicas. Reserva antecipada de 60 minutos (por mês UTC, inclusive atravessando meia-noite de virada); desconta tempo reservado mas não usado após exclusão confirmada. Tempo conta desde autorização, inclusive conexão muda, até confirmação da saída. Falha de remoção mantém a reserva e permite novas entradas enquanto ela estiver vigente e houver orçamento. Se qualquer reserva vencer sem saída confirmada, novas entradas recebem `fora` até a reconciliação; `teto` é exclusivo para falta de orçamento. Não representa valores de faturamento do provedor; o limite de 9.000 é de autorização do serviço e não garante limite da fatura da conta toda. A expiração de token não termina conexão já estabelecida; o alarme remove participante e tenta novamente em caso de indisponibilidade. Uma indisponibilidade prolongada do provedor/alarme pode gerar minutos adicionais antes de remoção; excedente contabilizado no fechamento. POST de criação ambíguo é reconciliado por título aleatório antes da nova reunião; consulta vazia após janela de 2 minutos libera sala sem tokens. É preciso validar comportamento real em homologação.

## Testes locais
`npm ci --ignore-scripts`; `npm run check`; `npm test` (dry-run e testes de unidade + RPC via workerd local com RTK falso); `npm audit --audit-level=high`. Sem credencial real, sem publicação. Teste RPC confirma chamada pela Service Binding, armazenamento SQLite, saída e HTTP 404. O tempo de 8s é por requisição externa; chamadas simultâneas a membros diferentes não compartilham fila de rede, exceto a criação inicial única. Não foram testados RTK real, áudio de celulares, falha real de rede/alarme ou cobrança. No piloto 3 o áudio real já passou em dois aparelhos, mas não neste serviço.
