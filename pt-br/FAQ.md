# Perguntas frequentes

Respostas curtas para as dúvidas mais comuns sobre Marinara Engine. Cada uma traz o link do guia com o passo a passo completo.

<a id="how-do-i-access-marinara-engine-from-my-phone-or-another-device"></a>

## Como acesso Marinara Engine pelo celular ou por outro dispositivo?

Marinara roda como um servidor em um computador, e você o abre em um navegador no outro dispositivo. Outros dispositivos ficam bloqueados até que o servidor possa ser acessado e um login (um nome de usuário e uma senha) seja definido. Até lá, um dispositivo remoto vê uma página **Access blocked** (acesso bloqueado) com um formulário para o código de configuração de uso único do log do servidor. Um dispositivo que se conecta diretamente pelo Tailscale usando o endereço IP não precisa de login: veja [Conectar de qualquer lugar com o Tailscale](REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

Depois disso, abra **Settings → Advanced → Access** (Configurações → Avançado → Acesso) no computador do servidor. Em **Open on a phone or tablet** (abrir no celular ou no tablet), escaneie o QR code com o outro dispositivo ou digite o endereço mostrado. O aplicativo para computador e o Docker precisam de um passo extra antes. Para todos os passos, veja [Acesso pelo celular ou tablet](REMOTE_ACCESS.md#access-from-a-phone-or-tablet). Para dispositivos em redes diferentes, use o [Tailscale](REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale). Se você não conseguir se conectar, veja [O aplicativo não carrega no celular / em outro dispositivo](TROUBLESHOOTING.md#app-not-loading-on-mobile--another-device).

## Existe um aplicativo de celular para Marinara?

Sim. O [aplicativo Android](installation/android-app.md) e o [aplicativo para iPhone e iPad](installation/iphone-app.md) rodam Marinara no celular ou tablet por conta própria e também podem abrir um Marinara em outro dispositivo. O aplicativo para iPhone e iPad está em testes e chegará à App Store quando a Apple o aprovar.

Em qualquer celular ou tablet, você também pode abrir em um navegador o Marinara de outro dispositivo. A maioria dos navegadores oferece **Add to Home Screen** ou **Install App** (adicionar à tela inicial ou instalar o aplicativo), o que salva o aplicativo como um PWA (um site que abre como um aplicativo, sem a barra do navegador). No iPhone e no iPad, veja o [Guia do PWA para iOS](installation/ios-pwa.md).

## Existe um aplicativo do Marinara para computador?

Sim, para Windows, macOS e Linux. Ele roda Marinara em uma janela própria e não precisa de navegador, de Node.js nem de Git. Veja o [Guia de instalação do aplicativo para computador](installation/desktop-app.md).

## De qual arquivo para Android eu preciso?

Uma versão pode ter dois arquivos para Android, e eles são aplicativos separados.

- `marinara-engine-android-app.apk` é o aplicativo Android. Ele roda Marinara no celular por conta própria. Use este.
- `marinara-engine-android.apk` é o APK para Termux, o jeito antigo. Ele abre um Marinara que roda no Termux e pode configurar o Termux para você. Veja [Instalação no Android com o Termux](installation/android-termux.md).

No APK para Termux, o inicializador oferece **Open in browser** (abrir no navegador), **Retry connection** (tentar conectar novamente) e **Install / Start Marinara**. Para mudar a sua escolha depois, use **Settings → General → App Behavior → Open Android launcher (app or browser)** (Configurações → Geral → Comportamento do aplicativo → Abrir o inicializador Android: aplicativo ou navegador). APKs antigos fazem login manualmente em `/android-login`.

## Posso continuar usando o instalador do Windows, os scripts de inicialização ou o Termux?

Sim, por enquanto. Uma versão futura vai removê-los. O aplicativo para computador substitui o instalador do Windows e os scripts de inicialização, e o aplicativo Android substitui o Termux. Para levar os seus chats e personagens com você, veja [Passar uma instalação existente para um aplicativo](UPGRADING.md#move-an-existing-install-into-an-app). O Docker, o Podman e rodar a partir do código-fonte com `pnpm start` continuam.

<a id="can-i-play-with-other-people"></a>

## Posso jogar com outras pessoas?

Sim. O multijogador opcional permite que várias pessoas compartilhem um mesmo chat de Conversation, Roleplay ou Game. Cada pessoa ativa a configuração e depois hospeda ou entra. Convidados não precisam de chave de IA. Uma senha não torna seguro um anfitrião desconhecido. Leia [Multijogador](settings/multiplayer.md) para conhecer a configuração, os avisos e os limites antes de ativá-lo.

## Quais são os três modos de chat?

- **Conversation**: um chat no estilo de aplicativo de mensagens com um personagem.
- **Roleplay**: uma cena de história imersiva, com narração e avatares dos personagens.
- **Game**: uma aventura de texto conduzida por um game master de IA.

Veja [Primeiros passos com Marinara Engine](home/welcome.md#choose-a-chat-mode) para escolher um.

## Como mudo o fuso horário usado pelas agendas do Conversation Mode?

Abra um chat Conversation e escolha **Schedule timezone** (fuso horário da agenda) em Chat Settings (configurações do chat). **Use device** (usar o dispositivo) volta para o fuso horário do seu dispositivo. É uma configuração global para todos os chats Conversation, e ela sincroniza com os outros dispositivos do mesmo servidor. Veja [Conversation Mode: primeiros passos](conversation/getting-started.md).

## Cada chat Conversation tem a própria agenda?

Não. A agenda pertence ao personagem, então todo chat Conversation com esse personagem a usa. Edite-a em **Character Editor → Convo → Weekly schedule** (editor de personagem → Convo → agenda semanal).

Para receber respostas instantâneas em um chat, desligue **Schedules** (agendas) nas Chat Settings desse chat. Uma substituição manual de status, como **dnd**, continua valendo, e ela pertence ao personagem em todos os chats. Use **clear** para removê-la.

## Preciso de uma chave de API para usar Marinara?

Sim, para a maioria dos serviços de IA online. Uma **chave de API** é um código secreto de um serviço de IA que deixa Marinara usar a sua conta nesse serviço. Você precisa de pelo menos uma conta antes de iniciar um chat. Abra **Connections** (Conexões) e clique em **Add** (adicionar). Escolha um serviço, cole a sua chave e clique em **Connect** (conectar). Veja [Conectando a um provedor de IA](connections/connecting-to-a-provider.md).

Algumas opções não precisam de uma chave sua. O **AI Horde** é gratuito e funciona sem uma conta lá. As opções por assinatura (Claude, ChatGPT e Grok) fazem login por uma ferramenta de linha de comando. O **Built-in model** (modelo embutido) roda no seu computador. Veja [Como configurar o Built-in model](connections/local-model.md).

## Quais provedores de IA são compatíveis?

Marinara tem suporte a OpenAI, Anthropic, Google Gemini, OpenRouter e muitos outros serviços de geração de texto, de imagens e de vídeos, além de servidores **OpenAI-compatible** (compatíveis com OpenAI), como Ollama, LM Studio e KoboldCpp. A lista completa está em [Provedores de IA compatíveis](connections/providers-reference.md). Para adicionar um, veja [Conectando a um provedor de IA](connections/connecting-to-a-provider.md).

## Preciso pagar para usar Marinara?

Marinara é gratuito. Você paga o que o seu serviço de IA cobra. Algumas opções não custam nada para testar: as imagens do **Pollinations** dispensam chave, as imagens do **Stable Horde** são gratuitas, o **AI Horde** e o **BeaverNet** rodam modelos de chat de graça (veja [AI Horde](connections/providers-reference.md#ai-horde)) e o **Built-in model** roda no seu computador. As opções por assinatura usam um plano pago que talvez você já tenha.

## Minhas chaves de API estão seguras?

Sim. Toda chave de API é criptografada com AES-256 antes de ser salva. As exportações de conta e de perfil deixam os valores secretos de fora, então digite as suas chaves de novo depois de usar **Import Profile** (importar perfil), inclusive em um ZIP de backup completo. Um ZIP de backup completo contém os registros criptografados e o arquivo de chave que os abre, então mantenha-o em sigilo. Veja [Fazer backup e restaurar](data/backup-and-restore.md).

## O que é um card de personagem?

Um card de personagem é o perfil salvo de um personagem de IA: nome, avatar, personalidade, história de fundo e saudação inicial. Você cria cards no **Character Editor** ou os importa de outros aplicativos. Veja [Criando e editando personagens](characters/creating-and-editing-characters.md).

## O que é um lorebook e como uso um deles com vários personagens?

Um lorebook é um conjunto de fatos do mundo. Cada entrada é adicionada ao prompt só quando as palavras de acionamento dela aparecem no chat. Você pode:

1. Preencher **Linked Characters** (personagens vinculados) ou **Linked Personas** (personas vinculadas) no editor de lorebooks. Assim, o lorebook funciona em qualquer chat com eles.
2. Abrir **Chat Settings → Lorebooks → Add Lorebook** (configurações do chat → lorebooks → adicionar um lorebook) para anexá-lo a um chat.
3. Limitar entradas individuais a certos personagens.

Veja [Lorebooks](lorebooks/overview.md).

## O que é um agente?

Um agente é um ajudante de IA opcional que roda durante um chat para fazer uma tarefa bem definida, como acompanhar a cena ou acrescentar mapas. Instalações novas não vêm com nenhum. Abra **Agents → Agent Organizer** (agentes → Organizador de agentes), escolha um e instale. Depois, ative-o em cada chat, em **Chat Settings**. Veja [Agentes](agents/agents-overview.md).

## Como configuro Noodle?

Noodle é uma rede social fictícia e local para os seus personagens. Instale o **Noodle** em **Agents → Agent Organizer**, reinicie Marinara quando o aplicativo pedir e depois abra **Home → Noodle**. Veja [Noodle: a linha do tempo social dentro do aplicativo](agents/noodle.md).

## Por que o meu personagem não responde?

Normalmente, o chat não tem conta nem modelo, a chave de API está errada ou a conta está sem crédito. Veja [Meu personagem não responde](TROUBLESHOOTING.md#my-character-does-not-reply).

## Por que meu personagem não lembra das mensagens antigas?

Os modelos só leem uma quantidade limitada de texto de uma vez, então as mensagens antigas saem de vista nos chats longos. Duas ferramentas ajudam. O **Memory Recall** traz de volta as mensagens antigas relevantes, e os resumos comprimem as mensagens antigas em recapitulações. Os dois ficam em **Chat Settings**. Para chats longos de Roleplay, use **Advanced Memory Recall** (recuperação avançada de memória) em **Chat Settings → Memory Recall**. Veja [Memória e resumos](agents/memory.md).

## Como faço backup dos meus dados?

Abra **Settings → Data → Backup & Restore** (Configurações → Dados → Backup e restauração) e clique em **Download Backup** (baixar o backup). Isso salva um `.zip` com os seus dados e os arquivos que você enviou. Para restaurar, clique em **Import Profile (JSON/ZIP)** na mesma seção. Ela também pode fazer um backup diário, semanal ou mensal. Veja [Fazer backup e restaurar](data/backup-and-restore.md).

## Como funcionam as extensões e posso importar código de terceiros?

Por padrão, só a Professor Mari cria rascunhos de Personal Extension. Um rascunho começa desativado, e você aprova o código exato dele antes que ele rode. As importações de terceiros ficam ocultas até o anfitrião definir `ENABLE_EXTERNAL_EXTENSIONS=true` no `.env` e você aceitar o aviso em **Settings → Advanced → Danger Zone** (Configurações → Avançado → Zona de perigo). Quando Marinara roda no celular ou tablet pelo aplicativo Android ou pelo aplicativo para iPhone e iPad, as extensões de outras pessoas não rodam. Para usá-las, conecte o aplicativo a um Marinara em um computador. Veja [Extensões pessoais](extending/personal-extensions.md).

## Onde meus dados ficam guardados?

No dispositivo que executa Marinara. O aplicativo para computador e os aplicativos para celular têm cada um a própria pasta de dados. As outras instalações usam a pasta `data` da instalação. Marinara não guarda nada na nuvem. Um backup que o iPhone ou iPad faz por conta própria, inclusive no iCloud, contém os dados do aplicativo. Veja [Onde os seus dados ficam guardados](data/where-data-is-stored.md).

## Vou perder meus dados ao atualizar?

Não. A atualização mantém os seus personagens, chats e configurações. Mesmo assim, faça um backup antes. Voltar para uma versão anterior pode fazer você perder dados que só a versão mais nova armazena. Veja [Atualizando](UPGRADING.md) e [Como voltar para uma versão anterior](UPGRADING.md#downgrading-to-an-older-version).

## O que a Professor Mari pode fazer?

Professor Mari é a assistente integrada da tela inicial. Ela explica o aplicativo e cria ou edita personagens, personas, lorebooks e presets quando você pede. Cada mudança mostra um card com **Undo** (desfazer). Veja [Professor Mari](home/professor-mari.md).

## O que é o agente Storyboard e como usá-lo no Game Mode?

Ele transforma o texto já concluído da história em imagens. Instale o **Storyboard** em **Agents → Agent Organizer** e depois ative-o no chat. Veja o [Guia do agente Storyboard](game/storyboard.md).

## Os personagens podem falar em voz alta em uma chamada?

Sim, no modo Conversation. Instale o **Calls** em **Agents → Agent Organizer**. Você também precisa de um modelo na tarefa **Voice** (voz) em **Connections**. Veja [Chamadas](conversation/calls.md) para o passo a passo, inclusive o reconhecimento de fala do seu microfone.

## Marinara consegue gerar imagens?

Sim. Adicione uma conta de geração de imagens, como o **Pollinations** (dispensa chave) ou um serviço pago. Veja [Conectando a um provedor de IA](connections/connecting-to-a-provider.md).

## Como leio a documentação dentro do aplicativo?

Na tela inicial, clique em **Documentation** (documentação) nos favoritos. No celular, abra primeiro o menu de favoritos. No FAQ da tela inicial, você também pode clicar em **Open Documentation** (abrir a documentação).

## Onde consigo ajuda ou relato um problema?

Comece por [Solução de problemas](TROUBLESHOOTING.md). Na tela inicial, **Discord** abre o chat da comunidade e **Support** abre a página de suporte do projeto. Relate bugs e peça recursos novos na página do projeto no GitHub. No [aplicativo Android](installation/android-app.md#report-a-problem) e no [aplicativo para iPhone e iPad](installation/iphone-app.md#report-a-problem), você também pode relatar um problema sem uma conta no GitHub.

## Guias relacionados

- [Solução de problemas](TROUBLESHOOTING.md)
- [Instalação](INSTALLATION.md)
- [Acesso remoto](REMOTE_ACCESS.md)
- [Conectando a um provedor de IA](connections/connecting-to-a-provider.md)
