# Guia de instalação do aplicativo Android

O aplicativo Android do Marinara Engine roda Marinara no celular ou no tablet por conta própria. Ele não precisa de computador nem do Termux. Ele também pode abrir um Marinara que roda em outro dispositivo, como o seu computador.

<a id="before-you-start"></a>

## Antes de começar

- Você precisa do Android 8 ou mais novo.
- Para rodar Marinara no próprio celular, você também precisa da versão 124 ou mais nova do **Android System WebView**, a parte do Android que mostra páginas da web dentro dos aplicativos. O Google Play cuida da atualização. Em alguns celulares, o Chrome faz esse trabalho, e o aplicativo diz qual dos dois atualizar.

Com uma versão mais antiga, o aplicativo ainda pode abrir um Marinara em outro dispositivo.

<a id="install-the-app"></a>

## Instalar o aplicativo

1. No celular, toque em [Baixar o aplicativo Android](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk). O arquivo é `marinara-engine-android-app.apk`. APK é o arquivo de instalação de um aplicativo Android.
2. Abra o arquivo baixado e deixe o Android instalar o aplicativo.
3. Abra **Marinara Engine**.
4. Abaixo de **Are you 18 or older?** (você tem 18 anos ou mais?), toque em **Yes** (sim). **No** (não) fecha o aplicativo.
5. Leia os pontos principais dos termos de uso e toque em **Accept** (aceitar).

O aplicativo pergunta a sua idade uma vez. Se os termos mudarem depois, ele pode mostrá-los mais uma vez.

> **Observação:** `marinara-engine-android.apk`, sem `-app` no nome, é o APK para Termux. Ele é o jeito antigo de rodar Marinara no Android e um aplicativo separado. Veja o [guia do Termux](android-termux.md).

## Iniciar Marinara no celular

1. Toque em **Start Marinara Engine** (iniciar o Marinara Engine).
2. Espere até a tela inicial abrir.
3. Adicione a conta de um serviço de IA. Veja [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md).

Na próxima vez que você abrir o aplicativo, ele inicia Marinara sozinho.

Os seus chats e personagens são salvos no celular. Só o aplicativo pode abrir esse Marinara. Um navegador ou outro dispositivo não consegue.

Se não funcionou:

- **Não há nenhum botão Start Marinara Engine.** O Android System WebView ou o Chrome está antigo demais. Atualize no Google Play o aplicativo que a tela indica e depois abra Marinara Engine de novo.
- **This is taking longer than usual.** (Isto está demorando mais do que o normal.) Continue esperando ou toque em **Try again** (tentar de novo).

