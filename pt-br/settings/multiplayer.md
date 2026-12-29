# Multiplayer

Compartilhe uma nova sessão de Conversation, Roleplay ou Game mode com amigos. Cada um executa o próprio Marinara. Só o anfitrião precisa de uma conta de IA para as respostas. Você pode usar um chat existente para a configuração, mas as mensagens, notas e memórias dele continuam privadas.

> **Aviso:** Jogue apenas com pessoas em quem você confia. O anfitrião pode ver o seu endereço de rede, guardar o que você compartilha e enviar esse conteúdo aos serviços de IA dele. Nunca compartilhe dados de login, chaves de API ou informações pessoais, nem instale um arquivo, extensão ou cliente de um anfitrião.

## Ative o multiplayer

1. Defina `MULTIPLAYER_ENABLED=true` no arquivo `.env` do Marinara de cada jogador. Só o valor exato `true` funciona. Para encontrar o arquivo, veja [Editar o arquivo .env](../CONFIGURATION.md#edit-the-env-file).
2. Reinicie cada Marinara.
3. Abra **Settings → Advanced → Multiplayer** (Configurações → Avançado → Multiplayer). Leia o aviso e selecione **Enable multiplayer** (ativar o multiplayer).

O multiplayer vem desligado por padrão. Esses passos disponibilizam os controles. Ninguém se conecta até você hospedar ou entrar.

<a id="prepare-the-hosts-https-address"></a>

## Prepare o endereço HTTPS do anfitrião

Escolha um nome que os Engines dos convidados consigam acessar e uma porta separada para a sala, como `7861`. Permita que os jogadores acessem essa porta pelo firewall. Mantenha a porta normal do Marinara privada. Marinara não encaminha portas para você.

O anfitrião precisa de um certificado para esse nome emitido por uma autoridade em que os Engines dos convidados confiem. Se os seus `SSL_CERT` e `SSL_KEY` atuais já atendem aos dois requisitos e `MULTIPLAYER_SSL_CERT` e `MULTIPLAYER_SSL_KEY` estão vazios, pule para [Hospede uma sala](#host-a-room).

Por exemplo, se você usa Tailscale, conecte todos os computadores que executam Marinara à mesma rede privada do Tailscale. Ative MagicDNS e HTTPS nas [configurações de DNS do Tailscale](https://tailscale.com/docs/how-to/set-up-https-certificates). Emitir um certificado coloca o nome completo do dispositivo do anfitrião em um registro público.

1. Abra um terminal em uma pasta privada no anfitrião. Substitua `host.example.ts.net` pelo nome completo do anfitrião no Tailscale e execute o [comando de certificado](https://tailscale.com/docs/reference/tailscale-cli#cert).

   ```bash
   tailscale cert --cert-file=room.crt --key-file=room.key host.example.ts.net
   ```

2. Defina os dois caminhos no arquivo `.env` do anfitrião. Substitua os exemplos pelos caminhos completos dos seus arquivos. Mantenha a chave privada no anfitrião.

   ```text
   MULTIPLAYER_SSL_CERT=/path/to/room.crt
   MULTIPLAYER_SSL_KEY=/path/to/room.key
   ```

3. Reinicie o Marinara do anfitrião. Use o mesmo nome completo no endereço da sala, por exemplo `https://host.example.ts.net:7861`.

Essas duas configurações valem só para a sala. Quando ambas estão vazias, a sala usa `SSL_CERT` e `SSL_KEY`. Definir apenas uma impede a hospedagem. Renove o certificado antes de ele vencer. Reinicie Marinara e envie um novo convite quando o certificado mudar.

<a id="host-a-room"></a>

## Hospede uma sala

1. Selecione **Create shared session** (criar sessão compartilhada) ou **Play together** (jogar juntos). Revise a configuração, o seu nome de exibição e o texto da persona que você compartilha.
2. Informe **Your multiplayer HTTPS address** (o seu endereço HTTPS do multiplayer) e uma senha separada para a sala. Use pelo menos 12 caracteres. Espaços no início e no fim não contam.
3. Selecione **Start hosting** (começar a hospedar). Isso abre a porta da sala.
4. Abra **Players** (jogadores) e selecione **Copy invite code** (copiar o código de convite). Envie o código aos convidados. Envie a senha separadamente.
5. Confira cada pedido em **Players**. Revise o personagem do jogador e selecione **Approve** (aprovar) para compartilhar o histórico da sala.

Os convites expiram depois de 30 minutos. **Replace invitation** (substituir o convite) e **Revoke invitation** (revogar o convite) impedem que novos convidados usem o código antigo. Para desconectar um convidado admitido, selecione **Remove player** (remover jogador). Uma sessão de convidado dura até 12 horas.

## Entre em uma sala

1. Abra **Join session** (entrar na sessão) no seu próprio Marinara. Cole o código em **Invite code** (código de convite) e selecione **Review invitation** (revisar o convite).
2. Confira o nome da sala. Compare **Host fingerprint** (impressão digital do anfitrião) com o anfitrião por um canal confiável. Marinara verifica a cadeia de certificados, o nome do host e a impressão digital antes de enviar a senha.
3. Informe a senha da sala e revise o nome de exibição e o texto da persona que você compartilha.
4. Selecione **Request to join** (pedir para entrar). A sala abre quando o anfitrião aprova você.

Se o convite falhar, confira o [endereço e o certificado da sala](../TROUBLESHOOTING.md#multiplayer-connection-or-turn-problems). O APK para Termux não pode entrar como convidado, e Marinara no próprio celular não tem multiplayer.

<a id="play-game-mode-as-a-party"></a>

## Jogue Game mode em equipe

1. Como anfitrião, revise a equipe em **Players** e selecione **Start game** (iniciar o jogo). Companheiros de IA são opcionais.
2. Como convidado, abra **Game status** (status do jogo) para conferir o personagem, a bolsa, as missões da equipe e os lugares descobertos. Selecione um item, habilidade, destino ou ação sugerida para adicioná-lo ao rascunho. **Roll dice** (rolar os dados) inicia uma rolagem editável em um rascunho vazio.
3. Antes de enviar, abra **Character** (personagem) para editar a **Character sheet** (ficha de personagem) ou gerenciar **Your bag** (sua bolsa). Veja [Gerencie o seu personagem](#manage-your-character).
4. Escolha **Submit action** (enviar a ação) ou **Pass** (passar). O anfitrião também pode jogar pela **Game screen** (tela do Game). Use **Edit action** (editar a ação) para mudar a jogada enquanto a equipe ainda decide.

O Game Master resolve a rodada quando todos estão prontos. Novos jogadores e mudanças de persona passam a valer na próxima rodada. Se alguém desconectar, o anfitrião pode esperar, escolher **Record pass** (registrar passe) para esse jogador ou escolher **Remove player**.

O anfitrião controla as respostas automáticas, **Pause session** (pausar a sessão) e **Resume session** (retomar a sessão). O limite padrão é de 100 turnos de geração por sessão de hospedagem. Um turno de grupo ou a preparação do jogo pode fazer várias chamadas ao modelo.

Se uma rodada parar no meio, o jogo espera pelo anfitrião. **Try the round again** (tentar a rodada de novo) reutiliza as ações enviadas quando o Game Master ainda não respondeu. Caso contrário, **Resume session** inicia a próxima rodada.

Escolha **Leave** (sair) para desconectar como convidado ou **Stop hosting** (parar de hospedar) para encerrar a sala para todos. Desligar o multiplayer ou reiniciar o Engine encerra a conexão ativa dele. Marinara nunca se reconecta automaticamente depois de reiniciar.

<a id="manage-your-character"></a>

### Gerencie o seu personagem

Como convidado, você pode fazer mudanças entre turnos enquanto a equipe decide o que fazer. Depois de enviar ou passar, espere a próxima rodada. Durante uma luta, use os controles de combate.

- Em **Character sheet**, mude a descrição, classe, habilidades, pontos fortes ou fraquezas. Selecione **Save sheet** (salvar a ficha). Isso muda o personagem neste jogo.
- Em **Character progression** (progressão do personagem), selecione um campo e um valor, depois selecione **Apply change** (aplicar alteração). As opções dependem do conjunto de regras e do nível do personagem.
- Em **Your bag**, escolha um item. Você pode renomeá-lo ou dividir uma pilha. Para compartilhar um item simples, defina **Quantity** (quantidade), escolha um jogador e selecione **Give** (dar). Para dar equipamento, tire-o e desvincule-o primeiro. Escolha um jogador e selecione **Offer** (oferecer).
- Quando alguém oferecer equipamento a você, selecione **Accept gear** (aceitar equipamento) ou **Decline** (recusar). Um item que parece inofensivo ainda pode causar dano quando você o aceita. A oferta expira quando um dos dois envia uma ação ou passa.
- As regras do jogo decidem quais itens você pode equipar, vincular ou ativar. Essas mudanças deixam o turno em aberto.
- **Use and submit turn** (usar e enviar o turno) gasta o item ou uma carga imediatamente e informa ao Game Master o que aconteceu. Você não pode editar essa jogada depois. Para descrever uma jogada primeiro, escolha o item em **Game status**.

### Mova-se e lute em equipe

- Em **Game status**, abra **Party map** (mapa da equipe) e escolha um lugar descoberto. Isso adiciona uma proposta de viagem ao rascunho. O Game Master decide aonde a equipe vai quando a rodada termina.
- Em uma luta, espere o turno do seu personagem. Selecione uma ação e siga as instruções para escolher um alvo ou um quadrado. Se você perder a conexão, o anfitrião pode assumir. Quando voltar, confira de quem é o turno antes de agir.
- Abra **Party minigames** (minijogos da equipe) para jogar **Match the runes** (combine as runas) ou **Pick the lock** (abra a fechadura). Todos recebem o mesmo desafio naquela rodada. Para um **Quick-time event** (evento de reação rápida), inicie o cronômetro quando quiser começar. Selecione **Submit result as my action** (enviar resultado como minha ação) para enviar o resultado ao Game Master. Isso usa o seu turno.

<a id="share-a-scene"></a>

## Compartilhe uma cena

1. Abra **Shared scene** (cena compartilhada) na sala. Para permitir que jogadores compartilhem prévias, o anfitrião seleciona **Allow guests to replace the shared scene** (permitir que convidados substituam a cena compartilhada).
2. Escolha um arquivo de imagem ou áudio de até 24 MB. O anfitrião também pode escolher um vídeo. Confira a prévia antes de compartilhar. O áudio dura até 5 segundos, e um vídeo em loop sem som cobre os primeiros 3 segundos.
3. Selecione **Share with everyone** (compartilhar com todos). Qualquer pessoa na sala, inclusive jogadores que entrarem depois, pode abrir a prévia. Selecione **Play** (reproduzir) para ouvir o áudio ou iniciar um loop.
4. Para remover a prévia, quem a enviou ou o anfitrião seleciona **Clear for everyone** (limpar para todos).

O arquivo original fica no seu dispositivo. O Engine do anfitrião mantém uma prévia até alguém substituí-la, limpá-la ou parar de hospedar. Marinara deixa as prévias fora do histórico do chat e das solicitações à IA.

<a id="what-works-in-a-shared-room"></a>

## O que funciona em uma sala compartilhada

Tudo roda no Engine do anfitrião. Um convidado nunca executa um comando ou código no próprio Engine para a sala, e, se a sala não permitir um comando, ele não é executado e a caixa de mensagem explica o motivo.

| Recurso | Em uma sala compartilhada |
| --- | --- |
| Mensagens e `/send` | Todo jogador pode publicar. `/send` publica sem uma resposta automática. No Game mode, as publicações entram na rodada. |
| `/roll`, `/r`, `/dice` | Todo jogador pode rolar dados. O resultado aparece com o nome dele. No Game mode, uma rolagem conta como a ação daquele jogador na rodada. |
| Gerar e `/trigger` | Todo jogador pode pedir uma resposta em Conversation e Roleplay. O Game mode não tem um acionamento separado: a rodada é resolvida quando todos estão prontos. |
| Outros comandos de barra | Não disponíveis. |
| Chats em grupo | O anfitrião escolhe os personagens de IA. `{{user}}` significa a persona do anfitrião, não o último convidado que falou. |
| Agendamentos de Conversation | Só o anfitrião os executa. Eles pausam quando nenhum jogador é visto por 45 segundos e nunca rodam no Game mode. |
| Memórias, mudanças de agendamento, reações | Ficam no chat desta sala. Nunca mudam as memórias de um personagem em outros chats. |
| Notas, sussurros e máscaras de Roleplay | Notas privadas continuam privadas. Um sussurro aparece só para o jogador a quem se destina, mas o anfitrião ainda armazena o sussurro. Os convidados veem só a expressão de uma máscara, nunca a verdade. Os agentes nunca leem sussurros nem a verdade por trás de uma máscara. |
| Cenas entre chats e lembretes do navegador | Não disponíveis. Descreva uma cena no chat ou use os agendamentos de Conversation. |
| Lorebooks | Só os livros que o anfitrião anexou à sala. Lorebooks globais e memórias de outros chats ficam de fora. |
| Trackers, resumos e estado do Game | Os jogadores veem apenas as partes públicas. Raciocínio oculto, prompts de depuração e notas privadas do Game Master ficam com o anfitrião. |
| Ações, fichas e bolsas do Game | Cada convidado vê os próprios atributos e a própria bolsa, as missões públicas e os lugares descobertos. Veja [Jogue Game mode em equipe](#play-game-mode-as-a-party). |
| Combate | O anfitrião executa a luta. Cada convidado comanda o próprio personagem e só pode agir no próprio turno. |
| Respostas sugeridas e dados | Selecionar uma resposta sugerida (Conversation e Roleplay) ou usar o seletor de dados (todos os modos) preenche o rascunho para você conferir antes de enviar. |
| Ferramentas personalizadas, extensões e dispositivos | Um convidado não pode executar o código de outro jogador, usar recursos do dispositivo como feedback tátil nem instalar pacotes por um convite. |

Cada mensagem de texto pode ter até 8.000 caracteres. Não há um limite fixo para quantas pessoas ou personagens de IA entram, mas uma sala grande depende do computador e da rede do anfitrião e da janela de contexto do modelo.

## Guias relacionados

- [Visão geral das configurações](settings-overview.md#the-advanced-tab)
- [Referência de configuração do servidor](../CONFIGURATION.md#optional-multiplayer)
- [Servir por HTTPS](../REMOTE_ACCESS.md#serving-over-https)
- [Solução de problemas: conexão ou turnos do multiplayer](../TROUBLESHOOTING.md#multiplayer-connection-or-turn-problems)
