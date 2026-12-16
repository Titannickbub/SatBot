[Voltar para Comandos de administração](./comandos-adm.md) · [Voltar para Tutoriais](../tutoriais.md)

# Como ativar, desativar e verificar a economia com `!economia`

O comando `!economia` (também acessível por `!configeconomia` ou `!economy`) permite que administradores controlem o sistema financeiro de satcoins no grupo ou servidor.

Com a economia ativada, os membros podem trabalhar, pescar, minerar, apostar no cassino, comprar itens em lojas e transferir moedas. Ao desativar a economia, todas as atividades financeiras são temporariamente suspensas, **preservando integralmente os saldos** de todos os membros.

O prefixo nos exemplos é `!`. Se o prefixo do bot foi alterado, substitua-o pelo prefixo configurado.

---

## Permissões e onde funciona

- **Quem pode usar:** administradores do chat e superusuários do bot.
- **Onde funciona:** exclusivamente em grupos e servidores (WhatsApp, Telegram e Discord).
- **Mensagens privadas (PV):** **não suportado** (a economia possui configurações e saldos locais por grupo/servidor).

---

## Cofre

O cofre guarda satcoins separadamente da carteira. O saldo guardado não pode ser usado em compras, apostas ou transferências; para voltar a usá-lo, é necessário sacar para a carteira. Administradores podem escolher entre três modos:

- **Impenetrável:** saldo protegido contra roubos, sem cobrança de imposto.
- **Imposto progressivo:** as regras são compartilhadas por todos os membros do grupo/servidor, mas cada imposto é calculado sobre o saldo individual do cofre. A taxa configurada para 24 horas é acumulada proporcionalmente por hora completa, sem cobrança na primeira hora. O imposto é calculado sobre o saldo anterior do cofre, antes de um depósito.
- **Roubo permitido:** além da carteira, o cofre pode ser alvo de roubos. A chance de cada saldo é configurável; o padrão é 40% para o cofre e 60% para a carteira.

```text
!cofre
!cofre depositar 500
!cofre sacar 500
```

Ao consultar `!cofre`, o bot mostra somente o saldo do cofre, as horas acumuladas, o imposto calculado, o modo e a regra de imposto configurada. O tutorial de depósito e saque aparece no final da mensagem. Consultar não desconta imposto. Alterar as configurações não reinicia o relógio de movimentação dos membros; uma mudança de taxa pode afetar o cálculo de todos os cofres individuais do grupo/servidor. A cobrança é aplicada quando uma movimentação é realizada e aparece como despesa no comando `!lucro` e no extrato do banco web, na data em que foi paga.

Cada membro pode fazer **um depósito e um saque por dia local**. O valor mínimo por movimentação é configurável pelos administradores; se o imposto reduzir o saldo antes de um saque, o cofre informa o valor descontado e transfere o que restar. A carteira, o cofre e o patrimônio total aparecem no comando `!carteira` e no banco web local.

Administradores configuram o cofre pelos comandos `!configcofre status`, `!configcofre modo impenetravel|imposto|roubo`, `!configcofre minimo <valor>`, `!configcofre imposto percentual <0-100>` ou `!configcofre imposto fixo <valor>`, e `!configcofre chancecofre <0-100>`. A chance restante é automaticamente atribuída à carteira. `!rankcofre on|off` controla se o saldo do cofre entra nos rankings de riqueza; os mesmos ajustes estão na aba **Cofre** do painel de economia.

No perfil web local, a página inicial mostra a carteira e o cofre. Abra **Meu banco** para consultar as atividades do dia, o extrato de lucros por atividade e realizar transferências ou movimentações do cofre. A página do banco acompanha os cosméticos equipados no perfil. O saldo fica salvo junto à conta da economia do respectivo grupo ou servidor.

### Monocromos

Monocromos são usados na **Busca Especializada**: cada um paga uma busca. Em
uma busca `x10`, o bot usa até 10 monocromos disponíveis e cobra em SatCoins
somente as buscas restantes; se faltar saldo para essa parte, nenhum
monocromo é consumido. A Busca Local continua sendo paga em SatCoins.

Com a Busca Especializada ativada, `!resgatar` concede 1 Monocromo diário
somente quando a conta ainda não tem nenhum. Cada nível conquistado concede
mais 1 enquanto a busca estiver ativada, sem limite de saldo. Também é possível
comprar Monocromos na `!loja` com `!comprar monocromo`; cada unidade custa o
mesmo que uma busca especializada. O saldo aparece no painel de Busca de
Sinais, no perfil local e na Loja do Bot.

