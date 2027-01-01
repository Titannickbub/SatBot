# Planejamento — RPG Mode (1.4.0)

**Status:** progressão inicial e combate PvP implementados; saves e XP ficam
no grupo, e o estado de batalha é separado por chat/tópico. O catálogo é global.

## Visão

Adicionar batalhas por turnos entre membros, com regras comuns para WhatsApp,
Telegram e Discord. O progresso do RPG pertence ao jogador dentro de cada grupo. As batalhas
acontecem no chat atual; no Telegram, cada tópico tem seu próprio espaço.

## Direção definida

1. **O save do jogador é local ao grupo.** Personagens desbloqueados, níveis,
   ascensão e equipe são independentes em cada grupo; XP usa o sistema local.
2. **O RPG usa os SatCoins existentes.** Compras e recompensas usam a carteira
   local do grupo, sem criar um saldo separado para o RPG.
3. **O RPG reutiliza o XP local existente.** Batalhas somam XP ao mesmo saldo,
   nível e ranking do comando `!xp`; não existe XP próprio global do RPG.
4. **Cada jogador escolhe uma única vez um personagem inicial gratuito** entre
   os personagens de raridade comum, o nível mais baixo.
5. **O catálogo de personagens é global.** Atributos, fraquezas, ataques e
   habilidades vêm de definições compartilhadas; os dados de posse e evolução
   ficam separados por grupo.
6. **O save de cada grupo registra a posse e o nível de cada personagem.**
   O catálogo continua compartilhado; progresso e cópias possuídas não.
7. **Estados de batalha não persistem entre batalhas.** Vida, efeitos e demais
   estados temporários começam novos em cada combate e não são carregados para
   o próximo.
8. **A loja do RPG é local ao grupo** e usa SatCoins. Poderá oferecer itens
   de cura e outros itens do modo; regras de inventário e uso ainda precisam
   ser definidas.
9. **Personagens não são vendidos como compra direta.** O desbloqueio será
   tratado pela página “Loja de Sinais” do grupo: SatCoins compram sinais ou
   tíquetes, que são usados para desbloquear personagens. Preços e regras de
   resgate ainda serão definidos.
10. **`rpgconfig ativar|desativar` controla o RPG no grupo/servidor.** O modo
    inicia desativado; ativar/desativar preserva os saves locais.
11. **Cada nível local de RPG concede 1 ponto de Ascensão.** Um ponto pode
    subir em 1 nível um personagem possuído. XP e Ascensão são locais;
    use `!ascensao <id>` ou o botão no card do personagem para gastar um ponto.
    Comprar Ascensão com SatCoins fica para uma etapa futura.
12. **Os atributos crescem somente nas cópias possuídas.** Cada atributo
    numérico efetivo é `floor(valor base × (100 + 5 × (nível − 1)) / 100)`.
    O cálculo usa sempre os valores-base do catálogo; atributos com valor zero
    continuam em zero. Catálogo e loja não recebem esse crescimento.
13. **Combate PvP:** cada jogador salva uma equipe ordenada de 1 a 3
    personagens. O personagem vivo mais ágil começa; depois os jogadores
    alternam uma ação por vez, sem ações extras por ter mais personagens.
    Os personagens vivos da equipe revezam na ordem escolhida a cada turno do
    jogador, e o primeiro personagem vivo da equipe adversária recebe os golpes.
14. **Dano e efeitos:** fraqueza dobra o dano; afinidade reduz o dano imediato
    pela metade. Congelado causa 4 de dano passivo no fim de cada rodada,
    dura até a batalha terminar e não acumula. A afinidade do alvo ao tipo do
    efeito impede aplicá-lo, mas não anula o dano imediato do golpe; fraqueza
    ao tipo dobra o dano passivo.
15. **Turnos e recompensas:** 60 segundos sem agir encerram a batalha por
    timeout. Vitória por derrota de equipe, desistência ou timeout concede
    10 XP ao vencedor e 1 XP ao perdedor, sem limite diário. Cada jogador tem
    cinco recompensas de batalha por dia e por grupo: vitórias concedem de
    50 a 150 SatCoins; derrotas consomem uma tentativa, mas não dão SatCoins.
    Após a cota, batalhas continuam concedendo XP, mas são amistosas. Quando
    esgotar a cota, o jogador pode comprar um reset por 300 SatCoins para
    liberar mais cinco tentativas; pode comprar novamente após esgotá-las.
    Recompensas e pagamentos são idempotentes.

## Escopo local e contexto de grupo

