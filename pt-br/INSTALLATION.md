# Instalação do Marinara Engine

Marinara roda no seu próprio dispositivo. Escolha abaixo o guia do seu dispositivo.

## Escolha a plataforma

| Seu dispositivo | Guia |
| --- | --- |
| Windows, macOS ou Linux | [Aplicativo para computador](installation/desktop-app.md) |
| Celular ou tablet Android | [Aplicativo Android](installation/android-app.md) |
| Docker ou Podman | [Rodar em contêiner (Docker / Podman)](installation/containers.md) |
| iPhone ou iPad | [Guia do PWA para iOS / iPadOS](installation/ios-pwa.md) |

## Qual devo escolher?

- **Windows, macOS ou Linux:** use o aplicativo para computador. Você baixa um único arquivo, e Marinara abre em uma janela própria. Se você já usa Marinara no computador, o aplicativo oferece copiar os seus dados.
- **Android:** use o aplicativo Android. Ele roda Marinara no celular por conta própria. Ele também pode abrir um Marinara em outro dispositivo.
- **Um servidor doméstico ou outro computador sem tela:** use o Docker ou o Podman. O contêiner não precisa de Node.js e não compila nada, mas você precisa instalar o Docker antes.
- **iPhone ou iPad:** Marinara não consegue rodar o servidor nesses dispositivos. Rode o servidor em um computador, em um servidor doméstico ou em um dispositivo Android e depois abra Marinara no Safari. O guia de iOS explica como.
- **Você quer editar o código:** rode a partir do código-fonte. Isso significa baixar o código e compilar o aplicativo no seu computador. Veja [Windows sem o inicializador](installation/windows.md#manual-setup-without-the-launcher) ou [macOS e Linux sem o inicializador](installation/macos-linux.md#manual-setup-without-the-launcher).

### Jeitos antigos de instalar

Estes jeitos ainda funcionam nesta versão, e uma versão futura vai removê-los. Para uma instalação nova, use um dos aplicativos acima. Para levar os seus dados para um aplicativo, veja [Passar uma instalação existente para um aplicativo](UPGRADING.md#move-an-existing-install-into-an-app).

| Jeito antigo | Guia |
| --- | --- |
| Instalador do Windows ou `start.bat` | [Instalação no Windows](installation/windows.md) |
| `start.sh` no macOS ou no Linux | [Guia de instalação no macOS / Linux](installation/macos-linux.md) |
| Termux no Android | [Instalação no Android com o Termux](installation/android-termux.md) |

## Do que você precisa

- Para o aplicativo para computador: mais nada.
- Para o aplicativo Android: Android 8 ou mais novo. Para rodar Marinara no próprio celular, ele também precisa de um **Android System WebView** recente. Veja [Antes de começar](installation/android-app.md#before-you-start).
- Para rodar a partir do código-fonte: **Node.js** 24, 25 ou 26, e **Git**. O Node.js executa o aplicativo. O Git baixa o código e o atualiza. Os guias de cada plataforma trazem os links dos dois downloads.
- Para Docker ou Podman: sem Node.js. A configuração recomendada com Compose usa o Git uma vez, para baixar os arquivos do projeto.

## Abrir Marinara

O aplicativo para computador e o aplicativo Android mostram Marinara em uma janela própria. Com qualquer outra instalação, abra este endereço em um navegador no mesmo dispositivo enquanto Marinara roda. Não use esse endereço a partir de outro dispositivo.

```text
http://127.0.0.1:7860
```

`127.0.0.1` significa este dispositivo. `7860` é a porta padrão, o número em que o aplicativo escuta. Os inicializadores (os scripts que iniciam Marinara) também deixam outros dispositivos da sua rede alcançá-lo, mas esses dispositivos ficam bloqueados até você definir um login. O aplicativo para computador só responde neste computador até você [permitir que outros dispositivos se conectem](installation/desktop-app.md#let-other-devices-connect). Uma instalação com Docker ou Podman só responde neste dispositivo até você mudar a linha da porta; veja [Contêineres](installation/containers.md#open-marinara-from-another-device).

## Abrir Marinara no celular

Em um celular Android, o [aplicativo Android](installation/android-app.md) roda Marinara sem outro dispositivo. Para abrir um Marinara que roda em outro lugar:

1. Instale e inicie Marinara em um computador ou em um servidor doméstico.
   Com o aplicativo para computador, siga antes [Permitir que outros dispositivos se conectem](installation/desktop-app.md#let-other-devices-connect). Com Docker ou Podman, siga antes [Abrir Marinara a partir de outro dispositivo](installation/containers.md#open-marinara-from-another-device).
2. Defina um login nesse dispositivo. Veja [Acesso remoto](REMOTE_ACCESS.md#option-1-login-recommended).
3. Em Marinara, nesse dispositivo, vá em **Settings → Advanced → Access** (Configurações → Avançado → Acesso). Em **Open on a phone or tablet** (abrir no celular ou no tablet), você vê o endereço e um QR code dele. Se houver vários endereços, escolha o da rede que o seu celular usa. Se não aparecer nenhum endereço, siga [Acesso pelo celular ou tablet](REMOTE_ACCESS.md#access-from-a-phone-or-tablet).
4. No celular, escaneie o QR code com a câmera ou abra o endereço em um navegador. No aplicativo Android, [conecte-se a ele](installation/android-app.md#connect-to-marinara-on-another-device).

Para iPhone, veja [Guia do PWA para iOS / iPadOS](installation/ios-pwa.md).

## Depois de instalar

Leia [Primeiros passos com Marinara Engine](home/welcome.md) para adicionar uma conexão, criar ou importar um personagem e começar um chat. Para atualizar mais tarde, veja [Atualizando Marinara Engine](UPGRADING.md).

## Guias relacionados

- [Guia de instalação do aplicativo para computador](installation/desktop-app.md)
- [Guia de instalação do aplicativo Android](installation/android-app.md)
- [Rodar em contêiner (Docker / Podman)](installation/containers.md)
- [Instalação no Windows](installation/windows.md)
- [Guia de instalação no macOS / Linux](installation/macos-linux.md)
- [Instalação no Android (Termux)](installation/android-termux.md)
- [Guia do PWA para iOS / iPadOS](installation/ios-pwa.md)
- [Atualizando Marinara Engine](UPGRADING.md)
- [Primeiros passos com Marinara Engine](home/welcome.md)