---

## Subcomandos e modos de uso

### 1. Ativar a economia
Habilita todas as funcionalidades de economia no grupo ou servidor:

```text
!economia ativar
```
*(ou `!economia on`, `!economia enable`)*

**O que acontece quando ativada:**
- Membros podem consultar a carteira e o cofre (`!carteira`, `!cofre`), trabalhar (`!trabalhar`), pescar (`!pescar`), minerar (`!minerar`), apostar (`!cassino`), transferir (`!transferir`) e usar as lojas do chat (`!loja`, `!loja2`).

---

### 2. Desativar a economia
Pausa o módulo financeiro no chat sem apagar o histórico nem os saldos existentes:

```text
!economia desativar
```
*(ou `!economia off`, `!economia disable`)*

> [!NOTE]
> Desativar a economia **não apaga** as moedas de ninguém. Os saldos e inventários permanecem salvos no banco de dados e voltam a ficar disponíveis assim que a economia for reativada.

---

### 3. Consultar o estado atual (`status`)
Verifica se o sistema financeiro está ativo ou inativo no grupo:

```text
!economia status
```
*(ou apenas `!economia`)*

O bot responderá informando o status: `💰 Economia: ativada` ou `💰 Economia: desativada`.

---

### 4. Consultar o manual rápido (`help`)
Exibe as instruções de uso e opções disponíveis diretamente no chat:

```text
!economia help
```
*(ou `!economia ajuda`)*

---

## Resumo de comandos e aliases

| Comando | Aliases | Descrição |
| --- | --- | --- |
| `!economia ativar` | `!economia on`, `!economia enable` | Ativa o sistema financeiro de satcoins no chat |
| `!economia desativar` | `!economia off`, `!economia disable` | Pausa a economia preservando os saldos |
| `!economia status` | `!economia` | Consulta se a economia está ligada ou desligada |
| `!economia help` | `!economia ajuda` | Exibe o menu de ajuda no chat |

---

## Busca de Sinais

Faça buscas com `!buscasinais especializada` ou `!buscasinais local`. Os atalhos `!buscarsinais`, `!buscarsinal` e `!buscasinal` também são aceitos; as formas `!busca_sinais`, `!buscar_sinais`, `!buscar_sinal` e `!busca_sinal` funcionam da mesma maneira. Use o sufixo `x10` para fazer dez tentativas seguidas. Consulte os prêmios possíveis com `!buscasinais itens`; acrescente `especializada` ou `local` para ver somente uma modalidade. Para explicações das modalidades e regras, use `!buscasinais ajuda`. O comando sem argumentos exibe um destaque da Busca Especializada e um da Busca Local. O destaque especializado pode ser um personagem RPG escolhido por superusuário ou, como padrão, o Pacote Congelado Azul. O pacote é épico, não pode ser comprado como pacote e inclui o fundo Grafite, outline e círculo Congelado Azul e efeito Congelado; ao receber o pacote completo novamente, o usuário ganha **250,00 SatCoins**. A Busca Especializada mantém os prêmios e probabilidades atuais e também pode sortear todos os personagens RPG, apresentados por raridade no catálogo. Personagens duplicados concedem **1 ponto de Ascensão**, utilizável para evoluir qualquer personagem naquele grupo. Cada busca envia um banner com o resultado e o saldo atualizado. No painel local, abra **Busca de Sinais** para escolher a modalidade, fazer x1/x10 e consultar os prêmios; clicar em um prêmio abre a prévia animada. Monocromos pagam buscas especializadas antes de descontar da carteira; em `x10`, o bot usa os disponíveis (até 10) e cobra em SatCoins o restante.

- **Especializada:** custa **500,00 satcoins** por tentativa quando paga em dinheiro; cada busca tem **55%** de chance de prêmio em dinheiro (20,00–100,00), **20%** de reset e **25%** de prêmio especial (cosmético, pacote ou personagem). Garante um Épico em até **10** buscas. Administradores podem desativá-la por grupo com `!configbuscasinais especializada desativar`; por padrão, ela fica permitida. Um Monocromo cobre uma busca; `x10` combina o saldo de Monocromos com SatCoins.

Personagens RPG só aparecem nas listas de prêmios e podem ser sorteados enquanto o RPG estiver ativado no grupo ou servidor (`!rpgconfig ativar`). Desativar o RPG não apaga as configurações de personagens da Busca Local.

