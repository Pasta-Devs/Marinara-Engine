# Solução de problemas do Marinara Engine

Encontre o seu sintoma e siga a solução. A maioria dos problemas some depois que você reinicia Marinara.

- **Aplicativo para computador:** escolha **Quit Marinara Engine** (sair do Marinara Engine) no menu do ícone da bandeja e inicie o aplicativo de novo. Em um ambiente gráfico do Linux sem ícones na bandeja, pressione <kbd>Ctrl</kbd>+<kbd>Q</kbd> na janela.
- **Aplicativo Android, aplicativo para iPhone e iPad:** deslize-o para fora da lista de aplicativos recentes e abra-o de novo. Se o aplicativo estiver conectado a outro dispositivo, reinicie Marinara nesse dispositivo.
- **Outras instalações:** use o inicializador (`start.bat`, `start.sh` ou `start-termux.sh`).

## Primeiras tentativas

1. Recarregue a página de forma forçada: <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd> no Windows ou no Linux, <kbd>⌘</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd> no Mac.
2. Olhe o console do servidor (a janela de terminal que roda Marinara) e procure linhas de erro em vermelho. Elas costumam apontar o problema de verdade. Se o servidor estiver rodando em outro lugar (um NAS, um VPS ou no Docker), abra **Settings → Advanced → Open console** (Configurações → Avançado → abrir console) para ler as mesmas linhas no aplicativo. O aplicativo para computador não tem janela de console. Ele grava as linhas em `logs/server.log`, na [pasta de dados](installation/desktop-app.md#find-your-data-and-settings) dele.
3. Para pedir ajuda, ative antes o **Debug mode** (modo de depuração). Veja [Onde buscar mais ajuda](#get-more-help).

<a id="my-character-does-not-reply"></a>

## O meu personagem não responde

Confira estes pontos, nesta ordem.

1. Procure um aviso (uma mensagem curta no topo da tela). Ele costuma dizer qual é o problema. Veja [Erros de conexão e de geração](#connection-and-generation-errors).
2. Confira se o chat tem uma conta e um modelo: abra **Chat settings** (configurações do chat) e olhe a conexão. Se não houver nenhuma, adicione uma conta em **Connections** (Conexões). Veja [Conectando a um provedor de IA](connections/connecting-to-a-provider.md).
3. Confira se a chave de API está correta e se a conta tem crédito. Uma chave errada ou um saldo zerado são causas comuns.
4. Confira o nome do modelo e, no caso de um servidor local como o Ollama ou o LM Studio, se o servidor está rodando.
5. Envie a mensagem de novo ou escolha outro modelo.

Se nada ajudar, ative o **Debug mode** e leia o console do servidor. Veja [Onde buscar mais ajuda](#get-more-help).

<a id="app-not-loading-on-mobile--another-device"></a>

## O aplicativo não carrega no celular / em outro dispositivo

Um celular, tablet ou outro computador não consegue abrir Marinara. Para os passos de configuração, veja [Acesso por um celular ou tablet](REMOTE_ACCESS.md#access-from-a-phone-or-tablet).

Na maioria das vezes, é uma destas três coisas:

- **Endereço.** O tempo de espera da página se esgota. O servidor escuta em `127.0.0.1` (só este computador), a menos que `HOST=0.0.0.0` esteja definido. Os inicializadores fazem isso. Com `pnpm start` ou o aplicativo para computador, defina você mesmo. Para o aplicativo para computador, veja [Permitir que outros dispositivos se conectem](installation/desktop-app.md#let-other-devices-connect). Para Docker, publique a porta: veja [Abrir Marinara em outro dispositivo](installation/containers.md#open-marinara-from-another-device). Um Marinara que roda no aplicativo Android ou no aplicativo para iPhone e iPad responde só àquele aplicativo.
- **Rede.** Os dois dispositivos precisam estar na mesma rede Wi-Fi, e nenhum firewall pode bloquear a porta. A porta padrão é `7860`, ou o valor da sua `PORT`.
- **Login.** A página diz **Access blocked** (acesso bloqueado) ou retorna **403**. Configure um login com o código de configuração de uso único do log do servidor, ou em **Settings → Advanced → Access** (Configurações → Avançado → Acesso). Veja [Opção 1: login](REMOTE_ACCESS.md#option-1-login-recommended). Se `IP_ALLOWLIST` estiver definido, adicione o endereço do dispositivo à lista ou remova essa configuração: um dispositivo que não está na lista recebe **403** mesmo com um login.

Outras causas:

- **Proxy ou túnel na mesma máquina.** Um proxy reverso ou um túnel na mesma máquina precisa do login e precisa acrescentar um cabeçalho de encaminhamento como `X-Forwarded-For`. O nginx e o HAProxy não acrescentam um por padrão; veja [Acrescentar um cabeçalho de encaminhamento](REMOTE_ACCESS.md#add-a-forwarding-header). O tráfego direto do Tailscale é confiável por padrão. Os acessos pelo Tailscale Serve ou Funnel contam como encaminhados por um proxy e precisam do login. O tráfego da ponte Docker no mesmo host só é confiável enquanto nenhum login, `IP_ALLOWLIST` ou `TRUSTED_AUTH_PROXY` estiver definido.
- **Nome personalizado para este computador.** Um acesso por um nome mapeado para `127.0.0.1` em `/etc/hosts` conta como encaminhado por um proxy. Use `localhost`, `127.0.0.1`, o nome de host da máquina ou um nome `*.localhost`.
- **Senhas erradas demais.** Espere 15 minutos e depois entre. Esqueceu a senha? Execute `node scripts/reset-login.mjs` na pasta do Marinara, no computador que roda Marinara. No Docker, execute `docker exec <container> node scripts/reset-login.mjs`. Reiniciar o servidor também permite tentar de novo.
- **Host da requisição não confiável.** Para um domínio público ou de proxy reverso, adicione o nome de host exato a `TRUSTED_HOSTS` no `.env`. Endereços IP diretos continuam aceitos.
- **Pedido de login em um nome local.** Um dispositivo em `IP_ALLOWLIST`, no Tailscale ou liberado por uma chave de [liberação para redes privadas](REMOTE_ACCESS.md#private-network-bypass-reference) só pula a senha quando abre Marinara por um endereço IP, pelo próprio nome deste computador ou por um nome em `TRUSTED_HOSTS`. Outros nomes `.local`, `.home.arpa` e de rótulo único precisam do login. Abra Marinara pelo endereço IP ou acrescente o nome a `TRUSTED_HOSTS` no `.env`. No Docker, acrescente o nome de LAN que você usa. O log do servidor mostra o dispositivo e o nome.
- **Segredos de administrador errados demais.** Depois de 10 segredos de administrador errados diferentes em 15 minutos, as ações arriscadas desse dispositivo falham com **429 Too Many Requests**. Espere 15 minutos, ou reinicie o servidor, e depois digite o segredo certo em **Admin access** (acesso de administrador).
- **Ações arriscadas bloqueadas** (backups, limpeza de dados, atualizações) nesse dispositivo. Crie um segredo de administrador no próprio computador do servidor e salve-o no outro dispositivo. Veja [Acesso de administrador](REMOTE_ACCESS.md#admin-access-and-privileged-actions).
- <a id="installing-as-a-pwa-on-android-chrome-fails-behind-a-login"></a>**O Chrome no Android não instala Marinara como aplicativo quando há um login.** Use um endereço HTTPS, entre na conta e recarregue depois de atualizar Marinara. O aplicativo solicita o manifesto com credenciais, então o login pode continuar ativado. Se a instalação ainda estiver indisponível, confira se o proxy entrega `/manifest.json` como JSON, e não como uma página de login ou um erro.

Veja [Acesso remoto](REMOTE_ACCESS.md) e as [Perguntas frequentes](FAQ.md). Se você ficou bloqueado depois de uma atualização, veja [Bloqueado depois de atualizar](REMOTE_ACCESS.md#locked-out-after-updating).

## Salvamento bloqueado ou configurações que não permanecem

Um salvamento parece funcionar, mas volta atrás quando você recarrega a página. A proteção contra requisições de outros sites (CSRF) está bloqueando o salvamento porque não confia neste endereço de navegador. Você vê uma faixa vermelha avisando que os salvamentos vão falhar em silêncio, ou um aviso com o título **Save blocked: missing CSRF header**, **Save blocked: cross-site request rejected** ou **Save blocked: origin not trusted**.

O loopback, os endereços de rede privada, o Tailscale e a ponte Docker são confiáveis automaticamente. Isso acontece principalmente em um IP público ou em um nome de domínio. Adicione o endereço a `CSRF_TRUSTED_ORIGINS` no `.env`, separando os endereços por vírgulas. A faixa tem um botão **Copy** (copiar) que preenche a linha. Não é preciso reiniciar.

```bash
CSRF_TRUSTED_ORIGINS=http://203.0.113.10:7831,https://chat.example.com
```

<a id="connection-and-generation-errors"></a>

## Erros de conexão e de geração

Os erros de geração aparecem como um aviso no topo da tela. Ele mostra o motivo e fica visível tempo suficiente para você copiar o texto.

| Mensagem ou sintoma | Solução |
| --- | --- |
| **No API connection configured for this chat** | O chat não tem conta. Adicione uma em **Connections** e depois escolha-a para o chat. Veja [Conectando a um provedor de IA](connections/connecting-to-a-provider.md). |
| O modelo não aceita um parâmetro | Abra **Chat settings → Advanced parameters** (configurações do chat → parâmetros avançados) e desligue o botão liga/desliga ao lado do parâmetro que o aviso indica. |
| O modelo diz que um parâmetro é obrigatório | Ligue o botão liga/desliga desse parâmetro. |
| **This model's chat template needs user and assistant messages to take turns** | Alguns modelos locais, como os modelos baseados no Mistral no llama.cpp, precisam de mensagens alternadas. Marinara junta as mensagens seguidas e tenta mais uma vez. Se o erro continuar, defina **Post-processing messages** (pós-processamento de mensagens) como **Single user message** (uma única mensagem do usuário) em **Chat settings → Advanced parameters**, ou sirva o modelo com um template de chat menos rígido. |
| **The AI returned an empty response. Try sending your message again.** | Envie de novo. Se continuar acontecendo, teste outro modelo ou outra conta. |
| **The model declined this request** | O modelo se recusou a escrever esta resposta. No Game mode, veja [O modelo recusa um turno](game/getting-started.md#the-model-declines-a-turn). Nos outros modos, tente de novo e depois tente outro modelo, preset ou card de personagem. |
| **A generation is already in progress for this chat** | Uma resposta ainda está em streaming. Espere ou clique em **Stop** (parar) e depois tente de novo. |
| **No connections are marked for the random pool** | O chat usa **Shuffle** (sortear), mas nenhum modelo está no conjunto. Escolha **Add to Shuffle** no menu **⋯** de um modelo ou escolha um modelo para o chat. Veja [Shuffle](connections/organizing-connections.md#shuffle). |
| Toda mensagem falha com um erro de rede, e o seu computador só chega à internet por um proxy | Informe o proxy a Marinara. Veja [Proxy HTTP de saída](CONFIGURATION.md#outbound-http-proxy). |

## Depois de uma atualização

Problemas logo depois de uma atualização, primeiro em palavras simples:

- A tela fica em branco ou parece antiga: veja [Tela em branco, desatualizada ou com aparência antiga](#blank-stale-or-old-looking-screen) e [Página em branco ou JavaScript servido como HTML depois de uma atualização](#blank-page-or-javascript-served-as-html-after-an-update).
- Chats ou presets parecem ter sumido: veja [Os dados parecem ter sumido depois de uma atualização](#data-seems-missing-after-an-update). Os seus dados quase sempre continuam no disco.
- Os chats parecem vazios depois que você voltou para uma versão anterior: veja [Os chats não mostram mensagens depois de trocar para uma versão anterior](#chats-show-no-messages-after-switching-to-an-older-version).

<a id="blank-stale-or-old-looking-screen"></a>

### Tela em branco, desatualizada ou com aparência antiga

O servidor está rodando, mas o navegador mostra uma página em branco, ou o aplicativo parece antigo depois de uma atualização. O navegador guarda uma cópia em cache do aplicativo web.

1. Recarregue a página de forma forçada.
2. Se isso não resolver, abra **Settings → Advanced → Server & updates** (Configurações → Avançado → Servidor e atualizações) e clique em **Refresh app** (atualizar o aplicativo).

O **Refresh app** recarrega a versão atual da página e mantém os seus dados. Veja [Atualizar o aplicativo no navegador](UPGRADING.md#refresh-the-app-in-your-browser).

<a id="blank-page-or-javascript-served-as-html-after-an-update"></a>

### Página em branco ou JavaScript servido como HTML depois de uma atualização

Um erro como "Failed to load module script" com o tipo `text/html` significa que o navegador pediu um arquivo JavaScript que falta na compilação. Excluir os seus dados não resolve.

1. Pare o servidor.
2. Execute `start.bat`, `start.sh` ou `start-termux.sh` de novo. O inicializador recompila os arquivos incompletos do cliente antes de iniciar. Em uma instalação manual, execute antes `pnpm build` na raiz do repositório.
3. Se a página continuar em branco, faça uma recarga forçada ou tente uma janela anônima.

Se ainda falhar, informe a URL completa do arquivo que falhou, o status HTTP, o Content-Type e a primeira linha da resposta, junto com a saída do inicializador.

<a id="data-seems-missing-after-an-update"></a>

### Os dados parecem ter sumido depois de uma atualização

Não exclua nenhuma pasta de dados. Marinara guarda os dados ativos em uma pasta `storage` dentro da pasta de dados dele. Procure `storage` em `packages/server/data/` e em `data/`. O aplicativo para computador tem a pasta de dados dele [em outro lugar](data/where-data-is-stored.md#find-the-data-folder). O servidor mostra na inicialização as pastas que ele resolveu.

<a id="chats-show-no-messages-after-switching-to-an-older-version"></a>

### Os chats não mostram mensagens depois de trocar para uma versão anterior

As versões mais novas do Marinara armazenam os registros de cada chat (mensagens, swipes, memórias, imagens) em arquivos próprios, o que torna o salvamento de chats longos mais rápido. As versões antigas não conseguem ler esse layout, então os chats parecem vazios. Os dados continuam no disco.

Marinara bloqueia os downgrades evidentes. O inicializador pula uma atualização automática que instalaria uma versão incompatível, e o atualizador dentro do aplicativo mostra um erro que aponta para cá.

Se você atualizou e depois voltou para uma versão anterior, restaure o backup que fez antes da atualização. Veja [Como voltar para uma versão anterior](UPGRADING.md#downgrading-to-an-older-version), que também explica os formatos de armazenamento.

O comando abaixo funciona só para dados abaixo do formato de armazenamento 8. Ele converte a estrutura dos arquivos de chat:

1. Pare o servidor do Marinara.
2. Na pasta do Marinara, execute:

   ```bash
   node scripts/protect-launcher-data.mjs unshard
   ```

3. Troque para a versão anterior e inicie-a.

O comando reconstrói o layout de arquivo único a partir dos arquivos por chat. Nada é excluído. Os arquivos por chat ficam em pastas chamadas `<table>.post-unshard-<timestamp>`, e os originais `.pre-shard` que existirem também ficam. Quando você atualizar de novo, Marinara converte os seus dados de volta.

No Docker ou no Podman, os dados ficam no volume `marinara-data`. Pare o contêiner, execute o comando abaixo e depois inicie a imagem anterior:

```bash
docker compose run --rm marinara node scripts/protect-launcher-data.mjs unshard
```

## Problemas de instalação e de inicialização

### Desktop: o heap do JavaScript fica sem memória ao verificar os tipos do cliente

A compilação para e diz `The client type-check needs about 2.5 GiB of Node.js heap`. O limite no seu `NODE_OPTIONS` é pequeno demais, e a compilação mantém um limite que você definiu. Aumente `--max-old-space-size` para 2560 ou mais. Se `NODE_OPTIONS` tiver `--max-old-space-size-percentage`, aumente essa opção, porque ela tem prioridade sobre a outra. Ou remova as duas opções. Depois execute o inicializador de novo. Os seus dados não são afetados.

### O servidor não volta após Restart server

Inicie Marinara com `start.bat`, `start-local.bat`, `start.sh`, `start-termux.sh` ou `pnpm start`. Esses comandos mantêm o servidor ligado ao inicializador e iniciam um substituto depois que o processo antigo termina. O reinício pelo aplicativo fecha as conexões que ficaram abertas após quatro segundos e força a saída após oito. Uma saída forçada pode interromper gravações pendentes. Execuções diretas com `node` e os processos que monitoram arquivos durante o desenvolvimento não são substituídos: pare e reinicie esses processos você mesmo. No Docker, a imagem oficial inicia o novo servidor no mesmo contêiner. No Windows, pressione <kbd>Ctrl</kbd>+<kbd>C</kbd> no console do inicializador e espere **Shutdown complete** (desligamento concluído) antes de fechá-lo.

Não inicie um segundo servidor com a mesma pasta de dados enquanto o primeiro ainda estiver rodando. Pare antes um processo que tenha sobrado.

<a id="browser-opens-before-startup-finishes"></a>

### O navegador abre antes de a inicialização terminar

Atualize e reinicie pelo inicializador. Ele só abre o navegador depois que o servidor informa que está pronto. Se a inicialização falhar, nenhuma aba abre, então guarde o erro do terminal. Para abrir o aplicativo por conta própria, defina `AUTO_OPEN_BROWSER=false`.

### Windows: erro de EPERM ou de assinatura do corepack ao instalar o pnpm

O pnpm é o gerenciador de pacotes que Marinara usa para instalar o próprio código. `EPERM: operation not permitted` ou um erro de assinatura do corepack significa que o corepack não conseguiu escrever na pasta de instalação do Node. Tente uma solução e depois execute o inicializador de novo:

1. Clique com o botão direito no terminal, escolha **Run as administrator** (executar como administrador) e execute o inicializador.
2. Instale o pnpm por conta própria: `npm install -g pnpm@12.15.0`
3. Em um terminal de administrador, atualize o corepack: `npm install -g corepack`

### Erro de versão do pnpm, ou `'pnpm' is not recognized`

Marinara usa o pnpm 12.15.0. O inicializador obtém a versão certa para você, e não é preciso substituir antes um pnpm global mais antigo. Atualize Marinara (`git pull` na pasta dele, se o inicializador não conseguir) e depois execute o inicializador de novo. Se ainda falhar, instale a versão exata e execute o inicializador de novo:

```bash
npm install -g pnpm@12.15.0
```

### Linux: ERR_PNPM_ENAMETOOLONG durante a instalação

Uma instalação antiga deixou caminhos de pasta longos demais. Na pasta do Marinara, execute:

```bash
rm -rf node_modules .pnpm .pnpm-store
```

Depois execute `./start.sh` de novo. Em uma instalação manual, execute `pnpm install`.

## Problemas com o Built-in model

O **Built-in model** (modelo embutido) roda no seu computador, sem chave de API. Algumas mensagens de erro o chamam de sidecar. Para a configuração, veja [Como configurar o Built-in model](connections/local-model.md).

- **Sidecar runtime install is disabled.** No seu próprio computador, defina `SIDECAR_RUNTIME_INSTALL_ENABLED=true` no `.env`. A partir de outro dispositivo, salve antes o seu segredo de administrador em **Settings → Advanced → Server & updates → Admin access**.
- **O download ou a configuração do modelo falha a partir de outro dispositivo** (um endereço de rede ou o Docker). Talvez o segredo de administrador também seja necessário. No seu próprio computador, não é.
- **Diferença de tamanho ou de SHA-256** em um arquivo integrado do llama.cpp, do MLX ou do uv. Marinara recusou o arquivo antes de usá-lo. Atualize ou reinstale Marinara e tente de novo. Não descompacte, edite nem contorne o arquivo.

## Memória e resumos

### O Memory recall não recupera nada

O **Memory recall** procura mensagens anteriores que não cabem mais no prompt e insere as mais relevantes de volta. Enquanto o chat inteiro cabe na janela de contexto, ele não acrescenta nada. Veja [O que o Memory recall acrescenta](agents/memory.md#what-memory-recall-adds).

1. Abra **Chat settings → Memory recall** e confirme que **Enable memory recall** está ligado.
2. Abra **Access memories for this chat**. Em **Memories for this chat**, olhe o status de cada trecho.
3. **Waiting for vector** significa que a lembrança ainda está sendo processada. Espere e depois converse de novo.
4. **Embedding unavailable** significa que nenhuma fonte de embedding funciona. Configure uma conta de embedding ou deixe o modelo embutido carregar. Para usar uma mesma fonte em todos os chats, escolha-a na tarefa **Embeddings**, na aba **Jobs** (tarefas) de **Connections**.

Uma lembrança só é criada depois de pelo menos 5 mensagens novas. A recuperação mostra só as lembranças que combinam bem com a sua mensagem nova, então ela pode não retornar nada mesmo quando há lembranças.

<a id="advanced-memory-says-scenes-need-attention"></a>

### O Advanced memory avisa que há cenas precisando de atenção

Um pontinho que não pisca no botão **Chat settings**, ou um aviso de que o Advanced memory encontrou problemas, significa que algumas memórias de cena estão pouco claras, desatualizadas ou faltando.

1. Abra **Chat settings → Memory recall** ou clique em **Fix** (corrigir) no aviso.
2. Clique em **Fix**. Ele conserta todas as cenas que puder com o Helper model (modelo auxiliar) e nunca altera resumos que você editou.
3. Selecione o número de cada cena em **need your review** (precisam da sua revisão), confira o texto e os personagens dela em **Access memories for this chat** e clique em **Save correction** (salvar correção).

Se o **Fix** parar com um erro, confira a conta do Helper model e depois clique em **Resume processing** (retomar o processamento) ou em **Fix** de novo. Veja [Corrigir problemas de memória](agents/advanced-memory.md#fixing-memory-problems).

### Os resumos não estão sendo gerados

Os resumos precisam de uma conta de texto funcionando.

- Roleplay: abra **Chat settings → Chat summary**, confirme que há uma conta definida e use **Backfill summary** para colocar um chat antigo em dia.
- Conversation: abra **Automatic summarization** e use **Backfill** para repetir os dias que falharam.
- Se o chat exige aprovação de escrita dos agentes, um resumo gerado por IA fica aguardando a sua revisão.
- Um resumo que falha sempre, por exemplo por causa de uma chave de API inválida, é repetido mais tarde. Conserte a conta e depois use **Backfill**.

## Problemas com agentes para download

- **O Agent organizer não consegue acessar o catálogo.** Os agentes instalados continuam funcionando offline. Verifique se o computador que executa o servidor consegue acessar o catálogo de [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) em `raw.githubusercontent.com` por HTTPS. Quando a conexão voltar, clique em **Try again** (tentar de novo) ou escolha **Refresh catalog** (atualizar catálogo).
- **Um mapa ou uma chamada instalada não aparece.** Feche Marinara por completo e inicie de novo. Esses pacotes ficam em **Restart required** até o próximo início. Os jogos do Conversation são ativados na hora. Se a instalação falhar, atualize o catálogo e confirme que o jogo aparece como pronto. Adicionar um jogo nas configurações de **Commands** de um chat só é necessário para que os personagens possam iniciá-lo por conta própria, não para o comando de barra manual dele.
- **A primeira migração de pacotes não consegue terminar.** Não exclua `data/capability-packages` nem os dados dos chats. Marinara tenta de novo na próxima inicialização, e as escolhas dos seus chats continuam salvas.
- **`data/capability-runtime-snapshots` ou `data/capability-packages/versions` grande.** Não é preciso limpar. Marinara remove as cópias antigas ao iniciar e mantém a versão atual e a anterior de cada agente.
- **O download de um pacote é recusado.** A soma de verificação, a lista de arquivos, a faixa de versões do Marinara ou os caminhos do arquivo compactado não batem com o catálogo oficial. Atualize Marinara, atualize o catálogo e tente de novo. Não extraia um artefato manualmente na pasta de dados.
- **Atualizações.** As atualizações de agentes nunca são aplicadas na inicialização. Marinara pergunta antes. **Not now** (agora não) mantém a versão instalada, e **Update** continua disponível em **Agents → Agent organizer** (agentes → Organizador de agentes). Uma atualização que falha deixa a versão instalada no lugar. Um runtime do servidor que não passa na verificação de inicialização volta para a versão anterior.

## Problemas com o Card browser

O **Card browser** (navegador de cards) pesquisa em sites públicos de personagens. Abra-o pelo botão **Download** (baixar), no topo do painel **Characters** (personagens) ou **Personas**.

- **O JannyAI mostra um bloqueio da Cloudflare.** Visite o site do JannyAI uma vez no mesmo navegador para resolver o desafio e depois tente de novo.
- **O login no Pygmalion para depois de um reinício.** É esperado. Esse login fica apenas na memória do servidor. Abra a janela de login e cole o seu token de novo.
- **O CharacterTavern mostra um aviso no lugar dos resultados.** É esperado. O novo site dele não oferece mais a conexão que Marinara usava. Baixe o card em character-tavern.com e importe o arquivo.

## Problemas na geração de mídia

### A limpeza de plano de fundo do sprite não dá conta de uma cena complexa

Os sprites gerados normalmente usam transparência nativa ou um fundo liso que Marinara remove. Um quarto fotografado, um cenário cheio de detalhes, sombras fortes ou cores parecidas com as do plano de fundo podem exigir a alternativa opcional com IA:

```bash
pnpm backgroundremover:install
```

Depois reinicie Marinara e clique em **Reapply cleanup** na janela de geração de sprites. Marinara tenta primeiro a limpeza integrada e só usa o modelo de IA quando a borda não parece uniforme. Se a instalação falhar:

- Confirme que há uma versão do Python entre a 3.9 e a 3.11 instalada. Versões mais novas podem forçar compilações nativas lentas.
- Execute `pnpm backgroundremover:reinstall`.
- Para pular a alternativa com IA enquanto você investiga, defina `SPRITE_BACKGROUND_REMOVAL_ENGINE=builtin` no `.env`.

### Os storyboards do Game mode ou do Roleplay não aparecem

Os storyboards transformam uma narração concluída em imagens de quadro-chave e, se você quiser, em pequenos vídeos. Veja o [Guia do agente Storyboard](game/storyboard.md) e [Game mode: primeiros passos](game/getting-started.md).

- Instale o **Storyboard** em **Agents → Agent organizer** e depois ative **Enable agents** e **Enable storyboards** para o chat.
- Os quadros-chave precisam de uma conta de imagem. Os vídeos também precisam de uma conta de vídeo.
- Game, automático: abra **Chat settings → Agents → Storyboards** e confirme que **Automatic storyboard illustrations** está ligado. Ligue **Automatic storyboard animations** para os vídeos.
- Vídeo de cena manual: abra **Chat settings → Gallery**, gere ou envie uma imagem e depois use **Video** ou **Animate illustration**. Confira a aba **Videos**.
- Roleplay: adicione o agente **Storyboard** ao chat. Escolha **Still images** ou **Animations**, defina **Messages per episode** e escolha a conta de imagem. **Manual only** roda pelo **Create storyboard**, na seção **Gallery** de **Chat settings**.
- Se um prompt personalizado funciona melhor com todos os personagens juntos, desligue **Use NovelAI character prompts**.
- Serviços lentos podem estourar o tempo limite. Aumente `IMAGE_GEN_TIMEOUT_MS` ou `VIDEO_GEN_TIMEOUT_MS` no `.env` e depois reinicie Marinara.
- Se você vir `Outbound response exceeded 31457280 bytes`, a resposta do serviço de imagens passou do limite padrão de 30 MiB para as respostas que Marinara lê para a memória. O ComfyUI pode chegar a esse limite quando embute o workflow ou as imagens de referência no arquivo. Desligue os metadados no ComfyUI, ou aumente `IMAGE_GEN_MAX_RESPONSE_BYTES` no `.env` e reinicie Marinara. Veja [Tempos limite e limites das respostas de imagem](CONFIGURATION.md#timeouts) para conhecer os limites separados das imagens 4K que chegam em streaming pela API nativa do Gemini.

### A geração de mundo do Game mode mostra um erro de JSON

Se o modelo devolve um JSON quebrado (texto estruturado), Marinara abre uma janela como **Repair game setup JSON** em vez de descartar o turno.

1. Corrija as chaves, as vírgulas ou os campos no editor. A faixa mostra **JSON is valid.** quando o texto pode ser interpretado.
2. Clique em **Format** para organizar a formatação.
3. Clique em **Apply repaired JSON** para usar o resultado sem gerar a resposta de novo.

## Voz, chamadas e TTS

- **Os personagens não falam em uma chamada.** A tarefa **Voice** (voz) não tem modelo. Abra a aba **Jobs** (tarefas) em **Connections**, clique em **Voice** e escolha um modelo de voz. Depois clique no ícone de controles deslizantes ao lado e escolha uma voz. Um personagem sem voz aparece só em texto.
- **A fala para com "No audio after N s".** O seu servidor de voz é mais lento do que o tempo que Marinara espera, o que é comum em um servidor local rodando num notebook. `N` é o seu tempo limite atual. Aumente **Request timeout (seconds)** (tempo limite da requisição, em segundos) em **More** (mais), dentro de **Voice settings** (configurações de voz; o ícone de controles deslizantes ao lado de **Voice** na aba **Jobs**), ou na janela **Edit model** (editar modelo) do modelo de áudio que a mensagem indica. Veja [Tempo limite da requisição](media/tts-setup.md#request-timeout).
- **O microfone não funciona.** Instale o **Calls** em **Agents → Agent organizer**. Depois abra **Connections**, encontre **Local speech model** no cartão **On this device**, escolha um modelo Whisper e clique em **Download Whisper**. O Firefox precisa disso porque não tem reconhecimento de fala no navegador. Desinstalar o Calls exclui os modelos Whisper dele. Você também pode usar o seu próprio servidor: veja [Use o seu próprio servidor de speech-to-text](conversation/calls.md#use-your-own-speech-to-text-server).
- **"This device can't run the local model for this."** (Este dispositivo não consegue rodar o modelo local para isso.) O Android e os Macs com processador Intel não conseguem rodar os modelos pequenos do Marinara: a busca própria, as vozes integradas, o modelo de fala local e o leitor de humor dos avatares. A mensagem diz o que usar no lugar, como [o seu próprio servidor de speech-to-text](conversation/calls.md#use-your-own-speech-to-text-server). Uma versão Lite não inclui esses modelos, então ali a mensagem diz que eles precisam de uma instalação completa.

### O login do Spotify no Music DJ falha em uma instalação remota ou de rede

O modo Spotify do agente Music DJ usa OAuth, um login delegado no qual o Spotify devolve você a um endereço de retorno (a URI de redirecionamento). O Spotify só aceita endereços `https://` ou `http://127.0.0.1`, e recusa endereços IP comuns de rede.

- No localhost, o editor mostra um endereço de retorno em `127.0.0.1`. Registre-o no Spotify.
- Por HTTPS, o editor mostra o seu endereço de retorno HTTPS. Registre esse.
- Se o HTTPS termina antes do servidor e o host não bate, defina `SPOTIFY_REDIRECT_URI` no `.env` com o seu endereço de retorno público.
- Em uma instalação de rede com HTTP simples, a janela pop-up não carrega, mas a barra de endereços dela guarda um código válido. Copie a URL completa, expanda **Browser couldn't reach the callback?** abaixo do botão Connect e cole a URL ali. A URL vale por 10 minutos.

A solução mais limpa é servir Marinara por HTTPS.

## Agendas e horários

### As agendas do Conversation ou o Noodle usam o fuso horário errado, ou mostram `Etc/Unknown`

Para as agendas do Conversation, escolha **Schedule timezone** nas Chat settings do Conversation ou no editor de agenda de um personagem. **Use device** redefine a escolha.

Para o Noodle ou outras tarefas do servidor, remova qualquer linha `TZ=` vazia do `.env` e reinicie Marinara, para que ele use o fuso horário do host. Para definir um fuso, use um nome IANA, como `TZ=Europe/Warsaw`.

## Armazenamento e dados

### A inicialização diz que outro processo pode estar usando a pasta de dados

Só um servidor pode gravar em uma pasta de dados local. Se a inicialização informar **Another Marinara Engine process ... may be using** a pasta, feche o outro processo do Marinara e inicie de novo.

Depois de uma falha ou de um volume do Docker movido, a inicialização pode informar **The storage writer lease ... is incomplete or invalid** ou citar um processo que já não existe.

1. Confirme que todos os processos e contêineres do Marinara que usam essa pasta de dados estão parados.
2. Remova somente a pasta `.writer-lease` indicada no erro.
3. Reinicie Marinara. Não remova a pasta `storage` nem qualquer arquivo de tabela.

Marinara limpa sozinho uma concessão de gravação (lease) deixada por um processo que caiu por falha, no Linux, no Android, em contêineres e no Windows, quando a pasta de dados fica em um disco local. A etapa manual é a opção de reserva para armazenamento em rede ou compartilhado, unidades removíveis e (no Windows) um computador renomeado depois da falha.

<a id="cannot-access-a-network-or-external-folder"></a>

### Não é possível acessar uma pasta de rede ou externa

Marinara guarda os seus dados só na pasta de dados dele, e a importação de uma pasta do SillyTavern só lê pastas que o servidor permite. Um compartilhamento de rede ou outra unidade funciona quando você o configura de uma destas formas:

- **Os seus dados ficam em um compartilhamento de rede.** Aponte `DATA_DIR` no `.env` para uma pasta no compartilhamento e reinicie Marinara. Veja [Armazenamento](CONFIGURATION.md#storage). O aplicativo para computador ignora `DATA_DIR` no `.env` e tem [o próprio jeito de mover a pasta](installation/desktop-app.md#move-the-data-folder). Mova a pasta de dados inteira: se você criar um link de uma pasta dentro dela, como `avatars` ou `backgrounds`, para outra unidade, as imagens dela não carregam e Marinara responde **Not found** para elas.
- **Você importa uma pasta do SillyTavern de um compartilhamento.** Um caminho digitado precisa estar dentro da pasta pessoal do usuário que executa o servidor; senão, aparece **Marinara can only read folders inside your home folder**. No próprio computador do servidor, clique em **Browse** (navegar) e escolha a pasta. Ou adicione a pasta a `IMPORT_ALLOWED_ROOTS` no `.env`, separando as pastas por vírgulas, e reinicie Marinara. Quando essa configuração está definida, só as pastas dela são permitidas, mesmo para uma pasta escolhida; por isso, adicione também a sua pasta pessoal se ainda importa a partir dela.
- **O navegador de pastas do aplicativo abre a sua pasta pessoal.** Ele lista só as pastas dentro da pasta pessoal, seja qual for o valor de `IMPORT_ALLOWED_ROOTS`. Um link dentro da pasta pessoal que leva para fora dela conta como fora. Para um compartilhamento fora dela, adicione a pasta do compartilhamento a `IMPORT_ALLOWED_ROOTS` e reinicie Marinara; depois digite o caminho dela em **SillyTavern folder path** (caminho da pasta do SillyTavern).
- **O compartilhamento está desconectado.** Reconecte-o antes de iniciar Marinara e tente de novo.

### O backup ou a exportação retorna 403

Sessões no mesmo computador fazem backup sem segredo de administrador. As requisições de outro dispositivo, de um endereço de rede, do Docker ou de um proxy ou túnel no mesmo computador precisam de um. Crie-o em **Settings → Advanced → Server & updates → Admin access** no próprio computador do servidor, ou defina `ADMIN_SECRET` no servidor, e depois salve o mesmo valor em **Admin access** no outro dispositivo. Para que o loopback também o exija, defina `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true`. Com `REQUIRE_AUTH_FOR_LOOPBACK_PROXY=false`, os visitantes encaminhados recebem a dispensa local. Mantenha essa proteção ligada para um proxy ou túnel público.

### A importação diz que o arquivo não é um ZIP legível

Marinara lê cards `.charx`, pacotes `.marinara`, pacotes de agente e repositórios personalizados de agentes como arquivos ZIP. Ele recusa um arquivo compactado danificado, ou cujo conteúdo não confere com a própria lista de arquivos, com **The file is not a readable ZIP archive** (ou **Could not read .marinara package**). A causa mais comum é um download incompleto: baixe o arquivo de novo. Se você mesmo criou o arquivo compactado, crie-o de novo com a opção de compactar do seu sistema, `zip` ou 7-Zip.

**Package contains too many files** significa que um pacote de agente ou um repositório tem mais de 8.192 arquivos. **.marinara package has too many entries** significa que um pacote `.marinara` tem mais de 8. Remova os arquivos a mais e tente de novo.

<a id="desktop-app-problems"></a>

## Problemas no aplicativo para computador

Estes problemas são do [aplicativo para computador](installation/desktop-app.md). As mensagens de erro dele citam o arquivo de log, `logs/server.log`, na pasta de dados. Remova o texto privado desse arquivo antes de compartilhá-lo.

| Mensagem ou sintoma | Solução |
| --- | --- |
| **Marinara Engine could not start** (o Marinara Engine não conseguiu iniciar), e a porta já está em uso | Outro Marinara está rodando. Feche-o. Ou defina `PORT` com outro número no arquivo `.env` que a mensagem cita. |
| **Marinara Engine cannot copy this data** (o Marinara Engine não pode copiar estes dados) | A mensagem diz o motivo. Na maioria das vezes, o Marinara antigo ainda está rodando. Feche-o e tente de novo. |
| **Marinara Engine cannot find its data folder** (o Marinara Engine não encontra a pasta de dados dele) | Conecte a unidade que guarda a pasta e clique em **Try again** (tentar de novo). Se você moveu a pasta, clique em **Choose its current location** (indicar onde ela está agora). |
| **Marinara Engine was not updated** (o Marinara Engine não foi atualizado) | A mensagem diz o motivo. Você continua com a versão de antes, e nada nela mudou. |
| **The newest release has no update file for this app** (a versão mais recente não tem um arquivo de atualização para este aplicativo) | A versão ainda não tem um arquivo para o seu sistema. Tente de novo mais tarde. |
| O celular não consegue abrir Marinara | No começo, o aplicativo só responde ao próprio computador. Veja [Permitir que outros dispositivos se conectem](installation/desktop-app.md#let-other-devices-connect). |
| A janela está fechada e não há ícone na bandeja | Inicie o aplicativo de novo. Isso traz a janela de volta. |
| Ao usar o botão de microfone, aparece um erro | A função Speech-to-text (fala para texto) não funciona na janela do aplicativo. Escolha **Open in browser** (abrir no navegador) no menu do ícone da bandeja e dite ali. |

> **Aviso:** **Use the default folder** (usar a pasta padrão), na mensagem sobre a pasta de dados, abre Marinara com o que estiver na pasta padrão, que pode estar vazia. Depois disso, o aplicativo deixa de usar a outra pasta.

<a id="android-app-problems"></a>

## Problemas no aplicativo Android

Estes problemas são do [aplicativo Android](installation/android-app.md), `marinara-engine-android-app.apk`. Para Marinara no Termux, veja [Problemas no Termux](#termux-problems).

| Mensagem ou sintoma | Solução |
| --- | --- |
| Não há nenhum botão **Start Marinara Engine** (iniciar o Marinara Engine), e a tela pede para você atualizar o Android System WebView ou o Chrome | Atualize no Google Play o aplicativo que ela indica e depois abra Marinara Engine de novo. Até lá, você pode se conectar a um Marinara em outro dispositivo. |
| **This phone's storage is full.** (O armazenamento deste celular está cheio.) | Libere espaço e toque em **Try again**. |
| **Marinara Engine stopped three times in a row** (o Marinara Engine parou três vezes seguidas) | Falta memória no celular. Feche outros aplicativos e toque em **Try again**. |
| **Nothing answered there.** (Nada respondeu ali.) | Confira se Marinara está rodando no outro dispositivo, se ele deixa outros dispositivos entrarem e se o celular está na mesma rede. |
| **Android keeps the app off your network.** (O Android não deixa o aplicativo acessar a sua rede.) | Toque em **Open the app's settings** (abrir as configurações do aplicativo). Nas permissões, permita **Nearby devices** (dispositivos por perto). Depois toque em **Try again**. |
| **This phone does not trust the Engine's certificate.** (Este celular não confia no certificado do Engine.) | Use um certificado de uma autoridade confiável, ou um endereço `http://` na sua rede doméstica. |
| Uma resposta é cortada quando você sai do aplicativo | Veja [Sair do aplicativo durante uma resposta](installation/android-app.md#leave-the-app-during-a-reply). |
| A página de login do Google não abre quando você entra por um proxy de login | O Google só mostra essa página em um navegador. Escolha outra forma de entrar ou use o login do próprio Marinara. |
| Um arquivo JSON é grande demais para importar | No Marinara de onde ele veio, use **Download backup** (baixar o backup) e depois importe esse arquivo ZIP. |
| `Import failed: ENOSPC: no space left on device` | A importação precisa de cerca de duas vezes o tamanho do arquivo em espaço livre. Libere espaço e importe de novo. |

<a id="iphone-and-ipad-app-problems"></a>

## Problemas no aplicativo para iPhone e iPad

Estes problemas são do [aplicativo para iPhone e iPad](installation/iphone-app.md). Se você abre Marinara no Safari ou por um ícone na Tela de Início, veja o [Guia do PWA para iOS / iPadOS](installation/ios-pwa.md).

| Mensagem ou sintoma | Solução |
| --- | --- |
| Não há nenhum botão **Start Marinara Engine** (iniciar o Marinara Engine), e a tela pede para você atualizar o iOS ou o iPadOS | Atualize-o nas configurações do dispositivo em **General → Software Update** (Geral → Atualização de Software) e depois abra Marinara Engine de novo. Até lá, você pode se conectar a um Marinara em outro dispositivo. |
| **This phone's storage is full.** (O armazenamento deste celular está cheio.) | Libere espaço e toque em **Try again** (tentar de novo). |
| **Marinara Engine stopped three times in a row** (o Marinara Engine parou três vezes seguidas) | Falta memória no dispositivo. Feche outros aplicativos e toque em **Try again**. |
| **Nothing answered there.** (Nada respondeu ali.) | Confira se Marinara está rodando no outro dispositivo, se ele deixa outros dispositivos entrarem e se o seu iPhone ou iPad está na mesma rede. |
| **This phone does not let the app reach your network.** (Este celular não deixa o aplicativo acessar a sua rede.) | Nas configurações do dispositivo, abra **Privacy & Security → Local Network** (Privacidade e Segurança → Rede Local) e ative Marinara Engine. Depois toque em **Try again** no aplicativo. |
| **This phone opens http:// only on your own network** (Este celular só abre http:// na sua própria rede) | Use um endereço IP, um nome sem pontos ou um nome que termine em `.local`. Para qualquer outro endereço, use `https://`. |
| **This phone does not trust the Engine's certificate.** (Este celular não confia no certificado do Engine.) | Use um certificado de uma autoridade confiável, ou um endereço `http://` na sua rede doméstica. |
| **This phone keeps the app off the camera.** (Este celular não deixa o aplicativo usar a câmera.) | Toque em **Open the app's settings** (abrir as configurações do aplicativo) e ative a câmera, ou digite o endereço. |
| Uma resposta é cortada quando você sai do aplicativo | Veja [Sair do aplicativo durante uma resposta](installation/iphone-app.md#leave-the-app-during-a-reply). |
| A página de login do Google não abre quando você entra por um proxy de login | O Google só mostra essa página em um navegador. Escolha outra forma de entrar ou use o login do próprio Marinara. |
| **Some API keys are needed again** (Algumas chaves de API são necessárias de novo) | Os seus dados vieram de outro dispositivo sem a chave que desbloqueia as suas chaves de API. Informe cada chave de novo em **Connections** (Conexões). |
| Um agente mostra "Not downloaded on this device. Get it again to use it." | Baixe o agente de novo no **Agent organizer** (organizador de agentes). Os dados dele continuam lá. |
| Um arquivo JSON é grande demais para importar | No Marinara de onde ele veio, use **Download backup** (baixar o backup) e depois importe esse arquivo ZIP. |
| `Import failed: ENOSPC: no space left on device` | A importação precisa de mais espaço livre do que o tamanho do arquivo. Libere espaço e importe de novo. |

<a id="android-problems"></a>

<a id="termux-problems"></a><a id="problemas-no-android"></a>

## Problemas no Termux

Estes problemas são do Marinara no Termux, com ou sem o APK para Termux, `marinara-engine-android.apk`. Aqui, "o aplicativo" significa o APK para Termux. Para o aplicativo Android que não precisa do Termux, veja [Problemas no aplicativo Android](#android-app-problems).

<a id="android-app-stuck-on-connecting-or-waiting-for-server"></a><a id="o-aplicativo-android-trava-em-connecting-ou-waiting-for-server"></a>

### O APK para Termux trava em Connecting ou Waiting for Server

O APK para Termux é uma casca pequena em volta do Termux, um aplicativo de terminal Linux para Android que roda o servidor Marinara de verdade.

1. Toque em **Install / Start Marinara**.
2. Se o Android pedir para instalar o Termux, aprove as solicitações.
3. Se o Android pedir permissão para rodar comandos no Termux, conceda.
4. Espere o inicializador iniciar o servidor e depois volte ao aplicativo.

O aplicativo cria a credencial privada do localhost e faz login automaticamente. Você nunca cola um segredo. Não adicione `null`, `http://null` nem o segredo do APK a `CSRF_TRUSTED_ORIGINS`.

Confirme também que o aplicativo e o Termux usam a mesma porta. O padrão é `7860`. Se você compilou o aplicativo com outra porta, defina a `PORT` correspondente no `.env` do Termux.

<a id="android-localhost-opens-the-login-page-or-returns-401503"></a>

### O localhost do Android abre a página de login ou retorna 401/503

As instalações do Termux gerenciadas pelo APK protegem o localhost com um segredo privado por instalação, e o aplicativo faz login automaticamente. Se a página de login aparecer dentro do aplicativo, instale o [APK para Termux mais recente](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android.apk), toque em **Install / Start Marinara** de novo e volte quando o Termux terminar.

Um erro que menciona a origem `null` indica uma combinação antiga de APK e servidor. Editar o `.env` não resolve. Atualize o APK e Marinara.

Para abrir um navegador no mesmo celular, toque em **Open in browser** (abrir no navegador) no inicializador Android e depois em **Retry connection** (tentar conectar novamente). Abra o navegador assim de novo depois de um reinício do servidor ou de uma sessão expirada. Para voltar ao inicializador, use **Settings → General → App behavior → Open Android launcher (app or browser)** (Configurações → Geral → Comportamento do aplicativo → abrir o inicializador Android: aplicativo ou navegador).

Os APKs antigos entram em `/android-login` com o valor de `cat ~/.marinara-engine/android-secret`. Um link de navegador funciona uma única vez e expira após um minuto, então abra um novo pelo inicializador.

- **401:** o segredo colado ou o desafio foi rejeitado. Recarregue `/android-login` e cole o valor atual.
- **503:** o servidor recebeu um segredo em formato inválido. Reinicie com `./start-termux.sh`. Se o inicializador disser que o arquivo de segredo dele está inválido ou vazio, toque em **Install / Start Marinara** no aplicativo para criá-lo de novo.

O comando local `mari` lê o mesmo arquivo automaticamente. Não coloque o segredo em capturas de tela nem em relatos de problemas.

### Termux: CANNOT LINK EXECUTABLE "node"

O Termux mostra `CANNOT LINK EXECUTABLE "node"` com `cannot locate symbol` ou `library ... not found`. O Node.js foi atualizado sem o resto do Termux. O APK para Termux, `marinara-engine-android.apk`, pode então parar com **Could not verify that this Marinara Android build can safely read your stored data**. Os seus dados não são a causa, e instalar o APK de novo não resolve.

1. No Termux, execute:

   ```bash
   pkg upgrade -y
   ```

2. Toque em **Install / Start Marinara** no APK para Termux. Em uma instalação manual, execute `cd "$HOME/Marinara-Engine" && ./start-termux.sh`.

Se a atualização perguntar se você quer manter um arquivo de configuração, pressione Enter para manter o seu. Os inicializadores e os APKs para Termux atuais fazem essa atualização por conta própria.

### Termux: o heap do JavaScript fica sem memória ao compilar o cliente

O Vite para com `Reached heap limit` ou `JavaScript heap out of memory`. Atualize e execute `./start-termux.sh` de novo. As compilações do cliente usam um heap próprio de 1536 MiB, limitado à metade da RAM do aparelho, mas nunca abaixo de 1280 MiB. Um limite de heap que você definiu em `NODE_OPTIONS` tem prioridade, então remova uma configuração antiga de 1024 MiB. Feche outros aplicativos antes de tentar de novo. Celulares com menos de cerca de 3 GB de RAM ainda podem ficar sem memória. Não exclua os seus chats nem o perfil para corrigir uma falha de compilação.

### Termux: arquivo do convidado multijogador ausente

A inicialização informa que falta `packages/client/dist/multiplayer/guest.js`. Atualize Marinara e execute `./start-termux.sh` de novo, que roda a compilação completa do cliente. Não é preciso ativar o multijogador.

### Termux: o servidor para quando você abre Marinara, ou o Sharp não carrega

O Sharp é a biblioteca de imagens que Marinara usa para miniaturas e sprites. No Android, ele roda por meio de uma alternativa em WebAssembly. Atualize Marinara e deixe o inicializador reinstalar as dependências. Se o servidor parar antes que você consiga atualizar, repare a instalação manualmente no Termux:

```bash
cd ~/Marinara-Engine
rm -f node_modules/.modules.yaml
SHARP_IGNORE_GLOBAL_LIBVIPS=1 pnpm --config.trustPolicy=off --config.confirmModulesPurge=false install --frozen-lockfile --prefer-offline
./start-termux.sh
```

Os seus chats e configurações não são alterados. Se o Sharp ainda não carregar, Marinara continua rodando com o processamento de imagens desligado. As miniaturas já criadas continuam aparecendo, as novas usam a imagem em tamanho original, e a geração de sprites e a remoção de plano de fundo integrada ficam indisponíveis. Não substitua o Sharp por outra versão. Guarde a saída completa do erro para o relato.

### A atualização no Android para com exit status 134

O Android ficou sem memória durante uma etapa de compilação. Execute o inicializador de novo:

```bash
./start-termux.sh
```

Se parar de novo, feche outros aplicativos, abra o Termux de novo e tente outra vez.

### O Termux fecha ou reinicia enquanto Marinara está rodando

O inicializador solicita um wake lock enquanto o servidor está rodando e salva cada sessão em `~/.marinara-engine/logs/`. Depois de um reinício inesperado, inclua no relato o `server-*.log` mais recente. Se ele terminar sem um erro do Marinara ou do Node, é muito provável que o Android ou o fabricante do celular tenha encerrado o Termux.

Nas configurações do Android, permita que o Termux rode em segundo plano e remova a otimização de bateria dele. `termux-wake-lock` e `termux-wake-unlock` já vêm com o Termux padrão. Essas configurações não evitam todos os encerramentos específicos do fabricante.

### Marinara para de responder até o Termux ser trazido para primeiro plano

Os chats travam em "Opening chat...", o aplicativo informa **Server unreachable** (servidor inacessível), o texto copiado do Support diagnostics mostra **Unreachable (request timed out)** (inacessível: tempo da requisição esgotado) nos campos do servidor, e tudo se recupera assim que você abre o Termux. O mecanismo de congelamento de aplicativos em cache do Android suspendeu o processo do Termux. O celular aceita a conexão, mas o servidor congelado nunca responde. Um wake lock não evita isso. O log da sessão mostra uma lacuna nos horários durante o período congelado, e não um erro.

Isente o Termux da otimização de bateria, permita a atividade em segundo plano, fixe o Termux na tela de aplicativos recentes, se o seu celular permitir, e mantenha a notificação dele visível. Se os congelamentos continuarem, mantenha o Termux em primeiro plano ou a tela ligada enquanto você usa Marinara.

### A atualização no Android fica sem espaço ao instalar as dependências

Um consumo temporário grande durante uma atualização normalmente vem do repositório de dependências do pnpm, depois de várias versões ou de uma reinstalação interrompida. O inicializador remove os pacotes antigos, e as atualizações dentro do aplicativo instalam só os pacotes do Android. Se o dispositivo ainda estiver cheio, libere o espaço e tente de novo:

```bash
cd Marinara-Engine
git pull --ff-only
pnpm store prune
./start-termux.sh
```

Não exclua as pastas `data` ou `storage`, porque elas contêm os seus chats e configurações. Se ainda parar, copie as linhas a partir de `Installing dependencies` e inclua no relato o espaço livre e a memória do celular.

### A atualização dentro do aplicativo falha ao trocar entre Stable e Staging no Android

Trocar de canal força uma reinstalação quase completa das dependências, o que é lento no armazenamento do Termux. O atualizador dentro do aplicativo dá mais tempo para cada etapa. Se uma atualização ainda falhar, o erro informa qual etapa falhou e mostra o final da saída dela. Um erro real de dependência ou de lockfile aparece ali. Você também pode atualizar manualmente pelo Termux, com o comando da dica do erro, ou liberar espaço primeiro:

```bash
cd Marinara-Engine
pnpm store prune
./start-termux.sh
```

## Problemas no Docker

Se uma Server extension disser que nenhum sandbox compatível está disponível em um contêiner, veja [Uma Server extension diz que nenhum sandbox compatível está disponível](#a-server-extension-says-no-supported-sandbox-is-available).

### Permissão negada no contêiner ao montar um volume

- Volume nomeado depois de uma atualização: execute `docker compose pull && docker compose up -d`. A imagem oficial corrige a propriedade dos arquivos na inicialização.
- Bind mount: dê permissão de escrita à pasta do host para o usuário e o grupo de ID `1000`, ou use um volume nomeado.
- Sistemas com SELinux, como Fedora ou RHEL: acrescente o sufixo `:Z` à montagem do volume.

### O contêiner Lite falha em um Raspberry Pi 4

Se a imagem lite reinicia sempre que envia uma requisição de IA em um Raspberry Pi 4 ou em um dispositivo ARM parecido, veja o código de saída. A saída 132 ou SIGILL (a CPU encontrou uma instrução que não consegue executar) aponta para um problema conhecido, vindo do projeto de origem, na compilação do Node da imagem lite em alguns chips ARM. Use a imagem comum nesse dispositivo.

## Problemas com extensões

### A seção External extensions não aparece em Addons

A seção fica escondida até você ativar as duas configurações abaixo.

1. Defina `ENABLE_EXTERNAL_EXTENSIONS=true` no `.env` do host.
2. Espere um momento, depois abra **Settings → Advanced → Danger zone** (Configurações → Avançado → Zona de perigo), role até abaixo dos controles de exclusão de dados e ative **Allow third-party extension imports**.

Se o botão liga/desliga estiver desativado, a variável do host ainda está como falsa ou o aplicativo ainda não percebeu a mudança. Confirme que você editou o `.env` ativo descrito em [Configuração do servidor](CONFIGURATION.md). No Docker, normalmente é `/app/data/.env`.

Quando Marinara roda no celular ou tablet pelo [aplicativo Android](installation/android-app.md) ou pelo [aplicativo para iPhone e iPad](installation/iphone-app.md), o botão fica sempre desativado, e **External extensions** mostra uma mensagem no lugar dos botões de importação. Para usar extensões de outras pessoas, abra **Settings → Advanced → Engine in this app** (Configurações → Avançado → Engine neste aplicativo), toque em **Connect to another device** (conectar a outro dispositivo) e conecte-se a um Marinara em um computador.

Enquanto uma das configurações estiver desativada, os registros de extensões externas não aparecem nem podem rodar. Ativar as configurações de novo não reativa as extensões.

### Uma extensão de navegador importada aparece, mas não funciona

Abra-a em **Settings → Addons → External extensions** e leia **Requested access** (acesso solicitado). Os pacotes antigos `marinara.extension` v1 sem declaração de capacidades mostram **Full page access**. Aprove apenas o hash exato que você inspecionou e em que confia.

Um pacote exportado de novo com uma lista de capacidades vazia é tratado como uma extensão segura de sandbox, e o código que precisa do DOM da página não funciona. Acrescente `full_page_access` ao manifesto dele só se você aceita que o código tenha acesso à página inteira, ao armazenamento do navegador, às APIs de rede e à sua sessão.

Depois de desativar uma extensão com acesso à página inteira, recarregue Marinara se sobrar algum item da barra de ferramentas, alguma sobreposição ou algum listener. A limpeza é feita da melhor forma possível, porque o código da página pode causar efeitos colaterais que Marinara não acompanha.

<a id="a-server-extension-says-no-supported-sandbox-is-available"></a>

### Uma Server extension diz que não há sandbox compatível

As Server extensions e os comandos de shell brutos da Professor Mari só rodam com o Seatbelt do macOS ou o Bubblewrap do Linux. Em um host Linux nativo, instale o `bwrap` e reinicie Marinara. A imagem oficial do Docker inclui o Bubblewrap, mas o contêiner padrão não consegue criar os namespaces aninhados dele, então Marinara mantém esses recursos desligados.

Se você aceita privilégios mais amplos no contêiner, salve isto como `docker-compose.override.yml` ao lado de `docker-compose.yml` e depois recrie o contêiner:

```yaml
services:
  marinara:
    environment:
      MARINARA_DOCKER_USER: root
    cap_add:
      - SYS_ADMIN
    security_opt:
      - apparmor=unconfined
```

> **Aviso:** rodar o servidor como root com `SYS_ADMIN` e sem perfil AppArmor é uma ampliação grande de privilégios. Não ative isso só para esconder esta mensagem.

O perfil seccomp padrão do Docker se adapta às capacidades adicionadas, então você não deve precisar de `seccomp=unconfined` nas versões atuais do Docker.

Windows, Android e outros hosts sem suporte recusam a execução de Server extensions. As Browser extensions continuam rodando no sandbox delas.

<a id="multiplayer-connection-or-turn-problems"></a>

## Problemas de conexão ou de turnos no multijogador

| Sintoma | Solução |
| --- | --- |
| Controles indisponíveis | Defina `MULTIPLAYER_ENABLED=true` no `.env` de cada jogador, reinicie o Marinara e selecione **Enable multiplayer** (Ativar o multiplayer). O APK para Termux não pode entrar como convidado, e Marinara no próprio celular não tem multiplayer. |
| Não é possível iniciar a hospedagem | Confira os caminhos do certificado e da chave no `.env` do anfitrião. Use uma porta livre para a sala, como `7861`. Veja [Preparar o endereço HTTPS do anfitrião](settings/multiplayer.md#prepare-the-hosts-https-address). |
| O convite não funciona | Confira se o Engine do convidado consegue acessar a porta da sala e confia no certificado para aquele nome de host exato. No Tailscale, conecte ambos os Engines à mesma rede e use o nome completo que termina em `.ts.net`. Mantenha a verificação de certificados ativa e a porta normal do Marinara privada. |
| O certificado mudou | Peça outro código. Confira o valor de **Host fingerprint** (Impressão digital do anfitrião) com o anfitrião antes de digitar a senha. |
| Aguardando aprovação | Peça ao anfitrião que abra **Players** (Jogadores) e selecione **Approve** (Aprovar). O histórico só aparece depois da aprovação. |
| A conexão caiu | Deixe o seu Marinara em execução enquanto ele tenta se reconectar. Se reiniciar, entre de novo. Para reutilizar o nome da persona, peça ao anfitrião que libere primeiro a vaga que você ocupava. |
| O jogo continua em espera | Confira **Players**. Se alguém estiver offline, o anfitrião pode escolher **Record pass** (Registrar passe), **Remove player** (Remover jogador) ou **Pause session** (Pausar a sessão). |
| Game Master indisponível | Confira a conexão de IA do anfitrião e o limite de geração. Se a configuração falhou, selecione **Start game** (Iniciar o jogo) de novo. Se aparecer **Try the round again** (Tentar a rodada de novo), use essa opção para manter as ações de todos. |
| Rodada interrompida | Confira primeiro a narração e o estado do jogo que foram salvos. Se o GM respondeu, mas houve uma falha ao salvar as alterações dos personagens, **Try the round again** conclui o salvamento. **Resume session** (Retomar a sessão) salva as alterações pendentes e segue em frente. |
| Comando restrito ou mídia ausente | Peça ao anfitrião que permita aos convidados [compartilhar uma cena](settings/multiplayer.md#share-a-scene). Para os comandos, veja [O que funciona em uma sala compartilhada](settings/multiplayer.md#what-works-in-a-shared-room). Nunca instale arquivos ou extensões enviados por outro jogador. |

Se a ficha mudou durante a edição, copie as alterações que quiser manter. Escolha **Discard edits** (Descartar alterações) para carregar a ficha mais recente e refaça as alterações. Se **Character** (Personagem) não aparecer, confira se os dois jogadores atualizaram o Marinara e se o anfitrião já iniciou o jogo.

Ao relatar um erro de conexão, inclua o modo, a plataforma, o erro visível e se a aprovação funcionou. Não publique convites, senhas de sala, tokens de sessão, históricos privados nem chaves de API.

<a id="get-more-help"></a>

## Onde buscar mais ajuda

<a id="report-a-problem-in-the-app"></a>

### Relatar um problema pelo aplicativo

Você não precisa de uma conta no GitHub nem no Discord para usar este formulário, mas ninguém pode responder ao relato.

1. Abra **Settings** (Configurações) e clique em **Report a problem** (relatar um problema) no final. Na tela inicial, ele também está nos favoritos, ao lado de **FAQ**.
2. Escolha o tipo de problema e escreva o que aconteceu. Não inclua senhas, chaves nem dados pessoais.
3. Clique em **Check before sending** (conferir antes de enviar). Você vê tudo o que o relato contém. Para mudar algo, clique em **Go back** (voltar).
4. Clique em **Send** (enviar).

Se não funcionou, o formulário diz o motivo e mantém o que você escreveu. Clique em **Try again** (tentar de novo).

O relato vai para a equipe do Marinara no Discord e é apagado depois de 90 dias. Como em qualquer site que você abre, a solicitação também mostra o seu endereço de internet e o endereço em que você abre o Marinara.

### Perguntar à comunidade

No GitHub e no Discord, outras pessoas podem responder. Prepare primeiro a sua pergunta:

1. Abra **Settings → Advanced → Debug & support** (Configurações → Avançado → Depuração e suporte) e ative o **Debug mode**. Ele registra o prompt e a resposta no console do servidor.
2. Anote o sistema operacional, a versão do Node.js e o texto completo do erro no console.
3. Remova chaves de API, tokens de acesso, segredos de administrador e conteúdo privado dos chats antes de compartilhar qualquer coisa.

Depois escolha onde perguntar:

- Leia as [issues abertas](https://github.com/Pasta-Devs/Marinara-Engine/issues).
- Entre no [Discord](https://discord.com/invite/KdAkTg94ME).
- Abra um relato de bug nas mesmas issues do GitHub, com os detalhes acima.

## Guias relacionados

- [Perguntas frequentes](FAQ.md)
- [Referência de configuração do servidor](CONFIGURATION.md)
- [Acesso remoto](REMOTE_ACCESS.md)
- [Atualizando Marinara Engine](UPGRADING.md)
- [Conectando a um provedor de IA](connections/connecting-to-a-provider.md)
- [Como configurar o Built-in model](connections/local-model.md)
- [Game mode: primeiros passos](game/getting-started.md)
- [Visão geral das configurações](settings/settings-overview.md)
- [Multijogador](settings/multiplayer.md)

<details>
<summary>Para mantenedores: como atualizar os runtimes locais fixados</summary>

Os arquivos compactados de código-fonte gerados pelo GitHub não têm garantia de continuar idênticos byte a byte, mesmo quando o conteúdo do commit não muda. Nunca "conserte" a diferença encontrada na máquina de um usuário aceitando os bytes que apareceram lá, nem enfraqueça a verificação. Refaça a fixação das entradas de runtime somente em uma alteração revisada do Engine:

1. Escolha uma revisão imutável do upstream ou um arquivo de release e revise as mudanças do upstream.
2. Baixe o artefato em uma pasta temporária, anote a contagem exata de bytes e calcule o digest SHA-256 por conta própria.
3. Atualize `runtime-integrity-manifest.ts` com a revisão, a URL, o tamanho e o digest. No caso do MLX, gere de novo o arquivo `packages/server/src/assets/mlx-runtime-requirements.lock` a partir do arquivo `.in` dele, com a versão fixada do uv em Apple Silicon/Python 3.12, revise cada mudança de dependência e atualize `requirementsLockSha256`.
4. Rode `pnpm regression:runtime-integrity`, `pnpm check` e uma instalação limpa de verdade do runtime na plataforma afetada.
5. Publique a atualização revisada do Engine antes de pedir que os usuários tentem de novo. Não ofereça uma forma manual de sobrepor a soma de verificação.

</details>
