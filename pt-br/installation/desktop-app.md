# Guia de instalação do aplicativo para computador

O aplicativo do Marinara Engine para computador roda Marinara na sua máquina, em uma janela própria. Ele funciona no Windows, no macOS e no Linux e é a primeira opção para uma instalação nova nesses sistemas. Você não precisa de navegador, de Node.js nem de Git.

## Baixar o aplicativo

1. Abra a [versão mais recente](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest).
2. Baixe o arquivo do seu computador. Na tabela, `<version>` representa o número da versão.

| Seu computador | Arquivo |
| --- | --- |
| Windows, processador Intel ou AMD de 64 bits | `Marinara-Engine-<version>-windows-x64.exe` |
| Mac com Apple Silicon | `Marinara-Engine-<version>-macos-arm64.dmg` |
| Mac com processador Intel | `Marinara-Engine-<version>-macos-x64.dmg` |
| Ubuntu, Debian e outros sistemas Linux que usam arquivos `.deb`, processador Intel ou AMD de 64 bits | `Marinara-Engine-<version>-linux-x64.deb` |
| Outros sistemas Linux, processador Intel ou AMD de 64 bits | `Marinara-Engine-<version>-linux-x64.AppImage` |

`Marinara-Engine-Installer-<version>.exe` é outro arquivo. Ele é o [instalador do Windows](windows.md) antigo.

Se a versão não tiver um arquivo para o seu computador, instale Marinara com o [guia do Windows](windows.md), o [guia do macOS e do Linux](macos-linux.md) ou um [contêiner](containers.md). Fora o Mac, não há arquivo para processadores ARM.

## Instalar o aplicativo

### Windows

1. Abra o arquivo `.exe` baixado. Ele instala o aplicativo para a sua conta do Windows, sem fazer perguntas e sem precisar de permissão de administrador.
2. Abra **Marinara Engine** pelo Menu Iniciar ou pelo atalho da área de trabalho.

O atalho da área de trabalho tem o mesmo nome do atalho do [instalador do Windows](windows.md) antigo. Depois que você instala o aplicativo, o atalho **Marinara Engine** da área de trabalho abre o aplicativo, e a instalação antiga continua iniciando pelo `start.bat` na pasta dela. Se você remover a instalação antiga, esse atalho da área de trabalho também some. A entrada do aplicativo no Menu Iniciar continua lá, e você pode criar um atalho novo a partir dela.

### macOS

1. Abra o arquivo `.dmg` baixado. Uma janela mostra o aplicativo e a pasta Aplicativos.
2. Arraste o aplicativo para a pasta Aplicativos.
3. Abra **Marinara Engine** pela pasta Aplicativos.

### Linux com o arquivo .deb

1. Abra um terminal, uma janela onde você digita comandos, na pasta do arquivo baixado.
2. Instale o arquivo.

   ```bash
   sudo apt-get install ./Marinara-Engine-*-linux-x64.deb
   ```

3. Abra **Marinara Engine** pelo menu de aplicativos ou execute `marinara-engine`.

### Linux com o AppImage

Um AppImage é um arquivo único que contém o aplicativo inteiro. Nada é instalado.

1. Mova o arquivo para uma pasta onde ele possa ficar. O aplicativo só se atualiza sozinho em uma pasta em que ele pode gravar, e o arquivo mantém o nome.
2. Abra um terminal nessa pasta.
3. Torne o arquivo executável e depois inicie-o.

   ```bash
   chmod +x Marinara-Engine-*-linux-x64.AppImage
   ./Marinara-Engine-*-linux-x64.AppImage
   ```

> **Aviso:** no Ubuntu 24.04, use o arquivo `.deb`. Ali o AppImage inicia sem o sandbox, a proteção que mantém as páginas da janela do aplicativo separadas do resto do computador.

## Iniciar o aplicativo pela primeira vez

Na primeira vez, o aplicativo faz uma única pergunta: **Do you already use Marinara Engine on this computer?** (Você já usa o Marinara Engine neste computador?)

- **Start fresh** (começar do zero) abre um Marinara novo e vazio.
- **Bring my data** (trazer meus dados) copia os seus personagens, chats, conexões e configurações de uma instalação que você já tem. Veja os passos abaixo.

