# Onde o Marinara guarda os seus dados

Encontre a pasta em que o Marinara Engine mantém os seus dados e saiba quais partes manter quando você mover ou copiar essa pasta.

O Marinara roda no seu próprio computador e salva ali os seus personagens, chats e configurações. Quando você gera uma resposta, o Marinara ainda envia o conteúdo do seu chat ao serviço de IA que você conectou.

<a id="find-the-data-folder"></a>

## Encontre a pasta de dados

Tudo o que você cria fica em uma pasta no computador que executa o servidor. Essa é a pasta de dados. A configuração dela é `DATA_DIR`, um valor que você dá ao servidor antes de ele iniciar (uma variável de ambiente). Ela não está em **Settings**.

- No aplicativo para computador, é `%APPDATA%\Marinara Engine\data` no Windows, `~/Library/Application Support/Marinara Engine/data` no macOS e `~/.config/Marinara Engine/data` no Linux, a menos que você a tenha movido.
- No aplicativo Android, ela fica no armazenamento privado do aplicativo, que você não consegue abrir. Veja [Copie os seus dados do Android](#copy-your-data-from-android).
- No aplicativo para iPhone e iPad, ela fica no armazenamento do próprio aplicativo. O aplicativo Arquivos não a mostra. O backup do próprio dispositivo, no iCloud ou em um computador, inclui essa pasta. Veja [Guardar uma cópia dos seus dados](../installation/iphone-app.md#keep-a-copy-of-your-data).
- Nas outras instalações, é por padrão uma pasta chamada `data`, ao lado dos arquivos do servidor. Com `DATA_DIR` definida, é a pasta que `DATA_DIR` indica.
- No contêiner oficial do Docker, é `/app/data`.
- Para ver o caminho exato, olhe a janela em que você iniciou o Marinara (o terminal ou console). Ao iniciar, ele imprime uma linha que começa com `[storage] DATA_DIR=` seguida do caminho. Se você não encontra essa janela, procure uma pasta chamada `data` dentro da pasta do Marinara.

Para mover a pasta no aplicativo para computador, veja [Mover a pasta de dados](../installation/desktop-app.md#move-the-data-folder). Nas outras instalações, defina `DATA_DIR` e reinicie o Marinara. Veja a [Referência de configuração do servidor](../CONFIGURATION.md).

O aplicativo para computador também guarda na pasta de dados dele duas coisas que outras instalações guardam em outro lugar: o arquivo `.env` com as configurações do servidor e o log, em `logs`.

## O que há dentro

Os seus dados de texto ficam na pasta `storage`: personagens, chats, mensagens, lorebooks, presets e conexões. O Marinara os salva como muitos arquivos pequenos. Depois de uma atualização a partir do layout antigo, você pode ver cópias antigas em `storage/tables/` com nomes que terminam em `.pre-shard`. O Marinara nunca as exclui. Você mesmo pode excluí-las para liberar espaço quando tudo estiver funcionando.

As suas imagens, áudios e outros arquivos ficam em pastas próprias, ao lado de `storage`. Os nomes das pastas são:

| Pasta | O que ela guarda |
| --- | --- |
| `avatars` | Avatares de personagens e personas |
| `sprites` | Arte de sprites de personagens |
| `avatar-models` | Arquivos dos agentes **2D Avatars** e **3D Avatars**, como imagens de PNGTuber e modelos 3D |
| `backgrounds` | Planos de fundo de chat que você enviou |
| `gallery` | Imagens da galeria |
| `fonts` | Fontes personalizadas que você adicionou |
| `knowledge-sources` | Arquivos que você enviou para os agentes de conhecimento |
| `game-assets` | Recursos do Game mode |
| `game-scene-videos` | Vídeos de cena do Game mode |
| `package-data` | Arquivos dos agentes instalados, uma pasta por agente, como os clipes e sons de chamadas e a memória de longo prazo |
| `custom-emojis` | Imagens de emojis personalizados |
| `custom-stickers` | Imagens de stickers personalizados |
| `notification-sounds` | O seu som de notificação personalizado |
| `conversation-call-character-videos`, `long-term-memory` | Clipes de chamadas e memória de longo prazo de versões antigas desses agentes |
| `lorebooks/images`, `prompts/images`, `agents/images`, `connections/images` | Imagens anexadas a lorebooks, presets, agentes e contas |

A pasta de dados também guarda `backups/` (os seus [backups automáticos](backup-and-restore.md#automatic-backups)), o arquivo da chave de criptografia e `capability-packages/` com os agentes que você instalou pelo **Agent organizer** (veja [Repositórios de agentes e extensões externas](../agents/agent-repositories.md#how-installed-agent-packages-are-kept)). O login e os navegadores com login feito ficam em `.remote-login.json` e `.remote-sessions.json`, e a impressão digital do segredo de administrador fica em `.admin-secret.json`. **Download backup** inclui todas as pastas da tabela, a pasta `storage` e o arquivo da chave. Desenvolvedores podem ler [File-Native Storage](../development/file-storage.md).

<a id="keep-the-encryption-key-file"></a>

## Mantenha o arquivo da chave de criptografia

O Marinara criptografa as suas chaves de API salvas. A chave usada para isso é o arquivo `.encryption-key`, na pasta de dados.

Se você copiar os seus dados para um computador novo sem esse arquivo, o Marinara não consegue ler as suas chaves de API salvas. Você precisa informá-las de novo. Copie-o junto com o resto da pasta de dados.

Algumas configurações dão a chave pela variável de ambiente `ENCRYPTION_KEY`. Nesse caso, não há arquivo para copiar. Guarde esse valor em segurança, à parte. Veja a [Referência de configuração do servidor](../CONFIGURATION.md).

No aplicativo para iPhone e iPad, a chave fica no Keychain do dispositivo, o lugar onde o iOS guarda as senhas. Não há arquivo de chave. Se você levar os seus dados para outro iPhone e a chave não for junto, um banner mostra as contas que precisam da chave de API de novo. Informe cada chave em **Connections** (Conexões).

<a id="copy-your-data-from-android"></a>

## Copie os seus dados do Android

No Android, a pasta de dados fica no armazenamento do aplicativo, que você não alcança sem acesso root, então você não consegue copiá-la. Isso vale para o aplicativo Android e para o Termux. Use **Settings → Data → Backup & restore → Download backup** (Configurações → Dados → Backup e restauração → baixar o backup). O `.zip` inclui o arquivo `.encryption-key` quando ele existe. Veja [Fazer backup e restaurar o Marinara](backup-and-restore.md).

Os backups automáticos são salvos no mesmo armazenamento do aplicativo. Desinstalar ou redefinir o aplicativo pode removê-los junto com os dados ativos, então guarde uma cópia em outro lugar.

Para levar os seus dados do Termux para o aplicativo Android, veja [Trazer os seus dados do Termux](../installation/android-app.md#move-your-data-over-from-termux).

## Guias relacionados

- [Fazer backup e restaurar o Marinara](backup-and-restore.md)
- [Limpar ou redefinir os seus dados](clearing-data.md)
- [Referência de configuração do servidor](../CONFIGURATION.md)
- [File-Native Storage](../development/file-storage.md)
