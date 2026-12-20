# Servidor no seu PC

## Pacote para outros anfitriões

Baixe **TankDots — Servidor Windows** no itch.io, extraia o ZIP inteiro e execute **INICIAR_ONLINE.bat**. O pacote inclui Node.js para Windows x64 e dependências de produção. Não é necessário instalar Node ou npm. A primeira execução precisa de internet para baixar o cloudflared oficial. O pacote distribuído nunca inclui contas, senhas, sessões ou o endereço do autor.

Para gerar o pacote, use `npm run build:host` em Windows x64. O ZIP é criado em `output/host`. Envie-o ao itch.io como download Windows adicional, sem marcar para jogar no navegador. O texto pronto para a descrição está em [Orientações online](./itch-online-instructions.md).

Cada anfitrião mantém sua própria base de contas e coleção. Não há sincronização automática entre servidores. Compartilhe com os amigos o endereço HTTPS e o código da sala; todos precisam estar no mesmo servidor. Ao atualizar, extraia a versão nova em outra pasta e transfira a pasta `data` com o servidor parado.

Abra **INICIAR_ONLINE.bat** na pasta principal. O iniciador instala o cloudflared oficial na primeira execução, valida SHA-256 e inicia Node.js com um túnel HTTPS. O endereço aparece na janela e em `output/pc-server-url.txt`. Mantenha PC, conexão e processo ligados; Ctrl+C encerra os dois processos iniciados pelo programa.

Não precisa abrir portas do roteador. O Quick Tunnel gratuito é temporário: muda de hostname a cada reinício e não tem garantia de disponibilidade. Para um endereço fixo, a evolução é um Cloudflare Tunnel nomeado com domínio próprio. [Documentação oficial](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).

## Contas e dados

O servidor salva usuários, hashes de senha, sessões, estatísticas, XP, Battle Dots e cartas em `data/accounts.json`. Faça backup dessa pasta quando o servidor estiver parado. Nunca envie esse arquivo ao GitHub nem ao itch.io. `TANKDOTS_DATA_DIR` pode apontar para outra pasta persistente. A chave de sessão é armazenada como hash; senhas usam scrypt.

As quatro classes iniciais são Blindado, Atacante, Bombardeiro e Curandeiro. As seis cartas iniciais são Obus Pesado, Fragmentária, Pulo Balístico, Granada Ricochete, Bomba Marcadora e Sinal de Resgate. As outras 38 cartas têm desafio cumulativo, nível alternativo e preço em Battle Dots, definidos em `shared/progression.js`.

Uma carta pode ser liberada concluindo o desafio **ou** alcançando o nível **ou** comprando com moeda ganha no jogo. A árvore mostra progresso, condição, nível, preço e propriedade. A coleção é validada no servidor ao selecionar classe/arsenal; o cliente não concede XP ou moeda.

Partida concluída concede 40 Battle Dots e 50 XP de participação, com bônus limitados por dano, destruição, abates e vitória (+60 Dots e +100 XP por vitória). O XP necessário para chegar ao nível N é `150 × (N−1)²`. Cada partida é creditada uma única vez por conta, inclusive depois de sair do histórico visível. Compras descontam o saldo uma única vez; cartas já liberadas não podem ser compradas novamente.

Treino, laboratório, Caos e ALLFREE não concedem progresso. No itch.io, o primeiro participante local recebe as recompensas em uma coleção compartilhada neste navegador, independente da conta online. Limpar os dados do navegador apaga a coleção local. Os bots não precisam desbloquear cartas.

## itch.io

O novo ZIP mantém o modo local e adiciona **ONLINE • LOGIN E CARTAS**. Esse botão abre o endereço do servidor no próprio navegador; login e partidas online rodam na mesma origem HTTPS. Isso evita depender de cookies de terceiros ou expor credenciais entre o iframe e outra origem.

O pacote não incorpora links temporários. Cole o convite completo em Online ou abra o link diretamente. O anfitrião pode mostrar o QR da sala ou optar por listar a sala aberta no próprio servidor. Após uma queda, volte na mesma aba em até 60 segundos; o relógio continua. Sair pelo botão libera a vaga de imediato ou transfere o tanque a um bot.

## Endereço fixo opcional

1. Com seu domínio no Cloudflare, crie um túnel gerenciado remotamente e configure o hostname público para http://127.0.0.1:3000.
2. Defina no ambiente do iniciador TANKDOTS_PUBLIC_URL com a origem HTTPS sem caminho e TUNNEL_TOKEN com o token privado do conector. Não compartilhe o token nem o grave nos arquivos do jogo. Se alterar a porta, ajuste PORT e o destino do túnel juntos.
3. Encerre o túnel temporário e execute INICIAR_ONLINE.bat nesse ambiente. Teste a rota /health pelo endereço público. O PC precisa continuar ligado.
4. Para pré-preencher o endereço no itch.io, gere o ZIP com apenas TANKDOTS_PUBLIC_URL definido. Sem endereço fixo, use convites. A busca de salas não cruza servidores.

## Validação

`node scripts/qa-progression.mjs` usa dados isolados e dois navegadores para validar login, compra, seleção de carta liberada, bloqueio de classe não adquirida, partida online e entrega de XP/Dots. Não altera os dados reais do servidor.

## Arena oficial (apenas o autor)

Use INICIAR_ARENA_OFICIAL.bat na pasta de desenvolvimento com Git autenticado para escrita em SeuCarlin/Pixel_Tanks. O iniciador verifica o servidor pelo túnel, depois publica apenas a URL e um identificador aleatório de inicialização em uma branch separada (arena-live). O [portal estável](https://github.com/SeuCarlin/Pixel_Tanks/tree/arena-live) mostra o último endereço, não o estado atual. A propagação pode levar alguns instantes. A edição itch consulta esse registro ao abrir Online e testa a instância antes de habilitar a entrada. A troca de endereço exige novo login, não nova conta.

O processo deve continuar ativo; o atalho ENCERRAR_ARENA_OFICIAL.bat interrompe o túnel oficial desta pasta e encerra as partidas em andamento. Para relançar, feche a instância anterior antes de abrir o iniciador. Nenhum desses atalhos vai no ZIP de terceiros. O registro não substitui um domínio permanente nem garante disponibilidade.