Os contadores são independentes por categoria e ficam salvos na economia local. A carteira paga as buscas; o saldo no cofre não pode ser usado. Um reset só é aplicado quando a atividade atingiu o limite diário. Se o reset não puder ser aplicado, ou se o cosmético sorteado já estiver na coleção, o prêmio converte em **50% do preço da loja**. Cosméticos inéditos entram na coleção e podem ser equipados em `!cosmeticos`.

### Busca Local

Administradores podem configurar a **Busca Local** pelo atalho **Busca de Sinais Local** no painel administrativo do grupo ou servidor; ele abre diretamente a aba correspondente na página de economia. A configuração — incluindo preço, probabilidades, garantias e prêmios — fica salva junto à economia daquele grupo ou servidor. Ela é independente da Busca Especializada; desativar uma não pausa a outra. Superusuários configuram o destaque global da Busca Especializada pelo atalho **Busca de Sinais** no painel SU.

Essa página organiza as funções em abas superiores — **Cofre**, **Loja Local**, **Busca de Sinais** e **Editar saldo** — e exibe uma seção por vez. Em **Cofre**, escolha o modo, configure os limites e as taxas e ajuste se o saldo guardado entra no ranking. Em **Editar saldo**, pesquise por nome, usuário ou ID e escolha definir, adicionar ou retirar valor da carteira do membro; o saldo do cofre não é alterado por essas ações.

Defina o preço de uma tentativa (o x10 custa automaticamente dez vezes esse valor) e as chances de cada raridade — **Comum, Incomum, Raro, Épico e Lendário** — que devem somar 100%. Use as abas de raridade para editar uma categoria por vez; as outras categorias permanecem salvas enquanto você alterna entre elas. Para cada raridade com chance maior que zero, escolha ao menos um prêmio: dinheiro (valor mínimo e máximo), itens da Loja do Bot, itens cadastrados no Mercado Local, fundos, outlines ou personagens RPG da mesma raridade. Personagens repetidos concedem 1 ponto de Ascensão. Personagens configurados só aparecem nas listas e nos sorteios quando o RPG está ativado no grupo ou servidor. Se uma raridade tiver somente personagens e o RPG estiver desligado, ela ficará sem prêmios ativos e a busca pedirá que os administradores revisem essa faixa. Os itens do Mercado Local sorteados geram pedidos pendentes gratuitos para a equipe entregar; o estoque é reservado no sorteio. Itens da Loja do Bot são aplicados quando possíveis, e cosméticos já possuídos são convertidos em 50% do preço da loja. Também é possível configurar garantias por raridade e escolher um único destaque entre os prêmios configurados. O painel web e o comando sem argumentos mostram um destaque Local junto ao destaque Especializado.

### Cofre nos rankings

Na aba **Cofre** da página **Economia, loja e busca**, administradores podem ativar **Considerar cofre no ranking**. Quando ativa, o ranking de riqueza usa o patrimônio total (carteira + cofre), tanto nas páginas web quanto nas imagens. Quando desativada, usa somente o saldo da carteira. A opção também pode ser controlada com `!rankcofre on|off` e é independente para cada grupo ou servidor.

---

## Cosméticos de perfil

Cada usuário pode personalizar o fundo do perfil separadamente em cada grupo ou servidor:

**WhatsApp, Telegram e Discord**

```text
!cosmeticos
!cosmeticos fundo
!cosmeticos fundo oceano
!cosmeticos fundo padrao
!cosmeticos previa fundo oceano
!comprar 2001
!comprar fundo oceano
```

`!cosmeticos` abre o menu da loja, e `!cosmeticos fundo` lista os fundos disponíveis por raridade, com IDs a partir de **2000**. Cada cor tradicional custa **1.000,00 satcoins**; o fundo **RGB** (ID 2009), Épico, custa **4.000,00 satcoins**. Compre com `!comprar <id>` ou `!comprar fundo <cor>`. Depois, `!cosmeticos fundo <cor>` aplica o fundo se você já o possui; caso contrário, o bot informa como comprá-lo. Para pré-visualizar, use `!cosmeticos previa fundo <cor>` ou `!cosmeticos previa fundo <id>`; IDs e chaves do catálogo são aceitos nas prévias das quatro categorias. O fundo escolhido aparece nos banners de perfil e de casamento, nos rankings e nos perfis web. O RGB fica como arco-íris fixo nos banners de imagem e anima a mudança de cores no painel web. A opção `padrao` restaura o visual original sem apagar as cores compradas. Contas antigas sem cosméticos continuam usando os fundos originais.