- Cada perfil de jogador é separado por grupo/servidor; no Telegram, os saves
  podem ser compartilhados entre tópicos do mesmo grupo.
- O catálogo de personagens permanece global e conserva as definições já
  criadas. Saves globais antigos de RPG não são migrados.
- Existe no máximo um desafio pendente ou uma batalha ativa por chat; no
  Telegram, o limite é independente por tópico.
- Desativar o RPG não apaga os saves locais. Ao reativar, eles continuam
  disponíveis.
- O XP social existente também é o XP usado pelo RPG. Recompensas de batalha
  entram no XP e no ranking local daquele grupo.
- A Conta Central identifica o jogador para separar seu save local; mesclar
  Contas Centrais não converte saves globais antigos de RPG.

## Decisões em aberto

| Tema | Definição atual / pendência |
|---|---|
| Escopo | Progresso e economia do RPG locais ao grupo; batalhas no chat atual |
| XP | XP próprio e local ao grupo; curva igual ao XP social; fontes adicionais pendentes |
| Ascensão | 1 ponto por nível de XP local; gastar 1 ponto sobe 1 nível de personagem |
| Moeda | SatCoins da carteira local existente; sem saldo separado para o RPG |
| Recompensa diária | Cinco batalhas por jogador/grupo; vitória paga 50–150 SatCoins e derrota consome tentativa sem pagamento; bônus expiram na virada do dia |
| Reset de recompensa | 300 SatCoins por mais cinco batalhas; compra repetível depois de esgotar a cota atual |
| Personagem inicial | Uma escolha gratuita por jogador, em cada grupo, entre personagens comuns |
| Níveis | Nível guardado por grupo e personagem possuído |
| Loja local | Itens de cura e outros itens do RPG; catálogo e consumo pendentes |
| Loja de Sinais | Moeda local compra sinais/tíquetes usados para desbloquear personagens; preços e resgate pendentes |
| Equipe | 1 a 3 personagens salvos em ordem no perfil do grupo; a ordem afeta turnos e alvos |
| Identidade | Conta Central identifica o jogador; cada grupo mantém um save independente |
| Ranking | Usar o ranking de XP local existente |
| Administração | `rpgconfig ativar|desativar|status`, disponível a administradores |
| Desafio pendente | Uma batalha/desafio pendente por chat; tópico separado no Telegram |

## Fluxo de jogo proposto

1. O jogador recebe a opção de escolher gratuitamente um personagem básico
   inicial.
2. O jogador seleciona até três personagens que possui para uma batalha.
3. Um membro desafia outro no grupo atual; o alvo aceita ou recusa por botão no
   Discord/Telegram ou pelos comandos em qualquer plataforma.
4. Ao iniciar o combate, o bot registra os personagens selecionados e seus
   níveis como um snapshot imutável daquela batalha.
5. Vida, efeitos e outros estados de combate são inicializados para a batalha e
   descartados ao terminar; não são salvos como condição persistente do
   personagem.
6. A cada turno, o jogador escolhe um golpe disponível ou desiste. Os botões no
   Discord/Telegram e os comandos validam o mesmo estado do combate.
7. O bot valida o turno, aplica dano/efeitos e mostra o resultado aos
   participantes. Quem não agir em 60 segundos perde por timeout.
8. Ao terminar, o bot concede uma única vez 10 XP ao vencedor e 1 XP ao
   perdedor.

## Escopo sugerido do MVP

### Incluído

- Catálogo global de personagens originais, com atributos, fraquezas, ataques,
  habilidades e regras de nível compartilhados.
- Escolha gratuita, uma única vez, de um personagem de raridade comum.
- Dados locais do jogador e, por personagem,
  indicação de posse e nível.
- Equipe de até três personagens elegíveis, congelada durante cada batalha.
- Estados de vida e combate temporários, reinicializados a cada batalha.
- Duelos PvP entre dois membros no mesmo grupo, com convite, aceite e recusa.
- Turnos, prazo, desistência, cancelamento e recuperação de batalhas após
  reinício do bot.
- Loja local do RPG usando SatCoins, incluindo itens de cura; efeitos e
  regras de consumo definidos antes da implementação.
- Página local “Loja de Sinais”: comprar sinais/tíquetes com SatCoins e
  resgatá-los para desbloquear personagens; preços e regras de resgate definidos
  antes da implementação.
- Configuração por grupo que habilita ou bloqueia somente os comandos do RPG.
- Comandos equivalentes nas três plataformas; botões no Discord e Telegram e
  fluxo por texto no WhatsApp.
