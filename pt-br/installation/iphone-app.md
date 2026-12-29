# Guia de instalação do aplicativo para iPhone e iPad

O aplicativo do Marinara Engine para iPhone e iPad roda Marinara no dispositivo por conta própria. Ele não precisa de computador. Ele também pode abrir um Marinara que roda em outro dispositivo, como o seu computador.

O aplicativo está em testes e chegará à App Store quando a Apple o aprovar. Para saber como usar Marinara até lá, veja [Instalação do Marinara Engine](../INSTALLATION.md).

Quando este guia diz iPhone, vale também para o iPad. O próprio aplicativo diz "phone" (celular) nos dois.

## Antes de começar

- Para instalar o aplicativo, você precisa do iOS 16 ou do iPadOS 16, ou mais novo.
- Para rodar Marinara no próprio iPhone, você precisa do iOS 17.4 ou do iPadOS 17.4, ou mais novo.

Com uma versão mais antiga, o aplicativo ainda pode abrir um Marinara em outro dispositivo.

## Abrir o aplicativo pela primeira vez

1. Abra **Marinara Engine**.
2. Abaixo de **Are you 18 or older?** (você tem 18 anos ou mais?), toque em **Yes** (sim). Se você tocar em **No** (não), o aplicativo não vai adiante. Ele pergunta de novo na próxima vez que você o abrir.
3. Leia os pontos principais dos termos de uso e toque em **Accept** (aceitar).

O aplicativo pergunta a sua idade uma vez. Se os termos mudarem depois, ele pode mostrá-los mais uma vez.

Em alguns lugares, é o iOS que pede para você compartilhar a sua faixa etária com o aplicativo. O aplicativo só guarda que você é uma pessoa adulta, não a faixa. Se você não a compartilhar, o aplicativo faz a própria pergunta.

## Iniciar Marinara no iPhone

1. Toque em **Start Marinara Engine** (iniciar o Marinara Engine).
2. Espere até a tela inicial abrir.
3. Adicione a conta de um serviço de IA. Veja [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md).

Na próxima vez que você abrir o aplicativo, ele inicia Marinara sozinho.

Os seus chats e personagens são salvos no iPhone. Só o aplicativo pode abrir esse Marinara. O Safari, outro aplicativo ou outro dispositivo não consegue.

Se não funcionou:

- **Não há nenhum botão Start Marinara Engine.** O seu iOS está antigo demais. Atualize-o nas configurações do iPhone em **General → Software Update** (Geral → Atualização de Software) e depois abra Marinara Engine de novo.
- **This is taking longer than usual.** (Isto está demorando mais do que o normal.) Continue esperando ou toque em **Try again** (tentar de novo).