Também é possível personalizar o **outline dos cartões/bolhas do perfil** — isso não altera a moldura do avatar. A linha padrão acompanha a cor do fundo. Os outlines são organizados por raridade: as cores tradicionais custam **1.000,00 satcoins** e são **Raras**; o outline **RGB** (ID 3009) custa **4.000,00 satcoins** e é **Épico**. Os IDs começam em **3000**:

```text
!cosmeticos linha
!cosmeticos linha oceano
!cosmeticos linha padrao
!cosmeticos previa linha oceano
!comprar 3001
!comprar linha oceano
```

Use `!cosmeticos linha <cor>` para equipar uma opção comprada e `!cosmeticos linha padrao` para voltar ao outline dinâmico, sem perder as cores adquiridas. O outline aparece nos cartões do perfil web e nos banners de perfil. As outlines congeladas (IDs 3010–3012) são **Épicas**, custam **4.000,00 satcoins** e acrescentam gelo e flocos de neve às linhas.

Os **círculos de perfil** formam uma categoria independente: `!cosmeticos circulo` lista as opções e `!cosmeticos circulo <cor>` equipa uma moldura comprada; os IDs começam em **4000**. Sem um círculo equipado, a foto aparece sem contorno. Os **efeitos de perfil** usam `!cosmeticos efeito`; o efeito Congelado (ID 5000) é Épico, custa **4.000,00 satcoins** e sobrepõe flocos translúcidos nas exibições compatíveis do perfil. Use `padrao` para remover um item equipado sem perder os cosméticos comprados.

As opções de outline/círculo incluem azul, oceano, verde, roxo, rosa, vermelho, dourado, rubi, grafite, RGB e as versões congeladas branca, azul-clara e verde-clara. Fundos, outlines, círculos e efeitos aparecem nos perfis web, rankings e banners compatíveis. A loja web também permite comprar, equipar e remover os novos círculos e efeitos.

Os itens da loja de resets e os cosméticos têm níveis de raridade exibidos no catálogo. Os níveis disponíveis são **Comum**, **Incomum**, **Raro**, **Épico** e **Lendário**. As cores cosméticas tradicionais são **Raras**; RGB é **Épico**. Nos resets, itens abaixo de **100,00** são **Comuns**, de **100,00** até abaixo de **500,00** são **Incomuns**, e de **500,00** a **700,00** são **Raros**; resetar trabalho, transferência e roubo são exceções classificadas como **Comuns**. **Resetar todos** é **Épico**. O escudo anti-roubo é uma exceção e está classificado como **Raro**.

Para ver uma imagem antes de escolher, use `!cosmeticos previa fundo <id|item>` (por exemplo, `!cosmeticos previa fundo oceano` ou `!cosmeticos previa circulo 4012`) ou escolha uma categoria na loja web. A prévia não compra nem aplica o cosmético. Os temas não são aplicados às páginas de administração de grupo, que mantêm o visual administrativo padrão.

## Lojas pelo painel web

No perfil da Conta Central, abra um grupo ou servidor e acesse a seção
**Lojas**. A **Loja do Bot** permite comprar resets e itens de proteção pelo
saldo local; os resets continuam sujeitos aos limites diários e o escudo às
regras da loja. O **Mercado Local** permite comprar os itens cadastrados pela
equipe: o saldo e o estoque são atualizados na compra, e um pedido fica
pendente até a entrega manual pelos administradores. As lojas usam o saldo da
economia daquele grupo ou servidor.

## Escudo anti-roubo

Consulte o estado da sua proteção com um banner personalizado:

```text
!escudo
```

O escudo começa com cinco cargas. Cada tentativa de roubo bloqueada consome uma carga; ao zerar, você fica sem proteção até comprar outro com `!comprar escudo`. A compra custa **200,00 satcoins** e exige saldo mínimo de **500,00 satcoins**. O banner usa o fundo cosmético selecionado para seu perfil neste grupo ou servidor.

---

## Solução de problemas comuns

### 1. "❌ Apenas administradores podem configurar a economia."
Apenas membros com cargo administrativo ou superusuários do bot podem ligar ou desligar a economia no grupo.

### 2. "❌ A economia só pode ser configurada em grupos ou servidores."
O comando foi enviado no privado (PV). Execute-o dentro do grupo ou servidor desejado.

### 3. Os membros tentam usar comandos de economia e recebem aviso de economia desativada
Execute `!economia ativar` no grupo para liberar o uso dos comandos econômicos.