- Equipe ordenada de 1 a 3 personagens, golpe no personagem vivo da frente,
  fraquezas, afinidades e efeito Congelado.
- Recompensa fixa de 10 XP para vitória e 1 XP para derrota, inclusive por
  desistência ou timeout.
- Aplicação idempotente de XP e prêmios para evitar duplicação após repetição
  de ação ou reinício.

### Fora do MVP

- Alterar ou unificar SatCoins entre grupos.
- Criar uma carteira SatCoins separada para o RPG.
- Compartilhar evolução, saldo RPG ou inventário de RPG entre grupos.
- Batalhas e matchmaking entre grupos.
- Compra direta de personagens com SatCoins; desbloqueios
  devem seguir o fluxo de sinais/tíquetes da Loja de Sinais.
- Itens pagos com dinheiro real ou vantagens pagas que afetem o equilíbrio.
- Edição de dados ou moeda de outros grupos por administradores locais.

Os personagens, habilidades, nomes, imagens e universo devem ser originais;
referências a jogos existentes servem apenas como inspiração de gênero.

## Economia e permissões

- **SatCoins:** a carteira local existente é a única moeda usada pelo RPG.
  Compras e recompensas devem usar os serviços da economia atual, mantendo os
  limites, históricos e permissões existentes.
- **Permissões:** administradores podem ligar/desligar o RPG no próprio grupo,
  mas não editar diretamente XP, níveis, personagens ou saldos SatCoins.
- **Loja:** compras afetam somente o save do grupo atual. Uma transação deve ter identificador único para
  impedir débito ou concessão duplicados.

## Arquitetura e dados conceituais

- O formato inicial dos personagens, fraquezas e golpes está em
  [Planejamento — Dados do criador de personagens](./planejamento-rpg-dados-globais.md).
- **Motor de batalha:** regras comuns às plataformas; recebe estado e ação,
  valida e devolve o próximo estado e eventos.
- **Catálogo global `RpgCharacter`:** definição compartilhada de atributos,
  fraquezas, ataques, habilidades e progressão de nível.
- **Perfil local `RpgPlayer`:** identidade do jogador, inventário e lista de
  personagens possuídos com seus níveis no grupo atual. O saldo SatCoins vem da
  economia local; o XP vem do
  sistema XP local existente. Para
  personagens clonadores, registra também os IDs dos golpes aprendidos por
  aquele jogador.
- **Batalha `RpgBattle`:** grupo de origem, participantes, snapshot dos
  personagens e níveis, estados temporários, turno, prazo, ações e prêmios já
  aplicados. Vida e efeitos não são mantidos como estado entre batalhas.
- **Configuração `RpgGroupSettings`:** estado que habilita ou bloqueia comandos
  do RPG naquele grupo.
- **Transações e auditoria:** histórico de compras e recompensas locais, com
  IDs únicos.
- **Identidade:** usar o ID estável da Conta Central como chave de jogador
  dentro de cada grupo; o nome é apenas dado de exibição.

## Interface proposta

Os nomes são rascunhos; a sintaxe final deve seguir o parser atual.

- `!rpg` — perfil RPG do grupo atual, incluindo XP local compartilhado.
- `!meus_personagens [página]` — lista somente os personagens possuídos, com
  nível e paginação de até 20 por página; no Discord e Telegram, permite abrir
  os cards e navegar pelos botões, sem indicadores de posse.
- `!catalogo [help|página]` — exibe ajuda ou lista somente as bases, até 10 por página; escolha
  uma base para então listar seus personagens.
- `!catalogo base <número> [página]` — abre os personagens de uma base, até 20
  por página.
- `!inicial <id>` (ou `!personagem_inicial <id>`) — escolhe diretamente um
  personagem inicial elegível, sem navegar pelo catálogo.
- No Discord e Telegram, abrir um personagem mostra seu card com opção de
  voltar à lista da base; no WhatsApp, use `!personagem <id ou nome>` para
  abrir um card do catálogo.
- A opção de escolher o personagem inicial fica no card dos personagens comuns,
  dentro do catálogo; a orientação para escolher só aparece se o jogador ainda
  não possuir personagens.
- `!personagem <id ou nome>` — exibe o card de qualquer personagem do catálogo.
- `!rpgver <id ou nome>` — exibe o card atualizado de um personagem possuído.
- No WhatsApp, omitir a página mostra a primeira; use
  `!catalogo escolher <id>` para escolher o personagem inicial.