O aplicativo só faz essa pergunta enquanto não tem dados próprios. Para trazer dados mais tarde, ou de outro computador, use **Download Backup** (baixar o backup) lá e **Import Profile** (importar perfil) aqui. Veja [Fazer backup e restaurar o Marinara](../data/backup-and-restore.md).

<a id="bring-your-data-from-an-earlier-install"></a>

### Trazer os dados de uma instalação antiga

O aplicativo copia os seus dados. Ele nunca altera, move nem exclui nada na instalação antiga.

Antes de começar, feche o Marinara antigo. Uma cópia feita enquanto ele salva poderia ficar corrompida.

1. Clique em **Bring my data**.
2. Escolha a pasta em que você instalou Marinara, a que tem `start.bat` ou `start.sh`. Você também pode escolher a pasta de dados dela. No Windows, a janela de escolha abre na pasta do instalador do Windows, quando ela existe.
3. Confira a pasta e o tamanho e clique em **Copy** (copiar). Uma janela de progresso se abre, e **Cancel** (cancelar) interrompe a cópia.
4. Espere até aparecer a mensagem **Your data is in the app** (seus dados estão no aplicativo).
5. Confira os seus chats e personagens. Quando estiver tudo lá, você pode excluir a instalação antiga.

Bom saber:

- O disco que guarda os dados do aplicativo precisa de espaço para a cópia e de uma folga a mais: um décimo do tamanho dela ou 512 MiB, o que for maior.
- As chaves de API salvas continuam funcionando quando a instalação antiga tem a chave de criptografia dela. Se o aplicativo disser que não encontrou nenhuma chave, informe as suas chaves de API de novo.
- As configurações do arquivo `.env` da instalação antiga também são copiadas, então Marinara usa a mesma porta de antes. Só uma das duas instalações pode rodar por vez.
- Se a mensagem **Your data is in the app** citar configurações que ainda usam arquivos da instalação antiga, guarde esses arquivos.

Se não funcionou, a mensagem diz o que fazer, como fechar o Marinara antigo ou liberar espaço. Uma cópia cancelada ou que falhou não deixa nada para trás, e o aplicativo volta a fazer a pergunta inicial.

## Fechar a janela ou sair

- **No Windows e no macOS**, Marinara continua rodando depois que você fecha a janela. O aplicativo avisa isso na primeira vez.
- **No Linux**, fechar a janela encerra o aplicativo, porque alguns ambientes gráficos do Linux não mostram ícone na bandeja do sistema.

Para mudar isso, use **Keep running when the window is closed** (continuar em execução quando a janela for fechada) no menu do ícone da bandeja. Para parar Marinara, escolha **Quit Marinara Engine** (sair do Marinara Engine) no mesmo menu.

<a id="use-the-tray-icon"></a>

## Usar o ícone da bandeja

Enquanto o aplicativo roda, o ícone dele fica na área de notificação da barra de tarefas do Windows, na barra de menus do macOS ou na bandeja do sistema no Linux. O Windows pode escondê-lo embaixo da seta.

- **Windows:** clique no ícone para abrir a janela. Clique nele com o botão direito para ver o menu.
- **macOS:** clique no ícone para ver o menu. O ícone do Dock abre a janela.
- **Linux:** um clique abre o menu ou a janela. Isso depende do seu ambiente gráfico.

| Item do menu | O que faz |
| --- | --- |
| **Open Marinara Engine** (abrir o Marinara Engine) | Mostra a janela. |
| **Open in browser** (abrir no navegador) | Abre Marinara no navegador. |
| **Update to Marinara Engine** (atualizar para o Marinara Engine) e um número de versão | Instala a versão nova. Só aparece quando existe uma. |
| **Check for updates now** (verificar atualizações agora) | Procura uma versão nova na hora. |
| **Check for updates automatically** (verificar atualizações automaticamente) | Liga ou desliga a verificação automática. |
| **Keep running when the window is closed** | Mantém Marinara rodando em segundo plano. Fica ligado por padrão no Windows e no macOS. |
| **Hardware acceleration** (aceleração de hardware) | Desenha a janela com a placa de vídeo. Fica ligado por padrão. Uma mudança só vale depois de reiniciar, e o aplicativo oferece isso. |
| **Move data folder…** (mover a pasta de dados…) | Move os seus dados para outra pasta ou unidade. |
| **Quit Marinara Engine** | Para Marinara. |

