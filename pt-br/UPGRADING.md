# Atualizando Marinara Engine

Atualize Marinara Engine para uma versão mais nova, verifique as atualizações dentro do aplicativo e volte atrás se algo quebrar. Os seus chats e configurações continuam intactos depois de atualizar.

## Qual é o meu método de atualização?

| Como você instalou | Como atualizar |
| -------------------------------- | --------------------------------------------------------------------------------- |
| Aplicativo para computador | Clique em **Install and restart** (instalar e reiniciar) quando o aplicativo perguntar. Veja [Aplicativo para computador](#desktop-app). |
| Aplicativo Android | Atualize-o no lugar de onde você o baixou. Veja [Aplicativo Android](#android-app). |
| Docker ou Podman | Baixe a nova imagem e reinicie. Veja [Docker ou Podman](#docker-or-podman). |
| Instalador do Windows ou `start.bat` | Feche Marinara e abra de novo. Veja [Windows](#windows). |
| `start.sh` no macOS ou no Linux | Execute `./start.sh` de novo. Veja [macOS e Linux](#macos-and-linux). |
| Termux no Android | Execute o inicializador ou use o APK para Termux. Veja [Android (Termux)](#android-termux). |
| Aplicativo para iPhone ou iPad | Quando ele estiver na App Store, as atualizações virão de lá. Veja [iPhone e iPad](#iphone-and-ipad). |
| iPhone ou iPad no Safari | Atualize o dispositivo que roda Marinara. Veja [iPhone e iPad](#iphone-and-ipad). |

As linhas de Windows, `start.sh` e Termux mostram jeitos antigos de rodar Marinara, e a versão 3.0 é a última para eles. Para passar para um aplicativo, veja [Passar uma instalação existente para um aplicativo](#move-an-existing-install-into-an-app).

<a id="back-up-first"></a>

## Faça um backup antes

Faça um backup antes de qualquer salto grande entre versões, e sempre que houver a chance de você voltar para uma versão anterior.

1. Abra **Settings**.
2. Vá até a aba **Data** (dados).
3. Localize a seção **Backup & restore** (backup e restauração).
4. Clique em **Download backup** (baixar o backup).
5. Salve o arquivo `.zip` em um lugar seguro.

O botão mostra **Creating backup…** enquanto trabalha. Quando termina, o navegador salva um `.zip` com os seus dados. Para restaurar, veja [Fazer backup e restaurar o Marinara](data/backup-and-restore.md).

## Atualização por plataforma

Escolha a seção que corresponde à forma como você instalou Marinara. Uma instalação via Git é uma cópia instalada com a ferramenta Git, o que inclui o instalador do Windows e qualquer `git clone`.

<a id="desktop-app"></a>

### Aplicativo para computador

O aplicativo procura uma versão nova quando inicia.

1. Quando o aplicativo disser que há uma versão nova disponível, clique em **Install and restart**.
2. Espere enquanto ele baixa a versão nova, para Marinara e inicia de novo.

A instalação pelo arquivo `.deb` no Linux não consegue se substituir. Ela oferece **Open the download page** (abrir a página de download). Para esse caso, para procurar uma versão na hora e para desligar a verificação, veja [Atualizar o aplicativo](installation/desktop-app.md#update-the-app).

<a id="android-app"></a>

### Aplicativo Android

O aplicativo não procura versões novas sozinho. Pegue a versão nova no lugar de onde você baixou o aplicativo:

- Se você instalou o aplicativo pelo Google Play, o Google Play o atualiza.
- Se você instalou o arquivo do GitHub, [baixe o aplicativo Android mais novo](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk) no celular. Abra o arquivo baixado e deixe o Android instalá-lo por cima do aplicativo que você tem.

> **Aviso:** não remova o aplicativo antes. O Android exclui os seus chats e personagens junto com ele.

### Windows

O inicializador atualiza Marinara toda vez que você o inicia.

> **Observação:** a versão 3.0 é a última para o instalador do Windows e o `start.bat`. Para receber as versões seguintes, veja [Passar uma instalação existente para um aplicativo](#move-an-existing-install-into-an-app).

1. Feche Marinara Engine.
2. Abra de novo pelo atalho da área de trabalho ou do Menu Iniciar, ou execute `start.bat`.

O inicializador busca o código mais novo, reinstala o que mudou, recompila e inicia a nova versão. Se você mesmo alterou o código, ele deixa as suas alterações de lado e as devolve depois da atualização. Se não conseguir, ele mantém a versão atual e mostra um aviso. Ele copia os seus dados antes de atualizar e pula uma atualização que instalaria uma versão antiga demais para ler os seus dados (veja [Como voltar para uma versão anterior](#downgrading-to-an-older-version)). A cópia deixa de fora os seus backups automáticos (os arquivos zip `marinara-automatic-backup` na pasta `backups/`, dentro da pasta de dados). Os outros backups dessa pasta continuam sendo copiados.

Para pular a atualização uma vez, execute `start.bat --skip-update`. Para manter a versão instalada em todas as inicializações, defina `AUTO_UPDATE_ENABLED=false` no `.env` do projeto. Isso desativa só as atualizações automáticas. Os comandos manuais e **Settings → Advanced → Server & updates → Check for updates** (Configurações → Avançado → Servidor e atualizações → Verificar atualizações) continuam funcionando.

Se o inicializador avisar que o Node.js está velho demais, instale o Node.js 24 LTS (Long Term Support, ou suporte de longo prazo: a versão estável recomendada) e inicie Marinara de novo. Você também pode baixar o instalador mais novo na página de Releases do GitHub e executá-lo.

<a id="macos-and-linux"></a>

### macOS e Linux

> **Observação:** a versão 3.0 é a última para o `start.sh`. Para receber as versões seguintes, veja [Passar uma instalação existente para um aplicativo](#move-an-existing-install-into-an-app).

1. Feche Marinara Engine.
2. Execute o inicializador na pasta do Marinara.

```bash
./start.sh
```

O inicializador busca o código mais novo, reinstala as dependências que mudaram, recompila e inicia a nova versão. Use `./start.sh --skip-update` para pular a atualização uma vez, ou `AUTO_UPDATE_ENABLED=false` no `.env` para desativar as atualizações automáticas. Se o Node.js estiver velho demais, instale o Node.js 24 LTS e execute o inicializador de novo.

<a id="docker-or-podman"></a>

### Docker ou Podman

Os contêineres se atualizam com o download de uma nova imagem, e não pelo inicializador. Faça um backup e depois execute isto na pasta que contém o seu arquivo Compose.

```bash
docker compose pull && docker compose up -d
```

No Podman, use `podman compose` no lugar. As imagens de cada versão são `ghcr.io/pasta-devs/marinara-engine:X.Y.Z` e `:latest`, mais as tags `-lite` correspondentes. O pull não mexe nos seus dados no volume `marinara-data`. Veja [Instalação em contêiner](installation/containers.md).

### Android (Termux)

Termux é o aplicativo Android que roda um pequeno sistema Linux para Marinara. O inicializador dele atualiza Marinara toda vez que você o executa.

> **Observação:** a versão 3.0 é a última para o Termux e o APK do Termux. Para receber as versões seguintes, veja [Passar uma instalação existente para um aplicativo](#move-an-existing-install-into-an-app).

1. Abra o Termux.
2. Execute o inicializador.

```bash
cd Marinara-Engine
./start-termux.sh
```

O inicializador atualiza o código, atualiza o Node.js quando é preciso, recompila e inicia o servidor. Se uma atualização quebrar algo e você quiser continuar na cópia atual, acrescente `--skip-update`. Para desativar as atualizações automáticas, defina `AUTO_UPDATE_ENABLED=false` no `.env` do projeto.

Se você usa o APK para Termux, [baixe o mais recente](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android.apk), `marinara-engine-android.apk`, e abra o arquivo para o Android atualizar o aplicativo. Depois abra Marinara Engine e toque em **Install / Start Marinara** (instalar / iniciar Marinara) para atualizar e iniciar a cópia do Termux. Uma atualização nunca pede credenciais de assinatura nem um segredo.

<a id="iphone-and-ipad"></a>

### iPhone e iPad

**O aplicativo para iPhone e iPad:** o aplicativo roda Marinara no próprio dispositivo. Ele está em testes e chegará à App Store quando a Apple o aprovar. Depois disso, as atualizações virão da App Store. Veja [Atualizar o aplicativo](installation/iphone-app.md#update-the-app). Se o aplicativo mostra um Marinara de outro dispositivo, atualize Marinara nesse dispositivo também.

> **Aviso:** não remova o aplicativo para atualizá-lo. O iOS exclui os seus chats e personagens junto com o aplicativo.

**Safari ou um ícone na Tela de Início:** Marinara roda em outro dispositivo. O ícone é um PWA, um site salvo na Tela de Início que abre como um aplicativo.

1. Atualize o computador, o host de contêiner ou o dispositivo Android que roda o seu servidor Marinara. Use a seção correspondente acima.
2. Recarregue o aplicativo da Tela de Início ou a aba do Safari.

Se o Safari continuar mostrando uma compilação antiga, reinstale o PWA. Veja [Como limpar e reinstalar o PWA](installation/ios-pwa.md#clearing-and-reinstalling-the-pwa).

<a id="manual-update-git-copy-no-launcher"></a>

### Atualização manual (instalação via Git, sem inicializador)

Use isto se você roda uma instalação via Git com `pnpm start` em vez do inicializador. Execute estes comandos na pasta do Marinara.

1. Busque o código estável mais recente.

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
```

2. Passe para esse código.

```bash
git merge --ff-only origin/main || git checkout --detach origin/main
```

3. Reinstale as dependências, recompile e inicie.

```bash
pnpm install --force --frozen-lockfile
pnpm build
pnpm start
```

Para a versão staging (de teste), execute estes dois comandos no lugar dos passos 1 e 2:

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

> **Aviso:** as compilações staging são compilações de teste, anteriores ao lançamento. Faça backup dos seus dados antes de usá-las.

<a id="move-an-existing-install-into-an-app"></a>

## Passar uma instalação existente para um aplicativo

A versão 3.0 é a última para o instalador do Windows, os inicializadores `start.bat` e `start.sh` e o Termux. As versões seguintes chegam como aplicativo para computador, aplicativo Android e aplicativo para iPhone, e no Docker. Rodar Marinara sem janela (headless) com Docker ou Podman, por exemplo em um servidor ou NAS, continua tendo suporte. A [instalação manual pelo código-fonte](installation/macos-linux.md#manual-setup-without-the-launcher) continua disponível.

Os aplicativos copiam os seus dados. A sua instalação existente fica como está, então você pode voltar para ela até excluí-la.

### Se você ficar na versão 3.0

Uma instalação na versão 3.0 continua funcionando, mas não recebe as versões seguintes.

- O inicializador mostra um aviso no terminal a cada início. Ele diz onde obter o aplicativo e traz um link para esta seção.
- No Marinara, o dono vê o banner **Marinara Engine is an app now** (Marinara Engine agora é um aplicativo) e pode fechá-lo. **Settings → Advanced → Server & updates** mantém os links para o aplicativo e para esta seção.
- Quando uma versão mais nova não tem mais o seu inicializador, ele não atualiza. Ele inicia a versão que você tem. **Check for updates** continua mostrando a versão mais nova, mas diz "No further updates for this way of installing" (não há mais atualizações para este jeito de instalar) no lugar de **Apply update**.

### Do instalador do Windows ou de um inicializador para o aplicativo para computador

1. Feche Marinara.
2. Instale o aplicativo para computador. Veja o [Guia de instalação do aplicativo para computador](installation/desktop-app.md).
3. Inicie o aplicativo. Quando ele perguntar **Do you already use Marinara Engine on this computer?** (Você já usa o Marinara Engine neste computador?), clique em **Bring my data** (trazer meus dados) e escolha a pasta da sua instalação existente.

Para saber o que o aplicativo copia e o que conferir, veja [Trazer os dados de uma instalação antiga](installation/desktop-app.md#bring-your-data-from-an-earlier-install). Se o seu celular abre o Marinara deste computador, siga também [Permitir que outros dispositivos se conectem](installation/desktop-app.md#let-other-devices-connect).

### De um inicializador para o Docker ou o Podman

Use esta opção se você roda Marinara sem janela (headless), por exemplo em um servidor. Use também se não houver aplicativo para o seu computador, por exemplo no Linux com processador ARM, ou se você preferir um contêiner.

1. Na sua instalação existente, faça um backup. Veja [Faça um backup antes](#back-up-first).
2. Feche Marinara.
3. Instale o contêiner. Veja [Instalação em contêiner](installation/containers.md).
4. Importe o backup no novo Marinara. Veja [Mudar para um novo computador](data/backup-and-restore.md#move-to-a-new-computer).

### Do Termux para o aplicativo Android

Você faz um backup no Termux e o importa no aplicativo Android. Veja [Trazer os seus dados do Termux](installation/android-app.md#move-your-data-over-from-termux).

### Mudar para o aplicativo para iPhone e iPad

No Safari ou por um ícone na Tela de Início, os seus chats estão no computador ou servidor que roda Marinara. Você tem duas opções:

- **Deixá-los lá.** Conecte o aplicativo a esse Marinara. Você não precisa transferir nada. Veja [Conectar a um Marinara em outro dispositivo](installation/iphone-app.md#connect-to-marinara-on-another-device).
- **Levá-los para o iPhone ou iPad.** Depois disso, você não precisa mais do outro dispositivo. Faça um backup no dispositivo que roda Marinara e importe-o no aplicativo. Veja [Trazer os seus dados de outro Marinara](installation/iphone-app.md#move-your-data-over-from-another-marinara).

## Atualizar dentro do aplicativo

Marinara pode consultar o GitHub para ver se existe uma versão mais nova. Algumas instalações também conseguem aplicar a atualização pelo navegador. Já o aplicativo para computador se atualiza sozinho, e os aplicativos para celular não procuram atualizações, então esta seção não é para eles.

1. Abra **Settings**.
2. Vá até a aba **Advanced**.
3. Localize a seção **Server & updates** (servidor e atualizações).

### Escolha um canal de versão

**Release channel** (canal de versão) define quais compilações você acompanha.

- **Latest stable:** as versões marcadas como `vX.Y.Z`. É a escolha normal.
- **Staging/UAT:** compilações de teste, anteriores ao lançamento, que podem estar inacabadas. Ao escolher esse canal, aparece o aviso "Staging builds are pre-release tester builds. Back up your app data before applying them."
- Outros branches de pré-lançamento também aparecem aqui quando a equipe do Marinara os inclui, cada um com seu próprio aviso. A lista é o `release-channels.json` do repositório. Instalações em contêiner mostram só Latest stable e Staging/UAT, porque só esses dois têm imagens.

O aplicativo para desktop tem seu próprio seletor de **Release channel**. Veja [Trocar para um canal de pré-lançamento](installation/desktop-app.md#switch-to-a-pre-release-channel). Para todos os tipos de instalação, incluindo os aplicativos para celular e os comandos do Git, veja [Canais de versão](installation/release-channels.md).

Quando você escolhe outro canal em um navegador no próprio computador do servidor, o botão de atualização mostra **Switch to** (mudar para) seguido do nome do canal. Ele funciona mesmo com as atualizações normais dentro do aplicativo desligadas, e mostra **Switching…** enquanto roda. Os dispositivos remotos só conseguem fazer isso se atenderem às condições de **Apply update** (aplicar a atualização) descritas abaixo.

### Check for updates

Clique em **Check for updates**. O botão mostra **Checking…** enquanto trabalha. Abaixo dele aparecem a sua versão em **Release**, o seu código de commit em **Build** e, quando é conhecido, o seu **Branch**.

- Se você está em dia, uma linha verde diz "You're up to date on" junto com o seu canal de versão e a sua versão.
- Se existe uma versão mais nova, um cartão mostra "vX.Y.Z available" com um link **Release notes** (notas da versão).
- Se uma instalação via Git está atrasada, o cartão mostra "N commits behind". Um commit é uma alteração salva no código, então a contagem pode incluir trabalho ainda não lançado.

A verificação de versão fica em cache por cerca de 15 minutos, e a contagem de commits por cerca de 5 minutos, então um segundo clique logo em seguida pode mostrar os mesmos números.

Se a verificação falhar, aparece "Could not check for updates. Try again later." Isso costuma indicar um problema de rede ou do GitHub.

### Apply update

O botão **Apply update** atualiza uma instalação via Git pelo navegador. Ele só aparece quando todas estas condições são verdadeiras:

- A instalação é via Git. Contêineres e outras instalações não conseguem aplicar a atualização por esse caminho.
- O branch é `main`, `master`, `staging` ou o branch de um canal de versão da lista, ou um checkout destacado. Uma cópia em qualquer outro branch conta como uma cópia de desenvolvimento, e Marinara se recusa.
- O dono do servidor definiu `UPDATES_APPLY_ENABLED=true` no arquivo `.env` do servidor.
- `UPDATES_APPLY_DISABLED` não está definido. Ele bloqueia toda aplicação de atualização, inclusive a troca de canal, e os inicializadores de desenvolvimento o definem.

Você não precisa do segredo de administrador para aplicar a atualização no computador que roda o servidor. Abra Marinara em `http://127.0.0.1:7860` ou `http://localhost:7860`.

Duas configurações mudam isso:

- Um endereço servido por um proxy reverso ou túnel conta como outro dispositivo. `REQUIRE_AUTH_FOR_LOOPBACK_PROXY=false` faz esses visitantes contarem como locais, inclusive na dispensa local do segredo de administrador. Mantenha essa proteção ligada para um proxy ou túnel público.
- `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true` faz até as requisições locais precisarem do segredo.

Aplicar a atualização de outro dispositivo vem desativado por padrão. Isso exige as três condições abaixo:

- `UPDATES_ALLOW_REMOTE_APPLY=true` no `.env` do servidor.
- `ADMIN_SECRET` definido no `.env` do servidor. É uma segunda senha para ações arriscadas.
- O mesmo segredo salvo no seu dispositivo em **Settings → Advanced → Server & updates → Admin access**.

Clique em **Apply update**. O botão mostra **Updating…** enquanto o servidor busca o código, reinstala, recompila e se desliga. Em seguida aparece "Update applied successfully. Please relaunch the app to use the new version." Inicie Marinara de novo para concluir.

Se não funcionou: quando **Apply update** não aparece, Marinara mostra o motivo.

- As instalações em contêiner mostram a tag da imagem e o comando `docker compose pull && docker compose up -d` para rodar no host.
- As instalações via Git com a aplicação desligada mostram um comando manual que você pode copiar.
- As instalações cujo inicializador a versão nova não tem mais mostram "No further updates for this way of installing". Veja [Passar uma instalação existente para um aplicativo](#move-an-existing-install-into-an-app).
- As demais instalações mostram um link **Download** para a versão no GitHub.

<a id="refresh-the-app-in-your-browser"></a>

## Recarregar o aplicativo no navegador

O botão **Refresh app** (atualizar o aplicativo) fica na mesma seção **Server & updates**. Ele não atualiza o servidor. Ele remove o service worker (um pequeno script que o navegador usa para mostrar notificações) e tudo o que uma versão mais antiga do Marinara guardou para o aplicativo, depois carrega a versão atual da página. Os seus chats e configurações continuam no lugar.

Use esse botão quando o aplicativo parecer desatualizado ou ficar em branco depois de o servidor já ter sido atualizado. O botão mostra **Refreshing…** enquanto trabalha.

<a id="your-data-and-optional-downloads"></a>

## Os seus dados e os downloads opcionais

A atualização troca o código do aplicativo, e não a sua pasta de dados nem o volume `marinara-data`. Os seus chats, personagens, personas, lorebooks, presets, conexões e configurações continuam no lugar. Para saber onde os dados ficam, leia [Fazer backup e restaurar o Marinara](data/backup-and-restore.md).

- **Idade e termos de uso.** Uma instalação que ainda não perguntou pergunta uma vez, depois da atualização, se você tem 18 anos ou mais, e mostra os termos de uso. Veja [Confirme a sua idade e aceite os termos](home/welcome.md#confirm-your-age-and-accept-the-terms). Até você responder, só a página do aplicativo espera. O servidor continua rodando, com as atualizações automáticas e as conexões dos convidados do multijogador.
- **Pacotes opcionais.** Quando você atualiza a partir de uma versão que já vinha com agentes próprios, mapas, chamadas ou jogos de Conversation embutidos, a primeira inicialização baixa os pacotes opcionais correspondentes. As suas escolhas, as configurações e o histórico continuam. Mantenha o servidor online nessa primeira inicialização. Se a origem do download estiver inacessível, Marinara tenta de novo na próxima inicialização e não exclui nada.
- **Idioma dos guias.** Se você usa um idioma de documentação baixado (**Settings → General → Documentation language**), a primeira inicialização depois de uma atualização atualiza esse pacote. Se a origem estiver inacessível, Marinara mantém o pacote instalado, mostra em inglês os guias que faltam e tenta de novo na próxima inicialização.
- **Contas Music & sound effects.** Quando você atualiza de uma versão sem esse tipo de conta, cada conta de Audio com geração ativada ganha uma conta separada de Music & sound effects. As configurações antigas e independentes da ElevenLabs para Game podem criar uma conta própria, então pode aparecer mais de uma. As contas de fala e as vozes atribuídas não mudam, e os IDs de conta salvos de Game também não. A geração só funciona quando a conta migrada correspondente está disponível e tem a opção de música ou de efeitos sonoros ativada. Caso contrário, escolha outra conta adequada. Remover uma conta migrada não a recria na próxima inicialização. Endpoints restaurados de um perfil ficam indisponíveis até que você os revise e salve localmente.
- **Chats conectados.** Os vínculos criados antes da escolha entre **Out of character** (fora do personagem) e **Part of the story** (parte da história) continuam funcionando. Eles contam como parte da história se **Time together** ou **Allow character DMs** estava ativado, e como fora do personagem caso contrário. Veja [Chats conectados](chats/connected-chats.md).
- **Idioma da interface.** Os pacotes de idioma da interface são um download separado e manual. Na primeira atualização a partir de uma versão com as traduções embutidas, a interface volta ao inglês. Escolha o seu idioma de novo em **Settings → General → Language** (Configurações → Geral → Idioma). As atualizações posteriores mantêm os pacotes baixados. Use **Refresh language pack** (atualizar o pacote de idioma) para obter traduções novas. As traduções que faltam aparecem em inglês.

<a id="updating-from-250"></a>

## Servidores compartilhados depois de uma atualização

Os passos de atualização são os mesmos para um servidor usado por outros dispositivos ou pessoas. Depois de atualizar da versão 2.5.0 ou anterior, confira estes pontos:

- **Um proxy reverso ou túnel no mesmo computador.** Os visitantes que nginx, Caddy, Cloudflare Tunnel, Tailscale Serve ou ngrok repassam ao Marinara contam como remotos. Sem um login, eles veem a página de configuração, e os backups e outras ações protegidas exigem o segredo de administrador. Veja [Proxies reversos e túneis no mesmo computador](REMOTE_ACCESS.md#reverse-proxies-and-tunnels-on-the-same-computer).
- **Liberação de login do Tailscale.** As conexões diretas ao endereço Tailscale deste computador ainda pulam o login. Outras conexões de `100.64.0.0/10` não o pulam mais, e os visitantes do Tailscale Serve e do Funnel precisam de um login. Veja [Liberação para Tailscale e Docker](REMOTE_ACCESS.md#tailscale-and-docker-bypass).
- **Docker com uma senha ou uma lista de IPs permitidos.** Com um login definido (um login do aplicativo ou Basic Auth), o navegador no computador host também precisa informá-lo. O mesmo acontece com `TRUSTED_AUTH_PROXY`, a menos que o proxy seja quem se conecta. Com só `IP_ALLOWLIST` definido, o navegador do host é recusado, a não ser que você inclua o gateway do contêiner na lista; por isso, use um login. Veja [Liberação para Tailscale e Docker](REMOTE_ACCESS.md#tailscale-and-docker-bypass).
- **Chats e perfis levados para outra instalação.** Um registro de chat, um perfil de configurações ou um perfil completo não leva mais o seu **Discord mirror**, a **DeepLX URL**, a **DeepL API key** (chave de API do DeepL) ou a **Intiface URL** para outra instalação. Digite esses dados de novo lá. Os seus próprios perfis, e um perfil completo restaurado na mesma instalação, mantêm esses dados.
- **Bloqueado depois de atualizar?** Veja [Bloqueado depois de atualizar](REMOTE_ACCESS.md#locked-out-after-updating).

<a id="downgrading-to-an-older-version"></a>

## Como voltar para uma versão anterior

Uma compilação antiga não consegue abrir dados salvos em um formato de armazenamento mais novo. O formato de armazenamento é um número que identifica como Marinara organiza seus dados no disco. Ele é separado do número da versão e muda só quando essa organização muda. A versão 2.5.4 usa o formato de armazenamento 13, e a 2.5.3 não consegue abri-lo.

O inicializador pula uma atualização automática que instalaria uma versão incompatível, e o atualizador do aplicativo se recusa a aplicá-la. Para voltar a uma compilação mais antiga:

1. Pare Marinara.
2. Restaure um backup completo feito antes da atualização. Veja [Fazer backup e restaurar o Marinara](data/backup-and-restore.md).
3. Inicie a compilação mais antiga.

Não mude o número do formato à mão. Quando seus dados chegaram ao formato 12, Marinara manteve os arquivos antigos de persona, incluindo cópias `.pre-v11` anteriores, em `storage/tables/personas.pre-v12/`.

Se os seus dados são anteriores ao formato de armazenamento 8, uma conversão de um único comando pode colocar os arquivos de chat de volta na estrutura antiga. Veja [Os chats não mostram mensagens depois de trocar para uma versão anterior](TROUBLESHOOTING.md#chats-show-no-messages-after-switching-to-an-older-version).

### Voltar para a 2.5.0

A versão 2.5.0 não consegue abrir dados atualizados para o formato de armazenamento 8 ou mais novo. Use um backup feito antes da atualização.

Com dados mais antigos, que a 2.5.0 consegue abrir, ela não conhece o que os recursos mais novos acrescentaram: algumas configurações de conexão, os detalhes usados para gerar de novo as imagens do chat e partes dos checkpoints de jogo, dos relógios de conjuntos de regras e dos vídeos de cena. Quando a 2.5.0 salva um chat ou uma conexão, por exemplo quando você envia uma mensagem, joga um turno de jogo, gera uma imagem ou muda uma conexão, ela descarta esses dados mais novos do chat ou da conexão inteira. Atualizar de novo não os traz de volta.

Para voltar exatamente ao ponto em que estava, faça um backup antes de atualizar. Veja [Faça um backup antes](#back-up-first).

## Quando a atualização falha

A maioria das falhas vem de um Node.js antigo, de um download incompleto ou de um cache velho no navegador.

- Se o inicializador disser que o Node.js está velho demais, instale o Node.js 24 LTS e inicie de novo.
- Se o aplicativo parecer quebrado depois de o servidor ter sido atualizado, clique em **Refresh app**.
- Se uma instalação via Git não conseguir atualizar direito, use os comandos de [atualização manual](#manual-update-git-copy-no-launcher).

Para mensagens de erro e soluções, veja [Solução de problemas do Marinara Engine](TROUBLESHOOTING.md).

## Guias relacionados

- [Fazer backup e restaurar o Marinara](data/backup-and-restore.md)
- [Solução de problemas do Marinara Engine](TROUBLESHOOTING.md)
- [Guia de instalação do aplicativo para computador](installation/desktop-app.md)
- [Guia de instalação do aplicativo Android](installation/android-app.md)
- [Guia de instalação do aplicativo para iPhone e iPad](installation/iphone-app.md)
- [Guia de instalação no Windows](installation/windows.md)
- [Guia de instalação no macOS / Linux](installation/macos-linux.md)
- [Rodar em contêiner (Docker / Podman)](installation/containers.md)
- [Guia de instalação no Android (Termux)](installation/android-termux.md)
- [Guia do PWA para iOS / iPadOS](installation/ios-pwa.md)