- `!rpg equipe` — selecionar até três personagens para a próxima batalha.
- `!rpg loja` — loja local com SatCoins.
- `!rpg sinais` — página local para adquirir sinais/tíquetes e desbloquear
  personagens.
- `!rpg desafiar <membro>` — envia convite no grupo atual.
- `!rpg aceitar` / `!rpg recusar` — responde ao desafio pendente.
- `!rpg batalha` — consulta estado e turno do combate no grupo atual.
- `!rpg agir ataque|defender|habilidade <nome>` — executa uma ação no WhatsApp.
- `!rpg desistir` — encerra a própria participação.
- `!rpg ranking` — consulta o ranking de XP local existente.
- `!rpgconfig ativar|desativar|status` — habilita, bloqueia ou consulta o RPG
  do grupo/servidor (administradores).

Botões no Discord e Telegram podem oferecer as mesmas ações. Cada interação
deve revalidar jogador, turno, batalha e prazo no servidor.

### Comandos PvP

- `!equipe` abre a montagem guiada: Discord e Telegram oferecem botões para
  selecionar, ordenar e salvar até três personagens; no WhatsApp, o bot lista
  os IDs possuídos e explica a sintaxe.
- Se o jogador ainda não possui personagens, o botão do catálogo abre a
  seleção de personagem inicial; no WhatsApp, o bot orienta a usar o catálogo,
  escolher um personagem comum e então voltar à equipe.
- `!equipe <id1> [id2] [id3]` também salva diretamente os personagens na ordem
  informada.
- `!desafiar [menção]` envia um convite; também é possível responder à mensagem
  da pessoa sem informar uma menção.
- `!aceitar_desafio` / `!recusar_desafio` respondem ao convite pendente.
- `!ataque <nome ou id do golpe>` usa um golpe no personagem vivo da frente.
- `!desistir_desafio` concede a vitória ao oponente; `!status_batalha` consulta
  o combate e convites pendentes, exibindo também as ações numéricas do turno
  atual.
- Discord usa embeds e botões; Telegram usa HTML e botões inline; WhatsApp usa
  uma lista numerada de ações: envie o número do golpe ou `0` para desistir.
  Os comandos de texto continuam funcionando.

## Segurança, equilíbrio e recuperação

- Somente o participante do turno atual pode agir.
- Equipe e níveis usados ficam congelados no snapshot; não se altera a equipe
  durante uma batalha.
- Vida, efeitos e demais estados temporários não sobrevivem à batalha.
- Compras e prêmios locais devem ser idempotentes e registrados.
- Recompensas do RPG são somadas ao XP local e ao ranking do grupo.
- Desbloqueios de personagens devem ser únicos por jogador, segundo a mecânica
  de sinais/tíquetes da Loja de Sinais; cada resgate deve ser idempotente.
- A ativação/desativação local não pode apagar ou alterar os saves do grupo.
- Reinícios não devem duplicar prêmios nem deixar batalhas válidas em estado
  inconsistente.
- Definir o que acontece com uma batalha ativa se o modo for desativado no grupo
  ou se um participante perder acesso ao chat.

## Etapas de implementação

1. Definir preços em SatCoins, fontes adicionais de XP, níveis e regras de resgate da
   Loja de Sinais.
2. Definir armazenamento local e transações idempotentes.
   auditoria.
3. Implementar o motor de combate e testes determinísticos.
4. Implementar desafios, turnos, prazos, desistência e recuperação.
5. Implementar catálogo global, personagem inicial, níveis e equipe local.
6. Implementar moeda, inventário e loja local.
7. Integrar as três plataformas, comando local de ativação e documentação.

## Critérios de aceite propostos

- O jogador pode escolher um personagem básico inicial gratuitamente.
- Personagens possuídos e níveis não acompanham o jogador entre grupos; SatCoins
  permanecem na carteira local existente.
- XP de batalha altera o mesmo XP/ranking local do comando `!xp`.
- Vida e estados temporários são reinicializados em cada batalha.
- A equipe usada tem no máximo três personagens e não muda durante a batalha.
- Administradores conseguem ativar/desativar o RPG do próprio grupo.
- Desativar o modo em um grupo apenas bloqueia os comandos ali e não altera
  dados ou batalhas salvos.
- Ações inválidas, repetidas ou fora de turno não avançam a batalha nem pagam
  prêmios duplicados.
- Batalhas do MVP ocorrem no grupo onde os participantes interagem.
- O RPG usa a carteira SatCoins do grupo e não mantém saldo próprio.
