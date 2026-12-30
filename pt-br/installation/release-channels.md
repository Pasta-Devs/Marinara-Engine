# Canais de versão

Um canal de versão é a versão do Marinara que você usa. A maioria das pessoas fica no **Latest stable**. Troque para outro canal para testar recursos novos antes de serem lançados, e volte quando quiser.

| Canal | Branch | O que é |
| --- | --- | --- |
| **Latest stable** | `main` | A versão publicada mais recente. É a escolha normal. |
| **Staging/UAT** | `staging` | A próxima versão, enquanto é testada. Recebe recursos novos primeiro e pode ter bugs. |
| **ui/kolacheee** | `ui/kolacheee` | A versão do kolacheee, com outro layout e outro design. Recebe todo dia as mudanças do **Staging/UAT**, mais mudanças próprias. |

Um branch é uma linha de trabalho no código do Marinara no GitHub. A lista de canais pode mudar sem atualizar o aplicativo.

> **Aviso:** Um canal de pré-lançamento pode salvar seus dados em um formato de armazenamento mais novo, que o **Latest stable** não consegue abrir. Faça um backup com **Download backup** (baixar backup) antes de trocar. Veja [Voltar para uma versão anterior](../UPGRADING.md#downgrading-to-an-older-version).

<a id="which-way-works-on-your-device"></a>

## Qual jeito funciona no seu dispositivo

| Sua instalação | Como trocar |
| --- | --- |
| Aplicativo para desktop no Windows, macOS ou Linux | Nas **Settings** (Configurações) do aplicativo. Veja [Aplicativo para desktop](#desktop-app). |
| Aplicativo Android do GitHub | Nas **Settings** (Configurações) do aplicativo. Veja [Aplicativo Android](#android-app). |
| Aplicativo Android do Google Play | Não é possível. Instalações do Google Play não têm **Release channel** (canal de versão). Use o aplicativo do GitHub para testar um canal. |
| Aplicativo para iPhone ou iPad | Com um link do TestFlight para cada canal. Veja [Aplicativo para iPhone e iPad](#iphone-and-ipad-app). |
| `start.bat`, `start.sh` ou Termux | Nas **Settings** (Configurações) ou com dois comandos. Veja [Instalações com inicializador ou a partir do código-fonte](#launcher-and-source-installs). |
| Docker ou Podman | Só **Latest stable** e **Staging/UAT**. Veja [Docker ou Podman](#docker-or-podman). |

<a id="desktop-app"></a>

## Aplicativo para desktop

O aplicativo para desktop vem com **Latest stable**. Você troca o canal no aplicativo. Para uma instalação nova, instale primeiro o aplicativo, veja [Aplicativo para desktop](desktop-app.md), e depois troque.

### Trocar para ui/kolacheee ou Staging/UAT

1. Abra **Settings → Advanced → Server & updates** (Configurações → Avançado → Servidor e atualizações) e encontre **Release channel** (canal de versão).
2. Escolha **ui/kolacheee** ou **Staging/UAT**. A linha abaixo diz o que é esse canal.
3. Clique em **Switch channel** (trocar de canal) e depois em **Accept** (aceitar) na pergunta do aplicativo.
4. Clique em **Restart now** (reiniciar agora), ou em **Later** (mais tarde) para trocar na próxima vez que você iniciar o aplicativo.

A primeira inicialização em um canal leva dez minutos ou mais, porque o aplicativo baixa o branch do GitHub e faz o build. Depois, o menu do ícone da bandeja mostra **Channel:** (canal) seguido do nome do canal.

### Voltar para o Latest stable

Escolha **Latest stable** em **Release channel** (canal de versão), clique em **Switch channel** (trocar de canal) e reinicie o aplicativo. Para passar entre **ui/kolacheee** e **Staging/UAT**, escolha o outro do mesmo jeito.

Para atualizações, backups e o que acontece quando um build falha, veja [Trocar para um canal de pré-lançamento](desktop-app.md#switch-to-a-pre-release-channel).

<a id="android-app"></a>

## Aplicativo Android

Os canais de versão só existem no aplicativo Android do GitHub. Uma cópia do Google Play recebe suas versões pelo Google Play. Para instalar o aplicativo do GitHub, veja [Aplicativo Android](android-app.md).

### Trocar para ui/kolacheee ou Staging/UAT

1. Abra **Settings → Advanced → App version** (Configurações → Avançado → Versão do aplicativo) e encontre **Release channel** (canal de versão).
2. Escolha **ui/kolacheee** ou **Staging/UAT**.
3. Toque em **Switch channel** (trocar de canal). O aplicativo baixa o canal e mostra o progresso.
4. Toque em **Restart now** (reiniciar agora). O Marinara inicia de novo no canal novo.

O download precisa de conexão com a internet e de algum espaço livre.

### Voltar para o Latest stable

Escolha **Latest stable** em **Release channel** (canal de versão), toque em **Switch channel** (trocar de canal) e depois em **Restart now** (reiniciar agora).

Para atualizações e o que acontece quando um canal não inicia, veja [Trocar para um canal de pré-lançamento](android-app.md#switch-to-a-pre-release-channel).

<a id="iphone-and-ipad-app"></a>

## Aplicativo para iPhone e iPad

Um aplicativo de iPhone não consegue baixar uma versão nova de si mesmo. Por isso, cada canal de pré-lançamento vem como um build próprio do TestFlight. O TestFlight é o aplicativo da Apple para testar aplicativos antes de chegarem à App Store.

### Trocar para ui/kolacheee ou Staging/UAT

1. Instale o **TestFlight** pela App Store.
2. No seu iPhone ou iPad, abra o link do canal que você quer: [ui/kolacheee no TestFlight](https://testflight.apple.com/join/dQFpkG5g) ou [Staging/UAT no TestFlight](https://testflight.apple.com/join/j5NWcw7e).
3. Toque em **Accept** (aceitar) e depois em **Install** (instalar) no TestFlight. O build do TestFlight substitui o aplicativo que você tem, e seus dados ficam.

Entre em um canal só. Com dois, o TestFlight instala o build que for mais novo. Para passar de um canal para o outro, abra no TestFlight o canal que você vai deixar, toque em **Stop Testing** (parar de testar) e depois abra o link do outro.

Para ver qual canal você usa, abra **Settings → Advanced → App version** (Configurações → Avançado → Versão do aplicativo) e encontre **Release channel** (canal de versão).

### Voltar para o Latest stable

Instale o Marinara Engine pela App Store quando a Apple o aprovar. Até lá, os canais do TestFlight são o único jeito de usar o aplicativo. Veja [Testar uma versão de pré-lançamento](iphone-app.md#try-a-pre-release-version).

<a id="launcher-and-source-installs"></a>

## Instalações com inicializador ou a partir do código-fonte

Isto é para o Marinara instalado com `start.bat`, `start.sh` ou Termux, ou montado à mão a partir do código. Essas instalações são uma cópia Git de um branch. Toda vez que inicia, o inicializador atualiza a partir do branch em que você está, desde que esse branch seja um canal da lista.

### Trocar nas configurações

1. Abra o Marinara em `http://127.0.0.1:7860` no computador que o roda.
2. Abra **Settings → Advanced → Server & updates** (Configurações → Avançado → Servidor e atualizações) e encontre **Release channel** (canal de versão).
3. Escolha **ui/kolacheee**, **Staging/UAT** ou **Latest stable**.
4. Clique em **Switch to** (trocar para) seguido do nome do canal. O botão mostra **Switching…** (trocando…) enquanto trabalha.
5. Espere a mensagem "Update applied successfully. Please relaunch the app to use the new version." (atualização aplicada; reinicie o aplicativo para usar a versão nova). O Marinara então para. Inicie-o de novo com o seu inicializador.

As versões 2.5.4 e anteriores só mostram **Latest stable** e **Staging/UAT**. Nelas, troque primeiro para **Staging/UAT**. Depois **ui/kolacheee** aparece na lista e você pode trocar de novo.

O botão funciona no computador que roda o Marinara. Outro dispositivo precisa das configurações de [Apply update](../UPGRADING.md#apply-update).

### Trocar com comandos

Pare o Marinara e abra um terminal na pasta do Marinara: o Prompt de Comando no Windows, o Termux no Android. Os comandos são os mesmos em todos os sistemas.

Para **ui/kolacheee**:

```bash
git fetch origin +refs/heads/ui/kolacheee:refs/remotes/origin/ui/kolacheee
git checkout -B ui/kolacheee origin/ui/kolacheee
```

Para **Staging/UAT**:

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

De volta para **Latest stable**:

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
git checkout -B main origin/main
```

Depois inicie o Marinara com o seu inicializador, como sempre (`start.bat`, `./start.sh` ou `./start-termux.sh`). Ele instala e faz o build do branch novo, e passa a segui-lo a cada inicialização.

Se o `git checkout` disser que suas mudanças locais seriam sobrescritas, você alterou arquivos na pasta do Marinara. Guarde uma cópia deles, rode `git stash` e rode os comandos de novo.

### Instalar o ui/kolacheee desde o começo

Para montar uma cópia nova no **ui/kolacheee**, informe o branch ao baixar o código:

```bash
git clone --branch ui/kolacheee https://github.com/Pasta-Devs/Marinara-Engine.git
```

Depois siga o resto de [Instalação no Windows](windows.md#install-from-source) ou [Instalação no macOS e no Linux](macos-linux.md).

<a id="docker-or-podman"></a>

## Docker ou Podman

Só existem imagens de contêiner para **Latest stable** e **Staging/UAT**, então contêineres não conseguem rodar o **ui/kolacheee**. Para passar entre esses dois, troque a tag da imagem, veja [Instalação em contêiner](containers.md). Dê ao **Staging/UAT** um volume próprio, para que ele não altere seus dados estáveis.

Para testar o **ui/kolacheee** em um servidor, use uma [instalação com inicializador ou a partir do código-fonte](#launcher-and-source-installs).
