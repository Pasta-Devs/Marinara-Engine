# Acesso remoto: login e lista de IPs permitidos

Este guia explica como acessar Marinara Engine de outro dispositivo, como um celular ou notebook, e como impedir o acesso de desconhecidos. Ele cobre a opção principal, um login. Também cobre a lista de IPs permitidos, proxies de login, HTTPS, Admin access e a mensagem de CSRF "save blocked". A maioria das configurações fica no arquivo `.env` do servidor. Você também pode configurar o login pelo aplicativo.

Um rápido glossário para acompanhar o guia:

- Arquivo `.env`: um arquivo de configurações em texto simples que o servidor lê. O local depende de como você instalou Marinara; veja [Onde fica o arquivo .env](#where-the-env-file-lives).
- Loopback: a própria máquina que está rodando o servidor. O endereço dela é `127.0.0.1` ou `localhost`.
- Acesso remoto: abrir Marinara em qualquer dispositivo que NÃO seja a máquina que roda o servidor.

<a id="access-from-a-phone-or-tablet"></a>

## Acesso pelo celular ou tablet

Use estas etapas para abrir Marinara de um celular, tablet ou outro computador na mesma rede. Para um dispositivo em outra rede, use [Tailscale](#connect-from-anywhere-with-tailscale).

Antes de começar, permita que outros dispositivos acessem o servidor:

- **Inicializadores** (`start.bat`, `start.sh`, `start-termux.sh`, o instalador do Windows): não é preciso fazer nada. Eles escutam em todas as interfaces de rede.
- **Aplicativo para computador:** siga [Permitir que outros dispositivos se conectem](installation/desktop-app.md#let-other-devices-connect).
- **Docker ou Podman:** siga [Abrir Marinara de outro dispositivo](installation/containers.md#open-marinara-from-another-device).
- **`pnpm start`:** defina `HOST=0.0.0.0` no `.env` e reinicie.
- **Aplicativo Android, aplicativo para iPhone e iPad:** um Marinara que roda no aplicativo responde só a esse aplicativo, então outros dispositivos não podem abri-lo.

1. Configure um login (veja [Opção 1](#option-1-login-recommended)). No outro dispositivo, você pode fazer isso na página que bloqueia o acesso, com o código de configuração de uso único do registro do servidor.
2. No computador que executa Marinara, abra **Settings → Advanced → Access** (Configurações → Avançado → Acesso). Em **Open on a phone or tablet** (abrir em um celular ou tablet), você vê o endereço e um QR code dele, por exemplo `http://192.168.1.50:7860`. Se houver vários endereços, escolha o da rede usada pelo outro dispositivo.
3. No outro dispositivo, escaneie o QR code com a câmera ou abra o endereço em um navegador. No [aplicativo Android](installation/android-app.md#connect-to-marinara-on-another-device) ou no [aplicativo para iPhone e iPad](installation/iphone-app.md#connect-to-marinara-on-another-device), conecte o aplicativo a ele.
4. Entre com seu nome de usuário e senha. Para adicionar mais dispositivos sem digitar a senha, use **Add a device** (adicionar um dispositivo) em **Settings → Advanced → Access**.

Não use `127.0.0.1` nem `localhost` no outro dispositivo. Esse endereço significa o próprio dispositivo. No Safari de um iPhone ou iPad, você pode então salvar Marinara na Tela de Início: veja [Adicionar à Tela de Início](installation/ios-pwa.md#add-to-home-screen).

<a id="find-the-address-yourself"></a>

### Encontrar o endereço por conta própria

**Access** não mostra endereço no Docker, porque Marinara não consegue ver o endereço do próprio computador ali. Se aparecer **Marinara answers only this computer**, defina `HOST` como explicado acima primeiro. Para encontrar o endereço:

- Windows (Prompt de Comando): execute `ipconfig` e leia o **IPv4 Address** (endereço IPv4).
- Linux: execute `hostname -I`.
- macOS: execute `ipconfig getifaddr en0`.
- Termux: o inicializador mostra o endereço completo depois de `LAN access:`.

No outro dispositivo, abra `http://<address>:7860`, com o seu próprio `PORT` se você o alterou. No Docker, use a porta que você publicou.

Se a página não carregar, talvez o servidor esteja inacessível. Confira a configuração `HOST`, o valor de `PORT` e o firewall. Se aparecer um 403, o dispositivo está acessível, mas ainda não tem permissão para entrar. Confira de novo o login ou a lista de IPs permitidos. Para outras causas, veja [O aplicativo não carrega no celular ou em outro dispositivo](TROUBLESHOOTING.md#app-not-loading-on-mobile--another-device).

<a id="connect-from-anywhere-with-tailscale"></a>

## Conectar de qualquer lugar com o Tailscale

O [Tailscale](https://tailscale.com) é uma rede privada para os seus próprios dispositivos. Use-o para abrir Marinara no celular ou no notebook, em casa ou fora dela, sem abrir portas no roteador e sem colocar Marinara na internet pública. Marinara confia nos dispositivos que se conectam diretamente pelo Tailscale, então você não precisa definir um login.

1. Instale o Tailscale no computador que roda Marinara e no seu outro dispositivo. Baixe em [tailscale.com/download](https://tailscale.com/download).
2. Entre no Tailscale com a mesma conta nos dois dispositivos.
3. Inicie Marinara com `start.sh`, `start.bat`, `start-termux.sh` ou o instalador do Windows. Essas formas de iniciar deixam outros dispositivos se conectarem. Se você usa `pnpm start`, primeiro acrescente `HOST=0.0.0.0` ao seu arquivo `.env` (veja [Onde fica o arquivo .env](#where-the-env-file-lives)). Para o aplicativo para computador, siga [Permitir que outros dispositivos se conectem](installation/desktop-app.md#let-other-devices-connect).
4. Descubra o endereço Tailscale do computador do Marinara. Abra o aplicativo do Tailscale nele ou execute `tailscale ip -4`. O endereço começa com `100.`, por exemplo `100.101.102.103`.
5. No outro dispositivo, ative o Tailscale e abra `http://100.101.102.103:7860` em um navegador. Use o seu próprio endereço, e a sua `PORT` se você a mudou. Marinara abre sem página de login.

Se a página não carregar, verifique se o Tailscale está ativado nos dois dispositivos e se o servidor escuta em `HOST=0.0.0.0`.

> **Observação:** isso não funciona em instalações Docker. O tráfego do Tailscale chega ao contêiner pelo gateway do Docker, então Marinara não consegue ver que ele veio do Tailscale. Defina um login primeiro ([Opção 1](#option-1-login-recommended)) e depois publique a porta além de `127.0.0.1`.

Backups, importações, atualizações e outras ações arriscadas ainda precisam do segredo de administrador a partir de um dispositivo remoto. Veja [Admin access e ações privilegiadas](#admin-access-and-privileged-actions).

## O que Marinara bloqueia por padrão

Para proteger os seus dados, uma instalação nova do Marinara recusa conexões de outros dispositivos até você configurar o controle de acesso. Por padrão, só três tipos de cliente são confiáveis:

1. Loopback (`127.0.0.1` ou `::1`), a própria máquina que roda o servidor. Os visitantes que um proxy reverso ou túnel na mesma máquina repassa não contam; veja [Proxies reversos e túneis no mesmo computador](#reverse-proxies-and-tunnels-on-the-same-computer).
2. Dispositivos Tailscale da sua tailnet. Tailscale é uma ferramenta de rede privada, e os endereços dela usam a faixa `100.64.0.0/10`.
3. Clientes Docker no mesmo host. Marinara reconhece as redes do próprio contêiner e seu gateway padrão exato, o que também cobre Docker Desktop e faixas de endereços personalizadas, e apenas enquanto nenhum login, `IP_ALLOWLIST` ou `TRUSTED_AUTH_PROXY` estiver configurado. Com `BYPASS_AUTH_DOCKER=true`, ele também confia em toda a faixa de bridge `172.16.0.0/12`, mesmo depois de um login ser configurado; veja [Controle de acesso](CONFIGURATION.md#access-control).

Todo o resto, como o celular na mesma rede Wi-Fi ou um cliente vindo da internet pública, fica bloqueado até você definir um login. Um dispositivo bloqueado que abre Marinara no navegador vê uma página de configuração. O título dela diz **This Marinara Engine install needs a login before remote devices can connect.** A página tem um formulário para o código de configuração de uso único do log do servidor, para que você defina o login a partir desse dispositivo.

Se você não fizer nada e nunca definir uma senha, Marinara aceita apenas essas três origens confiáveis. Esse é o padrão seguro.

<a id="where-the-env-file-lives"></a>

## Onde fica o arquivo .env

O local do `.env` depende de como você instalou Marinara: o aplicativo para computador o mantém na pasta de dados, o Docker em `/app/data/.env` e as outras instalações na pasta do projeto. Marinara cria um arquivo vazio na primeira inicialização. Veja [Editar o arquivo .env](CONFIGURATION.md#edit-the-env-file) para consultar a tabela e saber como adicionar uma linha.

Abra o arquivo `.env` em qualquer editor de texto. A maioria das configurações de acesso, incluindo Basic Auth, a lista de IPs permitidos, o segredo de administrador e as origens de CSRF, entra em vigor em poucos segundos, sem reiniciar. Algumas configurações de baixo nível ainda precisam de reinício, entre elas a variável `PORT`, a variável `HOST` e os caminhos dos certificados HTTPS.

Pode acontecer de outros dispositivos não alcançarem o servidor de jeito nenhum, com um tempo limite em vez de um 403. Nesse caso, o servidor talvez esteja escutando só na máquina local. Configure o servidor para escutar em todas as interfaces de rede:

```env
HOST=0.0.0.0
```

Os inicializadores (`start.bat`, `start.sh`, `start-termux.sh`) definem `HOST=0.0.0.0` para você. Executar `pnpm start` diretamente ou o aplicativo para computador não faz isso.

O endereço de bind padrão depende de como você inicia o Marinara:

| Forma de iniciar | Padrão de `HOST` |
| --- | --- |
| `pnpm start`, `start-local.bat` | `127.0.0.1` |
| Aplicativo para computador | `127.0.0.1`, a menos que seu `.env` defina `HOST` |
| `start.sh`, `start.bat`, instalador do Windows, `start-termux.sh` | `0.0.0.0` |
| Imagem Docker | `0.0.0.0` dentro do contêiner |
| `docker-compose.yml` | Publica a porta somente em `127.0.0.1` |

## Qual opção escolher

Leia os itens na ordem e pare no primeiro que corresponder ao seu caso.

1. Você só se conecta diretamente pelo Tailscale, ou só a partir de contêineres Docker no mesmo host. Com `pnpm start`, clientes Tailscale diretos pulam o login; defina `HOST=0.0.0.0` para que eles alcancem o servidor. O arquivo Compose padrão publica apenas em `127.0.0.1`. Se você publicar a porta além do loopback para que um dispositivo Tailscale a alcance, defina um login antes. O Docker então pede esse login a todos os dispositivos, inclusive os do Tailscale, porque o Docker os vê no endereço do gateway. Veja [Liberação para Tailscale e Docker](#tailscale-and-docker-bypass).
2. Você quer acessar Marinara pelo celular, tablet ou notebook na rede Wi-Fi de casa. Defina um login (Opção 1, abaixo).
3. Você está expondo Marinara à internet pública. Defina um login e use HTTPS.
4. Um proxy de login na sua rede, como tinyauth, Authelia ou Authentik, já pede a cada visitante que faça login. Leia [Proxies de login (forward auth)](#login-proxies-forward-auth).

Um login é a escolha mais flexível. Funciona a partir de qualquer IP, não exige configuração em cada dispositivo, e cada navegador continua conectado.

<a id="option-1-login-recommended"></a>

## Opção 1: login (recomendado)

Um login é um nome de usuário e uma senha que todo dispositivo remoto precisa. Você pode defini-lo de três maneiras:

- **Em Settings.** Em um navegador que já está conectado, ou no computador que roda Marinara (abra `http://localhost:7860`), vá em **Settings → Advanced → Access** (Configurações → Avançado → Acesso). Defina um nome de usuário e uma senha em **Remote login**. Enquanto não existe login, um dispositivo que Marinara recusa, como o navegador em um host Docker, pode digitar o código de configuração do log do servidor no mesmo lugar.
- **Com o código de configuração, de qualquer dispositivo.** Enquanto nenhum login está definido e o servidor escuta além do loopback, ele imprime um código de configuração de uso único no log. A linha do log começa com `[login] One-time setup code:`. Encontre-a no terminal que roda Marinara. No Docker, execute `docker logs <container> 2>&1 | grep "setup code"`. O aviso de recusa no log repete o código enquanto não existe login. Depois abra Marinara em qualquer dispositivo. A página que bloqueia o dispositivo tem um formulário para o código de configuração, um nome de usuário e uma senha. O código tem esta forma: `XXXX-XXXX-XXXX-XXXX`. Letras maiúsculas, espaços e traços não importam. Cada código funciona uma vez; uma reinicialização ou um reset imprime um novo. No Docker, a página também mostra como definir o login no arquivo `.env` da pasta de dados (`/app/data/.env`) ou na lista `environment:` do seu arquivo compose (depois execute `docker compose up -d`). Use esse caminho em instalações Docker e NAS sem navegador no host. Quando Marinara recusa um dispositivo, o banner **A device tried to connect** (um dispositivo tentou se conectar) aparece no topo do aplicativo, no computador que roda Marinara e nos navegadores conectados.
- **No `.env`.** Adicione duas linhas:

```env
BASIC_AUTH_USER=alice
BASIC_AUTH_PASS=correct-horse-battery-staple
```

Um login no `.env` tem prioridade sobre um login definido no aplicativo, e você só o muda no `.env`. Salve o `.env`; a mudança entra em vigor em poucos segundos, sem reiniciar.

Escolha uma senha forte e exclusiva. O aplicativo pede pelo menos 10 caracteres. É possível gerar uma senha aleatória:

```bash
openssl rand -base64 24
```

Depois, siga estes passos a partir do dispositivo remoto.

1. Abra Marinara no navegador usando o endereço do servidor, por exemplo `http://192.168.1.50:7860`.
2. Entre na página de login com o seu nome de usuário e a sua senha.
3. Você deve ver o aplicativo carregar. O navegador permanece conectado por até um ano, até você sair. Scripts e clientes de API enviam o nome de usuário e a senha a cada requisição (Basic Auth).

Para entrar em outro dispositivo sem digitar a senha, use um código de pareamento. Em um dispositivo que já está conectado, abra **Settings → Advanced → Access** e escolha **Add a device** (adicionar um dispositivo). Depois digite o código na página de login do novo dispositivo. O código funciona uma vez, por alguns minutos. Se o código tiver expirado, uma mensagem informa isso. Gere um novo código. Em **Signed-in devices** (dispositivos conectados), você vê cada dispositivo com o seu método de login e a data do primeiro login. Você pode desconectar qualquer dispositivo, inclusive o que você usa. Você também pode mudar ou remover a senha. Para isso, Marinara pede a senha atual, a menos que você trabalhe no computador que roda Marinara ou use um navegador com o [acesso de administrador](#admin-access-and-privileged-actions) salvo.

Se você esquecer a senha, execute `node scripts/reset-login.mjs` na pasta do Marinara, no computador que roda Marinara. No Docker, execute `docker exec <container> node scripts/reset-login.mjs`. Ele remove o login definido no aplicativo e desconecta todos os navegadores. Se o servidor escuta além do loopback, ele então imprime um novo código de configuração. Só se esse comando não funcionar, apague `.remote-login.json` e `.remote-sessions.json` da pasta de dados. Com o `/app/data` padrão, execute `docker exec <container> rm -f /app/data/.remote-login.json /app/data/.remote-sessions.json`; se você mudou `DATA_DIR`, use essa pasta. Para mudar um login definido no `.env`, edite o `.env`.

**Servidor sem navegador?** Com `pnpm start`, um servidor escuta só no loopback e não imprime código de configuração, a menos que você defina `HOST`. No seu próprio computador, execute `ssh -L 7860:127.0.0.1:7860 user@server`. Depois abra `http://localhost:7860` ali e use **Settings**.

Depois de 10 senhas ou códigos errados diferentes em 15 minutos, Marinara recusa logins desse endereço com **429 Too Many Requests** (muitas requisições) até os 15 minutos acabarem. Uma senha correta antes disso zera a contagem. Atrás de um proxy reverso ou túnel no host, cada navegador tem a sua própria contagem, e todos os visitantes juntos são recusados depois de 50 tentativas erradas. Fazer login não zera essa contagem compartilhada. Reiniciar o servidor também zera a contagem. Um navegador que ainda está conectado continua funcionando, então as senhas erradas de outras pessoas não podem bloquear você em um dispositivo que você já usa. A página de login informa quantos minutos esperar. Se você esquecer a senha, a página de login tem uma dica **Forgot the password?**.

Os navegadores fazem login na página `/login`. `BASIC_AUTH_REALM` altera o realm do desafio de Basic Auth para scripts e clientes de API; ele não altera a página de login.

Alguns clientes pulam a senha mesmo com Basic Auth ativo:

- Loopback (`127.0.0.1`, `::1`), então você nunca precisa de senha na própria máquina do servidor. Os visitantes que um proxy reverso ou túnel nessa máquina repassa continuam precisando dela.
- Qualquer endereço na variável `IP_ALLOWLIST`. Atenção: definir uma lista de IPs permitidos também bloqueia todos os endereços que não estiverem nela (veja a Opção 2).
- O tráfego direto do Tailscale (`100.64.0.0/10`), a menos que você desative a liberação dele.
- O tráfego de bridge/gateway do Docker, só enquanto nenhum login, lista de IPs permitidos ou `TRUSTED_AUTH_PROXY` estiver definido (veja [Liberação para Tailscale e Docker](#tailscale-and-docker-bypass)).
- O endereço `/api/health`, para que os monitores de disponibilidade continuem funcionando. Quem não puder abrir o aplicativo recebe só `{"status": "ok"}`; os detalhes de versão, sistema e modelos ficam neste computador, nas redes confiáveis e nos navegadores com sessão iniciada.

Importante: Basic Auth apenas codifica a senha. Não criptografa. Quem estiver observando uma conexão sem criptografia consegue ler a senha. Se você expõe Marinara à internet pública, combine Basic Auth com HTTPS (veja abaixo).

<a id="option-2-ip-allowlist"></a>

## Opção 2: lista de IPs permitidos

A lista de IPs permitidos libera endereços específicos sem senha. É uma boa opção quando os dispositivos têm endereços IP estáveis. Defina uma lista de endereços ou faixas separados por vírgula:

```env
IP_ALLOWLIST=192.168.1.0/24,203.0.113.42
```

O `/24` do exemplo é notação CIDR. CIDR é uma forma curta de escrever uma faixa inteira de endereços em uma única entrada. Por exemplo, `192.168.1.0/24` cobre todos os endereços de `192.168.1.0` até `192.168.1.255`. Um endereço sozinho, sem barra, como `203.0.113.42`, corresponde apenas àquele dispositivo.

Uma faixa pública ampla, como `0.0.0.0/0`, pode deixar clientes da internet entrarem sem login. Liste apenas endereços em que você confia.

Como a lista de IPs permitidos funciona:

- Qualquer endereço fora da lista é recusado com **403 Forbidden**. Pares confiáveis do Tailscale e do Docker e um `TRUSTED_AUTH_PROXY` ainda passam, como o loopback.
- Um dispositivo listado só pula a senha quando abre Marinara por um endereço IP, por `localhost`, pelo próprio nome deste computador (como `mypc` ou `mypc.local`) ou por um nome em `TRUSTED_HOSTS`. Qualquer dispositivo da rede pode responder por outros nomes `.local`, `.home.arpa` e de rótulo único, então com um deles o dispositivo faz login. No Docker, o nome do contêiner não é o nome do seu computador, então acrescente a `TRUSTED_HOSTS` o nome de LAN que você usa.
- Loopback é sempre permitido, então você não corre o risco de perder o acesso local. Os visitantes que um proxy reverso ou túnel na mesma máquina repassa não são loopback, então a lista os bloqueia. Atrás de um proxy, use Basic Auth.
- No Docker Desktop, no OrbStack e no Docker sem root, todo dispositivo chega ao contêiner pelo mesmo endereço de gateway, então a lista não consegue diferenciá-los. Nesses casos, use Basic Auth.
- O tráfego direto do Tailscale também ignora a lista. O tráfego de bridge/gateway do Docker só a ignora enquanto nenhum login, lista de IPs permitidos ou `TRUSTED_AUTH_PROXY` válido estiver definido (veja [Liberação para Tailscale e Docker](#tailscale-and-docker-bypass)).
- Entradas inválidas são ignoradas e registradas no log. Elas não derrubam o servidor.
- A lista continua rígida mesmo com Basic Auth ativo. Os endereços listados pulam o pedido de senha. Todos os outros endereços continuam bloqueados com **403 Forbidden** e nunca recebem o pedido de login.

A lista não cria uma configuração mista em que os dispositivos listados pulam a senha e todos os outros fazem login. Se você quer que os outros dispositivos entrem com senha, deixe a variável `IP_ALLOWLIST` sem valor e use só Basic Auth.

É possível suspender a aplicação da regra por um tempo sem excluir a lista. Isso ajuda ao investigar problemas a partir de um IP novo. Coloque a chave de ativação em false:

```env
IP_ALLOWLIST_ENABLED=false
```

<a id="private-network-bypass-reference"></a>

## Liberação para redes privadas (referência)

Algumas chaves removem essas restrições de acesso para uma rede privada confiável. Elas servem para configurações especiais. Um login é a melhor escolha. Assim como a lista de IPs permitidos, elas exigem na barra de endereço um endereço IP, `localhost`, o próprio nome deste computador ou um nome em `TRUSTED_HOSTS` (veja [Opção 2](#option-2-ip-allowlist)). Veja [Controle de acesso](CONFIGURATION.md#access-control) para as chaves e seus riscos.

<a id="tailscale-and-docker-bypass"></a>

## Liberação para Tailscale e Docker

Por padrão, Marinara confia em um dispositivo que se conecta diretamente pela sua rede Tailscale. Ela também confia no próprio host de um contêiner Docker. Assim como a lista de IPs permitidos, essa confiança exige na barra de endereço um endereço IP, `localhost`, o próprio nome deste computador ou um nome em `TRUSTED_HOSTS` (veja [Opção 2](#option-2-ip-allowlist)). Um login, uma lista de IPs permitidos ou `TRUSTED_AUTH_PROXY` interrompe a confiança automática no Docker, então todo dispositivo passa a precisar do seu login ou do seu lugar na lista. Para as chaves que mudam isso, veja [Controle de acesso](CONFIGURATION.md#access-control).

O Docker Desktop, o OrbStack e o Docker sem root mostram todo dispositivo que usa uma porta publicada no endereço do gateway do Docker. Se você publicar a porta em todas as interfaces (`-p 7860:7860`) e não definir um login, qualquer pessoa na sua rede entra. Mantenha a porta em `127.0.0.1` ou defina um login primeiro. O log do servidor avisa sobre isso na inicialização.

<a id="reverse-proxies-and-tunnels-on-the-same-computer"></a>

## Proxies reversos e túneis no mesmo computador

Um proxy reverso ou túnel na máquina que roda Marinara, como nginx, Caddy, Traefik, HAProxy, Cloudflare Tunnel, Tailscale Serve ou Funnel, ou ngrok, se conecta a Marinara pelo loopback. Marinara usa o cabeçalho de encaminhamento acrescentado pelo proxy para distinguir os visitantes dele de você: `Forwarded`, `X-Forwarded-For`, `X-Real-IP`, `X-Forwarded-Host`, `X-Forwarded-Proto`, `CF-Connecting-IP`, `True-Client-IP`, os cabeçalhos de identidade do Tailscale ou `Via`. Marinara então trata cada requisição como vinda de um visitante remoto:

- O login se aplica (veja [Opção 1](#option-1-login-recommended)). Sem um, os visitantes veem a página de configuração. Defina o login em **Settings** neste computador ou no `.env`.
- `IP_ALLOWLIST` bloqueia os visitantes encaminhados, porque o proxy esconde os endereços reais deles.
- As ações privilegiadas exigem o segredo de administrador, e os recursos exclusivos do loopback continuam indisponíveis.

O seu próprio navegador nessa máquina, aberto em `http://127.0.0.1:7860` ou `http://localhost:7860`, continua sem senha.

<a id="add-a-forwarding-header"></a>

### Acrescentar um cabeçalho de encaminhamento

O proxy precisa acrescentar um cabeçalho de encaminhamento. Caddy, Traefik, Cloudflare Tunnel, Tailscale e ngrok acrescentam um por padrão. O nginx e o HAProxy não.

No nginx, acrescente esta linha ao bloco `location`:

```nginx
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
```

No HAProxy, acrescente esta linha à seção `defaults` ou `backend`:

```text
option forwardfor
```

Sem um cabeçalho de encaminhamento, Marinara só consegue distinguir um visitante de você por um Host que aponta para outro computador (um domínio ou um endereço da LAN), por uma página de navegador em outro endereço ou pelo HTTP/1.0, que o nginx anterior à versão 1.29.7 usa por padrão. Todo o resto conta como este computador e pula o login. O nginx 1.29.7 e as versões posteriores usam HTTP/1.1 e enviam `Host: 127.0.0.1:7860`, então um script que chama o proxy parece o seu próprio navegador. Um proxy que repassa o Host do visitante deixa o visitante enviar `Host: localhost`. Quando Marinara vê um visitante que um proxy repassou sem cabeçalho de encaminhamento, o log do servidor avisa sobre isso, e **Settings → Advanced → Access** lista os visitantes do proxy em **These can open Marinara without a password:** (estes podem abrir o Marinara sem senha).

Ferramentas que encaminham conexões brutas, como `socat` ou `ssh -R`, não conseguem acrescentar cabeçalhos, então o tráfego delas parece local. Não as use para publicar Marinara.

Quando outras pessoas conseguem acessar o proxy, mantenha também estas duas configurações no `.env`:

```env
REQUIRE_AUTH_FOR_LOOPBACK_PROXY=true
MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true
```

`REQUIRE_AUTH_FOR_LOOPBACK_PROXY=true` é o padrão: os visitantes do proxy precisam do login. `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true` faz as ações arriscadas pedirem o segredo de administrador também neste computador, então uma requisição que escapa sem cabeçalho ainda não consegue usá-las. Defina antes o segredo de administrador no `.env` (veja [Definir o segredo de administrador no .env](#set-the-admin-secret-in-env)).

Se o seu proxy já faz todo visitante entrar com um login antes de encaminhar qualquer coisa, veja [Proxies de login (forward auth)](#login-proxies-forward-auth).

<a id="login-proxies-forward-auth"></a>

## Proxies de login (forward auth)

Um proxy de forward auth, como [tinyauth](https://tinyauth.app), [Authelia](https://www.authelia.com), [Authentik](https://goauthentik.io) ou oauth2-proxy, pede a cada visitante que faça login antes de encaminhar a requisição. Se esse proxy é o único jeito de alcançar Marinara, você pode pular o segundo login do Marinara. Não faça isso sem um proxy assim.

Coloque o endereço do proxy no `.env`:

```env
TRUSTED_AUTH_PROXY=192.168.1.5
```

Marinara então deixa passar toda requisição cuja conexão venha desse endereço. Marinara não pede o próprio login para elas, e não imprime código de configuração. Marinara confere o endereço da própria conexão. Ela ignora cabeçalhos de encaminhamento como `X-Forwarded-For` para essa decisão. As requisições do proxy também passam por `IP_ALLOWLIST`, porque o proxy decide quem entra. Elas não contam como locais, então as ações privilegiadas ainda precisam do segredo de administrador. **Settings → Advanced → Access** mostra **Trusted login proxy: Set** enquanto a configuração está ativa.

Antes de defini-la:

- **O proxy deve pedir um login em todo caminho.** Isso inclui `/api/`, conexões WebSocket e arquivos estáticos. Um caminho que o proxy deixa passar sem login fica aberto a todos.
- **Marinara não pode estar acessível sem passar pelo proxy.** Associe Marinara a um endereço que só o proxy consiga alcançar, ou bloqueie a porta dela com um firewall. No Docker, coloque o proxy e Marinara na mesma rede Docker, dê ao proxy um endereço fixo nela e não publique a porta do Marinara. Se o proxy roda no host Docker, publique a porta só no loopback (`127.0.0.1:7860:7860`): o Docker Desktop e o OrbStack mostram todo cliente LAN de uma porta publicada no endereço do gateway do Docker, o mesmo endereço do proxy. Se outro dispositivo consegue se conectar diretamente a Marinara, ele pula o login do proxy.
- **Liste só o endereço do próprio proxy.** Uma faixa deve ficar dentro do espaço de endereços privados; Marinara ignora as outras faixas. Ela registra um aviso para cada faixa, porque todo dispositivo em uma faixa pula o login.
- **Acrescente o nome público como para qualquer outro proxy.** Coloque o nome do host em `TRUSTED_HOSTS` e a origem em `CSRF_TRUSTED_ORIGINS` (veja [Por que meu salvamento está bloqueado (CSRF)](#why-is-my-save-blocked-csrf)).

Quando `TRUSTED_AUTH_PROXY` está definido, Marinara também interrompe a confiança automática no Docker. Os visitantes diretos que não são o proxy precisam do login do Marinara ou da lista de IPs permitidos.

Se o proxy roda no mesmo computador que Marinara, use `TRUSTED_AUTH_PROXY=127.0.0.1` e aponte o proxy para `127.0.0.1:7860`, não para `localhost:7860`. Um proxy que disca `localhost` pode se conectar por `::1`, que não corresponde a `127.0.0.1`. Então todo outro proxy ou túnel nesse computador também é confiável, por isso use isso só quando o proxy de login for o único. Isso não dá aos visitantes do proxy o acesso da máquina local.

Um exemplo de Caddy, com Marinara em `192.168.1.20:7860`:

```caddy
marinara.example.com {
  forward_auth tinyauth:3000 {
    uri /api/auth/caddy
  }
  reverse_proxy 192.168.1.20:7860
}
```

Para o Authelia, use `forward_auth authelia:9091` com `uri /api/authz/forward-auth`. O Authentik também serve as próprias páginas de login pelo proxy. Coloque as linhas dele em um bloco `route` para que o Caddy mantenha a ordem delas e o caminho do outpost não passe pelo próprio forward auth:

```caddy
marinara.example.com {
  route {
    reverse_proxy /outpost.goauthentik.io/* authentik-server:9000
    forward_auth authentik-server:9000 {
      uri /outpost.goauthentik.io/auth/caddy
    }
    reverse_proxy 192.168.1.20:7860
  }
}
```

Para Traefik e nginx, siga o guia de forward auth do seu proxy. Marinara não precisa de nada além do endereço do proxy.

<a id="serving-over-https"></a>

## Servir por HTTPS

HTTPS criptografa a conexão usando TLS. TLS é a criptografia que transforma um endereço `http` comum em um endereço `https` seguro. Use sempre HTTPS em qualquer instalação acessível fora de uma rede privada totalmente confiável, principalmente com Basic Auth.

Há duas formas de fazer isso.

1. TLS integrado. Aponte o servidor para um arquivo de certificado e um de chave privada:

```env
SSL_CERT=/path/to/cert.pem
SSL_KEY=/path/to/key.pem
```

2. Proxy reverso. Coloque Marinara atrás do nginx, Caddy, Traefik ou de um Cloudflare Tunnel. O proxy cuida da parte de HTTPS e encaminha para Marinara por HTTP simples na mesma máquina. Leia antes [Proxies reversos e túneis no mesmo computador](#reverse-proxies-and-tunnels-on-the-same-computer).

Você precisa de um certificado e de uma chave antes de definir as variáveis `SSL_CERT` e `SSL_KEY`. Uma ferramenta como o `mkcert` cria um certificado para uso local, e o `certbot` cria um para um domínio público. Se os arquivos estiverem faltando ou ilegíveis, o servidor para na inicialização e informa os caminhos exatos que tentou usar.

<a id="admin-access-and-privileged-actions"></a>

## Admin access e ações privilegiadas

Algumas ações são especialmente sensíveis: limpar dados, criar ou baixar backups, importar e exportar perfis, instalar temas e agentes e instalar o ambiente de execução do **Built-in model** (modelo embutido). Elas precisam de um segredo compartilhado separado, chamado segredo de administrador, além da opção de acesso que você escolheu acima.

Na máquina de loopback, essas ações costumam funcionar sem o segredo de administrador. Em um dispositivo remoto, você precisa configurar o segredo. Você pode criá-lo no aplicativo ou defini-lo no `.env`.

Os agentes instalados, como os da tela inicial, não precisam do segredo de administrador. Um dispositivo que entrou com o login pode usá-los. Instalar, atualizar e remover um agente ainda exige o segredo.

### Criar o segredo de administrador no aplicativo

1. No computador que roda Marinara, abra **Settings** (Configurações), depois a aba **Advanced**, o tópico **Server & updates** (Servidor e atualizações) e então a seção **Admin access** (acesso de administrador).
2. Clique em **Make admin secret** (criar segredo de administrador). Marinara mostra o novo segredo uma única vez e lembra o acesso de administrador neste navegador.
3. Em cada dispositivo remoto, abra **Settings** → **Advanced** → **Server & updates** → **Admin access**, digite o segredo no campo e clique em **Save**. Letras maiúsculas, espaços e traços não importam.

Um navegador com o acesso de administrador salvo também pode criar um segredo. Um navegador que só entrou com o login não pode. Para apagar o acesso de administrador em um único navegador, esvazie o campo do segredo e clique em **Save**.

No Docker, o seu navegador alcança Marinara pela rede do Docker, então Marinara não o trata como o mesmo computador. Nesse caso, defina o primeiro segredo no `.env` (veja abaixo).

Para mudar o segredo, clique em **Replace admin secret** (substituir segredo de administrador). O segredo antigo deixa de funcionar em todos os dispositivos. Para desativá-lo, clique em **Remove admin secret** (remover segredo de administrador). Marinara guarda só uma impressão digital do segredo, em `.admin-secret.json` na pasta de dados. Excluir esse arquivo também remove o segredo.

<a id="set-the-admin-secret-in-env"></a>

### Definir o segredo de administrador no .env

1. No arquivo `.env`, defina um valor aleatório forte e salve. Ele entra em vigor em poucos segundos, sem reiniciar.

```env
ADMIN_SECRET=some-long-random-string
```

2. No dispositivo remoto, abra **Settings** → **Advanced** → **Server & updates** → **Admin access**.
3. Cole o mesmo valor no campo (o texto de exemplo dele diz **ADMIN_SECRET**) e clique em **Save**.
4. A mensagem **Admin access saved for this browser** deve aparecer.

O `ADMIN_SECRET` do `.env` prevalece sobre um segredo criado no aplicativo. Enquanto ele estiver definido, a seção **Admin access** informa isso, e você muda o segredo apenas no `.env`.

### Bom saber

- Cada navegador tem o seu próprio acesso de administrador. Ele não sincroniza entre dispositivos.
- Clicar em **Save** com o campo vazio limpa o valor e mostra **Admin access cleared for this browser**.
- Se quem administra o servidor definir `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true`, até a máquina de loopback passa a precisar do segredo. Nesse caso, você precisa do segredo atual para criá-lo, substituí-lo ou removê-lo no aplicativo, então defina o primeiro no `.env`.
- Depois de 10 segredos de administrador errados diferentes em 15 minutos, Marinara recusa o acesso de administrador desse endereço com **429 Too Many Requests** até os 15 minutos acabarem, mesmo com o segredo certo. Reiniciar o servidor também libera o acesso.
- Isso é independente de Basic Auth. Os dois podem ser usados juntos. Basic Auth protege o aplicativo inteiro, e o segredo de administrador protege as ações perigosas.

Quando uma ação privilegiada falha em um dispositivo remoto, Marinara mostra uma mensagem de erro com duas soluções. Uma é abrir o aplicativo pelo localhost. A outra é configurar o segredo de administrador como descrito acima.

<a id="why-is-my-save-blocked-csrf"></a>

## Por que o salvamento está bloqueado (CSRF)

CSRF quer dizer cross-site request forgery, ou falsificação de requisição entre sites. É uma proteção que impede outro site aberto no navegador de fazer mudanças no Marinara sem a sua permissão, sem você perceber. Ela funciona automaticamente. Não existe configuração para ativá-la.

Às vezes o CSRF bloqueia os seus próprios salvamentos. Isso costuma acontecer quando você acessa Marinara por um nome de domínio público ou por uma porta incomum em que o servidor ainda não confia. Duas coisas avisam quando isso acontece.

- Uma faixa vermelha no topo do aplicativo avisa que **Saves will silently fail**, porque essa origem não é confiável. A faixa mostra a linha exata a acrescentar no arquivo `.env` e tem um botão **Copy**.
- Se um salvamento for mesmo recusado, aparece uma pequena mensagem pop-up. O título dela é **Save blocked: missing CSRF header**, **Save blocked: cross-site request rejected** ou **Save blocked: origin not trusted**.

Para resolver, acrescente o seu endereço à lista de confiança no arquivo `.env`:

```env
CSRF_TRUSTED_ORIGINS=https://chat.example.com,http://203.0.113.10:7831
```

Ao usar um domínio público ou de proxy reverso, libere também o nome do host:

```env
TRUSTED_HOSTS=chat.example.com
```

Endereços diretos de LAN, Tailscale, IPv4 e IPv6 não precisam da variável `TRUSTED_HOSTS`. Nomes locais `.local`/`.home.arpa` e nomes de máquina de rótulo único são aceitos automaticamente. Um nome de host exato já listado na variável `CSRF_TRUSTED_ORIGINS` também é aceito. Um dispositivo que pula a senha por causa do seu endereço ou de uma chave de [liberação para redes privadas](#private-network-bypass-reference) precisa de `TRUSTED_HOSTS` para um nome local que não seja o próprio nome deste computador (veja [Opção 2](#option-2-ip-allowlist)).

Origens de loopback, endereços comuns de LAN, Tailscale (`100.64.0.0/10`) e bridge do Docker (`172.16.0.0/12`) são confiáveis automaticamente. Você só precisa listar endereços IP públicos e nomes de domínio. A mudança entra em vigor em poucos segundos, sem reiniciar.

## Uma observação sobre provedores locais bloqueados

Digamos que você conecte Marinara a um provedor de IA local, por exemplo um que roda em outro computador da sua rede. A requisição pode ser recusada com uma mensagem sobre uma "private, loopback, metadata, or reserved IP range". Essa é outra verificação de segurança, chamada proteção contra SSRF. SSRF quer dizer server-side request forgery, ou falsificação de requisição pelo lado do servidor. Ela impede o servidor de chamar endereços privados sem a sua autorização. O erro informa a variável exata a definir no arquivo `.env`, como `PROVIDER_LOCAL_URLS_ENABLED`. Veja a [Referência de configuração do servidor](CONFIGURATION.md) para a lista completa.

<a id="locked-out-after-updating"></a>

## Bloqueado depois de atualizar

Marinara pede um login quando um acesso chega por um proxy reverso, um túnel, Tailscale Serve ou Tailscale Funnel. As versões até a 2.5.0 permitiam esses acessos sem senha, então, depois de atualizar, você pode ver uma página de login, uma página de configuração ou um **403**.

Se você nunca definiu uma senha, seus outros dispositivos ficam bloqueados. Um proxy no mesmo computador geralmente se comunica com um servidor que escuta apenas em loopback, então o servidor não mostra um código de configuração. Configure o login no computador que executa Marinara.

Para voltar a entrar:

1. Abra Marinara no computador que o executa, em `http://localhost:7860` (ou na sua própria `PORT`). O uso local não precisa de senha. Em um servidor sem navegador, primeiro execute `ssh -L 7860:127.0.0.1:7860 user@server` no seu próprio computador, depois abra `http://localhost:7860` ali. No Docker, isso só vale enquanto não houver login nem `IP_ALLOWLIST` definidos. Caso contrário, digite o código de configuração do log do servidor (`docker logs <container> 2>&1 | grep "setup code"`) na página que bloqueia você ou em **Settings → Advanced → Access**, ou use um navegador que ainda esteja conectado.
2. Vá em **Settings → Advanced → Access** e defina um nome de usuário e uma senha em **Remote login**. Ou abra o arquivo `.env` nesse computador e defina `BASIC_AUTH_USER` e `BASIC_AUTH_PASS`. Se `IP_ALLOWLIST` estiver definido, adicione o endereço do seu outro dispositivo a ele ou remova-o, porque um dispositivo que não está na lista recebe um **403** mesmo com login.
3. Entre pelo seu outro dispositivo com esse nome de usuário e essa senha.

## Mecanismos de busca

O Marinara pede aos mecanismos de busca que não indexem as suas páginas (`X-Robots-Tag: noindex, nofollow`). Isso não protege a sua instalação nem remove páginas que já foram indexadas. Use os controles de acesso acima para manter a sua instalação privada.

## Guias relacionados

- [Referência de configuração do servidor](CONFIGURATION.md) para a lista completa das configurações do arquivo `.env` e dos casos especiais.
- [Solução de problemas do Marinara Engine](TROUBLESHOOTING.md) para erros de conexão, acesso pelo celular e mais.
- [Perguntas frequentes](FAQ.md) para respostas curtas a dúvidas comuns.