Para outras mensagens, veja [Problemas no aplicativo Android](../TROUBLESHOOTING.md#android-app-problems).

<a id="connect-to-marinara-on-another-device"></a>

## Conectar a um Marinara em outro dispositivo

Antes de começar, confira se o outro dispositivo deixa o celular entrar e se tem um login definido. Veja [Acesso remoto](../REMOTE_ACCESS.md#option-1-login-recommended). Os dois dispositivos precisam estar na mesma rede, a menos que você use o [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

1. Na tela de abertura do aplicativo, toque em **Click here to connect to it** (clique aqui para se conectar a ele). A caixa **Connect to your Engine** (conecte-se ao seu Engine) se abre.
2. Digite o endereço do outro dispositivo, como `192.168.1.50:7860`.
   Ou toque em **Scan** (escanear) e aponte o celular para o QR code em **Settings → Advanced → Access** (Configurações → Avançado → Acesso) no outro dispositivo. Nesse caso, o aplicativo se conecta sozinho.
3. Toque em **Connect** (conectar).
4. Entre quando Marinara pedir o login.

Um [proxy de login](../REMOTE_ACCESS.md#login-proxies-forward-auth) na frente do Marinara pode mostrar a própria página de login no aplicativo, mas a página de login do Google não abre ali.

O aplicativo pede acesso à câmera quando você toca em **Scan**. No Android 17 e mais novos, o Android também pergunta sobre **Nearby devices** (dispositivos por perto) na primeira vez. Dê a permissão, porque sem ela o aplicativo não consegue alcançar a sua rede.

<a id="switch-between-your-phone-and-another-device"></a>

### Alternar entre o celular e outro dispositivo

O aplicativo abre o Marinara que você usou por último. Para trocar, vá em **Settings → Advanced → Engine in this app** (Configurações → Avançado → Engine neste aplicativo). Toque em **Connect to another device** (conectar a outro dispositivo) quando Marinara roda no celular, ou em **Switch Engine** (trocar de Engine) quando ele roda em outro dispositivo. Você também pode tocar no ícone do aplicativo, segurar e escolher **Change server** (trocar de servidor).

## O que funciona de outro jeito no celular

Algumas coisas não funcionam quando Marinara roda no próprio celular.

| Indisponível no celular | O que você pode fazer |
| --- | --- |
| O Built-in model (modelo embutido), a conversão local de fala em texto e as vozes embutidas | Use a conta de um serviço. |
| As assinaturas do Claude, do ChatGPT e do Grok | Use uma chave de API. As assinaturas precisam de um programa em um computador. |
| Agentes sem versão para celular, como Calls, Noodle e Slurp | Veja em **Agent organizer** (organizador de agentes). Ele mostra **No phone version yet** (ainda sem versão para celular) neles. |
| Baixar cards de personagem e lorebooks dentro do Marinara | Baixe o arquivo no seu navegador e depois [importe-o](../characters/import-export.md#importing-a-character). |
| Criar sprites (imagens do personagem), remover planos de fundo e editar imagens | Faça isso em um computador. |
| Importar uma pasta inteira do SillyTavern | Importe os personagens, chats, presets (configurações salvas) e lorebooks (conjuntos de fatos do mundo) um por um. |
| O trabalho da Professor Mari com arquivos do programa | Não há substituto. Ela continua criando e editando personagens, personas, lorebooks e presets. |
| Extensões de outras pessoas | Use um Marinara em um computador. As que a Professor Mari escreve para você no celular rodam. |
| O multijogador, a busca de GIFs, as janelas separadas e o arquivo `.env` com as configurações do servidor | Use um Marinara em um computador. |

As ferramentas personalizadas que executam um script funcionam no celular, mas vêm desativadas. Ative **Run custom script tools** (executar ferramentas de script personalizadas) em **Settings → Advanced → Custom script tools** (Configurações → Avançado → Ferramentas de script personalizadas).

Quando o aplicativo mostra um Marinara de outro dispositivo, é esse dispositivo que faz o trabalho. Aí só faltam as janelas separadas.

Quando Marinara roda no próprio celular, você pode desativar dois downloads em segundo plano em **Settings → Advanced → Background requests** (Configurações → Avançado → Requisições em segundo plano). **Marinara notices** (avisos do Marinara) é o download, a cada hora, de [alertas dos mantenedores](../CONFIGURATION.md#marinara-notices), por exemplo sobre um problema de segurança. **Background model list refresh** (atualização das listas de modelos em segundo plano) é o download diário das [listas de modelos dos seus serviços online](../CONFIGURATION.md#background-model-list-refresh). Depois de ativar ou desativar o segundo, feche o aplicativo e abra de novo.

Quando Marinara roda no próprio celular, ele pergunta uma vez para cada serviço de IA antes de os seus chats irem para lá. A pergunta é, por exemplo, **Send your chats to …?** (enviar os seus chats para …?) com o nome do serviço. Toque em **Allow** (permitir) para concordar. Se você tocar em **Not now** (agora não), nada é enviado para lá. Para mudar a sua resposta, abra **Connections** (Conexões), toque em **⋯** na conta, escolha **Edit account** (editar conta) e veja em **What this phone sends** (o que este celular envia). Não há pergunta para um modelo no seu celular ou na sua rede doméstica. A mesma pergunta aparece quando você traduz uma mensagem com o Google Translate ou o DeepL pela primeira vez. Essa resposta se muda em **Chat settings** (configurações do chat), em **Translation** (tradução). Outros serviços que você mesmo configura, como o [espelhamento no Discord](../integrations/discord-mirror.md) ou o webhook de uma ferramenta personalizada, não geram pergunta.

### Mudar o ícone do aplicativo

Abra **Settings → Appearance → App style** e escolha um em **App icon** (ícone do aplicativo). A tela inicial mostra o novo ícone alguns segundos depois que você sai do aplicativo. A troca fecha o aplicativo, então ele começa do início na próxima vez que você o abrir. Veja [App icon](../appearance/appearance-settings.md#app-icon).

<a id="leave-the-app-during-a-reply"></a>

### Sair do aplicativo durante uma resposta

Você pode usar outro aplicativo ou bloquear o celular enquanto Marinara escreve uma resposta. Ele termina em segundo plano. Enquanto isso, o Android pode mostrar a notificação **Finishing your reply** (terminando a sua resposta).

Para receber uma notificação quando a resposta estiver pronta:

1. Abra **Settings → General → Notifications**.
2. Em **System notifications** (notificações do sistema), ative **Generation completions** (conclusões de geração). O Android pergunta se o aplicativo pode enviar notificações para você.
3. Toque em **Allow** (permitir).

A notificação diz quem escreveu e "Open Marinara to read it." Toque nela para abrir o aplicativo. Se você não permitiu as notificações, ainda pode permitir para o Marinara Engine nas configurações do Android.

Quando o aplicativo mostra um Marinara de outro dispositivo, você só recebe essa notificação se a resposta ficar pronta nos primeiros segundos depois de você sair do aplicativo. Para respostas mais longas, use as [notificações push](../settings/settings-overview.md#get-notifications-on-your-phone-while-marinara-is-closed).

Não deslize o aplicativo para fora da lista de aplicativos recentes e não toque em **Stop** (parar) na lista de aplicativos ativos do Android. A resposta inacabada se perderia. Uma resposta também pode ser cortada quando o uso da bateria do aplicativo está definido como **Restricted** (restrito) nas configurações do Android.

<a id="update-the-app"></a>

## Atualizar o aplicativo

O aplicativo não procura versões novas sozinho. Para ver a versão que você tem, abra **Settings → Advanced → App version** (Configurações → Avançado → Versão do aplicativo).

Se você instalou o aplicativo pelo Google Play, o Google Play o atualiza. Se você instalou o arquivo do GitHub:

1. Toque de novo em [Baixar o aplicativo Android](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk). O link sempre traz a versão mais recente.
2. Abra o arquivo baixado e deixe o Android instalá-lo por cima do aplicativo que você tem.

Os seus chats e configurações continuam lá.

> **Aviso:** não remova o aplicativo para atualizá-lo. O Android exclui os seus chats e personagens junto com o aplicativo.

Se o aplicativo mostra um Marinara de outro dispositivo, atualize Marinara lá também. Veja [Atualizando Marinara Engine](../UPGRADING.md).

<a id="switch-to-a-pre-release-channel"></a>

## Trocar para um canal de pré-lançamento

Um canal de versão é a versão do Marinara que o app executa. A **Latest Stable** vem com o app. Os outros canais, como o **Staging/UAT**, são versões ainda em teste: recebem as novidades primeiro e podem ter bugs.

Os canais de versão só existem no app do GitHub. Uma cópia do Google Play recebe as versões pelo Google Play e não tem **Release Channel**.

1. Abra **Settings → Advanced → App Version** (Configurações → Avançado → Servidor e atualizações) e encontre **Release Channel** (canal de versão).
2. Escolha um canal. A linha abaixo dele diz o que é esse canal.
3. Toque em **Switch channel** (Trocar de canal). O app baixa o canal e mostra o progresso.
4. Toque em **Restart now** (Reiniciar agora). O Marinara reinicia no novo canal.

O download precisa de conexão com a internet e de algum armazenamento livre. O app verifica cada download antes de usá-lo. Se um canal parar duas vezes ao iniciar, o app volta para a **Latest Stable** e explica o motivo em **Release Channel**. Se seus dados já estiverem em um formato que a **Latest Stable** não consegue abrir, o app continua no canal.

Quando um canal salva seus dados em um formato de armazenamento mais novo que o dos seus dados, o app primeiro copia seus dados para um backup no armazenamento privado dele. A **Latest Stable** do seu app pode não abrir dados no formato mais novo. Para ter uma cópia que você possa restaurar em qualquer lugar, [baixe um backup](#keep-a-copy-of-your-data) antes de trocar.

<a id="update-a-pre-release-channel"></a>

### Atualizar um canal de pré-lançamento

Quando o canal tem uma versão mais nova, o Marinara pergunta ao iniciar. Toque em **Download update** (Baixar atualização) e depois em **Restart now** quando ela estiver pronta. Com **Later** (Mais tarde), o Marinara pergunta de novo na próxima vez.

Algumas versões de um canal precisam de uma versão mais nova do próprio app. Nesse caso, **Release Channel** diz para atualizar o app primeiro: veja [Atualizar o app](#update-the-app).

<a id="go-back-to-latest-stable"></a>

### Voltar para a Latest Stable

Escolha **Latest Stable** em **Release Channel**, toque em **Switch channel** e depois em **Restart now**. Se seus dados estiverem em um formato de armazenamento mais novo do que a **Latest Stable** do app consegue abrir, o app não deixa voltar. Fique no canal até uma atualização do app trazer uma **Latest Stable** que o abra, ou restaure um backup de antes da troca.

<a id="keep-a-copy-of-your-data"></a>

## Guardar uma cópia dos seus dados

Os seus dados ficam no armazenamento privado do aplicativo, que nenhum outro aplicativo consegue ler. O Android os exclui quando você remove o aplicativo ou usa **Clear storage** (limpar armazenamento). Os backups automáticos ficam no mesmo armazenamento, então são excluídos junto.

1. Abra **Settings → Data → Backup & restore** (Configurações → Dados → Backup e restauração).
2. Toque em **Download backup** (baixar o backup). O aplicativo salva um arquivo ZIP na pasta Downloads.
3. Copie o arquivo para outro dispositivo.

> **Aviso:** um backup contém as suas chaves de API salvas e o arquivo que as desbloqueia. Nunca o compartilhe.

### Mudar para um celular novo

A partir do Android 12, a transferência de celular para celular do próprio Android leva os seus dados junto, até 2 GB. Acima disso, ela não leva nada e não avisa você. O backup em nuvem do Google nunca contém os seus dados. Faça um backup antes e guarde o celular antigo até ver os seus chats no novo.

O endereço de um Marinara em outro dispositivo e o login dele não são transferidos. Conecte-se de novo no celular novo.

<a id="move-your-data-over-from-termux"></a>

## Trazer os seus dados do Termux

Você transfere os seus dados do Termux para o aplicativo com um arquivo de backup. Os dois aplicativos podem ficar no celular ao mesmo tempo, então nada se perde se você precisar recomeçar.

Antes de começar, [instale o aplicativo](#install-the-app). Libere um pouco de espaço: a importação precisa de cerca de duas vezes o tamanho do arquivo de backup, além do próprio arquivo.

1. Inicie Marinara no Termux e abra `http://127.0.0.1:7860` no Chrome, no mesmo celular. Se você mudou `PORT` ou `HOST` ou configurou um certificado (`SSL_CERT`), abra o endereço que o Termux mostra depois de `Local browser URL`. Se essa linha não aparecer, abra o que vem depois de `Starting Marinara Engine on`.
   Se você usa o APK para Termux, toque em **Open in browser** (abrir no navegador) no inicializador dele e depois em **Retry connection** (tentar conectar novamente). Não use a janela do próprio APK, porque ela não consegue salvar o backup.
2. Espere até Marinara terminar as respostas e imagens dele. Depois abra **Settings → Data → Backup & restore** e toque em **Download backup**. O Chrome salva na pasta Downloads um arquivo chamado `marinara-backup-` mais a data.
3. Abra o aplicativo Android e toque em **Start Marinara Engine**. Vá em **Settings → Data → Backup & restore**, toque em **Import profile (JSON/ZIP)** (importar perfil: JSON/ZIP) e escolha o arquivo. O aplicativo lista o que encontrou. Toque em **Import** (importar) e espere aparecer **Profile import complete with warnings** (importação do perfil concluída com avisos). Os avisos listam o que foi importado, mas está desligado.
4. Informe as suas chaves de API de novo, ligue o que você quer usar e instale os seus agentes de novo.
5. Antes de remover o Termux, confira se tudo foi importado, porque remover o Termux exclui os dados dele. Olhe os seus chats e imagens. Depois abra o arquivo de backup em um aplicativo de arquivos e leia o `RESTORE.txt` que está dentro dele. Se Marinara não conseguiu ler um arquivo ou uma pasta, a nota termina com um aviso que cita o nome, e essa parte não foi importada. Quando não faltar nada, exclua o arquivo de backup da pasta Downloads ou mova-o para um lugar seguro. Ele contém todos os seus chats e as suas chaves de API salvas.

Se não funcionou:

- **O aplicativo diz que falta um arquivo de recurso no ZIP.** Toque em **Cancel** (cancelar) e faça um backup novo. Se o aplicativo citar o mesmo arquivo de novo, Marinara no Termux não consegue ler esse arquivo. Importe mesmo assim. Todo o resto é importado.
- **`Import failed: ENOSPC: no space left on device`.** O celular está cheio. Os seus dados no aplicativo continuam como antes. Libere espaço e importe de novo.
- **O arquivo JSON é grande demais.** Você escolheu um arquivo de **Export profile** (exportar perfil). Use **Download backup** no lugar dele.

### O que é importado

- Personagens, personas e grupos.
- Todos os chats, com as mensagens, os swipes (respostas alternativas) e as ramificações, e com os resumos e as memórias deles.
- Lorebooks, presets, perfis de configurações, scripts de regex, agentes e jogos.
- Galerias, planos de fundo, sprites, avatares, fontes de texto, emojis, stickers, sons e fontes de conhecimento.
- As suas configurações, menos as poucas que pertencem a uma única instalação, como as notificações push e o endereço do seu servidor de fala. Veja [a lista](../data/backup-and-restore.md#enter-your-keys-again).

### O que é importado desligado

Um arquivo pode vir de outra pessoa, então toda importação desliga estes itens. Confira cada um e depois ligue os que você quiser.

- As suas contas em **Connections** (Conexões). Cada conta fica desligada até você a abrir, conferir e salvar, e nenhuma é a padrão.
- Ferramentas personalizadas que executam um script ou chamam um webhook. Uma ferramenta que executa um script também precisa de **Run custom script tools** em **Settings → Advanced → Custom script tools**. Veja [Script](../extending/custom-tools.md#script).
- As instruções da Professor Mari.
- Extensões. Você não pode ativá-las enquanto Marinara roda no celular, mesmo que a Professor Mari as tenha escrito para você. Marinara trata toda extensão importada como se fosse de outra pessoa.
- O tema que você usava.

### O que não é importado

- Chaves de API, os valores dos cabeçalhos próprios de uma conta, endereços de webhook e as chaves dos agentes.
- O vínculo entre uma ramificação e o chat de onde ela veio. As ramificações estão lá, com os nomes delas.
- Agentes instalados. A maior parte dos dados deles é importada e volta a aparecer quando você instala o agente. Os dados do Slurp não são importados.
- Modelos que você baixou, backups antigos e logs.

<a id="report-a-problem"></a>

## Relatar um problema

O aplicativo tem um formulário para bugs. Você não precisa de uma conta no GitHub nem no Discord para usá-lo.

1. Abra **Settings** (Configurações) e toque em **Report a problem** (relatar um problema) no final. Na tela inicial, ele também está nos favoritos, ao lado de **FAQ**.
2. Escolha o tipo de problema e escreva o que aconteceu. Não inclua senhas, chaves nem dados pessoais. Não dá para enviar imagens, então descreva o que elas mostram.
3. Em **Offensive AI reply** (resposta ofensiva da IA), você também pode colar a resposta. O aplicativo preenche o serviço de IA e o modelo do chat aberto.
4. Toque em **Check before sending** (conferir antes de enviar). O aplicativo mostra tudo o que o relato contém. Para mudar ou remover algo, toque em **Go back** (voltar).
5. Toque em **Send** (enviar).

Se não funcionou, o aplicativo diz o motivo e mantém o que você escreveu. Toque em **Try again** (tentar de novo).

O relato vai para a equipe do Marinara no Discord e é apagado depois de 90 dias. Ninguém pode responder, porque ele não tem dados de contato. Se você quiser uma resposta, escreva para marinara_spaghetti@proton.me.

Como em qualquer site que você abre, a solicitação também mostra o seu endereço de internet. Quando o aplicativo mostra um Marinara de outro dispositivo, ela também mostra o endereço desse Marinara.

## Guias relacionados

- [Instalação do Marinara Engine](../INSTALLATION.md)
- [Atualizando Marinara Engine](../UPGRADING.md)
- [Fazer backup e restaurar o Marinara](../data/backup-and-restore.md)
- [Acesso remoto: login e lista de IPs permitidos](../REMOTE_ACCESS.md)
