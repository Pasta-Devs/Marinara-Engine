# Instalação do Marinara Engine

Marinara roda no seu próprio dispositivo. Escolha abaixo o guia do seu dispositivo.

## Escolha a plataforma

| Seu dispositivo | Guia |
| ----------------------- | ---------------------------------------------------- |
| Windows, macOS ou Linux | [Aplicativo para computador](installation/desktop-app.md) |
| Celular ou tablet Android | [Aplicativo Android](installation/android-app.md) |
| Docker ou Podman | [Rodar em contêiner (Docker / Podman)](installation/containers.md) |
| iPhone ou iPad | [Aplicativo para iPhone e iPad](installation/iphone-app.md) ou [Safari](installation/ios-pwa.md) |

## Qual devo escolher?

- **Windows, macOS ou Linux:** use o aplicativo para computador. Você baixa um único arquivo, e Marinara abre em uma janela própria. Se você já usa Marinara no computador, o aplicativo oferece copiar os seus dados.
- **Android:** use o aplicativo Android. Ele roda Marinara no celular por conta própria. Ele também pode abrir um Marinara em outro dispositivo.
- **Um servidor doméstico ou outro computador sem tela:** use o Docker ou o Podman. O contêiner não precisa de Node.js e não compila nada, mas você precisa instalar o Docker antes.
- **iPhone ou iPad:** o aplicativo roda Marinara no iPhone ou iPad por conta própria. Ele também pode abrir um Marinara em outro dispositivo. O aplicativo está em testes e chegará à App Store quando a Apple o aprovar. Até lá, rode Marinara em um computador ou servidor doméstico e [abra-o no Safari](installation/ios-pwa.md).
- **Você quer editar o código:** rode a partir do código-fonte. Isso significa baixar o código e compilar o aplicativo no seu computador. Veja [Windows sem o inicializador](installation/windows.md#manual-setup-without-the-launcher) ou [macOS e Linux sem o inicializador](installation/macos-linux.md#manual-setup-without-the-launcher).

### Jeitos antigos de instalar

Para uma instalação nova, use um dos aplicativos acima. Estes jeitos serão removidos em uma versão futura; veja [Passar uma instalação existente para um aplicativo](UPGRADING.md#move-an-existing-install-into-an-app). Rodar Marinara sem janela (headless) com Docker ou Podman, por exemplo em um servidor, continua tendo suporte.

| Jeito antigo | Guia |
| -------------------------------- | ------------------------------------------------------------------ |
| Instalador do Windows ou `start.bat` | [Instalação no Windows](installation/windows.md) |
| `start.sh` no macOS ou no Linux | [Guia de instalação no macOS / Linux](installation/macos-linux.md) |
| Termux no Android | [Instalação no Android com o Termux](installation/android-termux.md) |

## Do que você precisa

- Para o aplicativo para computador: mais nada.
- Para o aplicativo Android: Android 8 ou mais novo. Para rodar Marinara no próprio celular, ele também precisa de um **Android System WebView** recente. Veja [Antes de começar](installation/android-app.md#before-you-start).
- Para o aplicativo para iPhone e iPad: iOS 16 ou iPadOS 16, ou mais novo. Para rodar Marinara no próprio dispositivo, você precisa da versão 17.4 ou mais nova.
- Para rodar a partir do código-fonte: **Node.js** 24, 25 ou 26, e **Git**. O Node.js executa o aplicativo. O Git baixa o código e o atualiza. Os guias de cada plataforma trazem os links dos dois downloads.
- Para Docker ou Podman: sem Node.js. A configuração recomendada com Compose usa o Git uma vez, para baixar os arquivos do projeto.

## Abrir Marinara

O aplicativo para computador e os aplicativos para celular mostram Marinara em uma janela própria. Com qualquer outra instalação, abra este endereço em um navegador no mesmo dispositivo enquanto Marinara roda. Não use esse endereço a partir de outro dispositivo.

```text
http://127.0.0.1:7860
```

`127.0.0.1` significa este dispositivo. `7860` é a porta padrão, o número em que o aplicativo escuta.

## Abrir Marinara no celular

O [aplicativo Android](installation/android-app.md) e o [aplicativo para iPhone e iPad](installation/iphone-app.md) rodam Marinara sem outro dispositivo. Para abrir pelo celular um Marinara que roda em um computador ou servidor doméstico, veja [Acesso pelo celular ou tablet](REMOTE_ACCESS.md#access-from-a-phone-or-tablet). Para abri-lo no Safari em um iPhone ou iPad, veja [iOS e iPadOS](installation/ios-pwa.md).

## Depois de instalar

Leia [Primeiros passos com Marinara Engine](home/welcome.md) para adicionar uma conexão, criar ou importar um personagem e começar um chat. Para atualizar mais tarde, veja [Atualizando Marinara Engine](UPGRADING.md). Para testar uma versão de pré-lançamento como **Staging/UAT** ou **ui/kolacheee**, veja [Canais de versão](installation/release-channels.md).

## Guias relacionados

- [Atualizando Marinara Engine](UPGRADING.md)
- [Acesso remoto: login e lista de IPs permitidos](REMOTE_ACCESS.md)
- [Referência de configuração do servidor](CONFIGURATION.md)
- [Primeiros passos com Marinara Engine](home/welcome.md)