Se você roda um modelo neste computador, desative **Hardware acceleration** para deixar a memória da placa de vídeo para ele. O processador passa a desenhar a janela, então o aplicativo também ativa [**Reduce motion and effects**](../appearance/appearance-settings.md#other-app-style-controls) (reduzir animações e efeitos de ambiente). Os outros dispositivos que abrem este Marinara compartilham essa configuração.

Para manter os efeitos, desative **Reduce motion and effects** em **Settings → Appearance → App Style** (Configurações → Aparência → Estilo do aplicativo). O aplicativo só ativa essa opção de novo na próxima vez que você desativar **Hardware acceleration**. Quando você ativa **Hardware acceleration** de novo, os efeitos também voltam, a menos que você tenha mudado a configuração manualmente.

Se o seu ambiente gráfico do Linux não mostrar nenhum ícone, inicie o aplicativo de novo para trazer a janela de volta. Para sair, pressione <kbd>Ctrl</kbd>+<kbd>Q</kbd>.

Para dar outro ícone ao aplicativo, use [**App icon**](../appearance/appearance-settings.md#app-icon) (ícone do aplicativo) em **Settings → Appearance → App Style**. O ícone da barra de menus do macOS não muda.

O menu e as mensagens do próprio aplicativo usam o idioma que você escolhe em **Settings → General → App Behavior → Language** (Configurações → Geral → Comportamento do aplicativo → Idioma).

<a id="update-the-app"></a>

## Atualizar o aplicativo

O aplicativo procura uma versão nova quando inicia. Se você o deixa rodando, **Check for updates now**, no menu do ícone da bandeja, procura na hora. O aplicativo não baixa nada até você concordar, e uma atualização não mexe na sua pasta de dados.

1. Quando o aplicativo disser que há uma versão nova disponível, clique em **Install and restart** (instalar e reiniciar). Com **Later** (mais tarde), a versão nova continua no menu do ícone da bandeja.
2. Espere enquanto o aplicativo a baixa. Marinara continua rodando. Depois ele para, o que interrompe qualquer resposta que ele esteja escrevendo, e inicia de novo na versão nova.

Para interromper as verificações automáticas, desligue **Check for updates automatically** no menu do ícone da bandeja. A partir daí, o aplicativo só procura quando você escolhe **Check for updates now**.

A instalação pelo arquivo `.deb` não consegue se substituir, e um AppImage em uma pasta em que ele não pode gravar também não. Nesse caso, o aplicativo oferece **Open the download page** (abrir a página de download). Baixe a versão nova, saia do Marinara e instale-a por cima da que você tem.

<a id="switch-to-a-pre-release-channel"></a>

## Trocar para um canal de pré-lançamento

O aplicativo vem com **Latest Stable**, a versão publicada mais recente. Você pode trocá-lo para um branch de pré-lançamento, como **Staging/UAT**, para testar recursos novos antes de serem lançados. Versões de pré-lançamento podem estar inacabadas.

1. Abra **Settings → Advanced → Server & Updates** (Configurações → Avançado → Servidor e atualizações) e encontre **Release Channel** (canal de versão).
2. Escolha um canal. A linha abaixo diz o que é esse canal.
3. Clique em **Switch channel** (trocar de canal) e depois em **Accept** (aceitar) na pergunta do aplicativo.
4. Clique em **Restart now** (reiniciar agora), ou em **Later** (mais tarde) para trocar na próxima vez que você iniciar o aplicativo.

O primeiro início em um canal novo leva dez minutos ou mais. O aplicativo baixa o branch do GitHub, confere cada arquivo e depois o instala e compila em uma janela que mostra o progresso. Depois disso, o Marinara inicia nesse canal, e o menu do ícone da bandeja mostra **Channel:** (canal) seguido do nome dele.

Quando um canal salva seus dados em um formato de armazenamento mais novo do que o dos seus dados, o aplicativo primeiro copia seus dados para a pasta `storage-backups` dentro da sua pasta de dados e diz onde ela está. Versões mais antigas não conseguem abrir dados em um formato mais novo, então guarde essa cópia até ter certeza de que quer ficar.

<a id="update-a-pre-release-channel"></a>

### Atualizar um canal de pré-lançamento

Sempre que inicia, o aplicativo verifica se o branch do canal tem uma versão mais nova e pergunta antes de atualizar. Ele só verifica o canal quando o próprio aplicativo está atualizado. Clique em **Update** (atualizar) para compilar a versão nova enquanto o Marinara continua rodando. O Marinara reinicia quando a compilação termina. Com **Later**, o aplicativo pergunta de novo na próxima versão mais nova, ou quando você escolhe **Check for updates now** no menu do ícone da bandeja.

<a id="go-back-to-latest-stable"></a>

### Voltar para o Latest Stable

Escolha **Latest Stable** em **Release Channel**, clique em **Switch channel** e reinicie o aplicativo. O aplicativo apaga os arquivos do canal no próximo início.

Se o canal já salvou seus dados em um formato de armazenamento mais novo, o aplicativo se recusa a voltar, porque o Latest Stable não consegue abrir esses dados. Fique no canal até o Latest Stable alcançá-lo, ou restaure a cópia de `storage-backups`.

Se a compilação de um canal falhar ou não iniciar, o Marinara roda o Latest Stable nesse início, diz o motivo e tenta de novo na próxima vez que iniciar. O canal e o [modo de código-fonte](#let-professor-mari-change-marinaras-own-code) não podem ficar ativos ao mesmo tempo: trocar para um canal desativa o modo de código-fonte.

<a id="find-your-data-and-settings"></a>

## Encontrar os seus dados e configurações

Os seus personagens, chats e arquivos ficam em uma única pasta, a pasta de dados.

| Sistema | Pasta de dados, se você não a moveu |
| --- | --- |
| Windows | `%APPDATA%\Marinara Engine\data` |
| macOS | `~/Library/Application Support/Marinara Engine/data` |
| Linux | `~/.config/Marinara Engine/data` |

Ela guarda mais duas coisas:

- `.env`, o arquivo de texto com as configurações do servidor. Veja a [Referência de configuração do servidor](../CONFIGURATION.md).
- `logs/server.log`, o log indicado nas mensagens de erro.

Se você moveu a pasta e esqueceu para onde, abra `desktop-settings.json`. Esse arquivo fica na pasta `Marinara Engine` do seu sistema, por exemplo `%APPDATA%\Marinara Engine` no Windows. A linha `dataDir` indica o lugar.

Para saber o que as outras pastas guardam, veja [Onde o Marinara guarda os seus dados](../data/where-data-is-stored.md).

<a id="move-the-data-folder"></a>

### Mover a pasta de dados

Você pode mover os seus dados, por exemplo para uma segunda unidade.

1. Escolha **Move data folder…** no menu do ícone da bandeja.
2. Escolha uma pasta vazia, ou então uma unidade ou uma pasta que já tenha outros arquivos. No segundo caso, o aplicativo oferece criar ali uma pasta nova chamada `Marinara Engine Data`. Clique em **Make the folder** (criar a pasta).
3. Confira as duas pastas e clique em **Move** (mover). Marinara para, o que interrompe qualquer resposta que ele esteja escrevendo. O aplicativo copia os seus dados, confere a cópia e inicia de novo com a pasta nova.
4. O aplicativo pergunta **Do you want to remove the old folder?** (Quer remover a pasta antiga?) Clique em **Keep old folder** (manter a pasta antiga) para mantê-la. Você pode excluí-la por conta própria mais tarde.

> **Aviso:** **Remove old folder** (remover a pasta antiga) exclui essa pasta e tudo o que há nela.

Se não der para mover os dados, ou se você cancelar, o aplicativo continua usando a pasta antiga.

Se `FILE_STORAGE_DIR` no seu `.env` mantém os chats, os personagens e as configurações em uma pasta fora da pasta de dados, essa pasta fica onde está. O aplicativo avisa isso antes de mover os dados.

No Windows, uma pasta nova em uma segunda unidade recebe as permissões do lugar em que ela fica. Outras contas do computador talvez consigam ler essa pasta.

<a id="let-other-devices-connect"></a>

## Permitir que outros dispositivos se conectem

O aplicativo para computador só responde ao próprio computador, a menos que a linha `HOST` do arquivo `.env` dele diga outra coisa. Os inicializadores das instalações antigas permitem conexões da sua rede sem essa linha. Por isso, talvez você precise destes passos mesmo que o celular já conseguisse se conectar antes. Se você trouxe os seus dados e o `.env` deles tinha uma linha `HOST`, o aplicativo a usa.

1. Abra o arquivo `.env` da pasta de dados em um editor de texto.
2. Adicione esta linha ou altere a linha `HOST` que já está lá. Depois salve o arquivo.

   ```env
   HOST=0.0.0.0
   ```

3. No Marinara, clique em **Restart Server** (reiniciar o servidor) em **Settings → Advanced → Server & Updates** (Configurações → Avançado → Servidor e atualizações).
4. Defina um login. Veja [Acesso remoto](../REMOTE_ACCESS.md#option-1-login-recommended).

Depois disso, **Settings → Advanced → Access** (Configurações → Avançado → Acesso) mostra o endereço para o celular e um QR code dele. Para os próximos passos, veja [Acesso pelo celular ou tablet](../REMOTE_ACCESS.md#access-from-a-phone-or-tablet).

<a id="let-professor-mari-change-marinaras-own-code"></a>

## Deixar a Professor Mari alterar o código do Marinara

O modo de código-fonte é para quem quer que a [Professor Mari](../home/professor-mari.md) mude como o próprio Marinara funciona. O aplicativo passa a rodar o Marinara a partir de uma cópia do código-fonte, os arquivos com que o programa é compilado, e ela pode editar essa cópia. Você não precisa dele para mais nada. Ele fica desativado até você ativar.

Antes de começar, confira se o disco onde está `desktop-settings.json` tem 4 GB livres (veja [Encontrar os seus dados e configurações](#find-your-data-and-settings)). Cerca de 2,5 GB continuam ocupados depois.

<a id="turn-on-source-mode"></a>

### Ativar o modo de código-fonte

1. Na janela do próprio aplicativo, abra **Settings → Advanced → Source mode** (Configurações → Avançado → Modo de código-fonte). A seção não aparece em um navegador.
2. Ative **Run Marinara Engine from its source** (rodar o Marinara Engine a partir do código-fonte). O aplicativo pergunta **Turn on source mode?** (ativar o modo de código-fonte?) e diz o que vai baixar.
3. Clique em **Accept** (aceitar). O aplicativo não baixa nada antes disso, e **Decline** (recusar) não muda nada.
4. Espere. O aplicativo baixa o código-fonte do GitHub e as bibliotecas dele do registro npm, um repositório público de bibliotecas para programas, cerca de 650 MB ao todo. Depois, compila a cópia. Isso pode levar dez minutos ou mais. Enquanto isso, Marinara continua funcionando, e **Cancel** na janela de progresso interrompe tudo.
5. Quando termina, Marinara reinicia, o que interrompe qualquer resposta que ele esteja escrevendo. A seção passa a mostrar **On. Marinara Engine runs from the copy of its source.** (ativado, Marinara Engine roda a partir da cópia do código-fonte).

Os seus personagens, chats e configurações continuam iguais. As duas versões usam a mesma pasta de dados.

Se não deu certo, o aplicativo diz por quê, e Marinara continua com a versão embutida. Ative o interruptor de novo para continuar de onde parou.

### Ativar por meio da Professor Mari

Peça à Professor Mari uma mudança no código do próprio Marinara, como outra cor para um botão. O aplicativo mostra a mesma pergunta no computador em que está rodando, com o motivo dela acima. Clique em **Accept** ou **Decline**.

Ela não continua sozinha depois da reinicialização. Escreva para ela de novo quando Marinara voltar. Depois de **Decline**, os pedidos dela não mostram outra pergunta por dez minutos. O interruptor em **Settings** funciona na hora.

### Compilar a cópia depois de uma mudança

Uma mudança na cópia passa a valer depois que o aplicativo compila a cópia de novo. A Professor Mari inicia a compilação por conta própria quando altera algo. Depois de uma mudança sua, clique em **Build again** (compilar de novo) em **Settings → Advanced → Source mode**.

**Settings → Advanced → Source mode** mostra onde está a cópia. Ela fica na pasta `source`, ao lado de `desktop-settings.json` (veja [Encontrar os seus dados e configurações](#find-your-data-and-settings)). Ela não faz parte da pasta de dados, então um backup não a inclui.

<a id="if-a-build-fails"></a>

### Se uma compilação falhar

O aplicativo diz o que falhou e roda a versão embutida. O modo de código-fonte continua ativado, e nada é excluído da cópia. O mesmo acontece quando uma cópia alterada para logo depois de iniciar.

- Peça à Professor Mari para consertar a mudança. Ela pode ler o que falhou e ainda alcança a cópia.
- Ou desfaça a mudança na cópia e clique em **Build again**.

O aplicativo recusa uma mudança que salvaria os seus dados de um jeito que a versão embutida não consegue ler. Nesse caso, Marinara continua funcionando como antes.

### Quando o aplicativo é atualizado

O aplicativo é atualizado como sempre, e as mudanças na sua cópia são aplicadas à nova versão. Se o modo de código-fonte estiver ativado, isto acontece depois da atualização:

1. Marinara inicia com a versão embutida, para que você possa continuar na hora.
2. O aplicativo baixa o código-fonte da nova versão e aplica as mudanças sobre ele. Uma janela de progresso mostra o andamento. **Cancel** interrompe o processo por enquanto.
3. Quando a nova cópia está compilada, Marinara reinicia, o que interrompe qualquer resposta que ele esteja escrevendo. Depois, roda a partir da nova cópia, e o aplicativo exclui a antiga.

Isso baixa cerca de 150 MB e as bibliotecas novas nesta versão. São necessários 2 GB de espaço livre. Se você estiver sem conexão com a internet ou clicar em **Cancel**, o aplicativo mantém a cópia antiga e tenta de novo na próxima inicialização.

Se o modo de código-fonte estiver desativado, o aplicativo não baixa nada depois de uma atualização. As mudanças são aplicadas quando você ativa o modo de código-fonte de novo.

### Se uma mudança entrar em conflito com a nova versão

Uma nova versão pode ter outro texto nas mesmas linhas que você ou a Professor Mari alteraram. Nesse caso, o aplicativo lista esses arquivos, até dez deles, e não aplica nenhuma das suas mudanças. O arquivo `logs/server.log` na pasta de dados lista todos eles. Marinara roda a versão embutida, o modo de código-fonte fica desativado, e a cópia antiga continua como estava.

1. Clique em **Accept** nessa mensagem para continuar sem as mudanças nesses arquivos. Todas as outras mudanças são aplicadas. Para fazer isso depois, ative o modo de código-fonte de novo. O aplicativo lista os mesmos arquivos antes de você aceitar.
2. Quando Marinara rodar a partir da nova cópia, peça à Professor Mari para refazer as mudanças que ficaram de fora. Ela as encontra na pasta `left-out-changes` da nova cópia, ao lado dos arquivos como estavam antes da mudança. **Settings → Advanced → Source mode** mostra onde essa pasta está.
3. Exclua a pasta `left-out-changes` quando não precisar mais dela.

O aplicativo também mantém a cópia antiga com todas as mudanças, na pasta `source` ao lado de `desktop-settings.json`. A pasta tem o número da versão antiga no nome. Você pode excluí-la, junto com a pasta de mesmo nome que termina em `.tools`.

Uma mudança também pode ser aplicada sem conflito, mas não funcionar com a nova versão, impedindo que a nova cópia seja compilada ou inicie de primeira. Nesse caso, o aplicativo também mantém a cópia antiga. Veja [Se uma compilação falhar](#if-a-build-fails).

### Desativar o modo de código-fonte

1. Desative **Run Marinara Engine from its source** em **Settings → Advanced → Source mode**.
2. Clique em **Accept**. Marinara reinicia e roda a versão embutida.

A cópia fica no disco com as mudanças feitas nela, e o aplicativo a usa de novo quando você ativa o modo de código-fonte. Para liberar o espaço, desative o modo de código-fonte e depois exclua a pasta `source`.

## O que muda em relação a rodar a partir do código-fonte

- **Professor Mari** não pode ler nem alterar arquivos do programa, executar comandos de shell ou instalar bibliotecas. O aplicativo não tem arquivos do programa que ela possa alterar até você ativar o [modo de código-fonte](#let-professor-mari-change-marinaras-own-code). Ela continua criando e editando personagens, personas, lorebooks e presets.
- **Claude (Subscription)** tem um botão **Sign in** (entrar) enquanto o Claude Code, o programa por trás dele, não tem uma sessão iniciada. O botão só aparece na janela do próprio aplicativo, não em um navegador.
- **Claude Code** não faz parte do aplicativo. Marinara usa o do seu computador quando ele é novo o bastante. Caso contrário, baixa a própria cópia na primeira vez que você testar ou usar a conta. Veja [Quando Marinara baixa o Claude Code](../connections/subscription-clis.md#when-marinara-downloads-claude-code).
- **Em um Mac com processador Intel**, os modelos locais pequenos do Memory Recall (que traz de volta mensagens antigas), da conversão de fala em texto, das vozes e do leitor de humor dos avatares não rodam. Para os três primeiros, você pode usar a conta de um serviço.
- **Speech-to-text** (fala para texto), o botão de microfone nos campos de texto do chat, não funciona na janela do aplicativo. Escolha **Open in browser** no menu do ícone da bandeja e dite ali, em um navegador com suporte a isso, como o Chrome ou o Safari. Em um Mac, o aplicativo não consegue usar o microfone de jeito nenhum.
- **O corretor ortográfico** segue o idioma do seu sistema no Windows e no Linux e funciona sem conexão com a internet em inglês, francês, alemão, hindi, coreano, polonês, português, russo e espanhol. Para qualquer outro idioma, não há corretor ortográfico no Linux, e o Windows usa o dele se tiver esse idioma instalado. O macOS usa o próprio corretor ortográfico.
- **Clique com o botão direito** em uma palavra sublinhada para escolher uma sugestão ou **Add to dictionary** (adicionar ao dicionário). No macOS e no Windows, **Add to dictionary** também coloca a palavra no dicionário do sistema, que outros programas usam. Em qualquer campo de texto, o clique com o botão direito oferece **Cut** (recortar), **Copy** e **Paste** (colar).
- **As atualizações** vêm do próprio aplicativo. **Settings** tem **Release Channel** (canal de versão), mas não tem **Apply Update** (aplicar a atualização). Veja [Trocar para um canal de pré-lançamento](#switch-to-a-pre-release-channel).

## Desinstalar o aplicativo

- **Windows:** desinstale **Marinara Engine** em **Installed apps** (aplicativos instalados).
- **macOS:** saia do aplicativo e depois exclua-o da pasta Aplicativos.
- **Linux, arquivo `.deb`:** execute `sudo apt-get remove marinara-engine-desktop`.
- **Linux, AppImage:** saia do aplicativo e depois exclua o arquivo.

Os seus dados continuam no computador, então uma instalação futura os encontra de novo. Para excluí-los também, exclua a pasta `Marinara Engine` que contém a pasta de dados (veja [Encontrar os seus dados e configurações](#find-your-data-and-settings)). Se você moveu a pasta de dados, exclua essa pasta também. Antes disso, procure `FILE_STORAGE_DIR` no arquivo `.env` da pasta de dados e também nas variáveis de ambiente do computador, se alguma vez você a definiu ali. A do ambiente [tem prioridade](../CONFIGURATION.md#edit-the-env-file). Se ela indicar uma pasta em outro lugar, os seus personagens e chats estão nessa pasta, então exclua-a também.

> **Aviso:** excluir essas pastas exclui os seus personagens e chats. Antes, [baixe um backup](../data/backup-and-restore.md#download-backup).

Em um Mac, a pasta `~/Library/Caches/marinara-engine-desktop-updater` também continua lá. Ela guarda a última atualização baixada, e você pode excluí-la.

## Se alguma coisa der errado

Veja [Problemas no aplicativo para computador](../TROUBLESHOOTING.md#desktop-app-problems).

## Guias relacionados

- [Instalação do Marinara Engine](../INSTALLATION.md)
- [Atualizando Marinara Engine](../UPGRADING.md)
- [Acesso remoto: login e lista de IPs permitidos](../REMOTE_ACCESS.md)
- [Onde o Marinara guarda os seus dados](../data/where-data-is-stored.md)