Para outras mensagens, veja [Problemas no aplicativo para iPhone e iPad](../TROUBLESHOOTING.md#iphone-and-ipad-app-problems).

<a id="connect-to-marinara-on-another-device"></a>

## Conectar a um Marinara em outro dispositivo

Antes de começar, confira se o outro dispositivo deixa o seu iPhone entrar e se tem um login definido. Veja [Acesso remoto](../REMOTE_ACCESS.md#option-1-login-recommended). Os dois dispositivos precisam estar na mesma rede, a menos que você use o [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

1. Na tela de abertura do aplicativo, toque em **Click here to connect to it** (clique aqui para se conectar a ele). A caixa **Connect to your Engine** (conecte-se ao seu Engine) se abre.
2. Digite o endereço do outro dispositivo, como `192.168.1.50:7860`.
   Ou toque em **Scan** (escanear) e aponte o iPhone para o QR code em **Settings → Advanced → Access** (Configurações → Avançado → Acesso) no outro dispositivo. Nesse caso, o aplicativo se conecta sozinho.
3. Toque em **Connect** (conectar).
4. Na primeira vez, o iOS pergunta se o aplicativo pode acessar dispositivos na sua rede local. Permita.
5. Entre quando o aplicativo pedir o login.

Um endereço com `http://` precisa ser um endereço IP, um nome sem pontos ou um nome que termine em `.local`. Qualquer outro endereço precisa de `https://`.

Um [proxy de login](../REMOTE_ACCESS.md#login-proxies-forward-auth) na frente do Marinara pode mostrar a própria página de login no aplicativo, mas a página de login do Google não abre ali.

Se não funcionou:

- **This phone does not let the app reach your network.** (Este celular não deixa o aplicativo acessar a sua rede.) Nas configurações do iPhone, abra **Privacy & Security → Local Network** (Privacidade e Segurança → Rede Local) e ative Marinara Engine. Depois toque em **Try again** (tentar de novo) no aplicativo. Quando Marinara roda no próprio iPhone, ele precisa da mesma permissão para usar um modelo na sua rede doméstica.
- **This phone keeps the app off the camera.** (Este celular não deixa o aplicativo usar a câmera.) Toque em **Open the app's settings** (abrir as configurações do aplicativo) e ative a câmera, ou digite o endereço. O aplicativo só pede acesso à câmera quando você toca em **Scan**.

<a id="switch-between-your-iphone-and-another-device"></a>

### Alternar entre o iPhone e outro dispositivo

O aplicativo abre o Marinara que você usou por último. Para trocar, vá em **Settings → Advanced → Engine in this app** (Configurações → Avançado → Engine neste aplicativo). Toque em **Connect to another device** (conectar a outro dispositivo) quando Marinara roda no iPhone, ou em **Switch Engine** (trocar de Engine) quando ele roda em outro dispositivo. Você também pode tocar no ícone do aplicativo, segurar e escolher **Change server** (trocar de servidor).

Os chats do seu iPhone continuam nele enquanto você usa outro dispositivo. Os dois não compartilham os chats.

## O que funciona de outro jeito em um iPhone

Algumas coisas não funcionam quando Marinara roda no próprio iPhone.

| Indisponível em um iPhone | O que você pode fazer |
| --- | --- |
| O Built-in model (modelo embutido), a conversão local de fala em texto e as vozes embutidas | Use a conta de um serviço. |
| As assinaturas do Claude, do ChatGPT e do Grok | Use uma chave de API. As assinaturas precisam de um programa em um computador. |
| Agentes sem versão para celular, como Calls, Noodle e Slurp | Veja em **Agent organizer** (organizador de agentes). Ele mostra **No phone version yet** (ainda sem versão para celular) neles. |
| Baixar cards de personagem e lorebooks dentro do Marinara | Baixe o arquivo no Safari e depois [importe-o](../characters/import-export.md#importing-a-character). |
| Criar sprites (imagens do personagem), remover planos de fundo e editar imagens | Faça isso em um computador. |
| Importar uma pasta inteira do SillyTavern | Importe os personagens, chats, presets (configurações salvas) e lorebooks (conjuntos de fatos do mundo) um por um. |
| O trabalho da Professor Mari com arquivos do programa | Não há substituto. Ela continua criando e editando personagens, personas, lorebooks e presets. |
| Extensões de outras pessoas | Use um Marinara em um computador. As que a Professor Mari escreve para você no iPhone rodam. |
| O multijogador, a busca de GIFs, as janelas separadas e o arquivo `.env` com as configurações do servidor | Use um Marinara em um computador. |

As ferramentas personalizadas que executam um script funcionam no iPhone, mas vêm desativadas. Ative **Run custom script tools** (executar ferramentas de script personalizadas) em **Settings → Advanced → Custom script tools** (Configurações → Avançado → Ferramentas de script personalizadas).

Quando o aplicativo mostra um Marinara de outro dispositivo, é esse dispositivo que faz o trabalho. Aí só faltam as janelas separadas.

Quando Marinara roda no próprio iPhone, você pode desativar dois downloads em segundo plano em **Settings → Advanced → Background requests** (Configurações → Avançado → Requisições em segundo plano). **Marinara notices** (avisos do Marinara) é o download, a cada hora, de [alertas dos mantenedores](../CONFIGURATION.md#marinara-notices), por exemplo sobre um problema de segurança. **Background model list refresh** (atualização das listas de modelos em segundo plano) é o download diário das [listas de modelos dos seus serviços online](../CONFIGURATION.md#background-model-list-refresh). Depois de ativar ou desativar o segundo, feche o aplicativo e abra de novo.

Quando Marinara roda no próprio iPhone, ele pergunta uma vez para cada serviço de IA antes de os seus chats irem para lá. A pergunta é, por exemplo, **Send your chats to …?** (enviar os seus chats para …?) com o nome do serviço. Toque em **Allow** (permitir) para concordar. Se você tocar em **Not now** (agora não), nada é enviado para lá. Para mudar a sua resposta, abra **Connections** (Conexões), toque em **⋯** na conta, escolha **Edit account** (editar conta) e veja em **What this phone sends** (o que este celular envia). Não há pergunta para um modelo na sua rede doméstica. A mesma pergunta aparece quando você traduz uma mensagem com o Google Translate ou o DeepL pela primeira vez. Essa resposta se muda em **Chat settings** (configurações do chat), em **Translation** (tradução). Outros serviços que você mesmo configura, como o [espelhamento no Discord](../integrations/discord-mirror.md) ou o webhook de uma ferramenta personalizada, não geram pergunta.

### Tocar música do YouTube

Quando Marinara roda no próprio iPhone, o YouTube só toca enquanto você vê o player. O player abre abaixo da barra superior com a primeira música. Ele pausa quando algo o cobre, quando você sai do aplicativo ou quando toca em **Pause and hide video** (pausar e ocultar o vídeo), e continua quando você o vê de novo. Use os botões de volume do iPhone, porque o player não tem controle de volume.

Os cookies do YouTube não ficam salvos no iPhone. Eles somem quando você para a música, escolhe outra fonte de música ou fecha o aplicativo. O YouTube precisa de uma chave de API gratuita. Veja [Configure o YouTube](../media/music.md#set-up-youtube).

### Mudar o ícone do aplicativo

Esta configuração precisa do iOS 16.4 ou iPadOS 16.4, ou de uma versão mais recente. Abra **Settings → Appearance → App style** e escolha um em **App icon** (ícone do aplicativo). A Tela de Início mostra o novo ícone na hora, e o iOS avisa sobre a troca em uma mensagem. Veja [App icon](../appearance/appearance-settings.md#app-icon).

<a id="leave-the-app-during-a-reply"></a>

### Sair do aplicativo durante uma resposta

Você pode usar outro aplicativo ou bloquear o iPhone enquanto Marinara escreve uma resposta. Por quanto tempo ele continua depende do iOS:

- **iOS 26 e mais novos:** Marinara continua pelo tempo que o iOS permitir. Enquanto isso, o iOS mostra uma Atividade ao Vivo com o título "Finishing what you started" (terminando o que você começou), e você pode pará-la ali. Se **Background App Refresh** (Atualização em 2º Plano) estiver desativada nas configurações do iPhone, você tem cerca de meio minuto.
- **Versões mais antigas:** cerca de meio minuto.

Se o iOS ou você parar isso, a resposta também para. O que já foi salvo continua salvo. Quando você volta, o resto ainda pode chegar, ou então Marinara diz que a resposta foi interrompida e oferece **Retry** (Tentar novamente).

Para receber uma notificação quando a resposta estiver pronta:

1. Abra **Settings → General → Notifications**.
2. Em **System notifications** (notificações do sistema), ative **Generation completions** (conclusões de geração) na coluna **This app** (este aplicativo). O iOS pergunta se o aplicativo pode enviar notificações para você.
3. Toque em **Allow** (permitir).

A notificação diz quem escreveu e "Open Marinara to read it." Toque nela para abrir o aplicativo. Se você não permitiu as notificações, ainda pode permitir para o Marinara Engine nas configurações do iPhone, em **Notifications** (Notificações).

Quando o aplicativo mostra um Marinara de outro dispositivo, esse dispositivo termina a resposta, não importa o que o iPhone faça. Você só recebe essa notificação se a resposta ficar pronta nos primeiros segundos depois de você sair do aplicativo. Para respostas mais longas, use as [notificações push](../settings/settings-overview.md#get-notifications-on-your-phone-while-marinara-is-closed).

<a id="update-the-app"></a>

## Atualizar o aplicativo

O aplicativo não procura versões novas sozinho. Quando ele estiver na App Store, as atualizações virão de lá. Para ver a versão que você tem, abra **Settings → Advanced → App version** (Configurações → Avançado → Versão do aplicativo).

> **Aviso:** não remova o aplicativo para atualizá-lo. O iOS exclui os seus chats e personagens junto com o aplicativo.

Se o aplicativo mostra um Marinara de outro dispositivo, atualize Marinara lá também. Veja [Atualizando Marinara Engine](../UPGRADING.md).

<a id="try-a-pre-release-version"></a>

## Experimentar uma versão de pré-lançamento

Um canal de versão é a versão do Marinara que o app executa. O app da App Store, quando a Apple o aprovar, segue a **Latest Stable**. No iPhone, os outros canais chegam como builds do TestFlight, porque um app da App Store não pode baixar uma nova versão de si mesmo. O TestFlight é o app da Apple para testar apps antes de eles estarem na App Store.

| Canal | O que é | Entrar |
| --- | --- | --- |
| **Staging/UAT** | A próxima versão, enquanto é testada | [Staging/UAT no TestFlight](https://testflight.apple.com/join/j5NWcw7e) |
| **ui/kolacheee** | Uma versão com outro layout e outro design. Recebe as mudanças do **Staging/UAT** todos os dias, além de mudanças próprias. | [ui/kolacheee no TestFlight](https://testflight.apple.com/join/dQFpkG5g) |

1. Instale o **TestFlight** pela App Store.
2. Abra no iPhone o link do canal que você quer e toque em **Accept** (Aceitar).
3. Toque em **Install** (Instalar) no TestFlight. O build do TestFlight substitui o app que você tem, e seus dados continuam.

Entre em um canal só. Com dois, o TestFlight instala o build mais novo. Para ver qual canal você usa, abra **Settings → Advanced → App Version** (Configurações → Avançado → Servidor e atualizações) e encontre **Release Channel** (canal de versão). Para voltar para a **Latest Stable**, instale o Marinara Engine pela App Store quando ele estiver lá.

> **Aviso:** Um canal pode salvar seus dados em um formato de armazenamento mais novo, que a versão da App Store não consegue abrir. [Guarde uma cópia dos seus dados](#keep-a-copy-of-your-data) antes de entrar.

<a id="keep-a-copy-of-your-data"></a>

## Guardar uma cópia dos seus dados

Os seus dados ficam no armazenamento do próprio aplicativo. O aplicativo Arquivos não os mostra, e o iOS os exclui quando você exclui o aplicativo. Os backups automáticos ficam no mesmo armazenamento, então são excluídos junto.

O backup do próprio iPhone, no iCloud ou em um computador, inclui os seus dados. Para guardar uma cópia que você mesmo possa abrir e mover:

1. Abra **Settings → Data → Backup & restore** (Configurações → Dados → Backup e restauração).
2. Toque em **Download backup** (baixar o backup). Quando o arquivo ZIP fica pronto, o iOS pergunta onde salvá-lo.
3. Escolha uma pasta em Arquivos, por exemplo no iCloud Drive, e salve o arquivo. Se você cancelar, nada é salvo.

> **Aviso:** um backup contém todos os seus chats e todos os seus personagens. Nunca o compartilhe.

O backup também contém as suas chaves de API, mas criptografadas e sem a chave que as desbloqueia. Depois de uma importação, informe as suas chaves de API de novo.

### Mudar para um iPhone novo

A transferência de iPhone para iPhone e um backup do iPhone inteiro também levam os seus dados. Antes, faça um backup com **Download backup** e guarde o iPhone antigo até ver os seus chats no novo. Duas coisas podem precisar de você no iPhone novo:

- **Chaves de API.** Elas vão junto na transferência de iPhone para iPhone e em um backup criptografado em um computador. Um backup do iCloud só as traz de volta no iPhone em que foi feito. Em outro, Marinara mostra **Some API keys are needed again** (algumas chaves de API são necessárias de novo) com os nomes das contas.
- **Agentes.** O **Agent organizer** (organizador de agentes) mostra "Not downloaded on this device. Get it again to use it." (não baixado neste dispositivo). Baixe-os de novo. Os dados deles continuam lá.

<a id="move-your-data-over-from-another-marinara"></a>

## Trazer os seus dados de outro Marinara

Você transfere os seus dados para o aplicativo com um arquivo de backup. O outro Marinara mantém os dados dele, então nada se perde se você precisar recomeçar.

Se você quer continuar usando o Marinara do seu computador ou servidor doméstico, não precisa transferir nada. [Conecte o aplicativo a ele](#connect-to-marinara-on-another-device) e você vê os mesmos chats nos dois. Isso também vale se até agora você usou Marinara no Safari ou por um ícone na Tela de Início: os seus chats estão no dispositivo que roda Marinara.

Antes de começar, libere um pouco de espaço no iPhone. A importação precisa de mais espaço do que o próprio arquivo de backup.

1. No dispositivo que roda Marinara, espere até ele terminar as respostas e imagens dele. Depois abra **Settings → Data → Backup & restore** e clique em **Download backup**. Você recebe um arquivo chamado `marinara-backup-` mais a data. Em qualquer outro dispositivo, Marinara pede antes o segredo de administrador. Veja [Backup e restauração do Marinara](../data/backup-and-restore.md).
2. Coloque o arquivo onde o aplicativo Arquivos do seu iPhone o mostre, por exemplo no iCloud Drive.
3. Abra o aplicativo e toque em **Start Marinara Engine**. Vá em **Settings → Data → Backup & restore**, toque em **Import profile (JSON/ZIP)** (importar perfil: JSON/ZIP) e escolha o arquivo. O aplicativo lista o que encontrou. Toque em **Import** (importar) e espere aparecer **Profile import complete with warnings** (importação do perfil concluída com avisos). Os avisos listam o que foi importado, mas está desligado.
4. Informe as suas chaves de API de novo, ligue o que você quer usar e instale os seus agentes de novo.
5. Antes de excluir o outro Marinara, confira se tudo foi importado. Olhe os seus chats e imagens. Depois abra o arquivo de backup no computador e leia o `RESTORE.txt` que está dentro dele. Se Marinara não conseguiu ler um arquivo ou uma pasta, a nota termina com um aviso que cita o nome, e essa parte não foi importada. Quando não faltar nada, exclua o arquivo de backup ou mova-o para um lugar seguro. Ele pode conter as suas chaves de API salvas e o arquivo que as desbloqueia.

Se não funcionou:

- **O aplicativo diz que falta um arquivo de recurso no ZIP.** Toque em **Cancel** (cancelar) e faça um backup novo. Se o aplicativo citar o mesmo arquivo de novo, o outro Marinara não consegue ler esse arquivo. Importe mesmo assim. Todo o resto é importado.
- **`Import failed: ENOSPC: no space left on device`.** O iPhone está cheio. Libere espaço e importe de novo.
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
- Extensões. Você não pode ativá-las enquanto Marinara roda no iPhone, mesmo que a Professor Mari as tenha escrito para você. Marinara trata toda extensão importada como se fosse de outra pessoa.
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
4. Em **Phone system** (sistema do celular), o aplicativo preenche iOS sem a versão. Acrescente a versão, se você souber qual é.
5. Toque em **Check before sending** (conferir antes de enviar). O aplicativo mostra tudo o que o relato contém. Para mudar ou remover algo, toque em **Go back** (voltar).
6. Toque em **Send** (enviar).

Se não funcionou, o aplicativo diz o motivo e mantém o que você escreveu. Toque em **Try again** (tentar de novo).

O relato vai para a equipe do Marinara no Discord e é apagado depois de 90 dias. Ninguém pode responder, porque ele não tem dados de contato. Se você quiser uma resposta, escreva para marinara_spaghetti@proton.me.

Como em qualquer site que você abre, a solicitação também mostra o seu endereço de internet. Quando o aplicativo mostra um Marinara de outro dispositivo, ela também mostra o endereço desse Marinara.

## Guias relacionados

- [Instalação do Marinara Engine](../INSTALLATION.md)
- [Atualizando Marinara Engine](../UPGRADING.md)
- [Fazer backup e restaurar o Marinara](../data/backup-and-restore.md)
- [Acesso remoto: login e lista de IPs permitidos](../REMOTE_ACCESS.md)
